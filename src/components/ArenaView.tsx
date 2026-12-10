import {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { audio } from '../game/audio';
import { BOSS_PYLON_DAMAGE_REDUCTION } from '../game/bosses';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  ArenaHudSnapshot,
  BreachEngine,
  getArenaTransform,
} from '../game/engine';
import { formatClock, formatNumber } from '../game/format';
import { BreachRenderer } from '../game/renderer';
import { AchievementDef, BossId, GameSpeed, RunSummary, SaveState } from '../game/types';
import {
  IconAlert,
  IconAuto,
  IconBit,
  IconBolt,
  IconCore,
  IconLoop,
  IconOmega,
  IconQuantum,
  IconSettings,
  IconShield,
  IconSpeed,
} from './Icons';

export interface ArenaViewProps {
  save: SaveState;
  bossId?: BossId;
  paused?: boolean;
  onRunComplete: (result: {
    summary: RunSummary;
    updatedSave: SaveState;
    newlyUnlockedAchievements: AchievementDef[];
    firstTimeMainframeClear: boolean;
  }) => void;
  onToggleAutopilot: () => void;
  onToggleAutoLoop: () => void;
  onCycleGameSpeed: () => void;
  onOpenSettings: () => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function ArenaView({
  save,
  bossId,
  paused = false,
  onRunComplete,
  onToggleAutopilot,
  onToggleAutoLoop,
  onCycleGameSpeed,
  onOpenSettings,
}: ArenaViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BreachEngine | null>(null);
  const rendererRef = useRef<BreachRenderer | null>(null);
  const pausedRef = useRef<boolean>(paused);
  const settingsRef = useRef(save.settings);
  const effectiveSpeedRef = useRef<GameSpeed>(
    save.defeatedBosses.includes('mainframe') ? save.settings.gameSpeed : 1
  );
  const onRunCompleteRef = useRef(onRunComplete);
  const onToggleAutopilotRef = useRef(onToggleAutopilot);
  const onCycleGameSpeedRef = useRef(onCycleGameSpeed);
  const viewportRef = useRef<{ width: number; height: number }>({ width: 1200, height: 760 });

  const [hud, setHud] = useState<ArenaHudSnapshot | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const mainframeDefeated = save.defeatedBosses.includes('mainframe');
    const nextSpeed: GameSpeed = mainframeDefeated ? save.settings.gameSpeed : 1;
    effectiveSpeedRef.current = nextSpeed;
    settingsRef.current = save.settings;
    engineRef.current?.updateSettings(save.settings);
    engineRef.current?.setGameSpeed(nextSpeed);
  }, [save.settings, save.defeatedBosses]);

  useEffect(() => {
    engineRef.current?.setAutopilot(save.autopilotEnabled);
  }, [save.autopilotEnabled]);

  useEffect(() => {
    onRunCompleteRef.current = onRunComplete;
  }, [onRunComplete]);

  useEffect(() => {
    onToggleAutopilotRef.current = onToggleAutopilot;
  }, [onToggleAutopilot]);

  useEffect(() => {
    onCycleGameSpeedRef.current = onCycleGameSpeed;
  }, [onCycleGameSpeed]);

  // ResizeObserver & DPR-scaled backing buffer
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      viewportRef.current = { width, height };
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const backingW = Math.max(1, Math.round(width * dpr));
      const backingH = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
      }
    };

    syncCanvasSize();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncCanvasSize())
        : null;
    ro?.observe(container);
    window.addEventListener('resize', syncCanvasSize);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
    };
  }, []);

  // Engine lifecycle + rAF loop
  useEffect(() => {
    let disposed = false;
    let ended = false;
    let hudSyncAccum = 0;

    const renderer = new BreachRenderer();
    rendererRef.current = renderer;

    const engine = new BreachEngine({
      onHudUpdate: (snapshot) => {
        if (!disposed) setHud(snapshot);
      },
      onRunEnd: (result) => {
        if (disposed || ended) return;
        ended = true;
        onRunCompleteRef.current(result);
      },
    });
    engineRef.current = engine;
    engine.updateSettings(settingsRef.current);
    engine.startRun({
      save,
      bossId,
      endlessOverclockLevel: save.endlessOverclockLevel,
    });
    engine.setGameSpeed(effectiveSpeedRef.current);
    setHud(engine.getHudSnapshot());

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const rawDt = Math.max(0, (now - lastTs) / 1000);
      lastTs = now;
      const dt = Math.min(0.05, rawDt);

      if (!pausedRef.current && engine.isRunning()) {
        engine.update(dt, effectiveSpeedRef.current);
        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.05) {
          hudSyncAccum = 0;
          setHud(engine.getHudSnapshot());
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        const { width, height } = viewportRef.current;
        renderer.render(ctx, engine, settingsRef.current, width, height, now / 1000);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      engineRef.current = null;
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossId]);

  // Keyboard shortcuts isolated from modal dialogs when paused
  useEffect(() => {
    if (paused) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      const engine = engineRef.current;
      if (!engine || !engine.isRunning()) return;

      if (e.code === 'Space') {
        e.preventDefault();
        audio.unlock();
        engine.triggerEmp();
      } else if (e.code === 'KeyA' && engine.getComputedStats().autopilotUnlocked) {
        e.preventDefault();
        onToggleAutopilotRef.current();
      } else if (
        (e.code === 'KeyS' || e.code === 'KeyF') &&
        engine.getComputedStats().autopilotUnlocked
      ) {
        e.preventDefault();
        onCycleGameSpeedRef.current();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        engine.abortRun();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paused]);

  const mapPointerToArena = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const t = getArenaTransform(rect.width, rect.height);
    if (t.scale <= 0) return null;
    return {
      x: clamp((clientX - rect.left - t.offsetX) / t.scale, 0, ARENA_WIDTH),
      y: clamp((clientY - rect.top - t.offsetY) / t.scale, 0, ARENA_HEIGHT),
    };
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pausedRef.current) return;
    const engine = engineRef.current;
    if (!engine) return;
    const pos = mapPointerToArena(e.clientX, e.clientY);
    if (pos) {
      engine.setCursor(pos.x, pos.y, true);
    }
  };

  const handleCanvasPointerLeave = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!engine.autopilotEnabled) {
      engine.setCursor(engine.cursorX, engine.cursorY, false);
    }
  };

  const handleCanvasClick = (e: ReactMouseEvent<HTMLCanvasElement>) => {
    if (pausedRef.current) return;
    audio.unlock();
    const engine = engineRef.current;
    if (!engine || !engine.isRunning()) return;
    const pos = mapPointerToArena(e.clientX, e.clientY);
    if (pos) {
      engine.setCursor(pos.x, pos.y, true);
    }
    engine.triggerEmp();
  };

  const handleAbort = () => {
    if (pausedRef.current) return;
    engineRef.current?.abortRun();
  };

  const timeRem = hud?.timeRemaining ?? 10;
  const timePct = hud && hud.maxTime > 0 ? clamp((hud.timeRemaining / hud.maxTime) * 100, 0, 100) : 100;
  const isDangerTime = timeRem < 5 || Boolean(hud?.cursorInHazard);
  const isWarnTime = !isDangerTime && timeRem < 10;
  const timerStateClass = isDangerTime ? 'is-danger' : isWarnTime ? 'is-warn' : '';

  const empPct = clamp(hud?.empCharge ?? 0, 0, 100);
  const bossPct =
    hud?.boss && hud.boss.maxHp > 0 ? clamp((hud.boss.hp / hud.boss.maxHp) * 100, 0, 100) : 0;
  const barrierReductionPct = Math.round(BOSS_PYLON_DAMAGE_REDUCTION * 100);
  const currentSpeed = hud?.gameSpeed ?? effectiveSpeedRef.current;

  const bossPhaseTicks =
    hud?.boss && hud.boss.phases > 1
      ? Array.from({ length: hud.boss.phases - 1 }, (_, i) => ((i + 1) / hud.boss!.phases) * 100)
      : [];

  return (
    <div ref={containerRef} className="nb-arena-root">
      <canvas
        ref={canvasRef}
        className="nb-arena-canvas"
        aria-label="NEON BREACH 전투 아레나"
        onPointerMove={handleCanvasPointerMove}
        onPointerLeave={handleCanvasPointerLeave}
        onClick={handleCanvasClick}
      />

      {/* Top HUD */}
      <header className="nb-arena-hud-top">
        <div className="nb-hud-cluster">
          <div className="nb-hud-card nb-timer-box">
            <div className="nb-timer-header">
              <span className="nb-stat-label">STABILITY</span>
              {!hud?.boss && (
                <span className="nb-wave-tag">WAVE {hud?.currentWave ?? 1}/5</span>
              )}
              {(hud?.overclockLevel ?? 0) > 0 && (
                <span className="nb-oc-tag">OC {hud?.overclockLevel}</span>
              )}
            </div>
            <div className={`nb-timer-value ${timerStateClass}`}>
              {formatClock(hud?.timeRemaining ?? 0)}
            </div>
            <div className="nb-timer-bar" aria-hidden="true">
              <div className={`nb-timer-fill ${timerStateClass}`} style={{ width: `${timePct}%` }} />
            </div>
          </div>

          <div className="nb-hud-card nb-hud-resources">
            <span className="nb-res-chip nb-res-bit">
              <IconBit size={13} />
              <span>+{formatNumber(hud?.earned.bit ?? 0)}</span>
            </span>
            {(hud?.earned.core ?? 0) > 0 && (
              <span className="nb-res-chip nb-res-core">
                <IconCore size={13} />
                <span>+{formatNumber(hud?.earned.core ?? 0)}</span>
              </span>
            )}
            {(hud?.earned.quantum ?? 0) > 0 && (
              <span className="nb-res-chip nb-res-quantum">
                <IconQuantum size={13} />
                <span>+{formatNumber(hud?.earned.quantum ?? 0)}</span>
              </span>
            )}
            {(hud?.earned.omega ?? 0) > 0 && (
              <span className="nb-res-chip nb-res-omega">
                <IconOmega size={13} />
                <span>+{formatNumber(hud?.earned.omega ?? 0)}</span>
              </span>
            )}
          </div>
        </div>

        <div className="nb-hud-cluster">
          <div className="nb-hud-card nb-hud-telemetry">
            <div>
              <span className="nb-stat-label">COMBO</span>
              <span className="nb-stat-value" style={{ color: 'var(--neon-amber-bright)' }}>
                {hud?.combo ?? 0}x
              </span>
            </div>
            {(hud?.feverTier ?? 0) > 0 && (
              <span className="nb-fever-pill">FEVER T{hud?.feverTier}</span>
            )}
            <span className="nb-hud-divider" aria-hidden="true" />
            <div>
              <span className="nb-stat-label">LIVE DPS</span>
              <span className="nb-stat-value" style={{ color: 'var(--neon-cyan-bright)' }}>
                {formatNumber(hud?.currentDps ?? 0)}
              </span>
            </div>
            <span className="nb-hud-divider" aria-hidden="true" />
            <div>
              <span className="nb-stat-label">NODES</span>
              <span className="nb-stat-value">{formatNumber(hud?.nodesDestroyed ?? 0)}</span>
            </div>
          </div>

          {hud?.autopilotUnlocked && (
            <>
              <button
                type="button"
                className={`nb-btn nb-btn-sm ${currentSpeed > 1 ? 'nb-btn-amber' : ''}`}
                onClick={onCycleGameSpeed}
                title="단축키 S 또는 F: 게임 배속 순환 (1x / 2x / 4x)"
              >
                <IconSpeed size={14} />
                <span>{currentSpeed}x [S]</span>
              </button>
              <button
                type="button"
                className={`nb-btn nb-btn-sm ${hud.autopilotEnabled ? 'nb-btn-primary' : ''}`}
                onClick={onToggleAutopilot}
                title="단축키 A: 스마트 오토에임 토글"
              >
                <IconAuto size={14} />
                <span>AUTO [A] {hud.autopilotEnabled ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                className={`nb-btn nb-btn-sm ${save.autoLoopEnabled ? 'nb-btn-violet' : ''}`}
                onClick={onToggleAutoLoop}
                title="런 종료 후 자동 재침투 토글"
              >
                <IconLoop size={14} />
                <span>LOOP {save.autoLoopEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </>
          )}

          <button type="button" className="nb-btn nb-btn-sm nb-btn-ghost" onClick={onOpenSettings}>
            <IconSettings size={14} />
            <span>설정</span>
          </button>
          <button type="button" className="nb-btn nb-btn-sm nb-btn-crimson" onClick={handleAbort}>
            조기 귀환 (ABORT)
          </button>
        </div>
      </header>

      {/* Boss Bar */}
      {hud?.boss && (
        <section
          className={`nb-boss-hud ${hud.boss.staggerRemaining > 0 ? 'is-stagger' : ''}`}
          aria-label="보스 상태"
        >
          <div className="nb-boss-header">
            <div className="nb-boss-name-group">
              <strong className="nb-boss-title" style={{ color: hud.boss.color }}>
                {hud.boss.name}
              </strong>
              {hud.boss.staggerRemaining > 0 ? (
                <span className="nb-boss-state-pill is-stagger">
                  <IconBolt size={13} />
                  <span>BREACH STAGGER {hud.boss.staggerRemaining.toFixed(1)}s (폭딜!)</span>
                </span>
              ) : hud.boss.barrierActive ? (
                <span className="nb-boss-state-pill is-barrier">
                  <IconShield size={13} />
                  <span>
                    방벽 가동 (-{barrierReductionPct}% 피해) · 파일런 {hud.boss.shieldsRemaining}/
                    {hud.boss.shieldSegments} 파괴!
                  </span>
                </span>
              ) : null}
            </div>
            <span className="nb-mono" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
              PHASE {hud.boss.currentPhase}/{hud.boss.phases} · {formatNumber(hud.boss.hp)} /{' '}
              {formatNumber(hud.boss.maxHp)}
            </span>
          </div>
          <div className="nb-boss-hp-track">
            <div
              className={`nb-boss-hp-fill ${hud.boss.staggerRemaining > 0 ? 'is-stagger' : ''}`}
              style={{ width: `${bossPct}%` }}
            />
            {bossPhaseTicks.map((pct) => (
              <span
                key={pct}
                className="nb-boss-phase-tick"
                style={{ left: `${pct}%` }}
                aria-hidden="true"
              />
            ))}
          </div>
        </section>
      )}

      {/* Hazard Warning Toast Banner */}
      {hud?.cursorInHazard && (
        <div className="nb-hazard-warning" role="status">
          <IconAlert size={16} />
          <span>위험 레이저/오염 구역 감지 — 커서를 회피하세요!</span>
        </div>
      )}

      {/* Bottom HUD: EMP & Overdrive */}
      <footer className="nb-arena-hud-bottom">
        <div className={`nb-emp-meter ${hud?.empReady ? 'is-ready' : ''}`}>
          <div className="nb-emp-header">
            <span
              className="nb-display nb-metric-label-row"
              style={{
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: hud?.empReady ? 'var(--neon-green-bright)' : 'var(--neon-cyan-bright)',
              }}
            >
              <IconBolt size={13} />
              <span>EMP OVERLOAD</span>
            </span>
            <span className="nb-mono" style={{ fontWeight: 700 }}>
              {hud?.empReady ? 'READY [CLICK / SPACE]' : `${Math.floor(empPct)}%`}
            </span>
          </div>
          <div
            className="nb-emp-track"
            role="progressbar"
            aria-label="EMP 충전율"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.floor(empPct)}
          >
            <div className="nb-emp-fill" style={{ width: `${empPct}%` }} />
          </div>
        </div>

        {(hud?.overdriveRemaining ?? 0) > 0 && (
          <div className="nb-overdrive-badge">
            <IconBolt size={15} />
            <span>OVERDRIVE ACTIVE // {(hud?.overdriveRemaining ?? 0).toFixed(1)}s (+55% DMG)</span>
          </div>
        )}
      </footer>
    </div>
  );
}
