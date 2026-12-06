import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  CategoryConfig,
  PlanCheckpoint,
  PlanHorizon,
  PlanType,
  SkillNode,
  SkillPlan,
} from '../types/rpg';
import { isSkillAvailable, isSkillCompleted, simulateSkillGain } from '../utils/rpgMath';

export interface PlanFormPayload {
  id?: string;
  title: string;
  categoryId: string;
  targetSkillId: string | null;
  planType: PlanType;
  horizon: PlanHorizon;
  customDays: number;
  targetValue: number;
  unit: string;
  timerMinutes: number;
  checkpoints: PlanCheckpoint[];
  expectedOutcome: string;
  plannedXp: number;
}

interface PlanModalProps {
  isOpen: boolean;
  categories: CategoryConfig[];
  skills: SkillNode[];
  freeUnlockMode: boolean;
  editingPlan: SkillPlan | null;
  initialCategoryId?: string;
  initialSkillId?: string | null;
  onClose: () => void;
  onSave: (payload: PlanFormPayload) => void;
}

export const PlanModal: React.FC<PlanModalProps> = ({
  isOpen,
  categories,
  skills,
  freeUnlockMode,
  editingPlan,
  initialCategoryId,
  initialSkillId,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('health');
  const [targetSkillId, setTargetSkillId] = useState<string | null>(null);
  const [planType, setPlanType] = useState<PlanType>('quantity');
  const [horizon, setHorizon] = useState<PlanHorizon>('week');
  const [customDays, setCustomDays] = useState(14);
  const [targetValue, setTargetValue] = useState(1000);
  const [unit, setUnit] = useState('отжиманий');
  const [timerMinutes, setTimerMinutes] = useState(45);
  const [checkpoints, setCheckpoints] = useState<PlanCheckpoint[]>([
    { id: 'cp-1', label: 'Ежедневная короткая практика 10 минут', done: false },
    { id: 'cp-2', label: 'Фиксировать триггеры и состояние вечером', done: false },
  ]);
  const [newCheckpointLabel, setNewCheckpointLabel] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [plannedXp, setPlannedXp] = useState(300);
  const [error, setError] = useState('');

  const categorySkills = useMemo(
    () => skills.filter((s) => s.categoryId === categoryId),
    [skills, categoryId]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingPlan) {
      setTitle(editingPlan.title);
      setCategoryId(editingPlan.categoryId);
      setTargetSkillId(editingPlan.targetSkillId);
      setPlanType(editingPlan.planType);
      setHorizon(editingPlan.horizon);
      const days = Math.max(
        1,
        Math.round((editingPlan.endDate - editingPlan.startDate) / 86400000)
      );
      setCustomDays(days);
      setTargetValue(editingPlan.targetValue);
      setUnit(editingPlan.unit);
      setTimerMinutes(editingPlan.timerMinutes);
      setCheckpoints(editingPlan.checkpoints);
      setExpectedOutcome(editingPlan.expectedOutcome);
      setPlannedXp(editingPlan.plannedXp);
    } else {
      const defaultCat = initialCategoryId || categories[0]?.id || 'health';
      const catStars = skills.filter((s) => s.categoryId === defaultCat);
      const firstOpenStar =
        catStars.find(
          (s) => isSkillAvailable(s, skills, freeUnlockMode) && !isSkillCompleted(s)
        ) ||
        catStars.find((s) => isSkillAvailable(s, skills, freeUnlockMode)) ||
        null;
      setTitle('');
      setCategoryId(defaultCat);
      setTargetSkillId(initialSkillId ?? firstOpenStar?.id ?? null);
      setPlanType('quantity');
      setHorizon('week');
      setCustomDays(14);
      setTargetValue(1000);
      setUnit('повторений');
      setTimerMinutes(45);
      setCheckpoints([
        { id: `cp-${Date.now()}-1`, label: 'Первый контрольный шаг', done: false },
        { id: `cp-${Date.now()}-2`, label: 'Закрепление результата', done: false },
      ]);
      setExpectedOutcome('');
      setPlannedXp(300);
    }
  }, [isOpen, editingPlan, initialCategoryId, initialSkillId, categories, skills, freeUnlockMode]);

  const handleCategoryChange = (nextCat: string) => {
    setCategoryId(nextCat);
    const catStars = skills.filter((s) => s.categoryId === nextCat);
    const firstOpenStar =
      catStars.find(
        (s) => isSkillAvailable(s, skills, freeUnlockMode) && !isSkillCompleted(s)
      ) ||
      catStars.find((s) => isSkillAvailable(s, skills, freeUnlockMode)) ||
      null;
    setTargetSkillId(firstOpenStar?.id || null);
  };

  const applyPreset = (preset: 'pushups' | 'sprint' | 'calm') => {
    if (preset === 'pushups') {
      const cat = categories.find((c) => c.id === 'health')?.id || categories[0]?.id || 'health';
      const target =
        skills.find((s) => s.categoryId === cat && s.id === 'hl-strength') ||
        skills.find((s) => s.categoryId === cat) ||
        null;
      setCategoryId(cat);
      setTargetSkillId(target?.id || null);
      setTitle('1000 отжиманий за неделю');
      setPlanType('quantity');
      setHorizon('week');
      setTargetValue(1000);
      setUnit('отжиманий');
      setExpectedOutcome(
        'Укреплю плечевой пояс и выносливость, начну стабильно делать утренние подходы (~143/день).'
      );
      setPlannedXp(450);
    } else if (preset === 'sprint') {
      const cat = categories.find((c) => c.id === 'career')?.id || categories[0]?.id || 'career';
      const target = skills.find((s) => s.categoryId === cat) || null;
      setCategoryId(cat);
      setTargetSkillId(target?.id || null);
      setTitle('Выполнить ключевую задачу на скорость');
      setPlanType('timer');
      setHorizon('week');
      setTimerMinutes(45);
      setExpectedOutcome(
        'Закрою сложный рабочий этап без отвлечений быстрее контрольного времени 45 минут.'
      );
      setPlannedXp(180);
    } else {
      const cat = categories.find((c) => c.id === 'character')?.id || categories[0]?.id || 'character';
      const target =
        skills.find((s) => s.categoryId === cat && s.id === 'ch-stoic') ||
        skills.find((s) => s.categoryId === cat) ||
        null;
      setCategoryId(cat);
      setTargetSkillId(target?.id || null);
      setTitle('Через месяц снизить уровень тревоги');
      setPlanType('milestone');
      setHorizon('month');
      setCheckpoints([
        { id: `cp-${Date.now()}-1`, label: '10 минут дыхательной практики каждое утро', done: false },
        { id: `cp-${Date.now()}-2`, label: 'Выписывать тревожные мысли перед сном 14 дней', done: false },
        { id: `cp-${Date.now()}-3`, label: 'Провести 3 спокойных решения в стрессовой ситуации', done: false },
      ]);
      setExpectedOutcome(
        'Научусь быстрее замечать напряжение, возвращать спокойный фокус и уверенно действовать под давлением.'
      );
      setPlannedXp(750);
    }
  };

  const selectedSkill = useMemo(
    () => skills.find((s) => s.id === targetSkillId) || null,
    [skills, targetSkillId]
  );

  const horizonDays = horizon === 'week' ? 7 : horizon === 'month' ? 30 : Math.max(1, customDays);
  const dailyPace =
    planType === 'quantity' && targetValue > 0
      ? Math.ceil(targetValue / horizonDays)
      : 0;

  const forecast = useMemo(() => {
    if (!selectedSkill) return null;
    return simulateSkillGain(selectedSkill, plannedXp);
  }, [selectedSkill, plannedXp]);

  if (!isOpen) return null;

  const handleAddCheckpoint = () => {
    const trimmed = newCheckpointLabel.trim();
    if (!trimmed) return;
    setCheckpoints((prev) => [
      ...prev,
      { id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, label: trimmed, done: false },
    ]);
    setNewCheckpointLabel('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Укажите название плана.');
      return;
    }
    if (planType === 'quantity' && targetValue <= 0) {
      setError('Укажите целевое количество больше 0.');
      return;
    }

    onSave({
      id: editingPlan?.id,
      title: title.trim(),
      categoryId,
      targetSkillId,
      planType,
      horizon,
      customDays: horizonDays,
      targetValue: Math.max(1, Number(targetValue) || 1),
      unit: unit.trim() || 'ед.',
      timerMinutes: Math.max(0, Number(timerMinutes) || 0),
      checkpoints,
      expectedOutcome: expectedOutcome.trim(),
      plannedXp: Math.max(10, Number(plannedXp) || 100),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-modal-title"
    >
      <div className="rpg-panel w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden rounded-sm">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h2 id="plan-modal-title" className="font-display text-2xl font-semibold text-[#F8FAFC]">
            {editingPlan ? 'Редактировать план' : 'Новый план к звезде'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white transition-colors"
            aria-label="Закрыть окно"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {!editingPlan && (
            <div>
              <div className="text-xs text-slate-400 mb-2">Быстрые примеры планов</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyPreset('pushups')}
                  className="px-3 py-1.5 text-xs bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 transition-colors"
                >
                  1000 отжиманий за неделю
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('sprint')}
                  className="px-3 py-1.5 text-xs bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 transition-colors"
                >
                  Задача на скорость с таймером
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('calm')}
                  className="px-3 py-1.5 text-xs bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 transition-colors"
                >
                  Снизить тревогу за месяц
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 text-xs bg-rose-950/60 border border-rose-500/40 text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Название цели или плана
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Сделать 1000 отжиманий за неделю"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Созвездие (категория)
              </label>
              <select
                value={categoryId}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-slate-950/90 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Целевая звезда (куда пойдёт опыт)
              </label>
              <select
                value={targetSkillId || ''}
                onChange={(e) => setTargetSkillId(e.target.value || null)}
                className="w-full px-3 py-2.5 text-sm bg-slate-950/90 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
              >
                <option value="">Без привязки к конкретной звезде</option>
                {categorySkills.map((sk) => {
                  const needed = sk.xpPerRank || 400;
                  const done = isSkillCompleted(sk);
                  const available = isSkillAvailable(sk, skills, freeUnlockMode);
                  const pct = done
                    ? 100
                    : Math.min(100, Math.round((sk.currentXp / needed) * 100));
                  return (
                    <option
                      key={sk.id}
                      value={sk.id}
                      disabled={!available && sk.id !== targetSkillId}
                    >
                      {!available
                        ? `${sk.title} (путь закрыт)`
                        : `${sk.title} (${done ? 'пройдена' : `${pct}%`})`}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Plan Type & Horizon */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Формат выполнения
              </label>
              <select
                value={planType}
                onChange={(e) => setPlanType(e.target.value as PlanType)}
                className="w-full px-3 py-2.5 text-sm bg-slate-950/90 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
              >
                <option value="quantity">Количественная цель (объём)</option>
                <option value="timer">Скорость и таймер (спринт)</option>
                <option value="milestone">Этапы и состояние (привычка)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Горизонт / Срок плана
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={horizon}
                  onChange={(e) => setHorizon(e.target.value as PlanHorizon)}
                  className="flex-1 px-3 py-2.5 text-sm bg-slate-950/90 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
                >
                  <option value="week">Неделя вперёд (7 дн.)</option>
                  <option value="month">Месяц (30 дн.)</option>
                  <option value="custom">Свой срок (дней)</option>
                </select>
                {horizon === 'custom' && (
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={customDays}
                    onChange={(e) => setCustomDays(Number(e.target.value))}
                    className="w-20 px-2.5 py-2.5 text-sm font-mono-tabular bg-slate-950/90 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
                    aria-label="Количество дней"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Type-specific Config */}
          {planType === 'quantity' && (
            <div className="p-4 bg-white/[0.025] border border-white/10 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Целевой объём
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={targetValue}
                    onChange={(e) => setTargetValue(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono-tabular bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Единица измерения
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="отжиманий, страниц, км"
                    className="w-full px-3 py-2 text-sm bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
                  />
                </div>
              </div>
              <div className="text-xs text-slate-300 font-mono-tabular">
                Расчётный темп: ~{dailyPace} {unit} в день на {horizonDays} дн.
              </div>
            </div>
          )}

          {planType === 'timer' && (
            <div className="p-4 bg-white/[0.025] border border-white/10 space-y-2">
              <label className="block text-xs text-slate-300">
                Контрольное время таймера (в минутах, 0 — режим секундомера на рекорд)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={timerMinutes}
                  onChange={(e) => setTimerMinutes(Number(e.target.value))}
                  className="w-32 px-3 py-2 text-sm font-mono-tabular bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
                />
                <span className="text-xs text-slate-400">
                  {timerMinutes > 0
                    ? `Обратный отсчёт ${timerMinutes} мин с фиксацией фактического времени`
                    : 'Секундомер для измерения максимально быстрого выполнения'}
                </span>
              </div>
            </div>
          )}

          {planType === 'milestone' && (
            <div className="p-4 bg-white/[0.025] border border-white/10 space-y-2.5">
              <div className="text-xs font-medium text-slate-300">
                Контрольные шаги и ориентиры
              </div>
              <div className="space-y-1.5">
                {checkpoints.map((cp) => (
                  <div
                    key={cp.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-950/70 border border-white/10 text-xs text-slate-200"
                  >
                    <span className="truncate">{cp.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCheckpoints((prev) => prev.filter((item) => item.id !== cp.id))
                      }
                      className="text-slate-500 hover:text-rose-300 transition-colors shrink-0"
                      aria-label="Удалить этап"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCheckpointLabel}
                  onChange={(e) => setNewCheckpointLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCheckpoint();
                    }
                  }}
                  placeholder="Добавить шаг или привычку..."
                  className="flex-1 px-3 py-1.5 text-xs bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
                />
                <button
                  type="button"
                  onClick={handleAddCheckpoint}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Добавить</span>
                </button>
              </div>
            </div>
          )}

          {/* Expected Result & XP Forecast */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Представление результата (что изменится после выполнения)
            </label>
            <textarea
              rows={2}
              value={expectedOutcome}
              onChange={(e) => setExpectedOutcome(e.target.value)}
              placeholder="Опишите ожидаемый эффект и как вы поймёте, что план сработал..."
              className="w-full px-3.5 py-2 text-sm bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500 resize-y"
            />
          </div>

          <div className="p-4 bg-slate-950/70 border border-[#E2C275]/25 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-slate-300">
                  Базовая награда опыта (XP)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const rate =
                      planType === 'timer' ? 24 : planType === 'milestone' ? 25 : 40;
                    const suggested = Math.max(
                      120,
                      Math.round((horizonDays * rate) / 10) * 10
                    );
                    setPlannedXp(suggested);
                  }}
                  className="text-[11px] text-[#E2C275] hover:underline"
                >
                  По сроку (~{Math.max(120, Math.round((horizonDays * (planType === 'timer' ? 24 : planType === 'milestone' ? 25 : 40)) / 10) * 10)} XP)
                </button>
              </div>
              <input
                type="number"
                min={10}
                max={10000}
                step={10}
                value={plannedXp}
                onChange={(e) => setPlannedXp(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-slate-900 border border-white/15 focus:border-[#E2C275] focus:outline-none text-[#F8E7B9]"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                При зачислении из Планнера добавляется +15% и бонус активной серии.
              </p>
            </div>

            <div className="text-xs space-y-1">
              <div className="text-slate-400">Прогноз для выбранной звезды</div>
              {selectedSkill && forecast ? (
                <>
                  <div className="text-slate-100 font-medium">{selectedSkill.title}</div>
                  <div className="font-mono-tabular text-[#E2C275]">
                    {forecast.projectedCompleted
                      ? selectedSkill.completionGoal.trim()
                        ? 'Путь звезды будет завершён (100%)'
                        : 'Опыт пути 100% (останется задать маршрут)'
                      : `Путь: ${forecast.projectedXp} / ${forecast.xpForNext} XP (${forecast.projectedPct}%)`}
                  </div>
                </>
              ) : (
                <div className="text-slate-500">
                  Выберите звезду, чтобы увидеть прогноз её прохождения.
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors"
            >
              {editingPlan ? 'Сохранить план' : 'Создать план'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
