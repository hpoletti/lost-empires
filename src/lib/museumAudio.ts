/**
 * Procedural Web Audio API sound engine inspired by ancient civilizations
 * (Egypt, Persia, Mesopotamia, Rome).
 *
 * Dual-bus architecture:
 *  - musicBus (soft background level): 3.2s sandstone temple hall reverb, warm bowed
 *    harmonic drone, gentle desert breeze, and generative Hijaz/Phrygian modal echoes
 *  - sfxBus (clear, tactile foreground level): crisp dry desert sand cascades + grain
 *    micro-crackles on particle hover, damped antique bronze clicks & hover ticks,
 *    crystalline glass ripples, and multi-layered stone/wind/gong Gateway flight sweeps.
 */

import type { ExperienceStage } from "@/components/LostEmpiresWebGL";
import type { WorldId } from "@/lib/historicalData";

const ANCIENT_SCALES: Record<ExperienceStage, number[]> = {
  loading: [146.83, 220.0, 293.66, 311.13, 369.99, 440.0],
  hero: [146.83, 220.0, 293.66, 311.13, 369.99, 440.0, 466.16, 587.33],
  egypt: [146.83, 220.0, 293.66, 311.13, 369.99, 440.0, 587.33, 622.25],
  persia: [146.83, 196.0, 220.0, 293.66, 329.63, 392.0, 466.16, 554.37],
  gateway: [110.0, 146.83, 220.0, 293.66, 311.13, 440.0],
  monuments: [146.83, 220.0, 293.66, 369.99, 440.0, 523.25, 587.33],
};

interface StageAudioProfile {
  windFreq: number;
  windGain: number;
  droneFilterFreq: number;
  droneGain: number;
  melodyGain: number;
}

const STAGE_PROFILES: Record<ExperienceStage, StageAudioProfile> = {
  loading: { windFreq: 260, windGain: 0.11, droneFilterFreq: 190, droneGain: 0.085, melodyGain: 0.05 },
  hero: { windFreq: 290, windGain: 0.1, droneFilterFreq: 215, droneGain: 0.09, melodyGain: 0.062 },
  egypt: { windFreq: 370, windGain: 0.13, droneFilterFreq: 255, droneGain: 0.095, melodyGain: 0.07 },
  persia: { windFreq: 315, windGain: 0.12, droneFilterFreq: 230, droneGain: 0.098, melodyGain: 0.068 },
  gateway: { windFreq: 235, windGain: 0.17, droneFilterFreq: 310, droneGain: 0.125, melodyGain: 0.056 },
  monuments: { windFreq: 345, windGain: 0.12, droneFilterFreq: 245, droneGain: 0.092, melodyGain: 0.072 },
};

class MuseumAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;

  // Ambient continuous nodes
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  // Continuous granular desert-sand particle foley nodes (full-scale white noise)
  private sandFilter: BiquadFilterNode | null = null;
  private sandGain: GainNode | null = null;

  private pinkNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;

  private enabled = false;
  private userMuted = false;
  private currentStage: ExperienceStage = "hero";
  private melodyTimer: ReturnType<typeof setTimeout> | null = null;
  private lastHoverMs = 0;
  private lastRippleMs = 0;
  private lastPaintingMs = 0;
  private lastGrainTickMs = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Unlocks audio gracefully on the user's first gesture unless they explicitly muted it.
   * Returns true if audio is now active.
   */
  public unlockOnFirstGesture(): boolean {
    if (this.userMuted || this.enabled) return this.enabled;
    this.enable();
    return this.enabled;
  }

  public toggle(): boolean {
    if (!this.enabled) {
      this.userMuted = false;
      this.enable();
    } else {
      this.userMuted = true;
      this.disable();
    }
    return this.enabled;
  }

  private createImpulseResponse(ctx: AudioContext, durationSec = 3.0): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, 2.65);
        const white = (Math.random() * 2 - 1) * env;
        lp = lp * 0.68 + white * 0.32;
        data[i] = lp * 0.78;
      }
    }
    return impulse;
  }

  private createNoiseBuffers(ctx: AudioContext) {
    const length = ctx.sampleRate * 4;
    const pink = ctx.createBuffer(2, length, ctx.sampleRate);
    const white = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const pOut = pink.getChannelData(ch);
      const wOut = white.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, maxP = 0.001;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        wOut[i] = w;
        b0 = 0.996 * b0 + w * 0.032;
        b1 = 0.984 * b1 + w * 0.036;
        b2 = 0.945 * b2 + w * 0.052;
        const val = b0 + b1 + b2;
        pOut[i] = val;
        if (Math.abs(val) > maxP) maxP = Math.abs(val);
      }
      // Normalize pink noise to clean full range so filter gains are predictable & clear!
      const norm = 0.85 / maxP;
      for (let i = 0; i < length; i++) {
        pOut[i] *= norm;
      }
    }

    this.pinkNoiseBuffer = pink;
    this.whiteNoiseBuffer = white;
  }

  private initContext() {
    if (this.ctx || typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(16, ctx.currentTime);
    compressor.ratio.setValueAtTime(3.5, ctx.currentTime);
    compressor.attack.setValueAtTime(0.008, ctx.currentTime);
    compressor.release.setValueAtTime(0.22, ctx.currentTime);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.connect(compressor);
    compressor.connect(ctx.destination);

    // Separate balanced buses: subtle ambient music vs crystal-clear tactile SFX
    const musicBus = ctx.createGain();
    musicBus.gain.setValueAtTime(0.56, ctx.currentTime);
    musicBus.connect(master);

    const sfxBus = ctx.createGain();
    sfxBus.gain.setValueAtTime(1.0, ctx.currentTime);
    sfxBus.connect(master);

    // Sandstone temple hall reverb feeding master
    const reverb = ctx.createConvolver();
    reverb.buffer = this.createImpulseResponse(ctx, 3.0);
    const wetBus = ctx.createGain();
    wetBus.gain.setValueAtTime(0.55, ctx.currentTime);
    reverb.connect(wetBus);
    wetBus.connect(master);

    this.createNoiseBuffers(ctx);

    // 1. Atmospheric desert wind bed (routed to soft musicBus)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.pinkNoiseBuffer!;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.setValueAtTime(290, ctx.currentTime);
    windFilter.Q.setValueAtTime(0.95, ctx.currentTime);

    const windLfo = ctx.createOscillator();
    windLfo.frequency.setValueAtTime(0.075, ctx.currentTime);
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.setValueAtTime(55, ctx.currentTime);
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.1, ctx.currentTime);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(musicBus);
    windGain.connect(reverb);
    windSrc.start();

    // 2. Warm ancient temple harmonic drone (D2 + A2 + D3)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.setValueAtTime(215, ctx.currentTime);
    droneFilter.Q.setValueAtTime(1.1, ctx.currentTime);

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.09, ctx.currentTime);

    const droneLfo = ctx.createOscillator();
    droneLfo.frequency.setValueAtTime(0.055, ctx.currentTime);
    const droneLfoGain = ctx.createGain();
    droneLfoGain.gain.setValueAtTime(30, ctx.currentTime);
    droneLfo.connect(droneLfoGain);
    droneLfoGain.connect(droneFilter.frequency);
    droneLfo.start();

    const droneSpecs: Array<{ freq: number; type: OscillatorType; vol: number }> = [
      { freq: 73.42, type: "sine", vol: 0.52 },
      { freq: 110.0, type: "triangle", vol: 0.30 },
      { freq: 146.98, type: "sine", vol: 0.18 },
    ];
    for (const d of droneSpecs) {
      const osc = ctx.createOscillator();
      osc.type = d.type;
      osc.frequency.setValueAtTime(d.freq, ctx.currentTime);
      const g = ctx.createGain();
      g.gain.setValueAtTime(d.vol, ctx.currentTime);
      osc.connect(g);
      g.connect(droneFilter);
      osc.start();
    }

    droneFilter.connect(droneGain);
    droneGain.connect(musicBus);
    droneGain.connect(reverb);

    // 3. Continuous crisp dry desert-sand particle foley (full-scale white noise!)
    const sandSrc = ctx.createBufferSource();
    sandSrc.buffer = this.whiteNoiseBuffer!;
    sandSrc.loop = true;

    const sandHp = ctx.createBiquadFilter();
    sandHp.type = "highpass";
    sandHp.frequency.setValueAtTime(1400, ctx.currentTime);

    const sandFilter = ctx.createBiquadFilter();
    sandFilter.type = "bandpass";
    sandFilter.frequency.setValueAtTime(3200, ctx.currentTime);
    sandFilter.Q.setValueAtTime(1.15, ctx.currentTime);

    const sandGain = ctx.createGain();
    sandGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    sandSrc.connect(sandHp);
    sandHp.connect(sandFilter);
    sandFilter.connect(sandGain);
    sandGain.connect(sfxBus);
    sandGain.connect(reverb);
    sandSrc.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.musicBus = musicBus;
    this.sfxBus = sfxBus;
    this.reverbNode = reverb;
    this.windFilter = windFilter;
    this.windGain = windGain;
    this.droneFilter = droneFilter;
    this.droneGain = droneGain;
    this.sandFilter = sandFilter;
    this.sandGain = sandGain;
  }

  private enable() {
    this.initContext();
    if (!this.ctx || !this.masterGain) return;

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    // Low, refined cinema master volume with crystal-clear SFX headroom
    this.masterGain.gain.exponentialRampToValueAtTime(0.42, now + 0.85);

    this.enabled = true;
    this.applyStageProfile(this.currentStage, 0.8);
    this.scheduleAncientMotif(1200);
  }

  private disable() {
    this.enabled = false;
    if (this.melodyTimer) {
      clearTimeout(this.melodyTimer);
      this.melodyTimer = null;
    }
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
  }

  private scheduleAncientMotif(delayMs?: number) {
    if (this.melodyTimer) clearTimeout(this.melodyTimer);
    if (!this.enabled) return;

    const wait = delayMs ?? 3600 + Math.random() * 4200;
    this.melodyTimer = setTimeout(() => {
      if (!this.enabled || !this.ctx || !this.reverbNode || !this.musicBus) return;
      this.playAncientMotifNote();
      if (Math.random() < 0.44) {
        setTimeout(() => {
          if (this.enabled) this.playAncientMotifNote(true);
        }, 720 + Math.random() * 640);
      }
      this.scheduleAncientMotif();
    }, wait);
  }

  private playAncientMotifNote(isEcho = false) {
    if (!this.ctx || !this.reverbNode || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const scale = ANCIENT_SCALES[this.currentStage] ?? ANCIENT_SCALES.hero;
    const profile = STAGE_PROFILES[this.currentStage] ?? STAGE_PROFILES.hero;
    const freq = scale[Math.floor(Math.random() * scale.length)];

    const isBreathFlute = Math.random() < 0.48;
    const osc = this.ctx.createOscillator();
    const oscOver = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (isBreathFlute) {
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * 0.996, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.35);
      oscOver.type = "triangle";
      oscOver.frequency.setValueAtTime(freq * 2, now);

      filt.type = "lowpass";
      filt.frequency.setValueAtTime(980, now);

      const peak = profile.melodyGain * (isEcho ? 0.55 : 0.88);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.3);

      const overGain = this.ctx.createGain();
      overGain.gain.setValueAtTime(0.14, now);

      osc.connect(filt);
      oscOver.connect(overGain);
      overGain.connect(filt);
      filt.connect(gain);
      gain.connect(this.reverbNode);

      osc.start(now);
      oscOver.start(now);
      osc.stop(now + 4.5);
      oscOver.stop(now + 4.5);
    } else {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      oscOver.type = "sine";
      oscOver.frequency.setValueAtTime(freq * 1.5, now);

      filt.type = "lowpass";
      filt.frequency.setValueAtTime(1750, now);
      filt.frequency.exponentialRampToValueAtTime(440, now + 2.4);

      const peak = profile.melodyGain * (isEcho ? 0.65 : 1.0);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);

      const overGain = this.ctx.createGain();
      overGain.gain.setValueAtTime(0.16, now);

      osc.connect(filt);
      oscOver.connect(overGain);
      overGain.connect(filt);
      filt.connect(gain);
      gain.connect(this.musicBus);
      gain.connect(this.reverbNode);

      osc.start(now);
      oscOver.start(now);
      osc.stop(now + 3.4);
      oscOver.stop(now + 3.4);
    }
  }

  private applyStageProfile(stage: ExperienceStage, rampSec = 1.6) {
    if (!this.ctx || !this.windFilter || !this.windGain || !this.droneFilter || !this.droneGain) {
      return;
    }
    const p = STAGE_PROFILES[stage] ?? STAGE_PROFILES.hero;
    const now = this.ctx.currentTime;
    const tau = rampSec * 0.35;
    this.windFilter.frequency.setTargetAtTime(p.windFreq, now, tau);
    this.windGain.gain.setTargetAtTime(p.windGain, now, tau);
    this.droneFilter.frequency.setTargetAtTime(p.droneFilterFreq, now, tau);
    this.droneGain.gain.setTargetAtTime(p.droneGain, now, tau);
  }

  public setStageMood(stage: ExperienceStage) {
    this.currentStage = stage;
    if (!this.enabled) return;
    this.applyStageProfile(stage, 1.8);
  }

  /**
   * Clear, tactile dry desert-sand cascading sound when cursor moves across particles.
   * Combines continuous granular hiss + delicate individual falling grain micro-crackles!
   */
  public updateSandMotion(intensity: number, speed: number) {
    if (!this.enabled || !this.ctx || !this.sandGain || !this.sandFilter) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, intensity));

    // Audible, organic dry sand rush (silences swiftly when cursor leaves the figure silhouette!)
    const targetGain = clamped > 0.015 ? 0.0001 + Math.pow(clamped, 0.85) * 0.34 : 0.0001;
    const targetFreq = 2200 + Math.min(speed, 8) * 340;
    this.sandGain.gain.setTargetAtTime(targetGain, now, clamped > 0.02 ? 0.035 : 0.065);
    this.sandFilter.frequency.setTargetAtTime(targetFreq, now, 0.06);

    // Individual cascading sand-grain micro-crackles while actively scattering particles
    const nowMs = performance.now();
    if (clamped > 0.08 && nowMs - this.lastGrainTickMs > 48 + Math.random() * 42) {
      this.lastGrainTickMs = nowMs;
      this.playSandGrainSpark(clamped);
    }
  }

  private playSandGrainSpark(intensity: number) {
    if (!this.ctx || !this.whiteNoiseBuffer || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;

    const filt = this.ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(3400 + Math.random() * 3400, now);
    filt.Q.setValueAtTime(3.2, now);

    const g = this.ctx.createGain();
    const peak = 0.06 + intensity * 0.14;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxBus);
    src.start(now, Math.random() * 3.5, 0.04);
  }

  /** Clear, refined antique bronze/parchment hover tick for buttons & links */
  public playHoverTick() {
    if (!this.enabled || !this.ctx || !this.sfxBus || !this.reverbNode) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHoverMs < 75) return;
    this.lastHoverMs = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(740 + Math.random() * 30, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.075);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    gain.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Soft brushed canvas & museum air whisper when hovering a hero oil painting */
  public playPaintingHover() {
    if (!this.enabled || !this.ctx || !this.pinkNoiseBuffer || !this.sfxBus || !this.reverbNode) {
      return;
    }
    const nowMs = performance.now();
    if (nowMs - this.lastPaintingMs < 200) return;
    this.lastPaintingMs = nowMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;

    const filt = this.ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(760, now);
    filt.frequency.exponentialRampToValueAtTime(1450, now + 0.22);
    filt.Q.setValueAtTime(1.8, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.15, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxBus);
    g.connect(this.reverbNode);
    src.start(now, Math.random() * 2.5, 0.36);

    // Subtle warm wood-frame resonant note
    const wood = this.ctx.createOscillator();
    const wg = this.ctx.createGain();
    wood.type = "sine";
    wood.frequency.setValueAtTime(220, now);
    wood.frequency.exponentialRampToValueAtTime(175, now + 0.14);
    wg.gain.setValueAtTime(0.0001, now);
    wg.gain.exponentialRampToValueAtTime(0.06, now + 0.015);
    wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    wood.connect(wg);
    wg.connect(this.sfxBus);
    wood.start(now);
    wood.stop(now + 0.2);
  }

  /** Translucent crystalline resonance when hovering Egypt or Persia 3D crystal */
  public playCrystalHover(world: WorldId) {
    if (!this.enabled || !this.ctx || !this.reverbNode || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const base = world === "egypt" ? 587.33 : 523.25;

    [1, 1.5, 2.01].forEach((mult, idx) => {
      if (!this.ctx || !this.reverbNode || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base * mult, now);
      osc.frequency.exponentialRampToValueAtTime(base * mult * 0.996, now + 1.15);

      const peak = 0.13 / (idx + 1);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.03 + idx * 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

      osc.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.reverbNode);
      osc.start(now);
      osc.stop(now + 1.42);
    });
  }

  /** Delicate liquid-glass harmonic shimmer while stirring crystal facets */
  public playCrystalRipple(speed: number) {
    if (!this.enabled || !this.ctx || !this.reverbNode || !this.sfxBus) return;
    const nowMs = performance.now();
    if (nowMs - this.lastRippleMs < 165 || speed < 0.22) return;
    this.lastRippleMs = nowMs;

    const now = this.ctx.currentTime;
    const scale = ANCIENT_SCALES[this.currentStage] ?? ANCIENT_SCALES.egypt;
    const note = scale[2 + Math.floor(Math.random() * (scale.length - 2))] * 2;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(note, now);
    osc.frequency.exponentialRampToValueAtTime(note * 1.014, now + 0.28);

    const peak = Math.min(0.095, 0.04 + speed * 0.012);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

    osc.connect(g);
    g.connect(this.sfxBus);
    g.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  /** Crisp, unmistakable antique bronze & carved wood click for every button/link */
  public playClick() {
    if (!this.enabled || !this.ctx || !this.sfxBus || !this.reverbNode) return;
    const now = this.ctx.currentTime;

    // 1. Tactile crisp attack tap
    const tap = this.ctx.createOscillator();
    const tapG = this.ctx.createGain();
    tap.type = "triangle";
    tap.frequency.setValueAtTime(980, now);
    tap.frequency.exponentialRampToValueAtTime(310, now + 0.042);

    tapG.gain.setValueAtTime(0.0001, now);
    tapG.gain.exponentialRampToValueAtTime(0.22, now + 0.004);
    tapG.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    tap.connect(tapG);
    tapG.connect(this.sfxBus);
    tap.start(now);
    tap.stop(now + 0.075);

    // 2. Warm resonant bronze harmonic tail
    const ring = this.ctx.createOscillator();
    const ringG = this.ctx.createGain();
    ring.type = "sine";
    ring.frequency.setValueAtTime(440, now);
    ring.frequency.exponentialRampToValueAtTime(434, now + 0.34);

    ringG.gain.setValueAtTime(0.0001, now);
    ringG.gain.exponentialRampToValueAtTime(0.095, now + 0.012);
    ringG.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    ring.connect(ringG);
    ringG.connect(this.sfxBus);
    ringG.connect(this.reverbNode);
    ring.start(now);
    ring.stop(now + 0.42);
  }

  /** Subtle menu drawer open/close resonance */
  public playMenuToggle(opening: boolean) {
    if (!this.enabled || !this.ctx || !this.reverbNode || !this.sfxBus) return;
    this.playClick();
    const now = this.ctx.currentTime;
    const f1 = opening ? 293.66 : 440.0;
    const f2 = opening ? 440.0 : 293.66;

    [f1, f2].forEach((freq, i) => {
      if (!this.ctx || !this.reverbNode || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      g.gain.setValueAtTime(0.0001, now + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.095, now + i * 0.065 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.58);
      osc.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.reverbNode);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.64);
    });
  }

  /** Entering or returning from Egypt / Persia historical detail view */
  public playDetailTransition(entering: boolean, world?: WorldId) {
    if (!this.enabled || !this.ctx || !this.reverbNode || !this.sfxBus || !this.pinkNoiseBuffer) {
      return;
    }
    this.playClick();
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(entering ? 340 : 1250, now);
    filt.frequency.exponentialRampToValueAtTime(entering ? 1350 : 300, now + 0.8);
    filt.Q.setValueAtTime(1.3, now);

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.exponentialRampToValueAtTime(0.22, now + 0.2);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    src.connect(filt);
    filt.connect(ng);
    ng.connect(this.sfxBus);
    ng.connect(this.reverbNode);
    src.start(now, Math.random() * 1.5, 0.96);

    const root = world === "persia" ? 246.94 : 293.66;
    const ratios = entering ? [1, 1.5, 2] : [1.5, 1];
    ratios.forEach((r, idx) => {
      if (!this.ctx || !this.reverbNode || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(root * r, now + idx * 0.055);
      g.gain.setValueAtTime(0.0001, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.12 / (idx + 1), now + idx * 0.055 + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 1.7);
      osc.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.reverbNode);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 1.8);
    });
  }

  /** Cinematic multi-layered soundscape for camera & Gateway ring flight transitions */
  public playStageTransition(from: ExperienceStage, to: ExperienceStage) {
    this.setStageMood(to);
    if (
      !this.enabled ||
      !this.ctx ||
      !this.reverbNode ||
      !this.sfxBus ||
      !this.pinkNoiseBuffer ||
      !this.whiteNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;

    const isTunnelFlight =
      (from === "gateway" && to === "monuments") ||
      (from === "monuments" && to === "gateway");
    const isEnteringGateway = to === "gateway" && from !== "monuments";

    if (isTunnelFlight) {
      // FULL ENTERING-A-TUNNEL EXPERIENCE: hollow cylindrical cavity resonance,
      // pressure sub-swell, AND 5 sequential Doppler ring pass-by whooshes!
      this.playTunnelFlightEffect(from === "gateway" && to === "monuments");
      return;
    }

    if (isEnteringGateway) {
      // Approaching & opening into the hollow ancient stone tunnel mouth
      this.playTunnelEntranceEffect();
      return;
    }

    // Standard stage transitions (Hero <-> Egypt <-> Persia)
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.Q.setValueAtTime(1.45, now);

    if (from === "hero" && to === "egypt") {
      filt.frequency.setValueAtTime(520, now);
      filt.frequency.exponentialRampToValueAtTime(2400, now + 0.5);
      filt.frequency.exponentialRampToValueAtTime(420, now + 1.3);
    } else {
      filt.frequency.setValueAtTime(420, now);
      filt.frequency.exponentialRampToValueAtTime(1180, now + 0.42);
      filt.frequency.exponentialRampToValueAtTime(360, now + 1.1);
    }

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.22, now + 0.34);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    src.connect(filt);
    filt.connect(noiseGain);
    noiseGain.connect(this.sfxBus);
    noiseGain.connect(this.reverbNode);
    src.start(now, Math.random() * 1.5, 1.45);

    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(110.0, now);
    sub.frequency.exponentialRampToValueAtTime(98.0, now + 1.1);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.exponentialRampToValueAtTime(0.11, now + 0.28);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
    sub.connect(subG);
    subG.connect(this.sfxBus);
    subG.connect(this.reverbNode);
    sub.start(now);
    sub.stop(now + 1.32);

    const pitches: Record<ExperienceStage, number> = {
      loading: 220,
      hero: 293.66,
      egypt: 311.13,
      persia: 369.99,
      gateway: 220.0,
      monuments: 440.0,
    };
    this.playChime(pitches[to], 0.14);
  }

  /** Hollow stone tunnel mouth opening as the concentric Gateway appears ahead */
  private playTunnelEntranceEffect() {
    if (!this.ctx || !this.reverbNode || !this.sfxBus || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;

    // Hollow cylindrical tube resonance drawing the listener toward the portal
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;

    const cavity1 = this.ctx.createBiquadFilter();
    cavity1.type = "bandpass";
    cavity1.frequency.setValueAtTime(210, now);
    cavity1.frequency.exponentialRampToValueAtTime(390, now + 0.9);
    cavity1.Q.setValueAtTime(5.2, now);

    const cavity2 = this.ctx.createBiquadFilter();
    cavity2.type = "bandpass";
    cavity2.frequency.setValueAtTime(520, now);
    cavity2.frequency.exponentialRampToValueAtTime(840, now + 0.95);
    cavity2.Q.setValueAtTime(4.5, now);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.exponentialRampToValueAtTime(0.32, now + 0.45);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.exponentialRampToValueAtTime(0.18, now + 0.5);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);

    src.connect(cavity1);
    src.connect(cavity2);
    cavity1.connect(g1);
    cavity2.connect(g2);
    g1.connect(this.sfxBus);
    g1.connect(this.reverbNode);
    g2.connect(this.sfxBus);
    g2.connect(this.reverbNode);
    src.start(now, Math.random() * 1.2, 1.65);

    // Deep resonant stone-portal hum
    const hum = this.ctx.createOscillator();
    const humG = this.ctx.createGain();
    hum.type = "triangle";
    hum.frequency.setValueAtTime(82.41, now);
    hum.frequency.exponentialRampToValueAtTime(110.0, now + 1.2);
    humG.gain.setValueAtTime(0.0001, now);
    humG.gain.exponentialRampToValueAtTime(0.18, now + 0.4);
    humG.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    hum.connect(humG);
    humG.connect(this.sfxBus);
    humG.connect(this.reverbNode);
    hum.start(now);
    hum.stop(now + 1.68);

    this.playChime(220.0, 0.14);
  }

  /**
   * Unmistakable cinematic "entering and zooming through an ancient stone tunnel" SFX:
   *  1. Hollow cylindrical tunnel-cavity air pressure rush (dual resonant tube formants)
   *  2. 5 staggered Doppler ring pass-by whooshes as each bronze ring rushes past the lens
   *  3. Deep stone-cavern acoustic pressure swell + temple emergence harmonic
   */
  private playTunnelFlightEffect(forward: boolean) {
    if (
      !this.ctx ||
      !this.reverbNode ||
      !this.sfxBus ||
      !this.whiteNoiseBuffer ||
      !this.pinkNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;

    // 1. Hollow cylindrical tunnel tube airflow (dual resonant cavity formants!)
    const tubeSrc = this.ctx.createBufferSource();
    tubeSrc.buffer = this.pinkNoiseBuffer;

    const tubeF1 = this.ctx.createBiquadFilter();
    tubeF1.type = "bandpass";
    tubeF1.Q.setValueAtTime(6.0, now);
    tubeF1.frequency.setValueAtTime(forward ? 210 : 540, now);
    tubeF1.frequency.exponentialRampToValueAtTime(forward ? 620 : 280, now + 0.62);
    tubeF1.frequency.exponentialRampToValueAtTime(forward ? 240 : 480, now + 1.48);

    const tubeF2 = this.ctx.createBiquadFilter();
    tubeF2.type = "bandpass";
    tubeF2.Q.setValueAtTime(5.2, now);
    tubeF2.frequency.setValueAtTime(forward ? 460 : 1120, now);
    tubeF2.frequency.exponentialRampToValueAtTime(forward ? 1280 : 540, now + 0.62);
    tubeF2.frequency.exponentialRampToValueAtTime(forward ? 420 : 960, now + 1.48);

    const tubeGain = this.ctx.createGain();
    tubeGain.gain.setValueAtTime(0.0001, now);
    tubeGain.gain.exponentialRampToValueAtTime(0.42, now + 0.34);
    tubeGain.gain.exponentialRampToValueAtTime(0.28, now + 0.95);
    tubeGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.56);

    tubeSrc.connect(tubeF1);
    tubeSrc.connect(tubeF2);
    tubeF1.connect(tubeGain);
    tubeF2.connect(tubeGain);
    tubeGain.connect(this.sfxBus);
    tubeGain.connect(this.reverbNode);
    tubeSrc.start(now, Math.random() * 1.2, 1.64);

    // 2. Sequential Doppler ring pass-by whooshes synced to the 5 concentric tunnel rings!
    const ringDelays = [0.1, 0.27, 0.45, 0.64, 0.86];
    ringDelays.forEach((delay, idx) => {
      if (!this.ctx || !this.whiteNoiseBuffer || !this.sfxBus || !this.reverbNode) return;
      const t0 = now + delay;
      const rSrc = this.ctx.createBufferSource();
      rSrc.buffer = this.whiteNoiseBuffer;

      // Classic Doppler pass-by sweep: high rushing approach -> sudden low-pass drop past ears!
      const doppler = this.ctx.createBiquadFilter();
      doppler.type = "bandpass";
      doppler.Q.setValueAtTime(2.6, t0);
      const peakHz = (forward ? 1400 : 1100) + idx * 140;
      doppler.frequency.setValueAtTime(peakHz * 0.65, t0);
      doppler.frequency.exponentialRampToValueAtTime(peakHz, t0 + 0.08);
      doppler.frequency.exponentialRampToValueAtTime(220, t0 + 0.28);

      const rg = this.ctx.createGain();
      const vol = 0.16 + idx * 0.025;
      rg.gain.setValueAtTime(0.0001, t0);
      rg.gain.exponentialRampToValueAtTime(vol, t0 + 0.075);
      rg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);

      rSrc.connect(doppler);
      doppler.connect(rg);
      rg.connect(this.sfxBus);
      rg.connect(this.reverbNode);
      rSrc.start(t0, Math.random() * 2.5, 0.34);
    });

    // 3. Visceral enclosed-tunnel acoustic pressure sub-swell (audible harmonic warmth)
    const cavFilt = this.ctx.createBiquadFilter();
    cavFilt.type = "lowpass";
    cavFilt.frequency.setValueAtTime(170, now);
    cavFilt.frequency.exponentialRampToValueAtTime(520, now + 0.58);
    cavFilt.frequency.exponentialRampToValueAtTime(140, now + 1.52);

    const cavGain = this.ctx.createGain();
    cavGain.gain.setValueAtTime(0.0001, now);
    cavGain.gain.exponentialRampToValueAtTime(0.32, now + 0.32);
    cavGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.58);

    [
      { f0: 82.41, f1: forward ? 123.47 : 65.41, type: "sawtooth" as OscillatorType, v: 0.4 },
      { f0: 146.83, f1: forward ? 196.0 : 110.0, type: "triangle" as OscillatorType, v: 0.38 },
      { f0: 220.0, f1: forward ? 293.66 : 164.81, type: "sine" as OscillatorType, v: 0.24 },
    ].forEach((oscCfg) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = oscCfg.type;
      osc.frequency.setValueAtTime(oscCfg.f0, now);
      osc.frequency.exponentialRampToValueAtTime(oscCfg.f1, now + 0.72);
      osc.frequency.exponentialRampToValueAtTime(oscCfg.f0 * 0.92, now + 1.48);
      og.gain.setValueAtTime(oscCfg.v, now);
      osc.connect(og);
      og.connect(cavFilt);
      osc.start(now);
      osc.stop(now + 1.62);
    });

    cavFilt.connect(cavGain);
    cavGain.connect(this.sfxBus);
    cavGain.connect(this.reverbNode);

    // Warm emergence resonance chord as you exit the tunnel into the Monument chamber
    setTimeout(() => {
      if (this.enabled) {
        this.playChime(forward ? 369.99 : 220.0, 0.14);
      }
    }, 520);
  }

  /** Clear granular sand-dissolve whoosh + ancient temple bell for Monument morphing */
  public playMonumentMorph(index: number) {
    if (!this.enabled || !this.ctx || !this.reverbNode || !this.sfxBus || !this.whiteNoiseBuffer) {
      return;
    }
    this.playClick();
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.Q.setValueAtTime(1.3, now);
    filt.frequency.setValueAtTime(1200, now);
    filt.frequency.exponentialRampToValueAtTime(3600, now + 0.45);
    filt.frequency.exponentialRampToValueAtTime(1400, now + 1.25);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.28, now + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxBus);
    g.connect(this.reverbNode);
    src.start(now, Math.random() * 1.5, 1.42);

    const bellNotes = [293.66, 369.99, 440.0];
    this.playChime(bellNotes[index % bellNotes.length], 0.16);
  }

  /** Warm resonant antique bronze temple chime bathed in stone-hall reverb */
  public playChime(pitchHz = 293.66, peakGain = 0.15) {
    if (!this.enabled || !this.ctx || !this.reverbNode || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    [
      { mult: 1.0, vol: peakGain, dur: 2.2 },
      { mult: 2.0, vol: peakGain * 0.28, dur: 1.35 },
      { mult: 2.756, vol: peakGain * 0.14, dur: 0.85 },
    ].forEach((p) => {
      if (!this.ctx || !this.reverbNode || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(pitchHz * p.mult, now);
      osc.frequency.exponentialRampToValueAtTime(pitchHz * p.mult * 0.994, now + p.dur);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(p.vol, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);

      osc.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.reverbNode);
      osc.start(now);
      osc.stop(now + p.dur + 0.08);
    });
  }
}

export const museumAudio = new MuseumAudioEngine();
