import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { CategoryConfig, SkillNode, SkillPlan, XpLogEntry } from '../types/rpg';
import {
  calculateAwardedXp,
  getActivityStreak,
  getCharacterLevelProgress,
  getCharacterTitle,
  getStreakMultiplier,
  simulateLevelFromTotalXp,
  simulateSkillGain,
} from '../utils/rpgMath';
import { playLevelUpSound } from '../utils/sound';

interface PlannerViewProps {
  categories: CategoryConfig[];
  skills: SkillNode[];
  logs: XpLogEntry[];
  plans: SkillPlan[];
  soundEnabled: boolean;
  onOpenCreatePlan: (categoryId?: string) => void;
  onEditPlan: (plan: SkillPlan) => void;
  onDeletePlan: (planId: string) => void;
  onUpdatePlan: (updated: SkillPlan) => void;
  onTogglePlanDailyCheckin: (planId: string, dayKey: string, isToday: boolean) => void;
  onTogglePlanTimerRunning: (planId: string) => void;
  onResetPlanTimer: (planId: string) => void;
  onAddPlanQuantity: (planId: string, delta: number) => void;
  onTogglePlanCheckpoint: (planId: string, checkpointId: string) => void;
  onRecordPlanTimer: (planId: string, elapsedSeconds: number, markCompleted: boolean) => void;
  onCompletePlanNow: (planId: string, completionNote: string) => void;
  onClaimPlanXp: (planId: string, xpAmount: number, note: string, markCompleted: boolean) => void;
  onOpenSkillOnSky: (skill: SkillNode) => void;
}

function toDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatSeconds(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getAdaptiveQuantitySteps(targetValue: number): number[] {
  if (targetValue <= 15) return [1, 2, 5];
  if (targetValue <= 60) return [1, 5, 10];
  if (targetValue <= 250) return [5, 10, 25];
  if (targetValue <= 700) return [10, 25, 50];
  return [25, 50, 100];
}

interface PlanTimerBoxProps {
  plan: SkillPlan;
  soundEnabled: boolean;
  onToggleRunning: () => void;
  onReset: () => void;
  onRecordTime: (elapsedSeconds: number, markCompleted: boolean) => void;
  onChangeTimerMinutes: (minutes: number) => void;
}

const PlanTimerBox: React.FC<PlanTimerBoxProps> = ({
  plan,
  soundEnabled,
  onToggleRunning,
  onReset,
  onRecordTime,
  onChangeTimerMinutes,
}) => {
  const isCountdown = plan.timerMinutes > 0;
  const targetSec = plan.timerMinutes * 60;
  const running = Boolean(plan.timerRunningSince);

  const computeElapsed = () => {
    const base = plan.timerAccumulatedSec || 0;
    if (!plan.timerRunningSince) return base;
    const live = base + Math.max(0, Math.floor((Date.now() - plan.timerRunningSince) / 1000));
    return isCountdown ? Math.min(targetSec, live) : live;
  };

  const [, setNowTick] = useState(0);
  const [customMins, setCustomMins] = useState(String(plan.timerMinutes));

  useEffect(() => {
    setCustomMins(String(plan.timerMinutes));
  }, [plan.timerMinutes]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setNowTick((t) => t + 1);
      const current = computeElapsed();
      if (isCountdown && targetSec > 0 && current >= targetSec) {
        playLevelUpSound(soundEnabled);
        onToggleRunning();
      }
    }, 1000);
    return () => window.clearInterval(id);
  });

  const elapsedSec = computeElapsed();
  const displaySec = isCountdown ? Math.max(0, targetSec - elapsedSec) : elapsedSec;
  const finishedCountdown = isCountdown && elapsedSec >= targetSec && targetSec > 0;

  return (
    <div className="p-3.5 bg-slate-950/70 border border-white/10 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Clock className="w-3.5 h-3.5 text-[#E2C275]" />
          <span>{isCountdown ? 'Таймер спринта' : 'Секундомер на скорость'}</span>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-400">Лимит (мин):</span>
          <input
            type="number"
            min={0}
            max={600}
            disabled={running}
            value={customMins}
            onChange={(e) => {
              setCustomMins(e.target.value);
              const val = Math.max(0, parseInt(e.target.value, 10) || 0);
              onChangeTimerMinutes(val);
              onReset();
            }}
            className="w-16 px-2 py-1 text-xs font-mono-tabular bg-slate-900 border border-white/15 text-white disabled:opacity-50"
            aria-label="Лимит времени в минутах"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="font-mono-tabular text-3xl font-semibold text-[#F8E7B9] tracking-tight">
          {formatSeconds(displaySec)}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRunning}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors whitespace-nowrap"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? 'Пауза' : elapsedSec > 0 ? 'Продолжить' : 'Старт'}</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="p-1.5 text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
            title="Сбросить таймер"
            aria-label="Сбросить таймер"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {elapsedSec > 0 && (
            <>
              <button
                type="button"
                onClick={() => onRecordTime(elapsedSec, false)}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/15 border border-white/20 text-slate-200 transition-colors whitespace-nowrap"
              >
                <span>Зафиксировать попытку</span>
              </button>
              <button
                type="button"
                onClick={() => onRecordTime(elapsedSec, true)}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#E2C275]/25 hover:bg-[#E2C275]/35 border border-[#E2C275]/60 text-[#F8E7B9] transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Выполнить (+XP)</span>
              </button>
            </>
          )}
        </div>
      </div>

      {(plan.bestTimeSeconds !== null || plan.lastTimeSeconds !== null || finishedCountdown) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tabular text-slate-400">
          {plan.bestTimeSeconds !== null && (
            <span className="text-[#E2C275]">
              Лучшее время: {formatSeconds(plan.bestTimeSeconds)}
            </span>
          )}
          {plan.lastTimeSeconds !== null && (
            <span>Последнее: {formatSeconds(plan.lastTimeSeconds)}</span>
          )}
          {finishedCountdown && (
            <span className="text-amber-300">Время вышло — зафиксируйте попытку</span>
          )}
        </div>
      )}
    </div>
  );
};

export const PlannerView: React.FC<PlannerViewProps> = ({
  categories,
  skills,
  logs,
  plans,
  soundEnabled,
  onOpenCreatePlan,
  onEditPlan,
  onDeletePlan,
  onUpdatePlan,
  onTogglePlanDailyCheckin,
  onTogglePlanTimerRunning,
  onResetPlanTimer,
  onAddPlanQuantity,
  onTogglePlanCheckpoint,
  onRecordPlanTimer,
  onCompletePlanNow,
  onClaimPlanXp,
  onOpenSkillOnSky,
}) => {
  const [filterCat, setFilterCat] = useState<string>('all');
  const [qtyInputs, setQtyInputs] = useState<Record<string, string>>({});
  const [claimState, setClaimState] = useState<{
    planId: string;
    xp: string;
    note: string;
    markDone: boolean;
    error: string;
  } | null>(null);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const skillMap = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);

  const charProgress = useMemo(
    () => getCharacterLevelProgress(skills, logs),
    [skills, logs]
  );

  const streakInfo = useMemo(() => getActivityStreak(logs), [logs]);
  const streakBonus = useMemo(
    () => getStreakMultiplier(streakInfo.currentStreakDays),
    [streakInfo.currentStreakDays]
  );

  const filteredPlans = useMemo(() => {
    const base =
      filterCat === 'all' ? plans : plans.filter((p) => p.categoryId === filterCat);
    return [...base].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return b.createdAt - a.createdAt;
    });
  }, [plans, filterCat]);

  const activePlans = useMemo(
    () => plans.filter((p) => p.status === 'active'),
    [plans]
  );

  // Build 7-day rolling week ahead
  const weekDays = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(today.getTime() + i * 86400000);
      const key = toDateKey(d.getTime());
      const label =
        i === 0
          ? 'Сегодня'
          : i === 1
            ? 'Завтра'
            : d.toLocaleDateString('ru-RU', { weekday: 'short' });
      const dateStr = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
      return { key, label, dateStr, ts: d.getTime() };
    });
  }, []);

  // Forecast simulation across all active plans
  const forecastSummary = useMemo(() => {
    const pendingXp = activePlans.reduce(
      (sum, p) => sum + Math.max(0, p.plannedXp - p.claimedXp),
      0
    );
    const projectedTotalXp = charProgress.totalXp + pendingXp;
    const projectedCharLevel = simulateLevelFromTotalXp(projectedTotalXp);

    // Group pending XP by target skill
    const skillPendingMap = new Map<string, number>();
    activePlans.forEach((p) => {
      if (!p.targetSkillId) return;
      const rem = Math.max(0, p.plannedXp - p.claimedXp);
      if (rem > 0) {
        skillPendingMap.set(
          p.targetSkillId,
          (skillPendingMap.get(p.targetSkillId) || 0) + rem
        );
      }
    });

    const starForecasts = Array.from(skillPendingMap.entries())
      .map(([skillId, extraXp]) => {
        const sk = skillMap.get(skillId);
        if (!sk) return null;
        const sim = simulateSkillGain(sk, extraXp);
        return { skill: sk, extraXp, sim };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    return {
      pendingXp,
      projectedTotalXp,
      projectedCharLevel,
      starForecasts,
    };
  }, [activePlans, charProgress.totalXp, skillMap]);

  const submitClaim = (e: React.FormEvent, plan: SkillPlan) => {
    e.preventDefault();
    if (!claimState || claimState.planId !== plan.id) return;
    const trimmedNote = claimState.note.trim();
    if (!trimmedNote) {
      setClaimState({
        ...claimState,
        error: 'Кратко опишите, что именно выполнено по плану.',
      });
      return;
    }
    const xpVal = Math.max(1, parseInt(claimState.xp, 10) || 0);
    if (claimState.markDone) {
      onCompletePlanNow(plan.id, trimmedNote);
    } else {
      onClaimPlanXp(plan.id, xpVal, trimmedNote, false);
    }
    setClaimState(null);
  };

  return (
    <div className="h-full overflow-y-auto bg-[#050811]">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Header Bar */}
        <section className="rpg-panel p-6 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold text-[#F8FAFC] leading-none">
              Планнер пути к звёздам
            </h1>
            <p className="mt-2 text-xs text-slate-400 max-w-2xl leading-relaxed">
              Создавайте планы на неделю или месяц вперёд, рассчитывайте дневной темп, используйте таймер для спринтов и прогнозируйте прохождение пути своих звёзд.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenCreatePlan(filterCat === 'all' ? undefined : filterCat)}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Создать план</span>
          </button>
        </section>

        {/* 7-Day Rolling Week Strip */}
        <section className="rpg-panel p-5 rounded-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-xl font-semibold text-[#F8FAFC]">
              Горизонт на неделю вперёд
            </h2>
            <span className="text-xs text-slate-400">
              Отмечайте дни выполнения прямо в карточках планов
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {weekDays.map((day, idx) => {
              const scheduledCount = activePlans.filter(
                (p) => p.endDate >= day.ts
              ).length;
              const checkedCount = activePlans.filter((p) =>
                p.dailyLogs.includes(day.key)
              ).length;
              return (
                <div
                  key={day.key}
                  className={`p-3 border transition-colors ${
                    idx === 0
                      ? 'bg-[#E2C275]/10 border-[#E2C275]/45'
                      : 'bg-white/[0.02] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className={idx === 0 ? 'text-[#F8E7B9] font-medium' : 'text-slate-300'}>
                      {day.label}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-500">
                      {day.dateStr}
                    </span>
                  </div>
                  <div className="mt-2 font-mono-tabular text-xs text-slate-400">
                    {scheduledCount > 0 ? (
                      <span>
                        Отметок:{' '}
                        <span className="text-slate-100">
                          {checkedCount}/{scheduledCount}
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-600">Нет активных</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Main Split: Active Plans (8 cols) + Forecast Summary (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 cols: Filter + Plans List */}
          <div className="lg:col-span-8 space-y-4">
            {/* Category Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setFilterCat('all')}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  filterCat === 'all'
                    ? 'bg-[#E2C275]/18 text-[#F8E7B9] border-[#E2C275]/45'
                    : 'bg-white/[0.02] text-slate-300 border-white/10 hover:bg-white/5'
                }`}
              >
                Все категории
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilterCat(cat.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                    filterCat === cat.id
                      ? 'bg-white/10 text-white border-white/30'
                      : 'bg-white/[0.02] text-slate-300 border-white/10 hover:bg-white/5'
                  }`}
                >
                  <span
                    className="w-2 h-2 rotate-45 shrink-0"
                    style={{ backgroundColor: cat.accentColor }}
                  />
                  <span>{cat.name}</span>
                </button>
              ))}
            </div>

            {filteredPlans.length === 0 ? (
              <div className="rpg-panel p-8 rounded-sm text-center space-y-3">
                <h3 className="font-display text-2xl text-[#F8FAFC]">
                  Планов пока нет
                </h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  Задайте конкретную цель на неделю или месяц — например, 1000 отжиманий, спринт рабочей задачи по таймеру или шаги по укреплению характера — и отслеживайте, как она поднимет ваши звёзды.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenCreatePlan(filterCat === 'all' ? undefined : filterCat)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Создать первый план</span>
                  </button>
                </div>
              </div>
            ) : (
              filteredPlans.map((plan) => {
                const cat = categoryMap.get(plan.categoryId);
                const targetSkill = plan.targetSkillId
                  ? skillMap.get(plan.targetSkillId) || null
                  : null;
                const remainingDays = Math.max(
                  0,
                  Math.ceil((plan.endDate - Date.now()) / 86400000)
                );
                const qtyPct =
                  plan.planType === 'quantity' && plan.targetValue > 0
                    ? Math.min(100, Math.round((plan.currentValue / plan.targetValue) * 100))
                    : 0;
                const cpDone = plan.checkpoints.filter((c) => c.done).length;
                const cpPct =
                  plan.planType === 'milestone' && plan.checkpoints.length > 0
                    ? Math.round((cpDone / plan.checkpoints.length) * 100)
                    : 0;
                const remainingXp = Math.max(0, plan.plannedXp - plan.claimedXp);
                const starSim =
                  targetSkill && remainingXp > 0
                    ? simulateSkillGain(targetSkill, remainingXp)
                    : null;

                return (
                  <article
                    key={plan.id}
                    className={`rpg-panel p-5 rounded-sm space-y-4 ${
                      plan.status === 'completed' ? 'opacity-75' : ''
                    }`}
                  >
                    {/* Top Metadata & Actions */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                          <span style={{ color: cat?.accentColor || '#E2C275' }}>
                            {cat?.name || 'Категория'}
                          </span>
                          {targetSkill && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onOpenSkillOnSky(targetSkill)}
                                className="text-slate-200 hover:text-[#E2C275] transition-colors underline underline-offset-2"
                              >
                                Звезда: {targetSkill.title}
                              </button>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {plan.status === 'completed'
                              ? 'Завершён'
                              : remainingDays > 0
                                ? `Осталось ${remainingDays} дн.`
                                : 'Срок завершается сегодня'}
                          </span>
                        </div>
                        <h3 className="mt-1.5 font-display text-2xl font-semibold text-[#F8FAFC] leading-tight">
                          {plan.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditPlan(plan)}
                          className="p-1.5 text-slate-400 hover:text-[#E2C275] transition-colors"
                          title="Редактировать план"
                          aria-label="Редактировать план"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePlan(plan.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-300 transition-colors"
                          title="Удалить план"
                          aria-label="Удалить план"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {plan.expectedOutcome && (
                      <p className="text-xs text-slate-300 leading-relaxed">
                        <span className="text-slate-400">Ожидаемый результат: </span>
                        {plan.expectedOutcome}
                      </p>
                    )}

                    {/* Type-Specific Interactive Workspace */}
                    {plan.planType === 'quantity' && (
                      <div className="p-3.5 bg-slate-950/70 border border-white/10 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono-tabular text-slate-200">
                            Выполнено: {plan.currentValue} / {plan.targetValue} {plan.unit} (
                            {qtyPct}%)
                          </span>
                          <span className="font-mono-tabular text-slate-400">
                            Темп:{' '}
                            {Math.ceil(
                              Math.max(0, plan.targetValue - plan.currentValue) /
                                Math.max(1, remainingDays)
                            )}{' '}
                            {plan.unit}/день
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-900 border border-white/10">
                          <div
                            className="h-full transition-all duration-300"
                            style={{
                              width: `${qtyPct}%`,
                              backgroundColor: cat?.accentColor || '#E2C275',
                            }}
                          />
                        </div>
                        {plan.status === 'active' && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {getAdaptiveQuantitySteps(plan.targetValue).map((step) => (
                              <button
                                key={step}
                                type="button"
                                onClick={() => onAddPlanQuantity(plan.id, step)}
                                className="px-2.5 py-1 text-xs font-mono-tabular bg-white/5 hover:bg-white/10 border border-white/10 text-[#F8E7B9] transition-colors"
                              >
                                +{step}
                              </button>
                            ))}
                            <div className="flex items-center gap-1.5 ml-auto">
                              <input
                                type="number"
                                min={1}
                                placeholder="Своё"
                                value={qtyInputs[plan.id] || ''}
                                onChange={(e) =>
                                  setQtyInputs((prev) => ({
                                    ...prev,
                                    [plan.id]: e.target.value,
                                  }))
                                }
                                className="w-20 px-2 py-1 text-xs font-mono-tabular bg-slate-900 border border-white/15 text-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const val = parseInt(qtyInputs[plan.id] || '', 10);
                                  if (!Number.isNaN(val) && val > 0) {
                                    onAddPlanQuantity(plan.id, val);
                                    setQtyInputs((prev) => ({ ...prev, [plan.id]: '' }));
                                  }
                                }}
                                className="px-2.5 py-1 text-xs font-medium bg-white/10 hover:bg-white/15 border border-white/15 text-white transition-colors"
                              >
                                Добавить
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {plan.planType === 'timer' && (
                      <PlanTimerBox
                        plan={plan}
                        soundEnabled={soundEnabled}
                        onToggleRunning={() => onTogglePlanTimerRunning(plan.id)}
                        onReset={() => onResetPlanTimer(plan.id)}
                        onRecordTime={(sec, markCompleted) =>
                          onRecordPlanTimer(plan.id, sec, markCompleted)
                        }
                        onChangeTimerMinutes={(mins) =>
                          onUpdatePlan({ ...plan, timerMinutes: mins })
                        }
                      />
                    )}

                    {plan.planType === 'milestone' && (
                      <div className="p-3.5 bg-slate-950/70 border border-white/10 space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-300">Этапы плана</span>
                          <span className="font-mono-tabular text-slate-400">
                            {cpDone}/{plan.checkpoints.length} ({cpPct}%)
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {plan.checkpoints.map((cp) => (
                            <label
                              key={cp.id}
                              className="flex items-center justify-between gap-2.5 text-xs cursor-pointer py-1 hover:text-white"
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={cp.done}
                                  onChange={() => onTogglePlanCheckpoint(plan.id, cp.id)}
                                  className="accent-[#E2C275] w-3.5 h-3.5 shrink-0"
                                />
                                <span
                                  className={
                                    cp.done ? 'line-through text-slate-500' : 'text-slate-200'
                                  }
                                >
                                  {cp.label}
                                </span>
                              </span>
                              {cp.xpClaimed && (
                                <span className="font-mono-tabular text-[11px] text-[#E2C275] shrink-0">
                                  XP зачислен
                                </span>
                              )}
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 7-Day Check-In Row (Today grants +15 XP discipline bonus once per day) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-400">
                        Ритм на неделю <span className="text-slate-500">(«Сегодня» +15 XP)</span>:
                      </span>
                      <div className="flex items-center gap-1">
                        {weekDays.map((day, idx) => {
                          const checked = plan.dailyLogs.includes(day.key);
                          return (
                            <button
                              key={day.key}
                              type="button"
                              onClick={() =>
                                onTogglePlanDailyCheckin(plan.id, day.key, idx === 0)
                              }
                              title={
                                idx === 0
                                  ? `Отметить сегодняшний вклад (+15 XP один раз в день)`
                                  : `Запланировать ${day.label} (${day.dateStr})`
                              }
                              className={`px-2 py-1 text-[11px] font-mono-tabular border transition-colors ${
                                checked
                                  ? 'bg-[#E2C275]/25 border-[#E2C275]/60 text-[#F8E7B9]'
                                  : idx === 0
                                    ? 'bg-white/[0.04] border-[#E2C275]/30 text-slate-200 hover:border-[#E2C275]/60'
                                    : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white'
                              }`}
                            >
                              {day.label.slice(0, 2)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Forecast & Note-Required Claim XP Footer */}
                    <div className="pt-3 border-t border-white/10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs font-mono-tabular text-slate-300">
                          <span>План: {plan.plannedXp} XP</span>
                          <span className="mx-2 text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span>Зачислено: {plan.claimedXp} XP</span>
                          {targetSkill && starSim && (
                            <>
                              <span className="mx-2 text-slate-600" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-[#E2C275]">
                                {starSim.projectedCompleted
                                  ? 'Звезда: путь завершится'
                                  : `Прогноз пути: ${starSim.projectedPct}%`}
                              </span>
                            </>
                          )}
                        </div>

                        {plan.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => {
                              const rem = Math.max(15, plan.plannedXp - plan.claimedXp);
                              setClaimState({
                                planId: plan.id,
                                xp: String(rem),
                                note: '',
                                markDone: true,
                                error: '',
                              });
                            }}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Зачесть и завершить (+XP)</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePlan({ ...plan, status: 'active' })
                            }
                            className="px-3 py-1.5 text-xs text-slate-300 hover:text-white bg-white/5 border border-white/10 transition-colors whitespace-nowrap"
                          >
                            Возобновить план
                          </button>
                        )}
                      </div>

                      {/* Inline Claim XP Form (Requires brief note of what was done) */}
                      {claimState && claimState.planId === plan.id && (() => {
                        const baseVal = Math.max(1, parseInt(claimState.xp, 10) || 0);
                        const awardPreview = calculateAwardedXp({
                          baseXp: baseVal,
                          streakDays: streakInfo.currentStreakDays,
                          fromPlanner: true,
                        });
                        return (
                          <form
                            onSubmit={(e) => submitClaim(e, plan)}
                            className="p-3.5 bg-slate-950/90 border border-[#E2C275]/45 space-y-2.5"
                          >
                            <input
                              type="text"
                              value={claimState.note}
                              onChange={(e) =>
                                setClaimState({
                                  ...claimState,
                                  note: e.target.value,
                                  error: '',
                                })
                              }
                              placeholder="Заметка: что именно выполнено по этому плану?"
                              className="w-full px-3 py-2 text-xs bg-slate-900 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500"
                              autoFocus
                            />
                            {claimState.error && (
                              <p className="text-[11px] text-amber-300">{claimState.error}</p>
                            )}
                            <div className="text-[11px] font-mono-tabular text-slate-400">
                              Расчёт: {awardPreview.baseXp} база + {awardPreview.plannerBonusXp} за план (+15%)
                              {awardPreview.streakBonusXp > 0
                                ? ` + ${awardPreview.streakBonusXp} за серию (+${streakBonus.bonusPct}%)`
                                : ''}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min={1}
                                    max={10000}
                                    value={claimState.xp}
                                    onChange={(e) =>
                                      setClaimState({ ...claimState, xp: e.target.value })
                                    }
                                    className="w-20 px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-900 border border-white/15 text-[#F8E7B9]"
                                  />
                                  <span className="text-xs font-mono-tabular text-slate-400">
                                    база XP
                                  </span>
                                </div>
                                <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={claimState.markDone}
                                    onChange={(e) =>
                                      setClaimState({
                                        ...claimState,
                                        markDone: e.target.checked,
                                      })
                                    }
                                    className="accent-[#E2C275]"
                                  />
                                  <span>Завершить план</span>
                                </label>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setClaimState(null)}
                                  className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-white"
                                >
                                  Отмена
                                </button>
                                <button
                                  type="submit"
                                  className="px-3.5 py-1.5 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors font-mono-tabular"
                                >
                                  Начислить {awardPreview.totalXp} XP
                                </button>
                              </div>
                            </div>
                          </form>
                        );
                      })()}
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Right 4 cols: Results Forecast & Path Calculation */}
          <aside className="lg:col-span-4 rpg-panel p-6 rounded-sm space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F8FAFC]">
                Прогноз результатов
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Расчёт роста персонажа и звёзд при выполнении активных планов.
              </p>
            </div>

            <div className="p-4 bg-slate-950/70 border border-white/10 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Активных планов</span>
                <span className="font-mono-tabular text-white font-semibold">
                  {activePlans.length}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Ожидаемый опыт</span>
                <span className="font-mono-tabular text-[#E2C275] font-semibold">
                  +{forecastSummary.pendingXp} XP
                </span>
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-slate-400">Уровень персонажа</span>
                <span className="font-mono-tabular text-slate-100">
                  Ур. {charProgress.level} →{' '}
                  <span className="text-[#F8E7B9] font-semibold">
                    Ур. {forecastSummary.projectedCharLevel}
                  </span>
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Титул после выполнения:{' '}
                <span className="text-slate-200">
                  {getCharacterTitle(forecastSummary.projectedCharLevel)}
                </span>
              </div>
              <div className="text-[11px] text-[#E2C275]/90">
                Системный бонус Планнера: +15% к опыту
                {streakBonus.bonusPct > 0 ? ` · Серия +${streakBonus.bonusPct}%` : ''}
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-3">
              <h3 className="text-xs font-medium text-slate-400">
                Прогноз по целевым звёздам
              </h3>

              {forecastSummary.starForecasts.length === 0 ? (
                <p className="text-xs text-slate-500 leading-relaxed">
                  Привяжите активный план к любой звезде на небе, чтобы видеть расчёт её прохождения.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {forecastSummary.starForecasts.map(({ skill, extraXp, sim }) => {
                    const cat = categoryMap.get(skill.categoryId);
                    return (
                      <button
                        key={skill.id}
                        type="button"
                        onClick={() => onOpenSkillOnSky(skill)}
                        className="w-full p-3 bg-white/[0.025] hover:bg-white/[0.06] border border-white/10 text-left transition-colors"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span style={{ color: cat?.accentColor || '#E2C275' }}>
                            {cat?.name}
                          </span>
                          <span className="font-mono-tabular text-[#E2C275]">
                            +{extraXp} XP
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-white truncate">
                            {skill.title}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </div>
                        <div className="mt-1 font-mono-tabular text-xs text-slate-300">
                          {sim.projectedCompleted ? (
                            <span className="text-[#F8E7B9]">
                              Путь звезды завершится (100%)
                            </span>
                          ) : (
                            <span>
                              Путь: <span className="text-[#F8E7B9]">{sim.projectedPct}%</span> ({sim.projectedXp}/{sim.xpForNext} XP)
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
