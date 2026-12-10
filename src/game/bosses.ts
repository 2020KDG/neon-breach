import { BossDef, BossId } from './types';

export const BOSS_REPEAT_REWARD_RATIO = 0.05;
export const BOSS_PYLON_DAMAGE_REDUCTION = 0.92; // 92% reduction while >=1 Shield Pylon active
export const BOSS_BASE_STAGGER_MULT = 2.2;
export const BOSS_BASE_STAGGER_DURATION = 6.5;

export const BOSSES: Record<BossId, BossDef> = {
  sentinel: {
    id: 'sentinel',
    name: 'FIREWALL SENTINEL',
    subtitle: '제1방화벽 수호자 // CORE GATEKEEPER',
    wingColor: '#ff2a6d',
    unlockSkillId: 'proto_boss_1',
    maxHp: 10_500_000,
    timeLimitSec: 50,
    phases: 2,
    shieldSegments: 2,
    pylonHpRatio: 0.042,
    drainPerSec: 0.12,
    reward: { bit: 22_000, core: 26, quantum: 0, omega: 0 },
    unlockNote: '아레나 CORE 드롭 해금 + Tier 2 전투 스킬(플라즈마 레일건·프리즘 리코셰·정예 처형) 개방',
    patternSummary: '궤도 실드 파일런 2기(파괴 시 그로기 폭딜) + 예고 후 스위핑 위험 레이저',
    recommendedDpsLabel: '약 350K+ DPS',
  },
  nexus: {
    id: 'nexus',
    name: 'AEGIS NEXUS',
    subtitle: '제2방화벽 중추 // QUANTUM SEAL',
    wingColor: '#00f0ff',
    unlockSkillId: 'proto_boss_2',
    maxHp: 1_450_000_000,
    timeLimitSec: 52,
    phases: 3,
    shieldSegments: 3,
    pylonHpRatio: 0.060,
    drainPerSec: 0.16,
    reward: { bit: 950_000, core: 220, quantum: 28, omega: 0 },
    unlockNote: '아레나 QUANTUM 드롭 해금 + Tier 3 전투 스킬(미니 블랙홀·위성 폭격·하이퍼 피버) 개방',
    patternSummary: '궤도 실드 파일런 3기 + 교차 위험 레이저 + 오염 장판 존 생성',
    recommendedDpsLabel: '약 55M+ DPS',
  },
  warden: {
    id: 'warden',
    name: 'SINGULARITY WARDEN',
    subtitle: '심연 감시자 // OMEGA WARDEN',
    wingColor: '#ffb800',
    unlockSkillId: 'proto_boss_3',
    maxHp: 205_000_000_000,
    timeLimitSec: 54,
    phases: 3,
    shieldSegments: 4,
    pylonHpRatio: 0.112,
    drainPerSec: 0.20,
    reward: { bit: 45_000_000, core: 4_800, quantum: 320, omega: 0 },
    unlockNote: '최종장 Tier 4(양자 분신 커서·슈퍼노바 리액터) 및 MAINFRAME OVERRIDE 해금',
    patternSummary: '궤도 실드 파일런 4기 + 이중 회전 레이저 + 중력 펄스 + 퀀텀 프리즘 호위',
    recommendedDpsLabel: '약 6.5B+ DPS',
  },
  mainframe: {
    id: 'mainframe',
    name: 'MAINFRAME ZERO',
    subtitle: '중앙 메인프레임 코어 // FINAL BREACH',
    wingColor: '#b347ff',
    unlockSkillId: 'proto_mainframe',
    maxHp: 30_500_000_000_000,
    timeLimitSec: 76,
    phases: 4,
    shieldSegments: 5,
    pylonHpRatio: 0.044,
    drainPerSec: 0.22,
    reward: { bit: 1_200_000_000, core: 80_000, quantum: 4_500, omega: 25 },
    unlockNote: '엔딩 달성! 스마트 오토에임([A]) + 자동 연속 런 + OMEGA 초월 어센션 해금',
    patternSummary: '4페이즈 육각 멜트다운 · 파일런 5기 · 삼중 회전 빔 + 다중 오염 존 + 최후 대폭발',
    recommendedDpsLabel: '약 650B+ DPS',
  },
};

export const BOSS_ORDER: BossId[] = ['sentinel', 'nexus', 'warden', 'mainframe'];

export const OVERCLOCK_MILESTONES = [
  { tier: 1, title: 'OC 1 // ASCENSION INITIATED', desc: 'OMEGA 어센션 노드 5종 해금 & 프리즈마 스파크 활성화' },
  { tier: 5, title: 'OC 5 // PRISMA OVERDRIVE', desc: '폭발·충격파가 멀티컬러 프리즈마 파동으로 진화' },
  { tier: 10, title: 'OC 10 // HYPERNOVA SYMPHONY', desc: '처치 연쇄 시 화면 전체 불꽃 파티클 2배 & 무지개 아크' },
  { tier: 15, title: 'OC 15 // SINGULARITY CROWN', desc: '오토파일럿 혜성 잔상 강화 & 초월 궤도 폭격 빈도 상승' },
  { tier: 20, title: 'OC 20 // ABSOLUTE ZERO', desc: '최종 마스터 배지 & 무한 오버클럭 궁극 이펙트 해방' },
] as const;
