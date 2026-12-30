import React, { useState, useEffect } from 'react';
import { DreamActionButtons, QuestionForm } from '../DreamUIComponents.jsx';
import {
  getDreamAnalysis,
  saveDreamRecord,
  submitDreamQuiz,
  deepDreamAnalyze,
  watchAdGetStars,
  getMe,
  extractAnalysisText,
} from '../services/dreamApi.js';

export default function DreamPage({ initialDream = '' }) {
  const [dreamContent, setDreamContent] = useState(initialDream || '');
  const [quizAnswers, setQuizAnswers] = useState({ q1: '', q2: '', q3: '' });
  const [dreamStep, setDreamStep] = useState('input');
  const [userInfo, setUserInfo] = useState({ stars: 6, adWatchCount: 3, star_coins: 6 });
  const [currentDreamId, setCurrentDreamId] = useState(null);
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
        stars: user.star_coins ?? user.stars ?? 6,
        star_coins: user.star_coins ?? user.stars ?? 6,
        adWatchCount: 3,
        email: user.email,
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
    setLoading(true);
    setSaveHint('');
    try {
      const res = await getDreamAnalysis({ dreamContent });
      const report = extractAnalysisText(res) || res.report || '';
      if (!report) throw { message: '解夢服務未有返回報告內容' };
      setBasicReport(report);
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
    setLoading(true);
    try {
      await submitDreamQuiz({
        dreamContent: `${dreamContent}\n\n補充回答：\n1. ${quizAnswers.q1}\n2. ${quizAnswers.q2}\n3. ${quizAnswers.q3}`,
        dreamId: currentDreamId,
        answers: quizAnswers,
      });
      setDreamStep('quizDone');
    } catch (err) {
      alert(err.message || '提交問卷失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleDeepAnalyze = async () => {
    setLoading(true);
    try {
      const res = await deepDreamAnalyze({
        dreamId: currentDreamId,
        dreamContent: `${dreamContent}\n\n請根據以下補充回答作深入解讀：\n1. ${quizAnswers.q1}\n2. ${quizAnswers.q2}\n3. ${quizAnswers.q3}`,
        quizAnswers,
      });
      const report = extractAnalysisText(res) || res.deepReport || res.report || '';
      if (!report) throw { message: '深度解夢未有返回報告內容' };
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
      await watchAdGetStars();
      setUserInfo((prev) => ({
        ...prev,
        stars: Math.max(prev?.stars || 0, 3),
        adWatchCount: 3,
      }));
      fetchProfile();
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
          <h4>初步解夢報告</h4>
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
          <h4>初步解夢報告</h4>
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

      <DreamActionButtons
        userInfo={userInfo}
        dreamStep={dreamStep}
        onBasicAnalyze={handleBasicAnalyze}
        onDeepAnalyze={handleDeepAnalyze}
        onWatchAd={handleWatchAd}
      />

      {loading && <p style={{ textAlign: 'center', marginTop: '12px' }}>處理中...</p>}
    </div>
  );
}
