import { CSSProperties, useEffect, useState } from 'react';
import { BOSSES } from '../game/bosses';
import { formatClock, formatNumber } from '../game/format';
import { RunSummary } from '../game/types';
import {
  IconBit,
  IconBolt,
  IconCore,
  IconLoop,
  IconOmega,
  IconQuantum,
  IconStar,
  IconTrophy,
} from './Icons';

export interface RunSummaryModalProps {
  summary: RunSummary;
  autoLoopEnabled: boolean;
  onCancelAutoLoop: () => void;
  onRetryRun: () => void;
  onOpenTree: () => void;
}

export function RunSummaryModal({
  summary,
  autoLoopEnabled,
  onCancelAutoLoop,
  onRetryRun,
  onOpenTree,
}: RunSummaryModalProps) {
  const boss = summary.bossId ? BOSSES[summary.bossId] : null;
  const growthText =
    summary.growthPct === null
      ? null
      : `${summary.growthPct >= 0 ? '+' : ''}${summary.growthPct}%`;

  const shouldAutoLoop = autoLoopEnabled && !summary.firstTimeBossClear;
  const [countdown, setCountdown] = useState(2);

  useEffect(() => {
    if (!shouldAutoLoop) return;
    setCountdown(2);
    const t1 = window.setTimeout(() => setCountdown(1), 1000);
    const t2 = window.setTimeout(() => {
      onRetryRun();
    }, 2000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [shouldAutoLoop, summary.runNumber, onRetryRun]);

  return (
    <main className="nb-center-screen">
      <section className="nb-summary-card" aria-labelledby="summary-heading">
        <div className="nb-summary-header">
          <div>
            <span className="nb-eyebrow" style={{ marginBottom: '0.45rem' }}>
              RUN #{summary.runNumber} //{' '}
              {summary.isBossRun
                ? 'BOSS BREACH'
                : summary.overclockLevel > 0
                  ? `OVERCLOCK OC ${summary.overclockLevel}`
                  : `SECTOR FARM · WAVE ${summary.maxWaveReached}/5`}
            </span>
            <h1 id="summary-heading" className="nb-display nb-summary-heading">
              침투 세션 종료 요약
            </h1>
          </div>
          <span className="nb-summary-duration">
            <span>소요 시간</span>
            <strong style={{ color: 'var(--text-primary)' }}>{formatClock(summary.durationSec)}</strong>
          </span>
        </div>

        {summary.isBossRun && boss && (
          <div
            className="nb-summary-banner"
            style={
              {
                '--banner-accent': summary.bossDefeated ? 'var(--neon-green)' : 'var(--neon-crimson)',
              } as CSSProperties
            }
          >
            <div className="nb-summary-banner-head">
              <span className="nb-metric-label-row">
                {summary.bossDefeated && summary.firstTimeBossClear && (
                  <IconStar size={15} style={{ color: 'var(--neon-amber-bright)' }} />
                )}
                <span>
                  {summary.bossDefeated
                    ? summary.firstTimeBossClear
                      ? `보스 최초 격파 성공 // ${boss.name}`
                      : `보스 격파 완료 // ${boss.name}`
                    : `보스 침투 실패 // ${boss.name}`}
                </span>
              </span>
              {summary.isNewBossRecord && (
                <span
                  className="nb-mono nb-metric-label-row"
                  style={{ color: 'var(--neon-amber-bright)', fontSize: '0.8rem' }}
                >
                  <IconTrophy size={14} />
                  <span>NEW BEST {formatClock(summary.durationSec)}</span>
                </span>
              )}
            </div>
            <div className="nb-summary-banner-desc">
              {summary.bossDefeated
                ? summary.firstTimeBossClear
                  ? boss.unlockNote
                  : summary.overclockLevel > 0
                    ? `오버클럭 OC ${summary.overclockLevel} 보스 격파 완료! OMEGA 초월 보상이 지급되었습니다.`
                    : '이미 최초 보상을 획득한 보스입니다 (일반 재도전 보상 5% 지급 · 아레나 파밍으로 성장하세요).'
                : `${boss.recommendedDpsLabel} 달성 및 궤도 실드 파일런 파괴 그로기를 활용해 재도전하세요.`}
            </div>
          </div>
        )}

        {summary.overclockTierAdvanced && (
          <div
            className="nb-summary-banner"
            style={
              {
                '--banner-accent': 'var(--neon-omega)',
                color: 'var(--neon-omega-bright)',
                fontWeight: 700,
                fontSize: '0.86rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              } as CSSProperties
            }
          >
            <IconStar size={15} style={{ color: 'var(--neon-omega-bright)' }} />
            <span>OVERCLOCK TIER {summary.overclockLevel} 돌파! 다음 OC 티어가 해금되었습니다!</span>
          </div>
        )}

        <div className="nb-summary-grid">
          <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-cyan)' } as CSSProperties}>
            <span className="nb-stat-label nb-metric-label-row">
              <IconBit size={12} style={{ color: 'var(--neon-cyan)' }} />
              <span>획득 BIT</span>
            </span>
            <span className="nb-stat-value" style={{ color: 'var(--neon-cyan-bright)' }}>
              +{formatNumber(summary.earned.bit)}
            </span>
            {growthText && (
              <span
                className={`nb-mono ${summary.growthPct !== null && summary.growthPct >= 0 ? 'nb-growth-pos' : 'nb-growth-neg'}`}
                style={{ display: 'block', fontSize: '0.76rem', marginTop: '0.2rem' }}
              >
                직전 대비 {growthText}
              </span>
            )}
          </div>

          <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-amber)' } as CSSProperties}>
            <span className="nb-stat-label nb-metric-label-row">
              <IconCore size={12} style={{ color: 'var(--neon-amber)' }} />
              <span>획득 CORE</span>
            </span>
            <span className="nb-stat-value" style={{ color: 'var(--neon-amber-bright)' }}>
              +{formatNumber(summary.earned.core)}
            </span>
          </div>

          <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-violet)' } as CSSProperties}>
            <span className="nb-stat-label nb-metric-label-row">
              <IconQuantum size={12} style={{ color: 'var(--neon-violet)' }} />
              <span>획득 QUANTUM</span>
            </span>
            <span className="nb-stat-value" style={{ color: 'var(--neon-violet-bright)' }}>
              +{formatNumber(summary.earned.quantum)}
            </span>
          </div>

          {summary.earned.omega > 0 && (
            <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-omega)' } as CSSProperties}>
              <span className="nb-stat-label nb-metric-label-row">
                <IconOmega size={12} style={{ color: 'var(--neon-omega)' }} />
                <span>획득 OMEGA</span>
              </span>
              <span className="nb-stat-value" style={{ color: 'var(--neon-omega-bright)' }}>
                +{formatNumber(summary.earned.omega)}
              </span>
            </div>
          )}

          <div className="nb-metric-box">
            <span className="nb-stat-label">파괴한 노드 / 정예</span>
            <span className="nb-stat-value">
              {formatNumber(summary.nodesDestroyed)} / {summary.elitesDestroyed}
            </span>
          </div>

          <div className="nb-metric-box">
            <span className="nb-stat-label">최대 콤보</span>
            <span className="nb-stat-value">{summary.maxCombo}x</span>
          </div>

          <div className="nb-metric-box">
            <span className="nb-stat-label">최고 DPS / 처치 속도</span>
            <span className="nb-stat-value">
              {formatNumber(summary.peakDps)} / {summary.killsPerSec.toFixed(1)}/s
            </span>
          </div>

          <div className="nb-metric-box">
            <span className="nb-stat-label">EMP 발동 횟수</span>
            <span className="nb-stat-value">{summary.empCount}회</span>
          </div>
        </div>

        {shouldAutoLoop && (
          <div className="nb-autoloop-bar">
            <span className="nb-mono nb-metric-label-row" style={{ color: '#e9d5ff' }}>
              <IconLoop size={15} />
              <span>자동 연속 런 활성화 — {countdown}초 후 자동 재침투...</span>
            </span>
            <button type="button" className="nb-btn nb-btn-sm nb-btn-crimson" onClick={onCancelAutoLoop}>
              자동 반복 중지
            </button>
          </div>
        )}

        <div className="nb-summary-actions">
          <button type="button" className="nb-btn nb-btn-primary" onClick={onOpenTree}>
            스킬 트리 강화 // UPGRADE TREE
          </button>
          <button type="button" className="nb-btn" onClick={onRetryRun}>
            <IconBolt size={15} />
            <span>즉시 재침투 // RE-BREACH</span>
          </button>
        </div>
      </section>
    </main>
  );
}
