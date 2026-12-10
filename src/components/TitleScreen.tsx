import { CSSProperties, useEffect, useId, useRef } from 'react';
import { ACHIEVEMENTS } from '../game/achievements';
import { BOSS_ORDER } from '../game/bosses';
import { formatDuration, formatNumber } from '../game/format';
import { SaveState } from '../game/types';
import { closeDialogWithTransition, isOutsideDialogBounds } from './dialogMotion';
import {
  IconAlert,
  IconBit,
  IconBolt,
  IconCrosshair,
  IconSettings,
  IconTerminal,
  IconTrophy,
} from './Icons';

export interface TitleScreenProps {
  hasExistingSave: boolean;
  save: SaveState;
  onStartOrContinue: () => void;
  onNewGame: () => void;
  onEnterTree: () => void;
  onOpenSettings: () => void;
  onOpenAchievements: () => void;
}

export function TitleScreen({
  hasExistingSave,
  save,
  onStartOrContinue,
  onNewGame,
  onEnterTree,
  onOpenSettings,
  onOpenAchievements,
}: TitleScreenProps) {
  const unlockedCount = save.unlockedAchievements.length;
  const confirmDialogRef = useRef<HTMLDialogElement | null>(null);
  const confirmTitleId = useId();
  const onNewGameRef = useRef(onNewGame);

  useEffect(() => {
    onNewGameRef.current = onNewGame;
  }, [onNewGame]);

  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.removeAttribute('data-closing');
      const choice = dialog.returnValue;
      dialog.returnValue = '';
      if (choice === 'confirm') {
        onNewGameRef.current();
      }
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
      void closeDialogWithTransition(dialog, 'cancel');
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
          void closeDialogWithTransition(dialog, 'cancel');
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
  }, []);

  const handleOpenNewGameConfirm = () => {
    const dialog = confirmDialogRef.current;
    if (dialog && !dialog.open) {
      dialog.removeAttribute('data-closing');
      dialog.showModal();
    }
  };

  return (
    <main className="nb-title-screen">
      <section className="nb-title-card" aria-label="NEON BREACH 타이틀">
        <div className="nb-title-topbar">
          <span className="nb-title-status">
            <span className="nb-live-dot" aria-hidden="true" />
            <span>NEURAL LINK // ONLINE</span>
          </span>
          <span>PROTOCOL v3.0 · 83 NODES</span>
        </div>

        <span className="nb-eyebrow">
          <IconTerminal size={13} />
          <span>TACTICAL CYBER DATA BREAKER</span>
        </span>
        <h1 className="nb-title-logo">NEON BREACH</h1>
        <div className="nb-title-divider" aria-hidden="true" />
        <p className="nb-title-sub">
          커서 침투 오라·EMP 충격파·레일건·블랙홀로 5단계 웨이브 정예와 패턴 방화벽 보스를 격파하고,
          83개 신경망 스킬 트리를 확장해 최종 코어 <strong>MAINFRAME ZERO</strong>를 돌파하세요.
        </p>

        {hasExistingSave && save.stats.totalRuns > 0 && (
          <div className="nb-title-stats" aria-label="누적 침투 기록">
            <div
              className="nb-title-stat-tile"
              style={{ '--tile-accent': 'var(--neon-cyan)' } as CSSProperties}
            >
              <span className="nb-stat-label">누적 침투 런</span>
              <span className="nb-stat-value">{save.stats.totalRuns}회</span>
            </div>
            <div
              className="nb-title-stat-tile"
              style={{ '--tile-accent': 'var(--neon-crimson)' } as CSSProperties}
            >
              <span className="nb-stat-label">격파한 보스</span>
              <span className="nb-stat-value">
                {save.defeatedBosses.length} / {BOSS_ORDER.length}
              </span>
            </div>
            <div
              className="nb-title-stat-tile"
              style={{ '--tile-accent': 'var(--neon-cyan-bright)' } as CSSProperties}
            >
              <span className="nb-stat-label nb-metric-label-row">
                <IconBit size={12} style={{ color: 'var(--neon-cyan)' }} />
                <span>보유 BIT</span>
              </span>
              <span className="nb-stat-value" style={{ color: 'var(--neon-cyan-bright)' }}>
                {formatNumber(save.resources.bit)}
              </span>
            </div>
            <div
              className="nb-title-stat-tile"
              style={{ '--tile-accent': 'var(--neon-violet)' } as CSSProperties}
            >
              <span className="nb-stat-label">누적 플레이</span>
              <span className="nb-stat-value">{formatDuration(save.stats.totalPlayTimeSec)}</span>
            </div>
          </div>
        )}

        <div className="nb-title-actions-primary">
          <button
            type="button"
            className="nb-btn nb-btn-primary nb-title-cta"
            onClick={onStartOrContinue}
          >
            <IconBolt size={18} />
            <span>{hasExistingSave ? '침투 재개 // CONTINUE' : '침투 시작 // START BREACH'}</span>
          </button>

          <button type="button" className="nb-btn nb-title-cta" onClick={onEnterTree}>
            <span>스킬 트리 // SKILL TREE</span>
          </button>
        </div>

        <div className="nb-title-actions-utility">
          {hasExistingSave && (
            <button
              type="button"
              className="nb-btn nb-btn-sm nb-btn-amber"
              onClick={handleOpenNewGameConfirm}
            >
              <IconCrosshair size={14} />
              <span>새 게임 시작 (v3.0 초기화)</span>
            </button>
          )}

          <button type="button" className="nb-btn nb-btn-sm nb-btn-ghost" onClick={onOpenAchievements}>
            <IconTrophy size={14} />
            <span>
              업적 ({unlockedCount}/{ACHIEVEMENTS.length})
            </span>
          </button>

          <button type="button" className="nb-btn nb-btn-sm nb-btn-ghost" onClick={onOpenSettings}>
            <IconSettings size={14} />
            <span>설정 // SETTINGS</span>
          </button>
        </div>

        <div className="nb-title-footer">
          <span className="nb-key-hint">
            <kbd className="nb-kbd">MOUSE</kbd>
            <span>이동 · 자동 공격</span>
          </span>
          <span className="nb-key-hint">
            <kbd className="nb-kbd">CLICK</kbd>
            <kbd className="nb-kbd">SPACE</kbd>
            <span>EMP 발동</span>
          </span>
          <span className="nb-key-hint">
            <kbd className="nb-kbd">A</kbd>
            <span>오토에임</span>
          </span>
          <span className="nb-key-hint">
            <kbd className="nb-kbd">S</kbd>
            <kbd className="nb-kbd">F</kbd>
            <span>배속</span>
          </span>
          <span className="nb-key-hint">
            <kbd className="nb-kbd">ESC</kbd>
            <span>조기 귀환</span>
          </span>
        </div>
      </section>

      <dialog
        ref={confirmDialogRef}
        className="nb-dialog nb-confirm-dialog"
        aria-labelledby={confirmTitleId}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="nb-dialog-header">
          <h1 id={confirmTitleId} className="nb-dialog-title" style={{ color: 'var(--neon-amber-bright)' }}>
            <IconAlert size={18} />
            <span>새 게임을 시작할까요?</span>
          </h1>
        </div>
        <div className="nb-dialog-body">
          <p className="nb-desc-text" style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            현재 저장된 진행도(자원, 스킬 트리 레벨, 보스 격파 기록, 업적)가{' '}
            <strong style={{ color: 'var(--text-primary)' }}>v3.0 초기 상태</strong>로 초기화되고 즉시
            Run 1 침투를 시작합니다. 기존 기록을 보관하려면 먼저 설정에서{' '}
            <span className="nb-mono">NB3:</span> 백업 코드를 복사하세요.
          </p>
        </div>
        <div className="nb-dialog-footer">
          <button
            type="button"
            className="nb-btn"
            autoFocus
            onClick={() => confirmDialogRef.current && void closeDialogWithTransition(confirmDialogRef.current, 'cancel')}
          >
            취소 (CONTINUE SAVE)
          </button>
          <button
            type="button"
            className="nb-btn nb-btn-crimson"
            onClick={() => confirmDialogRef.current && void closeDialogWithTransition(confirmDialogRef.current, 'confirm')}
          >
            새 게임 시작 (RESET &amp; RUN 1)
          </button>
        </div>
      </dialog>
    </main>
  );
}
