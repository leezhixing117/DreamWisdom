import React, { useState, useRef } from 'react';
import {
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Compass,
  Key,
  ChevronDown,
  ChevronUp,
  Dna,
  Heart,
  PhoneCall,
  Tag,
  RotateCcw,
  Send,
} from 'lucide-react';
import { CelestialHeroMoon } from './CelestialLogo';
import { TherapeuticSupportModal } from './TherapeuticSupportModal';
import { FourSchoolImageryLibrary } from './FourSchoolImageryLibrary';
import { TherapistItem, User, normalizeRole } from '../types';
import {
  StepNotepadIcon,
  StepAiBrainIcon,
  StepInsightIcon,
  DreamDnaArtwork,
  ConstellationAstrolabeArtwork,
  OracleCardsArtwork,
} from './CelestialIllustrations';

interface HomeViewProps {
  currentUser?: User | null;
  onStartWithDream: (dreamText: string, includeStarChart?: boolean) => void;
  onGoToApp: (tab?: 'workspace' | 'dna' | 'constellation' | 'mystery' | 'history') => void;
  onGoToPricing?: () => void;
  onOpenLogin?: () => void;
  onGoToPrivacy?: () => void;
  therapists?: TherapistItem[];
}

// 夢境類型選項
const DREAM_CATEGORIES = [
  { id: 'ordinary', label: '普通夢境' },
  { id: 'nightmare', label: '惡夢' },
  { id: 'recurrent', label: '重複夢' },
  { id: 'lucid', label: '清醒夢' },
  { id: 'wish', label: '願望滿足夢' },
];

// 常用快速意象晶片
const QUICK_DREAM_TAGS = [
  { label: '海洋水流', icon: '🌊' },
  { label: '赤腳無鞋', icon: '👣' },
  { label: '被人追趕', icon: '🏃' },
  { label: '舊居屋邨', icon: '🏚️' },
  { label: '家宅神枱', icon: '🕯️' },
  { label: '課室考試', icon: '🏫' },
  { label: '緊閉門鎖', icon: '🚪' },
  { label: '高處墜落', icon: '🕳️' },
  { label: '脫落牙齒', icon: '🦷' },
  { label: '神秘鑰匙', icon: '🗝️' },
  { label: '飛翔羽翼', icon: '🕊️' },
  { label: '迷宮走廊', icon: '🧭' },
];

// 四類結構意象標籤：人物、場景、情緒、物件
const TAG_CATEGORIES = [
  {
    category: '人物',
    tags: ['故人親人', '陌生人', '老細上司', '伴侶前度', '童年玩伴', '追趕者'],
  },
  {
    category: '場景',
    tags: ['舊居屋邨', '深海大水', '高樓天台', '狹窄電梯', '荒廢學校', '迷宮走廊'],
  },
  {
    category: '情緒',
    tags: ['驚慌逃跑', '赤腳羞愧', '平靜釋懷', '孤立無援', '壓抑窒息', '飛翔自由'],
  },
  {
    category: '物件',
    tags: ['生鏽門鎖', '脫落牙齒', '過期時鐘', '破爛鏡子', '無字信件', '神秘鑰匙'],
  },
];

const FULL_DISCLAIMER =
  '⚠️重要聲明：DreamWisdom 係基於榮格心理學嘅自我反思工具，並非醫療診斷，亦唔提供吉凶預測、算命服務。如果長期受惡夢、焦慮、失眠影響日常生活，建議聯絡香港註冊心理專業人士尋求協助。';

const SHORT_DISCLAIMER =
  '本平台只做心理自我反思，並非醫療診斷，亦唔係算命或吉凶預測。';

const PRIVACY_PROMISE = '絕不用於 AI 訓練・保證私隱安全';

const STAR_CHART_NOTE =
  '星圖共時性屬輔助視角，核心解讀仍然以榮格心理學為主，星圖內容不屬科學心理學範疇。';

const DATA_HANDLING_NOTE =
  '未登入使用網頁版時，夢境記錄會儲存在你目前瀏覽器的本地儲存。登入後，夢境記錄會同步儲存到你的雲端帳戶，並經 HTTPS 傳輸。你可以隨時刪除單條夢境記錄，或清空本機已儲存的夢境記錄。';

export const HomeView: React.FC<HomeViewProps> = ({
  currentUser,
  onStartWithDream,
  onGoToApp,
  onGoToPricing,
  onGoToPrivacy,
  therapists,
}) => {
  // 本地 LocalStorage 草稿儲存與即時恢復
  const [draftDream, setDraftDream] = useState<string>(() => {
    try {
      return localStorage.getItem('dreamwisdom_draft_dream') || '';
    } catch {
      return '';
    }
  });

  // 夢境類型選取狀態
  const [selectedCategory, setSelectedCategory] = useState<string>('ordinary');

  // 星圖解析為可選附加功能，預設關閉
  const [includeStarChart, setIncludeStarChart] = useState<boolean>(false);

  // 意象標籤選取狀態（高亮與可移除）
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  // 是否展開詳細四類意象標籤面板（預設展開）
  const [showDetailedTags, setShowDetailedTags] = useState(true);
  const [tagInsertFlash, setTagInsertFlash] = useState(false);

  // 驗證失敗文字框晃動動畫視覺回饋（少於 10 字點擊時觸發）
  const [isShaking, setIsShaking] = useState(false);

  const [isTherapeuticOpen, setIsTherapeuticOpen] = useState(false);

  // 香港心理支援熱線可折疊模塊，預設收起
  const [isHotlinesOpen, setIsHotlinesOpen] = useState(false);

  // FAQ 折疊面板
  const [openFaqKeys, setOpenFaqKeys] = useState<Set<string>>(new Set(['theory', 'privacy']));

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 實時儲存至 LocalStorage
  const handleDreamChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    if (val.length > 200) return;
    setDraftDream(val);
    try {
      localStorage.setItem('dreamwisdom_draft_dream', val);
    } catch {}
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.max(130, textareaRef.current.scrollHeight)}px`;
    }
  };

  // 記夢引導結構提示（點擊帶入回憶結構）
  const handleAddGuidePrompt = (type: 'characters' | 'scene' | 'emotion' | 'objects') => {
    const prompts = {
      characters: '【人物】：',
      scene: '【場景】：',
      emotion: '【主要情緒】：',
      objects: '【關鍵物件】：',
    };
    const prefix = prompts[type];
    const trimmed = draftDream.trim();
    if (trimmed.includes(prefix)) return;
    const combined = trimmed ? `${trimmed}\n${prefix}` : prefix;
    if (combined.length <= 200) {
      setDraftDream(combined);
      try {
        localStorage.setItem('dreamwisdom_draft_dream', combined);
      } catch {}
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const len = combined.length;
          textareaRef.current.setSelectionRange(len, len);
        }
      }, 30);
    }
  };

  // 點擊標籤文字自動插入游標位置，已選標籤視覺高亮，可點擊移除
  const handleToggleTag = (tagLabel: string) => {
    const tagText = `【${tagLabel}】`;
    const textarea = textareaRef.current;

    if (selectedTags.includes(tagLabel)) {
      setSelectedTags((prev) => prev.filter((t) => t !== tagLabel));
      const nextText = draftDream.replace(tagText, '').replace(/\s+/g, ' ').trim();
      setDraftDream(nextText);
      try {
        localStorage.setItem('dreamwisdom_draft_dream', nextText);
      } catch {}
      return;
    }

    if (draftDream.length + tagText.length > 200) {
      return;
    }

    setSelectedTags((prev) => [...prev, tagLabel]);
    setTagInsertFlash(true);
    window.setTimeout(() => setTagInsertFlash(false), 700);

    if (!textarea) {
      const nextText = draftDream ? `${draftDream} ${tagText}` : tagText;
      setDraftDream(nextText);
      try {
        localStorage.setItem('dreamwisdom_draft_dream', nextText);
      } catch {}
      setTagInsertFlash(true);
      window.setTimeout(() => setTagInsertFlash(false), 700);
      return;
    }

    const startPos = textarea.selectionStart ?? draftDream.length;
    const endPos = textarea.selectionEnd ?? draftDream.length;
    const textBefore = draftDream.substring(0, startPos);
    const textAfter = draftDream.substring(endPos);
    const combined = textBefore + tagText + textAfter;

    if (combined.length <= 200) {
      setDraftDream(combined);
      try {
        localStorage.setItem('dreamwisdom_draft_dream', combined);
      } catch {}
      setTimeout(() => {
        textarea.focus();
        const cursor = startPos + tagText.length;
        textarea.setSelectionRange(cursor, cursor);
      }, 20);
    }
  };

  // 提交解夢（不足 10 字不可提交；10-29 字可提交並顯示溫和提示）
  const handleStartAnalysis = () => {
    const trimmed = draftDream.trim();
    if (trimmed.length < 10) {
      setIsShaking(true);
      if (textareaRef.current) {
        textareaRef.current.focus();
      }
      setTimeout(() => setIsShaking(false), 500);
      return;
    }
    if (trimmed.length > 200) {
      return;
    }
    onStartWithDream(trimmed, includeStarChart);
  };

  const scrollToDreamForm = () => {
    document.getElementById('recorddream')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => textareaRef.current?.focus(), 250);
  };

  // FAQ 展開/收起切換
  const toggleFaq = (key: string) => {
    setOpenFaqKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const faqItems = [
    {
      id: 'theory',
      q: 'DreamWisdom 解夢係基於什麼理論？',
      a: 'DreamWisdom 嚴格立足於瑞士心理學泰斗卡爾·榮格（Carl Jung）的原型（Archetypes）與集體潛意識理論、心理投射與補償機轉。我哋將夢境視為「清醒自我的鏡像反思」，只做心理層面的自我反思，絕不涉及任何玄學吉凶、發達算命預測。',
    },
    {
      id: 'privacy',
      q: '我嘅夢境資料會唔會被公開或者用作 AI 訓練？',
      a: `絕絕對對唔會！你輸入嘅夢境內容享有最高等級個人私隱保護，絕不用於任何公開或商業 AI 大模型訓練，亦唔會交畀任何第三方。${PRIVACY_PROMISE}。${DATA_HANDLING_NOTE}你可以隨時喺「我的夢庫」中刪除單條記錄。詳情請參閱私隱政策頁。`,
    },
    {
      id: 'length',
      q: '點解夢境輸入建議 30‑200 字，而唔係強制？',
      a: '30‑200 字係建議範圍，並唔係強制門檻。只要寫低至少 10 個字，就算只係零碎片段都可以提交。寫得愈多人物、場景同情緒細節，AI 分析就愈貼近你當下嘅狀況。',
    },
    {
      id: 'star',
      q: '星圖解析係點樣運作？需要額外收費嗎？',
      a: `星圖解析為可選附加功能，預設關閉。勾選後，AI 會結合天體宿位與榮格「共時性（Synchronicity）」視角解構夢境。付費會員更可進入專屬工作台使用旋轉星盤獲取今日生活小貼士，並自由選擇是否納入夢境作深入分析。旋轉星盤屬付費會員專區功能；一般附加星圖解析本身係可選勾選，網站現有說明並無另外列出單次星圖收費。${STAR_CHART_NOTE}`,
    },
    {
      id: 'medical',
      q: '如果我長期被惡夢、失眠困擾，平台可以代替心理醫生嗎？',
      a: '唔可以。DreamWisdom 只係自我反思工具，並非醫療診斷，亦不能代替心理學家或醫生。如果長期受惡夢、焦慮、失眠影響日常生活，請聯絡香港註冊心理專業人士尋求協助。',
    },
    {
      id: 'app',
      q: '網頁版同 App 版本有什麼分別？夢境記錄可以互通嗎？',
      a: '目前 DreamWisdom 只提供網頁版，並沒有另外推出獨立手機 App。因此亦沒有網頁版與 App 之間的記錄互通功能。未登入時，記錄留在你而家用緊嘅瀏覽器；登入後，記錄會同步到你的雲端帳戶。',
    },
  ];

  const currentLength = draftDream.length;
  const isBelowMinimum = currentLength < 10;
  const isBelowRecommended = currentLength >= 10 && currentLength < 30;
  const isAtLimit = currentLength >= 200;

  return (
    <main id="home-view-main" className="overflow-hidden pb-20 text-[#12344D]">
      {/* ============================================================ */}
      {/* 🌟 1. HERO 頂部視覺：月牙、我的夢境與原有標題文案 🌟 */}
      {/* ============================================================ */}
      <section className="shell relative pt-6 sm:pt-10 pb-4 px-4 max-w-5xl mx-auto" id="hero-section">
        <div className="flex flex-col md:flex-row items-center justify-center gap-2 md:gap-6 mb-4">
          <CelestialHeroMoon className="shrink-0 scale-90 sm:scale-100" />
          <div className="text-center md:text-left">
            <p className="font-script text-[42px] sm:text-[56px] leading-none text-[#075985]">DreamWisdom</p>
            <h1
              id="hero-title"
              className="dream-hero-title text-2xl sm:text-3xl md:text-4xl mt-2 leading-snug"
            >
              DreamWisdom｜廣東話記夢，用榮格心理學解讀你的潛意識
            </h1>
            <p className="mt-3 text-sm sm:text-base font-semibold text-[#0C4A6E] leading-relaxed">
              記低你的夢境片段，獲得潛意識自我反思。唔係算命，唔講吉凶，只做內心覺察；唔屬醫療診斷，夢魘困擾請尋求專業心理支援。
            </p>
          </div>
        </div>

        <div
          id="first-screen-disclaimer"
          className="max-w-3xl mx-auto mb-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 text-left"
        >
          <p className="text-xs sm:text-sm text-[#12344D] leading-relaxed font-medium">
            {SHORT_DISCLAIMER}
          </p>
          <button
            type="button"
            onClick={() => setIsTherapeuticOpen(true)}
            className="mt-1 text-[#0C4A6E] hover:text-[#075985] underline underline-offset-2 transition-colors cursor-pointer font-medium text-xs"
          >
            若受夢魘困擾，可點此查看香港專業心理支援與熱線
          </button>
        </div>

        <div
          id="first-screen-privacy"
          className="max-w-3xl mx-auto mb-4 px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-left flex flex-wrap items-center gap-x-2 gap-y-1"
        >
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-xs sm:text-sm font-semibold text-emerald-900">{PRIVACY_PROMISE}</span>
          <button
            type="button"
            onClick={() => onGoToPrivacy?.()}
            className="text-xs text-[#075985] underline underline-offset-2 cursor-pointer font-medium"
          >
            查看私隱政策
          </button>
        </div>

        {/* ============================================================ */}
        {/* 🌟 2. 居中夢境速記卡片（首頁無星盤，簡潔專注，直達核心） 🌟 */}
        {/* ============================================================ */}
        <div className="w-full text-left my-2 max-w-3xl mx-auto" id="recorddream">
          <div className="dream-glass-card p-5 sm:p-7 transition-all relative overflow-hidden">
            <div className="celestial-bubble w-10 h-10 -top-2 -left-2 opacity-80" />
            <div className="celestial-bubble w-7 h-7 -bottom-1 -right-1 opacity-75" />
            {/* 卡片標題 */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 border-b border-sky-100 pb-2.5 relative">
              <div className="flex items-center gap-2 text-[#0B3A5B] font-bold text-base sm:text-lg">
                <Sparkles className="w-4 h-4 text-sky-700" />
                <span>記錄今晨夢境片段</span>
              </div>
              <div className="text-xs text-sky-700 font-medium">
                以廣東話口語輸入即可 · 建議 30‑200 字，寫越多細節，AI 分析越貼近；就算只記得零碎片段，都可以輸入。
              </div>
            </div>

            {/* 記夢引導（點擊帶入回憶結構） */}
            <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 mb-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-sky-800 font-bold mb-2">
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>記夢引導（點擊帶入提示詞）：</span>
                </span>
                <span className="text-[11px] text-[#1E4A6D] font-medium">快速建立夢境骨架</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAddGuidePrompt('characters')}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-xs text-slate-800 hover:text-sky-700 font-medium transition-all flex items-center justify-center gap-1 cursor-pointer shadow-2xs whitespace-nowrap"
                  title="點擊帶入【人物】提示"
                >
                  <span>👥</span>
                  <span>有邊啲人物？</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddGuidePrompt('scene')}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-xs text-slate-800 hover:text-sky-700 font-medium transition-all flex items-center justify-center gap-1 cursor-pointer shadow-2xs whitespace-nowrap"
                  title="點擊帶入【場景】提示"
                >
                  <span>📍</span>
                  <span>場景係邊度？</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddGuidePrompt('emotion')}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-xs text-slate-800 hover:text-sky-700 font-medium transition-all flex items-center justify-center gap-1 cursor-pointer shadow-2xs whitespace-nowrap"
                  title="點擊帶入【感覺】提示"
                >
                  <span>💭</span>
                  <span>感覺如何？</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddGuidePrompt('objects')}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-xs text-slate-800 hover:text-sky-700 font-medium transition-all flex items-center justify-center gap-1 cursor-pointer shadow-2xs whitespace-nowrap"
                  title="點擊帶入【物件】提示"
                >
                  <span>🚪</span>
                  <span>有特定物件？</span>
                </button>
              </div>
            </div>

            {/* 夢境類型：單選卡片 */}
            <div className="p-2.5 rounded-xl bg-sky-50/50 border border-sky-100 text-xs mb-3" id="home-dream-type-cards">
              <div className="flex items-center gap-2 mb-2">
                <Tag className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span className="font-semibold text-[#0C4A6E]">夢境類型：</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 mb-2">
                {DREAM_CATEGORIES.map((cat) => {
                  const selected = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      aria-pressed={selected}
                      className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                        selected
                          ? 'bg-sky-600 text-white border-sky-700 shadow-sm ring-2 ring-sky-200'
                          : 'bg-white text-[#0C4A6E] border-sky-200 hover:border-sky-400 hover:bg-sky-50'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end">
                {draftDream.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('確定要清空當前輸入內容重寫嗎？')) {
                        setDraftDream('');
                        setSelectedTags([]);
                        try {
                          localStorage.removeItem('dreamwisdom_draft_dream');
                        } catch {}
                      }
                    }}
                    className="text-[11px] text-[#1E4A6D] hover:text-rose-700 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>清空重寫</span>
                  </button>
                )}
              </div>
            </div>

            {/* 夢境主要輸入框（30-200字約束 + shake 晃動視覺回饋） */}
            <div className="relative mb-2">
              <textarea
                ref={textareaRef}
                value={draftDream}
                onChange={handleDreamChange}
                maxLength={200}
                placeholder="寫低你醒來記得嘅夢境片段……夢見邊個、喺邊度、當時心情如何？（建議 30‑200 字，最少 10 字即可提交；亦可點擊上方引導或下方意象詞直接插入）"
                id="hero-dream-textarea"
                rows={4}
                className={`w-full bg-white/80 focus:bg-white border rounded-[22px] text-[#12344D] placeholder:text-[#24506E] text-sm sm:text-base p-4 focus:outline-none resize-none leading-relaxed transition-all shadow-inner ${
                  isShaking
                    ? 'animate-shake border-rose-500 ring-2 ring-rose-300 bg-rose-50/30'
                    : tagInsertFlash
                    ? 'border-sky-500 ring-4 ring-sky-200 bg-sky-50'
                    : 'border-sky-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-100'
                }`}
              />

              {/* 實時字數顯示 */}
              <div className="flex flex-wrap items-center justify-between text-xs mt-1 px-1 gap-2">
                <span className="text-[#1E4A6D] text-[11px]">
                  {isBelowMinimum ? (
                    <span className={`font-medium transition-colors ${isShaking ? 'text-rose-600 font-bold' : 'text-amber-800'}`}>
                      建議 30‑200 字，寫越多細節，AI 分析越貼近；就算只記得零碎片段，都可以輸入。
                    </span>
                  ) : isBelowRecommended ? (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                      已寫低片段，可以提交；再補充人物、場景或情緒，分析會更貼近。
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-medium">
                      ✓ 已達建議字數，可隨時點擊下方按鈕提交拆解
                    </span>
                  )}
                </span>
                <span
                  className={`font-mono font-bold px-2 py-0.5 rounded-md text-[11px] ${
                    isShaking
                      ? 'bg-rose-200 text-rose-900 animate-pulse'
                      : isBelowMinimum
                      ? 'bg-amber-100 text-amber-900'
                      : isAtLimit
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-sky-100 text-sky-900'
                  }`}
                >
                  已輸入：{currentLength} /（建議 30‑200 字）
                </span>
              </div>
            </div>

            {/* 補充意象詞快速晶片（可點擊插入/移除） */}
            <div className="mt-3 pt-2.5 border-t border-slate-100" id="home-imagery-tags">
              <div className="flex items-center justify-between text-xs text-slate-700 font-bold mb-1.5">
                <span className="flex items-center gap-1">
                  <span>補充意象詞（點擊帶入，高亮可移除）</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowDetailedTags(!showDetailedTags)}
                  className="text-[11px] text-sky-700 hover:text-sky-900 cursor-pointer font-medium inline-flex items-center gap-1"
                  aria-expanded={showDetailedTags}
                >
                  {showDetailedTags ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>{showDetailedTags ? '收起四類意象詞' : '展開四類意象詞'}</span>
                </button>
              </div>
              <p className="text-[11px] text-[#1E4A6D] mb-2 leading-relaxed">
                點擊意象詞直接插入文字框，快速補充夢境細節，不用自己打字。
              </p>

              {/* 常用快速意象詞 */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs mb-2">
                {QUICK_DREAM_TAGS.map((tag) => {
                  const isSelected = selectedTags.includes(tag.label) || draftDream.includes(`【${tag.label}】`);
                  return (
                    <button
                      key={tag.label}
                      type="button"
                      onClick={() => handleToggleTag(tag.label)}
                      className={`px-2 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-all flex items-center gap-1 ${
                        isSelected
                          ? 'bg-sky-600 text-white border-sky-700 shadow-md ring-2 ring-sky-300 scale-[1.03]'
                          : 'bg-slate-50 hover:bg-sky-50 text-slate-700 border-slate-200 hover:border-sky-300'
                      }`}
                      title={isSelected ? `點擊移除【${tag.label}】` : `點擊插入【${tag.label}】`}
                    >
                      <span className="text-xs">{tag.icon}</span>
                      <span>{tag.label}</span>
                      <span>{isSelected ? '✓' : '+'}</span>
                    </button>
                  );
                })}
              </div>

              {/* 展開之四類分類結構 */}
              {showDetailedTags && (
                <div className="space-y-2 pt-2 border-t border-dashed border-slate-200 animate-fadeIn">
                  {TAG_CATEGORIES.map((cat) => (
                    <div key={cat.category} className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md shrink-0 text-[11px]">
                        {cat.category}
                      </span>
                      {cat.tags.map((tag) => {
                        const isSelected = selectedTags.includes(tag) || draftDream.includes(`【${tag}】`);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleToggleTag(tag)}
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer transition-all flex items-center gap-0.5 ${
                              isSelected
                                ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                              : 'bg-white hover:bg-sky-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            <span>{isSelected ? '✓' : '+'}</span>
                            <span>{tag}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <FourSchoolImageryLibrary
              selectedTags={selectedTags}
              draftDream={draftDream}
              onToggleWord={handleToggleTag}
            />

            {/* 星圖解析手動勾選（預設關閉） */}
            <div className="mt-3 pt-2.5 border-t border-slate-100">
              <label className="flex items-start gap-2 p-2.5 rounded-xl bg-sky-50/60 border border-sky-100 cursor-pointer hover:bg-sky-50 transition-colors">
                <input
                  type="checkbox"
                  checked={includeStarChart}
                  onChange={(e) => setIncludeStarChart(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                />
                <div className="text-xs">
                  <div className="font-bold text-sky-950 flex items-center gap-1">
                    <Compass className="w-3.5 h-3.5 text-sky-700" />
                    <span>附加星圖解析（可選 · 預設關閉）</span>
                  </div>
                  <div className="text-slate-600 mt-0.5 leading-relaxed text-[11px]">
                    結合天體宿位與榮格共時性視角。手動勾選後納入 AI 報告章節；付費會員更可進入工作台使用旋轉星盤深入體驗。
                  </div>
                  <p className="text-[11px] text-[#0C4A6E] mt-1 leading-relaxed" id="star-chart-note">
                    {STAR_CHART_NOTE}
                  </p>
                </div>
              </label>
            </div>

            {/* 底部操作欄 */}
            <div className="mt-5 pt-3.5 border-t border-sky-100 space-y-3">
              <p className="text-[11px] text-[#12344D] leading-relaxed" id="submit-disclaimer-reminder">
                {SHORT_DISCLAIMER}
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-[11px] text-[#1E4A6D] flex flex-wrap items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>{PRIVACY_PROMISE}</span>
                  <button
                    type="button"
                    onClick={() => onGoToPrivacy?.()}
                    className="text-[#075985] underline underline-offset-2 cursor-pointer font-medium"
                  >
                    查看私隱政策
                  </button>
                </div>

                <div className="w-full sm:w-auto text-center sm:text-right">
                  <button
                    type="button"
                    onClick={handleStartAnalysis}
                    disabled={isBelowMinimum}
                    className={`min-h-[46px] w-full sm:w-auto px-7 py-2.5 rounded-full text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-sm ${
                      isBelowMinimum
                        ? 'bg-slate-200 text-[#12344D] border border-slate-300 cursor-not-allowed'
                        : 'dream-send-btn cursor-pointer'
                    }`}
                    id="hero-cta-record-btn"
                    title={isBelowMinimum ? '最少輸入 10 字方可提交' : '開始AI榮格分析'}
                  >
                    <Send className="w-4 h-4" />
                    <span>記錄夢境開始分析</span>
                  </button>
                  <p className="text-[11px] text-[#1E4A6D] mt-1.5">
                    建議寫低人物、場景同情緒；至少 10 字即可開始。
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/* 🌟 2. 三步心靈轉化流程（對齊參考圖構圖，保留原有標題與說明） 🌟 */}
      {/* ============================================================ */}
      <section className="shell py-10 px-4 max-w-5xl mx-auto text-center" id="how">
        <div className="max-w-2xl mx-auto mb-8">
          <p className="dream-section-kicker mb-1">—— 如何解讀你的夢 ——</p>
          <h2 className="font-celestial-serif font-black text-2xl sm:text-3xl text-[#075985]">
            只需三個步驟，開啟夢境的智慧
          </h2>
          <p className="text-sm font-semibold text-[#0C4A6E] mt-2">
            如何解讀你的夢境：三步驟展開自我反思
          </p>
          <p className="text-xs sm:text-sm text-[#1E4A6D] mt-1.5">
            —— 簡單三步 ——
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex flex-col items-center text-center px-3">
            <div className="dream-step-orb mb-3">
              <StepNotepadIcon className="w-14 h-14" />
              <span className="dream-step-badge">01</span>
            </div>
            <span className="text-[11px] font-bold font-mono px-2 py-0.5 rounded-full bg-sky-100 text-[#0C4A6E] mb-2">
              STEP 01
            </span>
            <h3 className="font-celestial-serif font-black text-xl text-[#075985] mb-1">醒來速記</h3>
            <p className="text-xs text-[#1E4A6D] leading-relaxed">
              一醒就用廣東話寫低夢境片段，幾句都得
            </p>
          </div>

          <div className="flex flex-col items-center text-center px-3">
            <div className="dream-step-orb mb-3">
              <StepAiBrainIcon className="w-14 h-14" />
              <span className="dream-step-badge">02</span>
            </div>
            <span className="text-[11px] font-bold font-mono px-2 py-0.5 rounded-full bg-sky-100 text-[#0C4A6E] mb-2">
              STEP 02
            </span>
            <h3 className="font-celestial-serif font-black text-xl text-[#075985] mb-1">AI 拆解</h3>
            <p className="text-xs text-[#1E4A6D] leading-relaxed">
              以榮格原型心理學，分析夢境帶出嘅情緒與補償訊息
            </p>
          </div>

          <div className="flex flex-col items-center text-center px-3">
            <div className="dream-step-orb mb-3">
              <StepInsightIcon className="w-14 h-14" />
              <span className="dream-step-badge">03</span>
            </div>
            <span className="text-[11px] font-bold font-mono px-2 py-0.5 rounded-full bg-sky-100 text-[#0C4A6E] mb-2">
              STEP 03
            </span>
            <h3 className="font-celestial-serif font-black text-xl text-[#075985] mb-1">獲得洞察</h3>
            <p className="text-xs text-[#1E4A6D] leading-relaxed">
              得到潛意識訊息同反思建議，做自我參考鏡子
            </p>
          </div>
        </div>

        <div className="mt-8 flex justify-center" id="mid-page-cta">
          <button
            type="button"
            onClick={scrollToDreamForm}
            className="dream-send-btn cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>記錄夢境開始分析</span>
          </button>
        </div>
      </section>

      {/* ============================================================ */}
      {/* 🌟 3. 三大潛意識自我反思模組 🌟 */}
      {/* ============================================================ */}
      <section className="shell py-8 px-4 max-w-5xl mx-auto" id="three-pillars-section">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <p className="dream-section-kicker mb-1">
            —— 心理學沉澱體系 ——
          </p>
          <h2 className="font-celestial-serif font-black text-2xl sm:text-3xl text-[#075985] tracking-wide">
            三大潛意識自我反思模組
          </h2>
          <p className="text-xs sm:text-sm text-[#1E4A6D] mt-1.5">
            持續記錄你的夢境軌跡，透過榮格心理學整理潛在的情緒投射與心靈成長。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: DREAM DNA */}
          <div className="dream-feature-card p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#075985] mb-2">
                <Dna className="w-4 h-4 text-sky-700" />
                <span>DREAM DNA</span>
              </div>
              <div className="my-2 flex justify-center">
                <DreamDnaArtwork className="w-full h-32" />
              </div>
              <h3 className="font-celestial-serif font-black text-xl text-[#075985] mb-1.5">
                DREAM DNA
              </h3>
              <p className="text-sm font-bold text-[#0B3A5B] mb-1">DREAM DNA 心靈密碼</p>
              <p className="text-xs text-[#1E4A6D] leading-relaxed">
                累積多個夢境之後，歸納你重複出現嘅意象、內在性格與心理需求（非單次夢境報告）。
              </p>
            </div>
            <div className="pt-4 mt-3 border-t border-sky-100">
              <button
                type="button"
                onClick={() => onGoToApp('dna')}
                className="min-h-[44px] w-full text-xs font-bold text-[#075985] hover:text-[#0C4A6E] flex items-center justify-between cursor-pointer"
              >
                <span>探索你的 DREAM DNA</span>
                <span>→</span>
              </button>
            </div>
          </div>

          {/* Card 2: 星圖解析 */}
          <div className="dream-feature-card p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#075985] mb-2">
                <Compass className="w-4 h-4 text-sky-700" />
                <span>星圖解析</span>
              </div>
              <div className="my-2 flex justify-center">
                <ConstellationAstrolabeArtwork className="w-full h-32" />
              </div>
              <h3 className="font-celestial-serif font-black text-xl text-[#075985] mb-1.5">
                星圖解析
              </h3>
              <p className="text-sm font-bold text-[#0B3A5B] mb-1">星圖與共時性解析</p>
              <p className="text-xs text-[#1E4A6D] leading-relaxed">
                將多個夢境意象連成心靈星系，結合二十八宿天體輪盤，提供生活調適建議與靈感提示。
              </p>
              <p className="text-[11px] text-[#0C4A6E] mt-2 leading-relaxed">
                {STAR_CHART_NOTE}
              </p>
            </div>
            <div className="pt-4 mt-3 border-t border-sky-100">
              <button
                type="button"
                onClick={() => onGoToApp('constellation')}
                className="min-h-[44px] w-full text-xs font-bold text-[#075985] hover:text-[#0C4A6E] flex items-center justify-between cursor-pointer"
              >
                <span>瀏覽夢境星圖</span>
                <span>→</span>
              </button>
            </div>
          </div>

          {/* Card 3: 30晚潛意識檔案 */}
          <div className="dream-feature-card p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <Key className="w-4 h-4 text-amber-700" />
                  <span>30 晚潛意識檔案</span>
                </div>
                <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">
                  連續觀察
                </span>
              </div>
              <div className="my-2 flex justify-center">
                <OracleCardsArtwork className="w-full h-32" />
              </div>
              <h3 className="font-celestial-serif font-black text-xl text-[#075985] mb-1.5">
                30 晚潛意識檔案
              </h3>
              <p className="text-xs text-[#1E4A6D] leading-relaxed">
                連續記錄夢境，觀察自己潛意識隨時間嘅變化趨勢，見證內在心理能量的流動。
              </p>
            </div>
            <div className="pt-4 mt-3 border-t border-sky-100">
              <button
                type="button"
                onClick={() => onGoToApp('mystery')}
                className="min-h-[44px] w-full text-xs font-bold text-[#075985] hover:text-[#0C4A6E] flex items-center justify-between cursor-pointer"
              >
                <span>解鎖 30 晚檔案</span>
                <span>→</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-8 flex justify-center" id="three-modules-cta">
          <button
            type="button"
            onClick={scrollToDreamForm}
            className="dream-send-btn cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>記錄夢境開始分析</span>
          </button>
        </div>
      </section>

      {/* ============================================================ */}
      {/* 🌟 4. 香港本地心理健康熱線（可折疊模塊） 🌟 */}
      {/* ============================================================ */}
      <section className="shell py-6 px-4 max-w-4xl mx-auto" id="hotlines-section">
        <div className="bg-amber-50/90 border border-amber-200 rounded-3xl p-5 sm:p-7 text-slate-800 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-slate-900 font-bold text-base sm:text-lg">
                <PhoneCall className="w-5 h-5 text-amber-700 shrink-0" />
                <h2>香港本地心理健康及情緒支援熱線清單</h2>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                若重複夢魘、焦慮或失眠持續帶來生活困擾，請即向香港專業機構尋求協助。
              </p>
              <p className="text-xs text-[#12344D] mt-1 font-medium">
                本平台只做自我反思工具，如有情緒困擾，請聯絡香港心理專業機構。
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsHotlinesOpen(!isHotlinesOpen)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <span>{isHotlinesOpen ? '收起支援熱線' : '展開熱線電話'}</span>
              {isHotlinesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {isHotlinesOpen && (
            <div className="mt-5 pt-4 border-t border-amber-200 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs sm:text-sm animate-fadeIn">
              <div className="bg-white p-3.5 rounded-2xl border border-amber-100 shadow-2xs">
                <div className="font-bold text-slate-900">香港撒瑪利亞防止自殺會</div>
                <div className="text-sky-800 font-bold text-lg mt-0.5">2389 2222</div>
                <div className="text-[11px] text-[#1E4A6D]">24小時情緒疏導熱線 · 隨時傾訴</div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-amber-100 shadow-2xs">
                <div className="font-bold text-slate-900">生命熱線 (Life Line)</div>
                <div className="text-sky-800 font-bold text-lg mt-0.5">2382 0000</div>
                <div className="text-[11px] text-[#1E4A6D]">24小時預防自殺求助支援服務</div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-amber-100 shadow-2xs">
                <div className="font-bold text-slate-900">醫院管理局 精神健康專線</div>
                <div className="text-sky-800 font-bold text-lg mt-0.5">2466 7350</div>
                <div className="text-[11px] text-[#1E4A6D]">24小時專業精神科護士電話諮詢</div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-amber-100 shadow-2xs">
                <div className="font-bold text-slate-900">利民會「即時通」情緒支援</div>
                <div className="text-sky-800 font-bold text-lg mt-0.5">3517 8966</div>
                <div className="text-[11px] text-[#1E4A6D]">24小時社區情緒疏導與關懷網絡</div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-amber-100 shadow-2xs sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="font-bold text-slate-900">明愛向晴軒 危機支援專線</div>
                  <div className="text-sky-800 font-bold text-base">18288</div>
                </div>
                <div className="text-[11px] text-[#1E4A6D] mt-0.5">24小時家庭及個人危機即時介入支援</div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ============================================================ */}
      {/* 🌟 5. 常見疑問 FAQ 🌟 */}
      {/* ============================================================ */}
      <section className="shell py-10 px-4 max-w-3xl mx-auto" id="faq">
        <div id="faq-accordion-section" className="sr-only">常見問題</div>
        <div className="text-center mb-6">
          <p className="text-xs font-semibold text-sky-700 uppercase tracking-widest">FAQ</p>
          <h2 className="font-celestial-serif font-black text-2xl sm:text-3xl text-[#075985] mt-1">
            常見問題解答
          </h2>
          <p className="text-xs text-[#1E4A6D] mt-1">理論基礎與私隱承諾均公開透明</p>
        </div>

        <div className="space-y-3">
          {faqItems.map((item) => {
            const isOpen = openFaqKeys.has(item.id);
            return (
              <div
                key={item.id}
                className="dream-feature-card overflow-hidden transition-all"
              >
                <button
                  type="button"
                  onClick={() => toggleFaq(item.id)}
                  className="w-full min-h-[48px] px-5 py-3.5 text-left flex items-center justify-between text-sm sm:text-base font-bold text-[#0B3A5B] hover:text-[#075985] cursor-pointer transition-colors"
                >
                  <span>{item.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-sky-600 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#1E4A6D] shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-[#1E4A6D] leading-relaxed border-t border-sky-100 pt-3">
                    <p>{item.a}</p>
                    {item.id === 'privacy' && (
                      <button
                        type="button"
                        onClick={() => onGoToPrivacy?.()}
                        className="mt-2 text-[#075985] underline underline-offset-2 cursor-pointer font-medium"
                      >
                        查看私隱政策
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="shell px-4 max-w-3xl mx-auto pb-8 text-center">
        <p className="dream-section-kicker mb-1">—— 每一個夢 ——</p>
        <h2 className="font-celestial-serif font-black text-2xl text-[#075985]">都是你內心的智慧</h2>
        <p className="text-xs sm:text-sm text-[#1E4A6D] mt-2">
          DreamWisdom 與你一起，探索夢境、遇見真實的自己。
        </p>
      </section>

      {/* 心理支援引導 Modal */}
      <TherapeuticSupportModal
        isOpen={isTherapeuticOpen}
        onClose={() => setIsTherapeuticOpen(false)}
        therapists={therapists}
      />
    </main>
  );
};
