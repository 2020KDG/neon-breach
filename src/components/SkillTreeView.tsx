import {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  WheelEvent as ReactWheelEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ACHIEVEMENTS } from '../game/achievements';
import { BOSSES, BOSS_ORDER, OVERCLOCK_MILESTONES } from '../game/bosses';
import { getBitToCoreCost, getCoreToQuantumCost } from '../game/engine';
import { formatClock, formatNumber } from '../game/format';
import {
  SKILL_MAP,
  SKILL_NODES,
  WING_META,
  computeStats,
  getSkillCost,
  isNodeUnlockable,
  isNodeVisible,
} from '../game/skills';
import { BossId, CurrencyType, GameSpeed, SaveState, SkillNodeDef } from '../game/types';
import {
  IconArrowRight,
  IconAuto,
  IconBit,
  IconBolt,
  IconCheck,
  IconCircle,
  IconCore,
  IconLock,
  IconLoop,
  IconOmega,
  IconQuantum,
  IconSettings,
  IconSpeed,
  IconStar,
  IconTrophy,
  SkillIcon,
} from './Icons';

export interface SkillTreeViewProps {
  save: SaveState;
  onBuySkill: (skillId: string, buyMax: boolean) => void;
  onConvertResource: (kind: 'bit_to_core' | 'core_to_quantum', amount: number) => void;
  onSetOverclockLevel: (level: number) => void;
  onSetGameSpeed: (speed: GameSpeed) => void;
  onToggleAutopilot: () => void;
  onToggleAutoLoop: () => void;
  onStartNormalRun: () => void;
  onStartBossRun: (bossId: BossId) => void;
  onStartOverclockRun: () => void;
  onOpenSummary: () => void;
  onOpenSettings: () => void;
  onOpenAchievements: () => void;
  onOpenVictory: () => void;
}

const CURRENCY_LABELS: Record<CurrencyType, string> = {
  bit: 'BIT',
  core: 'CORE',
  quantum: 'QNT',
  omega: 'OMG',
};

const CURRENCY_FULL_LABELS: Record<CurrencyType, string> = {
  bit: 'BIT',
  core: 'CORE',
  quantum: 'QUANTUM',
  omega: 'OMEGA',
};

const CURRENCY_COLORS: Record<CurrencyType, string> = {
  bit: 'var(--neon-cyan-bright)',
  core: 'var(--neon-amber-bright)',
  quantum: 'var(--neon-violet-bright)',
  omega: 'var(--neon-omega-bright)',
};

const SPEED_OPTIONS: GameSpeed[] = [1, 2, 4];
const RADAR_RINGS = [175, 355, 540, 730, 930];

const MIN_ZOOM = 0.28;
const MAX_ZOOM = 1.6;
const DEFAULT_ZOOM = 0.68;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function SkillTreeView({
  save,
  onBuySkill,
  onConvertResource,
  onSetOverclockLevel,
  onSetGameSpeed,
  onToggleAutopilot,
  onToggleAutoLoop,
  onStartNormalRun,
  onStartBossRun,
  onStartOverclockRun,
  onOpenSummary,
  onOpenSettings,
  onOpenAchievements,
  onOpenVictory,
}: SkillTreeViewProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM);
  const [isPanning, setIsPanning] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('root_breach');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [jumpIndex, setJumpIndex] = useState(0);

  const stats = useMemo(
    () =>
      computeStats(
        save.skillLevels,
        save.defeatedBosses,
        save.unlockedAchievements,
        save.endlessOverclockLevel
      ),
    [save.skillLevels, save.defeatedBosses, save.unlockedAchievements, save.endlessOverclockLevel]
  );

  const visibleNodes = useMemo(
    () =>
      SKILL_NODES.filter((node) =>
        isNodeVisible(node, save.skillLevels, save.defeatedBosses)
      ),
    [save.skillLevels, save.defeatedBosses]
  );

  const affordableNodes = useMemo(
    () =>
      visibleNodes.filter((node) => {
        const lv = save.skillLevels[node.id] ?? 0;
        if (lv >= node.maxLevel) return false;
        if (!isNodeUnlockable(node, save.skillLevels, save.defeatedBosses)) return false;
        const cost = getSkillCost(node, lv);
        return save.resources[node.currency] >= cost;
      }),
    [visibleNodes, save.skillLevels, save.defeatedBosses, save.resources]
  );

  const visibleSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(() => {
    const edges: Array<{ from: SkillNodeDef; to: SkillNodeDef; unlocked: boolean; maxed: boolean }> =
      [];
    for (const node of visibleNodes) {
      for (const reqId of node.requires) {
        if (!visibleSet.has(reqId)) continue;
        const parent = SKILL_MAP[reqId];
        if (!parent) continue;
        const pLv = save.skillLevels[parent.id] ?? 0;
        const nLv = save.skillLevels[node.id] ?? 0;
        const unlocked = pLv > 0 && nLv > 0;
        const maxed = pLv >= parent.maxLevel && nLv >= node.maxLevel;
        edges.push({ from: parent, to: node, unlocked, maxed });
      }
    }
    return edges;
  }, [visibleNodes, visibleSet, save.skillLevels]);

  const selectedNode = SKILL_MAP[selectedId] ?? SKILL_MAP.root_breach;
  const hoveredNode = hoveredId ? SKILL_MAP[hoveredId] ?? null : null;
  const mainframeDefeated = save.defeatedBosses.includes('mainframe');
  const maxSelectableOc = Math.max(1, save.maxOverclockCleared + 1);

  const bitToCoreCost = getBitToCoreCost(stats.converterEfficiency);
  const coreToQuantumCost = getCoreToQuantumCost(stats.converterEfficiency);
  const maxBitToCore = Math.floor(save.resources.bit / Math.max(1, bitToCoreCost));
  const maxCoreToQuantum = Math.floor(save.resources.core / Math.max(1, coreToQuantumCost));

  const getLockReason = (node: SkillNodeDef): string | null => {
    if (node.requiredBoss && !save.defeatedBosses.includes(node.requiredBoss)) {
      return `${BOSSES[node.requiredBoss].name} 격파 필요`;
    }
    const missingReqs = node.requires.filter((id) => (save.skillLevels[id] ?? 0) <= 0);
    if (missingReqs.length > 0) {
      const names = missingReqs.map((id) => SKILL_MAP[id]?.name ?? id).join(', ');
      return `선행 노드 필요: ${names}`;
    }
    return null;
  };

  const focusOnNode = (node: SkillNodeDef) => {
    const targetZoom = Math.max(zoom, 0.85);
    setZoom(targetZoom);
    setPan({
      x: -node.x * targetZoom,
      y: -node.y * targetZoom,
    });
    setSelectedId(node.id);
  };

  const handleJumpNextAffordable = () => {
    if (affordableNodes.length === 0) return;
    const idx = jumpIndex % affordableNodes.length;
    const target = affordableNodes[idx];
    focusOnNode(target);
    setJumpIndex((idx + 1) % affordableNodes.length);
  };

  const handleViewportPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
  };

  const handleViewportPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      drag.moved = true;
    }
    setPan({ x: drag.originX + dx, y: drag.originY + dy });
  };

  const handleViewportPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    drag.active = false;
    setIsPanning(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = clamp(zoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (nextZoom === zoom) return;

    const viewport = viewportRef.current;
    if (viewport) {
      const rect = viewport.getBoundingClientRect();
      const cx = e.clientX - rect.left - rect.width * 0.5;
      const cy = e.clientY - rect.top - rect.height * 0.5;
      const ratio = nextZoom / zoom;
      setPan((prev) => ({
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      }));
    }
    setZoom(nextZoom);
  };

  const handleResetView = () => {
    setPan({ x: 0, y: 0 });
    setZoom(DEFAULT_ZOOM);
  };

  const handleNodeClick = (node: SkillNodeDef, e: ReactMouseEvent<HTMLButtonElement>) => {
    setSelectedId(node.id);
    onBuySkill(node.id, e.shiftKey);
  };

  const renderNodeInspection = (node: SkillNodeDef, isTooltip: boolean) => {
    const lv = save.skillLevels[node.id] ?? 0;
    const isMaxed = lv >= node.maxLevel;
    const cost = getSkillCost(node, lv);
    const unlockable = isNodeUnlockable(node, save.skillLevels, save.defeatedBosses);
    const affordable = !isMaxed && unlockable && save.resources[node.currency] >= cost;
    const lockReason = getLockReason(node);
    const wingInfo = WING_META[node.wing];
    const progressPct = Math.round((lv / Math.max(1, node.maxLevel)) * 100);

    return (
      <div>
        <div className="nb-inspect-meta">
          <span className="nb-inspect-tag" style={{ color: wingInfo.color }}>
            {wingInfo.eng} · {node.engTag}
          </span>
          <span
            className="nb-inspect-lv"
            style={{
              color: isMaxed
                ? 'var(--neon-amber-bright)'
                : affordable
                  ? 'var(--neon-green-bright)'
                  : 'var(--text-secondary)',
            }}
          >
            {isMaxed && <IconCheck size={13} />}
            <span>{isMaxed ? `MAX (${lv}/${node.maxLevel})` : `Lv.${lv} / ${node.maxLevel}`}</span>
          </span>
        </div>

        <h3 className="nb-inspect-name" style={{ fontSize: isTooltip ? '0.96rem' : '1.06rem' }}>
          <SkillIcon name={node.icon} size={19} style={{ color: wingInfo.color }} />
          <span>{node.name}</span>
        </h3>

        <div className="nb-inspect-lv-bar" aria-hidden="true">
          <div
            className="nb-inspect-lv-fill"
            style={{
              width: `${progressPct}%`,
              background: isMaxed ? 'var(--neon-amber-bright)' : wingInfo.color,
            }}
          />
        </div>

        <p className="nb-inspect-desc">{node.description}</p>

        <div className="nb-inspect-effects">
          <div>
            <span style={{ color: 'var(--text-muted)' }}>현재 효과: </span>
            <strong style={{ color: 'var(--neon-green-bright)' }}>
              {node.effectSummary(lv, node.maxLevel)}
            </strong>
          </div>
          {!isMaxed && (
            <div>
              <span style={{ color: 'var(--text-muted)' }}>다음 레벨: </span>
              <span style={{ color: 'var(--neon-cyan-bright)', fontWeight: 600 }}>
                {node.effectSummary(lv + 1, node.maxLevel)}
              </span>
            </div>
          )}
        </div>

        <div className="nb-inspect-cost-row">
          {isMaxed ? (
            <span
              className="nb-mono nb-metric-label-row"
              style={{ color: 'var(--neon-amber-bright)', fontWeight: 700 }}
            >
              <IconCheck size={14} />
              <span>업그레이드 완료 (MAX)</span>
            </span>
          ) : (
            <span
              className="nb-mono"
              style={{
                color: affordable ? CURRENCY_COLORS[node.currency] : 'var(--neon-crimson)',
                fontWeight: 700,
              }}
            >
              비용: {formatNumber(cost)} {CURRENCY_FULL_LABELS[node.currency]}
            </span>
          )}
          <span className="nb-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            Shift+클릭: MAX
          </span>
        </div>

        {lockReason && (
          <div className="nb-inspect-lock">
            <IconLock size={13} />
            <span>{lockReason}</span>
          </div>
        )}

        {!isTooltip && (
          <div className="nb-inspect-actions">
            <button
              type="button"
              className="nb-btn nb-btn-sm nb-btn-primary"
              style={{ flex: 1 }}
              disabled={!affordable}
              onClick={() => onBuySkill(node.id, false)}
            >
              {isMaxed ? (
                <>
                  <IconCheck size={14} />
                  <span>MAX 완료</span>
                </>
              ) : (
                <span>1레벨 강화</span>
              )}
            </button>
            <button
              type="button"
              className="nb-btn nb-btn-sm"
              disabled={!affordable}
              onClick={() => onBuySkill(node.id, true)}
            >
              MAX 강화
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="nb-tree-shell">
      {/* Top Resource & Action Bar */}
      <header className="nb-tree-topbar">
        <div className="nb-topbar-group">
          <div className="nb-brand-lockup">
            <strong className="nb-brand-title">NEON BREACH</strong>
            <span className="nb-sector-pill">SEC {stats.sectorTier}</span>
          </div>

          <div className="nb-res-tray" aria-label="보유 자원">
            <span className="nb-res-chip nb-res-bit">
              <IconBit size={13} />
              <span className="nb-res-chip-label">BIT</span>
              <span>{formatNumber(save.resources.bit)}</span>
            </span>
            <span className="nb-res-chip nb-res-core">
              <IconCore size={13} />
              <span className="nb-res-chip-label">CORE</span>
              <span>{formatNumber(save.resources.core)}</span>
            </span>
            <span className="nb-res-chip nb-res-quantum">
              <IconQuantum size={13} />
              <span className="nb-res-chip-label">QNT</span>
              <span>{formatNumber(save.resources.quantum)}</span>
            </span>
            {(mainframeDefeated || save.resources.omega > 0) && (
              <span className="nb-res-chip nb-res-omega">
                <IconOmega size={13} />
                <span className="nb-res-chip-label">OMG</span>
                <span>{formatNumber(save.resources.omega)}</span>
              </span>
            )}
          </div>

          <button
            type="button"
            className={`nb-btn nb-btn-sm ${affordableNodes.length > 0 ? 'nb-btn-ready-jump' : 'nb-btn-ghost'}`}
            disabled={affordableNodes.length === 0}
            onClick={handleJumpNextAffordable}
            title="클릭할 때마다 구매 가능한 다음 노드로 카메라가 이동합니다"
          >
            {affordableNodes.length > 0 ? (
              <>
                <IconBolt size={13} />
                <span>강화 가능 {affordableNodes.length}개</span>
                <IconArrowRight size={13} />
              </>
            ) : (
              <span>강화 가능 0개</span>
            )}
          </button>

          <span className="nb-tree-meta">
            노드 {visibleNodes.length}/{SKILL_NODES.length}
          </span>
        </div>

        <div className="nb-topbar-group">
          <button
            type="button"
            className="nb-btn nb-btn-sm nb-btn-ghost"
            disabled={save.lastRun === null}
            onClick={onOpenSummary}
          >
            최근 요약
          </button>
          <button type="button" className="nb-btn nb-btn-sm nb-btn-ghost" onClick={onOpenAchievements}>
            <IconTrophy size={13} />
            <span>
              업적 {save.unlockedAchievements.length}/{ACHIEVEMENTS.length}
            </span>
          </button>
          <button type="button" className="nb-btn nb-btn-sm nb-btn-ghost" onClick={onOpenSettings}>
            <IconSettings size={13} />
            <span>설정</span>
          </button>
          {mainframeDefeated && (
            <button type="button" className="nb-btn nb-btn-sm nb-btn-violet" onClick={onOpenVictory}>
              클리어 기록
            </button>
          )}
          <button
            type="button"
            className="nb-btn nb-btn-primary"
            onClick={
              mainframeDefeated && save.endlessOverclockLevel > 0
                ? onStartOverclockRun
                : onStartNormalRun
            }
          >
            <IconBolt size={15} />
            <span>
              {mainframeDefeated && save.endlessOverclockLevel > 0
                ? `오버클럭 침투 (OC ${save.endlessOverclockLevel})`
                : '다음 침투 시작 // BREACH'}
            </span>
          </button>
        </div>
      </header>

      <div className="nb-tree-workspace">
        {/* Radial Pan/Zoom Viewport */}
        <section
          ref={viewportRef}
          aria-label="스킬 트리 캔버스"
          className={`nb-tree-viewport ${isPanning ? 'is-panning' : ''}`}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          onWheel={handleWheel}
        >
          {/* Wing Legend + State Guide */}
          <div className="nb-tree-legend" aria-hidden="true">
            {Object.entries(WING_META).map(([wingId, meta]) => {
              if (wingId === 'endgame' && !mainframeDefeated) return null;
              return (
                <span key={wingId} className="nb-wing-pill" style={{ color: meta.color }}>
                  {meta.label}
                </span>
              );
            })}
            <span className="nb-wing-pill" style={{ color: 'var(--neon-green-bright)' }}>
              <IconBolt size={11} />
              <span>UP 강화 가능</span>
            </span>
            <span className="nb-wing-pill" style={{ color: 'var(--neon-amber-bright)' }}>
              <IconCheck size={11} />
              <span>MAX 완료</span>
            </span>
          </div>

          {/* Pan & Zoom Stage */}
          <div
            className="nb-tree-stage"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
          >
            <svg className="nb-tree-edges" viewBox="-1400 -1400 2800 2800">
              {/* Tactical Radial Radar Reticle */}
              <g aria-hidden="true">
                {RADAR_RINGS.map((r, idx) => (
                  <circle
                    key={r}
                    cx={0}
                    cy={0}
                    r={r}
                    fill="none"
                    stroke="rgba(148, 163, 184, 0.1)"
                    strokeWidth={idx === 0 ? 1.4 : 1}
                    strokeDasharray={idx % 2 === 1 ? '6 10' : undefined}
                  />
                ))}
                <line x1={-1100} y1={0} x2={1100} y2={0} stroke="rgba(148, 163, 184, 0.07)" strokeWidth={1} />
                <line x1={0} y1={-1100} x2={0} y2={1100} stroke="rgba(148, 163, 184, 0.07)" strokeWidth={1} />
              </g>

              {/* Neural Connection Edges */}
              {visibleEdges.map(({ from, to, unlocked, maxed }) => {
                const edgeColor = maxed
                  ? '#F59E0B'
                  : unlocked
                    ? WING_META[to.wing].color
                    : 'rgba(148, 163, 184, 0.24)';
                return (
                  <g key={`${from.id}->${to.id}`}>
                    {(unlocked || maxed) && (
                      <line
                        x1={from.x}
                        y1={from.y}
                        x2={to.x}
                        y2={to.y}
                        stroke={edgeColor}
                        strokeWidth={maxed ? 9 : 7}
                        strokeLinecap="round"
                        opacity={maxed ? 0.22 : 0.16}
                      />
                    )}
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={edgeColor}
                      strokeWidth={maxed ? 3.4 : unlocked ? 2.6 : 1.5}
                      strokeDasharray={unlocked ? undefined : '5 6'}
                      strokeLinecap="round"
                      opacity={maxed ? 0.95 : unlocked ? 0.84 : 0.45}
                    />
                  </g>
                );
              })}
            </svg>

            {visibleNodes.map((node) => {
              const lv = save.skillLevels[node.id] ?? 0;
              const isMaxed = lv >= node.maxLevel;
              const cost = getSkillCost(node, lv);
              const unlockable = isNodeUnlockable(node, save.skillLevels, save.defeatedBosses);
              const affordable = !isMaxed && unlockable && save.resources[node.currency] >= cost;

              // Unmistakable 4-state separation (affordable ALWAYS applies even when lv > 0)
              const stateClasses: string[] = [];
              if (isMaxed) {
                stateClasses.push('is-maxed');
              } else if (!unlockable) {
                stateClasses.push('is-locked');
              } else if (affordable) {
                stateClasses.push('is-affordable');
                if (lv > 0) stateClasses.push('is-purchased');
              } else {
                stateClasses.push('is-unaffordable');
                if (lv > 0) stateClasses.push('is-purchased');
              }

              const wingColor = WING_META[node.wing].color;
              const lvPct = Math.round((lv / Math.max(1, node.maxLevel)) * 100);

              return (
                <button
                  key={node.id}
                  type="button"
                  className={`nb-tree-node ${stateClasses.join(' ')} ${selectedId === node.id ? 'is-selected' : ''}`}
                  style={
                    {
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                      '--node-color': wingColor,
                      '--currency-color': CURRENCY_COLORS[node.currency],
                    } as CSSProperties
                  }
                  aria-label={`${node.name} ${isMaxed ? 'MAX 완료' : `레벨 ${lv}/${node.maxLevel}${affordable ? ' 강화 가능' : ''}`}`}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
                  onFocus={() => setHoveredId(node.id)}
                  onBlur={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
                  onClick={(e) => handleNodeClick(node, e)}
                >
                  {affordable && (
                    <span className="nb-node-up-badge" aria-hidden="true">
                      UP
                    </span>
                  )}
                  {isMaxed && (
                    <span className="nb-node-max-badge" aria-hidden="true">
                      <IconCheck size={12} />
                    </span>
                  )}
                  {!unlockable && !isMaxed && (
                    <span className="nb-node-lock-badge" aria-hidden="true">
                      <IconLock size={11} />
                    </span>
                  )}

                  <span className="nb-tree-node-icon" aria-hidden="true" style={{ color: wingColor }}>
                    <SkillIcon name={node.icon} size={22} />
                  </span>
                  <span className="nb-tree-node-lv">
                    {isMaxed ? 'MAX' : `${lv}/${node.maxLevel}`}
                  </span>

                  {!isMaxed && lv > 0 && (
                    <span className="nb-node-mini-bar" aria-hidden="true">
                      <span className="nb-node-mini-bar-fill" style={{ width: `${lvPct}%` }} />
                    </span>
                  )}

                  {!isMaxed && unlockable && (
                    <span className={`nb-node-cost-pill ${affordable ? 'is-ready' : ''}`}>
                      {formatNumber(cost)} {CURRENCY_LABELS[node.currency]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Hover Tooltip (only when hovering a different node than the sidebar's selected node) */}
          {hoveredNode && hoveredNode.id !== selectedNode.id && (
            <aside className="nb-tree-tooltip" aria-label="노드 미리보기">
              {renderNodeInspection(hoveredNode, true)}
            </aside>
          )}

          {/* Zoom Controls */}
          <div className="nb-tree-controls">
            <button
              type="button"
              className="nb-btn nb-btn-sm nb-btn-ghost"
              aria-label="축소"
              onClick={() => setZoom((z) => clamp(z / 1.18, MIN_ZOOM, MAX_ZOOM))}
            >
              -
            </button>
            <span className="nb-tree-zoom-label">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="nb-btn nb-btn-sm nb-btn-ghost"
              aria-label="확대"
              onClick={() => setZoom((z) => clamp(z * 1.18, MIN_ZOOM, MAX_ZOOM))}
            >
              +
            </button>
            <button type="button" className="nb-btn nb-btn-sm nb-btn-ghost" onClick={handleResetView}>
              중앙 정렬
            </button>
          </div>
        </section>

        {/* Right Sidebar */}
        <aside className="nb-tree-sidebar" aria-label="강화 및 작전 패널">
          {/* Selected Node Detail */}
          <section className="nb-panel-box" aria-label="선택된 스킬 상세">
            <h2 className="nb-panel-title">
              <span className="nb-panel-title-left">NODE INSPECTOR</span>
              <span className="nb-mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                SELECTED
              </span>
            </h2>
            {renderNodeInspection(selectedNode, false)}
          </section>

          {/* Resource Converters */}
          {(stats.bitToCoreUnlocked || stats.coreToQuantumUnlocked) && (
            <section className="nb-panel-box" aria-label="자원 변환기">
              <h2 className="nb-panel-title">
                <span className="nb-panel-title-left">RESOURCE SYNTHESIS</span>
              </h2>

              {stats.bitToCoreUnlocked && (
                <div className="nb-synth-row">
                  <div className="nb-synth-rate">
                    <IconBit size={13} style={{ color: 'var(--neon-cyan)' }} />
                    <span className="nb-mono" style={{ color: 'var(--neon-cyan-bright)', fontWeight: 700 }}>
                      {formatNumber(bitToCoreCost)} BIT
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>→</span>
                    <IconCore size={13} style={{ color: 'var(--neon-amber)' }} />
                    <strong style={{ color: 'var(--neon-amber-bright)' }}>1 CORE</strong>
                  </div>
                  <div className="nb-synth-actions">
                    <button
                      type="button"
                      className="nb-btn nb-btn-sm"
                      disabled={maxBitToCore < 1}
                      onClick={() => onConvertResource('bit_to_core', 1)}
                    >
                      x1
                    </button>
                    <button
                      type="button"
                      className="nb-btn nb-btn-sm"
                      disabled={maxBitToCore < 5}
                      onClick={() => onConvertResource('bit_to_core', 5)}
                    >
                      x5
                    </button>
                    <button
                      type="button"
                      className="nb-btn nb-btn-sm nb-btn-amber"
                      style={{ flex: 1 }}
                      disabled={maxBitToCore < 1}
                      onClick={() => onConvertResource('bit_to_core', maxBitToCore)}
                    >
                      MAX ({maxBitToCore})
                    </button>
                  </div>
                </div>
              )}

              {stats.coreToQuantumUnlocked && (
                <div className="nb-synth-row">
                  <div className="nb-synth-rate">
                    <IconCore size={13} style={{ color: 'var(--neon-amber)' }} />
                    <span className="nb-mono" style={{ color: 'var(--neon-amber-bright)', fontWeight: 700 }}>
                      {formatNumber(coreToQuantumCost)} CORE
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>→</span>
                    <IconQuantum size={13} style={{ color: 'var(--neon-violet)' }} />
                    <strong style={{ color: 'var(--neon-violet-bright)' }}>1 QUANTUM</strong>
                  </div>
                  <div className="nb-synth-actions">
                    <button
                      type="button"
                      className="nb-btn nb-btn-sm"
                      disabled={maxCoreToQuantum < 1}
                      onClick={() => onConvertResource('core_to_quantum', 1)}
                    >
                      x1
                    </button>
                    <button
                      type="button"
                      className="nb-btn nb-btn-sm"
                      disabled={maxCoreToQuantum < 5}
                      onClick={() => onConvertResource('core_to_quantum', 5)}
                    >
                      x5
                    </button>
                    <button
                      type="button"
                      className="nb-btn nb-btn-sm nb-btn-violet"
                      style={{ flex: 1 }}
                      disabled={maxCoreToQuantum < 1}
                      onClick={() => onConvertResource('core_to_quantum', maxCoreToQuantum)}
                    >
                      MAX ({maxCoreToQuantum})
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Endgame Overclock Ascension, Speed & Autopilot Controls */}
          {mainframeDefeated && (
            <section className="nb-panel-box nb-panel-omega" aria-label="오버클럭 어센션 및 오토파일럿">
              <h2 className="nb-panel-title" style={{ color: 'var(--neon-omega-bright)' }}>
                <span className="nb-panel-title-left">
                  <IconOmega size={15} />
                  <span>OVERCLOCK ASCENSION</span>
                </span>
              </h2>

              <div style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.62rem' }}>
                <button
                  type="button"
                  className={`nb-btn nb-btn-sm ${save.autopilotEnabled ? 'nb-btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={onToggleAutopilot}
                >
                  <IconAuto size={14} />
                  <span>오토에임 {save.autopilotEnabled ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  className={`nb-btn nb-btn-sm ${save.autoLoopEnabled ? 'nb-btn-violet' : ''}`}
                  style={{ flex: 1 }}
                  onClick={onToggleAutoLoop}
                >
                  <IconLoop size={14} />
                  <span>자동연속 {save.autoLoopEnabled ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {/* 1x / 2x / 4x Simulation Speed Selector */}
              <div style={{ marginBottom: '0.65rem' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '0.32rem',
                    fontSize: '0.76rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span className="nb-metric-label-row">
                    <IconSpeed size={13} style={{ color: 'var(--neon-amber-bright)' }} />
                    <span>시뮬레이션 배속 (단축키 S/F)</span>
                  </span>
                </div>
                <div className="nb-segmented" role="group" aria-label="게임 배속 선택">
                  {SPEED_OPTIONS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      className="nb-seg-btn"
                      aria-pressed={save.settings.gameSpeed === spd}
                      onClick={() => onSetGameSpeed(spd)}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '0.42rem',
                }}
              >
                <span className="nb-mono" style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                  OC TIER {save.endlessOverclockLevel} / 돌파 {save.maxOverclockCleared}
                </span>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="nb-btn nb-btn-sm"
                    disabled={save.endlessOverclockLevel <= 0}
                    onClick={() => onSetOverclockLevel(Math.max(0, save.endlessOverclockLevel - 1))}
                  >
                    -
                  </button>
                  <button
                    type="button"
                    className="nb-btn nb-btn-sm nb-btn-violet"
                    disabled={save.endlessOverclockLevel >= maxSelectableOc}
                    onClick={() =>
                      onSetOverclockLevel(Math.min(maxSelectableOc, save.endlessOverclockLevel + 1))
                    }
                  >
                    +
                  </button>
                </div>
              </div>

              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.52rem', lineHeight: 1.5 }}>
                적 HP x{formatNumber(Math.pow(3.1, save.endlessOverclockLevel))} · OMEGA 어센션 보상 지급
                <br />
                OC {maxSelectableOc} 승급 조건: OC {maxSelectableOc} MAINFRAME ZERO 격파
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem', marginBottom: '0.6rem' }}>
                {OVERCLOCK_MILESTONES.map((m) => {
                  const achieved = save.maxOverclockCleared >= m.tier;
                  return (
                    <span
                      key={m.tier}
                      className="nb-mono"
                      title={m.desc}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        fontSize: '0.7rem',
                        padding: '0.16rem 0.44rem',
                        border: `1px solid ${achieved ? 'var(--neon-omega)' : 'var(--border-dim)'}`,
                        background: achieved ? 'rgba(244, 114, 182, 0.18)' : 'rgba(6, 9, 17, 0.8)',
                        color: achieved ? 'var(--neon-omega-bright)' : 'var(--text-muted)',
                      }}
                    >
                      {achieved ? <IconStar size={11} /> : <IconCircle size={11} />}
                      <span>OC {m.tier}</span>
                    </span>
                  );
                })}
              </div>

              <button
                type="button"
                className="nb-btn nb-btn-sm nb-btn-violet"
                style={{ width: '100%' }}
                onClick={onStartOverclockRun}
              >
                오버클럭 아레나 침투 (OC {Math.max(1, save.endlessOverclockLevel)})
              </button>
            </section>
          )}

          {/* Boss Launch Bar */}
          <section className="nb-panel-box" aria-label="보스 결전 목록">
            <h2 className="nb-panel-title" style={{ color: 'var(--neon-crimson)' }}>
              <span className="nb-panel-title-left">FIREWALL BOSSES</span>
              <span className="nb-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                {save.defeatedBosses.length}/{BOSS_ORDER.length}
              </span>
            </h2>
            <div className="nb-boss-list">
              {BOSS_ORDER.map((id) => {
                const boss = BOSSES[id];
                const unlocked = stats.unlockedBosses.includes(id);
                const defeated = save.defeatedBosses.includes(id);
                const bestTime = save.bossBestTimes[id];

                return (
                  <div
                    key={id}
                    className={`nb-boss-item ${defeated ? 'is-cleared' : unlocked ? 'is-ready' : ''}`}
                    style={{ '--boss-accent': boss.wingColor } as CSSProperties}
                  >
                    <div className="nb-boss-item-head">
                      <strong className="nb-display" style={{ fontSize: '0.86rem', color: boss.wingColor }}>
                        {boss.name}
                      </strong>
                      <span
                        className="nb-boss-status-chip"
                        style={{
                          color: defeated
                            ? 'var(--neon-amber-bright)'
                            : unlocked
                              ? 'var(--neon-green-bright)'
                              : 'var(--text-muted)',
                        }}
                      >
                        {defeated && <IconCheck size={11} />}
                        <span>{defeated ? 'CLEARED' : unlocked ? 'FIRST CLEAR' : 'LOCKED'}</span>
                      </span>
                    </div>

                    <div className="nb-boss-meta-grid">
                      <span>HP {formatNumber(boss.maxHp)}</span>
                      <span>제한 {boss.timeLimitSec}s</span>
                      <span>권장 {boss.recommendedDpsLabel}</span>
                    </div>

                    <div className="nb-boss-note">
                      {defeated
                        ? bestTime !== undefined
                          ? `최단 기록 ${formatClock(bestTime)} · 일반 재도전 보상 5% (기록/OC용)`
                          : '최초 보상 수령 완료 · 일반 재도전은 기록용 (5%)'
                        : boss.patternSummary}
                    </div>

                    <button
                      type="button"
                      className={`nb-btn nb-btn-sm ${unlocked && !defeated ? 'nb-btn-crimson' : ''}`}
                      style={{ width: '100%' }}
                      disabled={!unlocked}
                      onClick={() => onStartBossRun(id)}
                    >
                      {unlocked
                        ? defeated
                          ? save.endlessOverclockLevel > 0
                            ? `OC ${save.endlessOverclockLevel} 보스 어센션 도전`
                            : '기록 재도전 (RECORD)'
                          : '보스 돌파 도전 // BREACH'
                        : '보스 추적 노드 필요'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Compact Combat Stats */}
          <section className="nb-panel-box" aria-label="현재 전투 스탯">
            <h2 className="nb-panel-title">
              <span className="nb-panel-title-left">SYSTEM TELEMETRY</span>
            </h2>
            <div className="nb-telemetry-grid">
              <div className="nb-telemetry-tile">
                <span className="nb-stat-label">오라 기본 DPS</span>
                <span className="nb-telemetry-val" style={{ color: 'var(--neon-cyan-bright)' }}>
                  {formatNumber(stats.auraDamage * stats.auraTickRate)}
                </span>
              </div>
              <div className="nb-telemetry-tile">
                <span className="nb-stat-label">치명타 / 장갑관통</span>
                <span className="nb-telemetry-val">
                  {Math.round(stats.critChance * 100)}% / {Math.round(stats.armorShred * 100)}%
                </span>
              </div>
              <div className="nb-telemetry-tile">
                <span className="nb-stat-label">런 안정 시간</span>
                <span className="nb-telemetry-val">{stats.runDurationSec.toFixed(1)}s</span>
              </div>
              <div className="nb-telemetry-tile">
                <span className="nb-stat-label">특수 무장 활성</span>
                <span className="nb-telemetry-val" style={{ color: 'var(--neon-amber-bright)', fontSize: '0.76rem' }}>
                  {[
                    stats.railgunLevel > 0 && '레일건',
                    stats.ricochetCount > 0 && '리코셰',
                    stats.singularityRiftLevel > 0 && '블랙홀',
                    stats.orbitalBarrageLevel > 0 && '폭격',
                    stats.quantumMirrorCount > 0 && `분신x${stats.quantumMirrorCount}`,
                  ]
                    .filter(Boolean)
                    .join('·') || '기본 오라'}
                </span>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
