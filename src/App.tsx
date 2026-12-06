import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { CategoryEditModal } from './components/CategoryEditModal';
import { ChronicleView } from './components/ChronicleView';
import { ConstellationCanvas } from './components/ConstellationCanvas';
import { InstructionView } from './components/InstructionView';
import { LevelUpOverlay } from './components/LevelUpOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PlanFormPayload, PlanModal } from './components/PlanModal';
import { PlannerView } from './components/PlannerView';
import { ProgressView } from './components/ProgressView';
import { SkillInspector } from './components/SkillInspector';
import { SkillFormPayload, SkillModal } from './components/SkillModal';
import { DEFAULT_RPG_STATE } from './data/defaultTrees';
import {
  AppView,
  CategoryConfig,
  LevelUpBannerData,
  PersonalAchievement,
  RpgState,
  SkillNode,
  SkillPlan,
  XpLogEntry,
} from './types/rpg';
import {
  calculateAwardedXp,
  calculateSkillDeletePenalty,
  evaluateAchievements,
  getActivityStreak,
  getCharacterLevelProgress,
  getCharacterTitle,
  getXpForNextRank,
  isSkillAvailable,
  isSkillCompleted,
  wouldCreateCycle,
} from './utils/rpgMath';
import {
  playLevelUpSound,
  playStarSelectSound,
  playXpGainSound,
} from './utils/sound';

const STORAGE_KEY = 'skyrim_rpg_skill_tree_v1';

function migrateSkills(skills: SkillNode[]): SkillNode[] {
  return skills.map((s) => ({
    ...s,
    completionGoal: typeof s.completionGoal === 'string' ? s.completionGoal : '',
    completed:
      typeof s.completed === 'boolean' ? s.completed : Boolean(s.rank >= s.maxRank),
  }));
}

function migratePlans(plans: SkillPlan[]): SkillPlan[] {
  return plans.map((p) => ({
    ...p,
    timerRunningSince: p.timerRunningSince ?? null,
    timerAccumulatedSec: typeof p.timerAccumulatedSec === 'number' ? p.timerAccumulatedSec : 0,
    dailyXpDays: Array.isArray(p.dailyXpDays) ? p.dailyXpDays : [],
  }));
}

function loadInitialState(): RpgState {
  if (typeof window === 'undefined') return DEFAULT_RPG_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_RPG_STATE;
    const parsed = JSON.parse(raw) as RpgState;
    if (
      Array.isArray(parsed.categories) &&
      parsed.categories.length > 0 &&
      Array.isArray(parsed.skills)
    ) {
      const logs = Array.isArray(parsed.logs) ? parsed.logs : [];
      const hasOnlyLegacySeedLogs =
        logs.length > 0 && logs.every((l) => l.id.startsWith('init-log-'));
      const plans = migratePlans(Array.isArray(parsed.plans) ? parsed.plans : []);
      const personalAchievements = Array.isArray(parsed.personalAchievements)
        ? parsed.personalAchievements
        : [];
      const unlockedAchievementIds = Array.isArray(parsed.unlockedAchievementIds)
        ? parsed.unlockedAchievementIds
        : [];
      const migratedSkills = migrateSkills(parsed.skills);

      if (hasOnlyLegacySeedLogs) {
        const cleanedSkills = migratedSkills.map((s) =>
          (s.id === 'hl-base' && s.rank === 1 && s.currentXp === 45) ||
          (s.id === 'cr-base' && s.rank === 1 && s.currentXp === 20) ||
          (s.id === 'ln-base' && s.rank === 1 && s.currentXp === 30)
            ? { ...s, rank: 0, currentXp: 0, completed: false }
            : s
        );
        return {
          ...DEFAULT_RPG_STATE,
          ...parsed,
          skills: cleanedSkills,
          logs: [],
          plans,
          personalAchievements,
          unlockedAchievementIds,
        };
      }

      return {
        ...DEFAULT_RPG_STATE,
        ...parsed,
        skills: migratedSkills,
        plans,
        personalAchievements,
        unlockedAchievementIds,
      };
    }
  } catch {
    // fallback to default state
  }
  return DEFAULT_RPG_STATE;
}

function applyXpToSkill(
  target: SkillNode,
  xpGained: number
): { updatedSkill: SkillNode; rankBefore: number; nextRank: number; justCompleted: boolean } {
  const rankBefore = target.rank;
  let nextRank = target.rank;
  let nextXp = target.currentXp + Math.max(0, xpGained);
  const wasCompleted = isSkillCompleted(target);

  while (nextRank < target.maxRank) {
    const needed = getXpForNextRank(target, nextRank) || target.xpPerRank;
    if (nextXp >= needed) {
      nextXp -= needed;
      nextRank += 1;
    } else {
      break;
    }
  }

  const hasGoal = target.completionGoal.trim().length > 0;
  let completed = wasCompleted;

  if (nextRank >= target.maxRank) {
    if (hasGoal) {
      completed = true;
      nextXp = 0;
    } else {
      // Hold just shy of final completion until the user assigns a finite route
      nextRank = Math.max(0, target.maxRank - 1);
      const needed = getXpForNextRank(target, nextRank) || target.xpPerRank;
      nextXp = needed;
      completed = false;
    }
  }

  return {
    updatedSkill: {
      ...target,
      rank: nextRank,
      currentXp: nextXp,
      completed,
    },
    rankBefore,
    nextRank,
    justCompleted: !wasCompleted && completed,
  };
}

export default function App() {
  const [state, setState] = useState<RpgState>(loadInitialState);
  const [activeView, setActiveView] = useState<AppView>('sky');
  const [activeCategoryId, setActiveCategoryId] = useState<string | 'all'>('health');
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>('hl-base');

  // Modals
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<SkillNode | null>(null);
  const [createInitialPos, setCreateInitialPos] = useState<{ x: number; y: number } | null>(null);
  const [createInitialCat, setCreateInitialCat] = useState<string>('health');

  const [categoryModalState, setCategoryModalState] = useState<{
    mode: 'edit' | 'create';
    category: CategoryConfig | null;
  } | null>(null);
  const [banner, setBanner] = useState<LevelUpBannerData | null>(null);

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SkillPlan | null>(null);
  const [planInitialCat, setPlanInitialCat] = useState<string | undefined>(undefined);
  const [planInitialSkillId, setPlanInitialSkillId] = useState<string | null>(null);

  // Persist state to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  // Auto-dismiss level up banner
  useEffect(() => {
    if (!banner) return;
    const timer = window.setTimeout(() => setBanner(null), 4200);
    return () => window.clearTimeout(timer);
  }, [banner]);

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const selectedSkill = useMemo(
    () => state.skills.find((s) => s.id === selectedSkillId) || null,
    [state.skills, selectedSkillId]
  );

  const charProgress = useMemo(
    () => getCharacterLevelProgress(state.skills, state.logs),
    [state.skills, state.logs]
  );

  const handleSelectSkill = useCallback(
    (skillId: string | null) => {
      if (skillId && skillId !== selectedSkillId) {
        playStarSelectSound(state.soundEnabled);
      }
      setSelectedSkillId(skillId);
    },
    [selectedSkillId, state.soundEnabled]
  );

  const handleMoveSkill = useCallback((skillId: string, x: number, y: number) => {
    setState((prev) => ({
      ...prev,
      skills: prev.skills.map((s) => (s.id === skillId ? { ...s, x, y } : s)),
    }));
  }, []);

  const handleOpenCreateModal = (catId?: string, pos?: { x: number; y: number } | null) => {
    setEditingSkill(null);
    setCreateInitialCat(
      catId || (activeCategoryId !== 'all' ? activeCategoryId : state.categories[0]?.id || 'health')
    );
    setCreateInitialPos(pos || null);
    setSkillModalOpen(true);
  };

  const handleSaveSkill = (payload: SkillFormPayload) => {
    if (payload.id) {
      // Update existing skill
      setState((prev) => ({
        ...prev,
        skills: prev.skills.map((s) => {
          if (s.id !== payload.id) return s;
          const clampedRank = Math.min(s.rank, payload.maxRank);
          const hasGoal = payload.completionGoal.trim().length > 0;
          const reachedTarget = s.currentXp >= payload.xpPerRank || clampedRank >= payload.maxRank;
          const completed = hasGoal && (s.completed || reachedTarget);
          return {
            ...s,
            categoryId: payload.categoryId,
            title: payload.title,
            description: payload.description,
            completionGoal: payload.completionGoal,
            completed,
            tier: payload.tier,
            maxRank: payload.maxRank,
            rank: completed ? payload.maxRank : clampedRank,
            currentXp: completed ? 0 : s.currentXp,
            xpPerRank: payload.xpPerRank,
            xpScaling: payload.xpScaling,
            parentIds: payload.parentIds,
          };
        }),
      }));
      setSkillModalOpen(false);
      setEditingSkill(null);
    } else {
      // Create new skill
      const newId = `skill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newNode: SkillNode = {
        id: newId,
        categoryId: payload.categoryId,
        title: payload.title,
        description: payload.description,
        completionGoal: payload.completionGoal,
        completed: false,
        x: payload.x,
        y: payload.y,
        rank: 0,
        maxRank: payload.maxRank,
        currentXp: 0,
        xpPerRank: payload.xpPerRank,
        xpScaling: payload.xpScaling,
        parentIds: payload.parentIds,
        tier: payload.tier,
        createdAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        skills: [...prev.skills, newNode],
      }));
      setActiveCategoryId(payload.categoryId);
      setSelectedSkillId(newId);
      setActiveView('sky');
      setSkillModalOpen(false);
      playStarSelectSound(state.soundEnabled);
    }
  };

  const handleDeleteSkill = (skillId: string) => {
    const target = state.skills.find((s) => s.id === skillId);
    if (!target) return;

    const penalty = calculateSkillDeletePenalty(
      target,
      charProgress.level,
      charProgress.totalXp
    );

    const updatedSkills = state.skills
      .filter((s) => s.id !== skillId)
      .map((s) => ({
        ...s,
        parentIds: s.parentIds.filter((pid) => pid !== skillId),
      }));

    const updatedPlans = state.plans.map((p) =>
      p.targetSkillId === skillId ? { ...p, targetSkillId: null } : p
    );

    const penaltyLog: XpLogEntry | null =
      penalty.appliedPenalty > 0
        ? {
            id: `penalty-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            skillId: target.id,
            skillTitle: target.title,
            categoryId: target.categoryId,
            amount: -penalty.appliedPenalty,
            baseAmount: penalty.rawPenalty,
            bonusSummary: `база ${penalty.tierBase}×${penalty.levelFactor} + ${Math.round(
              penalty.investedRate * 100
            )}% от ${penalty.investedXp} XP`,
            note: `Штраф за удаление звезды «${target.title}»`,
            timestamp: Date.now(),
            rankBefore: target.rank,
            rankAfter: target.rank,
            entryType: 'penalty',
          }
        : null;

    const updatedLogs = penaltyLog ? [penaltyLog, ...state.logs] : state.logs;
    const evaluated = evaluateAchievements({
      skills: updatedSkills,
      logs: updatedLogs,
      plans: updatedPlans,
      categories: state.categories,
    });

    setState((prev) => ({
      ...prev,
      skills: updatedSkills,
      plans: updatedPlans,
      logs: updatedLogs,
      unlockedAchievementIds: evaluated.filter((a) => a.unlocked).map((a) => a.id),
    }));
    if (selectedSkillId === skillId) {
      setSelectedSkillId(null);
    }
  };

  const handleConnectSkills = useCallback(
    (parentId: string, childId: string): { ok: boolean; message: string } => {
      if (parentId === childId) {
        return { ok: false, message: 'Нельзя соединить звезду с самой собой.' };
      }
      const parent = state.skills.find((s) => s.id === parentId);
      const child = state.skills.find((s) => s.id === childId);
      if (!parent || !child) {
        return { ok: false, message: 'Звезда не найдена.' };
      }
      if (parent.categoryId !== child.categoryId) {
        return { ok: false, message: 'Соединять можно звёзды внутри одного созвездия.' };
      }
      if (child.parentIds.includes(parentId)) {
        return { ok: false, message: 'Эта связь уже существует.' };
      }
      if (wouldCreateCycle(childId, [...child.parentIds, parentId], state.skills)) {
        return { ok: false, message: 'Нельзя создать замкнутый цикл в древе.' };
      }

      setState((prev) => ({
        ...prev,
        skills: prev.skills.map((s) =>
          s.id === childId ? { ...s, parentIds: [...s.parentIds, parentId] } : s
        ),
      }));
      playStarSelectSound(state.soundEnabled);
      return { ok: true, message: `Связь «${parent.title} → ${child.title}» создана.` };
    },
    [state.skills, state.soundEnabled]
  );

  const handleDisconnectSkills = useCallback(
    (skillAId: string, skillBId: string): { ok: boolean; message: string } => {
      const a = state.skills.find((s) => s.id === skillAId);
      const b = state.skills.find((s) => s.id === skillBId);
      if (!a || !b) {
        return { ok: false, message: 'Звезда не найдена.' };
      }
      const bHasA = b.parentIds.includes(skillAId);
      const aHasB = a.parentIds.includes(skillBId);
      if (!bHasA && !aHasB) {
        return { ok: false, message: 'Между выбранными звёздами нет прямой связи.' };
      }

      setState((prev) => ({
        ...prev,
        skills: prev.skills.map((s) => {
          if (s.id === skillBId && bHasA) {
            return { ...s, parentIds: s.parentIds.filter((pid) => pid !== skillAId) };
          }
          if (s.id === skillAId && aHasB) {
            return { ...s, parentIds: s.parentIds.filter((pid) => pid !== skillBId) };
          }
          return s;
        }),
      }));
      playStarSelectSound(state.soundEnabled);
      return { ok: true, message: 'Связь между звёздами разорвана.' };
    },
    [state.skills, state.soundEnabled]
  );

  const detectAchievementUnlocks = useCallback(
    (
      nextSkills: SkillNode[],
      nextLogs: XpLogEntry[],
      nextPlans: SkillPlan[],
      currentUnlockedIds: string[]
    ) => {
      const evaluated = evaluateAchievements({
        skills: nextSkills,
        logs: nextLogs,
        plans: nextPlans,
        categories: state.categories,
      });
      const existingSet = new Set(currentUnlockedIds);
      const newlyUnlocked = evaluated.filter((a) => a.unlocked && !existingSet.has(a.id));
      const updatedUnlockedIds = Array.from(
        new Set([...currentUnlockedIds, ...evaluated.filter((a) => a.unlocked).map((a) => a.id)])
      );
      return { newlyUnlocked, updatedUnlockedIds };
    },
    [state.categories]
  );

  const triggerProgressionFeedback = (params: {
    prevCharLevel: number;
    nextCharLevel: number;
    newlyUnlocked: ReturnType<typeof detectAchievementUnlocks>['newlyUnlocked'];
    justCompletedSkill: SkillNode | null;
    customSubtitle?: string;
  }) => {
    const {
      prevCharLevel,
      nextCharLevel,
      newlyUnlocked,
      justCompletedSkill,
      customSubtitle,
    } = params;

    if (nextCharLevel > prevCharLevel) {
      playLevelUpSound(state.soundEnabled);
      setBanner({
        id: `banner-${Date.now()}`,
        kind: 'character',
        title: `Достигнут ${nextCharLevel} уровень`,
        subtitle: `${state.characterName} · Титул: ${getCharacterTitle(nextCharLevel)}`,
        accentColor: '#E2C275',
      });
    } else if (justCompletedSkill) {
      const cat = categoryMap.get(justCompletedSkill.categoryId);
      playLevelUpSound(state.soundEnabled);
      setBanner({
        id: `banner-${Date.now()}`,
        kind: 'skill',
        title: `${justCompletedSkill.title} — Путь пройден`,
        subtitle:
          customSubtitle ||
          `Открыт переход к следующим звёздам созвездия «${cat?.name || ''}»`,
        accentColor: cat?.accentColor || '#E2C275',
      });
    } else if (newlyUnlocked.length > 0) {
      playLevelUpSound(state.soundEnabled);
      const firstAch = newlyUnlocked[0];
      setBanner({
        id: `banner-${Date.now()}`,
        kind: 'achievement',
        title: firstAch.title,
        subtitle:
          newlyUnlocked.length > 1
            ? `${firstAch.description} (+ ещё ${newlyUnlocked.length - 1})`
            : firstAch.description,
        accentColor: '#E2C275',
      });
    } else {
      playXpGainSound(state.soundEnabled);
    }
  };

  const handleAddXp = (skillId: string, baseAmount: number, note: string) => {
    if (baseAmount <= 0) return;

    const target = state.skills.find((s) => s.id === skillId);
    if (!target) return;

    if (!isSkillAvailable(target, state.skills, state.freeUnlockMode)) {
      return;
    }

    const streakInfo = getActivityStreak(state.logs);
    const award = calculateAwardedXp({
      baseXp: baseAmount,
      streakDays: streakInfo.currentStreakDays,
      fromPlanner: false,
    });

    const prevCharLevel = charProgress.level;
    const { updatedSkill, rankBefore, nextRank, justCompleted } = applyXpToSkill(
      target,
      award.totalXp
    );

    const updatedSkills = state.skills.map((s) =>
      s.id === skillId ? updatedSkill : s
    );

    const newLog: XpLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      skillId: target.id,
      skillTitle: target.title,
      categoryId: target.categoryId,
      amount: award.totalXp,
      baseAmount: award.baseXp,
      bonusSummary: award.bonusSummary || undefined,
      note,
      timestamp: Date.now(),
      rankBefore,
      rankAfter: nextRank,
    };

    const updatedLogs = [newLog, ...state.logs];
    const nextCharProgress = getCharacterLevelProgress(updatedSkills, updatedLogs);
    const { newlyUnlocked, updatedUnlockedIds } = detectAchievementUnlocks(
      updatedSkills,
      updatedLogs,
      state.plans,
      state.unlockedAchievementIds
    );

    setState((prev) => ({
      ...prev,
      skills: updatedSkills,
      logs: updatedLogs,
      unlockedAchievementIds: updatedUnlockedIds,
    }));

    triggerProgressionFeedback({
      prevCharLevel,
      nextCharLevel: nextCharProgress.level,
      newlyUnlocked,
      justCompletedSkill: justCompleted ? updatedSkill : null,
    });
  };

  const handleSetCompletionGoal = (skillId: string, goal: string) => {
    const trimmed = goal.trim();
    if (!trimmed) return;
    const target = state.skills.find((s) => s.id === skillId);
    if (!target) return;

    const xpNeeded = getXpForNextRank(target) || target.xpPerRank;
    const shouldAutoComplete =
      !isSkillCompleted(target) && (target.currentXp >= xpNeeded || target.rank >= target.maxRank);

    const updatedSkill: SkillNode = {
      ...target,
      completionGoal: trimmed,
      completed: target.completed || shouldAutoComplete,
      rank: shouldAutoComplete ? target.maxRank : target.rank,
      currentXp: shouldAutoComplete ? 0 : target.currentXp,
    };

    const updatedSkills = state.skills.map((s) => (s.id === skillId ? updatedSkill : s));
    const { newlyUnlocked, updatedUnlockedIds } = detectAchievementUnlocks(
      updatedSkills,
      state.logs,
      state.plans,
      state.unlockedAchievementIds
    );

    setState((prev) => ({
      ...prev,
      skills: updatedSkills,
      unlockedAchievementIds: updatedUnlockedIds,
    }));

    if (shouldAutoComplete) {
      triggerProgressionFeedback({
        prevCharLevel: charProgress.level,
        nextCharLevel: charProgress.level,
        newlyUnlocked,
        justCompletedSkill: updatedSkill,
      });
    }
  };

  const handleCompleteSkillRoute = (skillId: string, finalNote: string) => {
    const target = state.skills.find((s) => s.id === skillId);
    if (!target || !target.completionGoal.trim()) return;
    if (!isSkillAvailable(target, state.skills, state.freeUnlockMode)) return;

    const xpNeeded = getXpForNextRank(target) || target.xpPerRank;
    const minUnlockXp = Math.round(xpNeeded * 0.8);
    if (target.currentXp < minUnlockXp) return;

    const remainingForRoute = Math.max(20, xpNeeded - target.currentXp);
    const streakInfo = getActivityStreak(state.logs);
    const award = calculateAwardedXp({
      baseXp: remainingForRoute,
      streakDays: streakInfo.currentStreakDays,
      fromPlanner: false,
    });

    const prevCharLevel = charProgress.level;
    const updatedSkill: SkillNode = {
      ...target,
      completed: true,
      rank: target.maxRank,
      currentXp: 0,
    };
    const updatedSkills = state.skills.map((s) => (s.id === skillId ? updatedSkill : s));

    const newLog: XpLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      skillId: target.id,
      skillTitle: target.title,
      categoryId: target.categoryId,
      amount: award.totalXp,
      baseAmount: award.baseXp,
      bonusSummary: award.bonusSummary || undefined,
      note: `Конечный маршрут пройден: ${finalNote}`,
      timestamp: Date.now(),
      rankBefore: target.rank,
      rankAfter: target.maxRank,
    };

    const updatedLogs = [newLog, ...state.logs];
    const nextCharProgress = getCharacterLevelProgress(updatedSkills, updatedLogs);
    const { newlyUnlocked, updatedUnlockedIds } = detectAchievementUnlocks(
      updatedSkills,
      updatedLogs,
      state.plans,
      state.unlockedAchievementIds
    );

    setState((prev) => ({
      ...prev,
      skills: updatedSkills,
      logs: updatedLogs,
      unlockedAchievementIds: updatedUnlockedIds,
    }));

    triggerProgressionFeedback({
      prevCharLevel,
      nextCharLevel: nextCharProgress.level,
      newlyUnlocked,
      justCompletedSkill: updatedSkill,
    });
  };

  const handleDeleteLogEntry = (logId: string) => {
    const entry = state.logs.find((l) => l.id === logId);
    if (!entry) return;

    // Revert XP on the skill cleanly if skill still exists
    const target = state.skills.find((s) => s.id === entry.skillId);
    let updatedSkills = state.skills;
    if (target) {
      let totalInSkill = target.currentXp;
      for (let r = 0; r < (target.completed ? target.maxRank : target.rank); r++) {
        totalInSkill += getXpForNextRank(target, r);
      }
      let remaining = Math.max(0, totalInSkill - entry.amount);
      let newRank = 0;
      while (newRank < target.maxRank) {
        const needed = getXpForNextRank(target, newRank);
        if (remaining >= needed) {
          remaining -= needed;
          newRank += 1;
        } else {
          break;
        }
      }
      const stillCompleted = newRank >= target.maxRank && target.completionGoal.trim().length > 0;
      if (newRank >= target.maxRank) remaining = 0;
      updatedSkills = state.skills.map((s) =>
        s.id === target.id
          ? { ...s, rank: newRank, currentXp: remaining, completed: stillCompleted }
          : s
      );
    }

    const updatedLogs = state.logs.filter((l) => l.id !== logId);
    const evaluated = evaluateAchievements({
      skills: updatedSkills,
      logs: updatedLogs,
      plans: state.plans,
      categories: state.categories,
    });

    setState((prev) => ({
      ...prev,
      skills: updatedSkills,
      logs: updatedLogs,
      unlockedAchievementIds: evaluated.filter((a) => a.unlocked).map((a) => a.id),
    }));
  };

  const handleSaveCategory = (saved: CategoryConfig) => {
    const exists = state.categories.some((c) => c.id === saved.id);
    if (exists) {
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === saved.id ? saved : c)),
      }));
    } else {
      const nextOrder =
        state.categories.reduce((max, c) => Math.max(max, c.order), -1) + 1;
      const newCategory: CategoryConfig = { ...saved, order: nextOrder };
      setState((prev) => ({
        ...prev,
        categories: [...prev.categories, newCategory],
      }));
      setActiveCategoryId(newCategory.id);
      setSelectedSkillId(null);
    }
    setCategoryModalState(null);
  };

  const handleDeleteCategory = (categoryId: string) => {
    if (state.categories.length <= 1) return;
    const remainingCategories = state.categories.filter((c) => c.id !== categoryId);
    const removedSkillIds = new Set(
      state.skills.filter((s) => s.categoryId === categoryId).map((s) => s.id)
    );
    setState((prev) => ({
      ...prev,
      categories: remainingCategories,
      skills: prev.skills.filter((s) => s.categoryId !== categoryId),
      plans: prev.plans.map((p) =>
        p.categoryId === categoryId || (p.targetSkillId && removedSkillIds.has(p.targetSkillId))
          ? {
              ...p,
              categoryId: remainingCategories[0].id,
              targetSkillId: null,
            }
          : p
      ),
    }));
    if (activeCategoryId === categoryId) {
      setActiveCategoryId(remainingCategories[0]?.id || 'all');
    }
    if (selectedSkillId && removedSkillIds.has(selectedSkillId)) {
      setSelectedSkillId(null);
    }
    setCategoryModalState(null);
  };

  const handleSavePlan = (payload: PlanFormPayload) => {
    const startTs = Date.now();
    const endTs = startTs + payload.customDays * 86400000;
    if (payload.id) {
      setState((prev) => ({
        ...prev,
        plans: prev.plans.map((p) =>
          p.id === payload.id
            ? {
                ...p,
                title: payload.title,
                categoryId: payload.categoryId,
                targetSkillId: payload.targetSkillId,
                planType: payload.planType,
                horizon: payload.horizon,
                endDate: p.startDate + payload.customDays * 86400000,
                targetValue: payload.targetValue,
                unit: payload.unit,
                timerMinutes: payload.timerMinutes,
                checkpoints: payload.checkpoints,
                expectedOutcome: payload.expectedOutcome,
                plannedXp: payload.plannedXp,
              }
            : p
        ),
      }));
    } else {
      const newPlan: SkillPlan = {
        id: `plan-${startTs}-${Math.random().toString(36).slice(2, 6)}`,
        title: payload.title,
        categoryId: payload.categoryId,
        targetSkillId: payload.targetSkillId,
        planType: payload.planType,
        horizon: payload.horizon,
        startDate: startTs,
        endDate: endTs,
        targetValue: payload.targetValue,
        currentValue: 0,
        unit: payload.unit,
        timerMinutes: payload.timerMinutes,
        timerRunningSince: null,
        timerAccumulatedSec: 0,
        bestTimeSeconds: null,
        lastTimeSeconds: null,
        checkpoints: payload.checkpoints,
        expectedOutcome: payload.expectedOutcome,
        plannedXp: payload.plannedXp,
        claimedXp: 0,
        dailyLogs: [],
        dailyXpDays: [],
        status: 'active',
        createdAt: startTs,
      };
      setState((prev) => ({
        ...prev,
        plans: [newPlan, ...prev.plans],
      }));
    }
    setPlanModalOpen(false);
    setEditingPlan(null);
    setPlanInitialSkillId(null);
  };

  const handleUpdatePlan = (updated: SkillPlan) => {
    const nextPlans = state.plans.map((p) => (p.id === updated.id ? updated : p));
    const { newlyUnlocked, updatedUnlockedIds } = detectAchievementUnlocks(
      state.skills,
      state.logs,
      nextPlans,
      state.unlockedAchievementIds
    );
    setState((prev) => ({
      ...prev,
      plans: nextPlans,
      unlockedAchievementIds: updatedUnlockedIds,
    }));
    if (newlyUnlocked.length > 0) {
      playLevelUpSound(state.soundEnabled);
      setBanner({
        id: `banner-${Date.now()}`,
        kind: 'achievement',
        title: newlyUnlocked[0].title,
        subtitle: newlyUnlocked[0].description,
        accentColor: '#E2C275',
      });
    }
  };

  const handleDeletePlan = (planId: string) => {
    setState((prev) => ({
      ...prev,
      plans: prev.plans.filter((p) => p.id !== planId),
    }));
  };

  const handleAddPersonalAchievement = (item: Omit<PersonalAchievement, 'id'>) => {
    const newItem: PersonalAchievement = {
      ...item,
      id: `pach-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      personalAchievements: [newItem, ...prev.personalAchievements],
    }));
    playLevelUpSound(state.soundEnabled);
    const cat = categoryMap.get(item.categoryId);
    setBanner({
      id: `banner-${Date.now()}`,
      kind: 'achievement',
      title: item.title,
      subtitle: `${cat?.name || 'Личная победа'} · Записано в зал достижений`,
      accentColor: cat?.accentColor || '#E2C275',
    });
  };

  const handleDeletePersonalAchievement = (id: string) => {
    setState((prev) => ({
      ...prev,
      personalAchievements: prev.personalAchievements.filter((a) => a.id !== id),
    }));
  };

  // Shared core for automatically crediting XP from Planner tasks/plans
  const awardPlanXpInternal = (
    plan: SkillPlan,
    baseXpAmount: number,
    noteText: string,
    planPatch: Partial<SkillPlan>
  ) => {
    const streakInfo = getActivityStreak(state.logs);
    const award = calculateAwardedXp({
      baseXp: Math.max(1, baseXpAmount),
      streakDays: streakInfo.currentStreakDays,
      fromPlanner: true,
    });

    const targetSkill = plan.targetSkillId
      ? state.skills.find((s) => s.id === plan.targetSkillId) || null
      : null;

    const canCreditTarget =
      targetSkill && isSkillAvailable(targetSkill, state.skills, state.freeUnlockMode);

    const fallbackAvailable = !canCreditTarget
      ? state.skills.find(
          (s) =>
            s.categoryId === plan.categoryId &&
            isSkillAvailable(s, state.skills, state.freeUnlockMode)
        ) || null
      : null;

    const skillToCredit = canCreditTarget ? targetSkill : fallbackAvailable;

    const updatedPlans = state.plans.map((p) =>
      p.id === plan.id
        ? {
            ...p,
            ...planPatch,
            claimedXp: p.claimedXp + award.totalXp,
          }
        : p
    );

    const prevCharLevel = charProgress.level;

    if (skillToCredit) {
      const { updatedSkill, rankBefore, nextRank, justCompleted } = applyXpToSkill(
        skillToCredit,
        award.totalXp
      );
      const updatedSkills = state.skills.map((s) =>
        s.id === skillToCredit.id ? updatedSkill : s
      );

      const newLog: XpLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        skillId: skillToCredit.id,
        skillTitle: skillToCredit.title,
        categoryId: plan.categoryId,
        amount: award.totalXp,
        baseAmount: award.baseXp,
        bonusSummary: award.bonusSummary || undefined,
        note: `План «${plan.title}»: ${noteText}`,
        timestamp: Date.now(),
        rankBefore,
        rankAfter: nextRank,
      };

      const updatedLogs = [newLog, ...state.logs];
      const nextCharProgress = getCharacterLevelProgress(updatedSkills, updatedLogs);
      const { newlyUnlocked, updatedUnlockedIds } = detectAchievementUnlocks(
        updatedSkills,
        updatedLogs,
        updatedPlans,
        state.unlockedAchievementIds
      );

      setState((prev) => ({
        ...prev,
        skills: updatedSkills,
        logs: updatedLogs,
        plans: updatedPlans,
        unlockedAchievementIds: updatedUnlockedIds,
      }));

      triggerProgressionFeedback({
        prevCharLevel,
        nextCharLevel: nextCharProgress.level,
        newlyUnlocked,
        justCompletedSkill: justCompleted ? updatedSkill : null,
      });
    } else {
      const newLog: XpLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        skillId: `plan-${plan.id}`,
        skillTitle: plan.title,
        categoryId: plan.categoryId,
        amount: award.totalXp,
        baseAmount: award.baseXp,
        bonusSummary: award.bonusSummary || undefined,
        note: noteText,
        timestamp: Date.now(),
        rankBefore: 0,
        rankAfter: 0,
      };
      const updatedLogs = [newLog, ...state.logs];
      const nextCharProgress = getCharacterLevelProgress(state.skills, updatedLogs);
      const { newlyUnlocked, updatedUnlockedIds } = detectAchievementUnlocks(
        state.skills,
        updatedLogs,
        updatedPlans,
        state.unlockedAchievementIds
      );

      setState((prev) => ({
        ...prev,
        logs: updatedLogs,
        plans: updatedPlans,
        unlockedAchievementIds: updatedUnlockedIds,
      }));

      triggerProgressionFeedback({
        prevCharLevel,
        nextCharLevel: nextCharProgress.level,
        newlyUnlocked,
        justCompletedSkill: null,
      });
    }
  };

  const handleAddPlanQuantity = (planId: string, delta: number) => {
    const plan = state.plans.find((p) => p.id === planId);
    if (!plan || delta <= 0) return;
    const nextVal = plan.currentValue + delta;
    if (plan.status === 'active' && nextVal >= plan.targetValue) {
      const remainingBase = Math.max(20, plan.plannedXp - plan.claimedXp);
      awardPlanXpInternal(
        plan,
        remainingBase,
        `цель достигнута (${nextVal}/${plan.targetValue} ${plan.unit})`,
        { currentValue: nextVal, status: 'completed' }
      );
    } else {
      handleUpdatePlan({ ...plan, currentValue: nextVal });
    }
  };

  const handleTogglePlanCheckpoint = (planId: string, checkpointId: string) => {
    const plan = state.plans.find((p) => p.id === planId);
    if (!plan) return;
    const targetCp = plan.checkpoints.find((c) => c.id === checkpointId);
    if (!targetCp) return;

    const turningDone = !targetCp.done;
    const shouldAward = turningDone && !targetCp.xpClaimed;

    const nextCheckpoints = plan.checkpoints.map((cp) =>
      cp.id === checkpointId
        ? { ...cp, done: turningDone, xpClaimed: cp.xpClaimed || shouldAward }
        : cp
    );
    const allDone =
      nextCheckpoints.length > 0 && nextCheckpoints.every((c) => c.done);

    if (shouldAward) {
      const remainingBase = Math.max(15, plan.plannedXp - plan.claimedXp);
      const stepShare = allDone
        ? remainingBase
        : Math.min(
            remainingBase,
            Math.max(15, Math.round(plan.plannedXp / Math.max(1, plan.checkpoints.length)))
          );
      awardPlanXpInternal(plan, stepShare, `выполнена задача «${targetCp.label}»`, {
        checkpoints: nextCheckpoints,
        status: allDone ? 'completed' : plan.status,
      });
    } else {
      handleUpdatePlan({
        ...plan,
        checkpoints: nextCheckpoints,
        status: allDone && plan.status === 'active' ? 'completed' : plan.status,
      });
    }
  };

  const handleTogglePlanDailyCheckin = (
    planId: string,
    dayKey: string,
    isToday: boolean
  ) => {
    const plan = state.plans.find((p) => p.id === planId);
    if (!plan) return;
    const exists = plan.dailyLogs.includes(dayKey);
    const nextLogs = exists
      ? plan.dailyLogs.filter((k) => k !== dayKey)
      : [...plan.dailyLogs, dayKey];

    const claimedDays = plan.dailyXpDays || [];
    const shouldAwardToday =
      !exists && isToday && plan.status === 'active' && !claimedDays.includes(dayKey);

    if (shouldAwardToday) {
      awardPlanXpInternal(plan, 15, `дневная отметка ритма (${dayKey})`, {
        dailyLogs: nextLogs,
        dailyXpDays: [...claimedDays, dayKey],
      });
    } else {
      handleUpdatePlan({ ...plan, dailyLogs: nextLogs });
    }
  };

  const handleTogglePlanTimerRunning = (planId: string) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      plans: prev.plans.map((p) => {
        if (p.id !== planId) return p;
        const acc = p.timerAccumulatedSec || 0;
        if (p.timerRunningSince) {
          const delta = Math.max(0, Math.floor((now - p.timerRunningSince) / 1000));
          return {
            ...p,
            timerAccumulatedSec: acc + delta,
            timerRunningSince: null,
          };
        }
        return {
          ...p,
          timerRunningSince: now,
        };
      }),
    }));
  };

  const handleResetPlanTimer = (planId: string) => {
    setState((prev) => ({
      ...prev,
      plans: prev.plans.map((p) =>
        p.id === planId
          ? { ...p, timerRunningSince: null, timerAccumulatedSec: 0 }
          : p
      ),
    }));
  };

  const handleRecordPlanTimer = (
    planId: string,
    elapsedSeconds: number,
    markCompleted: boolean
  ) => {
    const plan = state.plans.find((p) => p.id === planId);
    if (!plan) return;
    const best =
      plan.bestTimeSeconds === null
        ? elapsedSeconds
        : Math.min(plan.bestTimeSeconds, elapsedSeconds);
    const remainingBase = Math.max(0, plan.plannedXp - plan.claimedXp);

    if (markCompleted && plan.status === 'active') {
      awardPlanXpInternal(
        plan,
        Math.max(20, remainingBase),
        `выполнен спринт по таймеру (${elapsedSeconds} сек)`,
        {
          lastTimeSeconds: elapsedSeconds,
          bestTimeSeconds: best,
          timerRunningSince: null,
          timerAccumulatedSec: 0,
          status: 'completed',
        }
      );
    } else if (plan.status === 'active' && remainingBase > 0) {
      const attemptXp = Math.min(
        remainingBase,
        Math.max(20, Math.round(plan.plannedXp * 0.35))
      );
      awardPlanXpInternal(
        plan,
        attemptXp,
        `зафиксирована попытка по таймеру (${elapsedSeconds} сек)`,
        {
          lastTimeSeconds: elapsedSeconds,
          bestTimeSeconds: best,
          timerRunningSince: null,
          timerAccumulatedSec: 0,
        }
      );
    } else {
      handleUpdatePlan({
        ...plan,
        lastTimeSeconds: elapsedSeconds,
        bestTimeSeconds: best,
        timerRunningSince: null,
        timerAccumulatedSec: 0,
      });
    }
  };

  const handleCompletePlanNow = (planId: string, completionNote: string) => {
    const plan = state.plans.find((p) => p.id === planId);
    if (!plan || plan.status === 'completed') return;
    const trimmed = completionNote.trim();
    if (!trimmed) return;
    const remainingBase = Math.max(20, plan.plannedXp - plan.claimedXp);
    awardPlanXpInternal(plan, remainingBase, trimmed, {
      status: 'completed',
      timerRunningSince: null,
      timerAccumulatedSec: 0,
      currentValue:
        plan.planType === 'quantity'
          ? Math.max(plan.currentValue, plan.targetValue)
          : plan.currentValue,
      checkpoints:
        plan.planType === 'milestone'
          ? plan.checkpoints.map((cp) => ({ ...cp, done: true, xpClaimed: true }))
          : plan.checkpoints,
    });
  };

  const handleClaimPlanXp = (
    planId: string,
    baseXpAmount: number,
    note: string,
    markCompleted: boolean
  ) => {
    const plan = state.plans.find((p) => p.id === planId);
    if (!plan || baseXpAmount <= 0) return;
    awardPlanXpInternal(plan, baseXpAmount, note, {
      status: markCompleted ? 'completed' : plan.status,
      ...(markCompleted ? { timerRunningSince: null, timerAccumulatedSec: 0 } : {}),
    });
  };

  const selectedSkillCategory = selectedSkill
    ? categoryMap.get(selectedSkill.categoryId) || state.categories[0]
    : null;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#050811] text-[#E6E8EE]">
      {/* Top Navigation Bar (Strict 3-zone contract) */}
      <header className="h-14 shrink-0 px-4 sm:px-6 border-b border-[#E2C275]/20 bg-[#070B16]/95 flex items-center justify-between gap-8 z-30">
        {/* Zone 1: Brand Title */}
        <button
          type="button"
          onClick={() => setActiveView('sky')}
          className="font-display text-xl sm:text-2xl font-semibold tracking-wide text-[#F8FAFC] hover:text-[#F8E7B9] transition-colors whitespace-nowrap shrink-0"
        >
          Небосвод Навыков
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="flex items-center gap-4 sm:gap-7 text-sm font-medium overflow-x-auto">
          {[
            { id: 'sky' as const, label: 'Созвездия' },
            { id: 'progress' as const, label: 'Прогресс' },
            { id: 'planner' as const, label: 'Планнер' },
            { id: 'chronicle' as const, label: 'Хроника' },
            { id: 'instruction' as const, label: 'Инструкция' },
          ].map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  isActive
                    ? 'text-[#F8E7B9] border-[#E2C275]'
                    : 'text-slate-400 border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install & Primary Action */}
        <div className="shrink-0 flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => handleOpenCreateModal()}
            className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Создать навык</span>
            <span className="sm:hidden">Навык</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 relative flex overflow-hidden">
        {activeView === 'sky' && (
          <>
            <div className="flex-1 min-w-0 h-full relative">
              <ConstellationCanvas
                categories={state.categories}
                skills={state.skills}
                logs={state.logs}
                plans={state.plans}
                activeCategoryId={activeCategoryId}
                selectedSkillId={selectedSkillId}
                freeUnlockMode={state.freeUnlockMode}
                characterLevel={charProgress.level}
                characterTotalXp={charProgress.totalXp}
                onSelectCategory={(catId) => {
                  setActiveCategoryId(catId);
                  playStarSelectSound(state.soundEnabled);
                }}
                onSelectSkill={handleSelectSkill}
                onMoveSkill={handleMoveSkill}
                onRequestCreateAt={(catId, x, y) => handleOpenCreateModal(catId, { x, y })}
                onCreateCategory={() =>
                  setCategoryModalState({ mode: 'create', category: null })
                }
                onEditCategory={(cat) =>
                  setCategoryModalState({ mode: 'edit', category: cat })
                }
                onEditSkill={(skill) => {
                  setEditingSkill(skill);
                  setSkillModalOpen(true);
                }}
                onDeleteSkill={handleDeleteSkill}
                onConnectSkills={handleConnectSkills}
                onDisconnectSkills={handleDisconnectSkills}
              />

              {/* Compact Character Level Readout Bottom-Right when Inspector closed */}
              {!selectedSkill && (
                <button
                  type="button"
                  onClick={() => setActiveView('progress')}
                  className="hidden xl:flex items-center gap-3 absolute bottom-4 right-4 z-20 rpg-panel px-3.5 py-2 rounded-sm hover:border-[#E2C275]/50 transition-colors text-left"
                >
                  <div>
                    <div className="text-[11px] text-slate-400">
                      {state.characterName} · {getCharacterTitle(charProgress.level)}
                    </div>
                    <div className="font-mono-tabular text-xs font-semibold text-[#F8E7B9]">
                      Ур. {charProgress.level} · {charProgress.totalXp} XP
                    </div>
                  </div>
                </button>
              )}
            </div>

            {/* Right-Docked Skyrim Skill Inspector */}
            {selectedSkill && selectedSkillCategory && (
              <div className="absolute inset-0 md:static md:inset-auto z-20 flex justify-end bg-black/50 md:bg-transparent">
                <SkillInspector
                  skill={selectedSkill}
                  category={selectedSkillCategory}
                  allSkills={state.skills}
                  logs={state.logs}
                  plans={state.plans}
                  freeUnlockMode={state.freeUnlockMode}
                  characterLevel={charProgress.level}
                  characterTotalXp={charProgress.totalXp}
                  onClose={() => setSelectedSkillId(null)}
                  onSelectSkill={(id) => {
                    const target = state.skills.find((s) => s.id === id);
                    if (target) {
                      setActiveCategoryId(target.categoryId);
                    }
                    handleSelectSkill(id);
                  }}
                  onAddXp={handleAddXp}
                  onSetCompletionGoal={handleSetCompletionGoal}
                  onCompleteSkillRoute={handleCompleteSkillRoute}
                  onCreatePlanForSkill={(skill) => {
                    setEditingPlan(null);
                    setPlanInitialCat(skill.categoryId);
                    setPlanInitialSkillId(skill.id);
                    setPlanModalOpen(true);
                  }}
                  onTogglePlanCheckpoint={handleTogglePlanCheckpoint}
                  onCompletePlanNow={handleCompletePlanNow}
                  onEditSkill={(skill) => {
                    setEditingSkill(skill);
                    setSkillModalOpen(true);
                  }}
                  onDeleteSkill={handleDeleteSkill}
                />
              </div>
            )}
          </>
        )}

        {activeView === 'progress' && (
          <div className="w-full h-full">
            <ProgressView
              characterName={state.characterName}
              categories={state.categories}
              skills={state.skills}
              logs={state.logs}
              plans={state.plans}
              personalAchievements={state.personalAchievements}
              onUpdateCharacterName={(name) =>
                setState((prev) => ({ ...prev, characterName: name }))
              }
              onOpenCategory={(catId) => {
                setActiveCategoryId(catId);
                setActiveView('sky');
              }}
              onAddPersonalAchievement={handleAddPersonalAchievement}
              onDeletePersonalAchievement={handleDeletePersonalAchievement}
            />
          </div>
        )}

        {activeView === 'planner' && (
          <div className="w-full h-full">
            <PlannerView
              categories={state.categories}
              skills={state.skills}
              logs={state.logs}
              plans={state.plans}
              soundEnabled={state.soundEnabled}
              onOpenCreatePlan={(catId) => {
                setEditingPlan(null);
                setPlanInitialCat(catId);
                setPlanInitialSkillId(null);
                setPlanModalOpen(true);
              }}
              onEditPlan={(plan) => {
                setEditingPlan(plan);
                setPlanInitialSkillId(null);
                setPlanModalOpen(true);
              }}
              onDeletePlan={handleDeletePlan}
              onUpdatePlan={handleUpdatePlan}
              onTogglePlanDailyCheckin={handleTogglePlanDailyCheckin}
              onTogglePlanTimerRunning={handleTogglePlanTimerRunning}
              onResetPlanTimer={handleResetPlanTimer}
              onAddPlanQuantity={handleAddPlanQuantity}
              onTogglePlanCheckpoint={handleTogglePlanCheckpoint}
              onRecordPlanTimer={handleRecordPlanTimer}
              onCompletePlanNow={handleCompletePlanNow}
              onClaimPlanXp={handleClaimPlanXp}
              onOpenSkillOnSky={(skill) => {
                setActiveCategoryId(skill.categoryId);
                setSelectedSkillId(skill.id);
                setActiveView('sky');
              }}
            />
          </div>
        )}

        {activeView === 'chronicle' && (
          <div className="w-full h-full">
            <ChronicleView
              categories={state.categories}
              logs={state.logs}
              soundEnabled={state.soundEnabled}
              freeUnlockMode={state.freeUnlockMode}
              fullState={state}
              onToggleSound={() =>
                setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              onToggleFreeUnlock={() =>
                setState((prev) => ({
                  ...prev,
                  freeUnlockMode: !prev.freeUnlockMode,
                }))
              }
              onDeleteLogEntry={handleDeleteLogEntry}
              onImportState={(imported) => {
                setState({
                  ...DEFAULT_RPG_STATE,
                  ...imported,
                  skills: migrateSkills(imported.skills),
                  plans: migratePlans(Array.isArray(imported.plans) ? imported.plans : []),
                  personalAchievements: Array.isArray(imported.personalAchievements)
                    ? imported.personalAchievements
                    : [],
                  unlockedAchievementIds: Array.isArray(imported.unlockedAchievementIds)
                    ? imported.unlockedAchievementIds
                    : [],
                });
                setSelectedSkillId(imported.skills[0]?.id || null);
                setActiveCategoryId(imported.categories[0]?.id || 'all');
              }}
              onResetToDefaults={() => {
                setState(DEFAULT_RPG_STATE);
                setActiveCategoryId('health');
                setSelectedSkillId('hl-base');
              }}
              onClearAllSkills={() => {
                setState((prev) => ({
                  ...prev,
                  skills: [],
                  logs: [],
                  plans: [],
                  personalAchievements: [],
                  unlockedAchievementIds: [],
                }));
                setSelectedSkillId(null);
              }}
            />
          </div>
        )}
        {activeView === 'instruction' && (
          <div className="w-full h-full">
            <InstructionView
              characterLevel={charProgress.level}
              characterTotalXp={charProgress.totalXp}
              onGoToSky={() => setActiveView('sky')}
              onGoToPlanner={() => setActiveView('planner')}
            />
          </div>
        )}
      </main>

      {/* Modals & Level-Up Banner */}
      <SkillModal
        isOpen={skillModalOpen}
        categories={state.categories}
        allSkills={state.skills}
        editingSkill={editingSkill}
        initialCategoryId={createInitialCat}
        initialPosition={createInitialPos}
        onClose={() => {
          setSkillModalOpen(false);
          setEditingSkill(null);
        }}
        onSave={handleSaveSkill}
      />

      <PlanModal
        isOpen={planModalOpen}
        categories={state.categories}
        skills={state.skills}
        freeUnlockMode={state.freeUnlockMode}
        editingPlan={editingPlan}
        initialCategoryId={planInitialCat}
        initialSkillId={planInitialSkillId}
        onClose={() => {
          setPlanModalOpen(false);
          setEditingPlan(null);
          setPlanInitialSkillId(null);
        }}
        onSave={handleSavePlan}
      />

      <CategoryEditModal
        isOpen={Boolean(categoryModalState)}
        category={categoryModalState?.category || null}
        canDelete={state.categories.length > 1}
        onClose={() => setCategoryModalState(null)}
        onSave={handleSaveCategory}
        onDelete={handleDeleteCategory}
      />

      <LevelUpOverlay banner={banner} onDismiss={() => setBanner(null)} />
      <OfflineIndicator />
    </div>
  );
}
