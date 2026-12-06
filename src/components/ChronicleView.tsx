import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CategoryConfig, RpgState, XpLogEntry } from '../types/rpg';
import { getActivityStreak, getStreakMultiplier } from '../utils/rpgMath';

interface ChronicleViewProps {
  categories: CategoryConfig[];
  logs: XpLogEntry[];
  soundEnabled: boolean;
  freeUnlockMode: boolean;
  fullState: RpgState;
  onToggleSound: () => void;
  onToggleFreeUnlock: () => void;
  onDeleteLogEntry: (logId: string) => void;
  onImportState: (state: RpgState) => void;
  onResetToDefaults: () => void;
  onClearAllSkills: () => void;
}

export const ChronicleView: React.FC<ChronicleViewProps> = ({
  categories,
  logs,
  soundEnabled,
  freeUnlockMode,
  fullState,
  onToggleSound,
  onToggleFreeUnlock,
  onDeleteLogEntry,
  onImportState,
  onResetToDefaults,
  onClearAllSkills,
}) => {
  const [filterCat, setFilterCat] = useState<string>('all');
  const [confirmAction, setConfirmAction] = useState<'reset' | 'clear' | null>(null);
  const [importFeedback, setImportFeedback] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const filteredLogs = useMemo(() => {
    if (filterCat === 'all') return logs;
    return logs.filter((l) => l.categoryId === filterCat);
  }, [logs, filterCat]);

  const streakInfo = useMemo(() => getActivityStreak(logs), [logs]);
  const streakBonus = useMemo(
    () => getStreakMultiplier(streakInfo.currentStreakDays),
    [streakInfo.currentStreakDays]
  );

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(fullState, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skyrim-skills-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as RpgState;
        if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.skills)) {
          setImportFeedback('Файл не соответствует формату сохранения.');
          return;
        }
        onImportState(parsed);
        setImportFeedback('Сохранение успешно загружено.');
      } catch {
        setImportFeedback('Не удалось прочитать JSON-файл.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="h-full overflow-y-auto bg-[#050811]">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Activity Chronicle */}
        <section className="lg:col-span-8 rpg-panel p-6 rounded-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <h1 className="font-display text-3xl font-semibold text-[#F8FAFC]">
                Хроника опыта
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                История всех начислений опыта, тренировок и завершённых маршрутов звёзд.
              </p>
            </div>
            <div className="font-mono-tabular text-xs text-slate-400 shrink-0 text-left sm:text-right space-y-0.5">
              <div>Записей: {filteredLogs.length} · Дней активности: {streakInfo.activeDaysTotal}</div>
              <div className="text-[#E2C275]">
                Серия: {streakInfo.currentStreakDays} дн. (рекорд {streakInfo.longestStreakDays}) · Бонус +{streakBonus.bonusPct}%
              </div>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-2">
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

          {/* Log Rows */}
          <div className="mt-4 divide-y divide-white/10">
            {filteredLogs.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                Пока нет записей опыта в этой категории. Откройте любое созвездие и выберите навык для прокачки.
              </div>
            ) : (
              filteredLogs.map((entry) => {
                const cat = categoryMap.get(entry.categoryId);
                const isPenalty = entry.entryType === 'penalty' || entry.amount < 0;
                const rankedUp = !isPenalty && entry.rankAfter > entry.rankBefore;
                return (
                  <div
                    key={entry.id}
                    className="py-3.5 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                        <span style={{ color: cat?.accentColor || '#E2C275' }}>
                          {cat?.name || 'Категория'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {new Date(entry.timestamp).toLocaleString('ru-RU', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isPenalty && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-300 font-medium">
                              Штраф за удаление
                            </span>
                          </>
                        )}
                        {rankedUp && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#E2C275] font-medium">
                              Путь звезды пройден
                            </span>
                          </>
                        )}
                      </div>
                      <div className="mt-1 text-sm font-medium text-white">
                        {entry.skillTitle}
                      </div>
                      {entry.note && (
                        <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
                          {entry.note}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div
                          className={`font-mono-tabular text-sm font-semibold ${
                            isPenalty ? 'text-rose-300' : 'text-[#F8E7B9]'
                          }`}
                        >
                          {isPenalty ? `${entry.amount} XP` : `+${entry.amount} XP`}
                        </div>
                        {isPenalty ? (
                          entry.bonusSummary && (
                            <div className="font-mono-tabular text-[11px] text-rose-300/75">
                              {entry.bonusSummary}
                            </div>
                          )
                        ) : (
                          (entry.bonusSummary ||
                            (entry.baseAmount && entry.baseAmount !== entry.amount)) && (
                            <div className="font-mono-tabular text-[11px] text-slate-400">
                              {entry.baseAmount ?? entry.amount} база
                              {entry.bonusSummary ? ` · ${entry.bonusSummary}` : ''}
                            </div>
                          )
                        )}
                      </div>
                      {!isPenalty && (
                        <button
                          type="button"
                          onClick={() => onDeleteLogEntry(entry.id)}
                          title="Отменить эту запись опыта"
                          aria-label="Отменить эту запись опыта"
                          className="p-1.5 text-slate-500 hover:text-rose-300 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right 4 cols: Rules & Save Management */}
        <aside className="lg:col-span-4 rpg-panel p-6 rounded-sm space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F8FAFC]">
              Правила и сохранения
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Настройте механику древа и резервные копии вашего прогресса.
            </p>
          </div>

          <div className="space-y-4 pt-3 border-t border-white/10">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={freeUnlockMode}
                onChange={onToggleFreeUnlock}
                className="mt-0.5 accent-[#E2C275] w-4 h-4 shrink-0"
              />
              <div>
                <div className="text-sm font-medium text-slate-200">
                  Свободная прокачка
                </div>
                <div className="text-xs text-slate-400 leading-relaxed mt-0.5">
                  Разрешить прокачку любых звёзд без предварительного открытия родительских навыков.
                </div>
              </div>
            </label>

            <button
              type="button"
              onClick={onToggleSound}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 text-slate-200 transition-colors"
            >
              <span className="flex items-center gap-2">
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#E2C275]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                <span>Звуки созвездий</span>
              </span>
              <span className="text-slate-400">
                {soundEnabled ? 'Включены' : 'Выключены'}
              </span>
            </button>
          </div>

          {/* Export / Import */}
          <div className="space-y-2.5 pt-4 border-t border-white/10">
            <h3 className="text-xs font-medium text-slate-400">Резервная копия</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Экспорт</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Импорт</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
            {importFeedback && (
              <p className="text-xs text-[#E2C275]">{importFeedback}</p>
            )}
          </div>

          {/* Reset / Clear */}
          <div className="space-y-2.5 pt-4 border-t border-white/10">
            <h3 className="text-xs font-medium text-slate-400">Сброс древа</h3>

            {confirmAction === null ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction('reset')}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 text-slate-300 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Вернуть стартовые созвездия</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('clear')}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-rose-950/30 hover:bg-rose-950/50 border border-rose-500/25 text-rose-200 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Очистить все навыки (начать с нуля)</span>
                </button>
              </div>
            ) : (
              <div className="p-3 bg-slate-950/80 border border-rose-500/40 space-y-2.5">
                <p className="text-xs text-slate-200 leading-relaxed">
                  {confirmAction === 'reset'
                    ? 'Текущие навыки и журнал будут заменены базовым шаблоном.'
                    : 'Все навыки и история опыта будут удалены. Останутся только 5 пустых созвездий.'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmAction === 'reset') {
                        onResetToDefaults();
                      } else {
                        onClearAllSkills();
                      }
                      setConfirmAction(null);
                    }}
                    className="flex-1 px-3 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                  >
                    Подтвердить
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="px-3 py-1.5 text-xs text-slate-300 hover:text-white transition-colors"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
