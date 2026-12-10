import { BossId, GameSpeed, GlowQuality, ParticleDensity, SaveState, Settings, VfxIntensity } from './types';

export const STORAGE_KEY = 'neon_breach_save_v3';
export const LEGACY_V2_STORAGE_KEY = 'neon_breach_save_v2';
export const LEGACY_V1_STORAGE_KEY = 'neon_breach_save_v1';
export const SAVE_VERSION = 3;
export const SAVE_CODE_PREFIX = 'NB3:';
const LEGACY_V2_CODE_PREFIX = 'NB2:';

const VALID_BOSSES: BossId[] = ['sentinel', 'nexus', 'warden', 'mainframe'];
const VALID_GLOW_QUALITIES: GlowQuality[] = ['high', 'medium', 'low'];
const VALID_PARTICLE_DENSITIES: ParticleDensity[] = ['high', 'medium', 'low'];
const VALID_VFX_INTENSITIES: VfxIntensity[] = ['full', 'balanced', 'minimal'];
const VALID_GAME_SPEEDS: GameSpeed[] = [1, 2, 4];

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clampNonNegative(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, value);
}

function sanitizeGlowQuality(value: unknown, fallback: GlowQuality): GlowQuality {
  return VALID_GLOW_QUALITIES.includes(value as GlowQuality) ? (value as GlowQuality) : fallback;
}

function sanitizeParticleDensity(value: unknown, fallback: ParticleDensity): ParticleDensity {
  return VALID_PARTICLE_DENSITIES.includes(value as ParticleDensity)
    ? (value as ParticleDensity)
    : fallback;
}

function sanitizeVfxIntensity(value: unknown, fallback: VfxIntensity): VfxIntensity {
  return VALID_VFX_INTENSITIES.includes(value as VfxIntensity)
    ? (value as VfxIntensity)
    : fallback;
}

function sanitizeGameSpeed(value: unknown, fallback: GameSpeed): GameSpeed {
  return VALID_GAME_SPEEDS.includes(value as GameSpeed) ? (value as GameSpeed) : fallback;
}

function sanitizeBossBestTimes(raw: unknown): Partial<Record<BossId, number>> {
  const bossBestTimes: Partial<Record<BossId, number>> = {};
  if (raw && typeof raw === 'object') {
    for (const id of VALID_BOSSES) {
      const t = (raw as Record<string, unknown>)[id];
      if (typeof t === 'number' && Number.isFinite(t) && t > 0) {
        bossBestTimes[id] = t;
      }
    }
  }
  return bossBestTimes;
}

function sanitizeDefeatedBosses(raw: unknown): BossId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<BossId>();
  for (const item of raw) {
    if (VALID_BOSSES.includes(item as BossId)) {
      seen.add(item as BossId);
    }
  }
  return Array.from(seen);
}

function sanitizeSkillLevels(raw: Record<string, unknown>): Record<string, number> {
  const result: Record<string, number> = { root_breach: 1 };
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      const lvl = Math.max(0, Math.floor(val));
      if (key === 'root_breach') {
        result[key] = Math.max(1, lvl);
      } else {
        result[key] = lvl;
      }
    }
  }
  return result;
}

export function getDefaultSettings(): Settings {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return {
    sfxVolume: 0.6,
    bgmVolume: 0.45,
    sfxMuted: false,
    bgmMuted: false,
    shakeEnabled: true,
    shakeIntensity: prefersReduced ? 0.15 : 0.35,
    glowQuality: 'high',
    particleDensity: 'high',
    vfxIntensity: 'full',
    bossClarityMode: true,
    showDamageNumbers: true,
    autoShowSummary: true,
    gameSpeed: 1,
  };
}

export function createInitialSave(): SaveState {
  return {
    version: SAVE_VERSION,
    resources: { bit: 0, core: 0, quantum: 0, omega: 0 },
    skillLevels: { root_breach: 1 },
    defeatedBosses: [],
    bossBestTimes: {},
    unlockedAchievements: [],
    stats: {
      totalPlayTimeSec: 0,
      totalRuns: 0,
      totalNodesDestroyed: 0,
      totalElitesDestroyed: 0,
      totalBossStaggers: 0,
      totalBitEarned: 0,
      totalCoreEarned: 0,
      totalQuantumEarned: 0,
      totalOmegaEarned: 0,
      bestCombo: 0,
      bestRunBit: 0,
      bestDps: 0,
      totalEmpUsed: 0,
      clearTimeSec: null,
    },
    lastRun: null,
    prevNormalRunBit: 0,
    endlessOverclockLevel: 0,
    maxOverclockCleared: 0,
    autopilotEnabled: false,
    autoLoopEnabled: false,
    settings: getDefaultSettings(),
  };
}

export function migrateV2ToV3(rawV2: unknown): SaveState | null {
  if (!rawV2 || typeof rawV2 !== 'object') return null;
  const obj = rawV2 as Partial<SaveState> & { settings?: Partial<Settings> & { shakeIntensity?: number } };
  if (obj.version !== 2) return null;
  if (!obj.resources || typeof obj.resources.bit !== 'number') return null;
  if (!obj.skillLevels || typeof obj.skillLevels !== 'object' || Array.isArray(obj.skillLevels)) {
    return null;
  }

  const base = createInitialSave();
  const defeatedBosses = sanitizeDefeatedBosses(obj.defeatedBosses);
  const rawSettings: Partial<Settings> =
    obj.settings && typeof obj.settings === 'object' ? obj.settings : {};

  let shakeEnabled = true;
  let shakeIntensity = base.settings.shakeIntensity;
  if (typeof rawSettings.shakeIntensity === 'number' && Number.isFinite(rawSettings.shakeIntensity)) {
    if (rawSettings.shakeIntensity === 0) {
      shakeEnabled = false;
      shakeIntensity = 0.35;
    } else if (rawSettings.shakeIntensity === 0.85) {
      shakeEnabled = true;
      shakeIntensity = base.settings.shakeIntensity;
    } else {
      shakeEnabled = true;
      shakeIntensity = clamp01(rawSettings.shakeIntensity, base.settings.shakeIntensity);
    }
  }

  const settings: Settings = {
    sfxVolume: clamp01(rawSettings.sfxVolume, base.settings.sfxVolume),
    bgmVolume: 0.45,
    sfxMuted: false,
    bgmMuted: false,
    shakeEnabled,
    shakeIntensity,
    glowQuality: sanitizeGlowQuality(rawSettings.glowQuality, base.settings.glowQuality),
    particleDensity: sanitizeParticleDensity(rawSettings.particleDensity, base.settings.particleDensity),
    vfxIntensity: 'full',
    bossClarityMode: true,
    showDamageNumbers:
      typeof rawSettings.showDamageNumbers === 'boolean'
        ? rawSettings.showDamageNumbers
        : base.settings.showDamageNumbers,
    autoShowSummary:
      typeof rawSettings.autoShowSummary === 'boolean'
        ? rawSettings.autoShowSummary
        : base.settings.autoShowSummary,
    gameSpeed: 1,
  };

  return {
    ...base,
    version: SAVE_VERSION,
    resources: {
      bit: clampNonNegative(Number(obj.resources.bit)),
      core: clampNonNegative(Number(obj.resources.core)),
      quantum: clampNonNegative(Number(obj.resources.quantum)),
      omega: clampNonNegative(Number(obj.resources.omega)),
    },
    skillLevels: sanitizeSkillLevels(obj.skillLevels as Record<string, unknown>),
    defeatedBosses,
    bossBestTimes: sanitizeBossBestTimes(obj.bossBestTimes),
    unlockedAchievements: Array.isArray(obj.unlockedAchievements)
      ? obj.unlockedAchievements.filter((a): a is string => typeof a === 'string')
      : [],
    stats: {
      ...base.stats,
      ...(obj.stats && typeof obj.stats === 'object' && !Array.isArray(obj.stats) ? obj.stats : {}),
    },
    lastRun: obj.lastRun ?? null,
    prevNormalRunBit: clampNonNegative(Number(obj.prevNormalRunBit)),
    endlessOverclockLevel: Math.max(0, Math.floor(Number(obj.endlessOverclockLevel) || 0)),
    maxOverclockCleared: Math.max(0, Math.floor(Number(obj.maxOverclockCleared) || 0)),
    autopilotEnabled: Boolean(obj.autopilotEnabled),
    autoLoopEnabled: Boolean(obj.autoLoopEnabled),
    settings,
  };
}

export function validateSave(raw: unknown): SaveState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SaveState>;
  if (typeof obj.version !== 'number') return null;
  if (obj.version === 2) {
    return migrateV2ToV3(raw);
  }
  if (obj.version !== SAVE_VERSION) return null;
  if (!obj.resources || typeof obj.resources.bit !== 'number') return null;
  if (!obj.skillLevels || typeof obj.skillLevels !== 'object' || Array.isArray(obj.skillLevels)) {
    return null;
  }

  const base = createInitialSave();
  const defeatedBosses = sanitizeDefeatedBosses(obj.defeatedBosses);
  const mainframeDefeated = defeatedBosses.includes('mainframe');
  const rawSettings =
    obj.settings && typeof obj.settings === 'object' ? (obj.settings as Partial<Settings>) : {};

  const sanitizedSpeed = sanitizeGameSpeed(rawSettings.gameSpeed, base.settings.gameSpeed);

  const settings: Settings = {
    sfxVolume: clamp01(rawSettings.sfxVolume, base.settings.sfxVolume),
    bgmVolume: clamp01(rawSettings.bgmVolume, base.settings.bgmVolume),
    sfxMuted:
      typeof rawSettings.sfxMuted === 'boolean' ? rawSettings.sfxMuted : base.settings.sfxMuted,
    bgmMuted:
      typeof rawSettings.bgmMuted === 'boolean' ? rawSettings.bgmMuted : base.settings.bgmMuted,
    shakeEnabled:
      typeof rawSettings.shakeEnabled === 'boolean'
        ? rawSettings.shakeEnabled
        : base.settings.shakeEnabled,
    shakeIntensity: clamp01(rawSettings.shakeIntensity, base.settings.shakeIntensity),
    glowQuality: sanitizeGlowQuality(rawSettings.glowQuality, base.settings.glowQuality),
    particleDensity: sanitizeParticleDensity(
      rawSettings.particleDensity,
      base.settings.particleDensity
    ),
    vfxIntensity: sanitizeVfxIntensity(rawSettings.vfxIntensity, base.settings.vfxIntensity),
    bossClarityMode:
      typeof rawSettings.bossClarityMode === 'boolean'
        ? rawSettings.bossClarityMode
        : base.settings.bossClarityMode,
    showDamageNumbers:
      typeof rawSettings.showDamageNumbers === 'boolean'
        ? rawSettings.showDamageNumbers
        : base.settings.showDamageNumbers,
    autoShowSummary:
      typeof rawSettings.autoShowSummary === 'boolean'
        ? rawSettings.autoShowSummary
        : base.settings.autoShowSummary,
    gameSpeed: mainframeDefeated ? sanitizedSpeed : 1,
  };

  return {
    ...base,
    ...obj,
    version: SAVE_VERSION,
    resources: {
      bit: clampNonNegative(Number(obj.resources.bit)),
      core: clampNonNegative(Number(obj.resources.core)),
      quantum: clampNonNegative(Number(obj.resources.quantum)),
      omega: clampNonNegative(Number(obj.resources.omega)),
    },
    skillLevels: sanitizeSkillLevels(obj.skillLevels as Record<string, unknown>),
    defeatedBosses,
    bossBestTimes: sanitizeBossBestTimes(obj.bossBestTimes),
    unlockedAchievements: Array.isArray(obj.unlockedAchievements)
      ? obj.unlockedAchievements.filter((a): a is string => typeof a === 'string')
      : [],
    stats: {
      ...base.stats,
      ...(obj.stats && typeof obj.stats === 'object' && !Array.isArray(obj.stats) ? obj.stats : {}),
    },
    lastRun: obj.lastRun ?? null,
    prevNormalRunBit: clampNonNegative(Number(obj.prevNormalRunBit)),
    endlessOverclockLevel: Math.max(0, Math.floor(Number(obj.endlessOverclockLevel) || 0)),
    maxOverclockCleared: Math.max(0, Math.floor(Number(obj.maxOverclockCleared) || 0)),
    autopilotEnabled: Boolean(obj.autopilotEnabled),
    autoLoopEnabled: Boolean(obj.autoLoopEnabled),
    settings,
  };
}

export function loadSave(): SaveState {
  try {
    const rawV3 = localStorage.getItem(STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3);
      const validated = validateSave(parsed);
      if (validated) return validated;
    }
  } catch {
    // Ignore corrupted v3 JSON and fall back to v2 migration
  }

  try {
    const rawV2 = localStorage.getItem(LEGACY_V2_STORAGE_KEY);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2);
      const migrated = migrateV2ToV3(parsedV2);
      if (migrated) {
        persistSave(migrated);
        return migrated;
      }
    }
  } catch {
    // Ignore corrupted v2 JSON
  }

  return createInitialSave();
}

export function persistSave(save: SaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function resetSave(): SaveState {
  const fresh = createInitialSave();
  persistSave(fresh);
  return fresh;
}

export function exportSaveCode(save: SaveState): string {
  const json = JSON.stringify(save);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return SAVE_CODE_PREFIX + btoa(binary);
}

export function importSaveCode(code: string): SaveState | null {
  try {
    const trimmed = code.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('NB1:')) return null; // Reject incompatible v1 saves cleanly
    let payload = trimmed;
    if (trimmed.startsWith(SAVE_CODE_PREFIX)) {
      payload = trimmed.slice(SAVE_CODE_PREFIX.length);
    } else if (trimmed.startsWith(LEGACY_V2_CODE_PREFIX)) {
      payload = trimmed.slice(LEGACY_V2_CODE_PREFIX.length);
    }
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    return validateSave(parsed);
  } catch {
    return null;
  }
}
