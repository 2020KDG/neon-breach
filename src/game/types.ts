export type CurrencyType = 'bit' | 'core' | 'quantum' | 'omega';

export interface Resources {
  bit: number;
  core: number;
  quantum: number;
  omega: number;
}

export type WingId =
  | 'core'
  | 'offense'
  | 'economy'
  | 'stability'
  | 'automation'
  | 'protocol'
  | 'endgame';

export type BossId = 'sentinel' | 'nexus' | 'warden' | 'mainframe';

export type EnemyType =
  | 'DATA_NODE'
  | 'SWARM_CLUSTER'
  | 'FIREWALL_BLOCK'
  | 'DRAIN_SENTRY'
  | 'DATA_VAULT'
  | 'QUANTUM_PRISM';

export type ScreenMode = 'TITLE' | 'ARENA' | 'SUMMARY' | 'TREE' | 'VICTORY';

export type GlowQuality = 'high' | 'medium' | 'low';
export type ParticleDensity = 'high' | 'medium' | 'low';
export type VfxIntensity = 'full' | 'balanced' | 'minimal';
export type GameSpeed = 1 | 2 | 4;
export type BgmTheme = 'tree' | 'arena' | 'boss' | 'none';
export type ShockwaveKind = 'standard' | 'emp' | 'supernova' | 'implosion';

export type SkillIconId =
  | 'kernel'
  | 'blade'
  | 'radius'
  | 'hertz'
  | 'crit'
  | 'laser'
  | 'pierce'
  | 'crit_x'
  | 'prism_split'
  | 'overvolt'
  | 'boss_hunter'
  | 'railgun'
  | 'execute'
  | 'super_crit'
  | 'quantum_edge'
  | 'singularity'
  | 'rail_max'
  | 'prism_nova'
  | 'overdrive_zero'
  | 'bit_chip'
  | 'magnet'
  | 'density'
  | 'combo'
  | 'vault'
  | 'compress'
  | 'refinery'
  | 'synth_convert'
  | 'bounty'
  | 'wave_accel'
  | 'quantum_sieve'
  | 'ledger'
  | 'timer'
  | 'emp'
  | 'shield'
  | 'dynamo'
  | 'siphon'
  | 'overdrive'
  | 'vortex'
  | 'battery'
  | 'echo_nova'
  | 'fever'
  | 'auto_emp'
  | 'supernova'
  | 'chain'
  | 'blast'
  | 'drone'
  | 'orbital'
  | 'ricochet'
  | 'rift'
  | 'barrage'
  | 'mirror'
  | 'sector'
  | 'boss_skull'
  | 'clock'
  | 'crown_omega'
  | 'ai_bot';

export interface Settings {
  sfxVolume: number; // 0..1
  bgmVolume: number; // 0..1
  sfxMuted: boolean;
  bgmMuted: boolean;
  shakeEnabled: boolean;
  shakeIntensity: number; // 0..1
  glowQuality: GlowQuality;
  particleDensity: ParticleDensity;
  vfxIntensity: VfxIntensity;
  bossClarityMode: boolean;
  showDamageNumbers: boolean;
  autoShowSummary: boolean;
  gameSpeed: GameSpeed;
}

export interface RailgunCharge {
  active: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  timer: number;
  maxTimer: number;
  color: string;
  width: number;
}

export interface ShockwaveEffect {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  kind: ShockwaveKind;
}

export interface RicochetShard {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  bouncesLeft: number;
  lastHitId: number;
  color: string;
  life: number;
  trailX: Float64Array;
  trailY: Float64Array;
  trailCount: number;
}

export interface ArenaHudSnapshot {
  timeRemaining: number;
  maxTime: number;
  elapsed: number;
  earned: Resources;
  combo: number;
  maxCombo: number;
  feverTier: number; // 0..3
  currentWave: number; // 1..5
  waveProgress: number; // 0..1
  empCharge: number;
  empReady: boolean;
  overdriveRemaining: number;
  currentDps: number;
  peakDps: number;
  nodesDestroyed: number;
  elitesDestroyed: number;
  autopilotUnlocked: boolean;
  autopilotEnabled: boolean;
  cursorInHazard: boolean;
  overclockLevel: number;
  gameSpeed: GameSpeed;
  boss: {
    id: BossId;
    name: string;
    hp: number;
    maxHp: number;
    currentPhase: number;
    phases: number;
    shieldsRemaining: number;
    shieldSegments: number;
    staggerRemaining: number;
    barrierActive: boolean;
    isRepeatChallenge: boolean;
    color: string;
  } | null;
}

export interface RunSummary {
  runNumber: number;
  isBossRun: boolean;
  bossId?: BossId;
  bossDefeated: boolean;
  firstTimeBossClear: boolean;
  isNewBossRecord: boolean;
  durationSec: number;
  earned: Resources;
  nodesDestroyed: number;
  elitesDestroyed: number;
  maxWaveReached: number;
  maxCombo: number;
  killsPerSec: number;
  peakDps: number;
  empCount: number;
  growthPct: number | null; // compared to previous normal run BIT earned
  overclockLevel: number;
  overclockTierAdvanced: boolean;
}

export interface LifetimeStats {
  totalPlayTimeSec: number;
  totalRuns: number;
  totalNodesDestroyed: number;
  totalElitesDestroyed: number;
  totalBossStaggers: number;
  totalBitEarned: number;
  totalCoreEarned: number;
  totalQuantumEarned: number;
  totalOmegaEarned: number;
  bestCombo: number;
  bestRunBit: number;
  bestDps: number;
  totalEmpUsed: number;
  clearTimeSec: number | null;
}

export interface SaveState {
  version: number;
  resources: Resources;
  skillLevels: Record<string, number>;
  defeatedBosses: BossId[];
  bossBestTimes: Partial<Record<BossId, number>>;
  unlockedAchievements: string[];
  stats: LifetimeStats;
  lastRun: RunSummary | null;
  prevNormalRunBit: number;
  endlessOverclockLevel: number;
  maxOverclockCleared: number;
  autopilotEnabled: boolean;
  autoLoopEnabled: boolean;
  settings: Settings;
}

export interface SkillNodeDef {
  id: string;
  name: string;
  engTag: string;
  wing: WingId;
  description: string;
  effectSummary: (level: number, maxLevel: number) => string;
  x: number;
  y: number;
  requires: string[];
  requiredBoss?: BossId;
  currency: CurrencyType;
  maxLevel: number;
  baseCost: number;
  costGrowth: number;
  icon: SkillIconId;
  tier: 1 | 2 | 3 | 4 | 5;
}

export interface ComputedStats {
  // Offense
  auraDamage: number;
  auraRadius: number;
  auraTickRate: number; // ticks per second
  critChance: number; // 0..1
  critMultiplier: number;
  superCritChance: number; // 0..1
  superCritMultiplier: number;
  laserCount: number;
  laserDamage: number; // multiplier of auraDamage
  laserRange: number;
  laserRate: number; // shots per second
  armorShred: number; // 0..0.95 reduction bypass
  bossDamageMult: number;
  pylonDamageMult: number;
  staggerDamageBonus: number; // extra multiplier during boss stagger (base 2.2)
  staggerDurationSec: number; // base 6.5s
  globalDamageMult: number;

  // Act 2–4 Active Weapons & Mechanics
  railgunLevel: number; // 0 = locked
  railgunCooldownSec: number;
  railgunDamageMult: number;
  railgunWidth: number;
  eliteExecuteThreshold: number; // 0..0.32 HP ratio instant execute on Elites/Pylons/Firewalls
  ricochetCount: number; // 0 = locked, shards fired on kill
  ricochetBounces: number;
  ricochetDamageMult: number;
  prismNovaLevel: number; // secondary chain/nova on railgun & ricochet hits
  singularityRiftLevel: number; // 0 = locked
  singularityRiftCooldownSec: number;
  singularityRiftDamageMult: number;
  orbitalBarrageLevel: number; // 0 = locked
  orbitalBarrageCooldownSec: number;
  orbitalBarrageDamageMult: number;
  hyperFeverLevel: number; // 0 = locked (combo 50/100/200 prism fever)
  quantumMirrorCount: number; // 0..3 autonomous glowing mirror cursors
  supernovaCoreLevel: number; // 0 = locked (arena-wide prismatic shockwave)

  // Economy
  bitGainMult: number;
  coreDropUnlocked: boolean;
  coreGainMult: number;
  quantumDropUnlocked: boolean;
  quantumGainMult: number;
  omegaDropUnlocked: boolean;
  omegaGainMult: number;
  eliteBountyMult: number;
  waveAccelMult: number;
  spawnRateMult: number;
  maxNodesCap: number;
  magnetRadius: number;
  magnetForce: number;
  shardValueComboBonus: number; // per combo stack
  rareNodeChance: number;
  bitToCoreUnlocked: boolean;
  coreToQuantumUnlocked: boolean;
  converterEfficiency: number;

  // Stability & EMP
  runDurationSec: number;
  drainResistance: number; // 0..0.85
  hazardMitigation: number; // 0..0.75 reduction of boss hazard beam/zone drain
  killTimeRefundSec: number;
  empUnlocked: boolean;
  empDamageMult: number;
  empRadius: number;
  empChargePerHit: number;
  empChargePerKill: number;
  empBlackHole: boolean;
  empDoubleNova: boolean;
  empAutoTrigger: boolean;
  overdriveDuration: number;

  // Automation & Swarm
  chainCount: number;
  chainDamageMult: number;
  chainRange: number;
  deathExplosionChance: number;
  deathExplosionMult: number;
  deathExplosionRadius: number;
  droneCount: number;
  droneDamageMult: number;
  droneSpeed: number;
  orbitalLaserLevel: number;

  // Protocol, Unlocks & Endgame
  sectorTier: 1 | 2 | 3 | 4;
  comboDecaySec: number;
  startingCombo: number;
  unlockedBosses: BossId[];
  overclockProtocolLevel: number;
  autopilotUnlocked: boolean;
  autopilotSpeedMult: number;
  prismVfxLevel: number; // scales visual firework/rainbow spectacle
}

export interface BossDef {
  id: BossId;
  name: string;
  subtitle: string;
  wingColor: string;
  unlockSkillId: string;
  maxHp: number;
  timeLimitSec: number;
  phases: number;
  shieldSegments: number; // orbiting Shield Pylons per phase
  pylonHpRatio: number; // each pylon HP = boss.maxHp * pylonHpRatio
  drainPerSec: number;
  reward: Resources; // First-clear 100% milestone reward (repeat clears pay 5% trophy)
  unlockNote: string;
  patternSummary: string;
  recommendedDpsLabel: string;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  bonusText: string;
  category: 'combat' | 'economy' | 'boss' | 'tree';
  check: (save: SaveState) => boolean;
  progress: (save: SaveState) => { current: number; target: number };
  bonus: {
    damageMult?: number;
    bitMult?: number;
    coreMult?: number;
    quantumMult?: number;
    omegaMult?: number;
    durationBonusSec?: number;
    critChance?: number;
  };
}

export interface ToastMessage {
  id: string;
  title: string;
  subtitle: string;
  tone: 'cyan' | 'amber' | 'violet' | 'green' | 'crimson' | 'omega';
}
