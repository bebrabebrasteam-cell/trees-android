import React from 'react';
import { LevelUpBannerData } from '../types/rpg';

interface LevelUpOverlayProps {
  banner: LevelUpBannerData | null;
  onDismiss: () => void;
}

export const LevelUpOverlay: React.FC<LevelUpOverlayProps> = ({ banner, onDismiss }) => {
  if (!banner) return null;

  return (
    <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-40 px-4 w-full max-w-md">
      <button
        type="button"
        onClick={onDismiss}
        className="pointer-events-auto w-full rpg-panel px-6 py-4 text-center border-[#E2C275]/60 transition-opacity hover:border-[#E2C275]"
      >
        <div
          className="text-[11px] font-mono-tabular uppercase tracking-[0.2em]"
          style={{ color: banner.accentColor || '#E2C275' }}
        >
          {banner.kind === 'character'
            ? 'Повышение уровня'
            : banner.kind === 'achievement'
              ? 'Достижение открыто'
              : 'Новый ранг навыка'}
        </div>
        <div className="mt-1 font-display text-2xl font-semibold text-[#F8FAFC]">
          {banner.title}
        </div>
        <div className="mt-1 text-xs text-slate-300">{banner.subtitle}</div>
      </button>
    </div>
  );
};
