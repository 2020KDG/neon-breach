import { AchievementDef, SaveState } from './types';

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach_first_breach',
    name: '첫 번째 침투',
    description: '첫 번째 침투 런을 완료하세요.',
    bonusText: '전체 데미지 +5%',
    category: 'combat',
    check: (s) => s.stats.totalRuns >= 1,
    progress: (s) => ({ current: Math.min(1, s.stats.totalRuns), target: 1 }),
    bonus: { damageMult: 1.05 },
  },
  {
    id: 'ach_nodes_100',
    name: '패킷 분쇄기',
    description: '누적 노드 250개를 파괴하세요.',
    bonusText: 'BIT 획득량 +8%',
    category: 'combat',
    check: (s) => s.stats.totalNodesDestroyed >= 250,
    progress: (s) => ({ current: Math.min(250, s.stats.totalNodesDestroyed), target: 250 }),
    bonus: { bitMult: 1.08 },
  },
  {
    id: 'ach_nodes_2500',
    name: '데이터 폭풍',
    description: '누적 노드 2,500개를 파괴하세요.',
    bonusText: '전체 데미지 +10%',
    category: 'combat',
    check: (s) => s.stats.totalNodesDestroyed >= 2500,
    progress: (s) => ({ current: Math.min(2500, s.stats.totalNodesDestroyed), target: 2500 }),
    bonus: { damageMult: 1.1 },
  },
  {
    id: 'ach_nodes_15000',
    name: '그리드 소멸자',
    description: '누적 노드 15,000개를 파괴하세요.',
    bonusText: '전체 데미지 +15%',
    category: 'combat',
    check: (s) => s.stats.totalNodesDestroyed >= 15000,
    progress: (s) => ({ current: Math.min(15000, s.stats.totalNodesDestroyed), target: 15000 }),
    bonus: { damageMult: 1.15 },
  },
  {
    id: 'ach_elites_50',
    name: '정예 사냥꾼',
    description: '누적 정예/요새 노드 50기를 파괴하세요.',
    bonusText: 'CORE 획득량 +10%, 피해 +8%',
    category: 'combat',
    check: (s) => s.stats.totalElitesDestroyed >= 50,
    progress: (s) => ({ current: Math.min(50, s.stats.totalElitesDestroyed), target: 50 }),
    bonus: { coreMult: 1.1, damageMult: 1.08 },
  },
  {
    id: 'ach_stagger_10',
    name: '방화벽 파쇄 전문가',
    description: '보스 실드 파일런을 모두 깨뜨려 그로기(STAGGER)를 6회 유발하세요.',
    bonusText: '전체 데미지 +12%',
    category: 'combat',
    check: (s) => s.stats.totalBossStaggers >= 6,
    progress: (s) => ({ current: Math.min(6, s.stats.totalBossStaggers), target: 6 }),
    bonus: { damageMult: 1.12 },
  },
  {
    id: 'ach_combo_30',
    name: '리듬 커넥터',
    description: '한 런에서 30 콤보를 달성하세요.',
    bonusText: '치명타 확률 +2%',
    category: 'combat',
    check: (s) => s.stats.bestCombo >= 30,
    progress: (s) => ({ current: Math.min(30, s.stats.bestCombo), target: 30 }),
    bonus: { critChance: 0.02 },
  },
  {
    id: 'ach_combo_120',
    name: '네온 오버플로우',
    description: '한 런에서 120 콤보를 달성하세요.',
    bonusText: '치명타 확률 +4%',
    category: 'combat',
    check: (s) => s.stats.bestCombo >= 120,
    progress: (s) => ({ current: Math.min(120, s.stats.bestCombo), target: 120 }),
    bonus: { critChance: 0.04 },
  },
  {
    id: 'ach_combo_250',
    name: '프리즈마 폭주',
    description: '한 런에서 250 콤보를 돌파하세요.',
    bonusText: '치명타 확률 +5%, 전체 데미지 +12%',
    category: 'combat',
    check: (s) => s.stats.bestCombo >= 250,
    progress: (s) => ({ current: Math.min(250, s.stats.bestCombo), target: 250 }),
    bonus: { critChance: 0.05, damageMult: 1.12 },
  },
  {
    id: 'ach_emp_15',
    name: '과부하 전문가',
    description: '누적 EMP 충격파를 15회 발동하세요.',
    bonusText: '런 안정 시간 +1.5초',
    category: 'combat',
    check: (s) => s.stats.totalEmpUsed >= 15,
    progress: (s) => ({ current: Math.min(15, s.stats.totalEmpUsed), target: 15 }),
    bonus: { durationBonusSec: 1.5 },
  },
  {
    id: 'ach_bit_10k',
    name: '메가바이트 수집가',
    description: '누적 BIT 25,000을 획득하세요.',
    bonusText: 'BIT 획득량 +10%',
    category: 'economy',
    check: (s) => s.stats.totalBitEarned >= 25000,
    progress: (s) => ({ current: Math.min(25000, s.stats.totalBitEarned), target: 25000 }),
    bonus: { bitMult: 1.1 },
  },
  {
    id: 'ach_bit_10m',
    name: '기가스트림 오버로드',
    description: '누적 BIT 10,000,000을 획득하세요.',
    bonusText: 'BIT 획득량 +15%',
    category: 'economy',
    check: (s) => s.stats.totalBitEarned >= 10_000_000,
    progress: (s) => ({ current: Math.min(10_000_000, s.stats.totalBitEarned), target: 10_000_000 }),
    bonus: { bitMult: 1.15 },
  },
  {
    id: 'ach_core_500',
    name: '코어 추출기',
    description: '누적 CORE 500개를 획득하세요.',
    bonusText: 'CORE 획득량 +12%',
    category: 'economy',
    check: (s) => s.stats.totalCoreEarned >= 500,
    progress: (s) => ({ current: Math.min(500, s.stats.totalCoreEarned), target: 500 }),
    bonus: { coreMult: 1.12 },
  },
  {
    id: 'ach_quantum_250',
    name: '양자 수확자',
    description: '누적 QUANTUM 250개를 획득하세요.',
    bonusText: 'QUANTUM 획득량 +15%',
    category: 'economy',
    check: (s) => s.stats.totalQuantumEarned >= 250,
    progress: (s) => ({ current: Math.min(250, s.stats.totalQuantumEarned), target: 250 }),
    bonus: { quantumMult: 1.15 },
  },
  {
    id: 'ach_tree_15',
    name: '회로 설계자',
    description: '서로 다른 스킬 노드 15종을 해금하세요.',
    bonusText: '전체 데미지 +8%',
    category: 'tree',
    check: (s) => Object.values(s.skillLevels).filter((v) => v > 0).length >= 15,
    progress: (s) => ({
      current: Math.min(15, Object.values(s.skillLevels).filter((v) => v > 0).length),
      target: 15,
    }),
    bonus: { damageMult: 1.08 },
  },
  {
    id: 'ach_tree_45',
    name: '신경망 마스터',
    description: '서로 다른 스킬 노드 45종을 해금하세요.',
    bonusText: 'BIT & CORE 획득량 +12%',
    category: 'tree',
    check: (s) => Object.values(s.skillLevels).filter((v) => v > 0).length >= 45,
    progress: (s) => ({
      current: Math.min(45, Object.values(s.skillLevels).filter((v) => v > 0).length),
      target: 45,
    }),
    bonus: { bitMult: 1.12, coreMult: 1.12 },
  },
  {
    id: 'ach_tree_max_12',
    name: '완벽한 최적화',
    description: '스킬 노드 12종을 최대 레벨(MAX)로 강화하세요.',
    bonusText: '런 안정 시간 +2초',
    category: 'tree',
    check: (s) => s.unlockedAchievements.includes('ach_tree_max_12') || countMaxedSkills(s) >= 12,
    progress: (s) => ({ current: Math.min(12, countMaxedSkills(s)), target: 12 }),
    bonus: { durationBonusSec: 2 },
  },
  {
    id: 'ach_boss_1',
    name: '제1방화벽 돌파',
    description: 'FIREWALL SENTINEL 보스를 격파하세요.',
    bonusText: 'CORE 획득량 +10%',
    category: 'boss',
    check: (s) => s.defeatedBosses.includes('sentinel'),
    progress: (s) => ({ current: s.defeatedBosses.includes('sentinel') ? 1 : 0, target: 1 }),
    bonus: { coreMult: 1.1 },
  },
  {
    id: 'ach_boss_2',
    name: '중추 코어 장악',
    description: 'AEGIS NEXUS 보스를 격파하세요.',
    bonusText: 'QUANTUM 획득량 +12%',
    category: 'boss',
    check: (s) => s.defeatedBosses.includes('nexus'),
    progress: (s) => ({ current: s.defeatedBosses.includes('nexus') ? 1 : 0, target: 1 }),
    bonus: { quantumMult: 1.12 },
  },
  {
    id: 'ach_boss_3',
    name: '특이점 봉인 해제',
    description: 'SINGULARITY WARDEN 보스를 격파하세요.',
    bonusText: '전체 데미지 +20%',
    category: 'boss',
    check: (s) => s.defeatedBosses.includes('warden'),
    progress: (s) => ({ current: s.defeatedBosses.includes('warden') ? 1 : 0, target: 1 }),
    bonus: { damageMult: 1.2 },
  },
  {
    id: 'ach_boss_4',
    name: 'SYSTEM OVERRIDE',
    description: '최종 보스 MAINFRAME ZERO를 완전히 파괴하세요.',
    bonusText: '모든 자원 & 데미지 +25%',
    category: 'boss',
    check: (s) => s.defeatedBosses.includes('mainframe'),
    progress: (s) => ({ current: s.defeatedBosses.includes('mainframe') ? 1 : 0, target: 1 }),
    bonus: { damageMult: 1.25, bitMult: 1.25, coreMult: 1.25, quantumMult: 1.25, omegaMult: 1.25 },
  },
  {
    id: 'ach_oc_5',
    name: 'PRISMA OVERDRIVE',
    description: '오버클럭 어센션 OC 5단계를 돌파하세요.',
    bonusText: 'OMEGA 획득량 +30%, 전체 피해 +25%',
    category: 'boss',
    check: (s) => s.maxOverclockCleared >= 5,
    progress: (s) => ({ current: Math.min(5, s.maxOverclockCleared), target: 5 }),
    bonus: { omegaMult: 1.3, damageMult: 1.25 },
  },
];

let maxLevelLookup: Record<string, number> = {};

export function registerSkillMaxLevels(map: Record<string, number>): void {
  maxLevelLookup = map;
}

export function countMaxedSkills(save: SaveState): number {
  let count = 0;
  for (const [id, lvl] of Object.entries(save.skillLevels)) {
    const max = maxLevelLookup[id];
    if (max && lvl >= max) count++;
  }
  return count;
}

export function evaluateAchievements(save: SaveState): AchievementDef[] {
  const newlyUnlocked: AchievementDef[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (save.unlockedAchievements.includes(ach.id)) continue;
    if (ach.check(save)) {
      save.unlockedAchievements.push(ach.id);
      newlyUnlocked.push(ach);
    }
  }
  return newlyUnlocked;
}
