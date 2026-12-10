import { CSSProperties, useEffect, useId, useRef, useState } from 'react';
import { GlowQuality, ParticleDensity, SaveState, Settings, VfxIntensity } from '../game/types';
import { closeDialogWithTransition, isOutsideDialogBounds, supportsTopLayerExit } from './dialogMotion';
import { IconAlert, IconClose, IconMute, IconSettings, IconVolume } from './Icons';

export interface SettingsDialogProps {
  open: boolean;
  settings: Settings;
  save: SaveState;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onExportSave: () => string;
  onImportSave: (code: string) => boolean;
  onResetSave: () => void;
}

const QUALITY_OPTIONS: Array<{ value: GlowQuality; label: string }> = [
  { value: 'high', label: '높음 (HIGH)' },
  { value: 'medium', label: '보통 (MED)' },
  { value: 'low', label: '낮음 (LOW)' },
];

const PARTICLE_OPTIONS: Array<{ value: ParticleDensity; label: string }> = [
  { value: 'high', label: '높음 (100%)' },
  { value: 'medium', label: '보통 (60%)' },
  { value: 'low', label: '낮음 (25%)' },
];

const VFX_OPTIONS: Array<{ value: VfxIntensity; label: string }> = [
  { value: 'full', label: 'FULL (100%)' },
  { value: 'balanced', label: 'BALANCED (72%)' },
  { value: 'minimal', label: 'MINIMAL (32%)' },
];

export function SettingsDialog({
  open,
  settings,
  save,
  onClose,
  onUpdateSettings,
  onExportSave,
  onImportSave,
  onResetSave,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const confirmRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const confirmTitleId = useId();
  const importTextareaId = useId();

  const [importCode, setImportCode] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean }>({
    text: '',
    isError: false,
  });

  // Sync open prop with native showModal() / animated close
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

  // Native close/cancel event sync + light-dismiss fallback when closedby is unsupported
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

  // Sibling reset confirmation dialog close/cancel listener
  useEffect(() => {
    const confirmDialog = confirmRef.current;
    if (!confirmDialog) return;

    const handleConfirmClose = () => {
      confirmDialog.removeAttribute('data-closing');
      const choice = confirmDialog.returnValue;
      confirmDialog.returnValue = '';
      if (choice === 'confirm') {
        onResetSave();
        setImportCode('');
        setStatusMsg({ text: '모든 저장 데이터가 초기화되었습니다.', isError: false });
        if (dialogRef.current?.open) {
          void closeDialogWithTransition(dialogRef.current);
        }
      }
    };
    const handleConfirmCancel = (e: Event) => {
      e.preventDefault();
      void closeDialogWithTransition(confirmDialog, 'cancel');
    };

    confirmDialog.addEventListener('close', handleConfirmClose);
    confirmDialog.addEventListener('cancel', handleConfirmCancel);

    let cleanupFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutsideDialogBounds(e, confirmDialog);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutsideDialogBounds(e, confirmDialog)) {
          void closeDialogWithTransition(confirmDialog, 'cancel');
        }
        pressedOutside = false;
      };
      confirmDialog.addEventListener('pointerdown', onPointerDown);
      confirmDialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        confirmDialog.removeEventListener('pointerdown', onPointerDown);
        confirmDialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      confirmDialog.removeEventListener('close', handleConfirmClose);
      confirmDialog.removeEventListener('cancel', handleConfirmCancel);
      cleanupFallback?.();
    };
  }, [onResetSave]);

  const handleExportClick = async () => {
    const code = onExportSave();
    setImportCode(code);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        setStatusMsg({
          text: 'NB3: v3.0 세이브 코드가 클립보드에 복사되었습니다.',
          isError: false,
        });
        return;
      }
    } catch {
      // Clipboard write unavailable; code is already placed in textarea
    }
    setStatusMsg({
      text: 'NB3: v3.0 세이브 코드가 아래 입력란에 생성되었습니다. 복사해 보관하세요.',
      isError: false,
    });
  };

  const handleImportClick = () => {
    const trimmed = importCode.trim();
    if (!trimmed) {
      setStatusMsg({ text: '가져올 NB3: 또는 NB2: 세이브 코드를 입력하세요.', isError: true });
      return;
    }
    const ok = onImportSave(trimmed);
    if (ok) {
      setStatusMsg({ text: '세이브 데이터를 성공적으로 불러왔습니다.', isError: false });
    } else {
      setStatusMsg({
        text: '올바르지 않거나 지원되지 않는 세이브 코드입니다 (v3.0 NB3: 및 레거시 NB2: 지원).',
        isError: true,
      });
    }
  };

  const handleOpenResetConfirm = () => {
    const confirmDialog = confirmRef.current;
    if (confirmDialog && !confirmDialog.open) {
      confirmDialog.removeAttribute('data-closing');
      confirmDialog.showModal();
    }
  };

  const effectiveShakePct = settings.shakeEnabled ? Math.round(settings.shakeIntensity * 100) : 0;

  return (
    <>
      <dialog
        ref={dialogRef}
        className="nb-dialog nb-settings-dialog"
        aria-labelledby={titleId}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="nb-dialog-header">
          <h1 id={titleId} className="nb-dialog-title">
            <IconSettings size={18} style={{ color: 'var(--neon-cyan)' }} />
            <span>시스템 설정 // SETTINGS</span>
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
            <button type="submit" className="nb-btn nb-btn-sm nb-btn-ghost" autoFocus aria-label="설정 닫기">
              <IconClose size={14} />
              <span>닫기</span>
            </button>
          </form>
        </div>

        <div className="nb-dialog-body">
          {/* Audio Group */}
          <section className="nb-settings-group" aria-label="오디오 설정">
            <h2 className="nb-settings-group-title">AUDIO // 오디오</h2>

            <div className="nb-field-row">
              <div className="nb-field-label-row">
                <label htmlFor="nb-bgm-volume">BGM 볼륨 (배경음악)</label>
                <span
                  className="nb-mono"
                  style={{ color: settings.bgmMuted ? 'var(--neon-crimson)' : 'var(--neon-cyan-bright)' }}
                >
                  {settings.bgmMuted ? 'MUTED (0%)' : `${Math.round(settings.bgmVolume * 100)}%`}
                </span>
              </div>
              <div className="nb-audio-control-row">
                <button
                  type="button"
                  className={`nb-btn nb-btn-sm ${settings.bgmMuted ? 'nb-btn-crimson' : ''}`}
                  aria-pressed={settings.bgmMuted}
                  aria-label={settings.bgmMuted ? 'BGM 음소거 해제' : 'BGM 음소거'}
                  onClick={() => onUpdateSettings({ bgmMuted: !settings.bgmMuted })}
                >
                  {settings.bgmMuted ? <IconMute size={14} /> : <IconVolume size={14} />}
                  <span>{settings.bgmMuted ? 'MUTE' : 'BGM'}</span>
                </button>
                <input
                  id="nb-bgm-volume"
                  type="range"
                  className="nb-range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.bgmMuted ? 0 : settings.bgmVolume}
                  style={
                    { '--progress': `${(settings.bgmMuted ? 0 : settings.bgmVolume) * 100}%` } as CSSProperties
                  }
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateSettings({ bgmVolume: val, bgmMuted: val <= 0 });
                  }}
                />
              </div>
            </div>

            <div className="nb-field-row">
              <div className="nb-field-label-row">
                <label htmlFor="nb-sfx-volume">SFX 볼륨 (효과음)</label>
                <span
                  className="nb-mono"
                  style={{ color: settings.sfxMuted ? 'var(--neon-crimson)' : 'var(--neon-cyan-bright)' }}
                >
                  {settings.sfxMuted ? 'MUTED (0%)' : `${Math.round(settings.sfxVolume * 100)}%`}
                </span>
              </div>
              <div className="nb-audio-control-row">
                <button
                  type="button"
                  className={`nb-btn nb-btn-sm ${settings.sfxMuted ? 'nb-btn-crimson' : ''}`}
                  aria-pressed={settings.sfxMuted}
                  aria-label={settings.sfxMuted ? 'SFX 음소거 해제' : 'SFX 음소거'}
                  onClick={() => onUpdateSettings({ sfxMuted: !settings.sfxMuted })}
                >
                  {settings.sfxMuted ? <IconMute size={14} /> : <IconVolume size={14} />}
                  <span>{settings.sfxMuted ? 'MUTE' : 'SFX'}</span>
                </button>
                <input
                  id="nb-sfx-volume"
                  type="range"
                  className="nb-range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxMuted ? 0 : settings.sfxVolume}
                  style={
                    { '--progress': `${(settings.sfxMuted ? 0 : settings.sfxVolume) * 100}%` } as CSSProperties
                  }
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateSettings({ sfxVolume: val, sfxMuted: val <= 0 });
                  }}
                />
              </div>
            </div>
          </section>

          {/* Display & VFX Group */}
          <section className="nb-settings-group" aria-label="그래픽 및 시인성 설정">
            <h2 className="nb-settings-group-title">DISPLAY &amp; VFX // 그래픽 · 시인성</h2>

            <div className="nb-field-row">
              <div className="nb-field-label-row">
                <label htmlFor="nb-shake-intensity">화면 흔들림 강도</label>
                <span
                  className="nb-mono"
                  style={{ color: !settings.shakeEnabled ? 'var(--neon-amber-bright)' : 'var(--neon-cyan-bright)' }}
                >
                  {settings.shakeEnabled ? `${effectiveShakePct}%` : 'OFF (0%)'}
                </span>
              </div>
              <div
                className="nb-segmented"
                style={{ gridTemplateColumns: '1fr 1.6fr' }}
                role="group"
                aria-label="화면 흔들림 활성화"
              >
                <button
                  type="button"
                  className="nb-seg-btn"
                  aria-pressed={settings.shakeEnabled}
                  onClick={() => onUpdateSettings({ shakeEnabled: true })}
                >
                  흔들림 ON
                </button>
                <button
                  type="button"
                  className="nb-seg-btn"
                  aria-pressed={!settings.shakeEnabled}
                  onClick={() => onUpdateSettings({ shakeEnabled: false })}
                >
                  화면 흔들림 끄기 (OFF / 0%)
                </button>
              </div>
              <input
                id="nb-shake-intensity"
                type="range"
                className="nb-range"
                min={0}
                max={1}
                step={0.05}
                disabled={!settings.shakeEnabled}
                value={settings.shakeEnabled ? settings.shakeIntensity : 0}
                style={{ '--progress': `${effectiveShakePct}%` } as CSSProperties}
                onChange={(e) => onUpdateSettings({ shakeIntensity: Number(e.target.value) })}
              />
            </div>

            <div className="nb-field-row">
              <span className="nb-field-label-row">무기 이펙트 강도</span>
              <div className="nb-segmented" role="group" aria-label="무기 이펙트 강도">
                {VFX_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="nb-seg-btn"
                    aria-pressed={settings.vfxIntensity === opt.value}
                    onClick={() => onUpdateSettings({ vfxIntensity: opt.value })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="nb-field-row">
              <span className="nb-field-label-row">글로우 품질</span>
              <div className="nb-segmented" role="group" aria-label="글로우 품질">
                {QUALITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="nb-seg-btn"
                    aria-pressed={settings.glowQuality === opt.value}
                    onClick={() => onUpdateSettings({ glowQuality: opt.value })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="nb-field-row">
              <span className="nb-field-label-row">파티클 밀도</span>
              <div className="nb-segmented" role="group" aria-label="파티클 밀도">
                {PARTICLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="nb-seg-btn"
                    aria-pressed={settings.particleDensity === opt.value}
                    onClick={() => onUpdateSettings({ particleDensity: opt.value })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="nb-checkbox-grid">
              <label className="nb-checkbox-label">
                <input
                  type="checkbox"
                  className="nb-checkbox"
                  checked={settings.bossClarityMode}
                  onChange={(e) => onUpdateSettings({ bossClarityMode: e.target.checked })}
                />
                <span>보스전 무기 이펙트 자동 감쇠 (기믹 강조)</span>
              </label>

              <label className="nb-checkbox-label">
                <input
                  type="checkbox"
                  className="nb-checkbox"
                  checked={settings.showDamageNumbers}
                  onChange={(e) => onUpdateSettings({ showDamageNumbers: e.target.checked })}
                />
                <span>데미지 수치 표시</span>
              </label>

              <label className="nb-checkbox-label">
                <input
                  type="checkbox"
                  className="nb-checkbox"
                  checked={settings.autoShowSummary}
                  onChange={(e) => onUpdateSettings({ autoShowSummary: e.target.checked })}
                />
                <span>런 종료 요약 자동 표시</span>
              </label>
            </div>
          </section>

          {/* Data Protocol Group */}
          <section className="nb-settings-group" aria-label="세이브 데이터 관리">
            <h2 className="nb-settings-group-title">DATA PROTOCOL // 세이브 백업 및 복구</h2>

            <div className="nb-field-row">
              <div className="nb-field-label-row">
                <label htmlFor={importTextareaId}>세이브 코드 (v3.0 NB3: / 레거시 NB2: 호환)</label>
                <span className="nb-mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  누적 런 {save.stats.totalRuns}회
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <button type="button" className="nb-btn nb-btn-sm nb-btn-primary" onClick={handleExportClick}>
                  세이브 내보내기 (NB3: 복사)
                </button>
                <button type="button" className="nb-btn nb-btn-sm" onClick={handleImportClick}>
                  세이브 가져오기
                </button>
                <button
                  type="button"
                  className="nb-btn nb-btn-sm nb-btn-crimson"
                  style={{ marginLeft: 'auto' }}
                  onClick={handleOpenResetConfirm}
                >
                  데이터 초기화
                </button>
              </div>

              <textarea
                id={importTextareaId}
                className="nb-textarea"
                placeholder="여기에 NB3: (또는 레거시 NB2:) 세이브 코드를 붙여넣으세요..."
                value={importCode}
                onChange={(e) => setImportCode(e.target.value)}
              />

              <div
                className={`nb-inline-status ${statusMsg.isError ? 'is-error' : ''}`}
                aria-live="polite"
              >
                {statusMsg.text}
              </div>
            </div>
          </section>
        </div>
      </dialog>

      {/* Sibling Reset Confirmation <dialog> (never nested inside SettingsDialog) */}
      <dialog
        ref={confirmRef}
        className="nb-dialog nb-confirm-dialog"
        aria-labelledby={confirmTitleId}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="nb-dialog-header">
          <h1 id={confirmTitleId} className="nb-dialog-title" style={{ color: 'var(--neon-crimson)' }}>
            <IconAlert size={18} />
            <span>세이브 데이터를 초기화할까요?</span>
          </h1>
        </div>
        <div className="nb-dialog-body">
          <p className="nb-desc-text" style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            초기화하면 모든 보유 자원(BIT, CORE, QUANTUM, OMEGA), 스킬 트리 레벨, 보스 격파 기록 및 업적이
            영구적으로 삭제됩니다. 계속하기 전에 필요하면 <span className="nb-mono">NB3:</span> 코드를
            백업하세요.
          </p>
        </div>
        <div className="nb-dialog-footer">
          <button
            type="button"
            className="nb-btn"
            autoFocus
            onClick={() => confirmRef.current && void closeDialogWithTransition(confirmRef.current, 'cancel')}
          >
            취소 (KEEP SAVE)
          </button>
          <button
            type="button"
            className="nb-btn nb-btn-crimson"
            onClick={() => confirmRef.current && void closeDialogWithTransition(confirmRef.current, 'confirm')}
          >
            완전 초기화 (RESET)
          </button>
        </div>
      </dialog>
    </>
  );
}
