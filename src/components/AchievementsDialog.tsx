import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ACHIEVEMENTS } from '../game/achievements';
import { formatNumber } from '../game/format';
import { AchievementDef, SaveState } from '../game/types';
import { closeDialogWithTransition, isOutsideDialogBounds, supportsTopLayerExit } from './dialogMotion';
import { IconCheck, IconClose, IconTrophy } from './Icons';

export interface AchievementsDialogProps {
  open: boolean;
  save: SaveState;
  onClose: () => void;
}

type CategoryFilter = 'all' | AchievementDef['category'];

const CATEGORY_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: '전체' },
  { id: 'combat', label: '전투' },
  { id: 'economy', label: '경제' },
  { id: 'boss', label: '보스' },
  { id: 'tree', label: '스킬트리' },
];

export function AchievementsDialog({ open, save, onClose }: AchievementsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [filter, setFilter] = useState<CategoryFilter>('all');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.removeAttribute('data-closing');
      dialog.showModal();
    } else if (!open && dialog.open) {
      void closeDialogWithTransition(dialog);
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.removeAttribute('data-closing');
      dialog.returnValue = '';
      onClose();
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
      void closeDialogWithTransition(dialog);
    };
    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    let cleanupFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutsideDialogBounds(e, dialog);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutsideDialogBounds(e, dialog)) {
          void closeDialogWithTransition(dialog);
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      cleanupFallback?.();
    };
  }, [onClose]);

  const unlockedSet = useMemo(() => new Set(save.unlockedAchievements), [save.unlockedAchievements]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, { unlocked: number; total: number }> = {
      all: { unlocked: 0, total: ACHIEVEMENTS.length },
      combat: { unlocked: 0, total: 0 },
      economy: { unlocked: 0, total: 0 },
      boss: { unlocked: 0, total: 0 },
      tree: { unlocked: 0, total: 0 },
    };
    for (const ach of ACHIEVEMENTS) {
      counts[ach.category].total += 1;
      if (unlockedSet.has(ach.id)) {
        counts.all.unlocked += 1;
        counts[ach.category].unlocked += 1;
      }
    }
    return counts;
  }, [unlockedSet]);

  const filteredAchievements = useMemo(() => {
    if (filter === 'all') return ACHIEVEMENTS;
    return ACHIEVEMENTS.filter((a) => a.category === filter);
  }, [filter]);

  const completionPct = Math.round((save.unlockedAchievements.length / Math.max(1, ACHIEVEMENTS.length)) * 100);

  return (
    <dialog
      ref={dialogRef}
      className="nb-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="nb-dialog-header">
        <h1 id={titleId} className="nb-dialog-title">
          <IconTrophy size={18} style={{ color: 'var(--neon-amber-bright)' }} />
          <span>업적 프로토콜 // ACHIEVEMENTS</span>
        </h1>
        <form
          method="dialog"
          onSubmit={(e) => {
            if (!supportsTopLayerExit() && dialogRef.current) {
              e.preventDefault();
              void closeDialogWithTransition(dialogRef.current);
            }
          }}
        >
          <button type="submit" className="nb-btn nb-btn-sm nb-btn-ghost" autoFocus aria-label="업적 닫기">
            <IconClose size={14} />
            <span>닫기</span>
          </button>
        </form>
      </div>

      <div className="nb-dialog-body">
        <div className="nb-ach-summary">
          <div className="nb-ach-summary-row">
            <span className="nb-display" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
              전체 달성률
            </span>
            <span className="nb-mono" style={{ color: 'var(--neon-amber-bright)', fontWeight: 700 }}>
              {save.unlockedAchievements.length} / {ACHIEVEMENTS.length} ({completionPct}%)
            </span>
          </div>
          <progress className="nb-progress" max={ACHIEVEMENTS.length} value={save.unlockedAchievements.length}>
            {completionPct}%
          </progress>
        </div>

        <div className="nb-ach-tabs" role="tablist" aria-label="업적 카테고리 필터">
          {CATEGORY_TABS.map((tab) => {
            const count = categoryCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                className={`nb-btn nb-btn-sm ${filter === tab.id ? 'nb-btn-primary' : 'nb-btn-ghost'}`}
                onClick={() => setFilter(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="nb-mono" style={{ fontSize: '0.71rem', opacity: 0.8 }}>
                  {count.unlocked}/{count.total}
                </span>
              </button>
            );
          })}
        </div>

        <div className="nb-ach-list">
          {filteredAchievements.map((ach) => {
            const unlocked = unlockedSet.has(ach.id);
            const prog = ach.progress(save);
            const target = Math.max(1, prog.target);
            const current = unlocked ? target : Math.min(target, Math.max(0, prog.current));

            return (
              <article key={ach.id} className={`nb-ach-card ${unlocked ? 'is-unlocked' : ''}`}>
                <div className="nb-ach-head">
                  <div className="nb-ach-name">
                    {unlocked && <IconCheck size={15} style={{ color: 'var(--neon-green-bright)' }} />}
                    <span>{ach.name}</span>
                  </div>
                  <span
                    className="nb-mono"
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: unlocked ? 'var(--neon-green-bright)' : 'var(--text-muted)',
                    }}
                  >
                    {unlocked ? 'UNLOCKED' : `${formatNumber(current)} / ${formatNumber(target)}`}
                  </span>
                </div>

                <p className="nb-desc-text" style={{ margin: '0.32rem 0 0.5rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {ach.description}
                </p>

                <progress className="nb-progress" max={target} value={current}>
                  {Math.round((current / target) * 100)}%
                </progress>

                <div className="nb-ach-bonus">영구 패시브 보상: {ach.bonusText}</div>
              </article>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
