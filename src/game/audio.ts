/**
 * Procedural Web Audio synthesizer for Pinepeak Plow.
 * All sounds are generated at runtime—zero external audio files.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private plowFilter: BiquadFilterNode | null = null;
  private plowGain: GainNode | null = null;

  private driftFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;

  private boostGain: GainNode | null = null;

  private muted = false;
  private initialized = false;
  private lastTickTime = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for snow crunch, drift spray, and turbo whoosh
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // 1) Engine purr (two detuned warm waves through low-pass filter)
      this.engineOscA = this.ctx.createOscillator();
      this.engineOscB = this.ctx.createOscillator();
      this.engineOscA.type = 'sawtooth';
      this.engineOscB.type = 'triangle';
      this.engineOscA.frequency.value = 54;
      this.engineOscB.frequency.value = 108;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 190;
      this.engineFilter.Q.value = 2.1;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      const oscBGain = this.ctx.createGain();
      oscBGain.gain.value = 0.45;

      this.engineOscA.connect(this.engineFilter);
      this.engineOscB.connect(oscBGain);
      oscBGain.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.engineOscA.start();
      this.engineOscB.start();

      // 2) Continuous snow plow crunch/scrape loop
      const plowNoise = this.ctx.createBufferSource();
      plowNoise.buffer = this.noiseBuffer;
      plowNoise.loop = true;
      this.plowFilter = this.ctx.createBiquadFilter();
      this.plowFilter.type = 'bandpass';
      this.plowFilter.frequency.value = 920;
      this.plowFilter.Q.value = 0.85;
      this.plowGain = this.ctx.createGain();
      this.plowGain.gain.value = 0;
      plowNoise.connect(this.plowFilter);
      this.plowFilter.connect(this.plowGain);
      this.plowGain.connect(this.masterGain);
      plowNoise.start();

      // 3) Drift powder whoosh loop
      const driftNoise = this.ctx.createBufferSource();
      driftNoise.buffer = this.noiseBuffer;
      driftNoise.loop = true;
      this.driftFilter = this.ctx.createBiquadFilter();
      this.driftFilter.type = 'bandpass';
      this.driftFilter.frequency.value = 1650;
      this.driftFilter.Q.value = 2.2;
      this.driftGain = this.ctx.createGain();
      this.driftGain.gain.value = 0;
      driftNoise.connect(this.driftFilter);
      this.driftFilter.connect(this.driftGain);
      this.driftGain.connect(this.masterGain);
      driftNoise.start();

      // 4) Turbo boost whistle
      const boostNoise = this.ctx.createBufferSource();
      boostNoise.buffer = this.noiseBuffer;
      boostNoise.loop = true;
      const boostFilter = this.ctx.createBiquadFilter();
      boostFilter.type = 'highpass';
      boostFilter.frequency.value = 1100;
      this.boostGain = this.ctx.createGain();
      this.boostGain.gain.value = 0;
      boostNoise.connect(boostFilter);
      boostFilter.connect(this.boostGain);
      this.boostGain.connect(this.masterGain);
      boostNoise.start();

      this.initialized = true;
    } catch {
      // gracefully ignore audio failures
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateContinuous(
    active: boolean,
    speedNorm: number,
    snowClearingRate: number,
    driftIntensity: number,
    boosting: boolean,
  ): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!active) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.plowGain?.gain.setTargetAtTime(0, now, 0.08);
      this.driftGain?.gain.setTargetAtTime(0, now, 0.08);
      this.boostGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const clampedSpeed = Math.min(1.4, Math.max(0, speedNorm));
    const baseFreq = 48 + clampedSpeed * 74 + (boosting ? 22 : 0);
    this.engineOscA?.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOscB?.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.06);
    this.engineFilter?.frequency.setTargetAtTime(160 + clampedSpeed * 420 + (boosting ? 280 : 0), now, 0.06);
    this.engineGain?.gain.setTargetAtTime(0.065 + clampedSpeed * 0.065, now, 0.06);

    const plowVol = Math.min(0.28, snowClearingRate * 0.24);
    this.plowGain?.gain.setTargetAtTime(plowVol, now, 0.045);
    this.plowFilter?.frequency.setTargetAtTime(680 + clampedSpeed * 620 + Math.sin(now * 24) * 140, now, 0.04);

    const driftVol = Math.min(0.22, driftIntensity * 0.19);
    this.driftGain?.gain.setTargetAtTime(driftVol, now, 0.05);
    this.driftFilter?.frequency.setTargetAtTime(1200 + driftIntensity * 1400, now, 0.05);

    this.boostGain?.gain.setTargetAtTime(boosting ? 0.11 : 0, now, 0.05);
  }

  public playHorn(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Cheerful two-tone alpine truck horn ("HONK-HONK!")
    [0, 0.21].forEach((offset, idx) => {
      const dur = idx === 0 ? 0.15 : 0.24;
      const freqs = [311.13, 392.0]; // D#4 + G4
      freqs.forEach((f) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f * (idx === 1 ? 1.01 : 1), now + offset);
        filter.type = 'lowpass';
        filter.frequency.value = 1100;
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.linearRampToValueAtTime(0.11, now + offset + 0.02);
        gain.gain.setValueAtTime(0.095, now + offset + dur - 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      });
    });
  }

  public playDriftTick(multiplier: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTickTime < 0.09) return;
    this.lastTickTime = now;

    // Bright playful marimba/bell chime stepping up pentatonic scale with multiplier
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];
    const freq = scale[Math.min(scale.length - 1, Math.max(0, multiplier - 1))];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playComboBank(multiplier: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = multiplier >= 5
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : multiplier >= 3
      ? [523.25, 659.25, 783.99, 1046.5]
      : [440, 554.37, 659.25];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.042;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [783.99, 1046.5, 1318.51].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  public playSnowmanBonk(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Playful pop-poof + rubbery squeak descending-then-up
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.2);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);

    // Snow puff burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.18);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.22, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      src.connect(filter);
      filter.connect(ng);
      ng.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.22);
    }
  }

  public playBump(intensity = 0.7): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(1, Math.max(0.2, intensity));
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.14);
    gain.gain.setValueAtTime(0.24 * amp, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playUpgrade(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Crisp wrench clink + happy rising triad
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.05;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.08 : 0.15, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playVictory(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Alpine bell victory fanfare
    const melody = [
      { f: 523.25, t: 0.0, d: 0.35 },
      { f: 659.25, t: 0.12, d: 0.35 },
      { f: 783.99, t: 0.24, d: 0.4 },
      { f: 1046.5, t: 0.4, d: 0.9 },
      { f: 783.99, t: 0.4, d: 0.7 },
      { f: 659.25, t: 0.4, d: 0.7 },
    ];
    melody.forEach((n) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.16, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.03);
    });
  }

  public dispose(): void {
    try {
      this.engineOscA?.stop();
      this.engineOscB?.stop();
      if (this.ctx) {
        void this.ctx.close();
      }
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
