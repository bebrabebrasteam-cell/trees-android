import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { NEBULA_PRESETS } from '../data/defaultTrees';
import { CategoryConfig } from '../types/rpg';

interface CategoryEditModalProps {
  isOpen: boolean;
  category: CategoryConfig | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (updated: CategoryConfig) => void;
  onDelete?: (categoryId: string) => void;
}

export const CategoryEditModal: React.FC<CategoryEditModalProps> = ({
  isOpen,
  category,
  canDelete,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [accentColor, setAccentColor] = useState('#E2C275');
  const [nebulaColor, setNebulaColor] = useState('#6E4F16');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    if (category) {
      setName(category.name);
      setSubtitle(category.subtitle);
      setAccentColor(category.accentColor);
      setNebulaColor(category.nebulaColor);
    } else {
      setName('');
      setSubtitle('');
      setAccentColor(NEBULA_PRESETS[0].accentColor);
      setNebulaColor(NEBULA_PRESETS[0].nebulaColor);
    }
  }, [isOpen, category]);

  if (!isOpen) return null;

  const isCreating = !category;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave({
      id: category?.id || `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      subtitle: subtitle.trim(),
      accentColor,
      nebulaColor,
      order: category ? category.order : Date.now(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cat-modal-title"
    >
      <div className="rpg-panel w-full max-w-md rounded-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h2
            id="cat-modal-title"
            className="font-display text-2xl font-semibold text-[#F8FAFC]"
          >
            {isCreating ? 'Новое созвездие' : 'Настройка созвездия'}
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

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Название категории
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например: Финансы или Отношения"
              className="w-full px-3.5 py-2 text-sm bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Краткое описание созвездия
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ключевые сферы и ориентиры этого дерева..."
              className="w-full px-3.5 py-2 text-sm bg-slate-950/80 border border-white/15 focus:border-[#E2C275] focus:outline-none text-white placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">
              Сияние туманности и звёзд
            </label>
            <div className="grid grid-cols-4 gap-2">
              {NEBULA_PRESETS.map((preset) => {
                const selected = preset.accentColor === accentColor;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setAccentColor(preset.accentColor);
                      setNebulaColor(preset.nebulaColor);
                    }}
                    className={`flex items-center gap-2 px-2.5 py-2 text-xs border transition-colors ${
                      selected
                        ? 'border-[#E2C275] bg-white/10 text-white'
                        : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rotate-45 shrink-0"
                      style={{ backgroundColor: preset.accentColor }}
                    />
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {!isCreating && canDelete && onDelete && (
            <div className="pt-3 border-t border-white/10">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex items-center gap-1.5 text-xs text-rose-300 hover:text-rose-200 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Удалить это созвездие и все его звёзды</span>
                </button>
              ) : (
                <div className="p-3 bg-rose-950/35 border border-rose-500/40 space-y-2">
                  <p className="text-xs text-rose-100">
                    Удалить созвездие «{category.name}» вместе с его звёздами? Привязанные планы будут откреплены.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDelete(category.id)}
                      className="px-3 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                    >
                      Подтвердить удаление
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                    >
                      Отмена
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-white/5 border border-white/10 transition-colors"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors"
            >
              {isCreating ? 'Создать' : 'Сохранить'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
