import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { CategoryConfig, SkillNode, SkillTier } from '../types/rpg';
import { wouldCreateCycle } from '../utils/rpgMath';

export interface SkillFormPayload {
  id?: string;
  categoryId: string;
  title: string;
  description: string;
  completionGoal: string;
  tier: SkillTier;
  maxRank: number;
  xpPerRank: number;
  xpScaling: boolean;
  parentIds: string[];
  x: number;
  y: number;
}

interface SkillModalProps {
  isOpen: boolean;
  categories: CategoryConfig[];
  allSkills: SkillNode[];
  editingSkill: SkillNode | null;
  initialCategoryId: string;
  initialPosition?: { x: number; y: number } | null;
  onClose: () => void;
  onSave: (payload: SkillFormPayload) => void;
}

export const SkillModal: React.FC<SkillModalProps> = ({
  isOpen,
  categories,
  allSkills,
  editingSkill,
  initialCategoryId,
  initialPosition,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [completionGoal, setCompletionGoal] = useState('');
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [tier, setTier] = useState<SkillTier>('minor');
  const [xpPerRank, setXpPerRank] = useState(400);
  const [parentIds, setParentIds] = useState<string[]>([]);
  const [coordX, setCoordX] = useState(0);
  const [coordY, setCoordY] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingSkill) {
      setTitle(editingSkill.title);
      setDescription(editingSkill.description);
      setCompletionGoal(editingSkill.completionGoal || '');
      setCategoryId(editingSkill.categoryId);
      setTier(editingSkill.tier);
      setXpPerRank(editingSkill.xpPerRank);
      setParentIds(editingSkill.parentIds);
      setCoordX(editingSkill.x);
      setCoordY(editingSkill.y);
    } else {
      const fallbackCat =
        initialCategoryId !== 'all'
          ? initialCategoryId
          : categories[0]?.id || 'health';
      setTitle('');
      setDescription('');
      setCompletionGoal('');
      setCategoryId(fallbackCat);
      setTier('minor');
      setXpPerRank(400);
      setParentIds([]);

      if (initialPosition) {
        setCoordX(initialPosition.x);
        setCoordY(initialPosition.y);
      } else {
        // Compute a clean default spot above existing stars in this category
        const catSkills = allSkills.filter((s) => s.categoryId === fallbackCat);
        if (catSkills.length === 0) {
          setCoordX(0);
          setCoordY(160);
        } else {
          const minY = Math.min(...catSkills.map((s) => s.y));
          setCoordX(((catSkills.length % 3) - 1) * 110);
          setCoordY(Math.max(-240, minY - 95));
        }
      }
    }
  }, [isOpen, editingSkill, initialCategoryId, initialPosition, categories, allSkills]);

  const candidateParents = useMemo(() => {
    return allSkills.filter((s) => {
      if (s.categoryId !== categoryId) return false;
      if (editingSkill && s.id === editingSkill.id) return false;
      if (editingSkill && wouldCreateCycle(editingSkill.id, [s.id], allSkills)) {
        return false;
      }
      return true;
    });
  }, [allSkills, categoryId, editingSkill]);

  if (!isOpen) return null;

  const toggleParent = (pid: string) => {
    setParentIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  };

  const handleCategoryChange = (nextCat: string) => {
    setCategoryId(nextCat);
    setParentIds([]);
    if (!editingSkill && !initialPosition) {
      const catSkills = allSkills.filter((s) => s.categoryId === nextCat);
      if (catSkills.length === 0) {
        setCoordX(0);
        setCoordY(160);
      } else {
        const minY = Math.min(...catSkills.map((s) => s.y));
        setCoordX(((catSkills.length % 3) - 1) * 110);
        setCoordY(Math.max(-240, minY - 95));
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Укажите название навыка.');
      return;
    }

    // If user selected parent(s) and didn't manually place on canvas, place smartly above parent
    let finalX = coordX;
    let finalY = coordY;
    if (!editingSkill && !initialPosition && parentIds.length > 0) {
      const chosenParents = allSkills.filter((s) => parentIds.includes(s.id));
      if (chosenParents.length > 0) {
        const avgX =
          chosenParents.reduce((sum, p) => sum + p.x, 0) / chosenParents.length;
        const topY = Math.min(...chosenParents.map((p) => p.y));
        const siblingsCount = allSkills.filter((s) =>
          s.parentIds.some((pid) => parentIds.includes(pid))
        ).length;
        const spreadOffset =
          siblingsCount === 0 ? 0 : siblingsCount % 2 === 1 ? -95 : 95;
        finalX = Math.round(avgX + (chosenParents.length === 1 ? spreadOffset : 0));
        finalY = Math.round(topY - 115);
      }
    }

    onSave({
      id: editingSkill?.id,
      categoryId,
      title: trimmedTitle,
      description: description.trim(),
      completionGoal: completionGoal.trim(),
      tier,
      maxRank: 1,
      xpPerRank: Math.max(50, Math.min(10000, Number(xpPerRank) || 400)),
      xpScaling: false,
      parentIds,
      x: finalX,
      y: finalY,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-modal-title"
    >
      <div className="rpg-panel w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden rounded-sm">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h2
            id="skill-modal-title"
            className="font-display text-2xl font-semibold text-[#F8FAFC]"
          >
            {editingSkill ? 'Редактировать навык' : 'Создать новый навык'}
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
          {error && (
            <div className="px-3.5 py-2.5 text-xs bg-rose-950/60 border border-rose-500/40 text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Название навыка
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Утренняя пробежка или Свободный английский"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Описание и критерии прокачки
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Опишите, что даёт этот навык и какие действия приносят опыт..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500 resize-y"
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
                Значимость звезды
              </label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as SkillTier)}
                className="w-full px-3 py-2.5 text-sm bg-slate-950/90 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
              >
                <option value="minor">Малая звезда (обычный)</option>
                <option value="major">Ключевой узел (основа)</option>
                <option value="keystone">Вершина созвездия (мастер)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Конечный маршрут звезды (обязательно для перехода к следующей)
            </label>
            <textarea
              rows={2}
              value={completionGoal}
              onChange={(e) => setCompletionGoal(e.target.value)}
              placeholder="Например: Пробежать 5 км без остановки за 28 минут и закрепить 3 недели бега"
              className="w-full px-3.5 py-2 text-sm bg-slate-950/80 border border-[#E2C275]/35 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500 resize-y"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Без назначенного и выполненного маршрута эта звезда не откроет путь к следующим звёздам.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Требуемый опыт пути (XP для завершения звезды)
            </label>
            <input
              type="number"
              min={50}
              max={10000}
              step={25}
              value={xpPerRank}
              onChange={(e) => setXpPerRank(Number(e.target.value))}
              className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white"
            />
          </div>

          {/* Parent Connections */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-300">
                Связи в древе (от каких навыков открывается)
              </label>
              <span className="text-[11px] text-slate-500">
                Пусто = корневая звезда
              </span>
            </div>

            {candidateParents.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                В этом созвездии пока нет других навыков — звезда станет корневой.
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto border border-white/10 bg-slate-950/50 divide-y divide-white/5">
                {candidateParents.map((p) => {
                  const checked = parentIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className="flex items-center justify-between px-3 py-2 text-xs hover:bg-white/5 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 text-slate-200">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleParent(p.id)}
                          className="accent-[#E2C275] w-3.5 h-3.5"
                        />
                        <span>{p.title}</span>
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        {p.completed ? 'пройдена' : 'в пути'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Actions */}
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
              {editingSkill ? 'Сохранить изменения' : 'Создать навык'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
