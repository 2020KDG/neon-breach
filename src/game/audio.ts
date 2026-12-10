import type { BgmTheme, CurrencyType } from './types';

export const MAX_VOICES = 16;
export const MAX_LOW_PRIORITY_VOICES = 14;

const HIT_COOLDOWN_MS = 22;
const SHARD_COOLDOWN_MS = 38;
const ZAP_COOLDOWN_MS = 45;
const BGM_CROSSFADE_SEC = 0.8;
const SHARD_ARPEGGIO_HZ = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98] as const;

type VoicePriority = 'low' | 'high';

type SfxKey =
  | 'hit'
  | 'hit_crit'
  | 'destroy'
  | 'destroy_elite'
  | 'execute'
  | 'zap'
  | 'boss_alert'
  | 'shard'
  | 'upgrade'
  | 'ui_click'
  | 'error'
  | 'emp'
  | 'railgun_charge'
  | 'railgun_fire'
  | 'rift_implode'
  | 'barrage'
  | 'stagger'
  | 'boss_phase'
  | 'hazard_warn'
  | 'supernova'
  | 'fever_up'
  | 'victory';

function resolvePublicAsset(relPath: string): string {
  const base =
    typeof import.meta !== 'undefined' && typeof import.meta.env?.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relPath.replace(/^\/+/, '')}`;
}

const SFX_URLS: Record<SfxKey, string> = {
  hit: resolvePublicAsset('audio/sfx/hit.ogg'),
  hit_crit: resolvePublicAsset('audio/sfx/hit_crit.ogg'),
  destroy: resolvePublicAsset('audio/sfx/destroy.ogg'),
  destroy_elite: resolvePublicAsset('audio/sfx/destroy_elite.ogg'),
  execute: resolvePublicAsset('audio/sfx/execute.ogg'),
  zap: resolvePublicAsset('audio/sfx/zap.ogg'),
  boss_alert: resolvePublicAsset('audio/sfx/boss_alert.ogg'),
  shard: resolvePublicAsset('audio/sfx/shard.wav'),
  upgrade: resolvePublicAsset('audio/sfx/upgrade.wav'),
  ui_click: resolvePublicAsset('audio/sfx/ui_click.wav'),
  error: resolvePublicAsset('audio/sfx/error.wav'),
  emp: resolvePublicAsset('audio/sfx/emp.wav'),
  railgun_charge: resolvePublicAsset('audio/sfx/railgun_charge.wav'),
  railgun_fire: resolvePublicAsset('audio/sfx/railgun_fire.wav'),
  rift_implode: resolvePublicAsset('audio/sfx/rift_implode.wav'),
  barrage: resolvePublicAsset('audio/sfx/barrage.wav'),
  stagger: resolvePublicAsset('audio/sfx/stagger.wav'),
  boss_phase: resolvePublicAsset('audio/sfx/boss_phase.wav'),
  hazard_warn: resolvePublicAsset('audio/sfx/hazard_warn.wav'),
  supernova: resolvePublicAsset('audio/sfx/supernova.wav'),
  fever_up: resolvePublicAsset('audio/sfx/fever_up.wav'),
  victory: resolvePublicAsset('audio/sfx/victory.wav'),
};

const BGM_URLS: Record<Exclude<BgmTheme, 'none'>, string> = {
  tree: resolvePublicAsset('audio/bgm/bgm_tree.wav'),
  arena: resolvePublicAsset('audio/bgm/bgm_arena.wav'),
  boss: resolvePublicAsset('audio/bgm/bgm_boss.wav'),
};

interface BgmDeck {
  source: AudioBufferSourceNode | null;
  gain: GainNode | null;
}

interface WebkitWindow {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function clamp01(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

export class NeonAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private sfxBuffers = new Map<SfxKey, AudioBuffer>();
  private bgmBuffers = new Map<Exclude<BgmTheme, 'none'>, AudioBuffer>();
  private preloadStarted = false;

  private sfxVolume = 0.6;
  private lastNonZeroSfxVolume = 0.6;
  private sfxMuted = false;

  private bgmVolume = 0.45;
  private lastNonZeroBgmVolume = 0.45;
  private bgmMuted = false;

  private desiredBgmTheme: BgmTheme = 'none';
  private activeBgmTheme: BgmTheme = 'none';
  private activeDeckIndex: 0 | 1 = 0;
  private bgmDecks: [BgmDeck, BgmDeck] = [
    { source: null, gain: null },
    { source: null, gain: null },
  ];
  private fadeStopTimers: [ReturnType<typeof setTimeout> | null, ReturnType<typeof setTimeout> | null] = [null, null];

  private activeVoices = 0;
  private lastHitAt = -Infinity;
  private lastShardAt = -Infinity;
  private lastZapAt = -Infinity;
  private shardStepIndex = 0;
  private safetyTimers = new Set<ReturnType<typeof setTimeout>>();

  constructor() {}

  private getAudioContextCtor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as WebkitWindow;
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = this.getAudioContextCtor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const sfxGain = ctx.createGain();
      const bgmGain = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();

      compressor.threshold.setValueAtTime(-18, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      sfxGain.gain.setValueAtTime(this.sfxMuted ? 0 : this.sfxVolume, ctx.currentTime);
      bgmGain.gain.setValueAtTime(this.bgmMuted ? 0 : this.bgmVolume, ctx.currentTime);

      sfxGain.connect(compressor);
      bgmGain.connect(compressor);
      compressor.connect(ctx.destination);

      const deckGainA = ctx.createGain();
      const deckGainB = ctx.createGain();
      deckGainA.gain.setValueAtTime(0, ctx.currentTime);
      deckGainB.gain.setValueAtTime(0, ctx.currentTime);
      deckGainA.connect(bgmGain);
      deckGainB.connect(bgmGain);

      this.ctx = ctx;
      this.sfxGain = sfxGain;
      this.bgmGain = bgmGain;
      this.compressor = compressor;
      this.bgmDecks = [
        { source: null, gain: deckGainA },
        { source: null, gain: deckGainB },
      ];
      return ctx;
    } catch {
      return null;
    }
  }

  private async preloadAssets(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    if (typeof window === 'undefined' || typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      return;
    }

    const loadBuffer = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        if (this.ctx !== ctx) return null;
        return await ctx.decodeAudioData(arr);
      } catch {
        return null;
      }
    };

    const bgmTasks = (Object.entries(BGM_URLS) as [Exclude<BgmTheme, 'none'>, string][]).map(
      async ([theme, url]) => {
        if (this.bgmBuffers.has(theme)) return;
        const buf = await loadBuffer(url);
        if (buf && this.ctx === ctx) {
          this.bgmBuffers.set(theme, buf);
          if (this.desiredBgmTheme === theme && this.activeBgmTheme !== theme) {
            this.maybeStartDesiredBgm();
          }
        }
      },
    );

    const sfxTasks = (Object.entries(SFX_URLS) as [SfxKey, string][]).map(async ([key, url]) => {
      if (this.sfxBuffers.has(key)) return;
      const buf = await loadBuffer(url);
      if (buf && this.ctx === ctx) {
        this.sfxBuffers.set(key, buf);
      }
    });

    await Promise.allSettled([...bgmTasks, ...sfxTasks]);
    if (this.ctx === ctx) {
      this.maybeStartDesiredBgm();
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    try {
      const length = Math.max(1, Math.floor(ctx.sampleRate * 0.35));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  private syncSfxGain(): void {
    if (!this.ctx || !this.sfxGain) return;
    const target = this.sfxMuted ? 0 : this.sfxVolume;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.cancelScheduledValues(now);
    this.sfxGain.gain.setTargetAtTime(target, now, 0.012);
  }

  private syncBgmGain(): void {
    if (!this.ctx || !this.bgmGain) return;
    const target = this.bgmMuted ? 0 : this.bgmVolume;
    const now = this.ctx.currentTime;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setTargetAtTime(target, now, 0.025);
  }

  private canAllocateVoice(priority: VoicePriority): boolean {
    const cap = priority === 'low' ? MAX_LOW_PRIORITY_VOICES : MAX_VOICES;
    return this.activeVoices < cap;
  }

  private registerVoice(source: AudioScheduledSourceNode, stopDelaySec: number): void {
    this.activeVoices = Math.min(MAX_VOICES, this.activeVoices + 1);
    let released = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const release = () => {
      if (released) return;
      released = true;
      if (timer !== null) {
        clearTimeout(timer);
        this.safetyTimers.delete(timer);
        timer = null;
      }
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };

    source.onended = release;
    const fallbackMs = Math.max(50, Math.ceil((stopDelaySec + 0.2) * 1000));
    timer = setTimeout(release, fallbackMs);
    this.safetyTimers.add(timer);
  }

  private playBuffer(
    key: SfxKey,
    options: {
      priority: VoicePriority;
      baseGain: number;
      pitchMin?: number;
      pitchMax?: number;
      pitchOverride?: number;
    },
  ): boolean {
    if (!this.ctx || !this.sfxGain || this.isSfxMuted()) return false;
    const buffer = this.sfxBuffers.get(key);
    if (!buffer) return false;
    if (!this.canAllocateVoice(options.priority)) return false;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const rawRate =
      options.pitchOverride !== undefined
        ? options.pitchOverride
        : options.pitchMin !== undefined && options.pitchMax !== undefined
          ? options.pitchMin + Math.random() * (options.pitchMax - options.pitchMin)
          : 1.0;
    const rate = Math.max(0.25, Math.min(4.0, rawRate));
    if (src.playbackRate && typeof src.playbackRate.setValueAtTime === 'function') {
      src.playbackRate.setValueAtTime(rate, now);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0, options.baseGain), now);

    src.connect(gain);
    gain.connect(this.sfxGain);

    const durSec = Math.max(0.05, (buffer.duration || 0.3) / rate);
    this.registerVoice(src, durSec);
    src.start(now);
    return true;
  }

  private stopDeckImmediately(deckIndex: 0 | 1): void {
    const timer = this.fadeStopTimers[deckIndex];
    if (timer !== null) {
      clearTimeout(timer);
      this.safetyTimers.delete(timer);
      this.fadeStopTimers[deckIndex] = null;
    }
    const deck = this.bgmDecks[deckIndex];
    if (deck.source) {
      try {
        deck.source.stop();
      } catch {
        // Ignore already-stopped source
      }
      try {
        deck.source.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      deck.source = null;
    }
  }

  private maybeStartDesiredBgm(): void {
    if (!this.ctx || !this.bgmGain) return;
    if (this.desiredBgmTheme === 'none') {
      if (this.activeBgmTheme !== 'none') {
        this.fadeOutActiveBgm();
      }
      return;
    }
    if (this.activeBgmTheme === this.desiredBgmTheme) return;

    const buffer = this.bgmBuffers.get(this.desiredBgmTheme);
    if (!buffer) return;
    this.crossfadeToBuffer(this.desiredBgmTheme, buffer);
  }

  private fadeOutActiveBgm(): void {
    if (!this.ctx) {
      this.activeBgmTheme = 'none';
      return;
    }
    const now = this.ctx.currentTime;
    const oldIdx = this.activeDeckIndex;
    const otherIdx: 0 | 1 = oldIdx === 0 ? 1 : 0;

    // Stop any previously fading deck immediately
    this.stopDeckImmediately(otherIdx);
    if (this.bgmDecks[otherIdx].gain) {
      this.bgmDecks[otherIdx].gain!.gain.cancelScheduledValues(now);
      this.bgmDecks[otherIdx].gain!.gain.setValueAtTime(0, now);
    }

    const oldDeck = this.bgmDecks[oldIdx];
    if (oldDeck.source && oldDeck.gain) {
      if (this.fadeStopTimers[oldIdx] !== null) {
        clearTimeout(this.fadeStopTimers[oldIdx]!);
        this.safetyTimers.delete(this.fadeStopTimers[oldIdx]!);
        this.fadeStopTimers[oldIdx] = null;
      }
      const curVal = Number.isFinite(oldDeck.gain.gain.value) ? Math.max(0, oldDeck.gain.gain.value) : 1;
      oldDeck.gain.gain.cancelScheduledValues(now);
      oldDeck.gain.gain.setValueAtTime(curVal, now);
      oldDeck.gain.gain.linearRampToValueAtTime(0, now + BGM_CROSSFADE_SEC);

      const timer = setTimeout(() => {
        this.stopDeckImmediately(oldIdx);
      }, Math.ceil((BGM_CROSSFADE_SEC + 0.05) * 1000));
      this.fadeStopTimers[oldIdx] = timer;
      this.safetyTimers.add(timer);
    }

    this.activeBgmTheme = 'none';
  }

  private crossfadeToBuffer(theme: Exclude<BgmTheme, 'none'>, buffer: AudioBuffer): void {
    if (!this.ctx || !this.bgmGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const oldIdx = this.activeDeckIndex;
    const newIdx: 0 | 1 = oldIdx === 0 ? 1 : 0;

    // Immediately stop any deck still fading out on newIdx before reusing it
    this.stopDeckImmediately(newIdx);

    const oldDeck = this.bgmDecks[oldIdx];
    const newDeck = this.bgmDecks[newIdx];

    if (oldDeck.gain) {
      oldDeck.gain.gain.cancelScheduledValues(now);
    }
    if (newDeck.gain) {
      newDeck.gain.gain.cancelScheduledValues(now);
    }

    const hasOldPlaying = oldDeck.source !== null;
    if (hasOldPlaying && oldDeck.gain) {
      if (this.fadeStopTimers[oldIdx] !== null) {
        clearTimeout(this.fadeStopTimers[oldIdx]!);
        this.safetyTimers.delete(this.fadeStopTimers[oldIdx]!);
        this.fadeStopTimers[oldIdx] = null;
      }
      const curVal = Number.isFinite(oldDeck.gain.gain.value) ? Math.max(0, oldDeck.gain.gain.value) : 1;
      oldDeck.gain.gain.setValueAtTime(curVal, now);
      oldDeck.gain.gain.linearRampToValueAtTime(0, now + BGM_CROSSFADE_SEC);

      const timer = setTimeout(() => {
        this.stopDeckImmediately(oldIdx);
      }, Math.ceil((BGM_CROSSFADE_SEC + 0.05) * 1000));
      this.fadeStopTimers[oldIdx] = timer;
      this.safetyTimers.add(timer);
    }

    if (!newDeck.gain) {
      const g = ctx.createGain();
      g.connect(this.bgmGain);
      newDeck.gain = g;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const fadeSec = hasOldPlaying ? BGM_CROSSFADE_SEC : 0.25;
    newDeck.gain.gain.setValueAtTime(0, now);
    newDeck.gain.gain.linearRampToValueAtTime(1, now + fadeSec);

    src.connect(newDeck.gain);
    src.start(now);

    newDeck.source = src;
    this.activeDeckIndex = newIdx;
    this.activeBgmTheme = theme;
  }

  private scheduleTone(options: {
    priority: VoicePriority;
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    durationSec: number;
    peakGain: number;
    delaySec?: number;
    attackSec?: number;
    filterType?: BiquadFilterType;
    filterFreqStart?: number;
    filterFreqEnd?: number;
    filterQ?: number;
  }): boolean {
    if (!this.ctx || !this.sfxGain || this.isSfxMuted()) return false;
    if (!this.canAllocateVoice(options.priority)) return false;

    const ctx = this.ctx;
    const startTime = ctx.currentTime + (options.delaySec ?? 0);
    const attack = Math.min(options.attackSec ?? 0.004, options.durationSec * 0.4);
    const endTime = startTime + Math.max(0.015, options.durationSec);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = options.type;
    osc.frequency.setValueAtTime(Math.max(20, options.startFreq), startTime);
    if (options.endFreq !== undefined && options.endFreq !== options.startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), endTime);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, options.peakGain), startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    if (options.filterType) {
      const filter = ctx.createBiquadFilter();
      filter.type = options.filterType;
      filter.Q.setValueAtTime(options.filterQ ?? 1.2, startTime);
      const fStart = Math.max(40, options.filterFreqStart ?? 1600);
      filter.frequency.setValueAtTime(fStart, startTime);
      if (options.filterFreqEnd !== undefined && options.filterFreqEnd !== fStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, options.filterFreqEnd), endTime);
      }
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(this.sfxGain);
    this.registerVoice(osc, (options.delaySec ?? 0) + options.durationSec);
    osc.start(startTime);
    osc.stop(endTime + 0.01);
    return true;
  }

  private scheduleNoiseBurst(options: {
    priority: VoicePriority;
    durationSec: number;
    peakGain: number;
    filterType: BiquadFilterType;
    filterFreqStart: number;
    filterFreqEnd: number;
    filterQ?: number;
    delaySec?: number;
  }): boolean {
    if (!this.ctx || !this.sfxGain || this.isSfxMuted()) return false;
    if (!this.canAllocateVoice(options.priority)) return false;

    const ctx = this.ctx;
    const buffer = this.getNoiseBuffer(ctx);
    if (!buffer) return false;

    const startTime = ctx.currentTime + (options.delaySec ?? 0);
    const endTime = startTime + Math.max(0.02, options.durationSec);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = options.filterType;
    filter.Q.setValueAtTime(options.filterQ ?? 1.5, startTime);
    filter.frequency.setValueAtTime(Math.max(40, options.filterFreqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, options.filterFreqEnd), endTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, options.peakGain), startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    this.registerVoice(src, (options.delaySec ?? 0) + options.durationSec);
    src.start(startTime);
    src.stop(endTime + 0.01);
    return true;
  }

  /** Lazily creates/resumes AudioContext on first user gesture; safe in SSR/Node. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => this.maybeStartDesiredBgm())
        .catch(() => {});
    }
    this.syncSfxGain();
    this.syncBgmGain();
    if (!this.preloadStarted) {
      this.preloadStarted = true;
      void this.preloadAssets();
    }
    this.maybeStartDesiredBgm();
  }

  /** SFX Volume in [0, 1]. 0 acts as muted without tearing down the context. */
  setSfxVolume(volume: number): void {
    const clamped = clamp01(volume, 0.6);
    this.sfxVolume = clamped;
    if (clamped > 0) {
      this.lastNonZeroSfxVolume = clamped;
      this.sfxMuted = false;
    } else {
      this.sfxMuted = true;
    }
    this.syncSfxGain();
  }

  getSfxVolume(): number {
    return this.sfxMuted ? 0 : this.sfxVolume;
  }

  setSfxMuted(muted: boolean): void {
    if (muted) {
      if (this.sfxVolume > 0) {
        this.lastNonZeroSfxVolume = this.sfxVolume;
      }
      this.sfxMuted = true;
    } else {
      this.sfxMuted = false;
      if (this.sfxVolume <= 0) {
        this.sfxVolume = this.lastNonZeroSfxVolume > 0 ? this.lastNonZeroSfxVolume : 0.6;
      }
    }
    this.syncSfxGain();
  }

  isSfxMuted(): boolean {
    return this.sfxMuted || this.sfxVolume <= 0;
  }

  /** BGM Volume in [0, 1]. */
  setBgmVolume(volume: number): void {
    const clamped = clamp01(volume, 0.45);
    this.bgmVolume = clamped;
    if (clamped > 0) {
      this.lastNonZeroBgmVolume = clamped;
      this.bgmMuted = false;
    } else {
      this.bgmMuted = true;
    }
    this.syncBgmGain();
    this.maybeStartDesiredBgm();
  }

  getBgmVolume(): number {
    return this.bgmMuted ? 0 : this.bgmVolume;
  }

  setBgmMuted(muted: boolean): void {
    if (muted) {
      if (this.bgmVolume > 0) {
        this.lastNonZeroBgmVolume = this.bgmVolume;
      }
      this.bgmMuted = true;
    } else {
      this.bgmMuted = false;
      if (this.bgmVolume <= 0) {
        this.bgmVolume = this.lastNonZeroBgmVolume > 0 ? this.lastNonZeroBgmVolume : 0.45;
      }
    }
    this.syncBgmGain();
    this.maybeStartDesiredBgm();
  }

  isBgmMuted(): boolean {
    return this.bgmMuted || this.bgmVolume <= 0;
  }

  /** Backward-compatible SFX volume/mute aliases. */
  setVolume(volume: number): void {
    this.setSfxVolume(volume);
  }

  getVolume(): number {
    return this.getSfxVolume();
  }

  setMuted(muted: boolean): void {
    this.setSfxMuted(muted);
  }

  isMuted(): boolean {
    return this.isSfxMuted();
  }

  /** Switch 3-theme synthwave BGM with 0.8s crossfade and deferred startup. */
  setBgmTheme(theme: BgmTheme): void {
    this.desiredBgmTheme = theme;
    if (!this.ctx || !this.bgmGain) return;
    if (theme === this.activeBgmTheme) return;

    if (theme === 'none') {
      this.fadeOutActiveBgm();
      return;
    }

    const buffer = this.bgmBuffers.get(theme);
    if (buffer) {
      this.crossfadeToBuffer(theme, buffer);
    }
  }

  /** Combo-scaled hit tick (frequency rises smoothly with combo, clamped). */
  playHit(isCrit: boolean, isSuperCrit: boolean, combo: number): void {
    if (!this.ctx || this.isSfxMuted()) return;
    const t = nowMs();
    if (t - this.lastHitAt < HIT_COOLDOWN_MS) return;
    this.lastHitAt = t;

    const clampedCombo = Math.max(0, Math.min(80, combo));
    const comboRate = 1 + clampedCombo * 0.004;
    if (
      this.playBuffer(isCrit || isSuperCrit ? 'hit_crit' : 'hit', {
        priority: 'low',
        baseGain: isSuperCrit ? 0.34 : isCrit ? 0.28 : 0.2,
        pitchMin: (isSuperCrit ? 1.12 : 0.94) * comboRate,
        pitchMax: (isSuperCrit ? 1.24 : 1.08) * comboRate,
      })
    ) {
      return;
    }

    const baseFreq = 260 + clampedCombo * 5.5;
    const freq = isSuperCrit ? baseFreq * 1.65 : isCrit ? baseFreq * 1.32 : baseFreq;

    this.scheduleTone({
      priority: 'low',
      type: isSuperCrit ? 'sawtooth' : isCrit ? 'triangle' : 'sine',
      startFreq: freq,
      endFreq: freq * 0.68,
      durationSec: isSuperCrit ? 0.08 : isCrit ? 0.065 : 0.045,
      peakGain: isSuperCrit ? 0.14 : isCrit ? 0.11 : 0.075,
      filterType: isSuperCrit || isCrit ? 'lowpass' : undefined,
      filterFreqStart: 3600,
      filterFreqEnd: 1100,
    });

    if (isSuperCrit) {
      this.scheduleTone({
        priority: 'low',
        type: 'sine',
        startFreq: freq * 1.5,
        endFreq: freq * 2.0,
        durationSec: 0.07,
        peakGain: 0.08,
      });
    }
  }

  /** Node shatter pop/crunch; heavier pitch for armored/elite nodes. */
  playNodeDestroy(isRareOrElite: boolean, combo: number): void {
    if (!this.ctx || this.isSfxMuted()) return;

    const clampedCombo = Math.max(0, Math.min(60, combo));
    const pitchScale = 1 + clampedCombo * 0.004;
    if (
      this.playBuffer(isRareOrElite ? 'destroy_elite' : 'destroy', {
        priority: 'low',
        baseGain: isRareOrElite ? 0.4 : 0.28,
        pitchMin: 0.92 * pitchScale,
        pitchMax: 1.08 * pitchScale,
      })
    ) {
      return;
    }

    const fallbackPitchScale = 1 + clampedCombo * 0.008;
    const startFreq = (isRareOrElite ? 220 : 320) * fallbackPitchScale;

    this.scheduleTone({
      priority: 'low',
      type: isRareOrElite ? 'sawtooth' : 'triangle',
      startFreq,
      endFreq: isRareOrElite ? 68 : 95,
      durationSec: isRareOrElite ? 0.18 : 0.11,
      peakGain: isRareOrElite ? 0.18 : 0.12,
      filterType: 'lowpass',
      filterFreqStart: isRareOrElite ? 2200 : 2800,
      filterFreqEnd: 280,
    });

    if (isRareOrElite) {
      this.scheduleTone({
        priority: 'low',
        type: 'sine',
        startFreq: 660 * fallbackPitchScale,
        endFreq: 990 * fallbackPitchScale,
        durationSec: 0.16,
        peakGain: 0.09,
        delaySec: 0.02,
      });
    }
  }

  /** Throttled (>= 38ms cooldown) crystalline arpeggio step on shard pickup. */
  playShardPickup(currency: CurrencyType): void {
    if (!this.ctx || this.isSfxMuted()) return;
    const t = nowMs();
    if (t - this.lastShardAt < SHARD_COOLDOWN_MS) return;
    this.lastShardAt = t;

    const baseNote = SHARD_ARPEGGIO_HZ[this.shardStepIndex % SHARD_ARPEGGIO_HZ.length];
    this.shardStepIndex = (this.shardStepIndex + 1) % SHARD_ARPEGGIO_HZ.length;

    const mult =
      currency === 'omega'
        ? 1.75
        : currency === 'quantum'
          ? 1.5
          : currency === 'core'
            ? 1.25
            : 1.0;

    if (
      this.playBuffer('shard', {
        priority: 'low',
        baseGain: currency === 'bit' ? 0.16 : 0.24,
        pitchOverride: (baseNote / 783.99) * mult,
      })
    ) {
      return;
    }

    const freq = baseNote * mult;

    this.scheduleTone({
      priority: 'low',
      type: 'sine',
      startFreq: freq,
      endFreq: freq * 1.04,
      durationSec: currency === 'bit' ? 0.075 : 0.13,
      peakGain: currency === 'bit' ? 0.065 : 0.1,
    });

    if (currency === 'quantum' || currency === 'omega') {
      this.scheduleTone({
        priority: 'low',
        type: 'triangle',
        startFreq: freq * 1.5,
        endFreq: freq * 2.0,
        durationSec: 0.14,
        peakGain: 0.065,
        delaySec: 0.015,
      });
    }
  }

  /** Deep sub-bass drop + swept filter shimmer for EMP & Double Nova. */
  playEmpBlast(isSecondaryNova = false): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('emp', {
        priority: 'high',
        baseGain: isSecondaryNova ? 0.42 : 0.54,
        pitchOverride: isSecondaryNova ? 1.18 : 1.0,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'high',
      type: 'sine',
      startFreq: isSecondaryNova ? 175 : 140,
      endFreq: isSecondaryNova ? 44 : 34,
      durationSec: isSecondaryNova ? 0.34 : 0.48,
      peakGain: isSecondaryNova ? 0.24 : 0.32,
      attackSec: 0.005,
    });

    this.scheduleTone({
      priority: 'high',
      type: 'sawtooth',
      startFreq: isSecondaryNova ? 640 : 480,
      endFreq: 110,
      durationSec: isSecondaryNova ? 0.28 : 0.4,
      peakGain: isSecondaryNova ? 0.11 : 0.15,
      filterType: 'bandpass',
      filterFreqStart: 2400,
      filterFreqEnd: 260,
      filterQ: 2.2,
    });

    this.scheduleNoiseBurst({
      priority: 'high',
      durationSec: isSecondaryNova ? 0.22 : 0.32,
      peakGain: isSecondaryNova ? 0.09 : 0.13,
      filterType: 'highpass',
      filterFreqStart: 2800,
      filterFreqEnd: 420,
      filterQ: 1.4,
    });
  }

  /** Crisp zap for chain lightning / auto-laser bursts (lightly throttled). */
  playZap(combo: number): void {
    if (!this.ctx || this.isSfxMuted()) return;
    const t = nowMs();
    if (t - this.lastZapAt < ZAP_COOLDOWN_MS) return;
    this.lastZapAt = t;

    const clampedCombo = Math.max(0, Math.min(60, combo));
    if (
      this.playBuffer('zap', {
        priority: 'low',
        baseGain: 0.18,
        pitchMin: 0.94 + clampedCombo * 0.003,
        pitchMax: 1.12 + clampedCombo * 0.003,
      })
    ) {
      return;
    }

    const startFreq = 1050 + clampedCombo * 7;

    this.scheduleTone({
      priority: 'low',
      type: 'sawtooth',
      startFreq,
      endFreq: 240,
      durationSec: 0.065,
      peakGain: 0.075,
      filterType: 'bandpass',
      filterFreqStart: 2400,
      filterFreqEnd: 700,
      filterQ: 1.8,
    });
  }

  /** Boss alert siren/chord on boss run start. */
  playBossAlert(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('boss_alert', {
        priority: 'high',
        baseGain: 0.48,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'high',
      type: 'sawtooth',
      startFreq: 220,
      endFreq: 440,
      durationSec: 0.32,
      peakGain: 0.14,
      filterType: 'lowpass',
      filterFreqStart: 900,
      filterFreqEnd: 2600,
    });

    this.scheduleTone({
      priority: 'high',
      type: 'sawtooth',
      startFreq: 440,
      endFreq: 220,
      durationSec: 0.36,
      peakGain: 0.14,
      delaySec: 0.28,
      filterType: 'lowpass',
      filterFreqStart: 2600,
      filterFreqEnd: 700,
    });

    this.scheduleTone({
      priority: 'high',
      type: 'triangle',
      startFreq: 110,
      endFreq: 98,
      durationSec: 0.65,
      peakGain: 0.2,
    });
  }

  /** Boss phase transition / shield break dissonant -> power chord. */
  playBossPhase(phaseIndex: number): void {
    if (!this.ctx || this.isSfxMuted()) return;
    if (
      this.playBuffer('boss_phase', {
        priority: 'high',
        baseGain: 0.48,
        pitchOverride: 1 + Math.max(0, phaseIndex - 1) * 0.08,
      })
    ) {
      return;
    }

    const root = 146.83 * (1 + Math.max(0, phaseIndex - 1) * 0.12);

    this.scheduleTone({
      priority: 'high',
      type: 'sawtooth',
      startFreq: root * 1.414,
      endFreq: root * 1.5,
      durationSec: 0.24,
      peakGain: 0.13,
      filterType: 'bandpass',
      filterFreqStart: 1800,
      filterFreqEnd: 900,
    });

    this.scheduleTone({
      priority: 'high',
      type: 'triangle',
      startFreq: root,
      endFreq: root,
      durationSec: 0.38,
      peakGain: 0.18,
      delaySec: 0.14,
    });

    this.scheduleTone({
      priority: 'high',
      type: 'sawtooth',
      startFreq: root * 1.5,
      endFreq: root * 1.5,
      durationSec: 0.36,
      peakGain: 0.12,
      delaySec: 0.14,
      filterType: 'lowpass',
      filterFreqStart: 2200,
      filterFreqEnd: 850,
    });
  }

  /** Triumphant cyber chord progression on boss kill / MAINFRAME ZERO victory. */
  playVictory(isFinalBoss: boolean): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('victory', {
        priority: 'high',
        baseGain: isFinalBoss ? 0.55 : 0.46,
        pitchOverride: isFinalBoss ? 1.0 : 1.08,
      })
    ) {
      return;
    }

    const progression = isFinalBoss
      ? [
          { freqs: [261.63, 392.0, 523.25], delay: 0, dur: 0.24 },
          { freqs: [293.66, 440.0, 587.33], delay: 0.18, dur: 0.24 },
          { freqs: [329.63, 493.88, 659.25], delay: 0.36, dur: 0.26 },
          { freqs: [392.0, 587.33, 783.99, 1046.5], delay: 0.54, dur: 0.65 },
        ]
      : [
          { freqs: [261.63, 392.0], delay: 0, dur: 0.2 },
          { freqs: [329.63, 493.88], delay: 0.16, dur: 0.22 },
          { freqs: [392.0, 587.33, 783.99], delay: 0.32, dur: 0.48 },
        ];

    for (const step of progression) {
      for (const freq of step.freqs) {
        this.scheduleTone({
          priority: 'high',
          type: 'triangle',
          startFreq: freq,
          endFreq: freq,
          durationSec: step.dur,
          peakGain: 0.12,
          delaySec: step.delay,
          attackSec: 0.012,
        });
      }
    }
  }

  /** Skill upgrade purchase chime. */
  playUpgrade(tier: 1 | 2 | 3 | 4 | 5 = 1): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('upgrade', {
        priority: 'high',
        baseGain: 0.36,
        pitchOverride: 1 + (tier - 1) * 0.07,
      })
    ) {
      return;
    }

    const base = 440 * (1 + (tier - 1) * 0.16);
    this.scheduleTone({
      priority: 'high',
      type: 'sine',
      startFreq: base,
      endFreq: base * 1.25,
      durationSec: 0.11,
      peakGain: 0.13,
    });
    this.scheduleTone({
      priority: 'high',
      type: 'triangle',
      startFreq: base * 1.5,
      endFreq: base * 1.5,
      durationSec: 0.14,
      peakGain: 0.09,
      delaySec: 0.045,
    });
  }

  /** Crisp tactical UI click for buttons, tabs, and toggles. */
  playUiClick(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('ui_click', {
        priority: 'high',
        baseGain: 0.28,
        pitchMin: 0.96,
        pitchMax: 1.05,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'high',
      type: 'sine',
      startFreq: 980,
      endFreq: 620,
      durationSec: 0.04,
      peakGain: 0.08,
    });
  }

  /** Rising 0.16s Plasma Railgun charge telegraph. */
  playRailgunCharge(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('railgun_charge', {
        priority: 'high',
        baseGain: 0.36,
        pitchMin: 0.97,
        pitchMax: 1.04,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'high',
      type: 'sawtooth',
      startFreq: 210,
      endFreq: 1380,
      durationSec: 0.16,
      peakGain: 0.1,
      filterType: 'bandpass',
      filterFreqStart: 500,
      filterFreqEnd: 3400,
      filterQ: 2.2,
    });
  }

  /** Heavy Plasma Railgun piercing cannon discharge. */
  playRailgun(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('railgun_fire', {
        priority: 'high',
        baseGain: 0.45,
        pitchMin: 0.96,
        pitchMax: 1.05,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'high',
      type: 'sawtooth',
      startFreq: 920,
      endFreq: 92,
      durationSec: 0.28,
      peakGain: 0.17,
      filterType: 'bandpass',
      filterFreqStart: 3200,
      filterFreqEnd: 420,
      filterQ: 2.0,
    });
    this.scheduleTone({
      priority: 'high',
      type: 'sine',
      startFreq: 160,
      endFreq: 42,
      durationSec: 0.25,
      peakGain: 0.22,
    });
  }

  /** Singularity Rift collapse & gravity implosion snap. */
  playRiftImplode(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('rift_implode', {
        priority: 'high',
        baseGain: 0.42,
        pitchMin: 0.95,
        pitchMax: 1.06,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'high',
      type: 'sine',
      startFreq: 115,
      endFreq: 28,
      durationSec: 0.36,
      peakGain: 0.22,
    });
    this.scheduleNoiseBurst({
      priority: 'low',
      durationSec: 0.22,
      peakGain: 0.1,
      filterType: 'bandpass',
      filterFreqStart: 1800,
      filterFreqEnd: 260,
    });
  }

  /** Crisp crimson shatter when Elite Execution triggers. */
  playExecute(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('execute', {
        priority: 'high',
        baseGain: 0.36,
        pitchMin: 0.95,
        pitchMax: 1.08,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'high',
      type: 'triangle',
      startFreq: 1240,
      endFreq: 310,
      durationSec: 0.16,
      peakGain: 0.15,
    });
    this.scheduleNoiseBurst({
      priority: 'low',
      durationSec: 0.12,
      peakGain: 0.1,
      filterType: 'highpass',
      filterFreqStart: 2200,
      filterFreqEnd: 900,
    });
  }

  /** Vertical Orbital Barrage sky-pillar impact. */
  playBarrage(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('barrage', {
        priority: 'low',
        baseGain: 0.34,
        pitchMin: 0.92,
        pitchMax: 1.1,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'low',
      type: 'sine',
      startFreq: 210,
      endFreq: 46,
      durationSec: 0.26,
      peakGain: 0.18,
    });
    this.scheduleTone({
      priority: 'low',
      type: 'triangle',
      startFreq: 780,
      endFreq: 190,
      durationSec: 0.2,
      peakGain: 0.09,
    });
  }

  /** Boss Shield Barrier shatter -> BREACH STAGGER sound! */
  playStagger(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('stagger', {
        priority: 'high',
        baseGain: 0.5,
      })
    ) {
      return;
    }

    this.scheduleNoiseBurst({
      priority: 'high',
      durationSec: 0.34,
      peakGain: 0.18,
      filterType: 'bandpass',
      filterFreqStart: 3600,
      filterFreqEnd: 520,
      filterQ: 1.4,
    });
    this.scheduleTone({
      priority: 'high',
      type: 'sawtooth',
      startFreq: 220,
      endFreq: 440,
      durationSec: 0.35,
      peakGain: 0.16,
      filterType: 'lowpass',
      filterFreqStart: 2400,
      filterFreqEnd: 900,
    });
    this.scheduleTone({
      priority: 'high',
      type: 'triangle',
      startFreq: 659.25,
      endFreq: 880,
      durationSec: 0.38,
      peakGain: 0.14,
      delaySec: 0.08,
    });
  }

  /** Subtle crimson telegraph alarm for boss hazard beams/zones. */
  playHazardWarn(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('hazard_warn', {
        priority: 'low',
        baseGain: 0.22,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'low',
      type: 'square',
      startFreq: 520,
      endFreq: 480,
      durationSec: 0.1,
      peakGain: 0.07,
      filterType: 'bandpass',
      filterFreqStart: 1200,
      filterFreqEnd: 900,
    });
  }

  /** Arena-wide prismatic Supernova Core detonation. */
  playSupernova(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('supernova', {
        priority: 'high',
        baseGain: 0.54,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'high',
      type: 'sine',
      startFreq: 130,
      endFreq: 28,
      durationSec: 0.58,
      peakGain: 0.3,
    });
    this.scheduleTone({
      priority: 'high',
      type: 'triangle',
      startFreq: 523.25,
      endFreq: 1046.5,
      durationSec: 0.42,
      peakGain: 0.13,
      delaySec: 0.05,
    });
    this.scheduleNoiseBurst({
      priority: 'high',
      durationSec: 0.38,
      peakGain: 0.14,
      filterType: 'bandpass',
      filterFreqStart: 2800,
      filterFreqEnd: 350,
    });
  }

  /** Rising euphoric synth chord when Hyper Fever tier ignites. */
  playFeverUp(tier: number): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('fever_up', {
        priority: 'high',
        baseGain: 0.4,
        pitchOverride: 1 + Math.max(0, tier - 1) * 0.1,
      })
    ) {
      return;
    }

    const base = 392 * (1 + Math.max(0, tier - 1) * 0.22);
    [1, 1.25, 1.5].forEach((ratio, idx) => {
      this.scheduleTone({
        priority: 'high',
        type: 'triangle',
        startFreq: base * ratio,
        endFreq: base * ratio * 1.03,
        durationSec: 0.22,
        peakGain: 0.11,
        delaySec: idx * 0.055,
      });
    });
  }

  /** Soft low error buzz when unaffordable or locked. */
  playError(): void {
    if (!this.ctx || this.isSfxMuted()) return;

    if (
      this.playBuffer('error', {
        priority: 'high',
        baseGain: 0.34,
      })
    ) {
      return;
    }

    this.scheduleTone({
      priority: 'high',
      type: 'square',
      startFreq: 165,
      endFreq: 118,
      durationSec: 0.14,
      peakGain: 0.09,
      filterType: 'lowpass',
      filterFreqStart: 620,
      filterFreqEnd: 280,
    });
  }

  /** Current active oscillator/voice count (0..16). */
  getActiveVoiceCount(): number {
    return this.activeVoices;
  }

  dispose(): void {
    this.stopDeckImmediately(0);
    this.stopDeckImmediately(1);
    for (const deck of this.bgmDecks) {
      if (deck.gain) {
        try {
          deck.gain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        deck.gain = null;
      }
    }
    this.activeBgmTheme = 'none';

    for (const timer of this.safetyTimers) {
      clearTimeout(timer);
    }
    this.safetyTimers.clear();
    this.activeVoices = 0;

    if (this.sfxGain) {
      try {
        this.sfxGain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.sfxGain = null;
    }

    if (this.bgmGain) {
      try {
        this.bgmGain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.bgmGain = null;
    }

    if (this.compressor) {
      try {
        this.compressor.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.compressor = null;
    }

    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      this.noiseBuffer = null;
      this.preloadStarted = false;
      this.sfxBuffers.clear();
      this.bgmBuffers.clear();
      ctxToClose.close().catch(() => {});
    }
  }
}

export const audio = new NeonAudioEngine();
