import type { RetrievedDataResult } from './dreamMaster';

const DISCLAIMER = '呢段只係根據資料庫已有嘅意象、主題同典籍資料整理，方便你對照自己個夢。唔係算命，亦唔係命運預測。';

function clip(text: string, max = 180): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max).trim() + '…';
}

export function generateBasicDatabaseReading(cleanedDream: string, retrieved: RetrievedDataResult): string {
  const lines: string[] = [];
  lines.push('【基本解夢】');
  lines.push('以下內容只用資料庫入面已有嘅資料，用簡單文字幫你對照呢個夢。呢一步唔會呼叫語言模型。');
  lines.push('');
  lines.push('你寫低嘅夢：');
  lines.push(cleanedDream);
  lines.push('');

  if (retrieved.symbols.length > 0) {
    lines.push('資料庫對照到嘅意象：');
    for (const symbol of retrieved.symbols) {
      const meaning = clip(symbol.primary_meaning || symbol.cultural_meaning || '資料庫有呢個意象，但未有更長說明。');
      lines.push(`- ${symbol.symbol_name}：${meaning}`);
    }
  } else {
    lines.push('資料庫暫時未對照到明確意象。你可以再補充夢入面嘅人物、場景同情緒，方便之後再對照。');
  }

  lines.push('');
  if (retrieved.themes.length > 0) {
    lines.push('資料庫對照到嘅主題：');
    for (const theme of retrieved.themes) {
      lines.push(`- ${theme.theme_name}：${clip(theme.psychological_meaning)}`);
    }
  } else {
    lines.push('資料庫暫時未對照到明確主題。');
  }

  lines.push('');
  if (retrieved.booksAndRules.length > 0) {
    lines.push('資料庫參考資料：');
    for (const book of retrieved.booksAndRules) {
      lines.push(`- 《${book.source_title}》：${clip(book.snippet, 160)}`);
    }
  } else {
    lines.push('資料庫暫時未配對到參考典籍片段。');
  }

  lines.push('');
  lines.push('你可以先用以上對照，睇吓邊啲畫面同而家生活感受有關。如果想再深入整理，可以再消耗星星幣做深度解夢同分析。');
  lines.push('');
  lines.push(DISCLAIMER);
  return lines.join('\n');
}

export const BASIC_READING_DISCLAIMER = DISCLAIMER;
