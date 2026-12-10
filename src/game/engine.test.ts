import { describe, expect, it, vi } from 'vitest';
import { MAX_LOW_PRIORITY_VOICES, MAX_VOICES, NeonAudioEngine } from './audio';
import { BOSSES, BOSS_ORDER, BOSS_PYLON_DAMAGE_REDUCTION } from './bosses';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BreachEngine,
  MAX_SUBSTEP_DT,
  POOL_LIMITS,
} from './engine';
import { GlowCache } from './glowCache';
import { BreachRenderer } from './renderer';
import {
  LEGACY_V2_STORAGE_KEY,
  STORAGE_KEY,
  createInitialSave,
  exportSaveCode,
  importSaveCode,
  loadSave,
  resetSave,
} from './save';
import { SKILL_NODES, computeStats } from './skills';
import { BossId, RunSummary, SaveState } from './types';

function makeMaxedSave(overrides?: Partial<SaveState>): SaveState {
  const base = createInitialSave();
  const skillLevels = Object.fromEntries(SKILL_NODES.map((n) => [n.id, n.maxLevel]));
  return {
    ...base,
    skillLevels,
    defeatedBosses: [...BOSS_ORDER],
    ...overrides,
  };
}

function runSteps(engine: BreachEngine, totalSec: number, dt = 1 / 60): void {
  const steps = Math.ceil(totalSec / dt);
  for (let i = 0; i < steps; i++) {
    if (!engine.isRunning()) break;
    engine.update(dt);
  }
}

function sweepCursorAndRun(
  engine: BreachEngine,
  maxSimSec: number,
  dt = 0.05,
  triggerEmpManually = true
): void {
  let t = 0;
  while (engine.isRunning() && t < maxSimSec) {
    const x = ARENA_WIDTH * 0.5 + Math.cos(t * 2.7) * 340;
    const y = ARENA_HEIGHT * 0.5 + Math.sin(t * 3.9) * 210;
    engine.setCursor(x, y, true);
    if (triggerEmpManually && engine.empCharge >= 100) {
      engine.triggerEmp();
    }
    engine.update(dt);
    t += dt;
  }
}

function withDeterministicRandom<T>(seed: number, fn: () => T): T {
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
}

function playActiveBotRun(
  engine: BreachEngine,
  maxSimSec: number,
  dt = 0.05
): void {
  let t = 0;
  while (engine.isRunning() && t < maxSimSec) {
    // Active player behavior: collect nearby dropped shards first if close, else target nearest node (DRAIN_SENTRY first)
    let targetX = ARENA_WIDTH * 0.5;
    let targetY = ARENA_HEIGHT * 0.5;
    let bestScore = Infinity;

    for (let i = 0; i < engine.shards.length; i++) {
      const s = engine.shards[i];
      if (!s.active) continue;
      const dist = Math.hypot(s.x - engine.cursorX, s.y - engine.cursorY);
      if (dist < 140 && dist * 0.45 < bestScore) {
        bestScore = dist * 0.45;
        targetX = s.x;
        targetY = s.y;
      }
    }

    for (let i = 0; i < engine.nodes.length; i++) {
      const n = engine.nodes[i];
      if (!n.active) continue;
      const dist = Math.hypot(n.x - engine.cursorX, n.y - engine.cursorY);
      const priorityWeight = n.type === 'DRAIN_SENTRY' ? 0.35 : n.type === 'DATA_VAULT' ? 0.6 : 1.0;
      const score = dist * priorityWeight;
      if (score < bestScore) {
        bestScore = score;
        targetX = n.x;
        targetY = n.y;
      }
    }

    // Move cursor smoothly toward target at realistic mouse speed (~720 px/s)
    const dx = targetX - engine.cursorX;
    const dy = targetY - engine.cursorY;
    const dist = Math.hypot(dx, dy);
    const maxStep = 720 * dt;
    if (dist <= maxStep || dist < 1) {
      engine.setCursor(targetX, targetY, true);
    } else {
      engine.setCursor(
        engine.cursorX + (dx / dist) * maxStep,
        engine.cursorY + (dy / dist) * maxStep,
        true
      );
    }

    if (engine.empCharge >= 100) {
      engine.triggerEmp();
    }
    engine.update(dt);
    t += dt;
  }
}

describe('NEON BREACH — BreachEngine Stress, Mechanics & Boss Probes', () => {
  it('saturates object pools under extreme spawn rates & long runs without unbounded growth or NaN', () => {
    let runResult: { summary: RunSummary; updatedSave: SaveState } | null = null;
    const engine = new BreachEngine({
      onRunEnd: (res) => {
        runResult = { summary: res.summary, updatedSave: res.updatedSave };
      },
    });

    const save = makeMaxedSave({ endlessOverclockLevel: 3 });
    engine.startRun({ save, endlessOverclockLevel: 3 });

    expect(engine.nodes).toHaveLength(POOL_LIMITS.MAX_NODES);
    expect(engine.shards).toHaveLength(POOL_LIMITS.MAX_SHARDS);
    expect(engine.particles).toHaveLength(POOL_LIMITS.MAX_PARTICLES);

    // Saturate all 300 node slots
    const internal = engine as unknown as {
      spawnNodeAt: (type: 'DATA_VAULT' | 'SWARM_CLUSTER', x: number, y: number) => void;
    };
    for (let i = 0; i < 400; i++) {
      internal.spawnNodeAt('SWARM_CLUSTER', 600 + (i % 15) * 8, 380 + Math.floor(i / 15) * 8);
    }

    expect(engine.nodes.filter((n) => n.active).length).toBe(POOL_LIMITS.MAX_NODES);
    expect(engine.nodes).toHaveLength(300);

    sweepCursorAndRun(engine, 220, 0.05, true);

    expect(engine.isRunning()).toBe(false);
    expect(runResult).not.toBeNull();
    expect(engine.nodes).toHaveLength(300);
    expect(engine.shards).toHaveLength(1200);
    expect(engine.particles).toHaveLength(3500);
    expect(engine.floatingTexts).toHaveLength(160);
    expect(engine.beams).toHaveLength(128);
    expect(engine.shockwaves).toHaveLength(64);
    expect(engine.ricochets).toHaveLength(POOL_LIMITS.MAX_RICOCHETS);
    expect(engine.rifts).toHaveLength(POOL_LIMITS.MAX_RIFTS);
    expect(engine.barrages).toHaveLength(POOL_LIMITS.MAX_BARRAGES);

    const s = runResult!.summary;
    expect(Number.isFinite(s.earned.bit)).toBe(true);
    expect(Number.isFinite(s.peakDps)).toBe(true);
    expect(Number.isFinite(s.durationSec)).toBe(true);
    expect(s.nodesDestroyed).toBeGreaterThan(100);
  });

  it('handles EMP charge, triggerEmp(), empAutoTrigger, empBlackHole pull, double nova at 0.25s, and overdrive', () => {
    const engine = new BreachEngine({ onRunEnd: () => {} });
    const save = createInitialSave();
    save.skillLevels = {
      root_breach: 5,
      off_pulse_amp: 4,
      stb_capacitor: 5,
      stb_emp_unlock: 3,
      stb_emp_dynamo: 3,
      stb_overdrive: 3,
      stb_blackhole: 2,
      stb_double_nova: 2,
      stb_auto_emp: 0,
    };
    save.defeatedBosses = ['sentinel', 'nexus'];

    engine.startRun({ save });
    const stats = engine.getComputedStats();
    expect(stats.empUnlocked).toBe(true);
    expect(stats.empBlackHole).toBe(true);
    expect(stats.empDoubleNova).toBe(true);
    expect(stats.empAutoTrigger).toBe(false);

    // Cannot fire EMP before 100% charge
    expect(engine.empCharge).toBe(0);
    expect(engine.triggerEmp()).toBe(false);

    for (const n of engine.nodes) n.active = false;
    const internal = engine as unknown as {
      spawnNodeAt: (type: 'FIREWALL_BLOCK', x: number, y: number) => void;
      spawnShard: (currency: 'bit', x: number, y: number, value: number) => void;
    };
    internal.spawnNodeAt('FIREWALL_BLOCK', ARENA_WIDTH * 0.5 + 180, ARENA_HEIGHT * 0.5);
    const testNode = engine.nodes.find((n) => n.active)!;
    testNode.hp = 1_000_000;
    testNode.maxHp = 1_000_000;
    testNode.vx = 0;
    testNode.vy = 0;

    internal.spawnShard('bit', ARENA_WIDTH * 0.5 + 240, ARENA_HEIGHT * 0.5, 10);
    const testShard = engine.shards.find((s) => s.active)!;
    testShard.vx = 0;
    testShard.vy = 0;
    testShard.magnetized = false;

    // Verify charge builds from aura hits against a durable node
    internal.spawnNodeAt('FIREWALL_BLOCK', engine.cursorX, engine.cursorY);
    const chargeNode = engine.nodes.find((n) => n.active && n !== testNode)!;
    chargeNode.hp = 1_000_000;
    chargeNode.maxHp = 1_000_000;
    runSteps(engine, 0.3, 0.05);
    expect(engine.empCharge).toBeGreaterThan(0);

    // Deactivate any randomly spawned nodes outside our controlled testNode so EMP burst does not kill stray nodes
    for (const n of engine.nodes) {
      if (n !== testNode) n.active = false;
    }

    // Trigger EMP at 100% charge
    engine.empCharge = 100;
    expect(engine.triggerEmp()).toBe(true);
    expect(engine.empCharge).toBe(0);
    expect(engine.overdriveTimer).toBeCloseTo(stats.overdriveDuration, 5);
    expect(engine.hitstopTimer).toBeCloseTo(0.045, 5);

    // Black hole pull accelerates node & shard toward cursor
    expect(testNode.vx).toBeLessThan(-100);
    expect(testShard.magnetized).toBe(true);
    expect(testShard.vx).toBeLessThan(-100);

    const hpAfterFirstNova = testNode.hp;
    expect(hpAfterFirstNova).toBeLessThan(1_000_000);
    const firstNovaDmg = 1_000_000 - hpAfterFirstNova;

    // Move cursor away so aura does not hit testNode; advance past hitstop + 0.25s double nova delay
    engine.setCursor(100, 100, false);
    runSteps(engine, 0.36, 0.05);

    const hpAfterDoubleNova = testNode.hp;
    const secondNovaDmg = hpAfterFirstNova - hpAfterDoubleNova;
    expect(secondNovaDmg).toBeGreaterThan(0);
    // Accounts for independent crit roll on first vs second nova (0.7 / critMult .. 0.7 * critMult)
    expect(secondNovaDmg / firstNovaDmg).toBeGreaterThan(0.25);
    expect(secondNovaDmg / firstNovaDmg).toBeLessThan(3.5);

    // Verify empAutoTrigger automatically fires when empCharge hits 100
    save.skillLevels.stb_auto_emp = 1;
    engine.startRun({ save });
    for (const n of engine.nodes) n.active = false;
    engine.empCharge = 99;
    engine.setCursor(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, true);
    internal.spawnNodeAt('FIREWALL_BLOCK', engine.cursorX, engine.cursorY);
    runSteps(engine, 0.25, 0.05);
    expect(engine.overdriveTimer).toBeGreaterThan(0);
    expect(engine.getHudSnapshot().empCharge).toBeLessThan(100);
  });

  it('enforces DRAIN_SENTRY drain/restore and shared maxRefundBudget so late-game runs terminate', () => {
    const engine = new BreachEngine({ onRunEnd: () => {} });

    const baseSave = createInitialSave();
    engine.startRun({ save: baseSave });
    for (const n of engine.nodes) n.active = false;
    const internal = engine as unknown as {
      spawnNodeAt: (type: 'DRAIN_SENTRY', x: number, y: number) => void;
    };
    for (let i = 0; i < 5; i++) {
      internal.spawnNodeAt('DRAIN_SENTRY', 100 + i * 20, 100);
    }
    engine.setCursor(1100, 700, false);
    const t0 = engine.getHudSnapshot().timeRemaining;
    engine.update(0.05);
    const t1 = engine.getHudSnapshot().timeRemaining;
    const lost = t0 - t1;
    expect(lost).toBeGreaterThan(0.15);

    // Drain resistance reduces drain
    const shieldedSave = createInitialSave();
    shieldedSave.skillLevels.stb_drain_shield = 5;
    engine.startRun({ save: shieldedSave });
    for (const n of engine.nodes) n.active = false;
    for (let i = 0; i < 5; i++) {
      internal.spawnNodeAt('DRAIN_SENTRY', 100 + i * 20, 100);
    }
    engine.setCursor(1100, 700, false);
    const st0 = engine.getHudSnapshot().timeRemaining;
    engine.update(0.05);
    const st1 = engine.getHudSnapshot().timeRemaining;
    expect(st0 - st1).toBeLessThan(lost);

    // Shared maxRefundBudget cap prevents infinite runs in maxed late-game
    let summary: RunSummary | null = null;
    const cappedEngine = new BreachEngine({
      onRunEnd: (res) => {
        summary = res.summary;
      },
    });
    const maxed = makeMaxedSave();
    cappedEngine.startRun({ save: maxed, endlessOverclockLevel: 0 });
    const maxTime = cappedEngine.getHudSnapshot().maxTime;
    const maxPossibleWithBudget = maxTime * 1.45;

    sweepCursorAndRun(cappedEngine, maxPossibleWithBudget + 60, 0.05, true);
    expect(cappedEngine.isRunning()).toBe(false);
    expect(summary).not.toBeNull();
    expect(summary!.durationSec).toBeLessThanOrEqual(maxPossibleWithBudget + 0.2);
  });

  it('processes dense death explosion chain cascades iteratively without stack overflow or hang', () => {
    const engine = new BreachEngine({ onRunEnd: () => {} });
    const save = createInitialSave();
    save.skillLevels = {
      root_breach: 5,
      off_pulse_amp: 8,
      aut_chain_spark: 1,
      aut_death_blast: 6,
      aut_blast_radius: 5,
    };
    engine.startRun({ save });
    for (const n of engine.nodes) n.active = false;

    const internal = engine as unknown as {
      spawnNodeAt: (type: 'SWARM_CLUSTER', x: number, y: number) => void;
    };
    for (let i = 0; i < 200; i++) {
      const x = ARENA_WIDTH * 0.5 + ((i % 15) - 7) * 18;
      const y = ARENA_HEIGHT * 0.5 + (Math.floor(i / 15) - 6) * 18;
      internal.spawnNodeAt('SWARM_CLUSTER', x, y);
    }

    const startMs = performance.now();
    engine.setCursor(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, true);
    runSteps(engine, 0.25, 0.05);
    const elapsedMs = performance.now() - startMs;

    expect(elapsedMs).toBeLessThan(250);
    expect(engine.getHudSnapshot().nodesDestroyed).toBeGreaterThanOrEqual(40);
    expect(Number.isFinite(engine.getHudSnapshot().currentDps)).toBe(true);
  });

  it('verifies v3.0 bosses: 92% Pylon barrier, Stagger 2.2x+, phase invuln (0.45s), 1-time milestone vs 5% repeat payout, OC scaling, and Boss-4-only OC promotion', () => {
    const maxedSave = makeMaxedSave();
    const cleanSave: SaveState = {
      ...createInitialSave(),
      skillLevels: {
        root_breach: 5,
        off_pulse_amp: 8,
        off_plasma_overvolt: 6,
        off_quantum_edge: 6,
        off_singularity_core: 4,
        proto_boss_1: 1,
        proto_boss_2: 1,
        proto_boss_3: 1,
        proto_mainframe: 1,
      },
      defeatedBosses: ['sentinel', 'nexus', 'warden'],
    };
    const cleanStats = computeStats(
      cleanSave.skillLevels,
      cleanSave.defeatedBosses,
      cleanSave.unlockedAchievements,
      0
    );

    for (const bossId of BOSS_ORDER) {
      let ended = false;
      const engine = new BreachEngine({
        onRunEnd: () => {
          ended = true;
        },
      });
      engine.startRun({ save: cleanSave, bossId, endlessOverclockLevel: 0 });
      const bossDef = BOSSES[bossId];

      expect(engine.boss.active).toBe(true);
      expect(engine.boss.maxHp).toBe(bossDef.maxHp);
      expect(engine.pylons.filter((p) => p.active).length).toBe(bossDef.shieldSegments);
      expect(engine.boss.currentPhase).toBe(1);

      const internal = engine as unknown as {
        damageBoss: (
          baseDamage: number,
          hitX: number,
          hitY: number,
          allowCrit: boolean,
          forceCrit?: boolean
        ) => void;
        damagePylon: (pylon: (typeof engine.pylons)[number], dmg: number, allowCrit: boolean) => void;
      };

      // Active Shield Pylons project 92% barrier reduction (Boss takes 8% damage)
      const hpBefore = engine.boss.hp;
      internal.damageBoss(1000, engine.boss.x, engine.boss.y, false);
      const dmgWithBarrier = hpBefore - engine.boss.hp;
      expect(dmgWithBarrier).toBeCloseTo(
        1000 * cleanStats.bossDamageMult * (1 - BOSS_PYLON_DAMAGE_REDUCTION),
        2
      );

      // Destroying all Pylons triggers BREACH STAGGER (1.6x+ damage taken!)
      for (const p of engine.pylons) {
        if (p.active) internal.damagePylon(p, p.maxHp * 10, false);
      }
      expect(engine.pylons.filter((p) => p.active).length).toBe(0);
      expect(engine.boss.staggerTimer).toBeGreaterThan(0);

      const hpStaggerBefore = engine.boss.hp;
      internal.damageBoss(1000, engine.boss.x, engine.boss.y, false);
      expect(hpStaggerBefore - engine.boss.hp).toBeCloseTo(
        1000 * cleanStats.bossDamageMult * cleanStats.staggerDamageBonus,
        2
      );

      // Push HP past phase 1 threshold to trigger phase shift, invuln (0.45s), and fresh Pylons
      const nextPhaseThresholdHp = bossDef.maxHp * (1 - 1 / bossDef.phases) - 10;
      const neededRaw =
        (engine.boss.hp - nextPhaseThresholdHp) /
        (cleanStats.bossDamageMult * cleanStats.staggerDamageBonus);
      internal.damageBoss(neededRaw, engine.boss.x, engine.boss.y, false);
      expect(engine.boss.currentPhase).toBeGreaterThanOrEqual(2);
      expect(engine.boss.shieldInvulnTimer).toBeCloseTo(0.45, 5);
      expect(engine.pylons.filter((p) => p.active).length).toBe(bossDef.shieldSegments);

      // Invuln window deflects damage (0 HP lost)
      const hpDuringInvuln = engine.boss.hp;
      internal.damageBoss(50000, engine.boss.x, engine.boss.y, false);
      expect(engine.boss.hp).toBe(hpDuringInvuln);
      expect(ended).toBe(false);
    }

    const runBossToKill = (save: SaveState, bossId: BossId, ocLevel: number) => {
      let result: {
        summary: RunSummary;
        updatedSave: SaveState;
        firstTimeMainframeClear: boolean;
      } | null = null;
      const engine = new BreachEngine({
        onRunEnd: (res) => {
          result = {
            summary: res.summary,
            updatedSave: res.updatedSave,
            firstTimeMainframeClear: res.firstTimeMainframeClear,
          };
        },
      });
      engine.startRun({ save, bossId, endlessOverclockLevel: ocLevel });
      const expectedMaxHp = Math.round(BOSSES[bossId].maxHp * Math.pow(3.1, ocLevel));
      expect(engine.boss.maxHp).toBe(expectedMaxHp);

      let t = 0;
      while (engine.isRunning() && t < 75) {
        const activePylon = engine.pylons.find((p) => p.active);
        const tx = activePylon ? activePylon.x : engine.boss.active ? engine.boss.x : 600;
        const ty = activePylon ? activePylon.y : engine.boss.active ? engine.boss.y : 380;
        engine.setCursor(tx, ty, true);
        if (engine.empCharge >= 100) engine.triggerEmp();
        engine.update(0.05);
        t += 0.05;
      }
      return result!;
    };

    // First-time Sentinel clear -> 100% milestone reward (26 CORE)
    const preSentSave: SaveState = {
      ...maxedSave,
      defeatedBosses: [],
    };
    const firstSent = runBossToKill(preSentSave, 'sentinel', 0);
    expect(firstSent.summary.bossDefeated).toBe(true);
    expect(firstSent.summary.firstTimeBossClear).toBe(true);
    expect(firstSent.summary.earned.core).toBeGreaterThanOrEqual(BOSSES.sentinel.reward.core);

    // Repeat normal Sentinel clear -> ONLY 5% trophy payout (eliminates repeat boss farming!)
    const repeatSent = runBossToKill(firstSent.updatedSave, 'sentinel', 0);
    expect(repeatSent.summary.bossDefeated).toBe(true);
    expect(repeatSent.summary.firstTimeBossClear).toBe(false);
    expect(repeatSent.summary.earned.core).toBeLessThan(BOSSES.sentinel.reward.core * 0.2);

    // First-time mainframe clear unlocks Victory + Autopilot + OMEGA
    const preClearSave: SaveState = {
      ...maxedSave,
      defeatedBosses: ['sentinel', 'nexus', 'warden'],
      stats: { ...maxedSave.stats, clearTimeSec: null },
    };
    const firstClear = runBossToKill(preClearSave, 'mainframe', 0);
    expect(firstClear.summary.bossDefeated).toBe(true);
    expect(firstClear.firstTimeMainframeClear).toBe(true);
    expect(firstClear.updatedSave.defeatedBosses).toContain('mainframe');
    expect(firstClear.updatedSave.autopilotEnabled).toBe(true);
    expect(firstClear.summary.earned.omega).toBeGreaterThanOrEqual(25);

    // R5 OC Promotion Rule: Boss 1-3 (sentinel/nexus/warden) and normal arena OC runs award OMEGA but NEVER advance maxOverclockCleared
    for (const nonFinalBoss of ['sentinel', 'nexus', 'warden'] as const) {
      const ocNonFinal = runBossToKill(
        { ...firstClear.updatedSave, maxOverclockCleared: 0 },
        nonFinalBoss,
        1
      );
      expect(ocNonFinal.summary.bossDefeated).toBe(true);
      expect(ocNonFinal.summary.overclockTierAdvanced).toBe(false);
      expect(ocNonFinal.updatedSave.maxOverclockCleared).toBe(0);
      expect(ocNonFinal.summary.earned.omega).toBeGreaterThan(0);
    }

    // Normal OC arena run awards OMEGA without advancing maxOverclockCleared
    let arenaOcResult: { summary: RunSummary; updatedSave: SaveState } | null = null;
    const arenaOcEngine = new BreachEngine({
      onRunEnd: (res) => {
        arenaOcResult = { summary: res.summary, updatedSave: res.updatedSave };
      },
    });
    arenaOcEngine.startRun({
      save: { ...firstClear.updatedSave, maxOverclockCleared: 0 },
      endlessOverclockLevel: 1,
    });
    arenaOcEngine.abortRun();
    expect(arenaOcResult!.summary.overclockTierAdvanced).toBe(false);
    expect(arenaOcResult!.updatedSave.maxOverclockCleared).toBe(0);
    expect(arenaOcResult!.summary.earned.omega).toBeGreaterThan(0);

    // ONLY MAINFRAME ZERO at current OC tier advances maxOverclockCleared!
    const oc1Mainframe = runBossToKill(
      { ...firstClear.updatedSave, maxOverclockCleared: 0 },
      'mainframe',
      1
    );
    expect(oc1Mainframe.summary.bossDefeated).toBe(true);
    expect(oc1Mainframe.summary.overclockTierAdvanced).toBe(true);
    expect(oc1Mainframe.updatedSave.maxOverclockCleared).toBe(1);
    expect(oc1Mainframe.summary.earned.omega).toBeGreaterThan(0);
  });

  it('verifies Smart Autopilot AI target hunting, hazard evasion, Wave 1->5 Elites, and new Act 2-4 weapons', () => {
    const save = makeMaxedSave({ autopilotEnabled: true });
    save.skillLevels.omega_power = 0;
    let ended = false;
    const engine = new BreachEngine({
      onRunEnd: () => {
        ended = true;
      },
    });
    // Use MAINFRAME ZERO at OC 6 so the Boss stays alive throughout the autopilot & hazard probe
    engine.startRun({ save, bossId: 'mainframe', endlessOverclockLevel: 6 });
    expect(engine.autopilotEnabled).toBe(true);
    expect(engine.boss.active).toBe(true);

    // Place cursor far from active pylons, let autopilot steer toward pylons
    engine.setCursor(100, 100, true);
    (engine as unknown as { manualOverrideTimer: number }).manualOverrideTimer = 0;
    const startX = engine.cursorX;
    const startY = engine.cursorY;
    runSteps(engine, 0.6, 0.05);
    expect(Math.hypot(engine.cursorX - startX, engine.cursorY - startY)).toBeGreaterThan(30);

    // Inject active crimson corruption zone directly on cursor -> cursorInHazard & extra drain detected
    const haz = engine.hazards[0];
    haz.active = true;
    haz.kind = 'zone';
    haz.x = engine.cursorX;
    haz.y = engine.cursorY;
    haz.radius = 95;
    haz.telegraphTimer = 0;
    haz.activeTimer = 2.0;
    engine.setAutopilot(false);
    engine.hitstopTimer = 0;
    engine.update(0.05);
    expect(engine.cursorInHazard).toBe(true);

    // Enable autopilot -> actively steers out of the corruption zone!
    engine.setAutopilot(true);
    runSteps(engine, 0.7, 0.05);
    const distFromZone = Math.hypot(engine.cursorX - haz.x, engine.cursorY - haz.y);
    expect(distFromZone).toBeGreaterThan(70);

    // Normal Wave 1->5 run spawns Elites, fires new weapons (Railgun, Rift, Barrage, Ricochet, Mirrors)
    const arenaEngine = new BreachEngine({ onRunEnd: () => {} });
    arenaEngine.startRun({ save });
    expect(arenaEngine.mirrors.length).toBeGreaterThan(0);
    runSteps(arenaEngine, 18, 0.05);
    const hud = arenaEngine.getHudSnapshot();
    expect(hud.currentWave).toBeGreaterThanOrEqual(2);
    expect(hud.nodesDestroyed).toBeGreaterThan(20);
    expect(Number.isFinite(hud.currentDps)).toBe(true);
    expect(ended).toBe(false);
  });

  it('tracks growthPct correctly for normal runs, 0-BIT early aborts, and boss runs', () => {
    let lastRes: { summary: RunSummary; updatedSave: SaveState } | null = null;
    const engine = new BreachEngine({
      onRunEnd: (res) => {
        lastRes = { summary: res.summary, updatedSave: res.updatedSave };
      },
    });

    const save1 = createInitialSave();
    save1.prevNormalRunBit = 100;
    engine.startRun({ save: save1 });
    (engine as unknown as { earned: { bit: number; core: number; quantum: number } }).earned.bit = 150;
    engine.abortRun();

    expect(lastRes!.summary.growthPct).toBe(50);
    expect(lastRes!.updatedSave.prevNormalRunBit).toBe(150);

    // 0-BIT early abort must produce growthPct === null and NOT overwrite prevNormalRunBit
    engine.startRun({ save: lastRes!.updatedSave });
    engine.abortRun();
    expect(lastRes!.summary.earned.bit).toBe(0);
    expect(lastRes!.summary.growthPct).toBeNull();
    expect(lastRes!.updatedSave.prevNormalRunBit).toBe(150);

    // Boss run must produce growthPct === null and NOT overwrite prevNormalRunBit
    const bossSave = { ...lastRes!.updatedSave };
    bossSave.skillLevels.proto_boss_1 = 1;
    engine.startRun({ save: bossSave, bossId: 'sentinel' });
    (engine as unknown as { earned: { bit: number; core: number; quantum: number } }).earned.bit = 9999;
    engine.abortRun();
    expect(lastRes!.summary.growthPct).toBeNull();
    expect(lastRes!.updatedSave.prevNormalRunBit).toBe(150);
  });

  it('preserves mid-run engine.updateSettings(...) changes in updatedSave.settings on abortRun() and natural finishRun()', () => {
    let lastUpdatedSave: SaveState | null = null;
    const engine = new BreachEngine({
      onRunEnd: (res) => {
        lastUpdatedSave = res.updatedSave;
      },
    });

    // 1. Mid-run settings update preserved on abortRun()
    const save1 = createInitialSave();
    engine.startRun({ save: save1 });
    engine.updateSettings({
      ...save1.settings,
      autoShowSummary: false,
      showDamageNumbers: false,
      sfxVolume: 0.25,
      bgmVolume: 0.6,
      sfxMuted: true,
      bgmMuted: false,
      shakeEnabled: false,
      shakeIntensity: 0.15,
      glowQuality: 'low',
      particleDensity: 'medium',
      vfxIntensity: 'minimal',
      bossClarityMode: false,
      gameSpeed: 1,
    });
    engine.abortRun();

    expect(lastUpdatedSave).not.toBeNull();
    expect(lastUpdatedSave!.settings).toEqual({
      sfxVolume: 0.25,
      bgmVolume: 0.6,
      sfxMuted: true,
      bgmMuted: false,
      shakeEnabled: false,
      shakeIntensity: 0.15,
      glowQuality: 'low',
      particleDensity: 'medium',
      vfxIntensity: 'minimal',
      bossClarityMode: false,
      showDamageNumbers: false,
      autoShowSummary: false,
      gameSpeed: 1,
    });
    // Source save object must remain unmutated
    expect(save1.settings.autoShowSummary).toBe(true);
    expect(save1.settings.showDamageNumbers).toBe(true);

    // 2. Mid-run settings update preserved on natural timer expiration finishRun()
    lastUpdatedSave = null;
    const save2 = createInitialSave();
    engine.startRun({ save: save2 });
    engine.updateSettings({
      ...save2.settings,
      autoShowSummary: false,
      showDamageNumbers: false,
      sfxVolume: 0.1,
    });
    runSteps(engine, 25, 0.05);

    expect(engine.isRunning()).toBe(false);
    expect(lastUpdatedSave).not.toBeNull();
    expect(lastUpdatedSave!.settings.autoShowSummary).toBe(false);
    expect(lastUpdatedSave!.settings.showDamageNumbers).toBe(false);
    expect(lastUpdatedSave!.settings.sfxVolume).toBe(0.1);
  });

  it('spot-checks real BreachEngine Run 1, mid-game, and late-game DPS & economy progression', () => {
    withDeterministicRandom(424242, () => {
      const runEngineSession = (save: SaveState, bossId?: BossId) => {
        let result: { summary: RunSummary; updatedSave: SaveState } | null = null;
        const engine = new BreachEngine({
          onRunEnd: (res) => {
            result = { summary: res.summary, updatedSave: res.updatedSave };
          },
        });
        engine.startRun({ save, bossId });
        if (bossId) {
          let t = 0;
          while (engine.isRunning() && t < 75) {
            const pylon = engine.pylons.find((p) => p.active);
            const tx = pylon ? pylon.x : engine.boss.active ? engine.boss.x : 600;
            const ty = pylon ? pylon.y : engine.boss.active ? engine.boss.y : 380;
            engine.setCursor(tx, ty, true);
            if (engine.empCharge >= 100) engine.triggerEmp();
            engine.update(0.05);
            t += 0.05;
          }
        } else {
          playActiveBotRun(engine, 140, 0.05);
        }
        return result!;
      };

      // 1. Run 1 (Initial save): active bot targets nodes & DRAIN_SENTRY, lasts ~14-18s and earns initial BIT
      const run1 = runEngineSession(createInitialSave());
      expect(run1.summary.durationSec).toBeGreaterThanOrEqual(13.5);
      expect(run1.summary.nodesDestroyed).toBeGreaterThanOrEqual(5);
      expect(run1.summary.earned.bit).toBeGreaterThanOrEqual(8);

      // 2. Act 1 Peak (Sentinel-ready build): breaks Pylons & beats FIREWALL SENTINEL (10.5M HP in 50s)
      const midSave = createInitialSave();
      midSave.skillLevels = {
        root_breach: 5,
        off_pulse_amp: 8,
        off_aura_radius: 6,
        off_tick_rate: 6,
        off_crit_core: 6,
        off_auto_laser: 5,
        off_armor_shred: 5,
        eco_bit_harvester: 6,
        eco_magnet: 4,
        eco_spawn_density: 5,
        stb_capacitor: 5,
        stb_emp_unlock: 5,
        stb_emp_dynamo: 5,
        stb_overdrive: 5,
        aut_chain_spark: 6,
        aut_hunter_drone: 5,
        aut_drone_ai: 5,
        proto_combo_hold: 5,
        proto_sector_2: 1,
        proto_sync_matrix: 6,
        proto_hyper_clock: 5,
        proto_boss_1: 1,
      };
      const sentinelRun = runEngineSession(midSave, 'sentinel');
      expect(sentinelRun.summary.bossDefeated).toBe(true);
      expect(sentinelRun.summary.earned.core).toBeGreaterThanOrEqual(26);

      // 3. Late-game (Mainframe-ready build): breaks 5 Pylons & beats MAINFRAME ZERO
      const lateSave = makeMaxedSave({
        defeatedBosses: ['sentinel', 'nexus', 'warden'],
      });
      const mainframeRun = runEngineSession(lateSave, 'mainframe');
      expect(mainframeRun.summary.bossDefeated).toBe(true);
      expect(mainframeRun.summary.peakDps).toBeGreaterThan(100_000_000);
      expect(mainframeRun.summary.earned.quantum).toBeGreaterThanOrEqual(4500);
      expect(mainframeRun.summary.earned.omega).toBeGreaterThanOrEqual(25);
    });
  });
});

describe('NEON BREACH — Audio & Renderer Compliance Probes', () => {
  it('NeonAudioEngine is safe in Node without AudioContext and enforces <= 16 voices under spam', () => {
    const nodeAudio = new NeonAudioEngine();
    expect(() => {
      nodeAudio.unlock();
      nodeAudio.setVolume(0.75);
      nodeAudio.playHit(true, true, 50);
      nodeAudio.playNodeDestroy(true, 30);
      nodeAudio.playShardPickup('quantum');
      nodeAudio.playEmpBlast(false);
      nodeAudio.playZap(20);
      nodeAudio.playBossAlert();
      nodeAudio.playBossPhase(2);
      nodeAudio.playVictory(true);
      nodeAudio.playUpgrade(3);
      nodeAudio.playError();
      nodeAudio.setMuted(true);
      nodeAudio.setMuted(false);
      nodeAudio.dispose();
    }).not.toThrow();
    expect(nodeAudio.getActiveVoiceCount()).toBe(0);

    const makeParam = () => ({
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
    });
    class MockAudioContext {
      currentTime = 0;
      sampleRate = 44100;
      state: AudioContextState = 'running';
      destination = {};
      resume = vi.fn().mockResolvedValue(undefined);
      close = vi.fn().mockResolvedValue(undefined);
      createGain = () => ({ gain: makeParam(), connect: vi.fn(), disconnect: vi.fn() });
      createDynamicsCompressor = () => ({
        threshold: makeParam(),
        knee: makeParam(),
        ratio: makeParam(),
        attack: makeParam(),
        release: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      });
      createBiquadFilter = () => ({
        type: 'lowpass',
        Q: makeParam(),
        frequency: makeParam(),
        connect: vi.fn(),
      });
      createBuffer = (_ch: number, len: number) => ({
        sampleRate: 44100,
        getChannelData: () => new Float32Array(len),
      });
      createOscillator = () => ({
        type: 'sine',
        frequency: makeParam(),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as null | (() => void),
      });
      createBufferSource = () => ({
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as null | (() => void),
      });
    }

    const origWindow = (globalThis as Record<string, unknown>).window;
    (globalThis as Record<string, unknown>).window = { AudioContext: MockAudioContext };
    const engineAudio = new NeonAudioEngine();
    try {
      engineAudio.unlock();
      engineAudio.setVolume(0.8);

      for (let i = 0; i < 40; i++) {
        engineAudio.playNodeDestroy(true, i);
      }
      expect(engineAudio.getActiveVoiceCount()).toBeLessThanOrEqual(MAX_LOW_PRIORITY_VOICES);

      for (let i = 0; i < 10; i++) {
        engineAudio.playEmpBlast(false);
        engineAudio.playVictory(true);
      }
      expect(engineAudio.getActiveVoiceCount()).toBeLessThanOrEqual(MAX_VOICES);
      expect(engineAudio.getActiveVoiceCount()).toBe(MAX_VOICES);

      engineAudio.dispose();
      expect(engineAudio.getActiveVoiceCount()).toBe(0);
    } finally {
      if (origWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = origWindow;
      }
    }
  });

  it('BreachRenderer and GlowCache never set ctx.shadowBlur during full-scene render', () => {
    let shadowBlurWrites = 0;
    const makeMockCtx = (width: number, height: number) => {
      const grad = { addColorStop: vi.fn() };
      const ctx: Record<string, unknown> = {
        canvas: { width, height },
        globalCompositeOperation: 'source-over',
        globalAlpha: 1,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'butt',
        lineJoin: 'miter',
        lineDashOffset: 0,
        font: '',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        setTransform: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        scale: vi.fn(),
        beginPath: vi.fn(),
        closePath: vi.fn(),
        rect: vi.fn(),
        clip: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        clearRect: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        fillText: vi.fn(),
        setLineDash: vi.fn(),
        drawImage: vi.fn(),
        createRadialGradient: vi.fn(() => grad),
      };
      Object.defineProperty(ctx, 'shadowBlur', {
        get: () => 0,
        set: () => {
          shadowBlurWrites++;
        },
      });
      return ctx as unknown as CanvasRenderingContext2D;
    };

    const origOffscreen = (globalThis as Record<string, unknown>).OffscreenCanvas;
    class MockOffscreenCanvas {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
      getContext = () => makeMockCtx(this.width, this.height);
    }
    (globalThis as Record<string, unknown>).OffscreenCanvas = MockOffscreenCanvas;

    try {
      const cache = new GlowCache('high');
      const mainCtx = makeMockCtx(1200, 760);
      cache.drawGlow(mainCtx, '#00f0ff', 100, 100, 32, 0.5);
      expect(shadowBlurWrites).toBe(0);

      const engine = new BreachEngine({ onRunEnd: () => {} });
      const save = makeMaxedSave();
      engine.startRun({ save, bossId: 'mainframe' });
      engine.empCharge = 100;
      engine.triggerEmp();
      engine.hitstopTimer = 0;
      runSteps(engine, 0.25, 0.05);

      const renderer = new BreachRenderer();
      renderer.render(mainCtx, engine, save.settings, 1200, 760, 1.5);
      expect(shadowBlurWrites).toBe(0);
    } finally {
      if (origOffscreen === undefined) {
        delete (globalThis as Record<string, unknown>).OffscreenCanvas;
      } else {
        (globalThis as Record<string, unknown>).OffscreenCanvas = origOffscreen;
      }
    }
  });
});

describe('NEON BREACH v3.0 — R2 VFX Pools, R3 Audio, R5 Substep & v2->v3 Save Migration', () => {
  it('enforces MAX_SUBSTEP_DT = 0.025, locks speed to 1x pre-Mainframe, and matches update(dt, 4) vs 4x update(dt, 1)', () => {
    expect(MAX_SUBSTEP_DT).toBe(0.025);

    // 1. Pre-Mainframe clear locks speed to 1x even when 4x is requested
    const preSave = createInitialSave();
    preSave.settings.gameSpeed = 4;
    const lockedEngine = new BreachEngine({ onRunEnd: () => {} });
    lockedEngine.startRun({ save: preSave });
    expect(lockedEngine.getHudSnapshot().gameSpeed).toBe(1);
    lockedEngine.setGameSpeed(4);
    expect(lockedEngine.getHudSnapshot().gameSpeed).toBe(1);
    lockedEngine.update(0.05, 4);
    expect(lockedEngine.getHudSnapshot().gameSpeed).toBe(1);
    expect(lockedEngine.getHudSnapshot().elapsed).toBeCloseTo(0.05, 6);

    // 2. Post-Mainframe: update(dt, 4) matches 4x update(dt, 1) deterministically
    const postSave = makeMaxedSave({ autopilotEnabled: false });
    postSave.settings.gameSpeed = 1;

    const runStepSequence = (speedMode: 1 | 4) => {
      return withDeterministicRandom(987654, () => {
        const engine = new BreachEngine({ onRunEnd: () => {} });
        engine.startRun({ save: postSave });
        engine.setCursor(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, true);

        const frameDt = 0.05;
        const frames = 20; // 4x -> 4.0s sim time; 1x -> 4*20 frames = 4.0s sim time
        for (let f = 0; f < frames; f++) {
          if (speedMode === 4) {
            engine.update(frameDt, 4);
          } else {
            for (let k = 0; k < 4; k++) {
              engine.update(frameDt, 1);
            }
          }
        }
        return {
          hud: engine.getHudSnapshot(),
          orbitalAngle: engine.orbitalAngle,
          activeNodes: engine.nodes.filter((n) => n.active).length,
          activeShards: engine.shards.filter((s) => s.active).length,
        };
      });
    };

    const res4x = runStepSequence(4);
    const res1x = runStepSequence(1);

    expect(res4x.hud.gameSpeed).toBe(4);
    expect(res1x.hud.gameSpeed).toBe(1);
    expect(res4x.hud.elapsed).toBeCloseTo(res1x.hud.elapsed, 6);
    expect(res4x.hud.timeRemaining).toBeCloseTo(res1x.hud.timeRemaining, 6);
    expect(res4x.hud.nodesDestroyed).toBe(res1x.hud.nodesDestroyed);
    expect(res4x.hud.earned).toEqual(res1x.hud.earned);
    expect(res4x.orbitalAngle).toBeCloseTo(res1x.orbitalAngle, 6);
    expect(res4x.activeNodes).toBe(res1x.activeNodes);

    // Also verify non-multiple dt (0.02s * 4 = 0.08s -> substeps 0.025*3 + 0.005) matches timing tightly
    const engineA = new BreachEngine({ onRunEnd: () => {} });
    const engineB = new BreachEngine({ onRunEnd: () => {} });
    withDeterministicRandom(555111, () => {
      engineA.startRun({ save: postSave });
      engineA.update(0.02, 4);
    });
    withDeterministicRandom(555111, () => {
      engineB.startRun({ save: postSave });
      for (let k = 0; k < 4; k++) engineB.update(0.02, 1);
    });
    expect(engineA.getHudSnapshot().elapsed).toBeCloseTo(0.08, 6);
    expect(engineB.getHudSnapshot().elapsed).toBeCloseTo(0.08, 6);
    expect(engineA.orbitalAngle).toBeCloseTo(engineB.orbitalAngle, 6);
  });

  it('auto-migrates neon_breach_save_v2 to v3 via loadSave(), supports NB3:/NB2: import, rejects NB1:, and resetSave() avoids re-migration', () => {
    const store = new Map<string, string>();
    const origLocalStorage = (globalThis as Record<string, unknown>).localStorage;
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    };

    try {
      const legacyV2 = {
        version: 2,
        resources: { bit: 54321, core: 88, quantum: 12, omega: 3 },
        skillLevels: { root_breach: 5, off_pulse_amp: 6, proto_boss_1: 1 },
        defeatedBosses: ['sentinel'],
        bossBestTimes: { sentinel: 35.2 },
        unlockedAchievements: ['ach_first_breach', 'ach_boss_1'],
        stats: {
          totalPlayTimeSec: 1200,
          totalRuns: 24,
          totalNodesDestroyed: 3100,
          totalElitesDestroyed: 28,
          totalBossStaggers: 4,
          totalBitEarned: 99999,
          totalCoreEarned: 120,
          totalQuantumEarned: 15,
          totalOmegaEarned: 3,
          bestCombo: 95,
          bestRunBit: 8400,
          bestDps: 450000,
          totalEmpUsed: 19,
          clearTimeSec: null,
        },
        lastRun: null,
        prevNormalRunBit: 6200,
        endlessOverclockLevel: 0,
        maxOverclockCleared: 0,
        autopilotEnabled: false,
        autoLoopEnabled: true,
        settings: {
          sfxVolume: 0.72,
          shakeIntensity: 0.85,
          glowQuality: 'medium',
          particleDensity: 'high',
          showDamageNumbers: false,
          autoShowSummary: true,
        },
      };

      store.set(LEGACY_V2_STORAGE_KEY, JSON.stringify(legacyV2));

      const migrated = loadSave();
      expect(migrated.version).toBe(3);
      expect(migrated.resources).toEqual({ bit: 54321, core: 88, quantum: 12, omega: 3 });
      expect(migrated.defeatedBosses).toEqual(['sentinel']);
      expect(migrated.skillLevels.off_pulse_amp).toBe(6);
      expect(migrated.autoLoopEnabled).toBe(true);
      // Untouched v2 default 0.85 softens to v3 default (0.35 in Node without reduced-motion)
      expect(migrated.settings.shakeEnabled).toBe(true);
      expect(migrated.settings.shakeIntensity).toBe(0.35);
      expect(migrated.settings.sfxVolume).toBe(0.72);
      expect(migrated.settings.bgmVolume).toBe(0.45);
      expect(migrated.settings.sfxMuted).toBe(false);
      expect(migrated.settings.bgmMuted).toBe(false);
      expect(migrated.settings.vfxIntensity).toBe('full');
      expect(migrated.settings.bossClarityMode).toBe(true);
      expect(migrated.settings.gameSpeed).toBe(1);
      expect(migrated.settings.showDamageNumbers).toBe(false);

      // Persisted to v3 key while preserving v2 backup key
      expect(store.has(STORAGE_KEY)).toBe(true);
      expect(store.has(LEGACY_V2_STORAGE_KEY)).toBe(true);

      // NB2: export code with shakeIntensity: 0 migrates to shakeEnabled: false, shakeIntensity: 0.35
      const v2ZeroShake = {
        ...legacyV2,
        settings: { ...legacyV2.settings, shakeIntensity: 0 },
      };
      const nb2Code = 'NB2:' + btoa(JSON.stringify(v2ZeroShake));
      const importedNb2 = importSaveCode(nb2Code);
      expect(importedNb2).not.toBeNull();
      expect(importedNb2!.version).toBe(3);
      expect(importedNb2!.settings.shakeEnabled).toBe(false);
      expect(importedNb2!.settings.shakeIntensity).toBe(0.35);

      // NB3: round-trip works & NB1: is rejected
      const nb3Code = exportSaveCode(migrated);
      expect(nb3Code.startsWith('NB3:')).toBe(true);
      expect(importSaveCode(nb3Code)).toEqual(migrated);
      expect(
        importSaveCode('NB1:' + btoa(JSON.stringify({ version: 1, resources: { bit: 10 }, skillLevels: {} })))
      ).toBeNull();

      // resetSave() writes clean v3 and subsequent loadSave() does NOT re-migrate v2
      const fresh = resetSave();
      expect(fresh.version).toBe(3);
      expect(fresh.resources.bit).toBe(0);
      const reloaded = loadSave();
      expect(reloaded.version).toBe(3);
      expect(reloaded.resources.bit).toBe(0);
      expect(reloaded.defeatedBosses).toEqual([]);
    } finally {
      if (origLocalStorage === undefined) {
        delete (globalThis as Record<string, unknown>).localStorage;
      } else {
        (globalThis as Record<string, unknown>).localStorage = origLocalStorage;
      }
    }
  });

  it('enforces zero ctx.shadowBlur writes in glowCache.ts & renderer.ts and verifies RailgunCharge, Ricochet trail & Shockwave kind', async () => {
    // 1. Static source check: 0 assignments to shadowBlur in glowCache.ts and renderer.ts
    const loadNodeMod = <T>(spec: string): Promise<T> => import(/* @vite-ignore */ spec) as Promise<T>;
    const fs = await loadNodeMod<{ readFileSync: (p: string | URL, enc: 'utf8') => string }>('node:fs');
    const glowSrc = fs.readFileSync(new URL('./glowCache.ts', import.meta.url), 'utf8');
    const rendererSrc = fs.readFileSync(new URL('./renderer.ts', import.meta.url), 'utf8');
    expect(glowSrc.match(/shadowBlur\s*=/g)).toBeNull();
    expect(rendererSrc.match(/shadowBlur\s*=/g)).toBeNull();

    // 2. RailgunCharge 0.16s telegraph locks ray before firing + ShockwaveEffect.kind + RicochetShard trail
    const engine = new BreachEngine({ onRunEnd: () => {} });
    const save = makeMaxedSave({ autopilotEnabled: false });
    engine.startRun({ save });
    for (const n of engine.nodes) n.active = false;

    const internal = engine as unknown as {
      spawnNodeAt: (type: 'FIREWALL_BLOCK', x: number, y: number) => void;
      spawnSingularityRift: () => void;
      railgunTimer: number;
    };
    internal.spawnNodeAt('FIREWALL_BLOCK', 900, 380);
    const targetNode = engine.nodes.find((n) => n.active)!;
    targetNode.hp = 1e12;
    targetNode.maxHp = 1e12;
    targetNode.vx = 0;
    targetNode.vy = 0;

    engine.setCursor(300, 380, true);
    internal.railgunTimer = 0.01;
    engine.update(0.02);

    const activeCharge = engine.railgunCharges.find((c) => c.active);
    expect(activeCharge).toBeDefined();
    expect(activeCharge!.maxTimer).toBeCloseTo(0.16, 5);
    expect(activeCharge!.x1).toBe(300);
    expect(activeCharge!.y1).toBe(380);

    // Move cursor away during charge; beam still fires from locked charge origin!
    engine.setCursor(100, 100, true);
    runSteps(engine, 0.2, 0.02);
    const railgunBeam = engine.beams.find((b) => b.active && b.kind === 'railgun');
    expect(railgunBeam).toBeDefined();
    expect(railgunBeam!.x1).toBe(300);
    expect(railgunBeam!.y1).toBe(380);
    expect(engine.shockwaves.some((sw) => sw.active && sw.kind === 'standard')).toBe(true);

    // EMP & Supernova shockwave kinds
    engine.empCharge = 100;
    engine.triggerEmp();
    expect(engine.shockwaves.some((sw) => sw.active && sw.kind === 'emp')).toBe(true);
    expect(engine.shockwaves.some((sw) => sw.active && sw.kind === 'supernova')).toBe(true);

    // Singularity Rift collapse spawns 'implosion' shockwave
    internal.spawnSingularityRift();
    const rift = engine.rifts.find((r) => r.active)!;
    rift.life = 0.01;
    engine.hitstopTimer = 0;
    engine.update(0.02);
    expect(engine.shockwaves.some((sw) => sw.active && sw.kind === 'implosion')).toBe(true);

    // RicochetShard trail updates up to 6 entries
    const rSlot = engine.ricochets[0];
    rSlot.active = true;
    rSlot.x = 200;
    rSlot.y = 200;
    rSlot.vx = 400;
    rSlot.vy = 100;
    rSlot.damage = 10;
    rSlot.bouncesLeft = 2;
    rSlot.lastHitId = -1;
    rSlot.life = 1.0;
    rSlot.trailCount = 1;
    rSlot.trailX[0] = 200;
    rSlot.trailY[0] = 200;
    runSteps(engine, 0.12, 0.02);
    expect(rSlot.trailCount).toBeGreaterThanOrEqual(4);
    expect(rSlot.trailCount).toBeLessThanOrEqual(6);
  });

  it('verifies R3 NeonAudioEngine BGM/SFX controls, setBgmTheme crossfade state, and Node headless safety', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (err: unknown) => unhandled.push(err);
    const nodeProc = (
      globalThis as unknown as {
        process?: {
          on: (ev: string, fn: (err: unknown) => void) => void;
          off: (ev: string, fn: (err: unknown) => void) => void;
        };
      }
    ).process;
    nodeProc?.on('unhandledRejection', onUnhandled);

    try {
      // 1. Headless Node safety with new v3 methods
      const nodeAudio = new NeonAudioEngine();
      expect(() => {
        nodeAudio.unlock();
        nodeAudio.setBgmTheme('tree');
        nodeAudio.setSfxVolume(0.5);
        nodeAudio.setBgmVolume(0.3);
        nodeAudio.setSfxMuted(true);
        nodeAudio.setBgmMuted(true);
        nodeAudio.playRailgunCharge();
        nodeAudio.playRiftImplode();
        nodeAudio.playUiClick();
        nodeAudio.dispose();
      }).not.toThrow();
      expect(nodeAudio.getSfxVolume()).toBe(0);
      expect(nodeAudio.getBgmVolume()).toBe(0);

      // 2. Mock AudioContext + BGM crossfade & mute controls
      const makeParam = () => ({
        value: 1,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        setTargetAtTime: vi.fn(),
        cancelScheduledValues: vi.fn(),
      });
      const createdSources: Array<{ stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn>; loop: boolean }> = [];

      class MockAudioContext {
        currentTime = 0;
        sampleRate = 44100;
        state: AudioContextState = 'running';
        destination = {};
        resume = vi.fn().mockResolvedValue(undefined);
        close = vi.fn().mockResolvedValue(undefined);
        decodeAudioData = vi.fn().mockResolvedValue({ duration: 4.0, sampleRate: 44100 });
        createGain = () => ({ gain: makeParam(), connect: vi.fn(), disconnect: vi.fn() });
        createDynamicsCompressor = () => ({
          threshold: makeParam(),
          knee: makeParam(),
          ratio: makeParam(),
          attack: makeParam(),
          release: makeParam(),
          connect: vi.fn(),
          disconnect: vi.fn(),
        });
        createBiquadFilter = () => ({
          type: 'lowpass',
          Q: makeParam(),
          frequency: makeParam(),
          connect: vi.fn(),
        });
        createBuffer = (_ch: number, len: number) => ({
          duration: len / 44100,
          sampleRate: 44100,
          getChannelData: () => new Float32Array(len),
        });
        createOscillator = () => ({
          type: 'sine',
          frequency: makeParam(),
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          onended: null as null | (() => void),
        });
        createBufferSource = () => {
          const src = {
            buffer: null,
            playbackRate: makeParam(),
            loop: false,
            connect: vi.fn(),
            start: vi.fn(),
            stop: vi.fn(),
            disconnect: vi.fn(),
            onended: null as null | (() => void),
          };
          createdSources.push(src);
          return src;
        };
      }

      const origWindow = (globalThis as Record<string, unknown>).window;
      const origFetch = globalThis.fetch;
      (globalThis as Record<string, unknown>).window = { AudioContext: MockAudioContext };
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(16),
      }) as unknown as typeof fetch;

      const audioEngine = new NeonAudioEngine();
      try {
        audioEngine.setSfxVolume(0.75);
        expect(audioEngine.getSfxVolume()).toBe(0.75);
        expect(audioEngine.getVolume()).toBe(0.75);
        audioEngine.setSfxMuted(true);
        expect(audioEngine.isSfxMuted()).toBe(true);
        expect(audioEngine.isMuted()).toBe(true);
        audioEngine.setMuted(false);
        expect(audioEngine.isSfxMuted()).toBe(false);

        audioEngine.setBgmVolume(0.4);
        expect(audioEngine.getBgmVolume()).toBe(0.4);
        audioEngine.setBgmMuted(true);
        expect(audioEngine.isBgmMuted()).toBe(true);
        audioEngine.setBgmMuted(false);
        expect(audioEngine.getBgmVolume()).toBe(0.4);

        audioEngine.setBgmTheme('tree');
        audioEngine.unlock();
        await new Promise((r) => setTimeout(r, 20));

        expect(createdSources.length).toBeGreaterThanOrEqual(1);
        expect(createdSources[0].loop).toBe(true);

        // Rapid crossfades tree -> arena -> boss stop stale fading deck cleanly
        audioEngine.setBgmTheme('arena');
        audioEngine.setBgmTheme('boss');
        expect(createdSources[0].stop).toHaveBeenCalled();

        audioEngine.setBgmTheme('none');
        audioEngine.dispose();
        expect(audioEngine.getActiveVoiceCount()).toBe(0);
      } finally {
        globalThis.fetch = origFetch;
        if (origWindow === undefined) {
          delete (globalThis as Record<string, unknown>).window;
        } else {
          (globalThis as Record<string, unknown>).window = origWindow;
        }
      }

      await new Promise((r) => setTimeout(r, 10));
      expect(unhandled).toEqual([]);
    } finally {
      nodeProc?.off('unhandledRejection', onUnhandled);
    }
  });

  it('recovers from corrupted neon_breach_save_v3 JSON by migrating valid v2 and sanitizes array stats', () => {
    const store = new Map<string, string>();
    const origLocalStorage = (globalThis as Record<string, unknown>).localStorage;
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    };

    try {
      const legacyV2WithArrayStats = {
        version: 2,
        resources: { bit: 7777, core: 14, quantum: 2, omega: 0 },
        skillLevels: { root_breach: 3, off_pulse_amp: 4 },
        defeatedBosses: ['sentinel'],
        bossBestTimes: { sentinel: 34.5 },
        unlockedAchievements: ['ach_first_breach'],
        stats: ['corrupted_array_entry', 999],
        settings: {
          sfxVolume: 0.55,
          shakeIntensity: 0.85,
        },
      };

      store.set(STORAGE_KEY, '{broken');
      store.set(LEGACY_V2_STORAGE_KEY, JSON.stringify(legacyV2WithArrayStats));

      const recovered = loadSave();
      expect(recovered.version).toBe(3);
      expect(recovered.resources).toEqual({ bit: 7777, core: 14, quantum: 2, omega: 0 });
      expect(recovered.defeatedBosses).toEqual(['sentinel']);
      expect(Array.isArray(recovered.stats)).toBe(false);
      expect((recovered.stats as unknown as Record<string, unknown>)['0']).toBeUndefined();
      expect(recovered.stats.totalRuns).toBe(0);
      expect(recovered.stats.clearTimeSec).toBeNull();

      // Also verify validateSave/importSaveCode sanitizes array stats on NB3: payloads
      const nb3ArrayStats = {
        ...recovered,
        stats: ['bad_index_0', 'bad_index_1'],
      };
      const imported = importSaveCode('NB3:' + btoa(JSON.stringify(nb3ArrayStats)));
      expect(imported).not.toBeNull();
      expect(Array.isArray(imported!.stats)).toBe(false);
      expect((imported!.stats as unknown as Record<string, unknown>)['0']).toBeUndefined();
      expect(imported!.stats.totalRuns).toBe(0);
    } finally {
      if (origLocalStorage === undefined) {
        delete (globalThis as Record<string, unknown>).localStorage;
      } else {
        (globalThis as Record<string, unknown>).localStorage = origLocalStorage;
      }
    }
  });

  it('keeps 60fps dt=0.016 update(0.016, 4) synchronized with 4x update(0.016, 1) during boss combat with hitstop', () => {
    const postSave = makeMaxedSave({ autopilotEnabled: false });
    postSave.skillLevels.omega_power = 0;

    const runBoss60fps = (speedMode: 1 | 4) => {
      return withDeterministicRandom(20260711, () => {
        const engine = new BreachEngine({ onRunEnd: () => {} });
        engine.startRun({ save: postSave, bossId: 'mainframe', endlessOverclockLevel: 2 });

        const frameDt = 0.016;
        const frames = 90; // 1.44s raw at 4x = 5.76s sim time; 360 frames at 1x = 5.76s sim time
        for (let f = 0; f < frames; f++) {
          const activePylon = engine.pylons.find((p) => p.active);
          const tx = activePylon ? activePylon.x : engine.boss.x;
          const ty = activePylon ? activePylon.y : engine.boss.y;
          engine.setCursor(tx, ty, true);

          if (f === 10 || f === 45) {
            engine.empCharge = 100;
            engine.triggerEmp(); // injects hitstopTimer = 0.045 (non-multiple of 0.016 and 0.025)
          }

          if (speedMode === 4) {
            engine.update(frameDt, 4);
          } else {
            for (let k = 0; k < 4; k++) {
              engine.update(frameDt, 1);
            }
          }
        }

        const hud = engine.getHudSnapshot();
        return {
          elapsed: hud.elapsed,
          timeRemaining: hud.timeRemaining,
          bossHp: engine.boss.hp,
          staggers: engine.boss.staggerTimer,
          shieldsRemaining: engine.boss.shieldsRemaining,
        };
      });
    };

    const res4x = runBoss60fps(4);
    const res1x = runBoss60fps(1);

    expect(Math.abs(res4x.elapsed - res1x.elapsed)).toBeLessThan(1e-6);
    expect(Math.abs(res4x.timeRemaining - res1x.timeRemaining)).toBeLessThan(0.02);
    // Relative boss HP drift stays tight (~0) even across hitstop + substep boundary splits
    const hpRelDiff = Math.abs(res4x.bossHp - res1x.bossHp) / Math.max(1, res1x.bossHp);
    expect(hpRelDiff).toBeLessThan(0.03);
    expect(res4x.shieldsRemaining).toBe(res1x.shieldsRemaining);
  });
});
