import type { AmbienceId } from '../../shared/types';

/**
 * 100% procedural Web Audio API holiday soundscape synthesizer.
 * Zero external copyrighted audio files. Strictly user-initiated (never autoplays).
 */
export class HolidayAmbienceEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stopTimer: number | null = null;
  private activeNodes: AudioNode[] = [];
  private currentMode: AmbienceId = 'none';
  private volume = 0.35;

  start(mode: AmbienceId) {
    this.stop();
    if (mode === 'none') return;
    if (typeof window === 'undefined' || !('AudioContext' in window)) return;

    this.currentMode = mode;
    const AudioCtx = window.AudioContext;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
    this.masterGain.gain.exponentialRampToValueAtTime(
      Math.max(0.01, this.volume),
      this.ctx.currentTime + 0.8
    );
    this.masterGain.connect(this.ctx.destination);

    if (mode === 'fireplace') {
      this.buildFireplace();
    } else if (mode === 'snowfall-chimes') {
      this.buildChimes();
    } else if (mode === 'winter-music-box') {
      this.buildMusicBox();
    }
  }

  private buildFireplace() {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      const crackle = Math.random() > 0.9994 ? (Math.random() * 2 - 1) * 0.65 : 0;
      data[i] = lastOut * 2.5 + crackle;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;

    noise.connect(filter);
    filter.connect(this.masterGain);
    noise.start();
    this.activeNodes.push(noise, filter);
  }

  private buildChimes() {
    if (!this.ctx || !this.masterGain) return;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const playNote = () => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = notes[Math.floor(Math.random() * notes.length)];
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 2.7);
    };
    playNote();
    this.stopTimer = window.setInterval(playNote, 1850);
  }

  private buildMusicBox() {
    if (!this.ctx || !this.masterGain) return;
    // Original gentle winter lullaby arpeggio (C major / A minor)
    const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 739.99, 880.0, 783.99];
    let step = 0;
    const playStep = () => {
      if (!this.ctx || !this.masterGain) return;
      const freq = melody[step % melody.length];
      step++;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.5);
    };
    playStep();
    this.stopTimer = window.setInterval(playStep, 720);
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(Math.max(0.0001, this.volume), this.ctx.currentTime, 0.08);
    }
  }

  stop() {
    if (this.stopTimer !== null) {
      clearInterval(this.stopTimer);
      this.stopTimer = null;
    }
    for (const n of this.activeNodes) {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
    this.currentMode = 'none';
  }

  isPlaying(): boolean {
    return this.ctx !== null && this.currentMode !== 'none';
  }
}
