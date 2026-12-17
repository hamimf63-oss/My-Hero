export type AudioBus = {
  unlock: () => void;
  punch: () => void;
  beam: (on: boolean) => void;
  boom: () => void;
  pickup: () => void;
  hurt: () => void;
  ui: () => void;
  fly: (on: boolean) => void;
};

export function createAudio(): AudioBus {
  let ctx: AudioContext | null = null;
  let beamOsc: OscillatorNode | null = null;
  let beamGain: GainNode | null = null;
  let flyOsc: OscillatorNode | null = null;
  let flyGain: GainNode | null = null;

  function ac() {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }

  function blip(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    slide = 0,
  ) {
    const c = ac();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  }

  function noise(dur: number, gain: number) {
    const c = ac();
    const n = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const data = n.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = c.createBufferSource();
    src.buffer = n;
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start();
  }

  return {
    unlock() {
      ac();
    },
    punch() {
      blip(140, 0.12, "square", 0.08, -80);
      noise(0.1, 0.12);
    },
    boom() {
      blip(90, 0.28, "sawtooth", 0.1, -60);
      noise(0.3, 0.18);
    },
    pickup() {
      blip(520, 0.08, "sine", 0.05, 180);
      blip(780, 0.12, "sine", 0.04, 40);
    },
    hurt() {
      blip(220, 0.14, "triangle", 0.07, -140);
    },
    ui() {
      blip(660, 0.06, "sine", 0.04, 80);
    },
    beam(on) {
      const c = ac();
      if (on) {
        if (beamOsc) return;
        beamOsc = c.createOscillator();
        beamGain = c.createGain();
        beamOsc.type = "sawtooth";
        beamOsc.frequency.value = 180;
        beamGain.gain.value = 0.03;
        beamOsc.connect(beamGain);
        beamGain.connect(c.destination);
        beamOsc.start();
      } else if (beamOsc) {
        beamOsc.stop();
        beamOsc.disconnect();
        beamGain?.disconnect();
        beamOsc = null;
        beamGain = null;
      }
    },
    fly(on) {
      const c = ac();
      if (on) {
        if (flyOsc) return;
        flyOsc = c.createOscillator();
        flyGain = c.createGain();
        flyOsc.type = "sine";
        flyOsc.frequency.value = 90;
        flyGain.gain.value = 0.02;
        flyOsc.connect(flyGain);
        flyGain.connect(c.destination);
        flyOsc.start();
      } else if (flyOsc) {
        flyOsc.stop();
        flyOsc.disconnect();
        flyGain?.disconnect();
        flyOsc = null;
        flyGain = null;
      }
    },
  };
}
