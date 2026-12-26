/* Procedural Web Audio engine synthesizer for Horizon Drive (safe mute & gesture unlock) */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  const M = HD.Math;

  function makeDistCurve(amount) {
    const n = 512, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 1.6) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  function AudioEngine() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.initialized = false;
    this.osc1 = null;
    this.osc2 = null;
    this.osc3 = null;
    this.subOsc = null;
    this.engineFilter = null;
    this.formantFilter = null;
    this.engineGain = null;
    this.turboOsc = null;
    this.turboGain = null;
    this.tireFilter = null;
    this.tireGain = null;
    this.gravelFilter = null;
    this.gravelGain = null;
    this.windGain = null;
    this.hornOsc = null;
    this.hornGain = null;
    this.lastGear = 1;
    this.lastThrottle = 0;
    this.popCooldown = 0;
  }

  AudioEngine.prototype.unlock = function () {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    try {
      const ctx = new AC();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.34;
      master.connect(ctx.destination);
      this.master = master;

      // BMW S58 Inline-6 / GT3 Exhaust Chain:
      // 4 firing harmonics -> soft WaveShaper rasp -> resonant lowpass -> chest formant -> gain
      const preMix = ctx.createGain();
      preMix.gain.value = 0.65;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDistCurve(10);
      shaper.oversample = '2x';

      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 520;
      engineFilter.Q.value = 2.2;

      const formantFilter = ctx.createBiquadFilter();
      formantFilter.type = 'peaking';
      formantFilter.frequency.value = 280;
      formantFilter.Q.value = 1.8;
      formantFilter.gain.value = 6.5;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;

      preMix.connect(shaper);
      shaper.connect(engineFilter);
      engineFilter.connect(formantFilter);
      formantFilter.connect(engineGain);
      engineGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 58;
      osc1.connect(preMix);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 87; // 1.5x inline-6 signature growl
      const g2 = ctx.createGain();
      g2.gain.value = 0.62;
      osc2.connect(g2);
      g2.connect(preMix);

      const osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      osc3.frequency.value = 174; // 3x GT3 upper exhaust bark
      const g3 = ctx.createGain();
      g3.gain.value = 0.24;
      osc3.connect(g3);
      g3.connect(preMix);

      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.value = 29; // deep chest bass punch
      const gs = ctx.createGain();
      gs.gain.value = 0.78;
      subOsc.connect(gs);
      gs.connect(preMix);

      osc1.start();
      osc2.start();
      osc3.start();
      subOsc.start();

      // Subtle twin-turbo spool whistle
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1400;
      const turboFilter = ctx.createBiquadFilter();
      turboFilter.type = 'bandpass';
      turboFilter.frequency.value = 2600;
      turboFilter.Q.value = 2.5;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboFilter);
      turboFilter.connect(turboGain);
      turboGain.connect(master);
      turboOsc.start();

      this.osc1 = osc1;
      this.osc2 = osc2;
      this.osc3 = osc3;
      this.subOsc = subOsc;
      this.engineFilter = engineFilter;
      this.formantFilter = formantFilter;
      this.engineGain = engineGain;
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      // Shared white noise buffer for tire screech, gravel hiss, wind, impacts, BOV
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = noiseBuf;

      // Asphalt tire screech (narrow bandpass)
      const tSrc = ctx.createBufferSource();
      tSrc.buffer = noiseBuf;
      tSrc.loop = true;
      const tFilter = ctx.createBiquadFilter();
      tFilter.type = 'bandpass';
      tFilter.frequency.value = 1250;
      tFilter.Q.value = 6.5;
      const tGain = ctx.createGain();
      tGain.gain.value = 0;
      tSrc.connect(tFilter);
      tFilter.connect(tGain);
      tGain.connect(master);
      tSrc.start();
      this.tireFilter = tFilter;
      this.tireGain = tGain;

      // Gravel / grass / sand hiss
      const gSrc = ctx.createBufferSource();
      gSrc.buffer = noiseBuf;
      gSrc.loop = true;
      const gFilter = ctx.createBiquadFilter();
      gFilter.type = 'bandpass';
      gFilter.frequency.value = 680;
      gFilter.Q.value = 1.2;
      const gGain = ctx.createGain();
      gGain.gain.value = 0;
      gSrc.connect(gFilter);
      gFilter.connect(gGain);
      gGain.connect(master);
      gSrc.start();
      this.gravelFilter = gFilter;
      this.gravelGain = gGain;

      // Aerodynamic wind rush
      const wSrc = ctx.createBufferSource();
      wSrc.buffer = noiseBuf;
      wSrc.loop = true;
      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'highpass';
      wFilter.frequency.value = 500;
      const wGain = ctx.createGain();
      wGain.gain.value = 0;
      wSrc.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(master);
      wSrc.start();
      this.windGain = wGain;

      // Dual-tone horn
      const hGain = ctx.createGain();
      hGain.gain.value = 0;
      hGain.connect(master);
      const h1 = ctx.createOscillator();
      const h2 = ctx.createOscillator();
      h1.type = 'sawtooth';
      h2.type = 'sawtooth';
      h1.frequency.value = 392;
      h2.frequency.value = 494;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'lowpass';
      hFilter.frequency.value = 1400;
      h1.connect(hFilter);
      h2.connect(hFilter);
      hFilter.connect(hGain);
      h1.start();
      h2.start();
      this.hornGain = hGain;

      this.initialized = true;
    } catch (e) {
      // Gracefully fail without audio
    }
  };

  AudioEngine.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.34, this.ctx.currentTime, 0.03);
    }
  };

  AudioEngine.prototype.playTurboBOV = function () {
    if (!this.initialized || !this.ctx || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 3.2;
    f.frequency.setValueAtTime(3400, now);
    f.frequency.exponentialRampToValueAtTime(1400, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 0.26);
  };

  AudioEngine.prototype.update = function (state, dt) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.popCooldown > 0) this.popCooldown -= dt;

    const rpmNorm = M.clamp((state.rpm - 850) / 7600, 0, 1.1);
    const toneScale = state.carTone || 1.0;
    // Slight deep burble wobble at idle for authentic GT3 camshaft feel
    const idleLope = (state.throttle < 0.08 && rpmNorm < 0.14) ? Math.sin(now * 26) * 2.2 : 0;
    const baseFreq = (42 + rpmNorm * 138 + idleLope) * toneScale;

    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.025);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.503, now, 0.025);
    this.osc3.frequency.setTargetAtTime(baseFreq * 2.995, now, 0.025);
    this.subOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.025);

    const filterCut = 310 + rpmNorm * 1750 + (state.throttle * 680) + (state.boostActive ? 720 : 0);
    this.engineFilter.frequency.setTargetAtTime(filterCut, now, 0.035);
    this.formantFilter.frequency.setTargetAtTime(210 + rpmNorm * 420, now, 0.045);

    const engOn = state.engineOn !== false && !state.paused;
    const engVol = !engOn
      ? 0.0
      : (0.14 + rpmNorm * 0.22 + state.throttle * 0.17 + (state.boostActive ? 0.11 : 0));
    this.engineGain.gain.setTargetAtTime(engVol, now, 0.045);

    // Twin-turbo spool whistle rises with throttle + RPM + NOS boost
    const turboAmt = engOn ? M.clamp((rpmNorm - 0.18) * state.throttle * 0.06 + (state.boostActive ? 0.05 : 0), 0, 0.075) : 0;
    this.turboOsc.frequency.setTargetAtTime(1450 + rpmNorm * 2900 + (state.boostActive ? 900 : 0), now, 0.06);
    this.turboGain.gain.setTargetAtTime(turboAmt, now, 0.06);

    // Upshift exhaust crackle + turbo BOV
    if (engOn && state.gear > this.lastGear && state.throttle > 0.3 && state.speedKmh > 30) {
      this.playShiftPop();
      if (rpmNorm > 0.52) this.playTurboBOV();
    }
    // Overrun crackle & BOV when lifting sharply off high-RPM throttle
    if (engOn && this.lastThrottle > 0.65 && state.throttle < 0.15 && rpmNorm > 0.45 && this.popCooldown <= 0) {
      this.playShiftPop();
      this.playTurboBOV();
      this.popCooldown = 0.55;
    }
    this.lastGear = state.gear;
    this.lastThrottle = state.throttle;

    // Tire screech vs gravel sound
    const slip = state.tireSlip || 0;
    const isAsphalt = state.surfaceId === 'ASPHALT';
    const isWater = state.surfaceId === 'WATER';
    const grounded = state.grounded && !state.paused;

    const screechTarget = (grounded && isAsphalt && slip > 0.18 && state.speedKmh > 14)
      ? M.clamp((slip - 0.18) * 0.42, 0, 0.24)
      : 0;
    this.tireGain.gain.setTargetAtTime(screechTarget, now, 0.04);
    this.tireFilter.frequency.setTargetAtTime(1080 + M.clamp(state.speedKmh, 0, 180) * 3.5, now, 0.06);

    const gravelTarget = (grounded && !isAsphalt && state.speedKmh > 8)
      ? M.clamp((state.speedKmh / 140) * 0.18 + slip * 0.18, 0, isWater ? 0.28 : 0.22)
      : 0;
    this.gravelGain.gain.setTargetAtTime(gravelTarget, now, 0.05);
    this.gravelFilter.frequency.setTargetAtTime(isWater ? 1450 : 640, now, 0.06);

    const windTarget = state.paused ? 0 : M.clamp((state.speedKmh - 45) / 260, 0, 0.20);
    this.windGain.gain.setTargetAtTime(windTarget, now, 0.08);

    this.hornGain.gain.setTargetAtTime(state.horn && !state.paused ? 0.11 : 0, now, 0.02);
  };

  AudioEngine.prototype.playEngineStart = function () {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Brief starter whir
    const st = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    st.type = 'sawtooth';
    st.frequency.setValueAtTime(110, now);
    st.frequency.linearRampToValueAtTime(195, now + 0.26);
    sg.gain.setValueAtTime(0.08, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    st.connect(sg);
    sg.connect(this.master);
    st.start(now);
    st.stop(now + 0.30);

    // Deep twin-turbo ignition bark flare!
    const bark = this.ctx.createBufferSource();
    bark.buffer = this.noiseBuf;
    const bf = this.ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.setValueAtTime(220, now + 0.20);
    bf.frequency.exponentialRampToValueAtTime(520, now + 0.36);
    bf.frequency.exponentialRampToValueAtTime(180, now + 0.72);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(0.32, now + 0.26);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    bark.connect(bf);
    bf.connect(bg);
    bg.connect(this.master);
    bark.start(now + 0.18);
    bark.stop(now + 0.80);
  };

  AudioEngine.prototype.playShiftPop = function () {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.1);
  };

  AudioEngine.prototype.playImpact = function (intensity) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const mag = M.clamp(intensity, 0.1, 1.0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(180 + mag * 420, now);
    f.frequency.exponentialRampToValueAtTime(60, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32 * mag, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.25);
  };

  AudioEngine.prototype.playChime = function (kind) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = kind === 'finish' ? [523, 659, 784, 1046] :
                  kind === 'trap' ? [659, 987] :
                  kind === 'bank' ? [440, 587, 880] : [587, 784];
    for (let i = 0; i < freqs.length; i++) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = freqs[i];
      const t = now + i * 0.065;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.35);
    }
  };

  HD.Audio = new AudioEngine();
})(window.HD);
