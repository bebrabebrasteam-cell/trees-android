import React, { useState } from 'react';
import { Download, Laptop, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isMac, isSafari, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  const buttonLabel = isMac ? 'На Mac' : 'Установить';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={isMac ? 'Установить как приложение на Mac' : 'Установить приложение'}
        className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-200 hover:text-[#F8E7B9] bg-white/5 hover:bg-white/10 border border-white/15 hover:border-[#E2C275]/45 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-[#E2C275]" />
        <span className="hidden md:inline">{buttonLabel}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="rpg-panel w-full max-w-md rounded-sm overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Laptop className="w-4 h-4 text-[#E2C275] shrink-0" />
                <h2
                  id="pwa-install-title"
                  className="font-display text-2xl font-semibold text-[#F8FAFC]"
                >
                  Установка на Mac и устройства
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-slate-400 hover:text-white transition-colors"
                aria-label="Закрыть окно установки"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-300 leading-relaxed">
              {isIOS ? (
                <div className="p-3.5 bg-slate-950/75 border border-white/10 space-y-1.5">
                  <div className="text-sm font-medium text-[#F8E7B9] flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5" />
                    <span>iPhone / iPad (Safari)</span>
                  </div>
                  <p>
                    1. Нажмите кнопку <strong>«Поделиться»</strong> на панели Safari.
                  </p>
                  <p>
                    2. Прокрутите вниз и выберите <strong>«На экран „Домой“»</strong>.
                  </p>
                </div>
              ) : (
                <>
                  <div
                    className={`p-3.5 border space-y-1.5 ${
                      isMac && isSafari
                        ? 'bg-[#E2C275]/10 border-[#E2C275]/45'
                        : 'bg-slate-950/75 border-white/10'
                    }`}
                  >
                    <div className="text-sm font-medium text-[#F8E7B9]">
                      macOS Safari (в Dock как отдельная программа)
                    </div>
                    <p>
                      1. Откройте сайт по прямой публичной ссылке в <strong>Safari</strong>.
                    </p>
                    <p>
                      2. В верхнем меню Mac нажмите <strong>«Файл» → «Добавить в Dock…»</strong> (или кнопку <strong>«Поделиться» → «Добавить в Dock»</strong>).
                    </p>
                    <p className="text-slate-400">
                      Приложение появится в Dock и папке «Программы» со своей иконкой и офлайн-доступом.
                    </p>
                  </div>

                  <div
                    className={`p-3.5 border space-y-1.5 ${
                      isMac && !isSafari
                        ? 'bg-[#E2C275]/10 border-[#E2C275]/45'
                        : 'bg-slate-950/75 border-white/10'
                    }`}
                  >
                    <div className="text-sm font-medium text-[#F8E7B9]">
                      Chrome / Edge / Arc на Mac
                    </div>
                    <p>
                      Нажмите значок установки в правой части адресной строки браузера или выберите в меню браузера <strong>«Установить приложение „Небосвод Навыков“…»</strong>.
                    </p>
                  </div>
                </>
              )}

              <p className="text-[11px] text-slate-400">
                Примечание: если сайт сейчас открыт внутри окна предпросмотра редактора, сначала откройте его отдельную публичную ссылку в Safari или Chrome на Mac.
              </p>

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-2 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors"
                >
                  Понятно
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
