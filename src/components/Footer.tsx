import React from 'react';
import { ShieldCheck, Lock, Heart, Star, Sparkles, ShoppingBag } from 'lucide-react';
import { CelestialLogo } from './CelestialLogo';

interface FooterProps {
  onNavigate: (view: 'home' | 'app' | 'pricing' | 'privacy' | 'store' | 'stars') => void;
  onOpenTherapeuticSupport?: () => void;
  onOpenEarnStars?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onNavigate,
  onOpenTherapeuticSupport,
  onOpenEarnStars,
}) => {
  return (
    <footer className="dream-wave-footer w-full text-[#1E4A6D] text-xs mt-auto pt-10 pb-10" id="global-site-footer">
      <div className="shell max-w-6xl mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Brand Col */}
          <div className="space-y-3 md:col-span-1">
            <div className="flex items-center gap-2">
              <CelestialLogo size="sm" showText={true} showSubtitle={false} />
            </div>
            <p className="text-[12px] leading-relaxed text-[#1E4A6D]">
              專為香港廣東話設計的潛意識夢境宇宙。每一個夢，都是潛意識留給你的信。
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-900 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>絕不用於 AI 訓練・保證私隱安全</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="text-[12px] text-[#075985] underline underline-offset-2 cursor-pointer font-medium"
            >
              查看私隱政策
            </button>
            <p className="text-[12px] leading-relaxed text-[#1E4A6D]">
              未登入使用網頁版時，夢境記錄會儲存在你目前瀏覽器的本地儲存。登入後，夢境記錄會同步儲存到你的雲端帳戶，並經 HTTPS 傳輸。你可以隨時刪除單條夢境記錄，或清空本機已儲存的夢境記錄。
            </p>
          </div>

          {/* Navigation Col */}
          <div>
            <h4 className="text-[#0B3A5B] font-bold mb-3 text-xs tracking-wider uppercase">探索功能</h4>
            <ul className="space-y-2 text-[13px]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="text-[#0C4A6E] hover:text-[#075985] font-medium transition-colors cursor-pointer"
                >
                  首頁探索
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('app')}
                  className="text-[#0C4A6E] hover:text-[#075985] font-medium transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>我的夢境解碼</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('stars')}
                  className="text-[#0C4A6E] hover:text-amber-800 font-medium transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span>星星幣與方案</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('pricing')}
                  className="text-[#0C4A6E] hover:text-[#075985] font-medium transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span>👑 付費會員專區</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Shop & Resources */}
          <div>
            <h4 className="text-[#0B3A5B] font-bold mb-3 text-xs tracking-wider uppercase flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
              <span>選物店 & 資源</span>
            </h4>
            <ul className="space-y-2 text-[13px]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('store')}
                  className="text-emerald-800 hover:text-emerald-900 font-bold transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span>🛍️ 解夢選物店 (精油水晶)</span>
                </button>
              </li>
              {onOpenEarnStars && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenEarnStars}
                    className="text-amber-800 hover:text-amber-900 font-semibold transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    <span>睇片儲星任務</span>
                  </button>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={onOpenTherapeuticSupport}
                  className="text-[#0C4A6E] hover:text-[#075985] font-medium transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                  <span>廣東話專業心理支援熱線</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Security & Legal & FAQ (Rule 13) */}
          <div>
            <h4 className="text-[#0B3A5B] font-bold mb-3 text-xs tracking-wider uppercase flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-blue-600" />
              <span>條款與支援</span>
            </h4>
            <ul className="space-y-2 text-[13px]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('privacy')}
                  className="text-[#0C4A6E] hover:text-[#075985] font-semibold transition-colors cursor-pointer"
                >
                  私隱政策 (Privacy Policy)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('home');
                    setTimeout(() => {
                      document.getElementById('faq-accordion-section')?.scrollIntoView({ behavior: 'smooth' });
                    }, 100);
                  }}
                  className="text-[#0C4A6E] hover:text-[#075985] font-semibold transition-colors cursor-pointer"
                >
                  常見問題 FAQ
                </button>
              </li>
              <li>
                <span className="text-[#1E4A6D]">嚴格香港私隱條例 (PDPO) 遵循</span>
              </li>
              <li>
                <span className="text-[#1E4A6D]">絕不將夢境數據用於 AI 訓練</span>
              </li>
            </ul>
          </div>
        </div>

        {/* 心理安全提醒全域可見 (Rule 15) */}
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300/80 text-amber-950 text-xs mb-6 leading-relaxed">
          <p className="font-bold text-amber-900 flex items-center gap-1.5 mb-1">
            <span>⚠️ 重要提醒：</span>
          </p>
          <p className="text-[#12344D]" id="footer-full-disclaimer">
            ⚠️重要聲明：DreamWisdom 係基於榮格心理學嘅自我反思工具，並非醫療診斷，亦唔提供吉凶預測、算命服務。如果長期受惡夢、焦慮、失眠影響日常生活，建議聯絡香港註冊心理專業人士尋求協助。
          </p>
          <p className="text-[#12344D] mt-2 font-medium">
            絕不用於 AI 訓練・保證私隱安全
            {' '}
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="text-[#075985] underline underline-offset-2 cursor-pointer"
            >
              查看私隱政策
            </button>
          </p>
          <div className="mt-2 pt-2 border-t border-amber-200/80 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-amber-900 font-medium">
            <span>香港情緒支援熱線：</span>
            <span>📞 利民會即時通：3512 2626</span>
            <span>📞 香港撒瑪利亞防止自殺會：2389 2222</span>
            <span>📞 醫院管理局精神健康專線 (24小時)：2466 7350</span>
          </div>
          <p className="mt-2 text-[11px] text-[#12344D] font-medium">
            本平台只做自我反思工具，如有情緒困擾，請聯絡香港心理專業機構。
          </p>
        </div>

        <div className="pt-6 border-t border-sky-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-[#1E4A6D] text-[11px]">
          <p>© {new Date().getFullYear()} DreamWisdom｜廣東話記夢，透過榮格心理學解讀你嘅潛意識。版權所有。</p>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              隱私沙盒防護中 · 數據本地隨時可刪
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};
