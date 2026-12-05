import { AlertSoundType, PhaseAlertConfig } from '../types/timer';

let audioCtx: AudioContext | null = null;
let activeTimerIds: number[] = [];

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function stopActiveAlertPlayback(): void {
  activeTimerIds.forEach((id) => window.clearTimeout(id));
  activeTimerIds = [];
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(0);
  }
}

function playToneBurst(ctx: AudioContext, soundType: AlertSoundType, startTime: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  if (soundType === 'BELL') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, startTime);
    osc.frequency.exponentialRampToValueAtTime(1320, startTime + 0.08);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.22, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.65);
    osc.start(startTime);
    osc.stop(startTime + 0.68);
  } else if (soundType === 'PULSE') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, startTime);
    osc.frequency.setValueAtTime(880, startTime + 0.16);
    gain.gain.setValueAtTime(0.18, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.38);
    osc.start(startTime);
    osc.stop(startTime + 0.4);
  } else if (soundType === 'CHIME') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, startTime);
    osc.frequency.setValueAtTime(659.25, startTime + 0.18);
    osc.frequency.setValueAtTime(783.99, startTime + 0.36);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.18, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.72);
    osc.start(startTime);
    osc.stop(startTime + 0.75);
  } else {
    // BEEP
    osc.type = 'square';
    osc.frequency.setValueAtTime(1046.5, startTime);
    gain.gain.setValueAtTime(0.08, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);
    osc.start(startTime);
    osc.stop(startTime + 0.24);
  }
}

export function playAlertFeedback(
  config: PhaseAlertConfig,
  onVibrationPulse?: (pulseIndex: number) => void
): void {
  stopActiveAlertPlayback();

  if (config.soundEnabled) {
    const ctx = getAudioContext();
    if (ctx) {
      const repeatCount = Math.max(1, Math.min(8, Math.ceil(config.ringDurationSec / 1.1)));
      for (let i = 0; i < repeatCount; i++) {
        playToneBurst(ctx, config.soundType, ctx.currentTime + i * 0.9);
      }
    }
  }

  if (config.vibrationEnabled && config.vibrationCount > 0) {
    const pattern: number[] = [];
    for (let i = 0; i < config.vibrationCount; i++) {
      pattern.push(220, 160);
      if (onVibrationPulse && typeof window !== 'undefined') {
        const timerId = window.setTimeout(() => onVibrationPulse(i + 1), i * 380);
        activeTimerIds.push(timerId);
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  }
}

export function previewSoundType(soundType: AlertSoundType): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  playToneBurst(ctx, soundType, ctx.currentTime);
}
