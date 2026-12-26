// Controls and sound: keyboard, mouse and a tiny WebAudio synth. No
// audio files ship with the game; bells, splashes and the sluice roar
// are all oscillators and filtered noise made on the spot.

export function createInput(canvas, onAction) {
  const input = { left: false, right: false, up: false, down: false };
  const keyMap = {
    ArrowLeft: "left",
    KeyA: "left",
    ArrowRight: "right",
    KeyD: "right",
    ArrowUp: "up",
    KeyW: "up",
    ArrowDown: "down",
    KeyS: "down",
  };
  window.addEventListener("keydown", (event) => {
    if (keyMap[event.code]) {
      input[keyMap[event.code]] = true;
      event.preventDefault();
    } else if (event.code === "KeyE" || event.code === "Space") {
      onAction("interact");
      event.preventDefault();
    } else if (event.code === "Digit1") onAction("raise");
    else if (event.code === "Digit2") onAction("sluice");
    else if (event.code === "KeyM" || event.code === "KeyH") onAction("help");
    else if (event.code === "KeyR") onAction("restart");
  });
  window.addEventListener("keyup", (event) => {
    if (keyMap[event.code]) input[keyMap[event.code]] = false;
  });

  // Mouse: click the choice panels, or hold a side of the vale to ride.
  let mouseRide = 0;
  canvas.addEventListener("pointerdown", (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    if (y > 588 && y < 674 && x > 278 && x < 642) {
      onAction("raise");
      return;
    }
    if (y > 588 && y < 674 && x > 650 && x < 1002) {
      onAction("sluice");
      return;
    }
    onAction("click");
    mouseRide = x < 640 ? -1 : 1;
    input.left = mouseRide < 0;
    input.right = mouseRide > 0;
  });
  const release = () => {
    if (mouseRide !== 0) {
      input.left = false;
      input.right = false;
      mouseRide = 0;
    }
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointerleave", release);
  return input;
}

export class ValeAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.16;
    this.master.connect(this.ctx.destination);
    return true;
  }

  tone(freq, dur, type = "sine", gain = 0.5, slideTo = null) {
    if (!this.ensure()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(env).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, filterFreq, gain = 0.4) {
    if (!this.ensure()) return;
    const t = this.ctx.currentTime;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, filterFreq * 0.3), t + dur);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    source.connect(filter).connect(env).connect(this.master);
    source.start(t);
  }

  bell() {
    this.tone(880, 0.9, "sine", 0.4);
    this.tone(1318, 0.7, "sine", 0.22);
    this.tone(1760, 0.45, "sine", 0.12);
  }

  deliver() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.tone(f, 0.5, "triangle", 0.4), i * 95),
    );
  }

  raiseBridge() {
    this.noise(0.8, 500, 0.3);
    this.tone(110, 1.1, "sawtooth", 0.16, 196);
    setTimeout(() => this.bell(), 500);
  }

  sluice() {
    this.noise(1.6, 1600, 0.5);
    this.tone(392, 1.2, "sine", 0.14, 196);
  }

  mount() {
    this.tone(330, 0.25, "triangle", 0.35, 495);
  }

  splash() {
    this.noise(0.5, 900, 0.35);
  }

  ending(won) {
    const notes = won ? [523, 659, 784, 1046, 1318] : [392, 330, 262, 196];
    notes.forEach((f, i) =>
      setTimeout(() => this.tone(f, 0.9, "triangle", 0.4), i * 180),
    );
  }
}
