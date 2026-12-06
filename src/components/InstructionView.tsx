import React from 'react';
import { ArrowRight, Compass, Flag, Scale, ShieldAlert } from 'lucide-react';

interface InstructionViewProps {
  characterLevel: number;
  characterTotalXp: number;
  onGoToSky: () => void;
  onGoToPlanner: () => void;
}

export const InstructionView: React.FC<InstructionViewProps> = ({
  characterLevel,
  characterTotalXp,
  onGoToSky,
  onGoToPlanner,
}) => {
  const levelFactor = Number(
    (1 + Math.min(1.0, Math.max(0, characterLevel - 1) * 0.08)).toFixed(2)
  );

  return (
    <div className="h-full overflow-y-auto bg-[#050811]">
      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Personal Manifesto & Welcome */}
        <article className="rpg-panel p-6 sm:p-8 rounded-sm space-y-5">
          <div className="space-y-2 border-b border-white/10 pb-5">
            <div className="text-xs text-[#E2C275] font-medium">
              Вступление и философия пути
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F8FAFC] leading-tight">
              Здравствуй, путник. Я — твоё личное древо навыков
            </h1>
          </div>

          <div className="space-y-4 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
            <p>
              Привет! Я — твоё личное древо навыков. Если ты такой же любитель RPG, как и я, располагайся поудобнее — сейчас мы немного поговорим.
            </p>

            <p>
              Я не раз находил в себе силы взяться за большие дела: открыть своё дело, накачаться, читать больше книг или даже писать свои (кстати, писать книги — это моё хобби). Здесь ты можешь создавать абсолютно любые навыки: от цели «бросить курить» и регулярных тренировок по боксу до преодоления той самой ситуации, когда <span className="text-[#F8E7B9]">начать-то начал, а продолжить уже не смог</span> — когда-то именно это было моим главным проклятием.
            </p>

            <p>
              С системой RPG-древа ты превращаешь однообразную рутину в настоящее приключение: каждая задача становится чётким квестом, ценность которого по опыту, времени и плану ты задаёшь сам — именно так, как считаешь нужным.
            </p>

            <p>
              Мне не хочется читать нотации о том, что к каждому шагу нужно подходить осознанно, но это Древо поможет по-настоящему лишь тогда, когда ты действительно решил менять свою жизнь перед лицом непримиримых последствий, к которым сам однажды пришёл.
            </p>

            <p className="text-slate-100">
              Расслабься, выдохни и спокойно подумай, какой именно навык нужен тебе на сто процентов. Не торопись зажигать лишние звёзды: да, любую звезду можно удалить, но каждый удалённый шаг будет стоить тебе части опыта. Мы живем лишь однажды, и тратить время на цели и задачи, которые мешают твоим подлинным ценностям, просто нет смысла — путь и ценности должны идти только в ногу. Главное, чтобы ты действительно дошёл до своих целей.
            </p>
          </div>

          <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onGoToSky}
              className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#E2C275] hover:bg-[#ebd089] text-[#090D16] transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4" />
              <span>Перейти к созвездиям</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onGoToPlanner}
              className="px-4 py-2.5 text-xs font-medium text-slate-200 hover:text-white bg-white/5 hover:bg-white/10 border border-white/15 transition-colors whitespace-nowrap shrink-0"
            >
              Открыть Планнер
            </button>
          </div>
        </article>

        {/* Practical How-It-Works Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rpg-panel p-5 rounded-sm space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#E2C275]">
              <Flag className="w-4 h-4 shrink-0" />
              <span>1. Конечный маршрут</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Каждой звезде необходимо лично задать конечный маршрут — конкретный рубеж, который означает её завершение. Пока маршрут не назначен и не пройден (минимум 80% опыта + финальный итог), следующие звёзды ветки не откроются.
            </p>
          </div>

          <div className="rpg-panel p-5 rounded-sm space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#E2C275]">
              <Compass className="w-4 h-4 shrink-0" />
              <span>2. Планнер и осмысленный XP</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Прикрепляйте к звёздам планы на неделю или месяц (объём, таймер на скорость или этапы привычки). Выполнение задач Планнера даёт <span className="font-mono-tabular text-[#F8E7B9]">+15%</span> бонуса к опыту, а любая фиксация требует краткого описания реального действия.
            </p>
          </div>

          <div className="rpg-panel p-5 rounded-sm space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#E2C275]">
              <Scale className="w-4 h-4 shrink-0" />
              <span>3. Серия и чистота выбора</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Ежедневная практика растит множитель опыта до <span className="font-mono-tabular text-[#F8E7B9]">+60%</span>. Создавайте только те звёзды, которые согласуются с вашими ценностями, чтобы не распыляться и не терять накопленный опыт при удалении.
            </p>
          </div>
        </section>

        {/* Optimal XP Deletion Penalty Formula */}
        <section className="rpg-panel p-6 rounded-sm space-y-4 border-rose-500/25">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-semibold text-[#F8FAFC] flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-300 shrink-0" />
              <span>Штраф опыта за удаление звезды</span>
            </h2>
            <span className="font-mono-tabular text-xs text-slate-400">
              Ваш уровень: {characterLevel} (коэф. ×{levelFactor}) · Опыт: {characterTotalXp} XP
            </span>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Чтобы решение добавить новую звезду было обдуманным, удаление отдельной звезды списывает часть общего и категориального опыта по сбалансированной формуле: она ощутимо отсекает импульсивный «спам» навыками, но не разрушает весь накопленный прогресс и не уводит опыт в минус.
          </p>

          <div className="p-4 bg-slate-950/80 border border-white/10 space-y-3">
            <div className="font-mono-tabular text-xs sm:text-sm text-[#F8E7B9]">
              Штраф = База(тип звезды) × Коэф. уровня + Вложенный XP × Ставка отказа
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs">
              <div>
                <div className="text-slate-400">База по типу звезды</div>
                <div className="mt-1 font-mono-tabular text-slate-200">
                  Малая: 40 XP · Ключевая: 65 XP · Вершина: 100 XP
                </div>
              </div>
              <div>
                <div className="text-slate-400">Коэффициент уровня</div>
                <div className="mt-1 font-mono-tabular text-slate-200">
                  1 + min(1.0, (Ур. − 1) × 0.08) — от ×1.0 до ×2.0
                </div>
              </div>
              <div>
                <div className="text-slate-400">Ставка вложенного опыта</div>
                <div className="mt-1 font-mono-tabular text-slate-200">
                  35% для незавершённой · 15% для пройденной звезды
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 pt-1">
              Защита от отрицательного долга: штраф не может превысить ваш текущий общий опыт (ниже 0 XP счёт не опустится), а в Хронике остаётся прозрачная запись списания.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
