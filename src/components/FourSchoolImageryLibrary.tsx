import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { FOUR_SCHOOL_IMAGERY } from '../data/fourSchoolImagery';

interface FourSchoolImageryLibraryProps {
  selectedTags: string[];
  draftDream: string;
  onToggleWord: (word: string) => void;
}

export const FourSchoolImageryLibrary: React.FC<FourSchoolImageryLibraryProps> = ({
  selectedTags,
  draftDream,
  onToggleWord,
}) => {
  const [activeSchoolId, setActiveSchoolId] = useState(FOUR_SCHOOL_IMAGERY[0].id);
  const activeSchool = FOUR_SCHOOL_IMAGERY.find((school) => school.id === activeSchoolId) ?? FOUR_SCHOOL_IMAGERY[0];

  return (
    <section
      className="mt-3 pt-2.5 border-t border-slate-100"
      aria-labelledby="four-school-imagery-heading"
      data-testid="four-school-imagery-library"
    >
      <div className="flex flex-col gap-1 mb-2">
        <h3 id="four-school-imagery-heading" className="text-xs text-slate-800 font-bold flex items-center gap-1">
          <BookOpen className="w-3.5 h-3.5 text-sky-700 shrink-0" />
          <span>四學派意象詞庫（點擊帶入夢境）</span>
        </h3>
        <p className="text-[11px] text-[#1E4A6D] leading-relaxed">
          按學派揀詞，方便記低夢入面嘅畫面。下面只標示各學派參考典籍，詞彙係記夢用字，並非典籍原文引句。
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 mb-2.5" role="tablist" aria-label="四學派意象詞庫">
        {FOUR_SCHOOL_IMAGERY.map((school) => {
          const isActive = school.id === activeSchool.id;
          return (
            <button
              key={school.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`four-school-tab-${school.id}`}
              onClick={() => setActiveSchoolId(school.id)}
              className={`px-2 py-2 rounded-xl border text-left cursor-pointer transition-all ${
                isActive
                  ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
                  : 'bg-white hover:bg-sky-50 text-slate-700 border-slate-200 hover:border-sky-300'
              }`}
            >
              <div className="text-[11px] sm:text-xs font-bold leading-snug">{school.name}</div>
              <div className={`text-[10px] mt-0.5 leading-snug ${isActive ? 'text-sky-100' : 'text-slate-500'}`}>
                {school.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      <div
        className="rounded-2xl border border-sky-100 bg-sky-50/50 p-3"
        role="tabpanel"
        data-testid={`four-school-panel-${activeSchool.id}`}
      >
        <div className="mb-2">
          <div className="text-xs font-bold text-[#0B3A5B]">{activeSchool.name}</div>
          <div className="text-[11px] text-[#1E4A6D] mt-0.5">{activeSchool.subtitle}</div>
        </div>

        <div className="mb-2.5">
          <div className="text-[11px] font-semibold text-slate-600 mb-1">參考典籍</div>
          <div className="flex flex-wrap gap-1.5" data-testid="four-school-source-books">
            {activeSchool.sources.map((source) => (
              <span
                key={source}
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-sky-200 text-[10px] sm:text-[11px] text-sky-900"
              >
                {source}
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {activeSchool.groups.map((group) => (
            <div key={group.label} className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-bold text-slate-600 bg-white px-2 py-0.5 rounded-md shrink-0 text-[11px] border border-slate-200">
                {group.label}
              </span>
              {group.words.map((word) => {
                const isSelected = selectedTags.includes(word) || draftDream.includes(`【${word}】`);
                return (
                  <button
                    key={word}
                    type="button"
                    data-testid={`four-school-word-${word}`}
                    onClick={() => onToggleWord(word)}
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer transition-all flex items-center gap-0.5 ${
                      isSelected
                        ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                        : 'bg-white hover:bg-sky-50 text-slate-700 border-slate-200 hover:border-sky-300'
                    }`}
                    title={isSelected ? `點擊移除【${word}】` : `點擊插入【${word}】`}
                  >
                    <span>{isSelected ? '✓' : '+'}</span>
                    <span>{word}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
