// Procedural espresso-machine sound. All voices are synthesized locally; no samples or music.
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const smooth = (param, value, ctx, seconds = 0.055) => {
  const now = ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, seconds);
};

function makeNoise(ctx, seconds = 2) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Reproducible, shaped noise seed; the filters and envelopes supply the character.
  let seed = 0x4b414646;
  for (let i = 0; i < data.length; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = ((seed / 0xffffffff) * 2 - 1) * 0.7;
  }
  return buffer;
}

export function createAudio() {
  let context = null;
  let master = null;
  let volume = 0.68;
  let enabled = false;
  let muted = false;
  let paused = false;
  let currentPhase = "Bereit";
  let previousState = null;
  let lastPhaseElapsed = 0;
  let grainClock = 0;
  let dropClock = 0;
  let randomSeed = 0x5eed1234;
  const voices = {};
  const activeOneShots = new Set();

  function random() {
    randomSeed = (randomSeed * 1664525 + 1013904223) >>> 0;
    return randomSeed / 0xffffffff;
  }

  function voice(name, source, filter, gainValue, panValue = 0) {
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    let output = gain;
    let panner = null;
    if (context.createStereoPanner) {
      panner = context.createStereoPanner();
      panner.pan.value = panValue;
      gain.connect(panner);
      output = panner;
    }
    output.connect(master);
    source.start();
    voices[name] = { source, filter, gain, base: gainValue, panner };
  }

  function buildEngine() {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return false;
    context = new AudioCtx({ latencyHint: "interactive" });
    master = context.createGain();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 8;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.13;
    master.gain.value = 0;
    master.connect(compressor);
    compressor.connect(context.destination);

    const noise = makeNoise(context);
    const pump = context.createOscillator();
    pump.type = "sawtooth";
    pump.frequency.value = 50;
    const pumpFilter = context.createBiquadFilter();
    pumpFilter.type = "lowpass";
    pumpFilter.frequency.value = 420;
    voice("pump", pump, pumpFilter, 0.12, -0.22);

    const pumpRattle = context.createBufferSource();
    pumpRattle.buffer = noise;
    pumpRattle.loop = true;
    const pumpBand = context.createBiquadFilter();
    pumpBand.type = "bandpass";
    pumpBand.frequency.value = 690;
    pumpBand.Q.value = 1.1;
    voice("pumpRattle", pumpRattle, pumpBand, 0.052, -0.2);

    const grinder = context.createOscillator();
    grinder.type = "triangle";
    grinder.frequency.value = 118;
    const grinderFilter = context.createBiquadFilter();
    grinderFilter.type = "lowpass";
    grinderFilter.frequency.value = 850;
    voice("grinder", grinder, grinderFilter, 0.095, -0.3);

    const grindNoise = context.createBufferSource();
    grindNoise.buffer = noise;
    grindNoise.loop = true;
    const grindBand = context.createBiquadFilter();
    grindBand.type = "bandpass";
    grindBand.frequency.value = 1450;
    grindBand.Q.value = 0.65;
    voice("grindNoise", grindNoise, grindBand, 0.072, -0.25);

    const servo = context.createOscillator();
    servo.type = "sawtooth";
    servo.frequency.value = 165;
    const servoFilter = context.createBiquadFilter();
    servoFilter.type = "lowpass";
    servoFilter.frequency.value = 950;
    voice("servo", servo, servoFilter, 0.065, 0.28);

    const water = context.createBufferSource();
    water.buffer = noise;
    water.loop = true;
    const waterFilter = context.createBiquadFilter();
    waterFilter.type = "bandpass";
    waterFilter.frequency.value = 1050;
    waterFilter.Q.value = 0.75;
    voice("water", water, waterFilter, 0.11, 0.3);

    const cupTone = context.createOscillator();
    cupTone.type = "sine";
    cupTone.frequency.value = 720;
    const cupFilter = context.createBiquadFilter();
    cupFilter.type = "bandpass";
    cupFilter.frequency.value = 720;
    cupFilter.Q.value = 5;
    voice("cup", cupTone, cupFilter, 0.028, 0.4);

    const relief = context.createBufferSource();
    relief.buffer = noise;
    relief.loop = true;
    const reliefFilter = context.createBiquadFilter();
    reliefFilter.type = "bandpass";
    reliefFilter.frequency.value = 1850;
    reliefFilter.Q.value = 0.8;
    voice("relief", relief, reliefFilter, 0.075, 0.38);
    return true;
  }

  function audible() {
    return enabled && !muted && !paused && context && context.state === "running";
  }

  function setVoice(name, amount, frequency, filterFrequency) {
    const item = voices[name];
    if (!item) return;
    const target = audible() ? item.base * clamp(amount, 0, 1) : 0;
    smooth(item.gain.gain, target, context);
    if (frequency && item.source.frequency) smooth(item.source.frequency, frequency, context, 0.1);
    if (filterFrequency) smooth(item.filter.frequency, filterFrequency, context, 0.08);
  }

  function click({ frequency = 1100, duration = 0.035, level = 0.035, pan = 0, tone = false } = {}) {
    if (!audible()) return;
    const start = context.currentTime;
    const source = tone ? context.createOscillator() : context.createBufferSource();
    if (tone) {
      source.type = "sine";
      source.frequency.setValueAtTime(frequency, start);
      source.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * 0.42), start + duration);
    } else {
      source.buffer = makeNoise(context, 0.08);
    }
    const filter = context.createBiquadFilter();
    filter.type = tone ? "lowpass" : "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = tone ? 1.1 : 1.7;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + 0.003);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    let output = envelope;
    let panner = null;
    if (context.createStereoPanner) {
      panner = context.createStereoPanner();
      panner.pan.value = pan;
      envelope.connect(panner);
      output = panner;
    }
    source.connect(filter);
    filter.connect(envelope);
    output.connect(master);
    activeOneShots.add(source);
    source.onended = () => {
      activeOneShots.delete(source);
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
      panner?.disconnect();
    };
    source.start(start);
    source.stop(start + duration + 0.015);
  }

  function stopOneShots() {
    for (const source of activeOneShots) source.stop();
    activeOneShots.clear();
  }

  function phaseEntry(phase, from) {
    if (phase === "Mahlen") {
      click({ frequency: 720, duration: 0.075, level: 0.024, pan: -0.35 }); // Bean hopper gate
    } else if (phase === "Pressen") {
      click({ frequency: 1500, duration: 0.022, level: 0.05, pan: 0.2 }); // Solenoid release
      click({ frequency: 180, duration: 0.19, level: 0.035, pan: 0.25, tone: true }); // Lever/piston travel
    } else if (phase === "Vorbrühen") {
      if (from === "Pressen") click({ frequency: 920, duration: 0.045, level: 0.032, pan: 0.22 }); // Hard stop
      click({ frequency: 980, duration: 0.026, level: 0.038, pan: 0.16 });
    } else if (phase === "Nachlauf" || phase === "Abkühlen") {
      click({ frequency: 1350, duration: 0.032, level: 0.052, pan: 0.36 }); // 3-Wege-Magnetventil
      click({ frequency: 840, duration: 0.075, level: 0.022, pan: 0.4 });
    } else if (phase === "Fertig" || phase === "Wasser nachfüllen" || phase === "Bohnen nachfüllen") {
      click({ frequency: 1250, duration: 0.055, level: 0.028, pan: 0.18 });
      if (phase === "Fertig") click({ frequency: 640, duration: 0.11, level: 0.018, pan: 0.42, tone: true });
    }
  }

  function syncVoices(state) {
    const phase = state?.phase || "Bereit";
    const active = Boolean(state?.active) && !paused;
    const grinding = active && phase === "Mahlen";
    const rinsing = active && phase === "Abkühlen";
    const pumping = active && (phase === "Vorbrühen" || phase === "Extraktion" || rinsing);
    const pressure = clamp((Number(state?.pressure) || 0) / 10, 0, 1);
    const flow = clamp((Number(state?.flow) || 0) / 8, 0, 1);
    const pumpFlow = clamp((Number(state?.pumpFlow) || 0) / 8, 0, 1);
    const opvFlow = clamp((Number(state?.opvFlow) || 0) / 5, 0, 1);
    const phaseT = clamp((Number(state?.phaseElapsed) || 0) / (phase === "Vorbrühen" ? 2.4 : 4), 0, 1);

    setVoice("pump", pumping ? 0.43 + pressure * 0.57 : 0,
      49.5 + pressure * 3.0 + pumpFlow * 1.4, 240 + pressure * 520);
    setVoice("pumpRattle", pumping ? 0.2 + pressure * 0.65 + opvFlow * 0.15 : 0,
      undefined, 430 + pressure * 760);
    setVoice("grinder", grinding ? 0.76 + Math.sin(phaseT * Math.PI) * 0.24 : 0,
      112 + (Number(state?.phaseElapsed) || 0) * 2.7, 510 + clamp(Number(state?.phaseElapsed) || 0, 0, 4) * 120);
    setVoice("grindNoise", grinding ? 0.22 + (Number(state?.grind) ? 0.2 : 0) : 0,
      undefined, 1050 + (Number(state?.phaseElapsed) || 0) * 100);
    setVoice("servo", active && phase === "Pressen" ? 0.48 + phaseT * 0.42 : 0,
      145 + phaseT * 62, 620 + phaseT * 500);
    setVoice("water", pumping ? flow * (0.16 + pressure * 0.16) : 0,
      undefined, 700 + flow * 1150);
    setVoice("cup", pumping ? flow * (0.12 + pressure * 0.12) : 0,
      660 + flow * 200, 660 + flow * 220);
    setVoice("relief", rinsing ? 0.28 : active && phase === "Nachlauf" ? pressure * 0.9 : active && opvFlow > 0.05 ? opvFlow * 0.35 : 0,
      undefined, 1250 + pressure * 1700);

    // Irregular burr grain chatter and cup impacts follow simulated phase time and flow.
    if (!audible() || !active) {
      grainClock = 0;
      dropClock = 0;
      return;
    }
    const dt = clamp((Number(state?.phaseElapsed) || 0) - lastPhaseElapsed, 0, 0.2);
    if (grinding) {
      grainClock += dt;
      while (grainClock >= 0.055) {
        grainClock -= 0.055;
        const fine = clamp((6 - (Number(state?.grind) || 5)) / 5, 0, 1);
        click({ frequency: 1700 + random() * 2200, duration: 0.008 + random() * 0.015,
          level: 0.006 + fine * 0.006, pan: -0.48 + random() * 0.22 });
      }
    } else grainClock = 0;
    if (pumping && flow > 0.05) {
      dropClock += dt;
      const interval = 1 / (1.7 + flow * 4.2);
      while (dropClock >= interval) {
        dropClock -= interval;
        click({ frequency: 520 + random() * 560, duration: 0.025 + random() * 0.035,
          level: 0.007 + flow * 0.009, pan: 0.18 + random() * 0.56, tone: true });
      }
    } else dropClock = 0;
    lastPhaseElapsed = Number(state?.phaseElapsed) || 0;
  }

  async function enable() {
    if (!context && !buildEngine()) return false;
    enabled = true;
    // enable() is the user's explicit sound-on gesture, including after mute().
    muted = false;
    try {
      await context.resume();
      smooth(master.gain, paused || muted ? 0 : volume, context, 0.08);
      if (previousState) syncVoices(previousState);
      return context.state === "running";
    } catch {
      enabled = false;
      return false;
    }
  }

  function setVolume(value) {
    if (!Number.isFinite(value)) return;
    volume = clamp(value, 0, 1);
    if (context && enabled) smooth(master.gain, muted || !audible() ? 0 : volume, context, 0.04);
  }

  function update(state, isPaused = false) {
    if (!state) return;
    const phase = state.phase || "Bereit";
    const wasPaused = paused;
    paused = Boolean(isPaused);
    if (context && enabled) {
      if (paused || muted) smooth(master.gain, 0, context, 0.045);
      else smooth(master.gain, volume, context, 0.09);
      if (!wasPaused && paused) {
        // Silence transient sounds as well as the continuous motor voices.
        stopOneShots();
      }
      if (phase !== currentPhase) phaseEntry(phase, currentPhase);
      syncVoices(state);
    }
    if (phase !== currentPhase) {
      grainClock = 0;
      dropClock = 0;
      lastPhaseElapsed = Number(state.phaseElapsed) || 0;
    }
    currentPhase = phase;
    previousState = { ...state };
    if (paused) lastPhaseElapsed = Number(state.phaseElapsed) || 0;
  }

  function mute() {
    muted = true;
    if (context) {
      smooth(master.gain, 0, context, 0.025);
      stopOneShots();
    }
  }

  return { enable, setVolume, update, mute };
}
