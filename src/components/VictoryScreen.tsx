import { CSSProperties } from 'react';
import { ACHIEVEMENTS } from '../game/achievements';
import { formatDuration, formatNumber } from '../game/format';
import { SaveState } from '../game/types';
import { IconAuto, IconLoop, IconOmega, IconSpeed } from './Icons';

export interface VictoryScreenProps {
  save: SaveState;
  onEnterEndlessOverclock: () => void;
  onReturnToTree: () => void;
}

export function VictoryScreen({
  save,
  onEnterEndlessOverclock,
  onReturnToTree,
}: VictoryScreenProps) {
  const clearTime = save.stats.clearTimeSec ?? save.stats.totalPlayTimeSec;

  return (
    <main className="nb-center-screen">
      <section className="nb-summary-card nb-victory-card" aria-labelledby="victory-heading">
        <span
          className="nb-eyebrow"
          style={{ borderColor: 'var(--neon-omega)', color: 'var(--neon-omega-bright)' }}
        >
          SYSTEM OVERRIDE COMPLETE // MAINFRAME ZERO CLEARED
        </span>
        <h1
          id="victory-heading"
          className="nb-title-logo"
          style={{ fontSize: 'clamp(1.75rem, 1.15rem + 2.4vw, 2.8rem)' }}
        >
          MAINFRAME BREACHED
        </h1>
        <p className="nb-desc-text" style={{ color: 'var(--text-secondary)', marginTop: '0.65rem' }}>
          중앙 메인프레임 코어를 완전히 해체했습니다! 이제 엔드게임 <strong>OMEGA 어센션</strong>이
          해금되었습니다:
        </p>

        <div className="nb-unlock-grid">
          <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-cyan)' } as CSSProperties}>
            <strong className="nb-unlock-title" style={{ color: 'var(--neon-cyan-bright)' }}>
              <IconAuto size={15} />
              <span>스마트 오토에임 [A]</span>
            </strong>
            <div className="nb-unlock-desc">
              정예·파일런 자동 추적, 위험 장판 회피, 자동 EMP로 손 놓고 화려한 폭주 감상!
            </div>
          </div>

          <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-omega)' } as CSSProperties}>
            <strong className="nb-unlock-title" style={{ color: 'var(--neon-omega-bright)' }}>
              <IconOmega size={15} />
              <span>초월 노드 5종 &amp; OC 20</span>
            </strong>
            <div className="nb-unlock-desc">
              OC 1→5→10→15→20 돌파마다 프리즈마 이펙트 진화 및 무한 OMEGA 강화!
            </div>
          </div>

          <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-violet)' } as CSSProperties}>
            <strong className="nb-unlock-title" style={{ color: 'var(--neon-violet-bright)' }}>
              <IconLoop size={15} />
              <span>
                자동 연속 런 &amp; <IconSpeed size={13} /> 2x/4x 배속
              </span>
            </strong>
            <div className="nb-unlock-desc">
              오토에임·고속 배속과 결합해 무한 연쇄 폭발과 어센션 파밍을 자동 반복!
            </div>
          </div>
        </div>

        <div className="nb-summary-grid">
          <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-green)' } as CSSProperties}>
            <span className="nb-stat-label">클리어 타임</span>
            <span className="nb-stat-value" style={{ color: 'var(--neon-green-bright)' }}>
              {formatDuration(clearTime)}
            </span>
          </div>
          <div className="nb-metric-box">
            <span className="nb-stat-label">총 침투 횟수</span>
            <span className="nb-stat-value">{save.stats.totalRuns}회</span>
          </div>
          <div className="nb-metric-box">
            <span className="nb-stat-label">파괴한 노드 / 정예</span>
            <span className="nb-stat-value">
              {formatNumber(save.stats.totalNodesDestroyed)} / {formatNumber(save.stats.totalElitesDestroyed)}
            </span>
          </div>
          <div className="nb-metric-box">
            <span className="nb-stat-label">최고 콤보 / 최고 DPS</span>
            <span className="nb-stat-value">
              {save.stats.bestCombo}x / {formatNumber(save.stats.bestDps)}
            </span>
          </div>
          <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-amber)' } as CSSProperties}>
            <span className="nb-stat-label">누적 CORE / QUANTUM</span>
            <span className="nb-stat-value" style={{ color: 'var(--neon-amber-bright)' }}>
              {formatNumber(save.stats.totalCoreEarned)} / {formatNumber(save.stats.totalQuantumEarned)}
            </span>
          </div>
          <div className="nb-metric-box" style={{ '--metric-accent': 'var(--neon-violet)' } as CSSProperties}>
            <span className="nb-stat-label">업적 달성</span>
            <span className="nb-stat-value" style={{ color: 'var(--neon-violet-bright)' }}>
              {save.unlockedAchievements.length} / {ACHIEVEMENTS.length}
            </span>
          </div>
        </div>

        <div className="nb-summary-actions">
          <button type="button" className="nb-btn" onClick={onReturnToTree}>
            <IconOmega size={15} />
            <span>스킬 트리에서 OMEGA 노드 확인</span>
          </button>
          <button type="button" className="nb-btn nb-btn-violet" onClick={onEnterEndlessOverclock}>
            <IconAuto size={15} />
            <span>오토에임 + 오버클럭 OC 1 바로 출격!</span>
          </button>
        </div>
      </section>
    </main>
  );
}
