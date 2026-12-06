import React, { useMemo, useState } from 'react';
import { ArrowRight, Award, Check, Pencil, Plus, Trash2, Trophy } from 'lucide-react';
import {
  CategoryConfig,
  PersonalAchievement,
  SkillNode,
  SkillPlan,
  XpLogEntry,
} from '../types/rpg';
import {
  evaluateAchievements,
  getActivityStreak,
  getCategoryStats,
  getCharacterLevelProgress,
  getCharacterTitle,
  getStreakMultiplier,
  isSkillCompleted,
} from '../utils/rpgMath';

interface ProgressViewProps {
  characterName: string;
  categories: CategoryConfig[];
  skills: SkillNode[];
  logs: XpLogEntry[];
  plans: SkillPlan[];
  personalAchievements: PersonalAchievement[];
  onUpdateCharacterName: (name: string) => void;
  onOpenCategory: (categoryId: string) => void;
  onAddPersonalAchievement: (item: Omit<PersonalAchievement, 'id'>) => void;
  onDeletePersonalAchievement: (id: string) => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  characterName,
  categories,
  skills,
  logs,
  plans,
  personalAchievements,
  onUpdateCharacterName,
  onOpenCategory,
  onAddPersonalAchievement,
  onDeletePersonalAchievement,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(characterName);

  // Personal achievement form state
  const [showAchForm, setShowAchForm] = useState(false);
  const [achTitle, setAchTitle] = useState('');
  const [achCategoryId, setAchCategoryId] = useState(categories[0]?.id || 'health');
  const [achDesc, setAchDesc] = useState('');
  const [achError, setAchError] = useState('');

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.order - b.order),
    [categories]
  );

  const charProgress = useMemo(
    () => getCharacterLevelProgress(skills, logs),
    [skills, logs]
  );
  const charTitle = getCharacterTitle(charProgress.level);

  const streakInfo = useMemo(() => getActivityStreak(logs), [logs]);
  const streakBonus = useMemo(
    () => getStreakMultiplier(streakInfo.currentStreakDays),
    [streakInfo.currentStreakDays]
  );

  const evaluatedAchievements = useMemo(
    () => evaluateAchievements({ skills, logs, plans, categories }),
    [skills, logs, plans, categories]
  );
  const unlockedAchCount = evaluatedAchievements.filter((a) => a.unlocked).length;

  const categoryStatsList = useMemo(
    () => sortedCategories.map((cat) => getCategoryStats(cat, skills, logs)),
    [sortedCategories, skills, logs]
  );

  const totalUnlocked = skills.filter(
    (s) => isSkillCompleted(s) || s.rank > 0 || s.currentXp > 0
  ).length;
  const totalMastered = skills.filter((s) => isSkillCompleted(s)).length;

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  // Pentagon / N-gon Radar Geometry
  const radarSize = 320;
  const center = radarSize / 2;
  const maxRadius = 104;
  const maxCatLevelScale = Math.max(
    10,
    ...categoryStatsList.map((cs) => cs.level + 2)
  );

  const radarPoints = useMemo(() => {
    const count = categoryStatsList.length || 5;
    return categoryStatsList.map((stat, i) => {
      const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
      const ratio = Math.max(0.14, Math.min(1, stat.level / maxCatLevelScale));
      const r = maxRadius * ratio;
      return {
        stat,
        angle,
        x: center + Math.cos(angle) * r,
        y: center + Math.sin(angle) * r,
        axisX: center + Math.cos(angle) * maxRadius,
        axisY: center + Math.sin(angle) * maxRadius,
        labelX: center + Math.cos(angle) * (maxRadius + 30),
        labelY: center + Math.sin(angle) * (maxRadius + 24),
      };
    });
  }, [categoryStatsList, maxCatLevelScale]);

  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (trimmed) {
      onUpdateCharacterName(trimmed);
    } else {
      setDraftName(characterName);
    }
    setEditingName(false);
  };

  const handleSubmitPersonalAch = (e: React.FormEvent) => {
    e.preventDefault();
    const title = achTitle.trim();
    const desc = achDesc.trim();
    if (!title) {
      setAchError('Укажите название личного достижения.');
      return;
    }
    onAddPersonalAchievement({
      title,
      description: desc || 'Значимая личная победа, зафиксированная на пути развития.',
      categoryId: achCategoryId,
      date: Date.now(),
      xpAwarded: 0,
    });
    setAchTitle('');
    setAchDesc('');
    setAchError('');
    setShowAchForm(false);
  };

  return (
    <div className="h-full overflow-y-auto bg-[#050811]">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        {/* Character Summary Header */}
        <section className="rpg-panel p-6 rounded-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <div className="text-xs text-slate-400">
                <span>Лист персонажа</span>
                <span className="mx-2 text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#E2C275]">{charTitle}</span>
                <span className="mx-2 text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-300">{streakBonus.label}</span>
              </div>

              {editingName ? (
                <form onSubmit={saveName} className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="px-3 py-1.5 text-xl font-display bg-slate-950 border border-[#E2C275]/60 text-white focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="p-2 bg-[#E2C275] text-[#090D16] hover:bg-[#ebd089] transition-colors"
                    aria-label="Сохранить имя"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <div className="mt-1.5 flex items-center gap-3">
                  <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F8FAFC] leading-none">
                    {characterName}
                  </h1>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(characterName);
                      setEditingName(true);
                    }}
                    className="p-1.5 text-slate-500 hover:text-[#E2C275] transition-colors"
                    title="Изменить имя"
                    aria-label="Изменить имя"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="mt-4 w-full max-w-md">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300 font-medium">
                    Уровень {charProgress.level}
                  </span>
                  <span className="font-mono-tabular text-slate-400">
                    {charProgress.currentXpInLevel} / {charProgress.xpForNextLevel} XP до ур.{' '}
                    {charProgress.level + 1}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-900 border border-white/10">
                  <div
                    className="h-full bg-[#E2C275] transition-all duration-300"
                    style={{ width: `${Math.round(charProgress.progressRatio * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Key Metrics including Streak & Achievements */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-5 pt-4 lg:pt-0 border-t lg:border-t-0 border-white/10">
              <div>
                <div className="text-xs text-slate-400">Общий опыт</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[#F8E7B9]">
                  {charProgress.totalXp}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Серия</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-white flex items-center gap-1">
                  <span>{streakInfo.currentStreakDays}</span>
                  <span className="text-xs font-normal text-slate-400">дн.</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Множитель</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[#E2C275]">
                  +{streakBonus.bonusPct}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Открыто звёзд</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-white">
                  {totalUnlocked}
                  <span className="text-sm text-slate-500">/{skills.length}</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Пройдено звёзд</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-white">
                  {totalMastered}
                  <span className="text-sm text-slate-500">/{skills.length}</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Достижения</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-white">
                  {unlockedAchCount + personalAchievements.length}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Main 2-Column Split: Radar Balance + 5 Category Progress */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: 5-Axis Constellation Radar */}
          <section className="lg:col-span-5 rpg-panel p-6 rounded-sm flex flex-col justify-between">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F8FAFC]">
                Баланс созвездий
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Сравнение уровней развития по всем пяти сферам жизни.
              </p>
            </div>

            <div className="my-4 flex items-center justify-center">
              <svg
                viewBox={`0 0 ${radarSize} ${radarSize}`}
                className="w-full max-w-[330px] overflow-visible"
                role="img"
                aria-label="Радар баланса по пяти категориям навыков"
              >
                {/* Concentric Grid Polygons */}
                {[0.25, 0.5, 0.75, 1].map((step) => {
                  const count = radarPoints.length || 5;
                  const pts = Array.from({ length: count })
                    .map((_, i) => {
                      const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
                      const r = maxRadius * step;
                      return `${(center + Math.cos(angle) * r).toFixed(1)},${(
                        center +
                        Math.sin(angle) * r
                      ).toFixed(1)}`;
                    })
                    .join(' ');
                  return (
                    <polygon
                      key={step}
                      points={pts}
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.16)"
                      strokeWidth={1}
                    />
                  );
                })}

                {/* Axis lines */}
                {radarPoints.map((pt) => (
                  <line
                    key={`axis-${pt.stat.category.id}`}
                    x1={center}
                    y1={center}
                    x2={pt.axisX}
                    y2={pt.axisY}
                    stroke="rgba(148, 163, 184, 0.2)"
                    strokeWidth={1}
                  />
                ))}

                {/* Filled Mastery Polygon */}
                <polygon
                  points={radarPoints
                    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                    .join(' ')}
                  fill="rgba(226, 194, 117, 0.2)"
                  stroke="#E2C275"
                  strokeWidth={2}
                />

                {/* Vertex Dots & Labels */}
                {radarPoints.map((pt) => (
                  <g key={`pt-${pt.stat.category.id}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={4}
                      fill={pt.stat.category.accentColor}
                      stroke="#050811"
                      strokeWidth={1.5}
                    />
                    <text
                      x={pt.labelX}
                      y={pt.labelY}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#E2E8F0"
                      style={{ fontSize: '12px', fontWeight: 500 }}
                    >
                      {pt.stat.category.name}
                    </text>
                    <text
                      x={pt.labelX}
                      y={pt.labelY + 14}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={pt.stat.category.accentColor}
                      className="font-mono-tabular"
                      style={{ fontSize: '11px' }}
                    >
                      Ур. {pt.stat.level}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <div className="text-xs text-slate-500 text-center">
              Освоено звёзд полностью: {totalMastered} из {skills.length} · Лучшая серия: {streakInfo.longestStreakDays} дн.
            </div>
          </section>

          {/* Right: 5 Category Mastery Breakdown */}
          <section className="lg:col-span-7 rpg-panel p-6 rounded-sm flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#F8FAFC]">
                  Прогресс по категориям
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Уровень мастерства, освоенные звёзды и накопленный опыт.
                </p>
              </div>
            </div>

            <div className="divide-y divide-white/10 flex-1 flex flex-col justify-between">
              {categoryStatsList.map((stat) => {
                const lvlPct =
                  stat.xpForNextLevel > 0
                    ? Math.min(
                        100,
                        Math.round((stat.currentXpInLevel / stat.xpForNextLevel) * 100)
                      )
                    : 100;
                return (
                  <div
                    key={stat.category.id}
                    className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rotate-45 shrink-0"
                            style={{ backgroundColor: stat.category.accentColor }}
                          />
                          <span className="font-medium text-sm text-white truncate">
                            {stat.category.name}
                          </span>
                          <span className="font-mono-tabular text-xs text-slate-400 shrink-0">
                            Ур. {stat.level}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-xs text-slate-400 shrink-0">
                          {stat.unlockedSkills}/{stat.totalSkills} звёзд · {stat.totalXp} XP
                        </span>
                      </div>

                      <div className="mt-2 h-1.5 w-full bg-slate-900 border border-white/10">
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${lvlPct}%`,
                            backgroundColor: stat.category.accentColor,
                          }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenCategory(stat.category.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-[#E2C275] bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      <span>Созвездие</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>



        {/* Hall of Achievements & Personal Milestones */}
        <section className="rpg-panel p-6 rounded-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F8FAFC] flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[#E2C275]" />
                <span>Зал достижений и личных побед</span>
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Открыто вех пути: {unlockedAchCount} из {evaluatedAchievements.length} · Записано личных достижений: {personalAchievements.length}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAchForm((v) => !v);
                setAchError('');
              }}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Записать личное достижение</span>
            </button>
          </div>

          {showAchForm && (
            <form
              onSubmit={handleSubmitPersonalAch}
              className="p-4 bg-slate-950/80 border border-[#E2C275]/40 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-300 mb-1">
                    Название личной победы или рубежа
                  </label>
                  <input
                    type="text"
                    value={achTitle}
                    onChange={(e) => {
                      setAchTitle(e.target.value);
                      if (achError) setAchError('');
                    }}
                    placeholder="Например: Пробежал первые 10 км или выступил на конференции"
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Созвездие</label>
                  <select
                    value={achCategoryId}
                    onChange={(e) => setAchCategoryId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
                  >
                    {sortedCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Описание (что именно удалось преодолеть)
                </label>
                <input
                  type="text"
                  value={achDesc}
                  onChange={(e) => setAchDesc(e.target.value)}
                  placeholder="Кратко зафиксируйте контекст и важность этого момента..."
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500"
                />
              </div>

              {achError && <p className="text-xs text-amber-300">{achError}</p>}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAchForm(false)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors"
                >
                  Сохранить в зал побед
                </button>
              </div>
            </form>
          )}

          {/* Personal Achievements List */}
          {personalAchievements.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-medium text-slate-400">
                Личные достижения жизни ({personalAchievements.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {personalAchievements.map((item) => {
                  const cat = categoryMap.get(item.categoryId);
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 bg-[#E2C275]/[0.07] border border-[#E2C275]/35 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                          <span style={{ color: cat?.accentColor || '#E2C275' }}>
                            {cat?.name || 'Путь'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {new Date(item.date).toLocaleDateString('ru-RU', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                        <div className="mt-1 font-medium text-sm text-[#F8E7B9] flex items-center gap-1.5">
                          <Award className="w-4 h-4 shrink-0 text-[#E2C275]" />
                          <span>{item.title}</span>
                        </div>
                        {item.description && (
                          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePersonalAchievement(item.id)}
                        className="p-1 text-slate-500 hover:text-rose-300 transition-colors shrink-0"
                        title="Удалить запись"
                        aria-label="Удалить достижение"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 12 System RPG Achievements */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-medium text-slate-400">
              Вехи мастерства ({unlockedAchCount}/{evaluatedAchievements.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {evaluatedAchievements.map((ach) => {
                const pct = Math.round(ach.progressRatio * 100);
                return (
                  <div
                    key={ach.id}
                    className={`p-3.5 border flex flex-col justify-between gap-2.5 ${
                      ach.unlocked
                        ? 'bg-[#E2C275]/[0.08] border-[#E2C275]/45'
                        : 'bg-white/[0.02] border-white/10 opacity-85'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span
                          className={
                            ach.unlocked ? 'text-[#E2C275] font-medium' : 'text-slate-500'
                          }
                        >
                          {ach.tierLabel}
                        </span>
                        <span className="font-mono-tabular text-slate-400">
                          {ach.unlocked ? 'Открыто' : `${ach.current}/${ach.target}`}
                        </span>
                      </div>
                      <div
                        className={`mt-1 text-sm font-medium ${
                          ach.unlocked ? 'text-[#F8E7B9]' : 'text-slate-200'
                        }`}
                      >
                        {ach.title}
                      </div>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        {ach.description}
                      </p>
                    </div>

                    <div className="h-1 w-full bg-slate-900 border border-white/10">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: ach.unlocked ? '#E2C275' : '#64748B',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
