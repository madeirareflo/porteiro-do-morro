/* ==========================================================================
   PORTEIRO DO MORRO — Sintetizador de Áudio Procedural (Web Audio API)
   ========================================================================== */
window.PM = window.PM || {};

PM.Audio = (function () {
  let ctx = null;
  let masterGain = null;
  let masterVol = 0.9;
  let baileEnabled = true;
  let muted = false;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let ambienceStarted = false;
  let cricketTimer = null;
  let baileTimer = null;
  let baileStep = 0;

  function init() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          ctx = new AudioCtx();
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -16;
          comp.knee.value = 18;
          comp.ratio.value = 4;
          comp.attack.value = 0.005;
          comp.release.value = 0.15;

          masterGain = ctx.createGain();
          masterGain.gain.value = muted ? 0 : 0.9;

          masterGain.connect(comp);
          comp.connect(ctx.destination);
        } catch (e) {
          ctx = null;
          masterGain = null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function outNode() {
    return masterGain || (ctx ? ctx.destination : null);
  }

  function setMuted(val) {
    muted = !!val;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : masterVol, ctx.currentTime, 0.04);
    }
    if (engineGain && ctx) {
      engineGain.gain.setTargetAtTime(muted ? 0 : 0.055, ctx.currentTime, 0.05);
    }
    return muted;
  }

  function setVolume(vol01) {
    masterVol = Math.max(0, Math.min(1, Number(vol01) || 0));
    if (masterGain && ctx && !muted) {
      masterGain.gain.setTargetAtTime(masterVol, ctx.currentTime, 0.04);
    }
    return masterVol;
  }

  function setBaileEnabled(val) {
    baileEnabled = !!val;
    return baileEnabled;
  }

  function isMuted() {
    return muted;
  }

  function playTone(freq, duration, type = 'sine', volume = 0.18, endFreq = null) {
    if (muted) return;
    init();
    const dest = outNode();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.01, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch (e) {}
    };
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(duration, volume = 0.14, filterFreq = 1200) {
    if (muted) return;
    init();
    const dest = outNode();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.onended = () => {
      try {
        noise.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch (e) {}
    };
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  function startEngineIdle() {
    if (muted) return;
    init();
    const dest = outNode();
    if (!ctx || !dest) return;
    stopEngineIdle();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(54, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(145, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch (e) {}
    };
    osc.start(now);

    engineOsc = osc;
    engineFilter = filter;
    engineGain = gain;
  }

  function revEngine(up = true) {
    if (muted || !ctx || !engineOsc) return;
    const now = ctx.currentTime;
    engineOsc.frequency.cancelScheduledValues(now);
    engineOsc.frequency.setValueAtTime(engineOsc.frequency.value, now);
    engineOsc.frequency.exponentialRampToValueAtTime(up ? 118 : 74, now + 0.42);
    engineOsc.frequency.exponentialRampToValueAtTime(54, now + 1.1);
  }

  function stopEngineIdle() {
    if (engineOsc) {
      const osc = engineOsc;
      const gain = engineGain;
      engineOsc = null;
      engineFilter = null;
      engineGain = null;
      try {
        if (gain && ctx) {
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
        }
        osc.stop(ctx ? ctx.currentTime + 0.16 : 0);
      } catch (e) {}
    }
  }

  function playCricketChirp() {
    const dest = outNode();
    if (muted || document.hidden || !ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(3650, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.018, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      osc.connect(gain);
      gain.connect(dest);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch (e) {}
      };
      osc.start(t);
      osc.stop(t + 0.065);
    }
  }

  function scheduleCricket() {
    if (cricketTimer) clearTimeout(cricketTimer);
    const delay = 5200 + Math.random() * 5000;
    cricketTimer = setTimeout(() => {
      playCricketChirp();
      scheduleCricket();
    }, delay);
  }

  function playBaileStep() {
    const dest = outNode();
    if (!baileEnabled || muted || document.hidden || !ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // Batida clássica de tamborzão carioca (16 passos em ~130 BPM)
    const step = baileStep % 16;
    baileStep++;

    // Bumbo grave audível porém abafado (som vindo da laje do baile, SEM chiado!)
    if (step === 0 || step === 3 || step === 6 || step === 8 || step === 10 || step === 14) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(step === 0 || step === 8 ? 115 : 88, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(190, now);
      const vol = step === 0 || step === 8 ? 0.16 : 0.1;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.onended = () => {
        try {
          osc.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch (e) {}
      };
      osc.start(now);
      osc.stop(now + 0.2);
    }

    // Atabaque / tamborzão médio
    if (step === 3 || step === 6 || step === 11 || step === 14) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(step === 11 ? 260 : 195, now);
      osc.frequency.exponentialRampToValueAtTime(105, now + 0.075);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.onended = () => {
        try {
          osc.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch (e) {}
      };
      osc.start(now);
      osc.stop(now + 0.095);
    }
  }

  function scheduleBaile() {
    if (baileTimer) clearTimeout(baileTimer);
    baileTimer = setTimeout(() => {
      playBaileStep();
      scheduleBaile();
    }, 115); // ~130 BPM em semicolcheias
  }

  function startNightAmbience() {
    init();
    if (ambienceStarted) return;
    ambienceStarted = true;
    scheduleCricket();
    scheduleBaile();
  }

  function footstep() {
    if (muted) return;
    playNoise(0.065, 0.07, 360);
    playTone(115, 0.045, 'triangle', 0.04, 68);
  }

  return {
    init,
    setMuted,
    setVolume,
    setBaileEnabled,
    isMuted,
    startEngineIdle,
    revEngine,
    stopEngineIdle,
    startNightAmbience,
    footstep,
    speedBumpThump() {
      if (muted) return;
      playTone(95, 0.14, 'sine', 0.22, 34);
      playNoise(0.09, 0.1, 220);
    },
    click() {
      playTone(680, 0.055, 'triangle', 0.16, 420);
    },
    flashlight() {
      playTone(1100, 0.045, 'square', 0.11, 800);
    },
    paper() {
      playNoise(0.14, 0.14, 2200);
    },
    radioChirp() {
      playNoise(0.18, 0.16, 1750);
      setTimeout(() => playTone(1450, 0.07, 'sine', 0.12, 1200), 60);
    },
    windowSlide() {
      playTone(210, 0.35, 'sawtooth', 0.07, 280);
    },
    trunkOpen() {
      playTone(160, 0.09, 'square', 0.12, 90);
      setTimeout(() => playTone(320, 0.28, 'triangle', 0.1, 420), 70);
    },
    gateOpen() {
      playTone(240, 0.55, 'sawtooth', 0.09, 340);
    },
    honkFriendly() {
      playTone(440, 0.12, 'sawtooth', 0.12);
      setTimeout(() => playTone(440, 0.15, 'sawtooth', 0.12), 150);
    },
    tireScreech() {
      playNoise(0.55, 0.18, 2500);
      playTone(880, 0.45, 'sawtooth', 0.09, 620);
    },
    approveSuccess() {
      playTone(523.25, 0.12, 'triangle', 0.18);
      setTimeout(() => playTone(659.25, 0.12, 'triangle', 0.18), 100);
      setTimeout(() => playTone(783.99, 0.24, 'triangle', 0.2), 200);
    },
    bustedSuccess() {
      playTone(587.33, 0.1, 'square', 0.12);
      setTimeout(() => playTone(880, 0.24, 'triangle', 0.18), 110);
    },
    errorBuzz() {
      playTone(170, 0.24, 'sawtooth', 0.18, 120);
      setTimeout(() => playTone(135, 0.32, 'sawtooth', 0.18, 95), 220);
    },
    blinkerTick() {
      playTone(950, 0.02, 'square', 0.045);
    },
    gunshot() {
      if (muted) return;
      const pitch = 0.88 + Math.random() * 0.24;
      playNoise(0.09, 0.24, 1550 * pitch);
      playTone(160 * pitch, 0.08, 'sawtooth', 0.22, 42);
    },
    explosion() {
      if (muted) return;
      playNoise(0.95, 0.38, 360);
      playTone(102, 0.88, 'sine', 0.38, 22);
      setTimeout(() => playNoise(0.45, 0.22, 1100), 85);
      setTimeout(() => playTone(68, 0.55, 'triangle', 0.24, 18), 110);
    },
  };
})();
