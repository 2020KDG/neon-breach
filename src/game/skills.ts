import { ACHIEVEMENTS, registerSkillMaxLevels } from './achievements';
import { BOSS_BASE_STAGGER_DURATION, BOSS_BASE_STAGGER_MULT } from './bosses';
import { BossId, ComputedStats, SkillNodeDef, WingId } from './types';

function polar(angleDeg: number, radius: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.round(Math.cos(rad) * radius),
    y: Math.round(Math.sin(rad) * radius),
  };
}

// 5 primary wings spaced 72 degrees apart starting from -90 (top)
const WING_ANGLES: Record<Exclude<WingId, 'core' | 'endgame'>, number> = {
  offense: -90,
  economy: -18,
  stability: 54,
  automation: 126,
  protocol: 198,
};

function wp(
  wing: Exclude<WingId, 'core' | 'endgame'>,
  offsetDeg: number,
  radius: number
): { x: number; y: number } {
  return polar(WING_ANGLES[wing] + offsetDeg, radius);
}

export const WING_META: Record<WingId, { label: string; eng: string; color: string }> = {
  core: { label: '브릿지 코어', eng: 'ROOT', color: '#ffffff' },
  offense: { label: '공격 프로토콜', eng: 'OFFENSE', color: '#ff2a6d' },
  economy: { label: '수집 · 연산', eng: 'ECONOMY', color: '#00f0ff' },
  stability: { label: '안정성 · EMP', eng: 'STABILITY', color: '#00ff9d' },
  automation: { label: '자율 · 연쇄', eng: 'SWARM', color: '#ffb800' },
  protocol: { label: '섹터 · 보스', eng: 'PROTOCOL', color: '#b347ff' },
  endgame: { label: '초월 어센션', eng: 'OMEGA', color: '#ff77ff' },
};

export const SKILL_NODES: SkillNodeDef[] = [
  // ================= ROOT (1) =================
  {
    id: 'root_breach',
    name: 'BREACH 커널 가동',
    engTag: 'ROOT // KERNEL',
    wing: 'core',
    description: '커서 침투 오라를 가동하고 모든 기본 공격력과 BIT 효율을 끌어올립니다.',
    effectSummary: (l) => `기본 오라 피해 +${l * 15}%, BIT 획득 +${l * 15}%`,
    x: 0,
    y: 0,
    requires: [],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 15,
    costGrowth: 2.2,
    icon: 'kernel',
    tier: 1,
  },

  // ================= 1. OFFENSE WING (-90 deg, Crimson, 18 nodes) =================
  {
    id: 'off_pulse_amp',
    name: '펄스 증폭기',
    engTag: 'OFF // AMP',
    wing: 'offense',
    description: '커서 오라의 기본 타격 피해를 대폭 증가시킵니다.',
    effectSummary: (l) => `오라 기본 피해 +${l * 38}%`,
    ...wp('offense', 0, 160),
    requires: ['root_breach'],
    currency: 'bit',
    maxLevel: 8,
    baseCost: 22,
    costGrowth: 1.78,
    icon: 'blade',
    tier: 1,
  },
  {
    id: 'off_aura_radius',
    name: '오라 영역 확장',
    engTag: 'OFF // RADIUS',
    wing: 'offense',
    description: '커서 침투 반경을 넓혀 한 번에 더 많은 노드를 포착합니다.',
    effectSummary: (l) => `커서 반경 +${l * 11}px`,
    ...wp('offense', -17, 305),
    requires: ['off_pulse_amp'],
    currency: 'bit',
    maxLevel: 6,
    baseCost: 55,
    costGrowth: 1.95,
    icon: 'radius',
    tier: 1,
  },
  {
    id: 'off_tick_rate',
    name: '고주파 클럭',
    engTag: 'OFF // HERTZ',
    wing: 'offense',
    description: '초당 타격 빈도를 높여 화력과 콤보 누적 속도를 가속합니다.',
    effectSummary: (l) => `초당 타격 횟수 +${(l * 1.4).toFixed(1)}/s`,
    ...wp('offense', 17, 305),
    requires: ['off_pulse_amp'],
    currency: 'bit',
    maxLevel: 6,
    baseCost: 70,
    costGrowth: 2.0,
    icon: 'hertz',
    tier: 1,
  },
  {
    id: 'off_crit_core',
    name: '치명타 커널',
    engTag: 'OFF // CRIT',
    wing: 'offense',
    description: '약점 타격 확률을 높여 폭발적인 크리티컬 피해를 가합니다.',
    effectSummary: (l) => `치명타 확률 +${l * 6}%`,
    ...wp('offense', -23, 455),
    requires: ['off_aura_radius'],
    currency: 'bit',
    maxLevel: 6,
    baseCost: 280,
    costGrowth: 2.1,
    icon: 'crit',
    tier: 1,
  },
  {
    id: 'off_auto_laser',
    name: '타게팅 레이저',
    engTag: 'OFF // BEAM',
    wing: 'offense',
    description: '커서 주변 노드를 자동으로 조준 사격하는 네온 레이저를 가동합니다.',
    effectSummary: (l) => (l === 0 ? '레이저 미가동' : `동시 조준 ${l}기 (오라의 ${85 + l * 20}% 피해)`),
    ...wp('offense', 0, 455),
    requires: ['off_aura_radius', 'off_tick_rate'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 420,
    costGrowth: 2.55,
    icon: 'laser',
    tier: 1,
  },
  {
    id: 'off_armor_shred',
    name: '방화벽 파쇄',
    engTag: 'OFF // PIERCE',
    wing: 'offense',
    description: '방화벽(FIREWALL)과 정예 장갑의 피해 감쇄를 관통합니다.',
    effectSummary: (l) => `장갑 관통 +${l * 18}%`,
    ...wp('offense', 23, 455),
    requires: ['off_tick_rate'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 340,
    costGrowth: 2.15,
    icon: 'pierce',
    tier: 1,
  },
  // Tier 2 (CORE)
  {
    id: 'off_crit_damage',
    name: '치명 배율 증폭',
    engTag: 'OFF // CRIT_X',
    wing: 'offense',
    description: '치명타 피해 배율을 극대화합니다.',
    effectSummary: (l) => `치명타 배율 +${l * 55}%`,
    ...wp('offense', -25, 610),
    requires: ['off_crit_core'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 6,
    baseCost: 12,
    costGrowth: 1.95,
    icon: 'crit_x',
    tier: 2,
  },
  {
    id: 'off_prism_split',
    name: '프리즘 멀티빔',
    engTag: 'OFF // MULTI',
    wing: 'offense',
    description: '자동 레이저의 연사 속도와 사거리를 크게 향상시킵니다.',
    effectSummary: (l) => `레이저 연사 +${l * 28}%, 사거리 +${l * 35}px`,
    ...wp('offense', -8, 610),
    requires: ['off_auto_laser'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 15,
    costGrowth: 2.0,
    icon: 'prism_split',
    tier: 2,
  },
  {
    id: 'off_plasma_overvolt',
    name: '플라즈마 과전압',
    engTag: 'OFF // OVERVOLT',
    wing: 'offense',
    description: '전체 공격력을 곱연산으로 증폭시킵니다.',
    effectSummary: (l) => `전체 피해 x${Math.pow(1.2, l).toFixed(2)}`,
    ...wp('offense', 9, 610),
    requires: ['off_auto_laser', 'off_armor_shred'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 6,
    baseCost: 26,
    costGrowth: 2.25,
    icon: 'overvolt',
    tier: 2,
  },
  {
    id: 'off_boss_hunter',
    name: '코어 슬레이어',
    engTag: 'OFF // BOSS_DMG',
    wing: 'offense',
    description: '보스 본체와 궤도 실드 파일런에게 가하는 피해를 증폭합니다.',
    effectSummary: (l) => `보스 & 파일런 피해 +${l * 25}%`,
    ...wp('offense', 26, 610),
    requires: ['off_armor_shred'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 22,
    costGrowth: 2.15,
    icon: 'boss_hunter',
    tier: 2,
  },
  // NEW Act 2 weapons/mechanics
  {
    id: 'off_railgun',
    name: '플라즈마 레일건',
    engTag: 'OFF // RAILGUN',
    wing: 'offense',
    description: '주기적으로 가장 단단한 정예·보스·파일런을 향해 화면 전체를 관통하는 초고열 빔을 발사합니다!',
    effectSummary: (l) =>
      l === 0
        ? '레일건 미해금'
        : `${Math.max(1.3, 3.6 - l * 0.42).toFixed(1)}초마다 관통 폭격 (오라의 ${(6 + l * 3.2).toFixed(1)}배 피해)`,
    ...wp('offense', -28, 765),
    requires: ['off_crit_damage'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 26,
    costGrowth: 2.15,
    icon: 'railgun',
    tier: 2,
  },
  {
    id: 'off_elite_exec',
    name: '정예 처형 프로토콜',
    engTag: 'OFF // EXECUTE',
    wing: 'offense',
    description: '체력이 임계치 이하인 정예·방화벽·보스 파일런을 즉시 분쇄 처형하고 대형 폭발을 일으킵니다!',
    effectSummary: (l) => (l === 0 ? '처형 미해금' : `체력 ${8 + l * 4}% 이하 정예·파일런 즉사 처형`),
    ...wp('offense', 28, 765),
    requires: ['off_boss_hunter'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 30,
    costGrowth: 2.1,
    icon: 'execute',
    tier: 2,
  },
  // Tier 3 (QUANTUM)
  {
    id: 'off_super_crit',
    name: '슈퍼 크리티컬',
    engTag: 'OFF // HYPER_CRIT',
    wing: 'offense',
    description: '치명타 발생 시 확률적으로 초월적인 슈퍼 크리티컬이 터집니다.',
    effectSummary: (l) => `슈퍼 치명타 확률 ${l * 12}%, 배율 x${(2.2 + l * 0.5).toFixed(2)}`,
    ...wp('offense', -16, 765),
    requires: ['off_crit_damage', 'off_prism_split'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 5,
    baseCost: 14,
    costGrowth: 2.15,
    icon: 'super_crit',
    tier: 3,
  },
  {
    id: 'off_quantum_edge',
    name: '퀀텀 절단선',
    engTag: 'OFF // Q_EDGE',
    wing: 'offense',
    description: '양자 에너지로 모든 공격의 기본 배율을 기하급수적으로 끌어올립니다.',
    effectSummary: (l) => `전체 피해 x${Math.pow(1.36, l).toFixed(2)}`,
    ...wp('offense', 0, 765),
    requires: ['off_plasma_overvolt'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 6,
    baseCost: 28,
    costGrowth: 2.35,
    icon: 'quantum_edge',
    tier: 3,
  },
  {
    id: 'off_singularity_core',
    name: '특이점 붕괴 포격',
    engTag: 'OFF // ANNIHILATE',
    wing: 'offense',
    description: '메인프레임 붕괴를 위한 고화력 프로토콜. 모든 피해와 보스 피해를 크게 증폭합니다.',
    effectSummary: (l) => `전체 피해 x${Math.pow(1.48, l).toFixed(2)}, 보스 피해 +${l * 60}%`,
    ...wp('offense', 16, 765),
    requires: ['off_plasma_overvolt', 'off_boss_hunter'],
    requiredBoss: 'warden',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 340,
    costGrowth: 2.55,
    icon: 'singularity',
    tier: 4,
  },
  // Tier 3–4 Outer Ring (r = 920)
  {
    id: 'off_railgun_overcharge',
    name: '레일건 과충전 코일',
    engTag: 'OFF // RAIL_MAX',
    wing: 'offense',
    description: '플라즈마 레일건의 빔 폭·발사 속도·관통 화력을 대폭 강화하고 경로에 충격파를 남깁니다.',
    effectSummary: (l) => `레일건 피해 +${l * 65}%, 쿨다운 -${l * 12}%`,
    ...wp('offense', -22, 920),
    requires: ['off_railgun'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 22,
    costGrowth: 2.2,
    icon: 'rail_max',
    tier: 3,
  },
  {
    id: 'off_prism_nova',
    name: '프리즘 분열 과부하',
    engTag: 'OFF // PRISM_NV',
    wing: 'offense',
    description: '레일건과 리코셰 탄막이 적중할 때마다 연쇄 스파크와 미니 노바 폭발이 추가 발동합니다!',
    effectSummary: (l) => `프리즘 연쇄 폭발 Lv.${l} (보조 피해 +${l * 45}%)`,
    ...wp('offense', -5, 920),
    requires: ['off_super_crit', 'off_quantum_edge'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 28,
    costGrowth: 2.25,
    icon: 'prism_nova',
    tier: 3,
  },
  {
    id: 'off_final_overdrive',
    name: '메인프레임 해체 프로토콜',
    engTag: 'OFF // ZERO_CUT',
    wing: 'offense',
    description: '최종장 MAINFRAME ZERO를 분쇄하기 위한 궁극의 오버드라이브 화력 증폭 모듈입니다.',
    effectSummary: (l) => `전체 피해 x${Math.pow(1.52, l).toFixed(2)}, 슈퍼치명타 +${l * 8}%`,
    ...wp('offense', 14, 920),
    requires: ['off_singularity_core', 'off_elite_exec'],
    requiredBoss: 'warden',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 480,
    costGrowth: 2.6,
    icon: 'overdrive_zero',
    tier: 4,
  },

  // ================= 2. ECONOMY WING (-18 deg, Cyan, 16 nodes) =================
  {
    id: 'eco_bit_harvester',
    name: 'BIT 수확 프로토콜',
    engTag: 'ECO // BIT',
    wing: 'economy',
    description: '파괴한 노드에서 드롭되는 BIT 가치를 증가시킵니다.',
    effectSummary: (l) => `BIT 획득량 +${l * 35}%`,
    ...wp('economy', 0, 160),
    requires: ['root_breach'],
    currency: 'bit',
    maxLevel: 8,
    baseCost: 20,
    costGrowth: 1.8,
    icon: 'bit_chip',
    tier: 1,
  },
  {
    id: 'eco_magnet',
    name: '데이터 자석',
    engTag: 'ECO // MAGNET',
    wing: 'economy',
    description: '커서가 파편을 끌어당기는 범위와 흡수 속도를 늘립니다.',
    effectSummary: (l) => `자석 반경 +${l * 45}px`,
    ...wp('economy', -17, 305),
    requires: ['eco_bit_harvester'],
    currency: 'bit',
    maxLevel: 6,
    baseCost: 45,
    costGrowth: 1.85,
    icon: 'magnet',
    tier: 1,
  },
  {
    id: 'eco_spawn_density',
    name: '패킷 밀도 증폭',
    engTag: 'ECO // DENSITY',
    wing: 'economy',
    description: '아레나에 더 많은 노드가 더 빠르게 스폰됩니다.',
    effectSummary: (l) => `스폰 속도 +${l * 24}%, 최대 노드 +${l * 8}`,
    ...wp('economy', 17, 305),
    requires: ['eco_bit_harvester'],
    currency: 'bit',
    maxLevel: 7,
    baseCost: 85,
    costGrowth: 1.95,
    icon: 'density',
    tier: 1,
  },
  {
    id: 'eco_combo_dividend',
    name: '콤보 배당금',
    engTag: 'ECO // COMBO',
    wing: 'economy',
    description: '연속 파괴 콤보가 높을수록 파편 가치가 상승합니다.',
    effectSummary: (l) => `콤보 1스택당 BIT +${(l * 0.45).toFixed(2)}%`,
    ...wp('economy', -23, 455),
    requires: ['eco_magnet'],
    currency: 'bit',
    maxLevel: 6,
    baseCost: 260,
    costGrowth: 2.05,
    icon: 'combo',
    tier: 1,
  },
  {
    id: 'eco_vault_scanner',
    name: '보물 금고 탐지',
    engTag: 'ECO // VAULT',
    wing: 'economy',
    description: '고농축 자원을 쏟아내는 희귀 DATA VAULT 출현 확률을 높입니다.',
    effectSummary: (l) => `희귀 노드 출현율 +${l * 45}%`,
    ...wp('economy', 0, 455),
    requires: ['eco_magnet', 'eco_spawn_density'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 520,
    costGrowth: 2.25,
    icon: 'vault',
    tier: 1,
  },
  {
    id: 'eco_overclock_yield',
    name: '데이터 압축 정제',
    engTag: 'ECO // COMPRESS',
    wing: 'economy',
    description: 'BIT 획득 배율을 곱연산으로 증가시킵니다.',
    effectSummary: (l) => `BIT 획득 x${Math.pow(1.42, l).toFixed(2)}`,
    ...wp('economy', 23, 455),
    requires: ['eco_spawn_density'],
    currency: 'bit',
    maxLevel: 6,
    baseCost: 900,
    costGrowth: 2.35,
    icon: 'compress',
    tier: 1,
  },
  // Tier 2 (CORE)
  {
    id: 'eco_core_refinery',
    name: 'CORE 추출기',
    engTag: 'ECO // CORE_UP',
    wing: 'economy',
    description: '아레나 노드와 정예에서 얻는 CORE 수량을 대폭 늘립니다.',
    effectSummary: (l) => `CORE 획득량 x${Math.pow(1.22, l).toFixed(2)}`,
    ...wp('economy', -25, 610),
    requires: ['eco_combo_dividend'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 6,
    baseCost: 18,
    costGrowth: 2.2,
    icon: 'refinery',
    tier: 2,
  },
  {
    id: 'eco_bit_to_core',
    name: 'BIT → CORE 변환기',
    engTag: 'ECO // SYNTH_C',
    wing: 'economy',
    description: '스킬트리에서 남는 BIT를 CORE로 즉시 변환할 수 있게 됩니다.',
    effectSummary: (l) => (l === 0 ? '잠김' : `변환 해금 (효율 +${(l - 1) * 25}%)`),
    ...wp('economy', -8, 610),
    requires: ['eco_vault_scanner'],
    requiredBoss: 'sentinel',
    currency: 'bit',
    maxLevel: 4,
    baseCost: 65_000,
    costGrowth: 4.5,
    icon: 'synth_convert',
    tier: 2,
  },
  {
    id: 'eco_hyper_spawn',
    name: '하이퍼 스폰 매트릭스',
    engTag: 'ECO // HYPER_SP',
    wing: 'economy',
    description: '아레나에 노드 무리가 쉴 새 없이 쏟아져 나옵니다.',
    effectSummary: (l) => `스폰 속도 +${l * 32}%, 최대 노드 +${l * 14}`,
    ...wp('economy', 9, 610),
    requires: ['eco_vault_scanner', 'eco_overclock_yield'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 18,
    costGrowth: 2.1,
    icon: 'density',
    tier: 2,
  },
  {
    id: 'eco_global_yield',
    name: '광대역 수확 버스',
    engTag: 'ECO // BUS',
    wing: 'economy',
    description: 'BIT와 CORE 동시 수확량을 크게 증폭합니다.',
    effectSummary: (l) => `BIT x${Math.pow(1.45, l).toFixed(2)}, CORE x${Math.pow(1.16, l).toFixed(2)}`,
    ...wp('economy', 26, 610),
    requires: ['eco_overclock_yield'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 30,
    costGrowth: 2.35,
    icon: 'compress',
    tier: 2,
  },
  // NEW Act 2–3 Economy
  {
    id: 'eco_elite_bounty',
    name: '정예 현상금 디코더',
    engTag: 'ECO // ELITE_X',
    wing: 'economy',
    description: '런 중반 이후 등장하는 정예/요새 노드 처치 시 CORE·QUANTUM·BIT 드롭량을 폭증시킵니다!',
    effectSummary: (l) => `정예 보상 +${l * 22}%`,
    ...wp('economy', -28, 765),
    requires: ['eco_core_refinery'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 34,
    costGrowth: 2.25,
    icon: 'bounty',
    tier: 2,
  },
  {
    id: 'eco_wave_accelerator',
    name: '웨이브 오버드라이브',
    engTag: 'ECO // WAVE_UP',
    wing: 'economy',
    description: '아레나 Wave 1→5 가속 속도와 고티어 정예 출현 빈도를 높여 수확량을 극대화합니다.',
    effectSummary: (l) => `웨이브 가속 +${l * 25}%, 정예 출현율 상승`,
    ...wp('economy', 28, 765),
    requires: ['eco_global_yield'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 26,
    costGrowth: 2.35,
    icon: 'wave_accel',
    tier: 3,
  },
  // Tier 3 (QUANTUM)
  {
    id: 'eco_quantum_sieve',
    name: '양자 결정 정제소',
    engTag: 'ECO // Q_YIELD',
    wing: 'economy',
    description: '아레나 정예와 QUANTUM PRISM에서 얻는 QUANTUM 획득량을 증폭합니다.',
    effectSummary: (l) => `QUANTUM 획득 x${Math.pow(1.22, l).toFixed(2)}`,
    ...wp('economy', -16, 765),
    requires: ['eco_core_refinery', 'eco_bit_to_core'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 5,
    baseCost: 22,
    costGrowth: 2.35,
    icon: 'quantum_sieve',
    tier: 3,
  },
  {
    id: 'eco_core_to_quantum',
    name: 'CORE → QUANTUM 변환기',
    engTag: 'ECO // SYNTH_Q',
    wing: 'economy',
    description: '스킬트리에서 축적된 CORE를 QUANTUM으로 변환할 수 있게 됩니다.',
    effectSummary: (l) => (l === 0 ? '잠김' : `변환 해금 (효율 +${(l - 1) * 25}%)`),
    ...wp('economy', 0, 765),
    requires: ['eco_hyper_spawn'],
    requiredBoss: 'nexus',
    currency: 'core',
    maxLevel: 4,
    baseCost: 2_800,
    costGrowth: 4.0,
    icon: 'synth_convert',
    tier: 3,
  },
  {
    id: 'eco_infinite_ledger',
    name: '무한 회계 분산 원장',
    engTag: 'ECO // LEDGER',
    wing: 'economy',
    description: '모든 자원(BIT, CORE, QUANTUM) 획득량에 거대 배율을 부여합니다.',
    effectSummary: (l) => `모든 자원 획득 x${Math.pow(1.28, l).toFixed(2)}`,
    ...wp('economy', 16, 765),
    requires: ['eco_global_yield'],
    requiredBoss: 'warden',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 340,
    costGrowth: 2.55,
    icon: 'ledger',
    tier: 4,
  },
  {
    id: 'eco_quantum_singularity',
    name: '양자 수확 특이점',
    engTag: 'ECO // Q_NOVA',
    wing: 'economy',
    description: '최종장 아레나에서 쏟아지는 모든 파편의 가치와 자석 흡인력을 극대화합니다.',
    effectSummary: (l) => `QUANTUM x${Math.pow(1.28, l).toFixed(2)}, 자석 반경 +${l * 60}px`,
    ...wp('economy', 0, 920),
    requires: ['eco_quantum_sieve', 'eco_infinite_ledger'],
    requiredBoss: 'warden',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 460,
    costGrowth: 2.6,
    icon: 'quantum_sieve',
    tier: 4,
  },

  // ================= 3. STABILITY & EMP WING (54 deg, Green, 14 nodes) =================
  {
    id: 'stb_capacitor',
    name: '세션 커패시터',
    engTag: 'STB // TIMER',
    wing: 'stability',
    description: '런 기본 제한 시간(안정성)을 연장해 더 높은 웨이브까지 파밍합니다.',
    effectSummary: (l) => `런 시간 +${l * 4}초`,
    ...wp('stability', 0, 160),
    requires: ['root_breach'],
    currency: 'bit',
    maxLevel: 8,
    baseCost: 28,
    costGrowth: 1.85,
    icon: 'timer',
    tier: 1,
  },
  {
    id: 'stb_emp_unlock',
    name: 'EMP 과부하 방출',
    engTag: 'STB // EMP',
    wing: 'stability',
    description: '클릭 또는 Spacebar로 충전된 강력한 EMP 충격파를 터뜨립니다!',
    effectSummary: (l) =>
      l === 0 ? 'EMP 미해금' : `반경 ${220 + l * 35}px, 오라의 ${(3.5 + l * 1.1).toFixed(1)}배 피해`,
    ...wp('stability', -17, 305),
    requires: ['stb_capacitor'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 90,
    costGrowth: 2.3,
    icon: 'emp',
    tier: 1,
  },
  {
    id: 'stb_drain_shield',
    name: '드레인 방화막',
    engTag: 'STB // SHIELD',
    wing: 'stability',
    description: 'DRAIN SENTRY가 시간을 깎는 속도를 대폭 억제합니다.',
    effectSummary: (l) => `시간 드레인 저항 +${l * 14}%`,
    ...wp('stability', 17, 305),
    requires: ['stb_capacitor'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 110,
    costGrowth: 2.0,
    icon: 'shield',
    tier: 1,
  },
  {
    id: 'stb_emp_dynamo',
    name: '충전 다이나모',
    engTag: 'STB // CHARGE',
    wing: 'stability',
    description: '노드 타격 및 파괴 시 EMP 게이지가 훨씬 빠르게 찹니다.',
    effectSummary: (l) => `EMP 충전 속도 +${l * 32}%`,
    ...wp('stability', -23, 455),
    requires: ['stb_emp_unlock'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 360,
    costGrowth: 2.15,
    icon: 'dynamo',
    tier: 1,
  },
  {
    id: 'stb_time_siphon',
    name: '안정성 역류',
    engTag: 'STB // SIPHON',
    wing: 'stability',
    description: '노드를 파괴할 때마다 미세하게 런 시간이 회복됩니다.',
    effectSummary: (l) => `노드 처치당 +${(l * 0.05).toFixed(2)}초 회복`,
    ...wp('stability', 0, 455),
    requires: ['stb_emp_unlock', 'stb_drain_shield'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 480,
    costGrowth: 2.25,
    icon: 'siphon',
    tier: 1,
  },
  {
    id: 'stb_overdrive',
    name: '오버드라이브 점화',
    engTag: 'STB // FRENZY',
    wing: 'stability',
    description: 'EMP 발동 직후 공격력과 연사 속도가 폭발적으로 증가하는 버프가 발동합니다.',
    effectSummary: (l) => `EMP 후 ${(1.8 + l * 0.7).toFixed(1)}초간 피해 +55%`,
    ...wp('stability', 23, 455),
    requires: ['stb_drain_shield'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 650,
    costGrowth: 2.25,
    icon: 'overdrive',
    tier: 1,
  },
  // Tier 2 (CORE)
  {
    id: 'stb_blackhole',
    name: 'EMP 중력 특이점',
    engTag: 'STB // VORTEX',
    wing: 'stability',
    description: 'EMP 충격파가 주변 모든 노드와 파편을 커서 중앙으로 강하게 끌어당깁니다.',
    effectSummary: (l) => (l === 0 ? '잠김' : `블랙홀 흡인 활성화 + EMP 피해 +${l * 40}%`),
    ...wp('stability', -22, 610),
    requires: ['stb_emp_dynamo'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 3,
    baseCost: 16,
    costGrowth: 2.4,
    icon: 'vortex',
    tier: 2,
  },
  {
    id: 'stb_deep_battery',
    name: '심층 배터리 뱅크',
    engTag: 'STB // DEEP_BAT',
    wing: 'stability',
    description: '세션 지속 시간을 대폭 확장해 Wave 5 정예 폭풍을 여유롭게 공략합니다.',
    effectSummary: (l) => `런 시간 +${l * 5}초`,
    ...wp('stability', 0, 610),
    requires: ['stb_time_siphon'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 16,
    costGrowth: 2.0,
    icon: 'battery',
    tier: 2,
  },
  {
    id: 'stb_double_nova',
    name: '더블 노바 공명',
    engTag: 'STB // ECHO_EMP',
    wing: 'stability',
    description: 'EMP 발동 0.25초 후 2차 공명 폭발이 연이어 발생합니다.',
    effectSummary: (l) => (l === 0 ? '잠김' : `2차 충격파 활성 (피해 +${l * 30}%)`),
    ...wp('stability', 22, 610),
    requires: ['stb_overdrive'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 3,
    baseCost: 26,
    costGrowth: 2.5,
    icon: 'echo_nova',
    tier: 2,
  },
  // NEW Act 2–4 Stability/Spectacle
  {
    id: 'stb_hazard_adapt',
    name: '패턴 방어 코어',
    engTag: 'STB // ADAPT',
    wing: 'stability',
    description: '보스의 위험 레이저·오염 장판의 시간 감소를 완화하고 보스 그로기(STAGGER) 피해를 높입니다.',
    effectSummary: (l) => `위험 장판 저항 +${l * 15}%, 그로기 피해 +${l * 15}%`,
    ...wp('stability', 28, 765),
    requires: ['stb_double_nova'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 4,
    baseCost: 24,
    costGrowth: 2.15,
    icon: 'shield',
    tier: 2,
  },
  {
    id: 'stb_hyper_fever',
    name: '하이퍼 피버 폭주',
    engTag: 'STB // FEVER',
    wing: 'stability',
    description: '50/100/200 콤보 돌파 시 프리즈마 피버 모드가 점화되어 공격 속도·폭발 범위·화면 이펙트가 폭주합니다!',
    effectSummary: (l) => (l === 0 ? '미해금' : `피버 단계당 피해 +${l * 14}%, 폭발 반경 +${l * 10}%`),
    ...wp('stability', -28, 765),
    requires: ['stb_blackhole'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 16,
    costGrowth: 2.2,
    icon: 'fever',
    tier: 3,
  },
  // Tier 3 (QUANTUM)
  {
    id: 'stb_auto_emp',
    name: '자율 과부하 트리거',
    engTag: 'STB // AUTO_EMP',
    wing: 'stability',
    description: 'EMP 게이지가 100%에 도달하면 자동으로 즉시 발동합니다 (수동 클릭도 가능).',
    effectSummary: (l) => (l === 0 ? '수동 발동' : `자동 EMP 발동 + EMP 피해 +${l * 35}%`),
    ...wp('stability', -12, 765),
    requires: ['stb_blackhole', 'stb_deep_battery'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 3,
    baseCost: 18,
    costGrowth: 2.5,
    icon: 'auto_emp',
    tier: 3,
  },
  {
    id: 'stb_chrono_lock',
    name: '크로노 스태빌라이저',
    engTag: 'STB // CHRONO',
    wing: 'stability',
    description: '양자 시간 왜곡으로 안정 시간을 추가로 연장하고 처치 회복을 극대화합니다.',
    effectSummary: (l) => `런 시간 +${l * 4}초, 처치 회복 +${(l * 0.03).toFixed(2)}s`,
    ...wp('stability', 12, 765),
    requires: ['stb_deep_battery', 'stb_double_nova'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 20,
    costGrowth: 2.2,
    icon: 'timer',
    tier: 3,
  },
  {
    id: 'stb_supernova_core',
    name: '슈퍼노바 리액터',
    engTag: 'STB // SUPERNOVA',
    wing: 'stability',
    description: 'EMP 발동 및 35처치마다 아레나 전체를 휩쓰는 프리즈마 초신성 충격파와 불꽃 폭풍을 터뜨립니다!',
    effectSummary: (l) => (l === 0 ? '미해금' : `전체 화면 초신성 폭격 Lv.${l} (오라의 ${8 + l * 6}배 피해)`),
    ...wp('stability', 0, 920),
    requires: ['stb_auto_emp', 'stb_chrono_lock'],
    requiredBoss: 'warden',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 200,
    costGrowth: 2.5,
    icon: 'supernova',
    tier: 4,
  },

  // ================= 4. AUTOMATION & SWARM WING (126 deg, Amber, 15 nodes) =================
  {
    id: 'aut_chain_spark',
    name: '연쇄 아크 스파크',
    engTag: 'SWM // CHAIN',
    wing: 'automation',
    description: '노드 타격 시 인근 노드로 고전압 체인 라이트닝이 튕깁니다.',
    effectSummary: (l) => (l === 0 ? '잠김' : `최대 ${1 + l}회 연쇄 (오라의 ${42 + l * 10}% 피해)`),
    ...wp('automation', 0, 160),
    requires: ['root_breach'],
    currency: 'bit',
    maxLevel: 6,
    baseCost: 65,
    costGrowth: 2.1,
    icon: 'chain',
    tier: 1,
  },
  {
    id: 'aut_death_blast',
    name: '연쇄 폭발 커패시터',
    engTag: 'SWM // BLAST',
    wing: 'automation',
    description: '노드가 파괴될 때 주변 노드를 함께 날려버리는 폭발이 일어납니다.',
    effectSummary: (l) => `폭발 확률 ${Math.min(100, 22 + l * 14)}%, 범위 피해 x${(1.1 + l * 0.3).toFixed(1)}`,
    ...wp('automation', -17, 305),
    requires: ['aut_chain_spark'],
    currency: 'bit',
    maxLevel: 6,
    baseCost: 130,
    costGrowth: 2.05,
    icon: 'blast',
    tier: 1,
  },
  {
    id: 'aut_hunter_drone',
    name: '자율 헌터 드론',
    engTag: 'SWM // DRONE',
    wing: 'automation',
    description: '아레나를 고속 비행하며 노드를 추적 타격하는 자율 드론을 배치합니다.',
    effectSummary: (l) => (l === 0 ? '드론 없음' : `헌터 드론 ${l}기 출격`),
    ...wp('automation', 17, 305),
    requires: ['aut_chain_spark'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 220,
    costGrowth: 2.4,
    icon: 'drone',
    tier: 1,
  },
  {
    id: 'aut_arc_fork',
    name: '아크 과부하 증폭',
    engTag: 'SWM // ARC_X',
    wing: 'automation',
    description: '체인 라이트닝의 사거리와 연쇄 피해량을 크게 끌어올립니다.',
    effectSummary: (l) => `체인 피해 +${l * 35}%, 사거리 +${l * 35}px`,
    ...wp('automation', -23, 455),
    requires: ['aut_death_blast'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 460,
    costGrowth: 2.15,
    icon: 'chain',
    tier: 1,
  },
  {
    id: 'aut_blast_radius',
    name: '연쇄 폭풍 반경',
    engTag: 'SWM // NOVA',
    wing: 'automation',
    description: '노드 파괴 폭발의 반경과 위력을 강화해 도미노 연쇄 폭발을 유발합니다.',
    effectSummary: (l) => `폭발 반경 +${l * 24}px, 피해 +${l * 40}%`,
    ...wp('automation', 0, 455),
    requires: ['aut_death_blast', 'aut_hunter_drone'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 580,
    costGrowth: 2.2,
    icon: 'blast',
    tier: 1,
  },
  {
    id: 'aut_drone_ai',
    name: '드론 스웜 오버클럭',
    engTag: 'SWM // AI',
    wing: 'automation',
    description: '헌터 드론의 비행 속도와 타격 위력을 강화합니다.',
    effectSummary: (l) => `드론 피해 +${l * 45}%, 속도 +${l * 18}%`,
    ...wp('automation', 23, 455),
    requires: ['aut_hunter_drone'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 520,
    costGrowth: 2.15,
    icon: 'drone',
    tier: 1,
  },
  // Tier 2 (CORE)
  {
    id: 'aut_chain_tempest',
    name: '테슬라 폭풍 코일',
    engTag: 'SWM // TEMPEST',
    wing: 'automation',
    description: '체인 라이트닝이 화면 전체를 가로지르며 추가 타겟을 연쇄 감전시킵니다.',
    effectSummary: (l) => `추가 연쇄 +${l * 2}회, 피해 +${l * 45}%`,
    ...wp('automation', -22, 610),
    requires: ['aut_arc_fork'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 16,
    costGrowth: 2.0,
    icon: 'chain',
    tier: 2,
  },
  {
    id: 'aut_orbital_laser',
    name: '궤도 스윕 레이저',
    engTag: 'SWM // ORBITAL',
    wing: 'automation',
    description: '아레나 중앙에서 회전하며 경로상의 모든 노드를 절단하는 거대 궤도 빔을 가동합니다.',
    effectSummary: (l) => (l === 0 ? '잠김' : `궤도 레이저 Lv.${l} 가동`),
    ...wp('automation', 0, 610),
    requires: ['aut_blast_radius'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 22,
    costGrowth: 2.25,
    icon: 'orbital',
    tier: 2,
  },
  {
    id: 'aut_drone_carrier',
    name: '모선 스웜 확장',
    engTag: 'SWM // CARRIER',
    wing: 'automation',
    description: '추가 자율 헌터 드론을 대량 편대 투입합니다.',
    effectSummary: (l) => `추가 드론 +${l * 2}기`,
    ...wp('automation', 22, 610),
    requires: ['aut_drone_ai'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 4,
    baseCost: 20,
    costGrowth: 2.2,
    icon: 'drone',
    tier: 2,
  },
  // NEW Act 2–4 Swarm Weapons
  {
    id: 'aut_prism_ricochet',
    name: '프리즘 리코셰 탄막',
    engTag: 'SWM // RICOCHET',
    wing: 'automation',
    description: '노드를 파괴할 때 주변 적을 추적하며 여러 번 튕기는 네온 파편 탄막을 사방으로 발사합니다!',
    effectSummary: (l) => (l === 0 ? '미해금' : `파편 ${1 + l}발 발사 (${1 + Math.ceil(l / 2)}회 관통 도탄)`),
    ...wp('automation', -28, 765),
    requires: ['aut_chain_tempest'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 26,
    costGrowth: 2.15,
    icon: 'ricochet',
    tier: 2,
  },
  {
    id: 'aut_singularity_rift',
    name: '중력 특이점 균열',
    engTag: 'SWM // RIFT',
    wing: 'automation',
    description: '아레나에 미니 블랙홀 균열을 생성해 노드를 소용돌이로 빨아들인 뒤 대폭발시킵니다!',
    effectSummary: (l) => (l === 0 ? '미해금' : `${Math.max(2.4, 5.8 - l * 0.7).toFixed(1)}초마다 블랙홀 균열 생성`),
    ...wp('automation', 28, 765),
    requires: ['aut_drone_carrier'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 18,
    costGrowth: 2.25,
    icon: 'rift',
    tier: 3,
  },
  // Tier 3 (QUANTUM)
  {
    id: 'aut_cascade_core',
    name: '양자 도미노 코어',
    engTag: 'SWM // CASCADE',
    wing: 'automation',
    description: '폭발과 체인 라이트닝이 치명타 시너지를 공유하며 연쇄 위력이 폭증합니다.',
    effectSummary: (l) => `연쇄/폭발 피해 x${Math.pow(1.68, l).toFixed(2)}`,
    ...wp('automation', -12, 765),
    requires: ['aut_chain_tempest', 'aut_orbital_laser'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 18,
    costGrowth: 2.25,
    icon: 'prism_nova',
    tier: 3,
  },
  {
    id: 'aut_orbital_twin',
    name: '듀얼 궤도 멸균 빔',
    engTag: 'SWM // TWIN_BEAM',
    wing: 'automation',
    description: '궤도 레이저가 쌍방향으로 증식하며 회전 속도와 화력이 폭증합니다.',
    effectSummary: (l) => `궤도 빔 화력 x${Math.pow(1.85, l).toFixed(2)}`,
    ...wp('automation', 12, 765),
    requires: ['aut_orbital_laser', 'aut_drone_carrier'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 22,
    costGrowth: 2.35,
    icon: 'orbital',
    tier: 3,
  },
  // Tier 3–4 Outer Ring (r = 920)
  {
    id: 'aut_orbital_barrage',
    name: '위성 궤도 폭격',
    engTag: 'SWM // BARRAGE',
    wing: 'automation',
    description: '정예와 노드 밀집 지역 위로 하늘에서 거대한 수직 네온 폭격 기둥이 연달아 떨어집니다!',
    effectSummary: (l) => (l === 0 ? '미해금' : `${Math.max(1.2, 3.8 - l * 0.55).toFixed(1)}초마다 궤도 폭격 투하`),
    ...wp('automation', 0, 920),
    requires: ['aut_cascade_core', 'aut_orbital_twin'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 26,
    costGrowth: 2.3,
    icon: 'barrage',
    tier: 3,
  },
  {
    id: 'aut_quantum_mirror',
    name: '양자 분신 커서',
    engTag: 'SWM // MIRROR',
    wing: 'automation',
    description: '커서의 양자 분신이 자율적으로 적을 추적하며 침투 오라를 동시에 전개합니다!',
    effectSummary: (l) => (l === 0 ? '미해금' : `자율 분신 커서 ${Math.min(2, Math.ceil(l / 2))}기 (오라 위력 ${45 + l * 18}%)`),
    ...wp('automation', 20, 920),
    requires: ['aut_singularity_rift', 'aut_orbital_twin'],
    requiredBoss: 'warden',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 210,
    costGrowth: 2.5,
    icon: 'mirror',
    tier: 4,
  },

  // ================= 5. PROTOCOL & BOSS WING (198 deg, Violet, 14 nodes) =================
  {
    id: 'proto_combo_hold',
    name: '콤보 버퍼 메모리',
    engTag: 'PRT // BUFFER',
    wing: 'protocol',
    description: '콤보 유지 시간을 늘리고 런 시작 시 기본 콤보를 부여합니다.',
    effectSummary: (l) => `콤보 유지 +${(l * 0.6).toFixed(1)}초, 시작 콤보 +${l * 5}`,
    ...wp('protocol', 0, 160),
    requires: ['root_breach'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 40,
    costGrowth: 1.95,
    icon: 'combo',
    tier: 1,
  },
  {
    id: 'proto_sector_2',
    name: '섹터 2: 데이터 허브 개방',
    engTag: 'PRT // SEC_02',
    wing: 'protocol',
    description: '더 단단하지만 BIT 가치가 훨씬 높은 중급 노드들이 스폰되기 시작합니다.',
    effectSummary: (l) => (l === 0 ? '섹터 1' : '섹터 2 개방 (고보상 노드 + 정예 출현)'),
    ...wp('protocol', -17, 305),
    requires: ['proto_combo_hold'],
    currency: 'bit',
    maxLevel: 1,
    baseCost: 450,
    costGrowth: 1,
    icon: 'sector',
    tier: 1,
  },
  {
    id: 'proto_sync_matrix',
    name: '통합 동기화 매트릭스',
    engTag: 'PRT // SYNC',
    wing: 'protocol',
    description: '공격력과 BIT 획득량을 동시에 끌어올리는 시너지 모듈입니다.',
    effectSummary: (l) => `전체 피해 +${l * 24}%, BIT +${l * 24}%`,
    ...wp('protocol', 17, 305),
    requires: ['proto_combo_hold'],
    currency: 'bit',
    maxLevel: 6,
    baseCost: 220,
    costGrowth: 2.1,
    icon: 'clock',
    tier: 1,
  },
  {
    id: 'proto_boss_1',
    name: '보스 추적: SENTINEL',
    engTag: 'PRT // BOSS_01',
    wing: 'protocol',
    description: '제1방화벽 보스 FIREWALL SENTINEL에 도전할 수 있는 침투 키를 생성합니다.',
    effectSummary: (l) => (l === 0 ? '보스 1 미개방' : 'FIREWALL SENTINEL 도전 가능'),
    ...wp('protocol', -12, 455),
    requires: ['proto_sector_2'],
    currency: 'bit',
    maxLevel: 1,
    baseCost: 7_200,
    costGrowth: 1,
    icon: 'boss_skull',
    tier: 1,
  },
  {
    id: 'proto_hyper_clock',
    name: '네온 클럭 싱크',
    engTag: 'PRT // CLOCK',
    wing: 'protocol',
    description: '스킬트리 투자 수준에 비례해 모든 기본 능력치를 증폭합니다.',
    effectSummary: (l) => `전체 피해 x${Math.pow(1.34, l).toFixed(2)}, 자원 x${Math.pow(1.26, l).toFixed(2)}`,
    ...wp('protocol', 17, 455),
    requires: ['proto_sync_matrix'],
    currency: 'bit',
    maxLevel: 5,
    baseCost: 1_200,
    costGrowth: 2.35,
    icon: 'clock',
    tier: 1,
  },
  {
    id: 'proto_sector_3',
    name: '섹터 3: 퀀텀 볼트',
    engTag: 'PRT // SEC_03',
    wing: 'protocol',
    description: 'CORE를 대량 드롭하는 묵직한 3섹터 정예 노드를 활성화합니다.',
    effectSummary: (l) => (l === 0 ? '잠김' : '섹터 3 개방 (아레나 CORE 대량 수급)'),
    ...wp('protocol', -22, 610),
    requires: ['proto_boss_1'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 1,
    baseCost: 110,
    costGrowth: 1,
    icon: 'sector',
    tier: 2,
  },
  {
    id: 'proto_boss_2',
    name: '보스 추적: AEGIS NEXUS',
    engTag: 'PRT // BOSS_02',
    wing: 'protocol',
    description: '제2방화벽 중추 AEGIS NEXUS로의 침투 경로를 해금합니다.',
    effectSummary: (l) => (l === 0 ? '보스 2 미개방' : 'AEGIS NEXUS 도전 가능'),
    ...wp('protocol', 0, 610),
    requires: ['proto_boss_1', 'proto_hyper_clock'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 1,
    baseCost: 2_600,
    costGrowth: 1,
    icon: 'boss_skull',
    tier: 2,
  },
  {
    id: 'proto_core_resonance',
    name: '코어 공명 프로토콜',
    engTag: 'PRT // RESONANCE',
    wing: 'protocol',
    description: '코어 에너지를 무기화해 화력과 안정 시간을 함께 강화합니다.',
    effectSummary: (l) => `피해 x${Math.pow(1.18, l).toFixed(2)}, 런 시간 +${l * 2}초`,
    ...wp('protocol', 22, 610),
    requires: ['proto_hyper_clock'],
    requiredBoss: 'sentinel',
    currency: 'core',
    maxLevel: 5,
    baseCost: 30,
    costGrowth: 2.3,
    icon: 'overvolt',
    tier: 2,
  },
  {
    id: 'proto_sector_4',
    name: '섹터 4: 특이점 심연',
    engTag: 'PRT // SEC_04',
    wing: 'protocol',
    description: 'QUANTUM PRISM과 최상위 정예가 쏟아지는 4섹터 심연을 개방합니다.',
    effectSummary: (l) => (l === 0 ? '잠김' : '섹터 4 개방 (아레나 QUANTUM 대량 수급)'),
    ...wp('protocol', -22, 765),
    requires: ['proto_sector_3', 'proto_boss_2'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 1,
    baseCost: 130,
    costGrowth: 1,
    icon: 'sector',
    tier: 3,
  },
  {
    id: 'proto_boss_3',
    name: '보스 추적: WARDEN',
    engTag: 'PRT // BOSS_03',
    wing: 'protocol',
    description: '특이점 감시자 SINGULARITY WARDEN과 결전을 벌일 수 있습니다.',
    effectSummary: (l) => (l === 0 ? '보스 3 미개방' : 'SINGULARITY WARDEN 도전 가능'),
    ...wp('protocol', 0, 765),
    requires: ['proto_boss_2'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 1,
    baseCost: 1_150,
    costGrowth: 1,
    icon: 'boss_skull',
    tier: 3,
  },
  {
    id: 'proto_quantum_overclock',
    name: '양자 오버클럭 코어',
    engTag: 'PRT // Q_SYNC',
    wing: 'protocol',
    description: '모든 화력과 양자/코어 획득량을 폭발적으로 끌어올립니다.',
    effectSummary: (l) => `피해 x${Math.pow(1.34, l).toFixed(2)}, 모든 자원 x${Math.pow(1.18, l).toFixed(2)}`,
    ...wp('protocol', 22, 765),
    requires: ['proto_boss_2', 'proto_core_resonance'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 34,
    costGrowth: 2.4,
    icon: 'quantum_edge',
    tier: 3,
  },
  // NEW Act 3–4 Protocol Nodes
  {
    id: 'proto_breach_mastery',
    name: '실드 브레이크 마스터리',
    engTag: 'PRT // STAGGER',
    wing: 'protocol',
    description: '보스 실드 파일런 파괴력을 대폭 늘리고 그로기(STAGGER) 지속 시간을 연장합니다.',
    effectSummary: (l) => `파일런 피해 +${l * 55}%, 그로기 +${(l * 1.1).toFixed(1)}초`,
    ...wp('protocol', -20, 920),
    requires: ['proto_sector_4'],
    requiredBoss: 'nexus',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 42,
    costGrowth: 2.35,
    icon: 'shield',
    tier: 3,
  },
  {
    id: 'proto_prism_ascension',
    name: '프리즈마 코어 공명',
    engTag: 'PRT // PRISMA',
    wing: 'protocol',
    description: '레일건·리코셰·블랙홀·위성 폭격·분신 커서 등 모든 특수 무장의 화력과 연출을 증폭합니다!',
    effectSummary: (l) => `특수 무장 전체 화력 x${Math.pow(1.3, l).toFixed(2)}`,
    ...wp('protocol', 20, 920),
    requires: ['proto_quantum_overclock'],
    requiredBoss: 'warden',
    currency: 'quantum',
    maxLevel: 4,
    baseCost: 380,
    costGrowth: 2.5,
    icon: 'prism_split',
    tier: 4,
  },
  {
    id: 'proto_mainframe',
    name: 'MAINFRAME OVERRIDE',
    engTag: 'PRT // FINAL_KEY',
    wing: 'protocol',
    description: '최종 보스 MAINFRAME ZERO의 봉인을 해제하는 마스터 키를 조합합니다.',
    effectSummary: (l) => (l === 0 ? '최종 보스 잠김' : 'MAINFRAME ZERO 최종 결전 해금!'),
    ...wp('protocol', 0, 920),
    requires: ['proto_sector_4', 'proto_boss_3', 'proto_quantum_overclock'],
    requiredBoss: 'warden',
    currency: 'quantum',
    maxLevel: 1,
    baseCost: 6_400,
    costGrowth: 1,
    icon: 'boss_skull',
    tier: 4,
  },

  // ================= 6. ENDGAME OMEGA ASCENSION CROWN (r = 1085, 5 nodes) =================
  {
    id: 'omega_power',
    name: 'OMEGA 화력 특이점',
    engTag: 'OMG // POWER',
    wing: 'endgame',
    description: '오버클럭 어센션 고티어를 돌파하기 위한 무한 초월 화력 증폭기입니다.',
    effectSummary: (l) => `전체 피해 x${Math.pow(1.85, l).toFixed(2)}`,
    ...polar(166, 1085),
    requires: ['proto_mainframe'],
    requiredBoss: 'mainframe',
    currency: 'omega',
    maxLevel: 20,
    baseCost: 8,
    costGrowth: 1.55,
    icon: 'crown_omega',
    tier: 5,
  },
  {
    id: 'omega_prism_vfx',
    name: 'OMEGA 프리즈마 폭주',
    engTag: 'OMG // PRISM',
    wing: 'endgame',
    description: '화면 전체 폭발 반경·체인·리코셰·프리즈마 이펙트를 극한까지 폭주시킵니다!',
    effectSummary: (l) => `폭발/연쇄/특수무장 +${l * 30}%, 프리즈마 연출 Lv.${l}`,
    ...polar(182, 1085),
    requires: ['proto_mainframe'],
    requiredBoss: 'mainframe',
    currency: 'omega',
    maxLevel: 20,
    baseCost: 10,
    costGrowth: 1.55,
    icon: 'prism_nova',
    tier: 5,
  },
  {
    id: 'omega_autopilot',
    name: 'OMEGA 오토파일럿 AI',
    engTag: 'OMG // AI_MAX',
    wing: 'endgame',
    description: '스마트 오토에임의 추적 속도·양자 분신 수·EMP 회전율을 초월 강화합니다.',
    effectSummary: (l) => `오토에임 속도 +${l * 22}%, 분신 추가 +${Math.min(2, Math.floor(l / 4))}기`,
    ...polar(198, 1085),
    requires: ['proto_mainframe'],
    requiredBoss: 'mainframe',
    currency: 'omega',
    maxLevel: 20,
    baseCost: 8,
    costGrowth: 1.5,
    icon: 'ai_bot',
    tier: 5,
  },
  {
    id: 'omega_swarm_density',
    name: 'OMEGA 하이퍼 스폰',
    engTag: 'OMG // SWARM',
    wing: 'endgame',
    description: '아레나 노드 밀도와 정예 웨이브를 극한까지 끌어올려 끝없는 연쇄 폭발을 만듭니다.',
    effectSummary: (l) => `스폰 속도 +${l * 25}%, 최대 노드 +${l * 10}`,
    ...polar(214, 1085),
    requires: ['proto_mainframe'],
    requiredBoss: 'mainframe',
    currency: 'omega',
    maxLevel: 20,
    baseCost: 10,
    costGrowth: 1.55,
    icon: 'vortex',
    tier: 5,
  },
  {
    id: 'omega_yield',
    name: 'OMEGA 초월 수확',
    engTag: 'OMG // YIELD',
    wing: 'endgame',
    description: 'BIT·CORE·QUANTUM·OMEGA 모든 자원의 획득 배율을 기하급수적으로 증폭합니다.',
    effectSummary: (l) => `OMEGA x${Math.pow(1.35, l).toFixed(2)}, 기타 자원 x${Math.pow(1.6, l).toFixed(2)}`,
    ...polar(230, 1085),
    requires: ['proto_mainframe'],
    requiredBoss: 'mainframe',
    currency: 'omega',
    maxLevel: 20,
    baseCost: 12,
    costGrowth: 1.6,
    icon: 'crown_omega',
    tier: 5,
  },
];

export const SKILL_MAP: Record<string, SkillNodeDef> = Object.fromEntries(
  SKILL_NODES.map((n) => [n.id, n])
);

// Register max levels for achievements module
registerSkillMaxLevels(Object.fromEntries(SKILL_NODES.map((n) => [n.id, n.maxLevel])));

export function getSkillCost(node: SkillNodeDef, currentLevel: number): number {
  if (currentLevel >= node.maxLevel) return Infinity;
  const raw = node.baseCost * Math.pow(node.costGrowth, currentLevel);
  if (raw < 20) return Math.round(raw);
  if (raw < 1000) return Math.round(raw / 5) * 5;
  return Math.round(raw);
}

export function isNodeVisible(
  node: SkillNodeDef,
  skillLevels: Record<string, number>,
  defeatedBosses: BossId[]
): boolean {
  if (node.id === 'root_breach') return true;
  if ((skillLevels[node.id] ?? 0) > 0) return true;
  if (node.requiredBoss && !defeatedBosses.includes(node.requiredBoss)) return false;
  return node.requires.some((reqId) => (skillLevels[reqId] ?? 0) > 0);
}

export function isNodeUnlockable(
  node: SkillNodeDef,
  skillLevels: Record<string, number>,
  defeatedBosses: BossId[]
): boolean {
  if (node.requiredBoss && !defeatedBosses.includes(node.requiredBoss)) return false;
  return node.requires.every((reqId) => (skillLevels[reqId] ?? 0) > 0);
}

export function computeStats(
  skillLevels: Record<string, number>,
  defeatedBosses: BossId[],
  unlockedAchievements: string[],
  endlessOverclockLevel = 0
): ComputedStats {
  const lv = (id: string) => skillLevels[id] ?? 0;

  // Achievement passive bonuses
  let achDamageMult = 1;
  let achBitMult = 1;
  let achCoreMult = 1;
  let achQuantumMult = 1;
  let achOmegaMult = 1;
  let achDuration = 0;
  let achCrit = 0;
  for (const ach of ACHIEVEMENTS) {
    if (!unlockedAchievements.includes(ach.id)) continue;
    if (ach.bonus.damageMult) achDamageMult *= ach.bonus.damageMult;
    if (ach.bonus.bitMult) achBitMult *= ach.bonus.bitMult;
    if (ach.bonus.coreMult) achCoreMult *= ach.bonus.coreMult;
    if (ach.bonus.quantumMult) achQuantumMult *= ach.bonus.quantumMult;
    if (ach.bonus.omegaMult) achOmegaMult *= ach.bonus.omegaMult;
    if (ach.bonus.durationBonusSec) achDuration += ach.bonus.durationBonusSec;
    if (ach.bonus.critChance) achCrit += ach.bonus.critChance;
  }

  // Global multipliers
  const rootLv = lv('root_breach');
  const syncLv = lv('proto_sync_matrix');
  const clockLv = lv('proto_hyper_clock');
  const coreResLv = lv('proto_core_resonance');
  const qSyncLv = lv('proto_quantum_overclock');
  const overvoltLv = lv('off_plasma_overvolt');
  const qEdgeLv = lv('off_quantum_edge');
  const annihilateLv = lv('off_singularity_core');
  const finalOverdriveLv = lv('off_final_overdrive');
  const omegaPowerLv = lv('omega_power');
  const omegaPrismLv = lv('omega_prism_vfx');
  const omegaAutoLv = lv('omega_autopilot');
  const omegaSwarmLv = lv('omega_swarm_density');
  const omegaYieldLv = lv('omega_yield');
  const prismAscLv = lv('proto_prism_ascension');

  const globalDamageMult =
    (1 + rootLv * 0.15) *
    (1 + lv('off_pulse_amp') * 0.38) *
    (1 + syncLv * 0.24) *
    Math.pow(1.34, clockLv) *
    Math.pow(1.2, overvoltLv) *
    Math.pow(1.18, coreResLv) *
    Math.pow(1.36, qEdgeLv) *
    Math.pow(1.34, qSyncLv) *
    Math.pow(1.48, annihilateLv) *
    Math.pow(1.52, finalOverdriveLv) *
    Math.pow(1.85, omegaPowerLv) *
    Math.pow(1.35, endlessOverclockLevel) *
    achDamageMult;

  const specialWeaponMult = Math.pow(1.3, prismAscLv) * (1 + omegaPrismLv * 0.3);

  const auraDamage = 12 * globalDamageMult;
  const auraRadius = 56 + lv('off_aura_radius') * 11;
  const auraTickRate = 4.5 + lv('off_tick_rate') * 1.4;
  const critChance = Math.min(0.9, 0.05 + lv('off_crit_core') * 0.06 + achCrit);
  const critMultiplier = 1.8 + lv('off_crit_damage') * 0.55;
  const superCritChance = Math.min(0.85, lv('off_super_crit') * 0.12 + finalOverdriveLv * 0.08);
  const superCritMultiplier = 2.2 + lv('off_super_crit') * 0.5;

  const laserCount = lv('off_auto_laser');
  const laserDamage = 0.85 + laserCount * 0.2;
  const laserRange = 210 + lv('off_prism_split') * 35;
  const laserRate = (1.8 + laserCount * 0.45) * (1 + lv('off_prism_split') * 0.28);

  const armorShred = Math.min(0.95, lv('off_armor_shred') * 0.18);
  const bossDamageMult = 1 + lv('off_boss_hunter') * 0.25 + annihilateLv * 0.6;
  const pylonDamageMult = 1 + lv('off_boss_hunter') * 0.25 + lv('proto_breach_mastery') * 0.55;
  const staggerDamageBonus = BOSS_BASE_STAGGER_MULT + lv('stb_hazard_adapt') * 0.15;
  const staggerDurationSec = BOSS_BASE_STAGGER_DURATION + lv('proto_breach_mastery') * 1.1;

  // Act 2–4 Active Weapons
  const railgunLv = lv('off_railgun');
  const railOverLv = lv('off_railgun_overcharge');
  const railgunCooldownSec =
    railgunLv > 0 ? Math.max(0.9, (3.6 - railgunLv * 0.42) * Math.pow(0.88, railOverLv)) : 999;
  const railgunDamageMult =
    railgunLv > 0 ? (6 + railgunLv * 3.2) * (1 + railOverLv * 0.65) * specialWeaponMult : 0;
  const railgunWidth = 18 + railgunLv * 4 + railOverLv * 5 + omegaPrismLv * 1.5;

  const eliteExecLv = lv('off_elite_exec');
  const eliteExecuteThreshold = eliteExecLv > 0 ? Math.min(0.32, 0.08 + eliteExecLv * 0.04) : 0;

  const ricochetLv = lv('aut_prism_ricochet');
  const ricochetCount = ricochetLv > 0 ? 1 + ricochetLv + Math.min(4, Math.floor(omegaPrismLv / 3)) : 0;
  const ricochetBounces = ricochetLv > 0 ? 1 + Math.ceil(ricochetLv / 2) + Math.min(3, Math.floor(omegaPrismLv / 5)) : 0;
  const ricochetDamageMult = ricochetLv > 0 ? (0.85 + ricochetLv * 0.35) * specialWeaponMult : 0;

  const prismNovaLevel = lv('off_prism_nova');

  const riftLv = lv('aut_singularity_rift');
  const singularityRiftCooldownSec = riftLv > 0 ? Math.max(1.8, 5.8 - riftLv * 0.7) : 999;
  const singularityRiftDamageMult = riftLv > 0 ? (4.5 + riftLv * 2.5) * specialWeaponMult : 0;

  const barrageLv = lv('aut_orbital_barrage');
  const orbitalBarrageCooldownSec =
    barrageLv > 0 ? Math.max(0.65, (3.8 - barrageLv * 0.55) * Math.pow(0.95, omegaPrismLv)) : 999;
  const orbitalBarrageDamageMult = barrageLv > 0 ? (5.5 + barrageLv * 2.8) * specialWeaponMult : 0;

  const hyperFeverLevel = lv('stb_hyper_fever');

  const mirrorLv = lv('aut_quantum_mirror');
  const quantumMirrorCount =
    mirrorLv > 0
      ? Math.min(3, Math.ceil(mirrorLv / 2) + Math.min(2, Math.floor(omegaAutoLv / 4)))
      : Math.min(2, Math.floor(omegaAutoLv / 4));

  const supernovaCoreLevel = lv('stb_supernova_core');

  // Economy
  const ledgerLv = lv('eco_infinite_ledger');
  const qSingLv = lv('eco_quantum_singularity');
  const bitGainMult =
    (1 + rootLv * 0.15) *
    (1 + lv('eco_bit_harvester') * 0.35) *
    (1 + syncLv * 0.24) *
    Math.pow(1.42, lv('eco_overclock_yield')) *
    Math.pow(1.45, lv('eco_global_yield')) *
    Math.pow(1.26, clockLv) *
    Math.pow(1.18, qSyncLv) *
    Math.pow(1.28, ledgerLv) *
    Math.pow(1.6, omegaYieldLv) *
    achBitMult;

  const coreDropUnlocked = defeatedBosses.includes('sentinel') || lv('proto_sector_3') > 0;
  const coreGainMult =
    Math.pow(1.22, lv('eco_core_refinery')) *
    Math.pow(1.16, lv('eco_global_yield')) *
    Math.pow(1.18, qSyncLv) *
    Math.pow(1.28, ledgerLv) *
    Math.pow(1.6, omegaYieldLv) *
    achCoreMult;

  const quantumDropUnlocked = defeatedBosses.includes('nexus') || lv('proto_sector_4') > 0;
  const quantumGainMult =
    Math.pow(1.22, lv('eco_quantum_sieve')) *
    Math.pow(1.18, qSyncLv) *
    Math.pow(1.28, ledgerLv) *
    Math.pow(1.28, qSingLv) *
    Math.pow(1.6, omegaYieldLv) *
    achQuantumMult;

  const omegaDropUnlocked = defeatedBosses.includes('mainframe');
  const omegaGainMult = Math.pow(1.35, omegaYieldLv) * achOmegaMult;

  const eliteBountyMult = 1 + lv('eco_elite_bounty') * 0.22;
  const waveAccelMult = 1 + lv('eco_wave_accelerator') * 0.25;

  const spawnRateMult =
    1 + lv('eco_spawn_density') * 0.24 + lv('eco_hyper_spawn') * 0.32 + omegaSwarmLv * 0.25;
  const maxNodesCap = Math.min(
    280,
    24 + lv('eco_spawn_density') * 8 + lv('eco_hyper_spawn') * 14 + omegaSwarmLv * 10
  );
  const magnetRadius = 90 + lv('eco_magnet') * 45 + qSingLv * 60;
  const magnetForce = 420 + lv('eco_magnet') * 95 + qSingLv * 110;
  const shardValueComboBonus = lv('eco_combo_dividend') * 0.0045;
  const rareNodeChance = 0.045 + lv('eco_vault_scanner') * 0.025;

  const bitToCoreLv = lv('eco_bit_to_core');
  const coreToQuantumLv = lv('eco_core_to_quantum');

  // Stability & EMP
  const runDurationSec =
    18 +
    lv('stb_capacitor') * 4 +
    lv('stb_deep_battery') * 5 +
    lv('stb_chrono_lock') * 4 +
    coreResLv * 2 +
    achDuration;
  const drainResistance = Math.min(0.85, lv('stb_drain_shield') * 0.14);
  const hazardMitigation = Math.min(0.75, lv('stb_hazard_adapt') * 0.15);
  const killTimeRefundSec = lv('stb_time_siphon') * 0.05 + lv('stb_chrono_lock') * 0.03;

  const empLv = lv('stb_emp_unlock');
  const empUnlocked = empLv > 0;
  const empDamageMult =
    (3.5 + empLv * 1.1) *
    (1 + lv('stb_blackhole') * 0.4) *
    (1 + lv('stb_double_nova') * 0.3) *
    (1 + lv('stb_auto_emp') * 0.35) *
    (1 + omegaPrismLv * 0.25);
  const empRadius = 220 + empLv * 35 + omegaPrismLv * 10;
  const dynamoMult = 1 + lv('stb_emp_dynamo') * 0.32 + omegaAutoLv * 0.15;
  const empChargePerHit = 1.6 * dynamoMult;
  const empChargePerKill = 6.0 * dynamoMult;
  const empBlackHole = lv('stb_blackhole') > 0;
  const empDoubleNova = lv('stb_double_nova') > 0;
  const empAutoTrigger = lv('stb_auto_emp') > 0;
  const overdriveDuration = lv('stb_overdrive') > 0 ? 1.8 + lv('stb_overdrive') * 0.7 : 0;

  // Automation & Swarm
  const chainLv = lv('aut_chain_spark');
  const cascadeMult = Math.pow(1.68, lv('aut_cascade_core')) * (1 + omegaPrismLv * 0.25);
  const chainCount =
    chainLv > 0 ? 1 + chainLv + lv('aut_chain_tempest') * 2 + Math.floor(omegaPrismLv / 3) : 0;
  const chainDamageMult =
    (0.42 + chainLv * 0.1) *
    (1 + lv('aut_arc_fork') * 0.35) *
    (1 + lv('aut_chain_tempest') * 0.45) *
    cascadeMult;
  const chainRange = 135 + lv('aut_arc_fork') * 35 + omegaPrismLv * 10;

  const blastLv = lv('aut_death_blast');
  const deathExplosionChance = blastLv > 0 ? Math.min(1, 0.22 + blastLv * 0.14) : 0;
  const deathExplosionMult =
    (1.1 + blastLv * 0.3) * (1 + lv('aut_blast_radius') * 0.4) * cascadeMult;
  const deathExplosionRadius = 75 + lv('aut_blast_radius') * 24 + omegaPrismLv * 6;

  const droneCount = lv('aut_hunter_drone') + lv('aut_drone_carrier') * 2;
  const droneDamageMult = (0.75 + lv('aut_drone_ai') * 0.45) * (1 + lv('aut_hunter_drone') * 0.15);
  const droneSpeed = 230 * (1 + lv('aut_drone_ai') * 0.18);

  const orbitalLaserLevel = lv('aut_orbital_laser') + lv('aut_orbital_twin');

  // Sector & Protocol
  let sectorTier: 1 | 2 | 3 | 4 = 1;
  if (lv('proto_sector_4') > 0) sectorTier = 4;
  else if (lv('proto_sector_3') > 0) sectorTier = 3;
  else if (lv('proto_sector_2') > 0) sectorTier = 2;

  const comboDecaySec = 2.6 + lv('proto_combo_hold') * 0.6;
  const startingCombo = lv('proto_combo_hold') * 5;

  const unlockedBosses: BossId[] = [];
  if (lv('proto_boss_1') > 0) unlockedBosses.push('sentinel');
  if (lv('proto_boss_2') > 0) unlockedBosses.push('nexus');
  if (lv('proto_boss_3') > 0) unlockedBosses.push('warden');
  if (lv('proto_mainframe') > 0) unlockedBosses.push('mainframe');

  const autopilotUnlocked = defeatedBosses.includes('mainframe');
  const autopilotSpeedMult = 1 + omegaAutoLv * 0.22;
  const prismVfxLevel =
    omegaPrismLv +
    (hyperFeverLevel > 0 ? 1 : 0) +
    (supernovaCoreLevel > 0 ? 2 : 0) +
    Math.floor(endlessOverclockLevel / 5) * 2;

  return {
    auraDamage,
    auraRadius,
    auraTickRate,
    critChance,
    critMultiplier,
    superCritChance,
    superCritMultiplier,
    laserCount,
    laserDamage,
    laserRange,
    laserRate,
    armorShred,
    bossDamageMult,
    pylonDamageMult,
    staggerDamageBonus,
    staggerDurationSec,
    globalDamageMult,

    railgunLevel: railgunLv,
    railgunCooldownSec,
    railgunDamageMult,
    railgunWidth,
    eliteExecuteThreshold,
    ricochetCount,
    ricochetBounces,
    ricochetDamageMult,
    prismNovaLevel,
    singularityRiftLevel: riftLv,
    singularityRiftCooldownSec,
    singularityRiftDamageMult,
    orbitalBarrageLevel: barrageLv,
    orbitalBarrageCooldownSec,
    orbitalBarrageDamageMult,
    hyperFeverLevel,
    quantumMirrorCount,
    supernovaCoreLevel,

    bitGainMult,
    coreDropUnlocked,
    coreGainMult,
    quantumDropUnlocked,
    quantumGainMult,
    omegaDropUnlocked,
    omegaGainMult,
    eliteBountyMult,
    waveAccelMult,
    spawnRateMult,
    maxNodesCap,
    magnetRadius,
    magnetForce,
    shardValueComboBonus,
    rareNodeChance,
    bitToCoreUnlocked: bitToCoreLv > 0,
    coreToQuantumUnlocked: coreToQuantumLv > 0,
    converterEfficiency: 1 + Math.max(0, bitToCoreLv - 1, coreToQuantumLv - 1) * 0.25,

    runDurationSec,
    drainResistance,
    hazardMitigation,
    killTimeRefundSec,
    empUnlocked,
    empDamageMult,
    empRadius,
    empChargePerHit,
    empChargePerKill,
    empBlackHole,
    empDoubleNova,
    empAutoTrigger,
    overdriveDuration,

    chainCount,
    chainDamageMult,
    chainRange,
    deathExplosionChance,
    deathExplosionMult,
    deathExplosionRadius,
    droneCount,
    droneDamageMult,
    droneSpeed,
    orbitalLaserLevel,

    sectorTier,
    comboDecaySec,
    startingCombo,
    unlockedBosses,
    overclockProtocolLevel: endlessOverclockLevel,
    autopilotUnlocked,
    autopilotSpeedMult,
    prismVfxLevel,
  };
}
