let audioCtx: AudioContext | null = null;
let stepSide = 0;

export function unlockFootstepAudio(): void {
  if (typeof window === 'undefined') return;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
}

/**
 * Synthesizes a clear, natural museum parquet footstep sound (heel + sole)
 * with slight left/right foot pitch alternation.
 */
export function playFootstepSound(intensity = 0.75): void {
  unlockFootstepAudio();
  const ctx = audioCtx;
  if (!ctx || ctx.state !== 'running') return;

  try {
    const now = ctx.currentTime;
    stepSide = 1 - stepSide;
    const pitchOffset = stepSide === 0 ? 1.0 : 0.91;

    // 1. Soft, muffled gallery heel thud
    const osc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(85 * pitchOffset, now);
    osc.frequency.exponentialRampToValueAtTime(32 * pitchOffset, now + 0.1);

    const vol = Math.min(0.14, Math.max(0.035, intensity * 0.11));
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(vol, now + 0.018);
    thudGain.gain.exponentialRampToValueAtTime(0.0006, now + 0.13);

    osc.connect(thudGain);
    thudGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    // 2. Subtle, muffled soft-sole brush on floor
    const bufferSize = Math.floor(ctx.sampleRate * 0.075);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280 * pitchOffset, now);
    filter.Q.setValueAtTime(0.7, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(vol * 0.28, now + 0.01);
    noiseGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.08);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now + 0.006);
  } catch {
    // Ignore audio context restrictions prior to user gesture
  }
}
