export type SkillTier = 'minor' | 'major' | 'keystone';

export type AppView = 'sky' | 'progress' | 'planner' | 'chronicle' | 'instruction';

export type SkyEditorTool =
  | 'inspect'
  | 'connect'
  | 'disconnect'
  | 'create'
  | 'edit'
  | 'delete';

export type PlanType = 'quantity' | 'timer' | 'milestone';

export type PlanHorizon = 'week' | 'month' | 'custom';

export interface PlanCheckpoint {
  id: string;
  label: string;
  done: boolean;
  xpClaimed?: boolean;
}

export interface SkillPlan {
  id: string;
  title: string;
  categoryId: string;
  targetSkillId: string | null;
  planType: PlanType;
  horizon: PlanHorizon;
  startDate: number;
  endDate: number;
  targetValue: number;
  currentValue: number;
  unit: string;
  timerMinutes: number;
  timerRunningSince?: number | null;
  timerAccumulatedSec?: number;
  bestTimeSeconds: number | null;
  lastTimeSeconds: number | null;
  checkpoints: PlanCheckpoint[];
  expectedOutcome: string;
  plannedXp: number;
  claimedXp: number;
  dailyLogs: string[];
  dailyXpDays?: string[];
  status: 'active' | 'completed';
  createdAt: number;
}

export type EffortTierId = 'step' | 'session' | 'challenge' | 'breakthrough' | 'custom';

export interface PersonalAchievement {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  date: number;
  xpAwarded: number;
}

export interface CategoryConfig {
  id: string;
  name: string;
  subtitle: string;
  accentColor: string;
  nebulaColor: string;
  order: number;
}

export interface SkillNode {
  id: string;
  categoryId: string;
  title: string;
  description: string;
  completionGoal: string;
  completed: boolean;
  x: number;
  y: number;
  rank: number;
  maxRank: number;
  currentXp: number;
  xpPerRank: number;
  xpScaling: boolean;
  parentIds: string[];
  tier: SkillTier;
  createdAt: number;
}

export interface XpLogEntry {
  id: string;
  skillId: string;
  skillTitle: string;
  categoryId: string;
  amount: number;
  baseAmount?: number;
  bonusSummary?: string;
  note: string;
  timestamp: number;
  rankBefore: number;
  rankAfter: number;
  entryType?: 'xp' | 'penalty';
}

export interface RpgState {
  categories: CategoryConfig[];
  skills: SkillNode[];
  logs: XpLogEntry[];
  plans: SkillPlan[];
  personalAchievements: PersonalAchievement[];
  unlockedAchievementIds: string[];
  characterName: string;
  soundEnabled: boolean;
  freeUnlockMode: boolean;
}

export interface LevelUpBannerData {
  id: string;
  kind: 'skill' | 'character' | 'achievement';
  title: string;
  subtitle: string;
  accentColor?: string;
}
