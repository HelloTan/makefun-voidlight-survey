// Synthesized sound for Voidlight Survey: no audio files, every sound is an
// oscillator shaped in code. Silent until the first player gesture; shot scenes
// never start it.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let hum = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function blip(freq, dur, type, gain, when = 0) {
    if (muted) return;
    const ac = ensure();
    if (!ac || ac.state === 'suspended') return;
    try {
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const t = ac.currentTime + when;
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(gain, t + 0.01);
      amp.gain.linearRampToValueAtTime(0.0001, t + dur);
      osc.connect(amp);
      amp.connect(ac.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch {
      // Audio is decoration: never let it break the game.
    }
  }

  return {
    /** Call from a real gesture so the browser unlocks audio. */
    unlock() {
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.stopHum();
      return muted;
    },
    scan() {
      blip(880, 0.5, 'sine', 0.12);
      blip(1320, 0.4, 'sine', 0.07, 0.09);
    },
    surveyTick() {
      blip(1046, 0.12, 'sine', 0.08);
    },
    discovery() {
      blip(523, 0.35, 'triangle', 0.14);
      blip(659, 0.35, 'triangle', 0.14, 0.1);
      blip(784, 0.6, 'triangle', 0.16, 0.2);
    },
    damage() {
      blip(140, 0.25, 'sawtooth', 0.1);
    },
    dock() {
      blip(330, 0.2, 'square', 0.06);
      blip(440, 0.25, 'square', 0.06, 0.08);
    },
    startHum() {
      if (muted || hum) return;
      const ac = ensure();
      if (!ac) return;
      try {
        const osc = ac.createOscillator();
        const amp = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 52;
        amp.gain.value = 0.0;
        osc.connect(amp);
        amp.connect(ac.destination);
        osc.start();
        hum = { osc, amp };
      } catch {
        hum = null;
      }
    },
    setHum(level) {
      if (!hum) return;
      try {
        hum.amp.gain.setTargetAtTime(muted ? 0 : level * 0.05, hum.amp.context.currentTime, 0.05);
      } catch {
        // Ignore audio errors.
      }
    },
    stopHum() {
      if (!hum) return;
      try {
        hum.osc.stop();
      } catch {
        // Already stopped.
      }
      hum = null;
    },
  };
}
