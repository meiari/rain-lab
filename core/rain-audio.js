import { createNoiseBuffer, createImpulseResponse, createCrushCurve } from "./noise.js";

const SMOOTH_TIME = 0.02;
const LOOKAHEAD = 0.12;
const SCHEDULER_MS = 30;
const MAX_DROPS_PER_TICK = 40;

// Gain state is always a finite fraction. Older in-memory values could contain
// slider percentages; recover those conservatively before touching AudioParams.
export function normalizedGain(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(1, number > 1 ? number / 100 : number));
}

const DROP_DEFAULTS = {
  label: "Drops",
  note: "雨粒の粒立ち",
  gain: 0.5,
  rate: 18,
  maxRate: 60,
  noise: "white",
  source: "noise", // "noise" | "osc"
  oscType: "square",
  freqMin: 1200,
  freqMax: 4200,
  Q: 5,
  pitches: null, // array of Hz — quantizes drops to a scale
  attack: 0.002,
  decayMin: 0.02,
  decayMax: 0.06,
  spread: 1,
  level: 1,
};

/**
 * Preset-driven rain synthesiser.
 *
 * Signal flow:
 *   loop layers ┐
 *   drop bursts ├─> bus ─┬─> master ─> [bit crush] ─> destination
 *   thunder     ┘        └─> convolver -> wet ─┘
 *
 * Everything the debug panel can touch is declared by getControls(), so each
 * version's panel reflects the layers that version actually uses.
 */
export class RainAudio {
  constructor(preset = {}) {
    this.preset = preset;
    this.drops = { ...DROP_DEFAULTS, ...(preset.drops || {}) };
    this.ctx = null;
    this.running = false;
    this.layers = {};
    this.nodes = {};
    this.toneScale = 1;

    this._schedulerId = null;
    this._nextDropTime = 0;

    this.values = new Map();
    this.values.set("master", preset.master ?? 0.8);
    for (const [name, layer] of Object.entries(preset.layers || {})) {
      this.values.set(`layer:${name}`, layer.gain ?? 0.4);
    }
    this.values.set("drops", this.drops.gain);
    this.values.set("rate", this.drops.rate);
    this.values.set("tone", 100);
    if (preset.reverb) this.values.set("reverb", preset.reverb.wet ?? 0.2);
    if (preset.thunder) this.values.set("thunder", preset.thunder.gain ?? 0.7);
    if (preset.crush) this.values.set("crush", preset.crush.bits ?? 6);
    if (preset.gust) this.values.set("gust", preset.gust.depth ?? 400);
    for (const id of this.values.keys()) {
      if (id.startsWith("layer:") || ["master", "drops", "reverb", "thunder"].includes(id)) {
        this._gainValue(id);
      }
    }
  }

  _gainValue(id) {
    const value = normalizedGain(this.values.get(id));
    this.values.set(id, value);
    return value;
  }

  _restoreGains() {
    for (const [id, node] of [["master", this.nodes.master],
      ["drops", this.nodes.drops], ["reverb", this.nodes.wet],
      ["thunder", this.nodes.thunder]]) {
      if (node) node.gain.value = this._gainValue(id);
    }
    for (const [name, layer] of Object.entries(this.layers)) {
      layer.gain.gain.value = this._gainValue(`layer:${name}`);
    }
  }

  async init() {
    if (this.ctx) return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctor();
    this.ctx = ctx;

    const bus = ctx.createGain();
    const master = ctx.createGain();
    master.gain.value = this._gainValue("master");
    this.nodes.bus = bus;
    this.nodes.master = master;

    let tail = master;
    if (this.preset.crush) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = createCrushCurve(this.values.get("crush"));
      master.connect(shaper);
      tail = shaper;
      this.nodes.crush = shaper;
    }
    tail.connect(ctx.destination);
    bus.connect(master);

    if (this.preset.reverb) {
      const convolver = ctx.createConvolver();
      convolver.buffer = createImpulseResponse(
        ctx,
        this.preset.reverb.seconds ?? 2.2,
        this.preset.reverb.decay ?? 3
      );
      const wet = ctx.createGain();
      wet.gain.value = this._gainValue("reverb");
      bus.connect(convolver).connect(wet).connect(master);
      this.nodes.wet = wet;
    }

    for (const [name, config] of Object.entries(this.preset.layers || {})) {
      this._buildLoopLayer(name, config);
    }

    const dropsGain = ctx.createGain();
    dropsGain.gain.value = this._gainValue("drops");
    dropsGain.connect(bus);
    this.nodes.drops = dropsGain;
    this._dropBuffer = createNoiseBuffer(ctx, this.drops.noise);

    if (this.preset.thunder) {
      const thunderGain = ctx.createGain();
      thunderGain.gain.value = this._gainValue("thunder");
      thunderGain.connect(bus);
      this.nodes.thunder = thunderGain;
      this._thunderBuffer = createNoiseBuffer(ctx, "brown");
    }

    if (this.preset.gust) this._buildGust();
  }

  _buildLoopLayer(name, config) {
    const ctx = this.ctx;

    const source = ctx.createBufferSource();
    source.buffer = createNoiseBuffer(ctx, config.noise || "white");
    source.loop = true;
    source.playbackRate.value = config.playbackRate ?? 1;

    const filter = ctx.createBiquadFilter();
    filter.type = config.filter || "bandpass";
    filter.frequency.value = config.frequency ?? 1000;
    filter.Q.value = config.Q ?? 0.7;

    const gain = ctx.createGain();
    gain.gain.value = this._gainValue(`layer:${name}`);

    let node = source.connect(filter);
    if (config.filter2) {
      const second = ctx.createBiquadFilter();
      second.type = config.filter2.filter;
      second.frequency.value = config.filter2.frequency;
      second.Q.value = config.filter2.Q ?? 0.7;
      node = node.connect(second);
    }
    node.connect(gain).connect(this.nodes.bus);
    source.start();

    this.layers[name] = { source, filter, gain, config };
  }

  // Slow LFO on a layer's filter — the swell of wind through rain.
  _buildGust() {
    const ctx = this.ctx;
    const target = this.layers[this.preset.gust.target];
    if (!target) return;

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = this.preset.gust.rate ?? 0.08;

    const depth = ctx.createGain();
    depth.gain.value = this.values.get("gust");
    lfo.connect(depth).connect(target.filter.frequency);
    lfo.start();

    this.nodes.gust = depth;
  }

  _scheduleDrop(time) {
    const ctx = this.ctx;
    const d = this.drops;
    const decay = d.decayMin + Math.random() * (d.decayMax - d.decayMin);
    const peak = d.level * (0.55 + Math.random() * 0.45);

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(peak, time + d.attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + decay);

    let frequency;
    if (d.pitches) {
      frequency = d.pitches[Math.floor(Math.random() * d.pitches.length)];
    } else {
      frequency = d.freqMin + Math.random() * (d.freqMax - d.freqMin);
    }
    frequency *= this.toneScale;

    let source;
    if (d.source === "osc") {
      source = ctx.createOscillator();
      source.type = d.oscType;
      source.frequency.value = frequency;
      source.connect(envelope);
    } else {
      source = ctx.createBufferSource();
      source.buffer = this._dropBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = frequency;
      filter.Q.value = d.Q;
      source.connect(filter).connect(envelope);
    }

    let output = envelope;
    if (d.spread > 0 && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = (Math.random() * 2 - 1) * d.spread;
      envelope.connect(panner);
      output = panner;
    }
    output.connect(this.nodes.drops);

    const stopAt = time + decay + 0.03;
    if (d.source === "osc") {
      source.start(time);
    } else {
      const offset = Math.random() * (this._dropBuffer.duration - decay - 0.05);
      source.start(time, Math.max(0, offset), decay + 0.02);
    }
    source.stop(stopAt);
  }

  /** Lightning first, rumble after — the renderer decides the delay. */
  triggerThunder(delay = 0, intensity = 1) {
    if (!this.ctx || !this.nodes.thunder || !this.running) return;
    const ctx = this.ctx;
    const time = ctx.currentTime + Math.max(0, delay);
    const duration = 2.5 + Math.random() * 3;

    const source = ctx.createBufferSource();
    source.buffer = this._thunderBuffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420, time);
    filter.frequency.exponentialRampToValueAtTime(90, time + duration);
    filter.Q.value = 0.6;

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(intensity, time + 0.12);
    envelope.gain.exponentialRampToValueAtTime(0.35 * intensity, time + 0.6);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    source.connect(filter).connect(envelope).connect(this.nodes.thunder);
    source.start(time);
    source.stop(time + duration + 0.1);

    // Close strikes get a brighter crack on top of the rumble.
    if (intensity > 0.75) {
      const crack = ctx.createBufferSource();
      crack.buffer = this._thunderBuffer;
      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = "bandpass";
      crackFilter.frequency.value = 900 + Math.random() * 700;
      crackFilter.Q.value = 0.8;
      const crackEnv = ctx.createGain();
      crackEnv.gain.setValueAtTime(0.0001, time);
      crackEnv.gain.linearRampToValueAtTime(intensity * 0.5, time + 0.01);
      crackEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.55);
      crack.connect(crackFilter).connect(crackEnv).connect(this.nodes.thunder);
      crack.start(time, Math.random() * 2);
      crack.stop(time + 0.6);
    }
  }

  _startScheduler() {
    this._nextDropTime = this.ctx.currentTime + 0.05;
    this._schedulerId = setInterval(() => {
      const horizon = this.ctx.currentTime + LOOKAHEAD;
      let scheduled = 0;
      while (this._nextDropTime < horizon && scheduled < MAX_DROPS_PER_TICK) {
        if (this.drops.rate > 0) this._scheduleDrop(this._nextDropTime);
        const rate = Math.max(0.4, this.drops.rate);
        this._nextDropTime += (1 / rate) * (0.5 + Math.random());
        scheduled++;
      }
      if (this._nextDropTime < this.ctx.currentTime) {
        this._nextDropTime = this.ctx.currentTime + 0.05;
      }
    }, SCHEDULER_MS);
  }

  _stopScheduler() {
    if (this._schedulerId !== null) {
      clearInterval(this._schedulerId);
      this._schedulerId = null;
    }
  }

  async start() {
    await this.init();
    // Clamp/recover state while suspended, before a resumed context can play.
    this._restoreGains();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    if (!this.running) {
      this._startScheduler();
      this.running = true;
    }
  }

  async stop() {
    this._stopScheduler();
    this.running = false;
    if (this.ctx && this.ctx.state === "running") await this.ctx.suspend();
  }

  _ramp(param, value) {
    param.setTargetAtTime(value, this.ctx.currentTime, SMOOTH_TIME);
  }

  /** Debug panel entry point. `raw` is the slider's own unit. */
  setValue(id, raw) {
    const control=this.getControls().find(item=>item.id===id);
    if(!control||!Number.isFinite(Number(raw)))return;
    raw=Math.max(control.min,Math.min(control.max,Number(raw)));
    // The UI speaks percent, but stored gains and AudioParams always use 0..1.
    // This must also hold before the first user-initiated AudioContext exists.
    const gainControl=id.startsWith('layer:')||['master','drops','reverb','thunder'].includes(id);
    this.values.set(id,gainControl?raw/100:raw);

    if (id.startsWith("layer:")) {
      const layer = this.layers[id.slice(6)];
      if (layer) this._ramp(layer.gain.gain, raw / 100);
      return;
    }

    switch (id) {
      case "master":
        if (this.nodes.master) this._ramp(this.nodes.master.gain, raw / 100);
        break;
      case "drops":
        if (this.nodes.drops) this._ramp(this.nodes.drops.gain, raw / 100);
        break;
      case "rate":
        this.drops.rate = raw;
        break;
      case "tone":
        this.toneScale = raw / 100;
        break;
      case "reverb":
        if (this.nodes.wet) this._ramp(this.nodes.wet.gain, raw / 100);
        break;
      case "thunder":
        if (this.nodes.thunder) this._ramp(this.nodes.thunder.gain, raw / 100);
        break;
      case "crush":
        if (this.nodes.crush) this.nodes.crush.curve = createCrushCurve(raw);
        break;
      case "gust":
        if (this.nodes.gust) this._ramp(this.nodes.gust.gain, raw);
        break;
    }
  }

  getControls() {
    const controls = [
      {
        id: "master",
        label: "Master",
        note: "全体音量",
        min: 0,
        max: 100,
        step: 1,
        value: Math.round(this._gainValue("master") * 100),
      },
    ];

    for (const [name, config] of Object.entries(this.preset.layers || {})) {
      controls.push({
        id: `layer:${name}`,
        label: config.label || name,
        note: config.note || "",
        min: 0,
        max: 100,
        step: 1,
        value: Math.round(this._gainValue(`layer:${name}`) * 100),
      });
    }

    controls.push(
      {
        id: "drops",
        label: this.drops.label,
        note: this.drops.note,
        min: 0,
        max: 100,
        step: 1,
        value: Math.round(this._gainValue("drops") * 100),
      },
      {
        id: "rate",
        label: "Drop Rate",
        note: "粒の発音頻度",
        min: 0,
        max: this.drops.maxRate,
        step: 1,
        value: this.values.get("rate"),
      },
      {
        id: "tone",
        label: "Drop Tone",
        note: "粒の高さ (%)",
        min: 40,
        max: 200,
        step: 1,
        value: this.values.get("tone"),
      }
    );

    if (this.preset.reverb) {
      controls.push({
        id: "reverb",
        label: "Reverb",
        note: "残響の量",
        min: 0,
        max: 100,
        step: 1,
        value: Math.round(this._gainValue("reverb") * 100),
      });
    }
    if (this.preset.thunder) {
      controls.push({
        id: "thunder",
        label: "Thunder",
        note: "雷鳴の音量",
        min: 0,
        max: 100,
        step: 1,
        value: Math.round(this._gainValue("thunder") * 100),
      });
    }
    if (this.preset.crush) {
      controls.push({
        id: "crush",
        label: "Bit Crush",
        note: "量子化ビット数",
        min: 2,
        max: 12,
        step: 1,
        value: this.values.get("crush"),
      });
    }
    if (this.preset.gust) {
      controls.push({
        id: "gust",
        label: "Gust",
        note: "風のうねり幅 (Hz)",
        min: 0,
        max: 2000,
        step: 10,
        value: this.values.get("gust"),
      });
    }

    return controls;
  }
}
