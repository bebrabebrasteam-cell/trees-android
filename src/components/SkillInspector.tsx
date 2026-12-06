import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CalendarPlus,
  Check,
  Flag,
  Lock,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { CategoryConfig, SkillNode, SkillPlan, XpLogEntry } from '../types/rpg';
import {
  EFFORT_TIERS,
  calculateAwardedXp,
  calculateSkillDeletePenalty,
  getActivityStreak,
  getSkillVisualStatus,
  getStatusLabelRu,
  getStreakMultiplier,
  getTierLabelRu,
  getTotalXpInSkill,
  getXpForNextRank,
  isSkillCompleted,
} from '../utils/rpgMath';

interface SkillInspectorProps {
  skill: SkillNode;
  category: CategoryConfig;
  allSkills: SkillNode[];
  logs: XpLogEntry[];
  plans: SkillPlan[];
  characterLevel: number;
  characterTotalXp: number;
  freeUnlockMode: boolean;
  onClose: () => void;
  onSelectSkill: (skillId: string) => void;
  onAddXp: (skillId: string, amount: number, note: string) => void;
  onSetCompletionGoal: (skillId: string, goal: string) => void;
  onCompleteSkillRoute: (skillId: string, finalNote: string) => void;
  onCreatePlanForSkill: (skill: SkillNode) => void;
  onTogglePlanCheckpoint: (planId: string, checkpointId: string) => void;
  onCompletePlanNow: (planId: string, completionNote: string) => void;
  onEditSkill: (skill: SkillNode) => void;
  onDeleteSkill: (skillId: string) => void;
}

export const SkillInspector: React.FC<SkillInspectorProps> = ({
  skill,
  category,
  allSkills,
  logs,
  plans,
  characterLevel,
  characterTotalXp,
  freeUnlockMode,
  onClose,
  onSelectSkill,
  onAddXp,
  onSetCompletionGoal,
  onCompleteSkillRoute,
  onCreatePlanForSkill,
  onTogglePlanCheckpoint,
  onCompletePlanNow,
  onEditSkill,
  onDeleteSkill,
}) => {
  const [customXp, setCustomXp] = useState<string>('55');
  const [selectedTierId, setSelectedTierId] = useState<string>('session');
  const [note, setNote] = useState<string>('');
  const [noteError, setNoteError] = useState<string>('');
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);

  // Finite Route editing & completion
  const [editingGoal, setEditingGoal] = useState<boolean>(false);
  const [goalDraft, setGoalDraft] = useState<string>(skill.completionGoal || '');
  const [goalError, setGoalError] = useState<string>('');
  const [showCompleteRouteForm, setShowCompleteRouteForm] = useState<boolean>(false);
  const [completeNote, setCompleteNote] = useState<string>('');
  const [completeNoteError, setCompleteNoteError] = useState<string>('');

  // Inline plan completion note form
  const [completingPlanId, setCompletingPlanId] = useState<string | null>(null);
  const [planNote, setPlanNote] = useState<string>('');
  const [planNoteError, setPlanNoteError] = useState<string>('');

  const noteInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setGoalDraft(skill.completionGoal || '');
    setEditingGoal(false);
    setGoalError('');
    setShowCompleteRouteForm(false);
    setCompleteNote('');
    setCompleteNoteError('');
    setCompletingPlanId(null);
    setPlanNote('');
    setPlanNoteError('');
    setConfirmDelete(false);
  }, [skill.id, skill.completionGoal]);

  const status = getSkillVisualStatus(skill, allSkills, freeUnlockMode);
  const completed = isSkillCompleted(skill);
  const hasGoal = skill.completionGoal.trim().length > 0;
  const xpNeeded = getXpForNextRank(skill) || skill.xpPerRank;
  const totalSkillXp = getTotalXpInSkill(skill);
  const streakInfo = getActivityStreak(logs);
  const streakBonus = getStreakMultiplier(streakInfo.currentStreakDays);
  const parsedBaseXp = Math.max(1, parseInt(customXp, 10) || 0);
  const previewAward = calculateAwardedXp({
    baseXp: parsedBaseXp,
    streakDays: streakInfo.currentStreakDays,
  });
  const progressPct = completed
    ? 100
    : xpNeeded > 0
      ? Math.min(100, Math.round((skill.currentXp / xpNeeded) * 100))
      : 0;
  const minRouteXp = Math.round(xpNeeded * 0.8);
  const canCompleteRouteNow = skill.currentXp >= minRouteXp;

  const attachedPlans = plans.filter(
    (p) => p.targetSkillId === skill.id && p.status === 'active'
  );

  const skillMap = new Map(allSkills.map((s) => [s.id, s]));
  const parents = skill.parentIds
    .map((pid) => skillMap.get(pid))
    .filter((p): p is SkillNode => Boolean(p));
  const children = allSkills.filter((s) => s.parentIds.includes(skill.id));

  const deletePenalty = calculateSkillDeletePenalty(
    skill,
    characterLevel,
    characterTotalXp
  );

  const recentSkillLogs = logs
    .filter((l) => l.skillId === skill.id && l.amount > 0)
    .slice(0, 3);

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = goalDraft.trim();
    if (!trimmed) {
      setGoalError('Укажите конечный маршрут — конкретный итог этой звезды.');
      return;
    }
    setGoalError('');
    onSetCompletionGoal(skill.id, trimmed);
    setEditingGoal(false);
  };

  const handleCompleteRouteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = completeNote.trim();
    if (!trimmed) {
      setCompleteNoteError('Опишите финальный результат прохождения маршрута.');
      return;
    }
    setCompleteNoteError('');
    onCompleteSkillRoute(skill.id, trimmed);
    setShowCompleteRouteForm(false);
    setCompleteNote('');
  };

  const handleGrantXp = (amount: number) => {
    if (amount <= 0 || Number.isNaN(amount)) return;
    const trimmedNote = note.trim();
    if (!trimmedNote) {
      setNoteError('Опишите, что именно сделано — это важный этап формирования опыта.');
      noteInputRef.current?.focus();
      return;
    }
    setNoteError('');
    onAddXp(skill.id, Math.round(amount), trimmedNote);
    setNote('');
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(customXp, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      handleGrantXp(Math.min(2000, parsed));
    }
  };

  return (
    <aside
      aria-label={`Инспектор звезды: ${skill.title}`}
      className="rpg-panel w-full md:w-[400px] h-full flex flex-col border-l border-[#E2C275]/25 overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 pt-5 pb-4 border-b border-white/10">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              <span style={{ color: category.accentColor }}>{category.name}</span>
              <span aria-hidden="true">·</span>
              <span>{getTierLabelRu(skill.tier)}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  status === 'mastered'
                    ? 'text-[#E2C275]'
                    : status === 'locked'
                      ? 'text-slate-500'
                      : 'text-slate-200'
                }
              >
                {getStatusLabelRu(status)}
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-3xl font-semibold text-[#F8FAFC] leading-tight">
              {skill.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/5 transition-colors shrink-0"
            aria-label="Закрыть панель звезды"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Finite Path Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-400">
              {completed ? 'Конечный маршрут пройден' : 'Прогресс маршрута звезды'}
            </span>
            <span className="font-mono-tabular text-slate-200">
              {completed
                ? `${totalSkillXp} XP всего`
                : `${skill.currentXp} / ${xpNeeded} XP (${progressPct}%)`}
            </span>
          </div>
          <div className="h-2 w-full bg-slate-900/90 border border-white/10 overflow-hidden">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${progressPct}%`,
                backgroundColor: completed ? '#E2C275' : category.accentColor,
              }}
            />
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Description */}
        <div>
          <h3 className="text-xs font-medium text-slate-400 mb-1.5">Описание звезды</h3>
          <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
            {skill.description || 'Описание ещё не добавлено.'}
          </p>
        </div>

        {/* Mandatory Finite Route Section */}
        <div className="pt-4 border-t border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-[#E2C275]" />
              <span>Конечный маршрут звезды</span>
            </h3>
            {hasGoal && !editingGoal && (
              <button
                type="button"
                onClick={() => {
                  setGoalDraft(skill.completionGoal);
                  setEditingGoal(true);
                }}
                className="text-[11px] text-slate-400 hover:text-[#E2C275] transition-colors"
              >
                Изменить
              </button>
            )}
          </div>

          {!hasGoal || editingGoal ? (
            <form
              onSubmit={handleSaveGoal}
              className="p-3 bg-slate-950/85 border border-amber-400/45 space-y-2"
            >
              <p className="text-[11px] text-amber-200/90 leading-snug">
                Назначьте конечный маршрут этой звезды: пока он не определён и не пройден, путь к следующим звёздам остаётся закрытым. Выберите самостоятельную цель осознанно и без спешки — подумайте, какой именно рубеж достойно закрепит все прежние заслуги и станет плодородной почвой для восхождения новой звезды.
              </p>
              <textarea
                rows={2}
                value={goalDraft}
                onChange={(e) => {
                  setGoalDraft(e.target.value);
                  if (goalError) setGoalError('');
                }}
                placeholder="Что конкретно означает завершение этой звезды?"
                className="w-full px-3 py-2 text-xs bg-slate-900 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500 resize-y"
              />
              {goalError && <p className="text-[11px] text-rose-300">{goalError}</p>}
              <div className="flex items-center justify-end gap-2">
                {editingGoal && (
                  <button
                    type="button"
                    onClick={() => setEditingGoal(false)}
                    className="px-2.5 py-1 text-xs text-slate-400 hover:text-white"
                  >
                    Отмена
                  </button>
                )}
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors"
                >
                  Назначить маршрут
                </button>
              </div>
            </form>
          ) : (
            <div className="p-3 bg-slate-950/70 border border-white/10 space-y-2.5">
              <p className="text-xs text-slate-100 leading-relaxed">{skill.completionGoal}</p>
              {!completed && status !== 'locked' && (
                <>
                  {!canCompleteRouteNow ? (
                    <div className="pt-2 border-t border-white/10 text-[11px] text-slate-400 leading-snug">
                      Завершение маршрута откроется после накопления <span className="font-mono-tabular text-slate-200">80%</span> опыта звезды ({skill.currentXp}/{minRouteXp} XP).
                    </div>
                  ) : !showCompleteRouteForm ? (
                    <button
                      type="button"
                      onClick={() => setShowCompleteRouteForm(true)}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#E2C275]/15 hover:bg-[#E2C275]/25 border border-[#E2C275]/45 text-[#F8E7B9] transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Завершить конечный маршрут</span>
                    </button>
                  ) : (
                    <form
                      onSubmit={handleCompleteRouteSubmit}
                      className="pt-2 border-t border-white/10 space-y-2"
                    >
                      <input
                        type="text"
                        required
                        value={completeNote}
                        onChange={(e) => {
                          setCompleteNote(e.target.value);
                          if (completeNoteError) setCompleteNoteError('');
                        }}
                        placeholder="Опишите итог завершения маршрута..."
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-900 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
                        autoFocus
                      />
                      {completeNoteError && (
                        <p className="text-[11px] text-amber-300">{completeNoteError}</p>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowCompleteRouteForm(false)}
                          className="px-2 py-1 text-xs text-slate-400 hover:text-white"
                        >
                          Отмена
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors"
                        >
                          Подтвердить завершение
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
              {completed && (
                <div className="text-[11px] text-[#E2C275] font-medium">
                  Маршрут завершён — путь к следующим звёздам открыт
                </div>
              )}
            </div>
          )}
        </div>

        {/* Linked Planner Plans & Tasks */}
        <div className="pt-4 border-t border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-slate-400">
              Планы и задачи Планнера ({attachedPlans.length})
            </h3>
            <button
              type="button"
              onClick={() => onCreatePlanForSkill(skill)}
              className="flex items-center gap-1 text-[11px] font-medium text-[#E2C275] hover:text-[#f8e7b9] transition-colors"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Создать план</span>
            </button>
          </div>

          {attachedPlans.length === 0 ? (
            <p className="text-xs text-slate-500">
              Привяжите план к этой звезде, чтобы видеть задачи при наведении и получать опыт сразу по их выполнении.
            </p>
          ) : (
            <div className="space-y-2">
              {attachedPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="p-3 bg-white/[0.03] border border-white/10 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-white">{plan.title}</span>
                    <span className="font-mono-tabular text-[11px] text-[#E2C275] shrink-0">
                      +{plan.plannedXp} XP
                    </span>
                  </div>

                  {plan.planType === 'quantity' && (
                    <div className="text-[11px] font-mono-tabular text-slate-300">
                      Прогресс: {plan.currentValue} / {plan.targetValue} {plan.unit}
                    </div>
                  )}

                  {plan.planType === 'timer' && (
                    <div className="text-[11px] text-slate-300">
                      {plan.timerMinutes > 0
                        ? `Таймер на скорость: ${plan.timerMinutes} мин`
                        : 'Секундомер на рекорд'}
                    </div>
                  )}

                  {plan.planType === 'milestone' && plan.checkpoints.length > 0 && (
                    <div className="space-y-1">
                      {plan.checkpoints.map((cp) => (
                        <label
                          key={cp.id}
                          className="flex items-center gap-2 text-[11px] cursor-pointer text-slate-200 hover:text-white"
                        >
                          <input
                            type="checkbox"
                            checked={cp.done}
                            onChange={() => onTogglePlanCheckpoint(plan.id, cp.id)}
                            className="accent-[#E2C275] w-3 h-3 shrink-0"
                          />
                          <span className={cp.done ? 'line-through text-slate-500' : ''}>
                            {cp.label}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}

                  {completingPlanId === plan.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = planNote.trim();
                        if (!trimmed) {
                          setPlanNoteError('Кратко опишите итог выполнения плана.');
                          return;
                        }
                        onCompletePlanNow(plan.id, trimmed);
                        setCompletingPlanId(null);
                        setPlanNote('');
                        setPlanNoteError('');
                      }}
                      className="pt-2 border-t border-white/10 space-y-2"
                    >
                      <input
                        type="text"
                        required
                        value={planNote}
                        onChange={(e) => {
                          setPlanNote(e.target.value);
                          if (planNoteError) setPlanNoteError('');
                        }}
                        placeholder="Что именно сделано по плану?"
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-900 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
                        autoFocus
                      />
                      {planNoteError && (
                        <p className="text-[11px] text-amber-300">{planNoteError}</p>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCompletingPlanId(null);
                            setPlanNoteError('');
                          }}
                          className="px-2 py-1 text-[11px] text-slate-400 hover:text-white"
                        >
                          Отмена
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 text-[11px] font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors"
                        >
                          Подтвердить (+XP)
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCompletingPlanId(plan.id);
                        setPlanNote('');
                        setPlanNoteError('');
                      }}
                      className="w-full flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[#E2C275]/15 hover:bg-[#E2C275]/25 border border-[#E2C275]/45 text-[#F8E7B9] transition-colors"
                    >
                      <Check className="w-3 h-3" />
                      <span>Выполнить план (+XP)</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* XP Grant Controls */}
        <div className="pt-4 border-t border-white/10">
          <h3 className="text-xs font-medium text-slate-400 mb-3">
            Прокачка через опыт
          </h3>

          {status === 'locked' ? (
            <div className="p-3.5 bg-slate-900/70 border border-slate-700/60 text-xs text-slate-300 space-y-2">
              <div className="flex items-center gap-2 text-slate-200 font-medium">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Путь к звезде закрыт</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Чтобы открыть эту звезду, назначьте конечный маршрут родительской звезды и полностью завершите его.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Streak & Multiplier Banner */}
              <div className="px-3 py-2 bg-slate-950/70 border border-white/10 flex items-center justify-between text-[11px]">
                <span className="text-slate-300">
                  Серия активности:{' '}
                  <span className="font-mono-tabular text-white font-medium">
                    {streakInfo.currentStreakDays} дн.
                  </span>
                </span>
                <span className="font-mono-tabular text-[#E2C275]">
                  {streakBonus.bonusPct > 0
                    ? `Бонус +${streakBonus.bonusPct}%`
                    : 'На 3-й день +10%'}
                </span>
              </div>

              {/* 4 Real-Life Effort Tiers */}
              <div className="grid grid-cols-2 gap-2">
                {EFFORT_TIERS.map((tier) => {
                  const isSelected = selectedTierId === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => {
                        setSelectedTierId(tier.id);
                        setCustomXp(String(tier.baseXp));
                      }}
                      className={`px-2.5 py-2 border transition-colors text-left ${
                        isSelected
                          ? 'bg-[#E2C275]/15 border-[#E2C275]/60'
                          : 'bg-white/5 hover:bg-white/10 border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-medium text-white">
                          {tier.label}
                        </span>
                        <span className="font-mono-tabular text-xs font-semibold text-[#F8E7B9]">
                          +{tier.baseXp}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                        {tier.hint}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom XP + Note Form */}
              <form onSubmit={handleCustomSubmit} className="space-y-2.5">
                <div>
                  <input
                    ref={noteInputRef}
                    type="text"
                    required
                    value={note}
                    onChange={(e) => {
                      setNote(e.target.value);
                      if (noteError && e.target.value.trim()) {
                        setNoteError('');
                      }
                    }}
                    placeholder="Заметка: что именно сделано?"
                    className={`w-full px-3 py-2 text-xs bg-slate-950/80 border focus:outline-none text-slate-100 placeholder:text-slate-500 ${
                      noteError
                        ? 'border-amber-400/80 focus:border-amber-300'
                        : 'border-white/15 focus:border-[#E2C275]/70'
                    }`}
                  />
                  {noteError && (
                    <p className="mt-1.5 text-[11px] text-amber-300/95 leading-snug">
                      {noteError}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative w-28 shrink-0">
                    <input
                      type="number"
                      min={1}
                      max={2000}
                      value={customXp}
                      onChange={(e) => {
                        setSelectedTierId('custom');
                        setCustomXp(e.target.value);
                      }}
                      className="w-full px-3 py-2 pr-9 text-xs font-mono-tabular bg-slate-950/80 border border-white/15 focus:border-[#E2C275]/70 focus:outline-none text-slate-100"
                      aria-label="Базовое количество опыта (до 2000)"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono-tabular text-slate-500">
                      XP
                    </span>
                  </div>
                  <button
                    type="submit"
                    className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors whitespace-nowrap shrink-0 font-mono-tabular"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Начислить {previewAward.totalXp} XP</span>
                  </button>
                </div>
                {previewAward.streakBonusXp > 0 && (
                  <p className="text-[11px] font-mono-tabular text-slate-400">
                    Расчёт: {previewAward.baseXp} база + {previewAward.streakBonusXp} за серию
                  </p>
                )}
              </form>

              {completed && (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Конечный маршрут этой звезды пройден, но дополнительный опыт продолжает повышать уровень категории и персонажа.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Constellation Connections */}
        {(parents.length > 0 || children.length > 0) && (
          <div className="pt-4 border-t border-white/10 space-y-3">
            {parents.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-slate-400 mb-2">
                  Предыдущие звёзды пути ({parents.length})
                </h3>
                <div className="space-y-1.5">
                  {parents.map((p) => {
                    const pReady = isSkillCompleted(p) && p.completionGoal.trim().length > 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectSkill(p.id)}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 transition-colors text-left"
                      >
                        <span className="flex items-center gap-2 text-slate-200 truncate">
                          {pReady ? (
                            <Check className="w-3.5 h-3.5 text-[#E2C275] shrink-0" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          )}
                          <span className="truncate">{p.title}</span>
                        </span>
                        <span className="text-[11px] text-slate-400 ml-2 shrink-0">
                          {pReady ? 'Пройдена' : 'Не завершена'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {children.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-slate-400 mb-2">
                  Открывает путь к ({children.length})
                </h3>
                <div className="space-y-1.5">
                  {children.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectSkill(c.id)}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 transition-colors text-left"
                    >
                      <span className="text-slate-200 truncate">{c.title}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-2" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Recent Skill Logs */}
        {recentSkillLogs.length > 0 && (
          <div className="pt-4 border-t border-white/10">
            <h3 className="text-xs font-medium text-slate-400 mb-2">
              Недавние записи
            </h3>
            <div className="space-y-2">
              {recentSkillLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="text-xs py-1.5 border-b border-white/5 last:border-b-0"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-[#E2C275]">
                      +{entry.amount} XP
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono-tabular">
                      {new Date(entry.timestamp).toLocaleDateString('ru-RU', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  </div>
                  {entry.note && (
                    <p className="mt-0.5 text-slate-300 leading-snug">{entry.note}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-5 py-3.5 border-t border-white/10 bg-[#070B16]">
        {!confirmDelete ? (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onEditSkill(skill)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Редактировать</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-300 hover:text-rose-200 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Удалить</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-rose-200">
                Удалить навык?
              </div>
              <div className="font-mono-tabular text-[11px] text-rose-300">
                {deletePenalty.appliedPenalty > 0
                  ? `Штраф: −${deletePenalty.appliedPenalty} XP`
                  : 'Штраф: 0 XP (опыт на нуле)'}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onDeleteSkill(skill.id)}
                className="px-3 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
              >
                Подтвердить
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-2 text-xs text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Отмена
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
