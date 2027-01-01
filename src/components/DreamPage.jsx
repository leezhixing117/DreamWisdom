import React, { useState, useEffect } from 'react';
import { DreamActionButtons, QuestionForm } from '../DreamUIComponents.jsx';
import {
  getDreamAnalysis,
  saveDreamRecord,
  deepDreamAnalyze,
  startAdWatch,
  completeAdWatch,
  getMe,
  extractAnalysisText,
} from '../services/dreamApi.js';

export default function DreamPage({ initialDream = '' }) {
  const [dreamContent, setDreamContent] = useState(initialDream || '');
  const [quizAnswers, setQuizAnswers] = useState({ q1: '', q2: '', q3: '' });
  const [dreamStep, setDreamStep] = useState('input');
  const [userInfo, setUserInfo] = useState({ stars: 0, adWatchCount: 0, star_coins: 0, membership_active: false });
  const [currentDreamId, setCurrentDreamId] = useState(null);
  const [readingId, setReadingId] = useState('');
  const [basicReport, setBasicReport] = useState('');
  const [deepReport, setDeepReport] = useState('');
  const [loading, setLoading] = useState(false);
  const [saveHint, setSaveHint] = useState('');

  useEffect(() => {
    if (initialDream) setDreamContent(initialDream);
  }, [initialDream]);

  const fetchProfile = async () => {
    if (!localStorage.getItem('token')) return;
    try {
      const res = await getMe();
      const user = res.user || res;
      setUserInfo({
        stars: user.star_coins ?? user.stars ?? 0,
        star_coins: user.star_coins ?? user.stars ?? 0,
        adWatchCount: 0,
        email: user.email,
        membership_active: Boolean(user.membership_active),
      });
    } catch (err) {
      console.error('載入用戶資料失敗', err);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const persistRecord = async (analysisText) => {
    const token = localStorage.getItem('token');
    if (!token) {
      setSaveHint('解夢完成。登入後可把紀錄同步到你的夢境歷史。');
      return null;
    }
    try {
      const saveRes = await saveDreamRecord({ dreamContent, analysis: analysisText });
      setCurrentDreamId(saveRes._id);
      setSaveHint('夢境紀錄已儲存。');
      return saveRes;
    } catch (err) {
      setSaveHint(err.message || '分析已完成，但儲存紀錄失敗。');
      return null;
    }
  };

  const handleBasicAnalyze = async () => {
    if (!dreamContent.trim()) return alert('請輸入你的夢境內容');
    if (!localStorage.getItem('token')) return alert('請先用電郵登入。一般會員要先觀看廣告賺取星星幣。');
    setLoading(true);
    setSaveHint('');
    try {
      const res = await getDreamAnalysis({ dreamContent });
      const report = extractAnalysisText(res) || res.report || '';
      if (!report) throw { message: '解夢服務未有返回報告內容' };
      setBasicReport(report);
      setReadingId(res.reading_id || '');
      if (typeof res.remaining_stars === 'number') {
        setUserInfo((prev) => ({ ...prev, stars: res.remaining_stars, star_coins: res.remaining_stars }));
      }
      await persistRecord(report);
      setDreamStep('basicDone');
      fetchProfile();
    } catch (err) {
      alert(err.message || '基本解夢失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleQuizChange = (key, value) => {
    setQuizAnswers(prev => ({ ...prev, [key]: value }));
  };

  const handleSubmitQuiz = async () => {
    if (!quizAnswers.q1 || !quizAnswers.q2 || !quizAnswers.q3) {
      return alert('請填妥全部3條問題');
    }
    setDreamStep('quizDone');
  };

  const handleDeepAnalyze = async () => {
    setLoading(true);
    try {
      const res = await deepDreamAnalyze({
        dreamId: currentDreamId,
        reading_id: readingId,
        preliminary_interpretation: basicReport,
        dreamContent: `${dreamContent}\n\n請根據以下補充回答作深入解讀：\n1. ${quizAnswers.q1}\n2. ${quizAnswers.q2}\n3. ${quizAnswers.q3}`,
        quizAnswers,
      });
      const report = extractAnalysisText(res) || res.deepReport || res.report || '';
      if (!report) throw { message: '深度解夢未有返回報告內容' };
      if (typeof res.remaining_stars === 'number') {
        setUserInfo((prev) => ({ ...prev, stars: res.remaining_stars, star_coins: res.remaining_stars }));
      }
      setDeepReport(report);
      await persistRecord(report);
      fetchProfile();
    } catch (err) {
      alert(err.message || '深度解夢失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleWatchAd = async () => {
    setLoading(true);
    try {
      const session = await startAdWatch('ad_deep_sleep_herbal');
      const waitMs = Math.max(1, Number(session.duration_seconds) || 10) * 1000;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      const credited = await completeAdWatch(session.session_id);
      if (!credited?.success || credited.credited !== 1 || typeof credited.remaining_stars !== 'number') {
        throw { message: credited?.message || '伺服器未有確認星星幣入帳。' };
      }
      setUserInfo((prev) => ({
        ...prev,
        stars: credited.remaining_stars,
        star_coins: credited.remaining_stars,
        adWatchCount: (prev?.adWatchCount || 0) + 1,
      }));
    } catch (err) {
      alert(err.message || '觀看廣告獎星失敗');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '700px', margin: '3rem auto', padding: '0 16px' }}>
      <h2 style={{ textAlign: 'center', color: '#1e293b' }}>夢境解讀</h2>

      {dreamStep === 'input' && (
        <div style={{ marginTop: '20px' }}>
          <textarea
            value={dreamContent}
            onChange={(e) => setDreamContent(e.target.value)}
            placeholder="請詳細描述你的夢境..."
            rows={6}
            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', color: '#0f172a' }}
          />
        </div>
      )}

      {dreamStep === 'basicDone' && (
        <div style={{ marginTop: '20px' }}>
          <h4>基本解夢（資料庫對照）</h4>
          <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', whiteSpace: 'pre-wrap' }}>
            {basicReport}
          </div>
          {saveHint && <p style={{ color: '#475569', fontSize: '14px' }}>{saveHint}</p>}
          <QuestionForm answers={quizAnswers} onChange={handleQuizChange} />
          <button
            onClick={handleSubmitQuiz}
            disabled={loading}
            style={{ width: '100%', padding: '14px', marginTop: '10px', borderRadius: '8px', background: '#3b82f6', color: '#fff', border: 'none' }}
          >
            提交問卷，開啟深度解讀
          </button>
        </div>
      )}

      {dreamStep === 'quizDone' && basicReport && (
        <div style={{ marginTop: '20px' }}>
          <h4>基本解夢（資料庫對照）</h4>
          <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', whiteSpace: 'pre-wrap' }}>
            {basicReport}
          </div>
          {deepReport && (
            <>
              <h4 style={{ marginTop: '16px' }}>✨深度AI解讀報告</h4>
              <div style={{ padding: '12px', background: '#eff6ff', borderRadius: '8px', whiteSpace: 'pre-wrap' }}>
                {deepReport}
              </div>
            </>
          )}
          {saveHint && <p style={{ color: '#475569', fontSize: '14px' }}>{saveHint}</p>}
        </div>
      )}

      {!localStorage.getItem('token') ? (
        <p style={{ textAlign: 'center', marginTop: '16px', color: '#475569' }}>
          請先用電郵登入。一般會員登記後會先得到 3 顆星星幣，用作第一次基本解夢。
        </p>
      ) : (
        <DreamActionButtons
          userInfo={userInfo}
          dreamStep={dreamStep}
          onBasicAnalyze={handleBasicAnalyze}
          onDeepAnalyze={handleDeepAnalyze}
          onWatchAd={handleWatchAd}
        />
      )}

      {loading && <p style={{ textAlign: 'center', marginTop: '12px' }}>處理中...</p>}
    </div>
  );
}
