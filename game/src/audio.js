// AURORA GP — procedural WebAudio sound, no audio files.
//
// The engine is two detuned oscillators through a low-pass filter whose pitch and brightness
// follow the player's speed. Drifting adds filtered noise (tyre scrub). Short synthesized
// cues cover the countdown beeps, the lap chime and the finish fanfare. The context is created
// on the first user gesture and every call is guarded, so sound can never break the game;
// M toggles a master mute.

export function createAudio() {
  let context = null;
  let master = null;
  let engineOscA = null;
  let engineOscB = null;
  let engineFilter = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;
  let ready = false;

  function buildGraph() {
    context = new (window.AudioContext || window.webkitAudioContext)();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(context.destination);

    engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 400;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineFilter.connect(engineGain);
    engineGain.connect(master);

    engineOscA = context.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscA.frequency.value = 55;
    engineOscA.connect(engineFilter);
    engineOscA.start();

    engineOscB = context.createOscillator();
    engineOscB.type = 'square';
    engineOscB.frequency.value = 28;
    engineOscB.connect(engineFilter);
    engineOscB.start();

    // Looping white noise for tyre scrub, silent until a drift asks for it.
    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    skidSource = context.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    skidFilter = context.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    skidFilter.Q.value = 0.8;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(master);
    skidSource.start();
    ready = true;
  }

  function tone(frequency, seconds, type, volume, delaySeconds) {
    if (!ready) return;
    const start = context.currentTime + (delaySeconds || 0);
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    /** Call from any user gesture; safe to call repeatedly. */
    unlock() {
      try {
        if (!context) buildGraph();
        if (context.state === 'suspended') context.resume();
      } catch (err) {
        ready = false;
      }
    },
    toggleMute() {
      muted = !muted;
      if (ready) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /**
     * speedRatio 0..1 (boost can push it past 1); driftAmount 0..1; running false
     * silences. Off the asphalt the tyre noise drops in pitch and turns to rumble;
     * a slipstream adds a faint wind hiss over the top.
     */
    setEngine(speedRatio, driftAmount, running, offTrack, drafting) {
      if (!ready) return;
      const now = context.currentTime;
      const ratio = Math.max(0, Math.min(1.25, speedRatio));
      const pitch = 55 + ratio * 235;
      engineOscA.frequency.setTargetAtTime(pitch, now, 0.05);
      engineOscB.frequency.setTargetAtTime(pitch * 0.5 + 2, now, 0.05);
      engineFilter.frequency.setTargetAtTime(320 + ratio * 1600, now, 0.05);
      engineGain.gain.setTargetAtTime(running ? 0.16 : 0, now, 0.08);
      const tyreNoise = running
        ? Math.max(Math.max(0, Math.min(1, driftAmount)) * 0.22, offTrack ? 0.13 : 0, (drafting || 0) * 0.06)
        : 0;
      skidGain.gain.setTargetAtTime(tyreNoise, now, 0.05);
      skidFilter.frequency.setTargetAtTime(offTrack ? 480 : 900, now, 0.08);
    },
    countdownBeep(isGo) {
      tone(isGo ? 880 : 440, isGo ? 0.45 : 0.18, 'square', 0.2, 0);
    },
    lapChime() {
      tone(660, 0.16, 'sine', 0.22, 0);
      tone(990, 0.24, 'sine', 0.2, 0.12);
    },
    boostWhoosh() {
      tone(220, 0.3, 'sawtooth', 0.1, 0);
      tone(440, 0.3, 'sawtooth', 0.08, 0.06);
    },
    driftBoost() {
      tone(540, 0.14, 'triangle', 0.2, 0);
      tone(880, 0.22, 'triangle', 0.18, 0.07);
    },
    bump() {
      tone(72, 0.16, 'triangle', 0.34, 0);
      tone(118, 0.1, 'square', 0.12, 0.01);
    },
    overtake() {
      tone(740, 0.1, 'sine', 0.18, 0);
      tone(990, 0.16, 'sine', 0.16, 0.07);
    },
    positionLost() {
      tone(330, 0.12, 'sine', 0.14, 0);
      tone(220, 0.18, 'sine', 0.12, 0.08);
    },
    resetWhoosh() {
      tone(180, 0.2, 'sawtooth', 0.07, 0);
      tone(360, 0.16, 'sawtooth', 0.05, 0.05);
    },
    uiClick() {
      tone(620, 0.06, 'sine', 0.14, 0);
    },
    finishFanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((frequency, i) => tone(frequency, 0.34, 'triangle', 0.24, i * 0.14));
      tone(1319, 0.6, 'triangle', 0.2, 0.58);
    },
  };
}
