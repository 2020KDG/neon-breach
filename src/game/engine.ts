import { evaluateAchievements } from './achievements';
import { audio } from './audio';
import {
  BOSSES,
  BOSS_PYLON_DAMAGE_REDUCTION,
  BOSS_REPEAT_REWARD_RATIO,
} from './bosses';
import { formatNumber } from './format';
import { persistSave, getDefaultSettings } from './save';
import { computeStats } from './skills';
import {
  AchievementDef,
  ArenaHudSnapshot,
  BossId,
  ComputedStats,
  CurrencyType,
  EnemyType,
  GameSpeed,
  RailgunCharge,
  Resources,
  RicochetShard,
  RunSummary,
  SaveState,
  Settings,
  ShockwaveEffect,
  ShockwaveKind,
} from './types';

export type {
  ArenaHudSnapshot,
  RailgunCharge,
  RicochetShard,
  ShockwaveEffect,
  ShockwaveKind,
};

export const ARENA_WIDTH = 1200;
export const ARENA_HEIGHT = 760;

export const POOL_LIMITS = {
  MAX_NODES: 300,
  MAX_SHARDS: 1200,
  MAX_PARTICLES: 3500,
  MAX_RICOCHETS: 160,
  MAX_RIFTS: 12,
  MAX_BARRAGES: 18,
} as const;

export const BASE_NODE_HP = 58;
export const BASE_NODE_BIT = 1.65;
export const BASE_SPAWN_INTERVAL_SEC = 1.15;
export const PYLON_CURSOR_ENGAGE_RADIUS = 145;
export const MAX_SUBSTEP_DT = 0.025;
export const MAX_RAILGUN_CHARGES = 4;

export const CONVERTER_BASE_COSTS = {
  bitPerCore: 1_400_000,
  corePerQuantum: 2_800,
} as const;

export function getBitToCoreCost(converterEfficiency: number): number {
  return Math.round(CONVERTER_BASE_COSTS.bitPerCore / Math.max(1, converterEfficiency));
}

export function getCoreToQuantumCost(converterEfficiency: number): number {
  return Math.round(CONVERTER_BASE_COSTS.corePerQuantum / Math.max(1, converterEfficiency));
}

export interface ArenaTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  drawWidth: number;
  drawHeight: number;
}

export function getArenaTransform(viewportWidth: number, viewportHeight: number): ArenaTransform {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const scale = Math.min(safeW / ARENA_WIDTH, safeH / ARENA_HEIGHT);
  const drawWidth = ARENA_WIDTH * scale;
  const drawHeight = ARENA_HEIGHT * scale;
  return {
    scale,
    offsetX: (safeW - drawWidth) * 0.5,
    offsetY: (safeH - drawHeight) * 0.5,
    drawWidth,
    drawHeight,
  };
}

export interface SectorConfig {
  tier: 1 | 2 | 3 | 4;
  hpMult: number;
  bitMult: number;
  coreChance: number; // average base CORE drop per normal-weighted kill when coreDropUnlocked
  quantumChance: number; // average base QUANTUM drop per normal-weighted kill when quantumDropUnlocked
  armorScale: number;
  eliteBaseChance: number;
}

export const SECTOR_CONFIGS: Record<1 | 2 | 3 | 4, SectorConfig> = {
  1: {
    tier: 1,
    hpMult: 1,
    bitMult: 1.4,
    coreChance: 0,
    quantumChance: 0,
    armorScale: 1.0,
    eliteBaseChance: 0.05,
  },
  2: {
    tier: 2,
    hpMult: 110,
    bitMult: 6.5,
    coreChance: 0.011,
    quantumChance: 0,
    armorScale: 1.14,
    eliteBaseChance: 0.15,
  },
  3: {
    tier: 3,
    hpMult: 8_500,
    bitMult: 32,
    coreChance: 0.065,
    quantumChance: 0.028,
    armorScale: 1.26,
    eliteBaseChance: 0.19,
  },
  4: {
    tier: 4,
    hpMult: 650_000,
    bitMult: 175,
    coreChance: 0.24,
    quantumChance: 0.072,
    armorScale: 1.4,
    eliteBaseChance: 0.24,
  },
};

export const WAVE_HP_MULT = [1.0, 1.45, 2.15, 3.25, 4.8] as const;
export const WAVE_REWARD_MULT = [1.0, 1.3, 1.75, 2.4, 3.3] as const;
export const WAVE_SPAWN_MULT = [1.0, 1.16, 1.34, 1.54, 1.78] as const;

export interface EnemyArchetypeConfig {
  type: EnemyType;
  hpMult: number;
  bitMult: number;
  coreMult: number;
  quantumMult: number;
  radius: number;
  speed: number;
  armor: number;
  color: string;
  drainPerSec: number;
  killTimeRestoreSec: number;
}

export const ENEMY_CONFIGS: Record<EnemyType, EnemyArchetypeConfig> = {
  DATA_NODE: {
    type: 'DATA_NODE',
    hpMult: 1.0,
    bitMult: 1.0,
    coreMult: 0.55,
    quantumMult: 0.28,
    radius: 15,
    speed: 44,
    armor: 0,
    color: '#00f0ff',
    drainPerSec: 0,
    killTimeRestoreSec: 0,
  },
  SWARM_CLUSTER: {
    type: 'SWARM_CLUSTER',
    hpMult: 0.36,
    bitMult: 0.55,
    coreMult: 0.25,
    quantumMult: 0.12,
    radius: 10,
    speed: 86,
    armor: 0,
    color: '#00ff9d',
    drainPerSec: 0,
    killTimeRestoreSec: 0,
  },
  FIREWALL_BLOCK: {
    type: 'FIREWALL_BLOCK',
    hpMult: 5.2,
    bitMult: 4.5,
    coreMult: 2.3,
    quantumMult: 0.85,
    radius: 23,
    speed: 20,
    armor: 0.55,
    color: '#ffb800',
    drainPerSec: 0,
    killTimeRestoreSec: 0,
  },
  DRAIN_SENTRY: {
    type: 'DRAIN_SENTRY',
    hpMult: 2.4,
    bitMult: 2.8,
    coreMult: 1.8,
    quantumMult: 0.65,
    radius: 17,
    speed: 34,
    armor: 0.15,
    color: '#ff2a6d',
    drainPerSec: 0.45,
    killTimeRestoreSec: 0.9,
  },
  DATA_VAULT: {
    type: 'DATA_VAULT',
    hpMult: 7.0,
    bitMult: 15.0,
    coreMult: 4.8,
    quantumMult: 1.9,
    radius: 24,
    speed: 18,
    armor: 0.2,
    color: '#ffd700',
    drainPerSec: 0,
    killTimeRestoreSec: 0,
  },
  QUANTUM_PRISM: {
    type: 'QUANTUM_PRISM',
    hpMult: 9.5,
    bitMult: 19.0,
    coreMult: 5.5,
    quantumMult: 4.2,
    radius: 21,
    speed: 28,
    armor: 0.25,
    color: '#b347ff',
    drainPerSec: 0,
    killTimeRestoreSec: 0,
  },
};

export interface EnemyNode {
  active: boolean;
  id: number;
  type: EnemyType;
  isElite: boolean;
  waveTier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  armor: number;
  color: string;
  rotation: number;
  rotSpeed: number;
  hitFlash: number;
  spawnScale: number;
  auraHitTimer: number;
  drainPerSec: number;
  killTimeRestoreSec: number;
  bitValue: number;
  coreValue: number;
  quantumValue: number;
}

export interface BossPylon {
  active: boolean;
  id: number;
  orbitAngle: number;
  orbitRadius: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
}

export interface BossHazard {
  active: boolean;
  kind: 'beam' | 'zone';
  x: number;
  y: number;
  angle: number;
  rotSpeed: number;
  radius: number; // beam half-width or zone radius
  length: number;
  telegraphTimer: number;
  maxTelegraph: number;
  activeTimer: number;
  maxActive: number;
}

export interface BossEntity {
  active: boolean;
  id: BossId;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  phases: number;
  currentPhase: number;
  shieldSegments: number;
  shieldsRemaining: number;
  staggerTimer: number;
  maxStaggerTimer: number;
  shieldInvulnTimer: number;
  drainPerSec: number;
  hitFlash: number;
  rotation: number;
  spawnAddTimer: number;
  hazardTimer: number;
  gravityPulseTimer: number;
  overclockScale: number;
}

export interface ShardEntity {
  active: boolean;
  currency: CurrencyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  color: string;
  radius: number;
  life: number;
  magnetized: boolean;
}

export interface ParticleEntity {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  drag: number;
  kind: 'spark' | 'ring' | 'line';
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface BeamEffect {
  active: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  life: number;
  maxLife: number;
  kind: 'laser' | 'chain' | 'orbital' | 'railgun';
  jaggedPoints?: Array<{ x: number; y: number }>;
}

export interface DroneEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  attackCooldown: number;
  targetNodeId: number | null;
}

export interface RiftEntity {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tickAccum: number;
  damagePerTick: number;
  implodeDamage: number;
}

export interface BarrageEntity {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  telegraphTimer: number;
  maxTelegraph: number;
  beamLife: number;
  maxBeamLife: number;
  detonated: boolean;
  damage: number;
  color: string;
}

export interface MirrorCursor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hue: number;
}

export interface CursorTrailPoint {
  x: number;
  y: number;
  life: number;
  color: string;
}

export interface RunConfig {
  save: SaveState;
  bossId?: BossId;
  endlessOverclockLevel?: number;
}

export interface EngineCallbacks {
  onHudUpdate?: (hud: ArenaHudSnapshot) => void;
  onRunEnd: (result: {
    summary: RunSummary;
    updatedSave: SaveState;
    newlyUnlockedAchievements: AchievementDef[];
    firstTimeMainframeClear: boolean;
  }) => void;
}

const MAX_FLOATING_TEXTS = 160;
const MAX_BEAMS = 128;
const MAX_SHOCKWAVES = 64;
const MAX_HAZARDS = 8;
const MAX_PYLONS = 6;
const MAX_CURSOR_TRAIL = 28;
const DPS_BUCKET_COUNT = 20;
const DPS_BUCKET_DURATION = 0.05;
const MAX_DEATH_QUEUE = 128;
const ARENA_PADDING = 46;

const CURRENCY_COLORS: Record<CurrencyType, string> = {
  bit: '#00f0ff',
  core: '#ffb800',
  quantum: '#b347ff',
  omega: '#ff77ff',
};

const PRISM_PALETTE = ['#00f0ff', '#ff2a6d', '#ffb800', '#00ff9d', '#b347ff', '#ff77ff'] as const;

const PARTICLE_DENSITY_SCALE = {
  high: 1.0,
  medium: 0.6,
  low: 0.25,
} as const;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) {
    const ex = px - x1;
    const ey = py - y1;
    return ex * ex + ey * ey;
  }
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const rx = px - projX;
  const ry = py - projY;
  return rx * rx + ry * ry;
}

function createEmptyNode(): EnemyNode {
  return {
    active: false,
    id: 0,
    type: 'DATA_NODE',
    isElite: false,
    waveTier: 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 15,
    hp: 0,
    maxHp: 1,
    armor: 0,
    color: '#00f0ff',
    rotation: 0,
    rotSpeed: 0,
    hitFlash: 0,
    spawnScale: 0,
    auraHitTimer: 0,
    drainPerSec: 0,
    killTimeRestoreSec: 0,
    bitValue: 0,
    coreValue: 0,
    quantumValue: 0,
  };
}

function createEmptyShard(): ShardEntity {
  return {
    active: false,
    currency: 'bit',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    value: 0,
    color: '#00f0ff',
    radius: 5,
    life: 0,
    magnetized: false,
  };
}

function createEmptyParticle(): ParticleEntity {
  return {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 2,
    color: '#00f0ff',
    life: 0,
    maxLife: 1,
    drag: 0.94,
    kind: 'spark',
  };
}

function createEmptyFloatingText(): FloatingText {
  return {
    active: false,
    x: 0,
    y: 0,
    vy: -40,
    text: '',
    color: '#ffffff',
    life: 0,
    maxLife: 0.65,
    scale: 1,
  };
}

function createEmptyBeam(): BeamEffect {
  return {
    active: false,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    color: '#00f0ff',
    width: 2,
    life: 0,
    maxLife: 0.14,
    kind: 'laser',
    jaggedPoints: [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ],
  };
}

function createEmptyShockwave(): ShockwaveEffect {
  return {
    active: false,
    x: 0,
    y: 0,
    radius: 10,
    maxRadius: 100,
    color: '#00f0ff',
    life: 0,
    maxLife: 0.4,
    kind: 'standard',
  };
}

function createEmptyRailgunCharge(): RailgunCharge {
  return {
    active: false,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    timer: 0,
    maxTimer: 0.16,
    color: '#00f0ff',
    width: 20,
  };
}

function createEmptyPylon(): BossPylon {
  return {
    active: false,
    id: 0,
    orbitAngle: 0,
    orbitRadius: 140,
    x: 0,
    y: 0,
    radius: 22,
    hp: 0,
    maxHp: 1,
    hitFlash: 0,
  };
}

function createEmptyHazard(): BossHazard {
  return {
    active: false,
    kind: 'beam',
    x: 0,
    y: 0,
    angle: 0,
    rotSpeed: 0,
    radius: 26,
    length: 760,
    telegraphTimer: 0,
    maxTelegraph: 1.15,
    activeTimer: 0,
    maxActive: 1.8,
  };
}

function createEmptyRicochet(): RicochetShard {
  return {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    damage: 0,
    bouncesLeft: 0,
    lastHitId: 0,
    color: '#00f0ff',
    life: 0,
    trailX: new Float64Array(6),
    trailY: new Float64Array(6),
    trailCount: 0,
  };
}

function createEmptyRift(): RiftEntity {
  return {
    active: false,
    x: 0,
    y: 0,
    radius: 125,
    life: 0,
    maxLife: 2.5,
    tickAccum: 0,
    damagePerTick: 0,
    implodeDamage: 0,
  };
}

function createEmptyBarrage(): BarrageEntity {
  return {
    active: false,
    x: 0,
    y: 0,
    radius: 75,
    telegraphTimer: 0,
    maxTelegraph: 0.28,
    beamLife: 0,
    maxBeamLife: 0.34,
    detonated: false,
    damage: 0,
    color: '#00f0ff',
  };
}

function createEmptyBoss(): BossEntity {
  return {
    active: false,
    id: 'sentinel',
    name: '',
    color: '#ff2a6d',
    x: ARENA_WIDTH * 0.5,
    y: ARENA_HEIGHT * 0.42,
    vx: 0,
    vy: 0,
    radius: 56,
    hp: 0,
    maxHp: 1,
    phases: 2,
    currentPhase: 1,
    shieldSegments: 2,
    shieldsRemaining: 2,
    staggerTimer: 0,
    maxStaggerTimer: 6.5,
    shieldInvulnTimer: 0,
    drainPerSec: 0,
    hitFlash: 0,
    rotation: 0,
    spawnAddTimer: 0,
    hazardTimer: 0,
    gravityPulseTimer: 0,
    overclockScale: 0,
  };
}

export class BreachEngine {
  readonly nodes: EnemyNode[];
  readonly shards: ShardEntity[];
  readonly particles: ParticleEntity[];
  readonly floatingTexts: FloatingText[];
  readonly beams: BeamEffect[];
  readonly shockwaves: ShockwaveEffect[];
  readonly drones: DroneEntity[];
  readonly boss: BossEntity;
  readonly pylons: BossPylon[];
  readonly hazards: BossHazard[];
  readonly ricochets: RicochetShard[];
  readonly rifts: RiftEntity[];
  readonly barrages: BarrageEntity[];
  readonly railgunCharges: RailgunCharge[];
  readonly mirrors: MirrorCursor[];
  readonly cursorTrail: CursorTrailPoint[];

  cursorX = ARENA_WIDTH * 0.5;
  cursorY = ARENA_HEIGHT * 0.5;
  cursorActive = true;
  orbitalAngle = 0;
  orbitalPrevAngle = 0;
  orbitalBeamCount = 0;
  shakeAmount = 0;
  chromaticAmount = 0;
  hitstopTimer = 0;
  overdriveTimer = 0;
  empCharge = 0;
  feverTier = 0;
  currentWave = 1;
  waveProgress = 0;
  autopilotEnabled = false;
  cursorInHazard = false;
  meltdownFinaleTimer = 0;

  private readonly callbacks: EngineCallbacks;
  private sourceSave: SaveState | null = null;
  private settings: Settings = getDefaultSettings();
  private effectiveGameSpeed: GameSpeed = 1;
  private stats: ComputedStats;

  private running = false;
  private isBossRun = false;
  private activeBossId: BossId | undefined = undefined;
  private isRepeatBossChallenge = false;
  private bossDefeated = false;
  private bossClearLingerTimer = 0;
  private overclockScale = 0;
  private orbitalTwinLv = 0;
  private cascadeCoreActive = false;
  private hitstopCooldown = 0;
  private manualOverrideTimer = 0;
  private autopilotVx = 0;
  private autopilotVy = 0;
  private trailAccum = 0;
  private prismHueStep = 0;

  private timeRemaining = 18;
  private maxTime = 18;
  private elapsed = 0;
  private maxRefundBudget = 0;
  private refundUsed = 0;

  private earned: Resources = { bit: 0, core: 0, quantum: 0, omega: 0 };
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private nodesDestroyed = 0;
  private elitesDestroyed = 0;
  private bossStaggersThisRun = 0;
  private maxWaveReached = 1;
  private empCount = 0;
  private supernovaKillCounter = 0;

  private nextNodeId = 1;
  private spawnTimer = 0;
  private auraAccumulator = 0;
  private laserAccumulator = 0;
  private orbitalAccumulator = 0;
  private railgunTimer = 0;
  private riftTimer = 0;
  private barrageTimer = 0;
  private pendingNovaTimer = 0;
  private pendingNovaX = 0;
  private pendingNovaY = 0;
  private hudEmitTimer = 0;

  // Ring cursors
  private nodeCursor = 0;
  private shardCursor = 0;
  private particleCursor = 0;
  private textCursor = 0;
  private beamCursor = 0;
  private shockwaveCursor = 0;
  private ricochetCursor = 0;
  private riftCursor = 0;
  private barrageCursor = 0;
  private railgunChargeCursor = 0;

  // Rolling 1s DPS tracker
  private readonly dpsBuckets = new Float64Array(DPS_BUCKET_COUNT);
  private dpsBucketIndex = 0;
  private dpsBucketElapsed = 0;
  private currentDps = 0;
  private peakDps = 0;

  // Scratch buffers
  private readonly laserTargetIndices: number[] = [-1, -1, -1, -1, -1, -1];
  private readonly laserTargetDistSq: number[] = [0, 0, 0, 0, 0, 0];
  private readonly chainVisitedIds: number[] = new Array(32).fill(0);
  private readonly deathQueueX = new Float64Array(MAX_DEATH_QUEUE);
  private readonly deathQueueY = new Float64Array(MAX_DEATH_QUEUE);

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;

    this.nodes = Array.from({ length: POOL_LIMITS.MAX_NODES }, createEmptyNode);
    this.shards = Array.from({ length: POOL_LIMITS.MAX_SHARDS }, createEmptyShard);
    this.particles = Array.from({ length: POOL_LIMITS.MAX_PARTICLES }, createEmptyParticle);
    this.floatingTexts = Array.from({ length: MAX_FLOATING_TEXTS }, createEmptyFloatingText);
    this.beams = Array.from({ length: MAX_BEAMS }, createEmptyBeam);
    this.shockwaves = Array.from({ length: MAX_SHOCKWAVES }, createEmptyShockwave);
    this.pylons = Array.from({ length: MAX_PYLONS }, createEmptyPylon);
    this.hazards = Array.from({ length: MAX_HAZARDS }, createEmptyHazard);
    this.ricochets = Array.from({ length: POOL_LIMITS.MAX_RICOCHETS }, createEmptyRicochet);
    this.rifts = Array.from({ length: POOL_LIMITS.MAX_RIFTS }, createEmptyRift);
    this.barrages = Array.from({ length: POOL_LIMITS.MAX_BARRAGES }, createEmptyBarrage);
    this.railgunCharges = Array.from({ length: MAX_RAILGUN_CHARGES }, createEmptyRailgunCharge);

    this.drones = [];
    this.mirrors = [];
    this.cursorTrail = [];
    this.boss = createEmptyBoss();
    this.stats = computeStats({ root_breach: 1 }, [], [], 0);
  }

  startRun(config: RunConfig): void {
    this.sourceSave = config.save;
    this.settings = { ...config.save.settings };

    const mainframeDefeated = config.save.defeatedBosses.includes('mainframe');
    this.overclockScale = Math.max(
      0,
      config.endlessOverclockLevel ??
        (mainframeDefeated ? config.save.endlessOverclockLevel : 0)
    );

    this.stats = computeStats(
      config.save.skillLevels,
      config.save.defeatedBosses,
      config.save.unlockedAchievements,
      this.overclockScale
    );

    this.orbitalTwinLv = config.save.skillLevels['aut_orbital_twin'] ?? 0;
    this.orbitalBeamCount =
      this.stats.orbitalLaserLevel > 0 ? (this.orbitalTwinLv > 0 ? 2 : 1) : 0;
    this.cascadeCoreActive = (config.save.skillLevels['aut_cascade_core'] ?? 0) > 0;
    this.autopilotEnabled = this.stats.autopilotUnlocked && Boolean(config.save.autopilotEnabled);
    const requestedSpeed = config.save.settings.gameSpeed;
    this.effectiveGameSpeed =
      this.stats.autopilotUnlocked &&
      (requestedSpeed === 1 || requestedSpeed === 2 || requestedSpeed === 4)
        ? requestedSpeed
        : 1;
    this.manualOverrideTimer = 0;
    this.autopilotVx = 0;
    this.autopilotVy = 0;
    this.cursorTrail.length = 0;
    this.trailAccum = 0;

    // Reset all pools
    for (let i = 0; i < this.nodes.length; i++) this.nodes[i].active = false;
    for (let i = 0; i < this.shards.length; i++) this.shards[i].active = false;
    for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;
    for (let i = 0; i < this.floatingTexts.length; i++) this.floatingTexts[i].active = false;
    for (let i = 0; i < this.beams.length; i++) this.beams[i].active = false;
    for (let i = 0; i < this.shockwaves.length; i++) this.shockwaves[i].active = false;
    for (let i = 0; i < this.pylons.length; i++) this.pylons[i].active = false;
    for (let i = 0; i < this.hazards.length; i++) this.hazards[i].active = false;
    for (let i = 0; i < this.ricochets.length; i++) this.ricochets[i].active = false;
    for (let i = 0; i < this.rifts.length; i++) this.rifts[i].active = false;
    for (let i = 0; i < this.barrages.length; i++) this.barrages[i].active = false;
    for (let i = 0; i < this.railgunCharges.length; i++) this.railgunCharges[i].active = false;

    this.nodeCursor = 0;
    this.shardCursor = 0;
    this.particleCursor = 0;
    this.textCursor = 0;
    this.beamCursor = 0;
    this.shockwaveCursor = 0;
    this.ricochetCursor = 0;
    this.riftCursor = 0;
    this.barrageCursor = 0;
    this.railgunChargeCursor = 0;

    this.dpsBuckets.fill(0);
    this.dpsBucketIndex = 0;
    this.dpsBucketElapsed = 0;
    this.currentDps = 0;
    this.peakDps = 0;

    this.isBossRun = Boolean(config.bossId);
    this.activeBossId = config.bossId;
    this.isRepeatBossChallenge =
      Boolean(config.bossId) &&
      config.save.defeatedBosses.includes(config.bossId!) &&
      this.overclockScale === 0;
    this.bossDefeated = false;
    this.bossClearLingerTimer = 0;
    this.meltdownFinaleTimer = 0;
    this.cursorInHazard = false;

    if (config.bossId) {
      const bossDef = BOSSES[config.bossId];
      const hpMult = Math.pow(3.1, this.overclockScale);
      const rateMult = 1 + this.overclockScale * 0.14;

      this.maxTime = bossDef.timeLimitSec;
      this.timeRemaining = bossDef.timeLimitSec;
      this.boss.active = true;
      this.boss.id = bossDef.id;
      this.boss.name = bossDef.name;
      this.boss.color = bossDef.wingColor;
      this.boss.x = ARENA_WIDTH * 0.5;
      this.boss.y = ARENA_HEIGHT * 0.42;
      const angle = Math.random() * Math.PI * 2;
      this.boss.vx = Math.cos(angle) * 38;
      this.boss.vy = Math.sin(angle) * 30;
      this.boss.radius = config.bossId === 'mainframe' ? 72 : config.bossId === 'warden' ? 64 : 56;
      this.boss.maxHp = Math.round(bossDef.maxHp * hpMult);
      this.boss.hp = this.boss.maxHp;
      this.boss.phases = bossDef.phases;
      this.boss.currentPhase = 1;
      this.boss.shieldSegments = bossDef.shieldSegments;
      this.boss.shieldsRemaining = bossDef.shieldSegments;
      this.boss.staggerTimer = 0;
      this.boss.maxStaggerTimer = this.stats.staggerDurationSec;
      this.boss.shieldInvulnTimer = 0;
      this.boss.drainPerSec = bossDef.drainPerSec * rateMult;
      this.boss.hitFlash = 0;
      this.boss.rotation = 0;
      this.boss.spawnAddTimer = 3.2;
      this.boss.hazardTimer = 2.6;
      this.boss.gravityPulseTimer = 6.5;
      this.boss.overclockScale = this.overclockScale;

      this.spawnBossPylons();
      this.safeAudio(() => audio.playBossAlert());
    } else {
      this.boss.active = false;
      this.maxTime = this.stats.runDurationSec;
      this.timeRemaining = this.stats.runDurationSec;
    }

    this.maxRefundBudget = this.maxTime * 0.4;
    this.refundUsed = 0;
    this.elapsed = 0;

    this.earned = { bit: 0, core: 0, quantum: 0, omega: 0 };
    this.combo = this.stats.startingCombo;
    this.maxCombo = this.combo;
    this.comboTimer = this.combo > 0 ? this.stats.comboDecaySec : 0;
    this.feverTier = this.computeFeverTier(this.combo);
    this.currentWave = 1;
    this.waveProgress = 0;
    this.maxWaveReached = 1;
    this.nodesDestroyed = 0;
    this.elitesDestroyed = 0;
    this.bossStaggersThisRun = 0;
    this.empCount = 0;
    this.supernovaKillCounter = 0;

    this.cursorX = ARENA_WIDTH * 0.5;
    this.cursorY = ARENA_HEIGHT * 0.65;
    this.cursorActive = true;
    this.orbitalAngle = 0;
    this.orbitalPrevAngle = 0;
    this.shakeAmount = 0;
    this.chromaticAmount = 0;
    this.hitstopTimer = 0;
    this.hitstopCooldown = 0;
    this.overdriveTimer = 0;
    this.empCharge = 0;

    this.spawnTimer = 0.08;
    this.auraAccumulator = 0;
    this.laserAccumulator = 0;
    this.orbitalAccumulator = 0;
    this.railgunTimer = this.stats.railgunLevel > 0 ? Math.min(1.2, this.stats.railgunCooldownSec) : 999;
    this.riftTimer = this.stats.singularityRiftLevel > 0 ? 1.8 : 999;
    this.barrageTimer = this.stats.orbitalBarrageLevel > 0 ? 1.4 : 999;
    this.pendingNovaTimer = 0;
    this.hudEmitTimer = 0;
    this.nextNodeId = 1;

    // Initialize drones
    this.drones.length = 0;
    const droneCount = this.stats.droneCount;
    for (let i = 0; i < droneCount; i++) {
      const a = (i / Math.max(1, droneCount)) * Math.PI * 2;
      this.drones.push({
        x: this.cursorX + Math.cos(a) * 70,
        y: this.cursorY + Math.sin(a) * 70,
        vx: 0,
        vy: 0,
        angle: a,
        attackCooldown: 0.1 + i * 0.06,
        targetNodeId: null,
      });
    }

    // Initialize Quantum Mirror Cursors
    this.mirrors.length = 0;
    for (let i = 0; i < this.stats.quantumMirrorCount; i++) {
      const a = (i / Math.max(1, this.stats.quantumMirrorCount)) * Math.PI * 2;
      this.mirrors.push({
        x: ARENA_WIDTH * 0.5 + Math.cos(a) * 180,
        y: ARENA_HEIGHT * 0.5 + Math.sin(a) * 140,
        vx: 0,
        vy: 0,
        angle: a,
        hue: (i * 120 + 280) % 360,
      });
    }

    this.running = true;

    if (this.isBossRun) {
      this.spawnBossAddWave(3, false);
    } else {
      const initialCount = Math.min(9, Math.max(5, Math.floor(this.stats.maxNodesCap * 0.3)));
      for (let i = 0; i < initialCount; i++) {
        this.spawnNormalNode();
      }
    }

    this.emitHudSnapshot();
  }

  setCursor(x: number, y: number, active = true): void {
    const nx = clamp(x, 0, ARENA_WIDTH);
    const ny = clamp(y, 0, ARENA_HEIGHT);
    if (this.autopilotEnabled && Math.hypot(nx - this.cursorX, ny - this.cursorY) > 6) {
      this.manualOverrideTimer = 1.4;
    }
    this.cursorX = nx;
    this.cursorY = ny;
    this.cursorActive = active;
  }

  setAutopilot(enabled: boolean): void {
    if (!this.stats.autopilotUnlocked) return;
    this.autopilotEnabled = enabled;
    this.manualOverrideTimer = 0;
    if (enabled) this.cursorActive = true;
    this.emitHudSnapshot();
  }

  setGameSpeed(speed: GameSpeed): void {
    const validSpeed: GameSpeed =
      this.stats.autopilotUnlocked && (speed === 1 || speed === 2 || speed === 4) ? speed : 1;
    this.effectiveGameSpeed = validSpeed;
    this.settings = {
      ...this.settings,
      gameSpeed: validSpeed,
    };
    if (this.sourceSave) {
      this.sourceSave = {
        ...this.sourceSave,
        settings: { ...this.settings },
      };
    }
    this.emitHudSnapshot();
  }

  updateSettings(settings: Settings): void {
    const validSpeed: GameSpeed =
      this.stats.autopilotUnlocked &&
      (settings.gameSpeed === 1 || settings.gameSpeed === 2 || settings.gameSpeed === 4)
        ? settings.gameSpeed
        : 1;
    this.effectiveGameSpeed = validSpeed;
    this.settings = { ...settings };
    if (this.sourceSave) {
      this.sourceSave = {
        ...this.sourceSave,
        settings: { ...settings },
      };
    }
  }

  triggerEmp(): boolean {
    if (!this.running || !this.stats.empUnlocked || this.empCharge < 100) {
      return false;
    }

    this.empCharge = 0;
    this.empCount += 1;
    this.safeAudio(() => audio.playEmpBlast(false));

    if (this.hitstopCooldown <= 0) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this.hitstopCooldown = 0.45;
    }
    this.shakeAmount = Math.max(this.shakeAmount, 15);
    this.chromaticAmount = Math.max(this.chromaticAmount, 1.0);

    if (this.stats.overdriveDuration > 0) {
      this.overdriveTimer = Math.max(this.overdriveTimer, this.stats.overdriveDuration);
    }

    if (this.stats.empBlackHole) {
      this.applyBlackHolePull(this.cursorX, this.cursorY);
    }

    this.executeEmpBurst(this.cursorX, this.cursorY, 1.0);

    if (this.stats.supernovaCoreLevel > 0) {
      this.triggerSupernovaBurst(this.cursorX, this.cursorY);
    }

    if (this.stats.empDoubleNova) {
      this.pendingNovaTimer = 0.25;
      this.pendingNovaX = this.cursorX;
      this.pendingNovaY = this.cursorY;
    }

    return true;
  }

  update(dtSec: number, speedMult?: GameSpeed): void {
    if (!this.running) return;
    const requestedSpeed = speedMult ?? this.effectiveGameSpeed;
    const activeSpeed: GameSpeed =
      this.stats.autopilotUnlocked &&
      (requestedSpeed === 1 || requestedSpeed === 2 || requestedSpeed === 4)
        ? requestedSpeed
        : 1;
    this.effectiveGameSpeed = activeSpeed;

    const rawDt = clamp(Number.isFinite(dtSec) ? dtSec : 0, 0, 0.05);
    if (rawDt <= 0) return;

    let remaining = rawDt * activeSpeed;
    while (remaining > 1e-7 && this.running) {
      const subDt = Math.min(MAX_SUBSTEP_DT, remaining);
      this.stepSimulation(subDt);
      remaining -= subDt;
    }
  }

  private stepSimulation(dt: number): void {
    if (!this.running || dt <= 0) return;

    if (this.hitstopTimer > 0) {
      const stopConsumed = Math.min(this.hitstopTimer, dt);
      this.hitstopTimer = Math.max(0, this.hitstopTimer - stopConsumed);
      this.shakeAmount = Math.max(0, this.shakeAmount - stopConsumed * 32);
      this.chromaticAmount = Math.max(0, this.chromaticAmount - stopConsumed * 4);
      if (this.hitstopCooldown > 0) {
        this.hitstopCooldown = Math.max(0, this.hitstopCooldown - stopConsumed);
      }
      dt -= stopConsumed;
      if (dt <= 1e-9) return;
    }

    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 42);
    this.chromaticAmount = Math.max(0, this.chromaticAmount - dt * 3.0);
    if (this.hitstopCooldown > 0) {
      this.hitstopCooldown = Math.max(0, this.hitstopCooldown - dt);
    }

    this.elapsed += dt;

    // Update rolling 1-second DPS window
    this.dpsBucketElapsed += dt;
    while (this.dpsBucketElapsed >= DPS_BUCKET_DURATION) {
      this.dpsBucketElapsed -= DPS_BUCKET_DURATION;
      this.dpsBucketIndex = (this.dpsBucketIndex + 1) % DPS_BUCKET_COUNT;
      this.dpsBuckets[this.dpsBucketIndex] = 0;
    }
    let totalRecentDamage = 0;
    for (let i = 0; i < DPS_BUCKET_COUNT; i++) {
      totalRecentDamage += this.dpsBuckets[i];
    }
    this.currentDps = totalRecentDamage;
    if (this.currentDps > this.peakDps) {
      this.peakDps = this.currentDps;
    }

    // Overdrive & combo decay
    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    }
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
        this.feverTier = 0;
      }
    }

    // Boss defeat celebratory meltdown linger
    if (this.bossDefeated) {
      this.bossClearLingerTimer -= dt;
      if (this.meltdownFinaleTimer > 0) {
        this.meltdownFinaleTimer = Math.max(0, this.meltdownFinaleTimer - dt);
        if (Math.random() < dt * 14) {
          const rx = ARENA_WIDTH * (0.15 + Math.random() * 0.7);
          const ry = ARENA_HEIGHT * (0.15 + Math.random() * 0.7);
          const col = this.nextPrismColor();
          this.spawnShockwave(rx, ry, 140 + Math.random() * 140, col, 0.45);
          this.spawnBurstParticles(rx, ry, col, 18, 280, 'spark');
          this.shakeAmount = Math.max(this.shakeAmount, 7);
        }
      }
      this.updateShards(dt, true);
      this.updateEffects(dt);
      if (this.bossClearLingerTimer <= 0) {
        this.finishRun();
      } else {
        this.emitHudSnapshotIfReady(dt);
      }
      return;
    }

    // Smart Autopilot AI cursor movement
    if (this.manualOverrideTimer > 0) {
      this.manualOverrideTimer = Math.max(0, this.manualOverrideTimer - dt);
    }
    if (this.autopilotEnabled && this.manualOverrideTimer <= 0) {
      this.updateAutopilot(dt);
    }
    this.updateCursorTrail(dt);

    // Pending Double Nova EMP
    if (this.pendingNovaTimer > 0) {
      this.pendingNovaTimer -= dt;
      if (this.pendingNovaTimer <= 0) {
        this.pendingNovaTimer = 0;
        this.safeAudio(() => audio.playEmpBlast(true));
        this.shakeAmount = Math.max(this.shakeAmount, 11);
        this.chromaticAmount = Math.max(this.chromaticAmount, 0.75);
        if (this.stats.empBlackHole) {
          this.applyBlackHolePull(this.pendingNovaX, this.pendingNovaY);
        }
        this.executeEmpBurst(this.pendingNovaX, this.pendingNovaY, 0.7);
      }
    }

    // Dynamic Wave 1 -> 5 Escalation in normal runs
    if (!this.isBossRun) {
      const timeRatio = this.elapsed / Math.max(1, this.maxTime);
      const killBonus = (this.nodesDestroyed / 140) * 0.28;
      const rawScore = (timeRatio * 1.05 + killBonus) * this.stats.waveAccelMult;
      const nextWave = clamp(1 + Math.floor(rawScore * 4.4), 1, 5);
      this.waveProgress = clamp((rawScore * 4.4) % 1, 0, 1);
      if (nextWave > this.currentWave) {
        this.currentWave = nextWave;
        if (nextWave > this.maxWaveReached) this.maxWaveReached = nextWave;
        this.spawnShockwave(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, 420, '#00f0ff', 0.48);
        this.spawnFloatingText(
          ARENA_WIDTH * 0.5,
          120,
          `WAVE ${nextWave} // THREAT ESCALATION`,
          nextWave >= 4 ? '#ff2a6d' : '#ffb800',
          1.45
        );
        // Spawn a guaranteed Wave Elite escort on Wave 2+
        this.spawnWaveElite();
      }
    }

    // Active drain calculation (DRAIN_SENTRY + Boss passive + Boss Hazards)
    const overclockRateMult = 1 + this.overclockScale * 0.14;
    let activeDrainPerSec = 0;
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (!node.active) continue;
      if (node.drainPerSec > 0) {
        activeDrainPerSec += node.drainPerSec * overclockRateMult;
      }
    }
    if (this.boss.active && this.boss.drainPerSec > 0) {
      activeDrainPerSec += this.boss.drainPerSec;
    }

    const hazardDrain = this.updateBossHazardsAndCheckCursor(dt);
    const effectiveDrain =
      activeDrainPerSec * (1 - this.stats.drainResistance) +
      hazardDrain * (1 - this.stats.hazardMitigation) * (1 - this.stats.drainResistance * 0.35);

    this.timeRemaining -= dt + effectiveDrain * dt;

    if (this.timeRemaining <= 0) {
      this.timeRemaining = 0;
      this.finishRun();
      return;
    }

    // Spawn enemies
    if (this.isBossRun) {
      if (this.boss.active) {
        this.boss.spawnAddTimer -= dt * overclockRateMult;
        if (this.boss.spawnAddTimer <= 0) {
          this.boss.spawnAddTimer = Math.max(2.6, 5.4 / overclockRateMult);
          this.spawnBossAddWave(2 + Math.min(3, this.boss.currentPhase), this.boss.currentPhase >= 2);
        }
      }
    } else {
      const waveSpawnMult = WAVE_SPAWN_MULT[this.currentWave - 1];
      const spawnInterval =
        BASE_SPAWN_INTERVAL_SEC / (this.stats.spawnRateMult * waveSpawnMult * overclockRateMult);
      this.spawnTimer -= dt;
      while (this.spawnTimer <= 0) {
        this.spawnTimer += spawnInterval;
        this.spawnNormalNode();
      }
    }

    // Update entities & weapons
    this.updateNodes(dt);
    this.updateBoss(dt);
    this.updateMirrors(dt);
    this.updateCombat(dt);
    this.updateSpecialWeapons(dt);
    this.updateDrones(dt);
    this.updateOrbitalLaser(dt);
    this.updateRicochets(dt);
    this.updateRifts(dt);
    this.updateBarrages(dt);

    // Auto-EMP trigger if unlocked OR autopilot active
    if (
      (this.stats.empAutoTrigger || this.autopilotEnabled) &&
      this.stats.empUnlocked &&
      this.empCharge >= 100
    ) {
      this.triggerEmp();
    }

    this.updateShards(dt, false);
    this.updateEffects(dt);
    this.emitHudSnapshotIfReady(dt);
  }

  abortRun(): void {
    if (!this.running) return;
    this.finishRun();
  }

  getHudSnapshot(): ArenaHudSnapshot {
    const activePylons = this.countActivePylons();
    return {
      timeRemaining: Math.max(0, this.timeRemaining),
      maxTime: this.maxTime,
      elapsed: this.elapsed,
      earned: {
        bit: Math.round(this.earned.bit),
        core: Math.round(this.earned.core),
        quantum: Math.round(this.earned.quantum),
        omega: Math.round(this.earned.omega),
      },
      combo: this.combo,
      maxCombo: this.maxCombo,
      feverTier: this.feverTier,
      currentWave: this.currentWave,
      waveProgress: this.waveProgress,
      empCharge: this.empCharge,
      empReady: this.stats.empUnlocked && this.empCharge >= 100,
      overdriveRemaining: this.overdriveTimer,
      currentDps: this.currentDps,
      peakDps: this.peakDps,
      nodesDestroyed: this.nodesDestroyed,
      elitesDestroyed: this.elitesDestroyed,
      autopilotUnlocked: this.stats.autopilotUnlocked,
      autopilotEnabled: this.autopilotEnabled,
      cursorInHazard: this.cursorInHazard,
      overclockLevel: this.overclockScale,
      gameSpeed: this.effectiveGameSpeed,
      boss: this.boss.active
        ? {
            id: this.boss.id,
            name: this.boss.name,
            hp: Math.max(0, this.boss.hp),
            maxHp: this.boss.maxHp,
            currentPhase: this.boss.currentPhase,
            phases: this.boss.phases,
            shieldsRemaining: activePylons,
            shieldSegments: this.boss.shieldSegments,
            staggerRemaining: this.boss.staggerTimer,
            barrierActive: activePylons > 0,
            isRepeatChallenge: this.isRepeatBossChallenge,
            color: this.boss.color,
          }
        : null,
    };
  }

  getComputedStats(): ComputedStats {
    return this.stats;
  }

  isRunning(): boolean {
    return this.running;
  }

  // ==================== INTERNAL HELPERS ====================

  private nextPrismColor(): string {
    const c = PRISM_PALETTE[this.prismHueStep % PRISM_PALETTE.length];
    this.prismHueStep++;
    return c;
  }

  private computeFeverTier(combo: number): number {
    if (this.stats.hyperFeverLevel <= 0) return 0;
    if (combo >= 200) return 3;
    if (combo >= 100) return 2;
    if (combo >= 50) return 1;
    return 0;
  }

  private incrementCombo(): void {
    this.combo += 1;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }
    this.comboTimer = this.stats.comboDecaySec;
    const newTier = this.computeFeverTier(this.combo);
    if (newTier > this.feverTier) {
      this.feverTier = newTier;
      this.safeAudio(() => audio.playFeverUp(newTier));
      this.spawnShockwave(this.cursorX, this.cursorY, 260 + newTier * 60, this.nextPrismColor(), 0.42);
      this.spawnFloatingText(
        this.cursorX,
        this.cursorY - 40,
        `HYPER FEVER TIER ${newTier}!`,
        '#ff77ff',
        1.5
      );
    }
  }

  private safeAudio(fn: () => void): void {
    try {
      fn();
    } catch {
      // Ignore audio failures in headless/Node environments
    }
  }

  private emitHudSnapshot(): void {
    if (this.callbacks.onHudUpdate) {
      this.callbacks.onHudUpdate(this.getHudSnapshot());
    }
  }

  private emitHudSnapshotIfReady(dt: number): void {
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private countActiveNodes(): number {
    let count = 0;
    for (let i = 0; i < this.nodes.length; i++) {
      if (this.nodes[i].active) count++;
    }
    return count;
  }

  private countActivePylons(): number {
    let count = 0;
    for (let i = 0; i < this.pylons.length; i++) {
      if (this.pylons[i].active) count++;
    }
    return count;
  }

  // ==================== SMART AUTOPILOT & TRAIL ====================

  private updateAutopilot(dt: number): void {
    this.cursorActive = true;

    // 1. Choose highest priority target
    let targetX = ARENA_WIDTH * 0.5;
    let targetY = ARENA_HEIGHT * 0.5;
    let bestPriority = -Infinity;

    // Boss Pylons are top priority when alive
    for (let i = 0; i < this.pylons.length; i++) {
      const p = this.pylons[i];
      if (!p.active) continue;
      const dist = Math.hypot(p.x - this.cursorX, p.y - this.cursorY);
      const score = 2000 - dist * 0.4;
      if (score > bestPriority) {
        bestPriority = score;
        targetX = p.x;
        targetY = p.y;
      }
    }

    // Staggered or unshielded Boss
    if (this.boss.active && bestPriority < 1000) {
      const score = this.boss.staggerTimer > 0 ? 1800 : 1200;
      if (score > bestPriority) {
        bestPriority = score;
        targetX = this.boss.x;
        targetY = this.boss.y;
      }
    }

    // Arena Nodes (Drain Sentry -> Vault -> Elite -> dense cluster)
    if (bestPriority < 1000) {
      for (let i = 0; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        if (!n.active) continue;
        const dist = Math.hypot(n.x - this.cursorX, n.y - this.cursorY);
        let baseScore = 200;
        if (n.type === 'DRAIN_SENTRY') baseScore = 720;
        else if (n.type === 'DATA_VAULT' || n.type === 'QUANTUM_PRISM') baseScore = 640;
        else if (n.isElite) baseScore = 580;
        else if (n.type === 'FIREWALL_BLOCK') baseScore = 360;
        const score = baseScore - dist * 0.35;
        if (score > bestPriority) {
          bestPriority = score;
          targetX = n.x;
          targetY = n.y;
        }
      }
    }

    // 2. Compute steering toward target + strong avoidance away from hazards
    let steerX = targetX - this.cursorX;
    let steerY = targetY - this.cursorY;
    const dist = Math.hypot(steerX, steerY);
    const maxSpeed = 620 * this.stats.autopilotSpeedMult;
    if (dist > 4) {
      const desiredSpeed = Math.min(maxSpeed, dist * 9);
      steerX = (steerX / dist) * desiredSpeed;
      steerY = (steerY / dist) * desiredSpeed;
    } else {
      steerX = 0;
      steerY = 0;
    }

    // Evade red boss hazard beams & corruption zones
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!h.active) continue;
      if (h.telegraphTimer > 0.45 && h.activeTimer <= 0) continue;

      if (h.kind === 'zone') {
        const dx = this.cursorX - h.x;
        const dy = this.cursorY - h.y;
        const d = Math.hypot(dx, dy);
        const safeDist = h.radius + 46;
        if (d < safeDist) {
          const nx = d > 1 ? dx / d : Math.cos(this.elapsed * 3);
          const ny = d > 1 ? dy / d : Math.sin(this.elapsed * 3);
          const push = (1 - d / safeDist) * maxSpeed * 2.4;
          steerX += nx * push;
          steerY += ny * push;
        }
      } else {
        const ex = h.x + Math.cos(h.angle) * h.length;
        const ey = h.y + Math.sin(h.angle) * h.length;
        const dSq = pointToSegmentDistSq(this.cursorX, this.cursorY, h.x, h.y, ex, ey);
        const safeR = h.radius + 44;
        if (dSq < safeR * safeR) {
          const nx = -Math.sin(h.angle);
          const ny = Math.cos(h.angle);
          const side = (this.cursorX - h.x) * nx + (this.cursorY - h.y) * ny >= 0 ? 1 : -1;
          steerX += nx * side * maxSpeed * 2.4;
          steerY += ny * side * maxSpeed * 2.4;
        }
      }
    }

    const blend = Math.min(1, dt * 11);
    this.autopilotVx += (steerX - this.autopilotVx) * blend;
    this.autopilotVy += (steerY - this.autopilotVy) * blend;

    this.cursorX = clamp(this.cursorX + this.autopilotVx * dt, 34, ARENA_WIDTH - 34);
    this.cursorY = clamp(this.cursorY + this.autopilotVy * dt, 34, ARENA_HEIGHT - 34);
  }

  private updateCursorTrail(dt: number): void {
    for (let i = this.cursorTrail.length - 1; i >= 0; i--) {
      this.cursorTrail[i].life -= dt;
      if (this.cursorTrail[i].life <= 0) {
        this.cursorTrail.splice(i, 1);
      }
    }
    this.trailAccum += dt;
    const shouldEmit = this.autopilotEnabled || this.feverTier > 0 || this.stats.prismVfxLevel >= 2;
    if (shouldEmit && this.trailAccum >= 0.022) {
      this.trailAccum = 0;
      const color =
        this.feverTier > 0 || this.stats.prismVfxLevel >= 3
          ? this.nextPrismColor()
          : this.autopilotEnabled
            ? '#ff77ff'
            : '#00f0ff';
      this.cursorTrail.push({
        x: this.cursorX,
        y: this.cursorY,
        life: 0.32,
        color,
      });
      if (this.cursorTrail.length > MAX_CURSOR_TRAIL) {
        this.cursorTrail.shift();
      }
    }
  }

  // ==================== BOSS PYLONS & HAZARDS ====================

  private spawnBossPylons(): void {
    if (!this.boss.active) return;
    const bossDef = BOSSES[this.boss.id];
    const count = Math.min(MAX_PYLONS, bossDef.shieldSegments);
    const orbitR = this.boss.radius + 165;
    const pylonHp = Math.max(400, Math.round(this.boss.maxHp * bossDef.pylonHpRatio));

    for (let i = 0; i < this.pylons.length; i++) {
      this.pylons[i].active = false;
    }

    for (let i = 0; i < count; i++) {
      const p = this.pylons[i];
      const angle = (i / count) * Math.PI * 2;
      p.active = true;
      p.id = this.nextNodeId++;
      p.orbitAngle = angle;
      p.orbitRadius = orbitR;
      p.x = clamp(this.boss.x + Math.cos(angle) * orbitR, 30, ARENA_WIDTH - 30);
      p.y = clamp(this.boss.y + Math.sin(angle) * orbitR, 30, ARENA_HEIGHT - 30);
      p.radius = 22;
      p.hp = pylonHp;
      p.maxHp = pylonHp;
      p.hitFlash = 0;
    }
    this.boss.shieldsRemaining = count;
  }

  private damagePylon(
    pylon: BossPylon,
    baseDamage: number,
    allowCrit: boolean,
    forceCrit = false,
    ignoreDistanceShield = false
  ): { isCrit: boolean; isSuperCrit: boolean } {
    if (!pylon.active || !this.boss.active) return { isCrit: false, isSuperCrit: false };
    if (
      !ignoreDistanceShield &&
      baseDamage < pylon.maxHp * 5 &&
      Math.hypot(pylon.x - this.cursorX, pylon.y - this.cursorY) > PYLON_CURSOR_ENGAGE_RADIUS
    ) {
      return { isCrit: false, isSuperCrit: false };
    }
    const { rawDamage, isCrit, isSuperCrit } = this.rollRawDamage(
      baseDamage * this.stats.pylonDamageMult,
      false,
      allowCrit,
      forceCrit
    );
    pylon.hp -= rawDamage;
    pylon.hitFlash = 1.0;
    this.dpsBuckets[this.dpsBucketIndex] += rawDamage;

    if (this.stats.empUnlocked) {
      this.empCharge = Math.min(100, this.empCharge + this.stats.empChargePerHit * 1.3);
    }

    if (this.settings.showDamageNumbers) {
      this.spawnFloatingText(
        pylon.x + (Math.random() - 0.5) * 18,
        pylon.y - 18,
        formatNumber(rawDamage) + (isSuperCrit ? '!!' : isCrit ? '!' : ''),
        isSuperCrit ? '#ff2a6d' : '#00f0ff',
        isSuperCrit ? 1.3 : 1.05
      );
    }

    // Elite Execution works on Shield Pylons!
    if (
      pylon.hp > 0 &&
      this.stats.eliteExecuteThreshold > 0 &&
      pylon.hp / Math.max(1, pylon.maxHp) <= this.stats.eliteExecuteThreshold
    ) {
      pylon.hp = 0;
      this.safeAudio(() => audio.playExecute());
      this.spawnFloatingText(pylon.x, pylon.y - 26, 'EXECUTE!', '#ff2a6d', 1.35);
    }

    if (pylon.hp <= 0) {
      pylon.active = false;
      this.incrementCombo();
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
      this.shakeAmount = Math.max(this.shakeAmount, 8);
      this.spawnShockwave(pylon.x, pylon.y, 110, '#00f0ff', 0.36);
      this.spawnBurstParticles(pylon.x, pylon.y, '#00f0ff', 22, 230, 'spark');
      this.spawnBurstParticles(pylon.x, pylon.y, '#ffffff', 8, 180, 'line');
      this.safeAudio(() => audio.playNodeDestroy(true, this.combo));

      const remaining = this.countActivePylons();
      this.boss.shieldsRemaining = remaining;
      if (remaining === 0 && this.boss.active) {
        // SHATTERED ALL SHIELD PYLONS -> BREACH STAGGER!
        this.boss.staggerTimer = this.stats.staggerDurationSec;
        this.boss.maxStaggerTimer = this.stats.staggerDurationSec;
        this.bossStaggersThisRun += 1;
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
        this.shakeAmount = Math.max(this.shakeAmount, 14);
        this.chromaticAmount = Math.max(this.chromaticAmount, 0.9);
        this.spawnShockwave(this.boss.x, this.boss.y, this.boss.radius + 170, '#00ff9d', 0.5);
        this.spawnBurstParticles(this.boss.x, this.boss.y, '#00ff9d', 36, 280, 'spark');
        this.spawnFloatingText(
          this.boss.x,
          this.boss.y - this.boss.radius - 22,
          `BREACH STAGGER! ${this.stats.staggerDamageBonus.toFixed(1)}x DMG`,
          '#00ff9d',
          1.55
        );
        this.safeAudio(() => audio.playStagger());
      }
    }

    return { isCrit, isSuperCrit };
  }

  private spawnBossHazardPattern(): void {
    if (!this.boss.active || this.boss.staggerTimer > 0) return;

    const alloc = (): BossHazard | null => {
      for (let i = 0; i < this.hazards.length; i++) {
        if (!this.hazards[i].active) return this.hazards[i];
      }
      return null;
    };

    const id = this.boss.id;
    const phase = this.boss.currentPhase;
    const aimAngle = Math.atan2(this.cursorY - this.boss.y, this.cursorX - this.boss.x);

    // Beam count escalates by boss and phase
    const beamCount =
      id === 'mainframe'
        ? Math.min(3, 1 + Math.floor(phase / 2) + (phase >= 3 ? 1 : 0))
        : id === 'warden'
          ? 2
          : id === 'nexus' && phase >= 2
            ? 2
            : 1;

    for (let b = 0; b < beamCount; b++) {
      const h = alloc();
      if (!h) break;
      h.active = true;
      h.kind = 'beam';
      h.x = this.boss.x;
      h.y = this.boss.y;
      h.angle = aimAngle + (b * Math.PI * 2) / beamCount + (b === 0 ? -0.35 : 0);
      h.rotSpeed = (b % 2 === 0 ? 1 : -1) * (0.42 + phase * 0.12);
      h.radius = 22;
      h.length = 820;
      h.maxTelegraph = 1.15;
      h.telegraphTimer = 1.15;
      h.maxActive = 1.75;
      h.activeTimer = 1.75;
    }

    // Boss 2/3/4 also spawn telegraphed corruption zones near cursor
    if (id !== 'sentinel') {
      const zoneCount = id === 'mainframe' ? 2 : 1;
      for (let z = 0; z < zoneCount; z++) {
        const h = alloc();
        if (!h) break;
        h.active = true;
        h.kind = 'zone';
        h.x = clamp(this.cursorX + (Math.random() - 0.5) * 160, 90, ARENA_WIDTH - 90);
        h.y = clamp(this.cursorY + (Math.random() - 0.5) * 140, 90, ARENA_HEIGHT - 90);
        h.angle = 0;
        h.rotSpeed = 0;
        h.radius = 78 + phase * 8;
        h.length = 0;
        h.maxTelegraph = 1.15;
        h.telegraphTimer = 1.15;
        h.maxActive = 2.4;
        h.activeTimer = 2.4;
      }
    }

    this.safeAudio(() => audio.playHazardWarn());
  }

  private updateBossHazardsAndCheckCursor(dt: number): number {
    let hazardDrainPerSec = 0;
    this.cursorInHazard = false;

    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!h.active) continue;

      if (h.kind === 'beam' && this.boss.active) {
        h.x = this.boss.x;
        h.y = this.boss.y;
      }

      if (h.telegraphTimer > 0) {
        h.telegraphTimer = Math.max(0, h.telegraphTimer - dt);
        continue;
      }

      h.activeTimer -= dt;
      if (h.activeTimer <= 0) {
        h.active = false;
        continue;
      }

      if (h.kind === 'beam') {
        h.angle += h.rotSpeed * dt;
        const ex = h.x + Math.cos(h.angle) * h.length;
        const ey = h.y + Math.sin(h.angle) * h.length;
        if (
          this.cursorActive &&
          pointToSegmentDistSq(this.cursorX, this.cursorY, h.x, h.y, ex, ey) <= h.radius * h.radius
        ) {
          this.cursorInHazard = true;
          hazardDrainPerSec = Math.max(hazardDrainPerSec, 2.6);
        }
      } else {
        const dx = this.cursorX - h.x;
        const dy = this.cursorY - h.y;
        if (this.cursorActive && dx * dx + dy * dy <= h.radius * h.radius) {
          this.cursorInHazard = true;
          hazardDrainPerSec = Math.max(hazardDrainPerSec, 2.3);
        }
      }
    }

    if (this.cursorInHazard && Math.random() < dt * 16) {
      this.spawnBurstParticles(this.cursorX, this.cursorY, '#ff2a6d', 3, 120, 'spark');
    }

    return hazardDrainPerSec;
  }

  // ==================== SPAWNING ====================

  private spawnNormalNode(): void {
    const cap = Math.min(POOL_LIMITS.MAX_NODES, this.stats.maxNodesCap);
    if (this.countActiveNodes() >= cap) return;

    const type = this.rollNormalEnemyType();
    if (type === 'SWARM_CLUSTER') {
      const clusterSize = 3 + (Math.random() < 0.5 ? 2 : 0);
      const pos = this.pickSpawnPoint();
      for (let k = 0; k < clusterSize; k++) {
        if (this.countActiveNodes() >= cap) break;
        const ox = clamp(pos.x + (Math.random() - 0.5) * 44, ARENA_PADDING, ARENA_WIDTH - ARENA_PADDING);
        const oy = clamp(pos.y + (Math.random() - 0.5) * 44, ARENA_PADDING, ARENA_HEIGHT - ARENA_PADDING);
        this.spawnNodeAt('SWARM_CLUSTER', ox, oy, false);
      }
      return;
    }

    const pos = this.pickSpawnPoint();
    const sectorCfg = SECTOR_CONFIGS[this.stats.sectorTier];
    const eliteChance =
      this.currentWave >= 2
        ? sectorCfg.eliteBaseChance * (0.6 + (this.currentWave - 1) * 0.45) * this.stats.waveAccelMult
        : sectorCfg.eliteBaseChance * 0.25;
    const isElite = Math.random() < eliteChance;

    this.spawnNodeAt(type, pos.x, pos.y, isElite);
  }

  private spawnWaveElite(): void {
    const pos = this.pickSpawnPoint();
    let type: EnemyType = 'FIREWALL_BLOCK';
    if (this.stats.sectorTier >= 3 && Math.random() < 0.5) {
      type = 'QUANTUM_PRISM';
    } else if (Math.random() < 0.38) {
      type = 'DATA_VAULT';
    }
    this.spawnNodeAt(type, pos.x, pos.y, true);
  }

  private rollNormalEnemyType(): EnemyType {
    if (Math.random() < this.stats.rareNodeChance) {
      if (this.stats.quantumDropUnlocked || this.stats.sectorTier >= 3) {
        return Math.random() < 0.5 ? 'QUANTUM_PRISM' : 'DATA_VAULT';
      }
      return 'DATA_VAULT';
    }

    const r = Math.random();
    if (r < 0.46) return 'DATA_NODE';
    if (r < 0.74) return 'SWARM_CLUSTER';
    if (r < 0.90) return 'FIREWALL_BLOCK';
    // Gentle grace window in first 4s of Sector 1 so Run 1 feels welcoming
    if (this.stats.sectorTier === 1 && this.elapsed < 4) return 'DATA_NODE';
    return 'DRAIN_SENTRY';
  }

  private spawnBossAddWave(count: number, allowDrainSentry: boolean): void {
    const cap = Math.min(POOL_LIMITS.MAX_NODES, Math.max(18, Math.floor(this.stats.maxNodesCap * 0.55)));
    for (let i = 0; i < count; i++) {
      if (this.countActiveNodes() >= cap) break;
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
      const dist = this.boss.radius + 95 + Math.random() * 80;
      const x = clamp(this.boss.x + Math.cos(angle) * dist, ARENA_PADDING, ARENA_WIDTH - ARENA_PADDING);
      const y = clamp(this.boss.y + Math.sin(angle) * dist, ARENA_PADDING, ARENA_HEIGHT - ARENA_PADDING);

      let type: EnemyType = 'DATA_NODE';
      const r = Math.random();
      if (allowDrainSentry && r < 0.3) {
        type = 'DRAIN_SENTRY';
      } else if (this.boss.id === 'warden' && r < 0.52) {
        type = 'QUANTUM_PRISM';
      } else if (r < 0.62) {
        type = 'SWARM_CLUSTER';
      } else if (r < 0.78) {
        type = 'FIREWALL_BLOCK';
      }
      this.spawnNodeAt(type, x, y, false);
    }
  }

  private pickSpawnPoint(): { x: number; y: number } {
    const minCursorDistSq = Math.pow(Math.max(85, this.stats.auraRadius + 24), 2);
    let bestX = ARENA_PADDING + Math.random() * (ARENA_WIDTH - ARENA_PADDING * 2);
    let bestY = ARENA_PADDING + Math.random() * (ARENA_HEIGHT - ARENA_PADDING * 2);

    for (let attempt = 0; attempt < 4; attempt++) {
      const cx = ARENA_PADDING + Math.random() * (ARENA_WIDTH - ARENA_PADDING * 2);
      const cy = ARENA_PADDING + Math.random() * (ARENA_HEIGHT - ARENA_PADDING * 2);
      const dx = cx - this.cursorX;
      const dy = cy - this.cursorY;
      if (dx * dx + dy * dy >= minCursorDistSq) {
        return { x: cx, y: cy };
      }
      bestX = cx;
      bestY = cy;
    }

    return { x: bestX, y: bestY };
  }

  private spawnNodeAt(type: EnemyType, x: number, y: number, isElite: boolean): void {
    let slot: EnemyNode | null = null;
    for (let i = 0; i < this.nodes.length; i++) {
      const idx = (this.nodeCursor + i) % this.nodes.length;
      if (!this.nodes[idx].active) {
        slot = this.nodes[idx];
        this.nodeCursor = (idx + 1) % this.nodes.length;
        break;
      }
    }
    if (!slot) return;

    const cfg = ENEMY_CONFIGS[type];
    const sectorCfg = SECTOR_CONFIGS[this.stats.sectorTier];
    const waveIdx = clamp(this.currentWave - 1, 0, 4);
    const waveHpMult = this.isBossRun ? 1.0 : WAVE_HP_MULT[waveIdx];
    const waveRewardMult = this.isBossRun ? 0.45 : WAVE_REWARD_MULT[waveIdx];
    const eliteHpMult = isElite ? 3.5 : 1.0;
    const eliteRewardMult = isElite ? 3.2 * this.stats.eliteBountyMult : 1.0;
    const overclockHpMult = Math.pow(3.1, this.overclockScale);
    const overclockRewardMult = Math.pow(2.15, this.overclockScale);
    const overclockRateMult = 1 + this.overclockScale * 0.14;

    const hp = BASE_NODE_HP * sectorCfg.hpMult * cfg.hpMult * waveHpMult * eliteHpMult * overclockHpMult;
    const rawArmor = Math.min(0.85, cfg.armor * sectorCfg.armorScale + (isElite ? 0.12 : 0));
    const dir = Math.random() * Math.PI * 2;
    const speed =
      cfg.speed *
      (isElite ? 0.72 : 1.0) *
      (0.85 + Math.random() * 0.3) *
      (1 + Math.min(0.45, this.overclockScale * 0.08));

    slot.active = true;
    slot.id = this.nextNodeId++;
    slot.type = type;
    slot.isElite = isElite;
    slot.waveTier = this.currentWave;
    slot.x = x;
    slot.y = y;
    slot.vx = Math.cos(dir) * speed;
    slot.vy = Math.sin(dir) * speed;
    slot.radius = isElite ? Math.round(cfg.radius * 1.35) : cfg.radius;
    slot.hp = hp;
    slot.maxHp = hp;
    slot.armor = rawArmor;
    slot.color = cfg.color;
    slot.rotation = Math.random() * Math.PI * 2;
    slot.rotSpeed = (Math.random() - 0.5) * 2.2;
    slot.hitFlash = 0;
    slot.spawnScale = 0.05;
    slot.auraHitTimer = 0;
    slot.drainPerSec = cfg.drainPerSec * overclockRateMult;
    slot.killTimeRestoreSec = cfg.killTimeRestoreSec * (isElite ? 1.5 : 1);

    slot.bitValue =
      BASE_NODE_BIT *
      sectorCfg.bitMult *
      cfg.bitMult *
      waveRewardMult *
      eliteRewardMult *
      this.stats.bitGainMult *
      overclockRewardMult;

    slot.coreValue =
      !this.isBossRun && this.stats.coreDropUnlocked && sectorCfg.coreChance > 0
        ? sectorCfg.coreChance *
          cfg.coreMult *
          waveRewardMult *
          eliteRewardMult *
          this.stats.coreGainMult *
          overclockRewardMult
        : 0;

    slot.quantumValue =
      !this.isBossRun && this.stats.quantumDropUnlocked && sectorCfg.quantumChance > 0
        ? sectorCfg.quantumChance *
          cfg.quantumMult *
          waveRewardMult *
          eliteRewardMult *
          this.stats.quantumGainMult *
          overclockRewardMult
        : 0;
  }

  // ==================== ENTITY UPDATES ====================

  private updateNodes(dt: number): void {
    const minX = ARENA_PADDING;
    const maxX = ARENA_WIDTH - ARENA_PADDING;
    const minY = ARENA_PADDING;
    const maxY = ARENA_HEIGHT - ARENA_PADDING;

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (!node.active) continue;

      node.x += node.vx * dt;
      node.y += node.vy * dt;

      const cfg = ENEMY_CONFIGS[node.type];
      const maxDrift = cfg.speed * 1.4;
      const speedSq = node.vx * node.vx + node.vy * node.vy;
      if (speedSq > maxDrift * maxDrift) {
        const damp = Math.pow(0.08, dt);
        node.vx *= damp;
        node.vy *= damp;
      }

      if (node.x < minX) {
        node.x = minX;
        node.vx = Math.abs(node.vx);
      } else if (node.x > maxX) {
        node.x = maxX;
        node.vx = -Math.abs(node.vx);
      }

      if (node.y < minY) {
        node.y = minY;
        node.vy = Math.abs(node.vy);
      } else if (node.y > maxY) {
        node.y = maxY;
        node.vy = -Math.abs(node.vy);
      }

      node.rotation += node.rotSpeed * dt;
      if (node.hitFlash > 0) node.hitFlash = Math.max(0, node.hitFlash - dt * 6.5);
      if (node.spawnScale < 1) node.spawnScale = Math.min(1, node.spawnScale + dt * 5.0);
      if (node.auraHitTimer > 0) node.auraHitTimer = Math.max(0, node.auraHitTimer - dt);
    }
  }

  private updateBoss(dt: number): void {
    if (!this.boss.active) return;

    const isStaggered = this.boss.staggerTimer > 0;
    if (isStaggered) {
      this.boss.staggerTimer = Math.max(0, this.boss.staggerTimer - dt);
      if (this.boss.staggerTimer === 0 && this.boss.active) {
        // Re-project Shield Pylons if boss survived Stagger window
        this.spawnBossPylons();
        this.spawnShockwave(this.boss.x, this.boss.y, this.boss.radius + 110, '#00f0ff', 0.4);
      }
    }

    this.boss.rotation += dt * (isStaggered ? 0.15 : 0.45 + this.boss.currentPhase * 0.16);
    if (this.boss.hitFlash > 0) this.boss.hitFlash = Math.max(0, this.boss.hitFlash - dt * 6.0);
    if (this.boss.shieldInvulnTimer > 0) {
      this.boss.shieldInvulnTimer = Math.max(0, this.boss.shieldInvulnTimer - dt);
    }

    const moveScale = isStaggered ? 0.2 : 1.0;
    const padX = this.boss.radius + 155;
    const padY = this.boss.radius + 135;
    this.boss.x += this.boss.vx * moveScale * dt;
    this.boss.y += this.boss.vy * moveScale * dt;

    if (this.boss.x < padX) {
      this.boss.x = padX;
      this.boss.vx = Math.abs(this.boss.vx);
    } else if (this.boss.x > ARENA_WIDTH - padX) {
      this.boss.x = ARENA_WIDTH - padX;
      this.boss.vx = -Math.abs(this.boss.vx);
    }

    if (this.boss.y < padY) {
      this.boss.y = padY;
      this.boss.vy = Math.abs(this.boss.vy);
    } else if (this.boss.y > ARENA_HEIGHT - padY) {
      this.boss.y = ARENA_HEIGHT - padY;
      this.boss.vy = -Math.abs(this.boss.vy);
    }

    // Update orbiting Shield Pylons
    const orbitSpeed = 0.72 + this.boss.currentPhase * 0.22;
    for (let i = 0; i < this.pylons.length; i++) {
      const p = this.pylons[i];
      if (!p.active) continue;
      p.orbitAngle += orbitSpeed * dt;
      p.x = clamp(this.boss.x + Math.cos(p.orbitAngle) * p.orbitRadius, 28, ARENA_WIDTH - 28);
      p.y = clamp(this.boss.y + Math.sin(p.orbitAngle) * p.orbitRadius, 28, ARENA_HEIGHT - 28);
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 6.5);
    }

    // Periodic telegraphed hazards
    if (!isStaggered) {
      this.boss.hazardTimer -= dt;
      if (this.boss.hazardTimer <= 0) {
        const cooldown = Math.max(2.8, 5.2 - this.boss.currentPhase * 0.55);
        this.boss.hazardTimer = cooldown;
        this.spawnBossHazardPattern();
      }
    }

    // Boss 3 & 4 periodic gravity wave pulse
    if ((this.boss.id === 'warden' || this.boss.id === 'mainframe') && !isStaggered) {
      this.boss.gravityPulseTimer -= dt;
      if (this.boss.gravityPulseTimer <= 0) {
        this.boss.gravityPulseTimer = 6.2;
        this.spawnShockwave(this.boss.x, this.boss.y, 320, this.boss.color, 0.55);
      }
    }
  }

  private updateMirrors(dt: number): void {
    if (this.mirrors.length === 0) return;
    const speed = 380 * this.stats.autopilotSpeedMult;

    for (let m = 0; m < this.mirrors.length; m++) {
      const mirror = this.mirrors[m];
      mirror.hue = (mirror.hue + dt * 95) % 360;

      // Pick a distinct active target (pylon, boss, or node)
      let tx = ARENA_WIDTH - this.cursorX;
      let ty = ARENA_HEIGHT - this.cursorY;
      let bestDistSq = Infinity;

      for (let i = 0; i < this.pylons.length; i++) {
        const p = this.pylons[i];
        if (!p.active) continue;
        if (Math.hypot(p.x - this.cursorX, p.y - this.cursorY) > PYLON_CURSOR_ENGAGE_RADIUS) {
          continue;
        }
        const dSq = (p.x - mirror.x) ** 2 + (p.y - mirror.y) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          tx = p.x;
          ty = p.y;
        }
      }

      if (bestDistSq === Infinity) {
        for (let i = 0; i < this.nodes.length; i++) {
          const n = this.nodes[i];
          if (!n.active) continue;
          const dSq = (n.x - mirror.x) ** 2 + (n.y - mirror.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            tx = n.x;
            ty = n.y;
          }
        }
      }

      if (bestDistSq === Infinity && this.boss.active) {
        tx = this.boss.x;
        ty = this.boss.y;
      }

      const dx = tx - mirror.x;
      const dy = ty - mirror.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        const steer = Math.min(1, dt * 8);
        mirror.vx += ((dx / dist) * speed - mirror.vx) * steer;
        mirror.vy += ((dy / dist) * speed - mirror.vy) * steer;
        mirror.angle = Math.atan2(mirror.vy, mirror.vx);
      }
      mirror.x = clamp(mirror.x + mirror.vx * dt, 30, ARENA_WIDTH - 30);
      mirror.y = clamp(mirror.y + mirror.vy * dt, 30, ARENA_HEIGHT - 30);
    }
  }

  // ==================== COMBAT & NEW WEAPONS ====================

  private getEffectiveAttackRateMult(): number {
    const overdriveMult = this.overdriveTimer > 0 ? 1.35 : 1.0;
    const feverMult = 1 + this.feverTier * 0.12;
    return overdriveMult * feverMult;
  }

  private updateCombat(dt: number): void {
    const rateMult = this.getEffectiveAttackRateMult();

    // 1. Hover Auto-Strike Aura (main cursor + Quantum Mirror cursors)
    if (this.cursorActive || this.mirrors.length > 0) {
      this.auraAccumulator = Math.min(
        3,
        this.auraAccumulator + dt * this.stats.auraTickRate * rateMult
      );
      while (this.auraAccumulator >= 1) {
        this.auraAccumulator -= 1;
        if (this.cursorActive) {
          this.fireAuraTickAt(this.cursorX, this.cursorY, this.stats.auraRadius, 1.0, true);
        }
        for (let m = 0; m < this.mirrors.length; m++) {
          const mirror = this.mirrors[m];
          this.fireAuraTickAt(mirror.x, mirror.y, this.stats.auraRadius * 0.85, 0.72, false);
        }
      }
    }

    // 2. Auto-Targeting Multi-Laser
    if (this.stats.laserCount > 0 && this.cursorActive) {
      this.laserAccumulator = Math.min(
        3,
        this.laserAccumulator + dt * this.stats.laserRate * rateMult
      );
      while (this.laserAccumulator >= 1) {
        this.laserAccumulator -= 1;
        this.fireAutoLasers();
      }
    }
  }

  private updateSpecialWeapons(dt: number): void {
    const rateMult = this.getEffectiveAttackRateMult();

    // 1. Plasma Railgun (0.16s charge telegraph + piercing heavy beam)
    if (this.stats.railgunLevel > 0) {
      this.railgunTimer -= dt * rateMult;
      if (this.railgunTimer <= 0) {
        this.railgunTimer = this.stats.railgunCooldownSec;
        this.queuePlasmaRailgun();
      }
    }
    this.updateRailgunCharges(dt);

    // 2. Singularity Rift (mini black hole vortex + implosion)
    if (this.stats.singularityRiftLevel > 0) {
      this.riftTimer -= dt * rateMult;
      if (this.riftTimer <= 0) {
        this.riftTimer = this.stats.singularityRiftCooldownSec;
        this.spawnSingularityRift();
      }
    }

    // 3. Orbital Barrage (vertical sky-pillars raining down)
    if (this.stats.orbitalBarrageLevel > 0) {
      this.barrageTimer -= dt * rateMult;
      if (this.barrageTimer <= 0) {
        this.barrageTimer = this.stats.orbitalBarrageCooldownSec;
        const strikes = 1 + Math.min(3, Math.floor(this.stats.orbitalBarrageLevel / 2) + Math.floor(this.stats.prismVfxLevel / 5));
        for (let s = 0; s < strikes; s++) {
          this.spawnOrbitalBarrage();
        }
      }
    }
  }

  private queuePlasmaRailgun(): void {
    // Pick highest HP active target (cursor-engaged Pylon -> Boss -> Elite -> Node)
    let tx = this.cursorX + 200;
    let ty = this.cursorY;
    let bestScore = -1;

    for (let i = 0; i < this.pylons.length; i++) {
      const p = this.pylons[i];
      if (!p.active) continue;
      if (Math.hypot(p.x - this.cursorX, p.y - this.cursorY) > PYLON_CURSOR_ENGAGE_RADIUS) {
        continue;
      }
      if (p.hp * 2 > bestScore) {
        bestScore = p.hp * 2;
        tx = p.x;
        ty = p.y;
      }
    }
    if (bestScore < 0 && this.boss.active) {
      bestScore = this.boss.hp;
      tx = this.boss.x;
      ty = this.boss.y;
    }
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (!n.active) continue;
      const score = n.hp * (n.isElite ? 3 : 1);
      if (score > bestScore) {
        bestScore = score;
        tx = n.x;
        ty = n.y;
      }
    }
    if (bestScore < 0) return;

    const dx = tx - this.cursorX;
    const dy = ty - this.cursorY;
    const rawLen = Math.hypot(dx, dy);
    const ux = rawLen > 0.001 ? dx / rawLen : 1;
    const uy = rawLen > 0.001 ? dy / rawLen : 0;
    const ex = this.cursorX + ux * 1500;
    const ey = this.cursorY + uy * 1500;

    const slot = this.railgunCharges[this.railgunChargeCursor];
    this.railgunChargeCursor = (this.railgunChargeCursor + 1) % this.railgunCharges.length;
    slot.active = true;
    slot.x1 = this.cursorX;
    slot.y1 = this.cursorY;
    slot.x2 = ex;
    slot.y2 = ey;
    slot.timer = 0.16;
    slot.maxTimer = 0.16;
    slot.color = this.stats.prismVfxLevel >= 3 ? this.nextPrismColor() : '#00f0ff';
    slot.width = this.stats.railgunWidth;

    this.safeAudio(() => (audio as { playRailgunCharge?: () => void }).playRailgunCharge?.());
  }

  private updateRailgunCharges(dt: number): void {
    for (let i = 0; i < this.railgunCharges.length; i++) {
      const c = this.railgunCharges[i];
      if (!c.active) continue;
      c.timer -= dt;
      if (c.timer <= 0) {
        c.active = false;
        this.executePlasmaRailgun(c);
      }
    }
  }

  private executePlasmaRailgun(charge: RailgunCharge): void {
    const x1 = charge.x1;
    const y1 = charge.y1;
    const ex = charge.x2;
    const ey = charge.y2;
    const halfW = charge.width * 0.5;
    const railDmg = this.stats.auraDamage * this.stats.railgunDamageMult;
    const beamColor = charge.color;

    this.spawnBeam(x1, y1, ex, ey, beamColor, charge.width, 0.28, 'railgun');
    this.shakeAmount = Math.max(this.shakeAmount, 7);
    this.chromaticAmount = Math.max(this.chromaticAmount, 0.45);
    this.safeAudio(() => audio.playRailgun());

    const rdx = ex - x1;
    const rdy = ey - y1;
    const rlen = Math.max(1, Math.hypot(rdx, rdy));
    const ux = rdx / rlen;
    const uy = rdy / rlen;
    for (let k = 1; k <= 6; k++) {
      const dist = k * 140;
      const sx = x1 + ux * dist;
      const sy = y1 + uy * dist;
      if (sx >= -40 && sx <= ARENA_WIDTH + 40 && sy >= -40 && sy <= ARENA_HEIGHT + 40) {
        this.spawnShockwave(sx, sy, 44 + charge.width * 0.9, beamColor, 0.24, 'standard');
      }
    }

    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (!n.active) continue;
      const reach = n.radius + halfW;
      if (pointToSegmentDistSq(n.x, n.y, x1, y1, ex, ey) <= reach * reach) {
        const res = this.damageNode(n, railDmg, true, true);
        if (this.stats.prismNovaLevel > 0) {
          this.spawnShockwave(n.x, n.y, 75 + this.stats.prismNovaLevel * 18, beamColor, 0.26);
          if (this.stats.chainCount > 0) this.fireChainLightning(n.x, n.y, n.id, res.isCrit);
        }
      }
    }

    for (let i = 0; i < this.pylons.length; i++) {
      const p = this.pylons[i];
      if (!p.active) continue;
      const reach = p.radius + halfW;
      if (pointToSegmentDistSq(p.x, p.y, x1, y1, ex, ey) <= reach * reach) {
        this.damagePylon(p, railDmg, true, false, true);
      }
    }

    if (this.boss.active) {
      const reach = this.boss.radius + halfW;
      if (pointToSegmentDistSq(this.boss.x, this.boss.y, x1, y1, ex, ey) <= reach * reach) {
        this.damageBoss(railDmg, this.boss.x, this.boss.y, true);
      }
    }
  }

  private spawnRicochetShards(x: number, y: number, sourceNodeId: number): void {
    const count = this.stats.ricochetCount;
    if (count <= 0) return;
    const dmg = this.stats.auraDamage * this.stats.ricochetDamageMult;

    for (let k = 0; k < count; k++) {
      const slot = this.ricochets[this.ricochetCursor];
      this.ricochetCursor = (this.ricochetCursor + 1) % this.ricochets.length;
      const angle = (k / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 460;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = Math.sin(angle) * speed;
      slot.damage = dmg;
      slot.bouncesLeft = this.stats.ricochetBounces;
      slot.lastHitId = sourceNodeId;
      slot.color = this.stats.prismVfxLevel >= 2 ? this.nextPrismColor() : '#ff77ff';
      slot.life = 1.6;
      slot.trailCount = 1;
      slot.trailX[0] = x;
      slot.trailY[0] = y;
    }
  }

  private updateRicochets(dt: number): void {
    const speed = 520;
    for (let i = 0; i < this.ricochets.length; i++) {
      const r = this.ricochets[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }

      // Gently home toward nearest active pylon/node/boss not equal to lastHitId
      let targetX = r.x + r.vx;
      let targetY = r.y + r.vy;
      let bestDistSq = 340 * 340;
      let foundTarget = false;

      for (let pIdx = 0; pIdx < this.pylons.length; pIdx++) {
        const p = this.pylons[pIdx];
        if (!p.active || p.id === r.lastHitId) continue;
        if (Math.hypot(p.x - this.cursorX, p.y - this.cursorY) > PYLON_CURSOR_ENGAGE_RADIUS) {
          continue;
        }
        const dSq = (p.x - r.x) ** 2 + (p.y - r.y) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          targetX = p.x;
          targetY = p.y;
          foundTarget = true;
        }
      }
      if (!foundTarget) {
        for (let nIdx = 0; nIdx < this.nodes.length; nIdx++) {
          const n = this.nodes[nIdx];
          if (!n.active || n.id === r.lastHitId) continue;
          const dSq = (n.x - r.x) ** 2 + (n.y - r.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            targetX = n.x;
            targetY = n.y;
            foundTarget = true;
          }
        }
      }
      if (!foundTarget && this.boss.active && r.lastHitId !== -99) {
        targetX = this.boss.x;
        targetY = this.boss.y;
        foundTarget = true;
      }

      if (foundTarget) {
        const dx = targetX - r.x;
        const dy = targetY - r.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        const steer = Math.min(1, dt * 12);
        r.vx += ((dx / d) * speed - r.vx) * steer;
        r.vy += ((dy / d) * speed - r.vy) * steer;
      }

      if (r.trailCount < 6) {
        r.trailX[r.trailCount] = r.x;
        r.trailY[r.trailCount] = r.y;
        r.trailCount++;
      } else {
        for (let t = 0; t < 5; t++) {
          r.trailX[t] = r.trailX[t + 1];
          r.trailY[t] = r.trailY[t + 1];
        }
        r.trailX[5] = r.x;
        r.trailY[5] = r.y;
      }

      r.x += r.vx * dt;
      r.y += r.vy * dt;

      if (r.x < 10 || r.x > ARENA_WIDTH - 10) r.vx = -r.vx;
      if (r.y < 10 || r.y > ARENA_HEIGHT - 10) r.vy = -r.vy;

      // Hit check: Pylons
      let hit = false;
      for (let pIdx = 0; pIdx < this.pylons.length; pIdx++) {
        const p = this.pylons[pIdx];
        if (!p.active || p.id === r.lastHitId) continue;
        const reach = p.radius + 10;
        if ((p.x - r.x) ** 2 + (p.y - r.y) ** 2 <= reach * reach) {
          r.lastHitId = p.id;
          this.damagePylon(p, r.damage, true);
          hit = true;
          break;
        }
      }

      // Hit check: Nodes
      if (!hit) {
        for (let nIdx = 0; nIdx < this.nodes.length; nIdx++) {
          const n = this.nodes[nIdx];
          if (!n.active || n.id === r.lastHitId) continue;
          const reach = n.radius + 10;
          if ((n.x - r.x) ** 2 + (n.y - r.y) ** 2 <= reach * reach) {
            r.lastHitId = n.id;
            this.damageNode(n, r.damage, false, true);
            hit = true;
            break;
          }
        }
      }

      // Hit check: Boss
      if (!hit && this.boss.active && r.lastHitId !== -99) {
        const reach = this.boss.radius + 10;
        if ((this.boss.x - r.x) ** 2 + (this.boss.y - r.y) ** 2 <= reach * reach) {
          r.lastHitId = -99;
          this.damageBoss(r.damage, r.x, r.y, true);
          hit = true;
        }
      }

      if (hit) {
        this.spawnBurstParticles(r.x, r.y, r.color, 5, 140, 'spark');
        if (this.stats.prismNovaLevel > 0) {
          this.spawnShockwave(r.x, r.y, 45 + this.stats.prismNovaLevel * 12, r.color, 0.2);
        }
        r.bouncesLeft -= 1;
        if (r.bouncesLeft <= 0) {
          r.active = false;
        } else {
          const a = Math.random() * Math.PI * 2;
          r.vx = Math.cos(a) * speed;
          r.vy = Math.sin(a) * speed;
        }
      }
    }
  }

  private spawnSingularityRift(): void {
    let tx = this.cursorX;
    let ty = this.cursorY;
    for (let i = 0; i < this.nodes.length; i++) {
      if (this.nodes[i].active) {
        tx = this.nodes[i].x;
        ty = this.nodes[i].y;
        if (this.nodes[i].isElite) break;
      }
    }
    if (this.boss.active) {
      tx = this.boss.x;
      ty = this.boss.y;
    }

    const slot = this.rifts[this.riftCursor];
    this.riftCursor = (this.riftCursor + 1) % this.rifts.length;
    slot.active = true;
    slot.x = clamp(tx, 100, ARENA_WIDTH - 100);
    slot.y = clamp(ty, 100, ARENA_HEIGHT - 100);
    slot.radius = 120 + this.stats.singularityRiftLevel * 18;
    slot.maxLife = 2.4;
    slot.life = 2.4;
    slot.tickAccum = 0;
    slot.damagePerTick = this.stats.auraDamage * this.stats.singularityRiftDamageMult * 0.22;
    slot.implodeDamage = this.stats.auraDamage * this.stats.singularityRiftDamageMult;
  }

  private updateRifts(dt: number): void {
    for (let i = 0; i < this.rifts.length; i++) {
      const r = this.rifts[i];
      if (!r.active) continue;
      r.life -= dt;

      // Swirl & pull nearby nodes inward
      const pullR = r.radius * 1.45;
      for (let nIdx = 0; nIdx < this.nodes.length; nIdx++) {
        const n = this.nodes[nIdx];
        if (!n.active) continue;
        const dx = r.x - n.x;
        const dy = r.y - n.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6 && dist <= pullR) {
          const force = (1 - dist / pullR) * 260;
          n.vx += (dx / dist - (dy / dist) * 0.35) * force * dt * 8;
          n.vy += (dy / dist + (dx / dist) * 0.35) * force * dt * 8;
        }
      }

      r.tickAccum += dt;
      if (r.tickAccum >= 0.25) {
        r.tickAccum -= 0.25;
        for (let nIdx = 0; nIdx < this.nodes.length; nIdx++) {
          const n = this.nodes[nIdx];
          if (!n.active) continue;
          if ((n.x - r.x) ** 2 + (n.y - r.y) ** 2 <= (r.radius + n.radius) ** 2) {
            this.damageNode(n, r.damagePerTick, false, true);
          }
        }
        if (
          this.boss.active &&
          (this.boss.x - r.x) ** 2 + (this.boss.y - r.y) ** 2 <= (r.radius + this.boss.radius) ** 2
        ) {
          this.damageBoss(r.damagePerTick, r.x, r.y, true);
        }
      }

      if (r.life <= 0) {
        r.active = false;
        const col = this.stats.prismVfxLevel >= 3 ? this.nextPrismColor() : '#b347ff';
        this.spawnShockwave(r.x, r.y, r.radius * 1.35, col, 0.42, 'implosion');
        this.spawnBurstParticles(r.x, r.y, col, 24, 260, 'spark');
        this.shakeAmount = Math.max(this.shakeAmount, 6);
        this.safeAudio(() => (audio as { playRiftImplode?: () => void }).playRiftImplode?.());
        for (let nIdx = 0; nIdx < this.nodes.length; nIdx++) {
          const n = this.nodes[nIdx];
          if (!n.active) continue;
          if ((n.x - r.x) ** 2 + (n.y - r.y) ** 2 <= (r.radius * 1.35 + n.radius) ** 2) {
            this.damageNode(n, r.implodeDamage, false, true);
          }
        }
        for (let pIdx = 0; pIdx < this.pylons.length; pIdx++) {
          const p = this.pylons[pIdx];
          if (!p.active) continue;
          if ((p.x - r.x) ** 2 + (p.y - r.y) ** 2 <= (r.radius * 1.35 + p.radius) ** 2) {
            this.damagePylon(p, r.implodeDamage, true);
          }
        }
        if (
          this.boss.active &&
          (this.boss.x - r.x) ** 2 + (this.boss.y - r.y) ** 2 <= (r.radius * 1.35 + this.boss.radius) ** 2
        ) {
          this.damageBoss(r.implodeDamage, r.x, r.y, true);
        }
      }
    }
  }

  private spawnOrbitalBarrage(): void {
    let tx = ARENA_PADDING + Math.random() * (ARENA_WIDTH - ARENA_PADDING * 2);
    let ty = ARENA_PADDING + Math.random() * (ARENA_HEIGHT - ARENA_PADDING * 2);

    // Prefer Elites, cursor-engaged Pylons, or random active node
    for (let i = 0; i < this.pylons.length; i++) {
      const p = this.pylons[i];
      if (p.active && Math.hypot(p.x - this.cursorX, p.y - this.cursorY) <= PYLON_CURSOR_ENGAGE_RADIUS) {
        tx = p.x;
        ty = p.y;
        break;
      }
    }
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (!n.active) continue;
      if (n.isElite || Math.random() < 0.25) {
        tx = n.x;
        ty = n.y;
        if (n.isElite) break;
      }
    }
    if (this.boss.active && Math.random() < 0.45) {
      tx = this.boss.x + (Math.random() - 0.5) * 60;
      ty = this.boss.y + (Math.random() - 0.5) * 60;
    }

    const slot = this.barrages[this.barrageCursor];
    this.barrageCursor = (this.barrageCursor + 1) % this.barrages.length;
    slot.active = true;
    slot.x = tx;
    slot.y = ty;
    slot.radius = 78 + this.stats.orbitalBarrageLevel * 12 + this.stats.prismVfxLevel * 4;
    slot.maxTelegraph = 0.26;
    slot.telegraphTimer = 0.26;
    slot.maxBeamLife = 0.34;
    slot.beamLife = 0.34;
    slot.detonated = false;
    slot.damage = this.stats.auraDamage * this.stats.orbitalBarrageDamageMult;
    slot.color = this.stats.prismVfxLevel >= 2 ? this.nextPrismColor() : '#00f0ff';
  }

  private updateBarrages(dt: number): void {
    for (let i = 0; i < this.barrages.length; i++) {
      const b = this.barrages[i];
      if (!b.active) continue;

      if (b.telegraphTimer > 0) {
        b.telegraphTimer = Math.max(0, b.telegraphTimer - dt);
        continue;
      }

      if (!b.detonated) {
        b.detonated = true;
        this.safeAudio(() => audio.playBarrage());
        this.spawnShockwave(b.x, b.y, b.radius * 1.25, b.color, 0.36);
        this.spawnBurstParticles(b.x, b.y, b.color, 20, 240, 'spark');
        this.spawnBurstParticles(b.x, b.y, '#ffffff', 8, 200, 'line');
        this.shakeAmount = Math.max(this.shakeAmount, 5.5);

        for (let nIdx = 0; nIdx < this.nodes.length; nIdx++) {
          const n = this.nodes[nIdx];
          if (!n.active) continue;
          if ((n.x - b.x) ** 2 + (n.y - b.y) ** 2 <= (b.radius + n.radius) ** 2) {
            this.damageNode(n, b.damage, false, true);
          }
        }
        for (let pIdx = 0; pIdx < this.pylons.length; pIdx++) {
          const p = this.pylons[pIdx];
          if (!p.active) continue;
          if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 <= (b.radius + p.radius) ** 2) {
            this.damagePylon(p, b.damage, true);
          }
        }
        if (
          this.boss.active &&
          (this.boss.x - b.x) ** 2 + (this.boss.y - b.y) ** 2 <= (b.radius + this.boss.radius) ** 2
        ) {
          this.damageBoss(b.damage, b.x, b.y, true);
        }
      }

      b.beamLife -= dt;
      if (b.beamLife <= 0) {
        b.active = false;
      }
    }
  }

  private triggerSupernovaBurst(ox: number, oy: number): void {
    const lv = this.stats.supernovaCoreLevel;
    if (lv <= 0) return;
    const dmg = this.stats.auraDamage * (8 + lv * 6) * (1 + this.stats.prismVfxLevel * 0.15);

    this.safeAudio(() => audio.playSupernova());
    this.shakeAmount = Math.max(this.shakeAmount, 14);
    this.chromaticAmount = Math.max(this.chromaticAmount, 0.95);

    for (let r = 0; r < 3; r++) {
      this.spawnShockwave(ox, oy, 520 + r * 180, this.nextPrismColor(), 0.5 + r * 0.1, 'supernova');
    }
    for (let k = 0; k < 3; k++) {
      this.spawnBurstParticles(ox, oy, this.nextPrismColor(), 20, 340, 'spark');
    }

    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (!n.active) continue;
      this.damageNode(n, dmg, false, true);
    }
    for (let i = 0; i < this.pylons.length; i++) {
      const p = this.pylons[i];
      if (!p.active) continue;
      this.damagePylon(p, dmg, true);
    }
    if (this.boss.active) {
      this.damageBoss(dmg, this.boss.x, this.boss.y, true);
    }
  }

  private fireAuraTickAt(
    cx: number,
    cy: number,
    auraR: number,
    dmgScale: number,
    playHitAudio: boolean
  ): void {
    let hitAny = false;
    let anyCrit = false;
    let anySuperCrit = false;
    const dmg = this.stats.auraDamage * dmgScale;

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (!node.active) continue;
      const dx = node.x - cx;
      const dy = node.y - cy;
      const reach = auraR + node.radius;
      if (dx * dx + dy * dy <= reach * reach) {
        hitAny = true;
        node.auraHitTimer = 0.14;
        const res = this.damageNode(node, dmg, true, true);
        if (res.isCrit) anyCrit = true;
        if (res.isSuperCrit) anySuperCrit = true;
        if (this.stats.chainCount > 0) {
          this.fireChainLightning(node.x, node.y, node.id, res.isCrit);
        }
      }
    }

    for (let i = 0; i < this.pylons.length; i++) {
      const p = this.pylons[i];
      if (!p.active) continue;
      const dx = p.x - cx;
      const dy = p.y - cy;
      const reach = auraR + p.radius;
      if (dx * dx + dy * dy <= reach * reach) {
        hitAny = true;
        const res = this.damagePylon(p, dmg, true);
        if (res.isCrit) anyCrit = true;
        if (res.isSuperCrit) anySuperCrit = true;
      }
    }

    if (this.boss.active) {
      const dx = this.boss.x - cx;
      const dy = this.boss.y - cy;
      const reach = auraR + this.boss.radius;
      if (dx * dx + dy * dy <= reach * reach) {
        hitAny = true;
        const res = this.damageBoss(dmg, cx, cy, true);
        if (res.isCrit) anyCrit = true;
        if (res.isSuperCrit) anySuperCrit = true;
        if (this.stats.chainCount > 0) {
          this.fireChainLightning(this.boss.x, this.boss.y, -1, res.isCrit);
        }
      }
    }

    if (hitAny && playHitAudio) {
      this.safeAudio(() => audio.playHit(anyCrit, anySuperCrit, this.combo));
    }
  }

  private fireAutoLasers(): void {
    const count = Math.min(this.laserTargetIndices.length, this.stats.laserCount);
    if (count <= 0) return;

    const maxRange = this.stats.laserRange;
    const maxRangeSq = maxRange * maxRange;
    let found = 0;
    let firedAny = false;
    const baseLaserDmg = this.stats.auraDamage * this.stats.laserDamage;

    // Prioritize cursor-engaged Boss Shield Pylons in laser range!
    let slotsUsed = 0;
    for (let i = 0; i < this.pylons.length && slotsUsed < count; i++) {
      const p = this.pylons[i];
      if (!p.active) continue;
      if (Math.hypot(p.x - this.cursorX, p.y - this.cursorY) > PYLON_CURSOR_ENGAGE_RADIUS) {
        continue;
      }
      const dSq = (p.x - this.cursorX) ** 2 + (p.y - this.cursorY) ** 2;
      if (dSq <= (maxRange + p.radius) ** 2) {
        slotsUsed++;
        firedAny = true;
        this.spawnBeam(this.cursorX, this.cursorY, p.x, p.y, '#00f0ff', 2.8, 0.12, 'laser');
        this.damagePylon(p, baseLaserDmg, true);
      }
    }

    const remainingSlots = count - slotsUsed;
    if (remainingSlots > 0) {
      for (let i = 0; i < this.nodes.length; i++) {
        const node = this.nodes[i];
        if (!node.active) continue;
        const dx = node.x - this.cursorX;
        const dy = node.y - this.cursorY;
        const dSq = dx * dx + dy * dy;
        if (dSq > maxRangeSq) continue;

        if (found < remainingSlots) {
          this.laserTargetIndices[found] = i;
          this.laserTargetDistSq[found] = dSq;
          found++;
        } else {
          let worstIdx = 0;
          let worstDist = this.laserTargetDistSq[0];
          for (let k = 1; k < remainingSlots; k++) {
            if (this.laserTargetDistSq[k] > worstDist) {
              worstDist = this.laserTargetDistSq[k];
              worstIdx = k;
            }
          }
          if (dSq < worstDist) {
            this.laserTargetIndices[worstIdx] = i;
            this.laserTargetDistSq[worstIdx] = dSq;
          }
        }
      }

      for (let k = 0; k < found; k++) {
        const node = this.nodes[this.laserTargetIndices[k]];
        if (!node.active) continue;
        firedAny = true;
        const col = this.feverTier >= 2 ? this.nextPrismColor() : '#ff2a6d';
        this.spawnBeam(this.cursorX, this.cursorY, node.x, node.y, col, 2.5, 0.12, 'laser');
        const res = this.damageNode(node, baseLaserDmg, true, true);
        if (this.stats.chainCount > 0) {
          this.fireChainLightning(node.x, node.y, node.id, res.isCrit);
        }
      }

      if (this.boss.active && found < remainingSlots) {
        const dx = this.boss.x - this.cursorX;
        const dy = this.boss.y - this.cursorY;
        const reach = maxRange + this.boss.radius;
        if (dx * dx + dy * dy <= reach * reach) {
          firedAny = true;
          this.spawnBeam(this.cursorX, this.cursorY, this.boss.x, this.boss.y, '#ff2a6d', 3.2, 0.13, 'laser');
          this.damageBoss(baseLaserDmg, this.boss.x, this.boss.y, true);
        }
      }
    }

    if (firedAny) {
      this.safeAudio(() => audio.playZap(this.combo));
    }
  }

  private fireChainLightning(startX: number, startY: number, sourceNodeId: number, parentCrit: boolean): void {
    const maxJumps = Math.min(this.chainVisitedIds.length - 1, this.stats.chainCount);
    if (maxJumps <= 0) return;

    let visitedCount = 0;
    if (sourceNodeId > 0) {
      this.chainVisitedIds[visitedCount++] = sourceNodeId;
    }

    let curX = startX;
    let curY = startY;
    const rangeSq = this.stats.chainRange * this.stats.chainRange;
    const baseChainDmg = this.stats.auraDamage * this.stats.chainDamageMult;
    const arcColor = this.stats.prismVfxLevel >= 4 || this.feverTier >= 2 ? this.nextPrismColor() : '#ffb800';

    for (let jump = 0; jump < maxJumps; jump++) {
      let bestNode: EnemyNode | null = null;
      let bestDistSq = rangeSq;

      for (let i = 0; i < this.nodes.length; i++) {
        const cand = this.nodes[i];
        if (!cand.active) continue;
        let alreadyVisited = false;
        for (let v = 0; v < visitedCount; v++) {
          if (this.chainVisitedIds[v] === cand.id) {
            alreadyVisited = true;
            break;
          }
        }
        if (alreadyVisited) continue;

        const dx = cand.x - curX;
        const dy = cand.y - curY;
        const dSq = dx * dx + dy * dy;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestNode = cand;
        }
      }

      if (!bestNode) {
        if (this.boss.active && sourceNodeId !== -1) {
          const dx = this.boss.x - curX;
          const dy = this.boss.y - curY;
          const bossReach = this.stats.chainRange + this.boss.radius;
          if (dx * dx + dy * dy <= bossReach * bossReach) {
            this.spawnBeam(curX, curY, this.boss.x, this.boss.y, arcColor, 2.2, 0.14, 'chain');
            this.damageBoss(
              baseChainDmg,
              this.boss.x,
              this.boss.y,
              this.cascadeCoreActive,
              this.cascadeCoreActive && parentCrit
            );
          }
        }
        break;
      }

      this.chainVisitedIds[visitedCount++] = bestNode.id;
      this.spawnBeam(curX, curY, bestNode.x, bestNode.y, arcColor, 2.2, 0.14, 'chain');
      curX = bestNode.x;
      curY = bestNode.y;

      this.damageNode(
        bestNode,
        baseChainDmg,
        false,
        this.cascadeCoreActive,
        this.cascadeCoreActive && parentCrit
      );
    }
  }

  private updateDrones(dt: number): void {
    if (this.drones.length === 0) return;

    const rateMult = this.getEffectiveAttackRateMult();
    const speed = this.stats.droneSpeed * rateMult;
    const droneDmg = this.stats.auraDamage * this.stats.droneDamageMult;

    for (let d = 0; d < this.drones.length; d++) {
      const drone = this.drones[d];
      if (drone.attackCooldown > 0) {
        drone.attackCooldown = Math.max(0, drone.attackCooldown - dt);
      }

      let targetX = this.cursorX + Math.cos(this.elapsed * 2 + d * 1.4) * 64;
      let targetY = this.cursorY + Math.sin(this.elapsed * 2 + d * 1.4) * 64;
      let targetPylon: BossPylon | null = null;
      let targetNode: EnemyNode | null = null;
      let bestDistSq = Infinity;

      for (let i = 0; i < this.pylons.length; i++) {
        const p = this.pylons[i];
        if (!p.active) continue;
        if (Math.hypot(p.x - this.cursorX, p.y - this.cursorY) > PYLON_CURSOR_ENGAGE_RADIUS) {
          continue;
        }
        const dSq = (p.x - drone.x) ** 2 + (p.y - drone.y) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          targetPylon = p;
        }
      }

      if (!targetPylon) {
        for (let i = 0; i < this.nodes.length; i++) {
          const node = this.nodes[i];
          if (!node.active) continue;
          const dSq = (node.x - drone.x) ** 2 + (node.y - drone.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            targetNode = node;
          }
        }
      }

      let targetingBoss = false;
      if (!targetPylon && this.boss.active) {
        const bossDistSq = (this.boss.x - drone.x) ** 2 + (this.boss.y - drone.y) ** 2;
        if (!targetNode || bossDistSq < bestDistSq) {
          targetingBoss = true;
          targetX = this.boss.x;
          targetY = this.boss.y;
          bestDistSq = bossDistSq;
        }
      }

      if (targetPylon) {
        targetX = targetPylon.x;
        targetY = targetPylon.y;
        drone.targetNodeId = null;
      } else if (!targetingBoss && targetNode) {
        targetX = targetNode.x;
        targetY = targetNode.y;
        drone.targetNodeId = targetNode.id;
      } else {
        drone.targetNodeId = null;
      }

      const dx = targetX - drone.x;
      const dy = targetY - drone.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1) {
        const steer = Math.min(1, dt * 8);
        drone.vx += ((dx / dist) * speed - drone.vx) * steer;
        drone.vy += ((dy / dist) * speed - drone.vy) * steer;
        drone.angle = Math.atan2(drone.vy, drone.vx);
      }

      drone.x = clamp(drone.x + drone.vx * dt, 16, ARENA_WIDTH - 16);
      drone.y = clamp(drone.y + drone.vy * dt, 16, ARENA_HEIGHT - 16);

      if (drone.attackCooldown <= 0) {
        if (targetPylon && targetPylon.active && dist <= targetPylon.radius + 42) {
          drone.attackCooldown = 0.36 / rateMult;
          this.spawnBeam(drone.x, drone.y, targetPylon.x, targetPylon.y, '#00f0ff', 2.0, 0.1, 'laser');
          this.damagePylon(targetPylon, droneDmg, true);
        } else if (targetingBoss && this.boss.active && dist <= this.boss.radius + 40) {
          drone.attackCooldown = 0.36 / rateMult;
          this.spawnBeam(drone.x, drone.y, this.boss.x, this.boss.y, '#ffb800', 2.0, 0.1, 'laser');
          this.damageBoss(droneDmg, this.boss.x, this.boss.y, true);
        } else if (targetNode && targetNode.active && dist <= targetNode.radius + 34) {
          drone.attackCooldown = 0.36 / rateMult;
          this.spawnBeam(drone.x, drone.y, targetNode.x, targetNode.y, '#ffb800', 1.8, 0.1, 'laser');
          this.damageNode(targetNode, droneDmg, true, true);
        }
      }
    }
  }

  private updateOrbitalLaser(dt: number): void {
    if (this.stats.orbitalLaserLevel <= 0) return;

    const hasTwin = this.orbitalBeamCount >= 2;
    const rotSpeed = 1.1 + this.stats.orbitalLaserLevel * 0.18 + (hasTwin ? 0.45 : 0);
    this.orbitalPrevAngle = this.orbitalAngle;
    this.orbitalAngle = (this.orbitalAngle + dt * rotSpeed) % (Math.PI * 2);

    const rateMult = this.getEffectiveAttackRateMult();
    this.orbitalAccumulator = Math.min(3, this.orbitalAccumulator + dt * 6.0 * rateMult);

    if (this.orbitalAccumulator < 1) return;
    this.orbitalAccumulator -= 1;

    const cx = ARENA_WIDTH * 0.5;
    const cy = ARENA_HEIGHT * 0.5;
    const beamLen = 780;
    const twinMult = this.orbitalTwinLv > 0 ? Math.pow(1.85, this.orbitalTwinLv) * 0.55 : 1;
    const orbitalDmg =
      this.stats.auraDamage * (0.9 + this.stats.orbitalLaserLevel * 0.45) * twinMult;
    const beamHalfWidth = 10 + this.stats.orbitalLaserLevel * 1.5;

    for (let b = 0; b < this.orbitalBeamCount; b++) {
      const angle = this.orbitalAngle + b * Math.PI;
      const ex = cx + Math.cos(angle) * beamLen;
      const ey = cy + Math.sin(angle) * beamLen;

      for (let i = 0; i < this.nodes.length; i++) {
        const node = this.nodes[i];
        if (!node.active) continue;
        const reach = node.radius + beamHalfWidth;
        if (pointToSegmentDistSq(node.x, node.y, cx, cy, ex, ey) <= reach * reach) {
          this.damageNode(node, orbitalDmg, false, true);
        }
      }

      for (let i = 0; i < this.pylons.length; i++) {
        const p = this.pylons[i];
        if (!p.active) continue;
        const reach = p.radius + beamHalfWidth;
        if (pointToSegmentDistSq(p.x, p.y, cx, cy, ex, ey) <= reach * reach) {
          this.damagePylon(p, orbitalDmg, true);
        }
      }

      if (this.boss.active) {
        const reach = this.boss.radius + beamHalfWidth;
        if (pointToSegmentDistSq(this.boss.x, this.boss.y, cx, cy, ex, ey) <= reach * reach) {
          this.damageBoss(orbitalDmg, this.boss.x, this.boss.y, true);
        }
      }
    }
  }

  private applyBlackHolePull(ox: number, oy: number): void {
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (!node.active) continue;
      const dx = ox - node.x;
      const dy = oy - node.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1 && dist <= this.stats.empRadius * 1.45) {
        const pull = Math.min(420, 180 + (1 - dist / (this.stats.empRadius * 1.45)) * 280);
        node.vx += (dx / dist) * pull;
        node.vy += (dy / dist) * pull;
      }
    }

    for (let i = 0; i < this.shards.length; i++) {
      const shard = this.shards[i];
      if (!shard.active) continue;
      shard.magnetized = true;
      const dx = ox - shard.x;
      const dy = oy - shard.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1) {
        shard.vx += (dx / dist) * 320;
        shard.vy += (dy / dist) * 320;
      }
    }
  }

  private executeEmpBurst(ox: number, oy: number, powerScale: number): void {
    const empRadius = this.stats.empRadius * (1 + this.feverTier * 0.08);
    const baseEmpDmg = this.stats.auraDamage * this.stats.empDamageMult * powerScale;
    const c1 = this.stats.prismVfxLevel >= 3 ? this.nextPrismColor() : '#00ff9d';
    const c2 = this.stats.prismVfxLevel >= 3 ? this.nextPrismColor() : '#00f0ff';

    this.spawnShockwave(ox, oy, empRadius, c1, 0.45, 'emp');
    this.spawnShockwave(ox, oy, empRadius * 0.72, c2, 0.34, 'emp');
    this.spawnBurstParticles(ox, oy, c1, 28 + this.stats.prismVfxLevel * 3, 280, 'spark');
    this.spawnBurstParticles(ox, oy, c2, 16, 210, 'line');

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (!node.active) continue;
      const reach = empRadius + node.radius;
      if ((node.x - ox) ** 2 + (node.y - oy) ** 2 <= reach * reach) {
        this.damageNode(node, baseEmpDmg, false, true);
      }
    }

    for (let i = 0; i < this.pylons.length; i++) {
      const p = this.pylons[i];
      if (!p.active) continue;
      const reach = empRadius + p.radius;
      if ((p.x - ox) ** 2 + (p.y - oy) ** 2 <= reach * reach) {
        this.damagePylon(p, baseEmpDmg, true);
      }
    }

    if (this.boss.active) {
      const reach = empRadius + this.boss.radius;
      if ((this.boss.x - ox) ** 2 + (this.boss.y - oy) ** 2 <= reach * reach) {
        this.damageBoss(baseEmpDmg, ox, oy, true);
      }
    }
  }

  private rollRawDamage(
    baseDamage: number,
    isBoss: boolean,
    allowCrit: boolean,
    forceCrit = false
  ): { rawDamage: number; isCrit: boolean; isSuperCrit: boolean } {
    const feverDmgMult = 1 + this.feverTier * this.stats.hyperFeverLevel * 0.14;
    let dmg = baseDamage * (this.overdriveTimer > 0 ? 1.55 : 1.0) * feverDmgMult;
    if (isBoss) {
      dmg *= this.stats.bossDamageMult;
    }

    let isCrit = false;
    let isSuperCrit = false;
    if (allowCrit && (forceCrit || Math.random() < this.stats.critChance)) {
      isCrit = true;
      dmg *= this.stats.critMultiplier;
      if (this.stats.superCritChance > 0 && Math.random() < this.stats.superCritChance) {
        isSuperCrit = true;
        dmg *= this.stats.superCritMultiplier;
      }
    }

    return { rawDamage: dmg, isCrit, isSuperCrit };
  }

  private damageNode(
    node: EnemyNode,
    baseDamage: number,
    grantsEmpCharge: boolean,
    allowCrit: boolean,
    forceCrit = false
  ): { isCrit: boolean; isSuperCrit: boolean } {
    if (!node.active) return { isCrit: false, isSuperCrit: false };

    const { rawDamage, isCrit, isSuperCrit } = this.rollRawDamage(
      baseDamage,
      false,
      allowCrit,
      forceCrit
    );
    const effectiveArmor = clamp(node.armor * (1 - this.stats.armorShred), 0, 0.95);
    const damageApplied = rawDamage * (1 - effectiveArmor);

    node.hp -= damageApplied;
    node.hitFlash = 1.0;
    this.dpsBuckets[this.dpsBucketIndex] += damageApplied;

    if (grantsEmpCharge && this.stats.empUnlocked) {
      this.empCharge = Math.min(100, this.empCharge + this.stats.empChargePerHit);
    }

    if (this.settings.showDamageNumbers) {
      const color = isSuperCrit ? '#ff2a6d' : isCrit ? '#ffb800' : '#e6f6ff';
      const scale = isSuperCrit ? 1.35 : isCrit ? 1.15 : 0.95;
      this.spawnFloatingText(
        node.x + (Math.random() - 0.5) * 16,
        node.y - node.radius * 0.6,
        formatNumber(damageApplied) + (isSuperCrit ? '!!' : isCrit ? '!' : ''),
        color,
        scale
      );
    }

    this.spawnBurstParticles(
      node.x,
      node.y,
      isSuperCrit ? '#ff2a6d' : node.color,
      isSuperCrit ? 6 : 3,
      115,
      'spark'
    );

    // Elite Execution Protocol check on Elites & Firewall Blocks
    if (
      node.hp > 0 &&
      this.stats.eliteExecuteThreshold > 0 &&
      (node.isElite || node.type === 'FIREWALL_BLOCK' || node.type === 'QUANTUM_PRISM') &&
      node.hp / Math.max(1, node.maxHp) <= this.stats.eliteExecuteThreshold
    ) {
      node.hp = 0;
      this.safeAudio(() => audio.playExecute());
      this.spawnShockwave(node.x, node.y, 95, '#ff2a6d', 0.3);
      this.spawnFloatingText(node.x, node.y - node.radius - 10, 'EXECUTE!', '#ff2a6d', 1.35);
    }

    if (node.hp <= 0) {
      this.killNode(node, isCrit);
    }

    return { isCrit, isSuperCrit };
  }

  private killNode(node: EnemyNode, allowForceCascadeCrit: boolean): void {
    if (!node.active) return;

    const killX = node.x;
    const killY = node.y;
    const nodeId = node.id;
    const nodeType = node.type;
    const isElite = node.isElite;
    const nodeColor = node.color;
    const restoreSec = node.killTimeRestoreSec;
    const bitVal = node.bitValue;
    const coreVal = node.coreValue;
    const quantumVal = node.quantumValue;

    node.active = false;
    this.nodesDestroyed += 1;
    if (isElite) this.elitesDestroyed += 1;
    this.incrementCombo();

    if (this.stats.empUnlocked) {
      this.empCharge = Math.min(100, this.empCharge + this.stats.empChargePerKill * (isElite ? 2.5 : 1));
    }

    // Supernova kill cadence
    if (this.stats.supernovaCoreLevel > 0) {
      this.supernovaKillCounter += 1;
      if (this.supernovaKillCounter >= 35) {
        this.supernovaKillCounter = 0;
        this.triggerSupernovaBurst(killX, killY);
      }
    }

    // Time restore
    const totalKillTimeBonus = restoreSec + this.stats.killTimeRefundSec;
    if (totalKillTimeBonus > 0 && this.refundUsed < this.maxRefundBudget) {
      const budgetLeft = Math.max(0, this.maxRefundBudget - this.refundUsed);
      const room = Math.max(0, this.maxTime - this.timeRemaining);
      const refund = Math.min(totalKillTimeBonus, budgetLeft, room);
      if (refund > 0) {
        this.timeRemaining += refund;
        this.refundUsed += refund;
      }
    }

    const isRareOrElite =
      isElite ||
      nodeType === 'FIREWALL_BLOCK' ||
      nodeType === 'DRAIN_SENTRY' ||
      nodeType === 'DATA_VAULT' ||
      nodeType === 'QUANTUM_PRISM';
    this.safeAudio(() => audio.playNodeDestroy(isRareOrElite, this.combo));

    const vfxBoost = 1 + Math.min(1.5, this.stats.prismVfxLevel * 0.12);
    const sparkColor =
      this.stats.prismVfxLevel >= 4 || this.feverTier >= 2 ? this.nextPrismColor() : nodeColor;
    this.spawnBurstParticles(
      killX,
      killY,
      sparkColor,
      Math.round((isElite ? 22 : isRareOrElite ? 14 : 9) * vfxBoost),
      isElite ? 230 : 180,
      'spark'
    );
    this.spawnBurstParticles(killX, killY, '#ffffff', isElite ? 8 : isRareOrElite ? 5 : 2, 150, 'line');
    if (isElite) {
      if (this.hitstopCooldown <= 0) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.025);
        this.hitstopCooldown = 0.45;
      }
      this.shakeAmount = Math.max(this.shakeAmount, 5.5);
      this.spawnShockwave(killX, killY, 115, '#ffd700', 0.35);
    } else if (isRareOrElite) {
      this.shakeAmount = Math.max(this.shakeAmount, 3.2);
    }

    // Spawn resource shards
    const bitShards = isElite ? 7 : nodeType === 'DATA_VAULT' ? 5 : nodeType === 'QUANTUM_PRISM' ? 4 : 2;
    const perBit = bitVal / bitShards;
    for (let s = 0; s < bitShards; s++) {
      this.spawnShard('bit', killX, killY, perBit);
    }

    if (coreVal > 0) {
      const guaranteed = Math.floor(coreVal);
      const totalCore = guaranteed + (Math.random() < coreVal - guaranteed ? 1 : 0);
      if (totalCore > 0) {
        const shardsToDrop = Math.min(4, totalCore);
        for (let s = 0; s < shardsToDrop; s++) {
          this.spawnShard('core', killX, killY, totalCore / shardsToDrop);
        }
      }
    }

    if (quantumVal > 0) {
      const guaranteed = Math.floor(quantumVal);
      const totalQ = guaranteed + (Math.random() < quantumVal - guaranteed ? 1 : 0);
      if (totalQ > 0) {
        const shardsToDrop = Math.min(4, totalQ);
        for (let s = 0; s < shardsToDrop; s++) {
          this.spawnShard('quantum', killX, killY, totalQ / shardsToDrop);
        }
      }
    }

    // Prism Ricochet shards on kill!
    if (this.stats.ricochetCount > 0) {
      this.spawnRicochetShards(killX, killY, nodeId);
    }

    // Iterative on-death chain explosion queue
    if (
      this.stats.deathExplosionChance > 0 &&
      Math.random() < this.stats.deathExplosionChance
    ) {
      this.processDeathExplosionQueue(killX, killY, allowForceCascadeCrit);
    }
  }

  private processDeathExplosionQueue(
    initialX: number,
    initialY: number,
    parentCrit: boolean
  ): void {
    let head = 0;
    let tail = 0;
    this.deathQueueX[tail] = initialX;
    this.deathQueueY[tail] = initialY;
    tail++;

    let explosionsProcessed = 0;
    const maxExplosions = 48;
    const feverRadMult = 1 + this.feverTier * this.stats.hyperFeverLevel * 0.1;
    const radius = this.stats.deathExplosionRadius * feverRadMult;
    const baseBlastDmg = this.stats.auraDamage * this.stats.deathExplosionMult;

    while (head < tail && explosionsProcessed < maxExplosions) {
      const ex = this.deathQueueX[head];
      const ey = this.deathQueueY[head];
      head++;
      explosionsProcessed++;

      const blastColor =
        this.stats.prismVfxLevel >= 3 || this.feverTier >= 2 ? this.nextPrismColor() : '#ff2a6d';
      this.spawnShockwave(ex, ey, radius, blastColor, 0.28);
      this.spawnBurstParticles(ex, ey, blastColor, 11, 175, 'spark');

      for (let i = 0; i < this.nodes.length; i++) {
        const target = this.nodes[i];
        if (!target.active) continue;
        const reach = radius + target.radius;
        if ((target.x - ex) ** 2 + (target.y - ey) ** 2 > reach * reach) continue;

        const { rawDamage, isCrit, isSuperCrit } = this.rollRawDamage(
          baseBlastDmg,
          false,
          this.cascadeCoreActive,
          this.cascadeCoreActive && parentCrit
        );
        const effectiveArmor = clamp(target.armor * (1 - this.stats.armorShred), 0, 0.95);
        const damageApplied = rawDamage * (1 - effectiveArmor);

        target.hp -= damageApplied;
        target.hitFlash = 1.0;
        this.dpsBuckets[this.dpsBucketIndex] += damageApplied;

        if (this.settings.showDamageNumbers) {
          this.spawnFloatingText(
            target.x,
            target.y - target.radius * 0.5,
            formatNumber(damageApplied) + (isSuperCrit ? '!!' : isCrit ? '!' : ''),
            isSuperCrit ? '#ff2a6d' : isCrit ? '#ffb800' : '#ff90b3',
            isCrit ? 1.1 : 0.9
          );
        }

        if (target.hp <= 0) {
          const tx = target.x;
          const ty = target.y;
          const tType = target.type;
          const tElite = target.isElite;
          const tColor = target.color;
          const tRestore = target.killTimeRestoreSec;
          const tBit = target.bitValue;
          const tCore = target.coreValue;
          const tQ = target.quantumValue;

          target.active = false;
          this.nodesDestroyed += 1;
          if (tElite) this.elitesDestroyed += 1;
          this.incrementCombo();

          if (this.stats.empUnlocked) {
            this.empCharge = Math.min(100, this.empCharge + this.stats.empChargePerKill);
          }
          const totalBonus = tRestore + this.stats.killTimeRefundSec;
          if (totalBonus > 0 && this.refundUsed < this.maxRefundBudget) {
            const budgetLeft = Math.max(0, this.maxRefundBudget - this.refundUsed);
            const room = Math.max(0, this.maxTime - this.timeRemaining);
            const refund = Math.min(totalBonus, budgetLeft, room);
            if (refund > 0) {
              this.timeRemaining += refund;
              this.refundUsed += refund;
            }
          }

          this.spawnBurstParticles(tx, ty, tColor, 8, 155, 'spark');
          const bitCount = tElite ? 5 : tType === 'DATA_VAULT' ? 4 : 2;
          for (let s = 0; s < bitCount; s++) {
            this.spawnShard('bit', tx, ty, tBit / bitCount);
          }
          if (tCore > 0) {
            const g = Math.floor(tCore);
            const c = g + (Math.random() < tCore - g ? 1 : 0);
            if (c > 0) this.spawnShard('core', tx, ty, c);
          }
          if (tQ > 0) {
            const g = Math.floor(tQ);
            const q = g + (Math.random() < tQ - g ? 1 : 0);
            if (q > 0) this.spawnShard('quantum', tx, ty, q);
          }

          if (
            tail < MAX_DEATH_QUEUE &&
            this.stats.deathExplosionChance > 0 &&
            Math.random() < this.stats.deathExplosionChance
          ) {
            this.deathQueueX[tail] = tx;
            this.deathQueueY[tail] = ty;
            tail++;
          }
        }
      }

      for (let i = 0; i < this.pylons.length; i++) {
        const p = this.pylons[i];
        if (!p.active) continue;
        const reach = radius + p.radius;
        if ((p.x - ex) ** 2 + (p.y - ey) ** 2 <= reach * reach) {
          this.damagePylon(p, baseBlastDmg, this.cascadeCoreActive, this.cascadeCoreActive && parentCrit);
        }
      }

      if (this.boss.active) {
        const reach = radius + this.boss.radius;
        if ((this.boss.x - ex) ** 2 + (this.boss.y - ey) ** 2 <= reach * reach) {
          this.damageBoss(
            baseBlastDmg,
            ex,
            ey,
            this.cascadeCoreActive,
            this.cascadeCoreActive && parentCrit
          );
        }
      }
    }
  }

  private damageBoss(
    baseDamage: number,
    hitX: number,
    hitY: number,
    allowCrit: boolean,
    forceCrit = false
  ): { isCrit: boolean; isSuperCrit: boolean } {
    if (!this.boss.active || this.bossDefeated) {
      return { isCrit: false, isSuperCrit: false };
    }

    if (this.boss.shieldInvulnTimer > 0) {
      if (this.settings.showDamageNumbers) {
        this.spawnFloatingText(
          this.boss.x + (Math.random() - 0.5) * 40,
          this.boss.y - this.boss.radius - 10,
          'PHASE SHIFT',
          '#00f0ff',
          0.95
        );
      }
      return { isCrit: false, isSuperCrit: false };
    }

    const { rawDamage, isCrit, isSuperCrit } = this.rollRawDamage(
      baseDamage,
      true,
      allowCrit,
      forceCrit
    );

    // Hybrid Shield Pylon Barrier:
    // While >=1 Shield Pylon is alive, Boss takes 25% damage (75% reduction).
    // When all Pylons shattered -> Staggered -> Boss takes staggerDamageBonus (1.6x+)!
    const hasBarrier = this.countActivePylons() > 0;
    let damageApplied = rawDamage;
    if (hasBarrier) {
      damageApplied *= 1 - BOSS_PYLON_DAMAGE_REDUCTION;
    } else if (this.boss.staggerTimer > 0) {
      damageApplied *= this.stats.staggerDamageBonus;
    }

    this.boss.hp -= damageApplied;
    this.boss.hitFlash = 1.0;
    this.dpsBuckets[this.dpsBucketIndex] += damageApplied;

    if (this.stats.empUnlocked) {
      this.empCharge = Math.min(100, this.empCharge + this.stats.empChargePerHit);
    }

    if (this.settings.showDamageNumbers) {
      const color =
        this.boss.staggerTimer > 0
          ? '#00ff9d'
          : hasBarrier
            ? '#7fa8c9'
            : isSuperCrit
              ? '#ff2a6d'
              : isCrit
                ? '#ffb800'
                : '#ffffff';
      this.spawnFloatingText(
        hitX + (Math.random() - 0.5) * 32,
        hitY - 18,
        formatNumber(damageApplied) + (isSuperCrit ? '!!' : isCrit ? '!' : ''),
        color,
        isSuperCrit ? 1.45 : this.boss.staggerTimer > 0 ? 1.25 : isCrit ? 1.2 : 0.95
      );
    }

    this.spawnBurstParticles(hitX, hitY, this.boss.color, isCrit ? 6 : 3, 145, 'spark');

    const bossDef = BOSSES[this.boss.id];
    const hpRatio = Math.max(0, this.boss.hp / Math.max(1, this.boss.maxHp));

    // Phase shift check -> respawns fresh orbiting Shield Pylons + dramatic phase shockwave!
    while (
      this.boss.currentPhase < bossDef.phases &&
      hpRatio <= 1 - this.boss.currentPhase / bossDef.phases
    ) {
      this.boss.currentPhase += 1;
      this.boss.shieldInvulnTimer = 0.45;
      this.boss.staggerTimer = 0;
      this.shakeAmount = Math.max(this.shakeAmount, 13);
      this.chromaticAmount = Math.max(this.chromaticAmount, 0.95);
      this.spawnShockwave(this.boss.x, this.boss.y, 280, this.boss.color, 0.52);
      this.spawnBurstParticles(this.boss.x, this.boss.y, this.boss.color, 32, 260, 'line');
      this.spawnBossPylons();
      this.spawnBossAddWave(3 + this.boss.currentPhase, this.boss.currentPhase >= 2);
      this.boss.hazardTimer = 1.1;
      this.safeAudio(() => audio.playBossPhase(this.boss.currentPhase));
    }

    if (this.boss.hp <= 0) {
      this.handleBossDefeat();
    }

    return { isCrit, isSuperCrit };
  }

  private handleBossDefeat(): void {
    if (this.bossDefeated) return;
    this.bossDefeated = true;
    this.boss.hp = 0;
    this.boss.active = false;

    const isFinalBoss = this.boss.id === 'mainframe';
    this.bossClearLingerTimer = isFinalBoss ? 2.4 : 0.95;
    this.meltdownFinaleTimer = isFinalBoss ? 2.2 : 0;

    // Clear pylons, hazards, adds
    for (let i = 0; i < this.pylons.length; i++) this.pylons[i].active = false;
    for (let i = 0; i < this.hazards.length; i++) this.hazards[i].active = false;
    for (let i = 0; i < this.nodes.length; i++) this.nodes[i].active = false;

    const bossDef = BOSSES[this.boss.id];
    const isFirstClear =
      this.sourceSave !== null && !this.sourceSave.defeatedBosses.includes(this.boss.id);

    if (isFirstClear) {
      // 100% Milestone First-Clear Jackpot!
      this.earned.bit += Math.round(bossDef.reward.bit);
      this.earned.core += Math.round(bossDef.reward.core);
      this.earned.quantum += Math.round(bossDef.reward.quantum);
      this.earned.omega += Math.round(bossDef.reward.omega * this.stats.omegaGainMult);
    } else if (this.overclockScale > 0) {
      // Overclock Ascension Boss Clear -> OMEGA + modest scaled resources
      const ocRewardMult = Math.pow(1.45, this.overclockScale);
      const baseOmega =
        this.boss.id === 'mainframe' ? 22 : this.boss.id === 'warden' ? 14 : this.boss.id === 'nexus' ? 8 : 5;
      this.earned.omega += Math.max(
        1,
        Math.round(baseOmega * ocRewardMult * this.stats.omegaGainMult)
      );
      this.earned.bit += Math.round(bossDef.reward.bit * 0.15 * ocRewardMult);
      this.earned.core += Math.round(bossDef.reward.core * 0.15 * ocRewardMult);
      this.earned.quantum += Math.round(bossDef.reward.quantum * 0.15 * ocRewardMult);
    } else {
      // Normal Repeat Challenge -> 5% symbolic trophy payout (no farming exploit!)
      this.earned.bit += Math.round(bossDef.reward.bit * BOSS_REPEAT_REWARD_RATIO);
      this.earned.core += Math.floor(bossDef.reward.core * BOSS_REPEAT_REWARD_RATIO);
      this.earned.quantum += Math.floor(bossDef.reward.quantum * BOSS_REPEAT_REWARD_RATIO);
    }

    this.nodesDestroyed += 1;
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.08);
    this.shakeAmount = Math.max(this.shakeAmount, 20);
    this.chromaticAmount = Math.max(this.chromaticAmount, 1.0);

    this.spawnShockwave(this.boss.x, this.boss.y, 440, bossDef.wingColor, 0.7);
    this.spawnShockwave(this.boss.x, this.boss.y, 280, '#ffffff', 0.5);
    this.spawnBurstParticles(this.boss.x, this.boss.y, bossDef.wingColor, 65, 340, 'spark');
    this.spawnBurstParticles(this.boss.x, this.boss.y, '#ffffff', 30, 300, 'line');

    // Visual celebratory shards
    for (let i = 0; i < 18; i++) this.spawnShard('bit', this.boss.x, this.boss.y, 0);
    if (this.earned.core > 0) {
      for (let i = 0; i < 8; i++) this.spawnShard('core', this.boss.x, this.boss.y, 0);
    }
    if (this.earned.quantum > 0) {
      for (let i = 0; i < 6; i++) this.spawnShard('quantum', this.boss.x, this.boss.y, 0);
    }
    if (this.earned.omega > 0) {
      for (let i = 0; i < 6; i++) this.spawnShard('omega', this.boss.x, this.boss.y, 0);
    }

    this.safeAudio(() => audio.playVictory(isFinalBoss));
  }

  // ==================== SHARDS & EFFECTS ====================

  private spawnShard(currency: CurrencyType, x: number, y: number, value: number): void {
    let slot: ShardEntity | null = null;
    for (let i = 0; i < this.shards.length; i++) {
      const idx = (this.shardCursor + i) % this.shards.length;
      if (!this.shards[idx].active) {
        slot = this.shards[idx];
        this.shardCursor = (idx + 1) % this.shards.length;
        break;
      }
    }
    if (!slot) {
      slot = this.shards[this.shardCursor];
      this.shardCursor = (this.shardCursor + 1) % this.shards.length;
    }

    const angle = Math.random() * Math.PI * 2;
    const speed = 75 + Math.random() * 145;

    slot.active = true;
    slot.currency = currency;
    slot.x = x;
    slot.y = y;
    slot.vx = Math.cos(angle) * speed;
    slot.vy = Math.sin(angle) * speed;
    slot.value = value;
    slot.color = CURRENCY_COLORS[currency];
    slot.radius = currency === 'omega' ? 8 : currency === 'quantum' ? 7 : currency === 'core' ? 6 : 4.5;
    slot.life = 16;
    slot.magnetized = false;
  }

  private updateShards(dt: number, forceMagnetAll: boolean): void {
    const magnetR = forceMagnetAll ? 2000 : this.stats.magnetRadius;
    const magnetRSq = magnetR * magnetR;
    const pickupRadiusSq = 26 * 26;
    const pullForce = forceMagnetAll ? 1450 : this.stats.magnetForce;

    for (let i = 0; i < this.shards.length; i++) {
      const shard = this.shards[i];
      if (!shard.active) continue;

      shard.life -= dt;
      if (shard.life <= 0) {
        shard.active = false;
        continue;
      }

      const dx = this.cursorX - shard.x;
      const dy = this.cursorY - shard.y;
      const distSq = dx * dx + dy * dy;

      if (distSq <= pickupRadiusSq) {
        this.collectShard(shard);
        continue;
      }

      if (forceMagnetAll || shard.magnetized || (this.cursorActive && distSq <= magnetRSq)) {
        shard.magnetized = true;
        const dist = Math.sqrt(distSq);
        const speed = Math.max(
          220,
          pullForce * (1 + (1 - Math.min(1, dist / Math.max(1, magnetR))) * 0.65)
        );
        shard.vx = (dx / dist) * speed;
        shard.vy = (dy / dist) * speed;
      } else {
        const drag = Math.pow(0.05, dt);
        shard.vx *= drag;
        shard.vy *= drag;
      }

      shard.x = clamp(shard.x + shard.vx * dt, 8, ARENA_WIDTH - 8);
      shard.y = clamp(shard.y + shard.vy * dt, 8, ARENA_HEIGHT - 8);
    }
  }

  private collectShard(shard: ShardEntity): void {
    shard.active = false;
    if (shard.value > 0) {
      if (shard.currency === 'bit') {
        const comboBonus = 1 + this.combo * this.stats.shardValueComboBonus;
        this.earned.bit += shard.value * comboBonus;
      } else if (shard.currency === 'core') {
        this.earned.core += shard.value;
      } else if (shard.currency === 'quantum') {
        this.earned.quantum += shard.value;
      } else {
        this.earned.omega += shard.value;
      }
    }
    this.safeAudio(() => audio.playShardPickup(shard.currency));
  }

  private spawnBurstParticles(
    x: number,
    y: number,
    color: string,
    baseCount: number,
    maxSpeed: number,
    kind: ParticleEntity['kind']
  ): void {
    const densityScale = PARTICLE_DENSITY_SCALE[this.settings.particleDensity];
    const count = Math.max(1, Math.round(baseCount * densityScale));

    for (let k = 0; k < count; k++) {
      let slot = this.particles[this.particleCursor];
      if (slot.active) {
        for (let probe = 1; probe <= 6; probe++) {
          const alt = this.particles[(this.particleCursor + probe) % this.particles.length];
          if (!alt.active) {
            slot = alt;
            this.particleCursor = (this.particleCursor + probe) % this.particles.length;
            break;
          }
        }
      }
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;

      const angle = Math.random() * Math.PI * 2;
      const speed = (0.25 + Math.random() * 0.75) * maxSpeed;
      const maxLife = 0.22 + Math.random() * 0.3;

      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = Math.sin(angle) * speed;
      slot.size = kind === 'line' ? 2.4 + Math.random() * 2.2 : 2.0 + Math.random() * 2.6;
      slot.color = color;
      slot.life = maxLife;
      slot.maxLife = maxLife;
      slot.drag = 0.08;
      slot.kind = kind;
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale: number
  ): void {
    const slot = this.floatingTexts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % this.floatingTexts.length;

    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = -44 - Math.random() * 16;
    slot.text = text;
    slot.color = color;
    slot.life = 0.62;
    slot.maxLife = 0.62;
    slot.scale = scale;
  }

  private spawnBeam(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    width: number,
    maxLife: number,
    kind: BeamEffect['kind']
  ): void {
    const slot = this.beams[this.beamCursor];
    this.beamCursor = (this.beamCursor + 1) % this.beams.length;

    slot.active = true;
    slot.x1 = x1;
    slot.y1 = y1;
    slot.x2 = x2;
    slot.y2 = y2;
    slot.color = color;
    slot.width = width;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.kind = kind;

    if (kind === 'chain' && slot.jaggedPoints) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const nx = -dy / len;
      const ny = dx / len;
      const pts = slot.jaggedPoints;
      const count = pts.length;
      for (let i = 0; i < count; i++) {
        const t = (i + 1) / (count + 1);
        const jitter = (Math.random() - 0.5) * Math.min(28, len * 0.22);
        pts[i].x = x1 + dx * t + nx * jitter;
        pts[i].y = y1 + dy * t + ny * jitter;
      }
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    maxLife: number,
    kind: ShockwaveKind = 'standard'
  ): void {
    const slot = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % this.shockwaves.length;

    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = 8;
    slot.maxRadius = maxRadius;
    slot.color = color;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.kind = kind;
  }

  private updateEffects(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const damp = Math.pow(p.drag, dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.25, dt);
    }

    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i];
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) b.active = false;
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      sw.radius = 8 + (sw.maxRadius - 8) * eased;
    }
  }

  private finishRun(): void {
    if (!this.running || !this.sourceSave) return;
    this.running = false;

    // Auto-vacuum remaining loose shards on run finish so players never lose hard-earned drops!
    for (let i = 0; i < this.shards.length; i++) {
      const s = this.shards[i];
      if (s.active && s.value > 0) {
        this.collectShard(s);
      }
    }

    // Overclock Ascension Arena OMEGA payout & Boss-4-only tier progression
    let overclockTierAdvanced = false;
    let nextMaxOc = this.sourceSave.maxOverclockCleared;
    if (!this.isBossRun && this.overclockScale > 0 && this.stats.omegaDropUnlocked) {
      const baseArenaOmega =
        (4 + this.elitesDestroyed * 0.9 + this.maxWaveReached * 1.4) *
        Math.pow(1.35, this.overclockScale - 1);
      this.earned.omega += Math.max(1, Math.round(baseArenaOmega * this.stats.omegaGainMult));
    } else if (
      this.isBossRun &&
      this.bossDefeated &&
      this.activeBossId === 'mainframe' &&
      this.overclockScale > 0 &&
      this.overclockScale > nextMaxOc
    ) {
      nextMaxOc = this.overclockScale;
      overclockTierAdvanced = true;
    }

    const durationSec = Number(Math.max(0, this.elapsed).toFixed(2));
    const finalBit = this.earned.bit > 0 ? Math.max(1, Math.round(this.earned.bit)) : 0;
    const finalCore = Math.max(0, Math.round(this.earned.core));
    const finalQuantum = Math.max(0, Math.round(this.earned.quantum));
    const finalOmega = Math.max(0, Math.round(this.earned.omega));

    const earnedResources: Resources = {
      bit: finalBit,
      core: finalCore,
      quantum: finalQuantum,
      omega: finalOmega,
    };

    const prevBit = this.sourceSave.prevNormalRunBit;
    const growthPct =
      !this.isBossRun && prevBit > 0 && finalBit > 0
        ? Math.round(((finalBit - prevBit) / prevBit) * 100)
        : null;

    const runNumber = this.sourceSave.stats.totalRuns + 1;
    const killsPerSec =
      this.elapsed > 0.05 ? Number((this.nodesDestroyed / this.elapsed).toFixed(2)) : 0;

    const firstTimeBossClear =
      Boolean(this.activeBossId) &&
      this.bossDefeated &&
      !this.sourceSave.defeatedBosses.includes(this.activeBossId!);

    const prevBestTime = this.activeBossId
      ? this.sourceSave.bossBestTimes[this.activeBossId]
      : undefined;
    const isNewBossRecord =
      Boolean(this.activeBossId) &&
      this.bossDefeated &&
      durationSec > 0 &&
      (prevBestTime === undefined || durationSec < prevBestTime);

    const summary: RunSummary = {
      runNumber,
      isBossRun: this.isBossRun,
      bossId: this.activeBossId,
      bossDefeated: this.bossDefeated,
      firstTimeBossClear,
      isNewBossRecord,
      durationSec,
      earned: earnedResources,
      nodesDestroyed: this.nodesDestroyed,
      elitesDestroyed: this.elitesDestroyed,
      maxWaveReached: this.maxWaveReached,
      maxCombo: this.maxCombo,
      killsPerSec,
      peakDps: Math.round(this.peakDps),
      empCount: this.empCount,
      growthPct,
      overclockLevel: this.overclockScale,
      overclockTierAdvanced,
    };

    const nextBossBestTimes = { ...this.sourceSave.bossBestTimes };
    if (this.activeBossId && isNewBossRecord) {
      nextBossBestTimes[this.activeBossId] = durationSec;
    }

    const updatedSave: SaveState = {
      ...this.sourceSave,
      resources: {
        bit: this.sourceSave.resources.bit + finalBit,
        core: this.sourceSave.resources.core + finalCore,
        quantum: this.sourceSave.resources.quantum + finalQuantum,
        omega: this.sourceSave.resources.omega + finalOmega,
      },
      skillLevels: { ...this.sourceSave.skillLevels },
      defeatedBosses: [...this.sourceSave.defeatedBosses],
      bossBestTimes: nextBossBestTimes,
      unlockedAchievements: [...this.sourceSave.unlockedAchievements],
      stats: {
        ...this.sourceSave.stats,
        totalPlayTimeSec: this.sourceSave.stats.totalPlayTimeSec + durationSec,
        totalRuns: runNumber,
        totalNodesDestroyed: this.sourceSave.stats.totalNodesDestroyed + this.nodesDestroyed,
        totalElitesDestroyed: this.sourceSave.stats.totalElitesDestroyed + this.elitesDestroyed,
        totalBossStaggers: this.sourceSave.stats.totalBossStaggers + this.bossStaggersThisRun,
        totalBitEarned: this.sourceSave.stats.totalBitEarned + finalBit,
        totalCoreEarned: this.sourceSave.stats.totalCoreEarned + finalCore,
        totalQuantumEarned: this.sourceSave.stats.totalQuantumEarned + finalQuantum,
        totalOmegaEarned: this.sourceSave.stats.totalOmegaEarned + finalOmega,
        bestCombo: Math.max(this.sourceSave.stats.bestCombo, this.maxCombo),
        bestRunBit: Math.max(this.sourceSave.stats.bestRunBit, finalBit),
        bestDps: Math.max(this.sourceSave.stats.bestDps, Math.round(this.peakDps)),
        totalEmpUsed: this.sourceSave.stats.totalEmpUsed + this.empCount,
      },
      lastRun: summary,
      prevNormalRunBit:
        !this.isBossRun && finalBit > 0 ? finalBit : this.sourceSave.prevNormalRunBit,
      maxOverclockCleared: nextMaxOc,
      autopilotEnabled: this.autopilotEnabled,
      settings: { ...this.settings },
    };

    let firstTimeMainframeClear = false;
    if (this.bossDefeated && this.activeBossId) {
      if (!updatedSave.defeatedBosses.includes(this.activeBossId)) {
        updatedSave.defeatedBosses.push(this.activeBossId);
      }
      if (this.activeBossId === 'mainframe' && updatedSave.stats.clearTimeSec === null) {
        updatedSave.stats.clearTimeSec = updatedSave.stats.totalPlayTimeSec;
        updatedSave.autopilotEnabled = true; // Auto-enable Autopilot showcase upon Victory!
        firstTimeMainframeClear = true;
      }
    }

    const newlyUnlockedAchievements = evaluateAchievements(updatedSave);
    persistSave(updatedSave);
    this.emitHudSnapshot();

    this.callbacks.onRunEnd({
      summary,
      updatedSave,
      newlyUnlockedAchievements,
      firstTimeMainframeClear,
    });
  }
}
