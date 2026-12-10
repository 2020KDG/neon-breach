import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, evaluateAchievements } from './achievements';
import { BOSSES, BOSS_ORDER, BOSS_PYLON_DAMAGE_REDUCTION } from './bosses';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BASE_NODE_BIT,
  BASE_NODE_HP,
  BASE_SPAWN_INTERVAL_SEC,
  BreachEngine,
  CONVERTER_BASE_COSTS,
  ENEMY_CONFIGS,
  SECTOR_CONFIGS,
  WAVE_HP_MULT,
  WAVE_REWARD_MULT,
  WAVE_SPAWN_MULT,
  getBitToCoreCost,
  getCoreToQuantumCost,
} from './engine';
import {
  SAVE_CODE_PREFIX,
  SAVE_VERSION,
  createInitialSave,
  exportSaveCode,
  importSaveCode,
} from './save';
import {
  SKILL_MAP,
  SKILL_NODES,
  computeStats,
  getSkillCost,
  isNodeUnlockable,
} from './skills';
import { BossId, EnemyType, RunSummary, SaveState } from './types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

describe('NEON BREACH v2.0 — Skill Tree Integrity & Geometry', () => {
  it('has exactly 83 unique nodes matching SKILL_MAP', () => {
    expect(SKILL_NODES).toHaveLength(83);
    const ids = new Set(SKILL_NODES.map((n) => n.id));
    expect(ids.size).toBe(83);
    expect(Object.keys(SKILL_MAP)).toHaveLength(83);
    for (const node of SKILL_NODES) {
      expect(SKILL_MAP[node.id]).toBe(node);
    }
  });

  it('forms a valid DAG with all requirements existing and all 83 nodes reachable from root_breach', () => {
    expect(SKILL_MAP['root_breach']).toBeDefined();
    expect(SKILL_MAP['root_breach'].requires).toEqual([]);

    const children = new Map<string, string[]>();
    for (const node of SKILL_NODES) {
      children.set(node.id, []);
    }

    for (const node of SKILL_NODES) {
      for (const req of node.requires) {
        expect(SKILL_MAP[req], `missing parent ${req} for ${node.id}`).toBeDefined();
        children.get(req)!.push(node.id);
      }
    }

    // Cycle detection (3-color DFS)
    const state = new Map<string, 0 | 1 | 2>();
    for (const node of SKILL_NODES) state.set(node.id, 0);

    const hasCycle = (id: string): boolean => {
      state.set(id, 1);
      for (const next of children.get(id) ?? []) {
        const s = state.get(next);
        if (s === 1) return true;
        if (s === 0 && hasCycle(next)) return true;
      }
      state.set(id, 2);
      return false;
    };

    for (const node of SKILL_NODES) {
      if (state.get(node.id) === 0) {
        expect(hasCycle(node.id)).toBe(false);
      }
    }

    // Reachability from root_breach
    const visited = new Set<string>(['root_breach']);
    const queue = ['root_breach'];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const next of children.get(cur) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    expect(visited.size).toBe(83);
  });

  it('has zero coordinate overlaps (all pairwise distances >= 95px)', () => {
    let minDistance = Infinity;
    let closestPair = '';
    for (let i = 0; i < SKILL_NODES.length; i++) {
      for (let j = i + 1; j < SKILL_NODES.length; j++) {
        const a = SKILL_NODES[i];
        const b = SKILL_NODES[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < minDistance) {
          minDistance = dist;
          closestPair = `${a.id} <-> ${b.id}`;
        }
      }
    }
    expect(minDistance, `closest pair ${closestPair}`).toBeGreaterThanOrEqual(95);
  });

  it('getSkillCost returns finite positive integers below maxLevel and Infinity at/above maxLevel', () => {
    for (const node of SKILL_NODES) {
      for (let lv = 0; lv < node.maxLevel; lv++) {
        const cost = getSkillCost(node, lv);
        expect(Number.isFinite(cost)).toBe(true);
        expect(Number.isInteger(cost)).toBe(true);
        expect(cost).toBeGreaterThan(0);
      }
      expect(getSkillCost(node, node.maxLevel)).toBe(Infinity);
      expect(getSkillCost(node, node.maxLevel + 1)).toBe(Infinity);
    }
  });

  it('computeStats handles initial, partial, maxed, and endless Overclock saves without NaN or Infinity', () => {
    const assertFiniteStats = (stats: ReturnType<typeof computeStats>) => {
      for (const [key, val] of Object.entries(stats)) {
        if (typeof val === 'number') {
          expect(Number.isFinite(val), `stat ${key} should be finite`).toBe(true);
          expect(Number.isNaN(val), `stat ${key} should not be NaN`).toBe(false);
        }
      }
    };

    const init = createInitialSave();
    const initStats = computeStats(init.skillLevels, init.defeatedBosses, init.unlockedAchievements, 0);
    assertFiniteStats(initStats);
    expect(initStats.runDurationSec).toBe(18);
    expect(initStats.sectorTier).toBe(1);
    expect(initStats.autopilotUnlocked).toBe(false);

    const maxedLevels = Object.fromEntries(SKILL_NODES.map((n) => [n.id, n.maxLevel]));
    const allAchIds = ACHIEVEMENTS.map((a) => a.id);
    const maxedStats = computeStats(maxedLevels, [...BOSS_ORDER], allAchIds, 0);
    assertFiniteStats(maxedStats);
    expect(maxedStats.runDurationSec).toBeGreaterThanOrEqual(65);
    expect(maxedStats.sectorTier).toBe(4);
    expect(maxedStats.autopilotUnlocked).toBe(true);
    expect(maxedStats.railgunLevel).toBeGreaterThan(0);
    expect(maxedStats.ricochetCount).toBeGreaterThan(0);
    expect(maxedStats.singularityRiftLevel).toBeGreaterThan(0);
    expect(maxedStats.orbitalBarrageLevel).toBeGreaterThan(0);
    expect(maxedStats.quantumMirrorCount).toBeGreaterThan(0);
    expect(maxedStats.supernovaCoreLevel).toBeGreaterThan(0);

    const ocStats = computeStats(maxedLevels, [...BOSS_ORDER], allAchIds, 10);
    assertFiniteStats(ocStats);
    expect(ocStats.overclockProtocolLevel).toBe(10);
  });
});

describe('NEON BREACH v3.0 — NB3 Save Export/Import & Achievements', () => {
  it('round-trips a rich SaveState with NB3: prefix and rejects v1 NB1: codes', () => {
    const rich: SaveState = {
      version: SAVE_VERSION,
      resources: { bit: 1234567, core: 4321, quantum: 98, omega: 42 },
      skillLevels: {
        root_breach: 5,
        off_pulse_amp: 8,
        off_railgun: 3,
        omega_power: 4,
      },
      defeatedBosses: ['sentinel', 'nexus', 'warden', 'mainframe'],
      bossBestTimes: { sentinel: 22.4, mainframe: 49.1 },
      unlockedAchievements: ['ach_first_breach', 'ach_boss_1', 'ach_oc_5'],
      stats: {
        totalPlayTimeSec: 7242.5,
        totalRuns: 112,
        totalNodesDestroyed: 19123,
        totalElitesDestroyed: 145,
        totalBossStaggers: 12,
        totalBitEarned: 9876543,
        totalCoreEarned: 5500,
        totalQuantumEarned: 1200,
        totalOmegaEarned: 88,
        bestCombo: 288,
        bestRunBit: 450000,
        bestDps: 95_000_000,
        totalEmpUsed: 84,
        clearTimeSec: 6950,
      },
      lastRun: {
        runNumber: 112,
        isBossRun: true,
        bossId: 'mainframe',
        bossDefeated: true,
        firstTimeBossClear: true,
        isNewBossRecord: true,
        durationSec: 49.1,
        earned: { bit: 1_200_000_000, core: 80000, quantum: 4500, omega: 25 },
        nodesDestroyed: 35,
        elitesDestroyed: 0,
        maxWaveReached: 1,
        maxCombo: 95,
        killsPerSec: 0.71,
        peakDps: 95_000_000,
        empCount: 4,
        growthPct: null,
        overclockLevel: 0,
        overclockTierAdvanced: false,
      },
      prevNormalRunBit: 185000,
      endlessOverclockLevel: 5,
      maxOverclockCleared: 5,
      autopilotEnabled: true,
      autoLoopEnabled: false,
      settings: {
        sfxVolume: 0.45,
        bgmVolume: 0.65,
        sfxMuted: false,
        bgmMuted: true,
        shakeEnabled: false,
        shakeIntensity: 0.35,
        glowQuality: 'medium',
        particleDensity: 'low',
        vfxIntensity: 'balanced',
        bossClarityMode: true,
        showDamageNumbers: false,
        autoShowSummary: false,
        gameSpeed: 2,
      },
    };

    const code = exportSaveCode(rich);
    expect(code.startsWith(SAVE_CODE_PREFIX)).toBe(true);

    const parsed = importSaveCode(code);
    expect(parsed).toEqual(rich);

    // Reject v1 NB1: save cleanly
    expect(importSaveCode('NB1:' + btoa(JSON.stringify({ version: 1, resources: { bit: 10 }, skillLevels: {} })))).toBeNull();
    expect(SAVE_CODE_PREFIX).toBe('NB3:');
  });

  it('rejects invalid/corrupted codes and clamps negative resources', () => {
    expect(importSaveCode('')).toBeNull();
    expect(importSaveCode('not-a-valid-save-code')).toBeNull();
    expect(importSaveCode('NB3:!!!invalid_base64!!!')).toBeNull();
    expect(importSaveCode('NB2:!!!invalid_base64!!!')).toBeNull();

    const negativeRes = createInitialSave();
    negativeRes.resources = { bit: -500, core: -25, quantum: -3, omega: -9 };
    const code = exportSaveCode(negativeRes);
    const imported = importSaveCode(code);
    expect(imported).not.toBeNull();
    expect(imported!.resources).toEqual({ bit: 0, core: 0, quantum: 0, omega: 0 });
  });

  it('evaluates all 22 achievements cleanly without duplicates', () => {
    expect(ACHIEVEMENTS).toHaveLength(22);

    const save = createInitialSave();
    expect(evaluateAchievements(save)).toEqual([]);

    save.stats.totalRuns = 120;
    save.stats.totalNodesDestroyed = 20000;
    save.stats.totalElitesDestroyed = 80;
    save.stats.totalBossStaggers = 10;
    save.stats.bestCombo = 280;
    save.stats.totalEmpUsed = 25;
    save.stats.totalBitEarned = 20_000_000;
    save.stats.totalCoreEarned = 1000;
    save.stats.totalQuantumEarned = 500;
    save.maxOverclockCleared = 6;
    save.defeatedBosses = [...BOSS_ORDER];

    for (let i = 0; i < 48; i++) {
      const node = SKILL_NODES[i];
      save.skillLevels[node.id] = i < 14 ? node.maxLevel : 1;
    }

    const unlocked = evaluateAchievements(save);
    expect(unlocked).toHaveLength(22);
    expect(save.unlockedAchievements).toHaveLength(22);
    expect(evaluateAchievements(save)).toEqual([]);
  });
});

// ==================== 2-HOUR PROGRESSION BALANCE SIMULATOR (STRICT 1-TIME BOSS) ====================

interface SimOutcome {
  bossDefeatMinutes: Record<BossId, number>;
  bossFightDurationSec: Record<BossId, number>;
  totalRuns: number;
  clearStats: ReturnType<typeof computeStats>;
}

function computeCritExpected(stats: ReturnType<typeof computeStats>): number {
  return (
    1 +
    stats.critChance *
      (stats.critMultiplier * (1 + stats.superCritChance * (stats.superCritMultiplier - 1)) - 1)
  );
}

function estimateCombatModel(save: SaveState) {
  const stats = computeStats(save.skillLevels, save.defeatedBosses, save.unlockedAchievements, 0);
  const sectorCfg = SECTOR_CONFIGS[stats.sectorTier];
  const critExpected = computeCritExpected(stats);
  const cascadeCore = (save.skillLevels['aut_cascade_core'] ?? 0) > 0;
  const cascadeCritExpected = cascadeCore ? critExpected : 1;
  const orbitalTwinLv = save.skillLevels['aut_orbital_twin'] ?? 0;
  const orbitalBeamCount = stats.orbitalLaserLevel > 0 ? (orbitalTwinLv > 0 ? 2 : 1) : 0;
  const orbitalTwinMult = orbitalTwinLv > 0 ? Math.pow(1.85, orbitalTwinLv) * 0.55 : 1;

  // Average wave multipliers across a full Wave 1 -> Wave 5 run
  const avgWaveHp =
    (WAVE_HP_MULT[0] + WAVE_HP_MULT[1] + WAVE_HP_MULT[2] + WAVE_HP_MULT[3] + WAVE_HP_MULT[4]) / 5;
  const avgWaveReward =
    (WAVE_REWARD_MULT[0] +
      WAVE_REWARD_MULT[1] +
      WAVE_REWARD_MULT[2] +
      WAVE_REWARD_MULT[3] +
      WAVE_REWARD_MULT[4]) /
    5;
  const avgWaveSpawn =
    (WAVE_SPAWN_MULT[0] +
      WAVE_SPAWN_MULT[1] +
      WAVE_SPAWN_MULT[2] +
      WAVE_SPAWN_MULT[3] +
      WAVE_SPAWN_MULT[4]) /
    5;

  const avgEliteRate = Math.min(0.45, sectorCfg.eliteBaseChance * 1.45 * stats.waveAccelMult);
  const eliteHpFactor = 1 + avgEliteRate * (3.5 - 1);
  const eliteRewardFactor = 1 + avgEliteRate * (3.2 * stats.eliteBountyMult - 1);

  const rare = stats.rareNodeChance;
  const pPrism = stats.quantumDropUnlocked || stats.sectorTier >= 3 ? rare * 0.5 : 0;
  const pVault = stats.quantumDropUnlocked || stats.sectorTier >= 3 ? rare * 0.5 : rare;
  const pData = (1 - rare) * 0.44;
  const pSwarmSpawn = (1 - rare) * 0.28; // avg 4.0 nodes
  const pFirewall = (1 - rare) * 0.17;
  const pSentry = (1 - rare) * 0.11;

  const nodesPerSpawn = 1 + pSwarmSpawn * 3.0;
  const weights: Array<{ type: EnemyType; weight: number }> = [
    { type: 'DATA_NODE', weight: pData / nodesPerSpawn },
    { type: 'SWARM_CLUSTER', weight: (pSwarmSpawn * 4.0) / nodesPerSpawn },
    { type: 'FIREWALL_BLOCK', weight: pFirewall / nodesPerSpawn },
    { type: 'DRAIN_SENTRY', weight: pSentry / nodesPerSpawn },
    { type: 'DATA_VAULT', weight: pVault / nodesPerSpawn },
    { type: 'QUANTUM_PRISM', weight: pPrism / nodesPerSpawn },
  ];

  let avgEffectiveHp = 0;
  let avgBitPerNode = 0;
  let avgCorePerNode = 0;
  let avgQuantumPerNode = 0;
  let sentryWeight = 0;

  for (const { type, weight } of weights) {
    if (weight <= 0) continue;
    const cfg = ENEMY_CONFIGS[type];
    const rawArmor = Math.min(0.85, cfg.armor * sectorCfg.armorScale);
    const effArmor = clamp(rawArmor * (1 - stats.armorShred), 0, 0.95);
    const execReduction =
      type === 'FIREWALL_BLOCK' || type === 'QUANTUM_PRISM' ? 1 - stats.eliteExecuteThreshold : 1;
    const hpScale = type === 'SWARM_CLUSTER' ? avgWaveHp : avgWaveHp * eliteHpFactor;
    const rwScale = type === 'SWARM_CLUSTER' ? avgWaveReward : avgWaveReward * eliteRewardFactor;

    const effHp = ((BASE_NODE_HP * sectorCfg.hpMult * cfg.hpMult * hpScale) / (1 - effArmor)) * execReduction;
    avgEffectiveHp += weight * effHp;

    const bitVal = BASE_NODE_BIT * sectorCfg.bitMult * cfg.bitMult * rwScale * stats.bitGainMult;
    const coreVal =
      stats.coreDropUnlocked && sectorCfg.coreChance > 0
        ? sectorCfg.coreChance * cfg.coreMult * rwScale * stats.coreGainMult
        : 0;
    const quantumVal =
      stats.quantumDropUnlocked && sectorCfg.quantumChance > 0
        ? sectorCfg.quantumChance * cfg.quantumMult * rwScale * stats.quantumGainMult
        : 0;

    avgBitPerNode += weight * bitVal;
    avgCorePerNode += weight * coreVal;
    avgQuantumPerNode += weight * quantumVal;
    if (type === 'DRAIN_SENTRY') sentryWeight = weight;
  }

  const spawnEventsPerSec = (stats.spawnRateMult * avgWaveSpawn) / BASE_SPAWN_INTERVAL_SEC;
  const maxSpawnNodesPerSec = spawnEventsPerSec * nodesPerSpawn;
  const arenaArea = ARENA_WIDTH * ARENA_HEIGHT;

  let activeNodes = Math.min(stats.maxNodesCap, Math.max(5, maxSpawnNodesPerSec * 1.4));
  let killsPerSec = 1;
  let empFreq = 0;
  let overdriveMult = 1;

  for (let iter = 0; iter < 6; iter++) {
    const auraCount = 1 + stats.quantumMirrorCount * 0.72;
    const auraTargets = Math.min(
      activeNodes,
      (1 + Math.max(0, activeNodes - 1) * ((Math.PI * stats.auraRadius * stats.auraRadius) / arenaArea) * 1.2) *
        auraCount
    );
    const laserHitsPerSec = stats.laserCount > 0 ? Math.min(activeNodes, stats.laserCount) * stats.laserRate : 0;
    const droneHitsPerSec = stats.droneCount * 2.2;

    const hitRateForEmp = stats.auraTickRate * auraTargets + laserHitsPerSec + droneHitsPerSec;
    const empChargePerSec =
      hitRateForEmp * stats.empChargePerHit + killsPerSec * stats.empChargePerKill;

    empFreq =
      stats.empUnlocked && empChargePerSec > 0
        ? 1 / (100 / empChargePerSec + (stats.empAutoTrigger ? 0 : 0.35))
        : 0;
    const overdriveUptime = Math.min(0.95, empFreq * stats.overdriveDuration);
    const feverTierEst = stats.hyperFeverLevel > 0 ? (killsPerSec * 15 >= 100 ? 2 : 1) : 0;
    const feverMult = (1 + feverTierEst * 0.12) * (1 + feverTierEst * stats.hyperFeverLevel * 0.14);
    overdriveMult = (1 + overdriveUptime * (1.55 * 1.35 - 1)) * feverMult;

    const auraDps = stats.auraDamage * stats.auraTickRate * auraTargets * critExpected * overdriveMult;
    const laserDps = stats.laserDamage * stats.auraDamage * laserHitsPerSec * critExpected * overdriveMult;
    const droneDps = stats.droneDamageMult * stats.auraDamage * droneHitsPerSec * critExpected * overdriveMult;

    const chainSourcesPerSec = stats.auraTickRate * auraTargets + laserHitsPerSec;
    const chainTargetsAvg = Math.min(stats.chainCount, Math.max(0, activeNodes - 1) * 0.7);
    const chainDps =
      chainSourcesPerSec *
      chainTargetsAvg *
      (stats.auraDamage * stats.chainDamageMult) *
      cascadeCritExpected *
      overdriveMult;

    const orbitalDmg = stats.auraDamage * (0.9 + stats.orbitalLaserLevel * 0.45) * orbitalTwinMult;
    const beamHalfWidth = 10 + stats.orbitalLaserLevel * 1.5;
    const orbitalCoveragePerBeam = (780 * 2 * (15 + beamHalfWidth)) / arenaArea;
    const orbitalDps =
      orbitalBeamCount * 6.0 * activeNodes * orbitalCoveragePerBeam * orbitalDmg * critExpected * overdriveMult;

    const empHitNodes = Math.min(
      activeNodes,
      1 + Math.max(0, activeNodes - 1) * ((Math.PI * stats.empRadius * stats.empRadius) / arenaArea) * 1.15
    );
    const empDps =
      empFreq *
      empHitNodes *
      stats.auraDamage *
      stats.empDamageMult *
      (stats.empDoubleNova ? 1.7 * 1.55 : 1.0) *
      critExpected;

    const blastHitNodes =
      Math.max(0, activeNodes - 1) *
      ((Math.PI * stats.deathExplosionRadius * stats.deathExplosionRadius) / arenaArea) *
      1.35;
    const blastDps =
      killsPerSec *
      stats.deathExplosionChance *
      blastHitNodes *
      (stats.auraDamage * stats.deathExplosionMult) *
      cascadeCritExpected;

    // New Act 2-4 active weapons DPS
    const railgunDps =
      stats.railgunLevel > 0
        ? (1 / stats.railgunCooldownSec) *
          Math.min(activeNodes, 4.5) *
          stats.auraDamage *
          stats.railgunDamageMult *
          critExpected *
          overdriveMult
        : 0;
    const ricochetDps =
      stats.ricochetCount > 0
        ? killsPerSec *
          stats.ricochetCount *
          stats.ricochetBounces *
          0.55 *
          stats.auraDamage *
          stats.ricochetDamageMult *
          critExpected
        : 0;
    const riftDps =
      stats.singularityRiftLevel > 0
        ? (1 / stats.singularityRiftCooldownSec) *
          Math.min(activeNodes, 5) *
          stats.auraDamage *
          stats.singularityRiftDamageMult *
          1.8 *
          critExpected
        : 0;
    const barrageDps =
      stats.orbitalBarrageLevel > 0
        ? (1 / stats.orbitalBarrageCooldownSec) *
          (1 + Math.floor(stats.orbitalBarrageLevel / 2)) *
          Math.min(activeNodes, 3.5) *
          stats.auraDamage *
          stats.orbitalBarrageDamageMult *
          critExpected
        : 0;
    const supernovaDps =
      stats.supernovaCoreLevel > 0
        ? (empFreq + killsPerSec / 35) *
          activeNodes *
          stats.auraDamage *
          (8 + stats.supernovaCoreLevel * 6) *
          critExpected
        : 0;

    const totalNormalDps =
      auraDps +
      laserDps +
      droneDps +
      chainDps +
      orbitalDps +
      empDps +
      blastDps +
      railgunDps +
      ricochetDps +
      riftDps +
      barrageDps +
      supernovaDps;
    const dpsKillCap = totalNormalDps / Math.max(1, avgEffectiveHp);
    const rawKillRate = Math.min(maxSpawnNodesPerSec, dpsKillCap);
    killsPerSec = Math.max(0.15, rawKillRate);

    const avgNodeLifetime = avgEffectiveHp / Math.max(1, totalNormalDps / Math.max(1, auraTargets));
    activeNodes = clamp(
      maxSpawnNodesPerSec * Math.min(avgNodeLifetime, 8) +
        (dpsKillCap < maxSpawnNodesPerSec ? stats.maxNodesCap * 0.35 : 0),
      2,
      stats.maxNodesCap
    );
  }

  const avgActiveSentries = activeNodes * sentryWeight;
  const avgSentryDrainPerSec = avgActiveSentries * 0.45 * (1 - stats.drainResistance);
  const drainClockRate = 1 + avgSentryDrainPerSec;

  const sentryKillsPerSec = killsPerSec * sentryWeight;
  const avgBonusPerSec = sentryKillsPerSec * 0.9 + killsPerSec * stats.killTimeRefundSec;
  const refundPool = stats.runDurationSec * 0.4;
  const maxPossibleRefund = Math.min(
    refundPool,
    avgBonusPerSec * ((stats.runDurationSec + refundPool) / drainClockRate)
  );
  const effectiveRunDurationSec = (stats.runDurationSec + maxPossibleRefund) / drainClockRate;

  const initialNodes = Math.min(9, Math.max(5, Math.floor(stats.maxNodesCap * 0.3)));
  const maxAvailableNodes = initialNodes + maxSpawnNodesPerSec * effectiveRunDurationSec;
  const totalKills = Math.floor(Math.min(maxAvailableNodes, killsPerSec * effectiveRunDurationSec));

  const avgCombo = stats.startingCombo + totalKills * 0.5;
  // Run-end auto-vacuum guarantees full collection of spawned drops!
  const earnedBit = totalKills * avgBitPerNode * (1 + avgCombo * stats.shardValueComboBonus);
  const earnedCore = totalKills * avgCorePerNode;
  const earnedQuantum = totalKills * avgQuantumPerNode;

  // Hybrid Boss DPS model (accounting for Shield Pylons -> Stagger cycles!)
  const estimateBossDps = (
    bossId: BossId
  ): { effectiveFightSec: number; fightTimeAvailableSec: number; canBeat: boolean } => {
    const bossDef = BOSSES[bossId];

    const bossAuraHits = stats.auraTickRate * (1 + stats.quantumMirrorCount * 0.65);
    const bossLaserHits = stats.laserCount > 0 ? Math.min(stats.laserCount, 2.5) * stats.laserRate : 0;
    const bossDroneHits = stats.droneCount * 0.8 * (1 / 0.36);

    const bossEmpChargeRate =
      (bossAuraHits + bossLaserHits + bossDroneHits + 0.5) * stats.empChargePerHit +
      0.8 * stats.empChargePerKill;
    const bossEmpFreq =
      stats.empUnlocked && bossEmpChargeRate > 0
        ? 1 / (100 / bossEmpChargeRate + (stats.empAutoTrigger ? 0 : 0.35))
        : 0;
    const bossOverdriveUptime = Math.min(0.95, bossEmpFreq * stats.overdriveDuration);
    const bossOverdriveMult = 1 + bossOverdriveUptime * (1.55 * 1.35 - 1);

    const singleTargetBaseDps =
      (stats.auraDamage * bossAuraHits +
        stats.auraDamage * stats.laserDamage * bossLaserHits +
        stats.auraDamage * stats.droneDamageMult * bossDroneHits +
        (stats.railgunLevel > 0
          ? (1 / stats.railgunCooldownSec) * stats.auraDamage * stats.railgunDamageMult
          : 0) +
        (stats.singularityRiftLevel > 0
          ? (1 / stats.singularityRiftCooldownSec) * stats.auraDamage * stats.singularityRiftDamageMult * 1.4
          : 0) +
        (stats.orbitalBarrageLevel > 0
          ? (1 / stats.orbitalBarrageCooldownSec) * stats.auraDamage * stats.orbitalBarrageDamageMult * 0.75
          : 0) +
        (stats.supernovaCoreLevel > 0
          ? bossEmpFreq * stats.auraDamage * (8 + stats.supernovaCoreLevel * 6)
          : 0) +
        bossEmpFreq *
          stats.auraDamage *
          stats.empDamageMult *
          (stats.empDoubleNova ? 1.7 * 1.55 : 1.0)) *
      critExpected *
      bossOverdriveMult;

    const bossDirectDps = singleTargetBaseDps * stats.bossDamageMult;
    const pylonDps =
      singleTargetBaseDps *
      stats.pylonDamageMult *
      (1 / Math.max(0.68, 1 - stats.eliteExecuteThreshold));

    // Per phase: player destroys shieldSegments pylons, then blasts staggered boss (1.6x+)
    const hpPerPhase = bossDef.maxHp / bossDef.phases;
    const totalPylonHpPerPhase = bossDef.maxHp * bossDef.pylonHpRatio * bossDef.shieldSegments;

    // Strategy A: multi-cycle pylon-respawn stagger model matching BreachEngine.updateBoss()
    const timeToBreakPylons = totalPylonHpPerPhase / Math.max(1, pylonDps);
    const staggeredDps = bossDirectDps * stats.staggerDamageBonus;
    const dmgDuringStagger = staggeredDps * stats.staggerDurationSec;
    const fullCycles = Math.floor(hpPerPhase / Math.max(1, dmgDuringStagger));
    const remHp = hpPerPhase - fullCycles * dmgDuringStagger;
    const phaseTimeGimmick =
      fullCycles * (timeToBreakPylons + stats.staggerDurationSec) +
      (remHp > 0 ? timeToBreakPylons + remHp / Math.max(1, staggeredDps) : 0);

    // Strategy B: brute-force straight through 92% barrier if wildly over-geared
    const phaseTimeBrute = hpPerPhase / Math.max(1, bossDirectDps * (1 - BOSS_PYLON_DAMAGE_REDUCTION));

    const effectiveFightSec =
      Math.min(phaseTimeGimmick, phaseTimeBrute) * bossDef.phases + (bossDef.phases - 1) * 0.45 + 1.0;

    // Account for passive boss drain + realistic ~15% hazard repositioning overhead
    const effectiveDrain = bossDef.drainPerSec * (1 - stats.drainResistance);
    const fightTimeAvailableSec = (bossDef.timeLimitSec / (1 + effectiveDrain)) * 0.9;

    return {
      effectiveFightSec,
      fightTimeAvailableSec,
      canBeat: effectiveFightSec <= fightTimeAvailableSec * 0.94,
    };
  };

  return {
    stats,
    effectiveRunDurationSec,
    totalKills,
    earnedBit,
    earnedCore,
    earnedQuantum,
    empCount: Math.floor(empFreq * effectiveRunDurationSec),
    maxCombo: Math.floor(stats.startingCombo + totalKills),
    estimateBossDps,
  };
}

function runProgressionSimulation(): SimOutcome {
  const save = createInitialSave();
  const bossDefeatMinutes = {} as Record<BossId, number>;
  const bossFightDurationSec = {} as Record<BossId, number>;
  const TREE_SHOPPING_OVERHEAD_SEC = 10;

  const scoreUpgrade = (nodeId: string, currentSave: SaveState): number => {
    const node = SKILL_MAP[nodeId];
    if (node.currency === 'omega') return -1;
    const lv = currentSave.skillLevels[nodeId] ?? 0;
    const cost = getSkillCost(node, lv);
    if (!Number.isFinite(cost) || cost <= 0) return -1;

    const stats = computeStats(
      currentSave.skillLevels,
      currentSave.defeatedBosses,
      currentSave.unlockedAchievements,
      0
    );

    // Key progression milestones
    if (nodeId === 'proto_mainframe') return 1e12;
    if (nodeId === 'proto_boss_3') return 5e11;
    if (nodeId === 'proto_boss_2') return 2e11;
    if (nodeId === 'proto_boss_1') return 1e11;

    if (nodeId === 'proto_sector_2') {
      const est = estimateCombatModel(currentSave);
      return est.totalKills >= 18 && stats.auraDamage * stats.auraTickRate >= 150 ? 5e10 : 0.001;
    }
    if (nodeId === 'proto_sector_3') {
      const est = estimateCombatModel(currentSave);
      return est.totalKills >= 22 && stats.globalDamageMult >= 28 ? 5e10 : 0.001;
    }
    if (nodeId === 'proto_sector_4') {
      const est = estimateCombatModel(currentSave);
      return est.totalKills >= 24 && stats.globalDamageMult >= 800 ? 5e10 : 0.001;
    }

    if (nodeId === 'eco_bit_to_core' || nodeId === 'eco_core_to_quantum') {
      return lv === 0 ? 1e8 : 1e5 / cost;
    }

    const testLevels = { ...currentSave.skillLevels, [nodeId]: lv + 1 };
    const nextStats = computeStats(
      testLevels,
      currentSave.defeatedBosses,
      currentSave.unlockedAchievements,
      0
    );

    const dpsGain =
      (nextStats.auraDamage * nextStats.auraTickRate * computeCritExpected(nextStats) * nextStats.bossDamageMult) /
        Math.max(1, stats.auraDamage * stats.auraTickRate * computeCritExpected(stats) * stats.bossDamageMult) -
      1;
    const bitGain =
      (nextStats.bitGainMult * nextStats.spawnRateMult) /
        Math.max(1, stats.bitGainMult * stats.spawnRateMult) -
      1;
    const coreGain =
      (nextStats.coreGainMult * nextStats.eliteBountyMult) /
        Math.max(1, stats.coreGainMult * stats.eliteBountyMult) -
      1;
    const quantumGain =
      (nextStats.quantumGainMult * nextStats.eliteBountyMult) /
        Math.max(1, stats.quantumGainMult * stats.eliteBountyMult) -
      1;
    const durGain = nextStats.runDurationSec / Math.max(1, stats.runDurationSec) - 1;

    let featureBonus = 0;
    if (lv === 0) {
      if (
        nodeId === 'off_auto_laser' ||
        nodeId === 'off_railgun' ||
        nodeId === 'aut_prism_ricochet' ||
        nodeId === 'aut_singularity_rift' ||
        nodeId === 'aut_orbital_barrage' ||
        nodeId === 'aut_quantum_mirror' ||
        nodeId === 'stb_supernova_core'
      ) {
        featureBonus = 0.78;
      } else if (
        nodeId === 'stb_emp_unlock' ||
        nodeId === 'stb_overdrive' ||
        nodeId === 'off_elite_exec' ||
        nodeId === 'stb_hyper_fever' ||
        nodeId === 'aut_orbital_laser' ||
        nodeId === 'aut_orbital_twin'
      ) {
        featureBonus = 0.65;
      } else if (
        nodeId === 'aut_chain_spark' ||
        nodeId === 'aut_death_blast' ||
        nodeId === 'aut_hunter_drone' ||
        nodeId === 'proto_breach_mastery' ||
        nodeId === 'proto_prism_ascension' ||
        nodeId === 'off_railgun_overcharge' ||
        nodeId === 'off_prism_nova'
      ) {
        featureBonus = 0.52;
      }
    }
    if (
      nodeId === 'off_railgun' ||
      nodeId === 'off_elite_exec' ||
      nodeId === 'eco_elite_bounty' ||
      nodeId === 'aut_quantum_mirror' ||
      nodeId === 'stb_supernova_core'
    ) {
      featureBonus += 0.35;
    }

    const totalUtility =
      dpsGain * 2.2 +
      bitGain * 1.3 +
      coreGain * 2.0 +
      quantumGain * 2.4 +
      durGain * 1.4 +
      featureBonus;

    return Math.max(0.0001, totalUtility) / cost;
  };

  const tryConvertersAndShop = () => {
    const buyGreedy = () => {
      let bought = true;
      while (bought) {
        bought = false;
        let bestId: string | null = null;
        let bestScore = 0;

        for (const node of SKILL_NODES) {
          const lv = save.skillLevels[node.id] ?? 0;
          if (lv >= node.maxLevel) continue;
          if (!isNodeUnlockable(node, save.skillLevels, save.defeatedBosses)) continue;
          const cost = getSkillCost(node, lv);
          if (save.resources[node.currency] < cost) continue;

          const sc = scoreUpgrade(node.id, save);
          if (sc > bestScore) {
            bestScore = sc;
            bestId = node.id;
          }
        }

        if (bestId) {
          const node = SKILL_MAP[bestId];
          const lv = save.skillLevels[bestId] ?? 0;
          const cost = getSkillCost(node, lv);
          save.resources[node.currency] -= cost;
          save.skillLevels[bestId] = lv + 1;
          bought = true;
        }
      }
    };

    buyGreedy();

    const stats = computeStats(save.skillLevels, save.defeatedBosses, save.unlockedAchievements, 0);
    if (stats.bitToCoreUnlocked) {
      const bitCostPerCore = getBitToCoreCost(stats.converterEfficiency);
      if (save.resources.bit >= bitCostPerCore * 3) {
        const convertibleCores = Math.floor((save.resources.bit * 0.6) / bitCostPerCore);
        if (convertibleCores > 0) {
          save.resources.bit -= convertibleCores * bitCostPerCore;
          save.resources.core += convertibleCores;
          save.stats.totalCoreEarned += convertibleCores;
        }
      }
    }
    if (stats.coreToQuantumUnlocked) {
      const coreCostPerQ = getCoreToQuantumCost(stats.converterEfficiency);
      if (save.resources.core >= coreCostPerQ * 2) {
        const convertibleQ = Math.floor((save.resources.core * 0.65) / coreCostPerQ);
        if (convertibleQ > 0) {
          save.resources.core -= convertibleQ * coreCostPerQ;
          save.resources.quantum += convertibleQ;
          save.stats.totalQuantumEarned += convertibleQ;
        }
      }
    }

    buyGreedy();
    evaluateAchievements(save);
  };

  const MAX_RUNS = 500;
  for (let run = 0; run < MAX_RUNS; run++) {
    const model = estimateCombatModel(save);

    // STRICT 1-TIME BOSS CLEAR: only challenge the next undefeated boss!
    const nextBossId = BOSS_ORDER.find((id) => !save.defeatedBosses.includes(id));
    if (nextBossId && model.stats.unlockedBosses.includes(nextBossId)) {
      const bossEval = model.estimateBossDps(nextBossId);
      if (bossEval.canBeat) {
        const bossDef = BOSSES[nextBossId];
        save.resources.bit += bossDef.reward.bit;
        save.resources.core += bossDef.reward.core;
        save.resources.quantum += bossDef.reward.quantum;
        save.resources.omega += bossDef.reward.omega;
        save.stats.totalBitEarned += bossDef.reward.bit;
        save.stats.totalCoreEarned += bossDef.reward.core;
        save.stats.totalQuantumEarned += bossDef.reward.quantum;
        save.stats.totalOmegaEarned += bossDef.reward.omega;
        save.stats.totalRuns += 1;
        save.stats.totalBossStaggers += bossDef.phases;
        save.stats.totalPlayTimeSec += bossEval.effectiveFightSec + TREE_SHOPPING_OVERHEAD_SEC;
        save.stats.totalNodesDestroyed += 12;
        save.defeatedBosses.push(nextBossId);
        evaluateAchievements(save);

        bossDefeatMinutes[nextBossId] = Number((save.stats.totalPlayTimeSec / 60).toFixed(2));
        bossFightDurationSec[nextBossId] = Number(bossEval.effectiveFightSec.toFixed(1));
        if (nextBossId === 'mainframe') {
          save.stats.clearTimeSec = save.stats.totalPlayTimeSec;
          return {
            bossDefeatMinutes,
            bossFightDurationSec,
            totalRuns: save.stats.totalRuns,
            clearStats: computeStats(
              save.skillLevels,
              save.defeatedBosses,
              save.unlockedAchievements,
              0
            ),
          };
        }
        tryConvertersAndShop();
        continue;
      }
    }

    // Normal Wave 1->5 Arena farming run
    const earnedBit = Math.max(1, Math.round(model.earnedBit));
    const earnedCore = Math.max(0, Math.round(model.earnedCore));
    const earnedQuantum = Math.max(0, Math.round(model.earnedQuantum));

    save.resources.bit += earnedBit;
    save.resources.core += earnedCore;
    save.resources.quantum += earnedQuantum;
    save.stats.totalBitEarned += earnedBit;
    save.stats.totalCoreEarned += earnedCore;
    save.stats.totalQuantumEarned += earnedQuantum;
    save.stats.totalRuns += 1;
    save.stats.totalNodesDestroyed += model.totalKills;
    save.stats.totalElitesDestroyed += Math.max(1, Math.floor(model.totalKills * 0.12));
    save.stats.bestCombo = Math.max(save.stats.bestCombo, model.maxCombo);
    save.stats.bestRunBit = Math.max(save.stats.bestRunBit, earnedBit);
    save.stats.totalEmpUsed += model.empCount;
    save.stats.totalPlayTimeSec += model.effectiveRunDurationSec + TREE_SHOPPING_OVERHEAD_SEC;
    save.prevNormalRunBit = earnedBit;

    tryConvertersAndShop();
  }

  return {
    bossDefeatMinutes,
    bossFightDurationSec,
    totalRuns: save.stats.totalRuns,
    clearStats: computeStats(save.skillLevels, save.defeatedBosses, save.unlockedAchievements, 0),
  };
}

describe('NEON BREACH v3.0 — 60-Min Campaign Progression & Real-Engine Boss Balance', () => {
  it('converter cost helpers match CONVERTER_BASE_COSTS and scale with efficiency', () => {
    expect(getBitToCoreCost(1)).toBe(CONVERTER_BASE_COSTS.bitPerCore);
    expect(getCoreToQuantumCost(1)).toBe(CONVERTER_BASE_COSTS.corePerQuantum);
    expect(getBitToCoreCost(1.75)).toBeLessThan(getBitToCoreCost(1));
    expect(getCoreToQuantumCost(1.75)).toBeLessThan(getCoreToQuantumCost(1));
  });

  it('clears all 4 bosses with 1-time milestone rewards, distinct Act 4 duration, and MAINFRAME ZERO in [50, 70] min', () => {
    const result = runProgressionSimulation();
    console.info('[v3.0 Balance Simulation Result]', {
      totalRuns: result.totalRuns,
      bossDefeatMinutes: result.bossDefeatMinutes,
      bossFightDurationSec: result.bossFightDurationSec,
      runDurationAtClear: result.clearStats.runDurationSec,
      sectorTierAtClear: result.clearStats.sectorTier,
    });

    expect(result.bossDefeatMinutes.sentinel).toBeGreaterThanOrEqual(8);
    expect(result.bossDefeatMinutes.sentinel).toBeLessThanOrEqual(22);

    expect(result.bossDefeatMinutes.nexus).toBeGreaterThanOrEqual(16);
    expect(result.bossDefeatMinutes.nexus).toBeLessThanOrEqual(36);

    expect(result.bossDefeatMinutes.warden).toBeGreaterThanOrEqual(32);
    expect(result.bossDefeatMinutes.warden).toBeLessThanOrEqual(56);

    expect(result.bossDefeatMinutes.mainframe).toBeGreaterThanOrEqual(50);
    expect(result.bossDefeatMinutes.mainframe).toBeLessThanOrEqual(70);

    // Act 4 must be a genuine thrilling final chapter, not a 10-second instant skip!
    const act4DurationMin = result.bossDefeatMinutes.mainframe - result.bossDefeatMinutes.warden;
    expect(act4DurationMin).toBeGreaterThanOrEqual(10);
  });

  it('verifies real BreachEngine boss balance: T_MAX brute-force fails (>2x limit), T_MAX mechanics clears cleanly, and (T+1)_MAX brute-force clears in 4-10s', () => {
    const withDeterministicRandom = <T>(seed: number, fn: () => T): T => {
      let state = seed >>> 0;
      const origRandom = Math.random;
      Math.random = () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      try {
        return fn();
      } finally {
        Math.random = origRandom;
      }
    };

    const buildTierMaxSave = (tier: 1 | 2 | 3 | 4): SaveState => {
      const save = createInitialSave();
      for (const node of SKILL_NODES) {
        if (node.tier <= tier) {
          save.skillLevels[node.id] = node.maxLevel;
        }
      }
      if (tier >= 2) save.defeatedBosses.push('sentinel');
      if (tier >= 3) save.defeatedBosses.push('nexus');
      if (tier >= 4) save.defeatedBosses.push('warden');
      return save;
    };

    const runBossProbe = (
      save: SaveState,
      bossId: BossId,
      mode: 'brute' | 'mechanics',
      seed = 133701
    ): {
      summary: RunSummary;
      updatedSave: SaveState;
      remainingHpRatio: number;
      projectedClearSec: number;
      staggers: number;
    } => {
      return withDeterministicRandom(seed, () => {
        let result: { summary: RunSummary; updatedSave: SaveState } | null = null;
        const engine = new BreachEngine({
          onRunEnd: (res) => {
            result = { summary: res.summary, updatedSave: res.updatedSave };
          },
        });
        engine.startRun({ save, bossId, endlessOverclockLevel: 0 });
        const bossDef = BOSSES[bossId];
        const dt = 0.05;
        let t = 0;

        while (engine.isRunning() && t < bossDef.timeLimitSec * 2 + 10) {
          if (mode === 'brute') {
            engine.setCursor(engine.boss.x, engine.boss.y, true);
          } else {
            let targetX = engine.boss.active ? engine.boss.x : ARENA_WIDTH * 0.5;
            let targetY = engine.boss.active ? engine.boss.y : ARENA_HEIGHT * 0.42;
            let bestDist = Infinity;
            for (const p of engine.pylons) {
              if (!p.active) continue;
              const d = Math.hypot(p.x - engine.cursorX, p.y - engine.cursorY);
              if (d < bestDist) {
                bestDist = d;
                targetX = p.x;
                targetY = p.y;
              }
            }
            engine.setCursor(targetX, targetY, true);
          }

          if (engine.empCharge >= 100) {
            engine.triggerEmp();
          }
          engine.update(dt);
          t += dt;
        }

        const remainingHpRatio = engine.boss.active
          ? Math.max(0, engine.boss.hp / Math.max(1, engine.boss.maxHp))
          : 0;
        const dealtRatio = Math.max(1e-6, 1 - remainingHpRatio);
        const elapsed = result!.summary.durationSec;
        const projectedClearSec = result!.summary.bossDefeated ? elapsed : elapsed / dealtRatio;

        return {
          summary: result!.summary,
          updatedSave: result!.updatedSave,
          remainingHpRatio,
          projectedClearSec,
          staggers: result!.updatedSave.stats.totalBossStaggers,
        };
      });
    };

    const measurements: Record<string, unknown> = {};

    // Boss 1–3: T_MAX brute-force fails (>2x limit), T_MAX mechanics clears in 65–85%, (T+1)_MAX brute-force clears in 4–10s
    const tierPairs: Array<{ bossId: BossId; tier: 1 | 2 | 3 }> = [
      { bossId: 'sentinel', tier: 1 },
      { bossId: 'nexus', tier: 2 },
      { bossId: 'warden', tier: 3 },
    ];

    for (const { bossId, tier } of tierPairs) {
      const bossDef = BOSSES[bossId];
      const sameTierSave = buildTierMaxSave(tier);
      const nextTierSave = buildTierMaxSave((tier + 1) as 2 | 3 | 4);

      const bruteSame = runBossProbe(sameTierSave, bossId, 'brute', 133701 + tier);
      const mechSame = runBossProbe(sameTierSave, bossId, 'mechanics', 133701 + tier);
      const bruteNext = runBossProbe(nextTierSave, bossId, 'brute', 133701 + tier);

      const mechPct = (mechSame.summary.durationSec / bossDef.timeLimitSec) * 100;
      measurements[bossId] = {
        timeLimitSec: bossDef.timeLimitSec,
        bruteSameDefeated: bruteSame.summary.bossDefeated,
        bruteSameRemainingHpPct: Number((bruteSame.remainingHpRatio * 100).toFixed(1)),
        bruteSameProjectedSec: Number(bruteSame.projectedClearSec.toFixed(1)),
        bruteSameStaggers: bruteSame.staggers,
        mechSec: mechSame.summary.durationSec,
        mechPct: Number(mechPct.toFixed(1)),
        mechStaggers: mechSame.staggers,
        bruteNextSec: bruteNext.summary.durationSec,
        bruteNextStaggers: bruteNext.staggers,
      };
    }

    // Boss 4 (mainframe): T4_MAX (OMEGA 0) brute-force fails, T4_MAX mechanics clears in 70–88%
    const mfDef = BOSSES.mainframe;
    const t4Save = buildTierMaxSave(4);
    const mfBrute = runBossProbe(t4Save, 'mainframe', 'brute', 133705);
    const mfMech = runBossProbe(t4Save, 'mainframe', 'mechanics', 133705);
    const mfMechPct = (mfMech.summary.durationSec / mfDef.timeLimitSec) * 100;

    measurements.mainframe = {
      timeLimitSec: mfDef.timeLimitSec,
      bruteSameDefeated: mfBrute.summary.bossDefeated,
      bruteSameRemainingHpPct: Number((mfBrute.remainingHpRatio * 100).toFixed(1)),
      bruteSameProjectedSec: Number(mfBrute.projectedClearSec.toFixed(1)),
      bruteSameStaggers: mfBrute.staggers,
      mechSec: mfMech.summary.durationSec,
      mechPct: Number(mfMechPct.toFixed(1)),
      mechStaggers: mfMech.staggers,
    };

    console.info('[v3.0 Real-Engine Boss Balance Probe]', measurements);

    for (const { bossId, tier } of tierPairs) {
      const bossDef = BOSSES[bossId];
      const m = measurements[bossId] as {
        bruteSameDefeated: boolean;
        bruteSameProjectedSec: number;
        bruteSameStaggers: number;
        mechSec: number;
        mechPct: number;
        mechStaggers: number;
        bruteNextSec: number;
      };
      const mechPct = (m.mechSec / bossDef.timeLimitSec) * 100;

      expect(m.bruteSameDefeated, `${bossId} T${tier}_MAX brute should fail`).toBe(false);
      expect(m.bruteSameStaggers, `${bossId} T${tier}_MAX brute should trigger 0 staggers`).toBe(0);
      expect(m.bruteSameProjectedSec, `${bossId} T${tier}_MAX brute projected > 2x limit`).toBeGreaterThan(
        bossDef.timeLimitSec * 2
      );

      expect(m.mechStaggers, `${bossId} T${tier}_MAX mechanics should trigger staggers`).toBeGreaterThanOrEqual(
        bossDef.phases
      );
      expect(mechPct, `${bossId} mechanics clear %`).toBeGreaterThanOrEqual(65);
      expect(mechPct, `${bossId} mechanics clear %`).toBeLessThanOrEqual(85);

      expect(m.bruteNextSec, `${bossId} T${tier + 1}_MAX brute clear time`).toBeGreaterThanOrEqual(4);
      expect(m.bruteNextSec, `${bossId} T${tier + 1}_MAX brute clear time`).toBeLessThanOrEqual(10);
    }

    expect(mfBrute.summary.bossDefeated, 'mainframe T4_MAX brute should fail').toBe(false);
    expect(mfBrute.staggers, 'mainframe T4_MAX brute should trigger 0 staggers').toBe(0);
    expect(mfBrute.projectedClearSec).toBeGreaterThan(mfDef.timeLimitSec * 2);

    expect(mfMech.summary.bossDefeated, 'mainframe T4_MAX mechanics should defeat').toBe(true);
    expect(mfMech.staggers).toBeGreaterThanOrEqual(mfDef.phases);
    expect(mfMechPct, 'mainframe mechanics clear %').toBeGreaterThanOrEqual(70);
    expect(mfMechPct, 'mainframe mechanics clear %').toBeLessThanOrEqual(88);
  });
});
