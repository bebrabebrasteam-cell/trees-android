import {
  CategoryConfig,
  EffortTierId,
  SkillNode,
  SkillPlan,
  XpLogEntry,
} from '../types/rpg';

export interface EffortTierConfig {
  id: Exclude<EffortTierId, 'custom'>;
  label: string;
  baseXp: number;
  hint: string;
}

export const EFFORT_TIERS: EffortTierConfig[] = [
  {
    id: 'step',
    label: 'Шаг',
    baseXp: 20,
    hint: '10–20 мин · удержание ритма',
  },
  {
    id: 'session',
    label: 'Сессия',
    baseXp: 55,
    hint: '45–90 мин · фокусная практика',
  },
  {
    id: 'challenge',
    label: 'Испытание',
    baseXp: 120,
    hint: '2–4 ч · сложная задача',
  },
  {
    id: 'breakthrough',
    label: 'Прорыв',
    baseXp: 240,
    hint: 'рубеж · заметный сдвиг',
  },
];

export function getXpForNextRank(skill: SkillNode, rank: number = skill.rank): number {
  if (rank >= skill.maxRank) return 0;
  const base = Math.max(20, skill.xpPerRank);
  if (!skill.xpScaling) return base;
  // Nonlinear Skyrim-inspired scaling: motivating start, deep long-term mastery
  return Math.round(base * Math.pow(1.48, rank));
}

export function getTotalXpInSkill(skill: SkillNode): number {
  let total = skill.currentXp;
  for (let r = 0; r < skill.rank; r++) {
    total += getXpForNextRank(skill, r);
  }
  return total;
}

export function isSkillCompleted(skill: SkillNode): boolean {
  return Boolean(skill.completed || skill.rank >= skill.maxRank);
}

export function isSkillAvailable(
  skill: SkillNode,
  allSkills: SkillNode[],
  freeUnlockMode: boolean
): boolean {
  if (freeUnlockMode) return true;
  if (isSkillCompleted(skill) || skill.rank > 0 || skill.currentXp > 0) return true;
  if (skill.parentIds.length === 0) return true;

  const skillMap = new Map(allSkills.map((s) => [s.id, s]));
  return skill.parentIds.some((pid) => {
    const parent = skillMap.get(pid);
    if (!parent) return false;
    return isSkillCompleted(parent) && parent.completionGoal.trim().length > 0;
  });
}

export type SkillVisualStatus = 'locked' | 'available' | 'active' | 'mastered';

export function getSkillVisualStatus(
  skill: SkillNode,
  allSkills: SkillNode[],
  freeUnlockMode: boolean
): SkillVisualStatus {
  if (isSkillCompleted(skill)) return 'mastered';
  if (skill.currentXp > 0 || skill.rank > 0) return 'active';
  if (isSkillAvailable(skill, allSkills, freeUnlockMode)) return 'available';
  return 'locked';
}

export function getStatusLabelRu(status: SkillVisualStatus): string {
  switch (status) {
    case 'locked':
      return 'Путь закрыт';
    case 'available':
      return 'Готова к прохождению';
    case 'active':
      return 'В пути';
    case 'mastered':
      return 'Путь завершён';
  }
}

export function getTierLabelRu(tier: SkillNode['tier']): string {
  switch (tier) {
    case 'minor':
      return 'Малая звезда';
    case 'major':
      return 'Ключевой узел';
    case 'keystone':
      return 'Вершина созвездия';
  }
}

export function getCharacterXpNeededForLevel(level: number): number {
  return Math.round(300 + (level - 1) * 160 + Math.pow(level - 1, 1.45) * 45);
}

export interface LevelProgress {
  level: number;
  currentXpInLevel: number;
  xpForNextLevel: number;
  totalXp: number;
  progressRatio: number;
}

export function getCharacterLevelProgress(skills: SkillNode[], logs: XpLogEntry[]): LevelProgress {
  const skillXpSum = skills.reduce((acc, s) => acc + getTotalXpInSkill(s), 0);
  const positiveLogSum = logs
    .filter((l) => l.amount > 0)
    .reduce((acc, l) => acc + l.amount, 0);
  const penaltySum = logs
    .filter((l) => l.amount < 0)
    .reduce((acc, l) => acc + Math.abs(l.amount), 0);
  const totalXp = Math.max(0, Math.max(skillXpSum, positiveLogSum) - penaltySum);

  let level = 1;
  let remaining = totalXp;
  while (true) {
    const needed = getCharacterXpNeededForLevel(level);
    if (remaining >= needed) {
      remaining -= needed;
      level += 1;
    } else {
      return {
        level,
        currentXpInLevel: remaining,
        xpForNextLevel: needed,
        totalXp,
        progressRatio: needed > 0 ? Math.min(1, remaining / needed) : 1,
      };
    }
  }
}

export interface SkillDeletePenaltyBreakdown {
  tierBase: number;
  levelFactor: number;
  investedXp: number;
  investedRate: number;
  investedPenalty: number;
  rawPenalty: number;
  appliedPenalty: number;
}

/**
 * Optimal skill-deletion XP penalty formula:
 * P = round(Base(tier) * LevelFactor + InvestedXP * InvestedRate)
 * - Base(tier): minor = 40, major = 65, keystone = 100
 * - LevelFactor: 1 + min(1.0, (charLevel - 1) * 0.08)  [1.0x -> up to 2.0x]
 * - InvestedRate: 0.35 for unfinished stars, 0.15 for completed stars
 * - Clamped by current character totalXp so XP never goes below 0
 */
export function calculateSkillDeletePenalty(
  skill: SkillNode,
  characterLevel: number,
  characterTotalXp: number
): SkillDeletePenaltyBreakdown {
  const tierBase = skill.tier === 'keystone' ? 100 : skill.tier === 'major' ? 65 : 40;
  const levelFactor = Number(
    (1 + Math.min(1.0, Math.max(0, characterLevel - 1) * 0.08)).toFixed(2)
  );
  const investedXp = getTotalXpInSkill(skill);
  const investedRate = isSkillCompleted(skill) ? 0.15 : 0.35;
  const investedPenalty = Math.round(investedXp * investedRate);
  const rawPenalty = Math.round(tierBase * levelFactor + investedPenalty);
  const appliedPenalty =
    characterTotalXp > 0 ? Math.min(characterTotalXp, rawPenalty) : 0;

  return {
    tierBase,
    levelFactor,
    investedXp,
    investedRate,
    investedPenalty,
    rawPenalty,
    appliedPenalty,
  };
}

export function getCharacterTitle(level: number): string {
  if (level >= 40) return 'Легенда Небосвода';
  if (level >= 30) return 'Архитектор Судьбы';
  if (level >= 24) return 'Грандмастер';
  if (level >= 18) return 'Наставник';
  if (level >= 14) return 'Мастер';
  if (level >= 10) return 'Страж';
  if (level >= 7) return 'Следопыт';
  if (level >= 5) return 'Адепт';
  if (level >= 3) return 'Подмастерье';
  if (level >= 2) return 'Ученик';
  return 'Путник';
}

export interface CategoryMasteryStats {
  category: CategoryConfig;
  level: number;
  currentXpInLevel: number;
  xpForNextLevel: number;
  totalXp: number;
  unlockedSkills: number;
  masteredSkills: number;
  totalSkills: number;
  earnedRanks: number;
  maxPossibleRanks: number;
  masteryRatio: number;
}

export function getCategoryXpNeededForLevel(level: number): number {
  return Math.round(140 + (level - 1) * 55 + Math.pow(level - 1, 1.35) * 18);
}

export function getCategoryStats(
  category: CategoryConfig,
  skills: SkillNode[],
  logs: XpLogEntry[]
): CategoryMasteryStats {
  const catSkills = skills.filter((s) => s.categoryId === category.id);
  const catSkillXp = catSkills.reduce((acc, s) => acc + getTotalXpInSkill(s), 0);
  const catPositiveLogs = logs
    .filter((l) => l.categoryId === category.id && l.amount > 0)
    .reduce((acc, l) => acc + l.amount, 0);
  const catPenaltyLogs = logs
    .filter((l) => l.categoryId === category.id && l.amount < 0)
    .reduce((acc, l) => acc + Math.abs(l.amount), 0);
  const totalXp = Math.max(0, Math.max(catSkillXp, catPositiveLogs) - catPenaltyLogs);

  let level = 1;
  let remaining = totalXp;
  while (level < 100) {
    const needed = getCategoryXpNeededForLevel(level);
    if (remaining >= needed) {
      remaining -= needed;
      level += 1;
    } else {
      break;
    }
  }
  const xpForNextLevel = level >= 100 ? 0 : getCategoryXpNeededForLevel(level);

  const unlockedSkills = catSkills.filter(
    (s) => isSkillCompleted(s) || s.rank > 0 || s.currentXp > 0
  ).length;
  const masteredSkills = catSkills.filter((s) => isSkillCompleted(s)).length;
  const earnedRanks = catSkills.reduce(
    (acc, s) => acc + (isSkillCompleted(s) ? s.maxRank : s.rank),
    0
  );
  const maxPossibleRanks = catSkills.reduce((acc, s) => acc + s.maxRank, 0);

  return {
    category,
    level,
    currentXpInLevel: remaining,
    xpForNextLevel,
    totalXp,
    unlockedSkills,
    masteredSkills,
    totalSkills: catSkills.length,
    earnedRanks,
    maxPossibleRanks,
    masteryRatio: maxPossibleRanks > 0 ? earnedRanks / maxPossibleRanks : 0,
  };
}

export function wouldCreateCycle(
  skillId: string,
  candidateParentIds: string[],
  allSkills: SkillNode[]
): boolean {
  const skillMap = new Map(allSkills.map((s) => [s.id, s]));
  const visited = new Set<string>();

  function hasAncestor(currentId: string): boolean {
    if (currentId === skillId) return true;
    if (visited.has(currentId)) return false;
    visited.add(currentId);
    const node = skillMap.get(currentId);
    if (!node) return false;
    return node.parentIds.some((pid) => hasAncestor(pid));
  }

  return candidateParentIds.some((pid) => hasAncestor(pid));
}

export function simulateSkillGain(
  skill: SkillNode,
  extraXp: number
): {
  projectedRank: number;
  projectedXp: number;
  xpForNext: number;
  projectedCompleted: boolean;
  projectedPct: number;
} {
  let rank = skill.rank;
  let xp = skill.currentXp + Math.max(0, extraXp);
  const neededForFirst = getXpForNextRank(skill, rank);
  while (rank < skill.maxRank) {
    const needed = getXpForNextRank(skill, rank);
    if (xp >= needed) {
      xp -= needed;
      rank += 1;
    } else {
      break;
    }
  }
  const projectedCompleted = Boolean(skill.completed || rank >= skill.maxRank);
  if (projectedCompleted) {
    xp = neededForFirst || skill.xpPerRank;
  }
  const nextNeed = getXpForNextRank(skill, rank) || skill.xpPerRank;
  const projectedPct = projectedCompleted
    ? 100
    : nextNeed > 0
      ? Math.min(100, Math.round((xp / nextNeed) * 100))
      : 100;
  return {
    projectedRank: rank,
    projectedXp: xp,
    xpForNext: nextNeed,
    projectedCompleted,
    projectedPct,
  };
}

export function simulateLevelFromTotalXp(totalXp: number): number {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  while (true) {
    const needed = getCharacterXpNeededForLevel(level);
    if (remaining >= needed) {
      remaining -= needed;
      level += 1;
    } else {
      return level;
    }
  }
}

// --- Consistency Streak & Effort Multiplier Engine ---

function dayKeyFromTs(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export interface ActivityStreakInfo {
  currentStreakDays: number;
  longestStreakDays: number;
  activeDaysTotal: number;
  todayDone: boolean;
}

export function getActivityStreak(logs: XpLogEntry[]): ActivityStreakInfo {
  const activityLogs = logs.filter((l) => l.amount > 0);
  if (activityLogs.length === 0) {
    return {
      currentStreakDays: 0,
      longestStreakDays: 0,
      activeDaysTotal: 0,
      todayDone: false,
    };
  }

  const daySet = new Set(activityLogs.map((l) => dayKeyFromTs(l.timestamp)));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = dayKeyFromTs(today.getTime());
  const todayDone = daySet.has(todayKey);

  // Calculate current streak (counting from today if active today, else from yesterday)
  let currentStreakDays = 0;
  let probe = new Date(today.getTime() - (todayDone ? 0 : 86400000));
  while (daySet.has(dayKeyFromTs(probe.getTime()))) {
    currentStreakDays += 1;
    probe = new Date(probe.getTime() - 86400000);
  }

  // Calculate longest streak across all recorded days
  const sortedTimes = Array.from(daySet)
    .map((key) => {
      const [y, m, d] = key.split('-').map(Number);
      return new Date(y, m - 1, d).getTime();
    })
    .sort((a, b) => a - b);

  let longestStreakDays = 0;
  let run = 0;
  for (let i = 0; i < sortedTimes.length; i++) {
    if (i === 0) {
      run = 1;
    } else {
      const diffDays = Math.round((sortedTimes[i] - sortedTimes[i - 1]) / 86400000);
      run = diffDays === 1 ? run + 1 : 1;
    }
    if (run > longestStreakDays) longestStreakDays = run;
  }

  return {
    currentStreakDays,
    longestStreakDays,
    activeDaysTotal: daySet.size,
    todayDone,
  };
}

export interface StreakBonusInfo {
  multiplier: number;
  bonusPct: number;
  label: string;
}

export function getStreakMultiplier(streakDays: number): StreakBonusInfo {
  if (streakDays >= 30) {
    return { multiplier: 1.6, bonusPct: 60, label: 'Железный ритм (30+ дн.)' };
  }
  if (streakDays >= 14) {
    return { multiplier: 1.4, bonusPct: 40, label: 'Сильная инерция (14+ дн.)' };
  }
  if (streakDays >= 7) {
    return { multiplier: 1.25, bonusPct: 25, label: 'Недельная серия (7+ дн.)' };
  }
  if (streakDays >= 3) {
    return { multiplier: 1.1, bonusPct: 10, label: 'Разгон серии (3+ дн.)' };
  }
  return { multiplier: 1.0, bonusPct: 0, label: 'Базовый множитель' };
}

export interface XpAwardBreakdown {
  baseXp: number;
  streakBonusXp: number;
  plannerBonusXp: number;
  totalXp: number;
  bonusSummary: string;
}

export function calculateAwardedXp(params: {
  baseXp: number;
  streakDays: number;
  fromPlanner?: boolean;
}): XpAwardBreakdown {
  const baseXp = Math.max(1, Math.round(params.baseXp));
  const streak = getStreakMultiplier(params.streakDays);
  const streakBonusXp = Math.round(baseXp * (streak.multiplier - 1));
  const plannerBonusXp = params.fromPlanner ? Math.round(baseXp * 0.15) : 0;
  const totalXp = baseXp + streakBonusXp + plannerBonusXp;

  const parts: string[] = [];
  if (streakBonusXp > 0) parts.push(`серия +${streak.bonusPct}%`);
  if (plannerBonusXp > 0) parts.push('план +15%');

  return {
    baseXp,
    streakBonusXp,
    plannerBonusXp,
    totalXp,
    bonusSummary: parts.join(' · '),
  };
}

// --- RPG Achievement Evaluation Engine ---

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  tierLabel: string;
  evaluate: (ctx: {
    skills: SkillNode[];
    logs: XpLogEntry[];
    plans: SkillPlan[];
    categories: CategoryConfig[];
    streak: ActivityStreakInfo;
    totalXp: number;
  }) => { unlocked: boolean; current: number; target: number };
}

export const SYSTEM_ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'ach-first-step',
    title: 'Первый шаг пути',
    description: 'Сделать первую осмысленную запись опыта с описанием проделанной работы.',
    tierLabel: 'Начало',
    evaluate: ({ logs }) => {
      const positive = logs.filter((l) => l.amount > 0).length;
      return {
        unlocked: positive >= 1,
        current: Math.min(1, positive),
        target: 1,
      };
    },
  },
  {
    id: 'ach-first-rank',
    title: 'Пробуждение звезды',
    description: 'Задать конечный маршрут и пройти первую звезду до завершения.',
    tierLabel: 'Искра',
    evaluate: ({ skills }) => {
      const count = skills.filter((s) => isSkillCompleted(s)).length;
      return { unlocked: count >= 1, current: Math.min(1, count), target: 1 };
    },
  },
  {
    id: 'ach-10-logs',
    title: 'Летописец практики',
    description: 'Зафиксировать 10 реальных шагов в хронике опыта.',
    tierLabel: 'Ритм',
    evaluate: ({ logs }) => {
      const positive = logs.filter((l) => l.amount > 0).length;
      return {
        unlocked: positive >= 10,
        current: Math.min(10, positive),
        target: 10,
      };
    },
  },
  {
    id: 'ach-streak-7',
    title: 'Неделя воли',
    description: 'Удерживать серию активности 7 дней подряд.',
    tierLabel: 'Воля',
    evaluate: ({ streak }) => ({
      unlocked: streak.longestStreakDays >= 7,
      current: Math.min(7, streak.longestStreakDays),
      target: 7,
    }),
  },
  {
    id: 'ach-streak-30',
    title: 'Железный месяц',
    description: 'Удерживать серию активности 30 дней подряд.',
    tierLabel: 'Стойкость',
    evaluate: ({ streak }) => ({
      unlocked: streak.longestStreakDays >= 30,
      current: Math.min(30, streak.longestStreakDays),
      target: 30,
    }),
  },
  {
    id: 'ach-first-plan',
    title: 'Стратег',
    description: 'Создать и довести до завершения первый план в Планнере.',
    tierLabel: 'План',
    evaluate: ({ plans }) => {
      const done = plans.filter((p) => p.status === 'completed').length;
      return { unlocked: done >= 1, current: Math.min(1, done), target: 1 };
    },
  },
  {
    id: 'ach-5-plans',
    title: 'Архитектор целей',
    description: 'Довести до завершения 5 планов развития.',
    tierLabel: 'Система',
    evaluate: ({ plans }) => {
      const done = plans.filter((p) => p.status === 'completed').length;
      return { unlocked: done >= 5, current: Math.min(5, done), target: 5 };
    },
  },
  {
    id: 'ach-timer-3',
    title: 'Властелин времени',
    description: 'Зафиксировать время выполнения по таймеру в 3 планах-спринтах.',
    tierLabel: 'Фокус',
    evaluate: ({ plans }) => {
      const timed = plans.filter((p) => p.bestTimeSeconds !== null).length;
      return { unlocked: timed >= 3, current: Math.min(3, timed), target: 3 };
    },
  },
  {
    id: 'ach-harmony-5',
    title: 'Гармония пяти созвездий',
    description: 'Завершить хотя бы по 1 звезде в каждой из пяти категорий.',
    tierLabel: 'Баланс',
    evaluate: ({ skills, categories }) => {
      const unlockedCats = categories.filter((cat) =>
        skills.some((s) => s.categoryId === cat.id && isSkillCompleted(s))
      ).length;
      const target = Math.max(1, categories.length);
      return {
        unlocked: unlockedCats >= target,
        current: unlockedCats,
        target,
      };
    },
  },
  {
    id: 'ach-keystone',
    title: 'Вершина созвездия',
    description: 'Полностью завершить хотя бы одну звезду класса «Вершина созвездия».',
    tierLabel: 'Триумф',
    evaluate: ({ skills }) => {
      const count = skills.filter(
        (s) => s.tier === 'keystone' && isSkillCompleted(s)
      ).length;
      return { unlocked: count >= 1, current: Math.min(1, count), target: 1 };
    },
  },
  {
    id: 'ach-xp-2500',
    title: 'Адепт реальности',
    description: 'Накопить 2 500 общего опыта за реальные дела.',
    tierLabel: 'Глубина',
    evaluate: ({ totalXp }) => ({
      unlocked: totalXp >= 2500,
      current: Math.min(2500, totalXp),
      target: 2500,
    }),
  },
  {
    id: 'ach-xp-10000',
    title: 'Мастер десяти тысяч',
    description: 'Накопить 10 000 общего опыта во всех созвездиях.',
    tierLabel: 'Легенда',
    evaluate: ({ totalXp }) => ({
      unlocked: totalXp >= 10000,
      current: Math.min(10000, totalXp),
      target: 10000,
    }),
  },
];

export interface EvaluatedAchievement extends AchievementDefinition {
  unlocked: boolean;
  current: number;
  target: number;
  progressRatio: number;
}

export function evaluateAchievements(params: {
  skills: SkillNode[];
  logs: XpLogEntry[];
  plans: SkillPlan[];
  categories: CategoryConfig[];
}): EvaluatedAchievement[] {
  const streak = getActivityStreak(params.logs);
  const charProgress = getCharacterLevelProgress(params.skills, params.logs);

  return SYSTEM_ACHIEVEMENTS.map((def) => {
    const res = def.evaluate({
      skills: params.skills,
      logs: params.logs,
      plans: params.plans,
      categories: params.categories,
      streak,
      totalXp: charProgress.totalXp,
    });
    return {
      ...def,
      unlocked: res.unlocked,
      current: res.current,
      target: res.target,
      progressRatio: res.target > 0 ? Math.min(1, res.current / res.target) : 0,
    };
  });
}
