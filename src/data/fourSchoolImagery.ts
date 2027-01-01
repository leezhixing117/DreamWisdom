export interface ImageryGroup {
  label: string;
  words: string[];
}

export interface ImagerySchool {
  id: string;
  name: string;
  subtitle: string;
  sources: string[];
  groups: ImageryGroup[];
}

export const FOUR_SCHOOL_IMAGERY: ImagerySchool[] = [
  {
    id: 'jung',
    name: '榮格分析心理學派',
    subtitle: '陰影、阿尼瑪/阿尼姆斯、自性、惡魔原型',
    sources: [
      '《人及其象徵》Man and His Symbols',
      '《原型與集體無意識》（榮格全集第9卷）',
      '《回憶·夢·反思》',
      '瑪麗-路易絲·馮·弗蘭茲《夢的道路》',
    ],
    groups: [
      {
        label: '原型詞',
        words: ['陰影', '阿尼瑪/阿尼姆斯', '人格面具', '自性', '惡魔', '英雄', '智慧老人', '神聖小孩'],
      },
      {
        label: '相關夢象',
        words: ['黑影', '陌生雙生', '面具', '曼陀羅', '迷宮', '深水', '蛇', '洞穴', '神殿', '十字路口', '圓形', '對立雙方'],
      },
    ],
  },
  {
    id: 'freud',
    name: '弗洛伊德潛意識派',
    subtitle: '身體意象、家庭人物、壓抑慾望',
    sources: ['《夢的解析》The Interpretation of Dreams', '《精神分析引論》'],
    groups: [
      {
        label: '身體意象',
        words: ['牙齒', '頭髮', '眼睛', '嘴巴', '手', '腳', '裸體', '傷口', '心臟'],
      },
      {
        label: '家庭人物',
        words: ['父親', '母親', '兄弟', '姊妹', '童年的自己', '已故親人'],
      },
      {
        label: '壓抑慾望',
        words: ['鎖住的房間', '隱藏的信件', '被禁止的門', '遲到', '追趕', '飛行', '考試', '掉牙'],
      },
    ],
  },
  {
    id: 'folk',
    name: '古典民俗夢占派',
    subtitle: '動物、食物、居家器物、傳統場景',
    sources: [
      '敦煌殘卷《新集周公解梦書》',
      '明代《夢林玄解》陳士元',
      '《黃帝內經》',
      '《左傳》（輔助）',
    ],
    groups: [
      {
        label: '動物',
        words: ['龍', '蛇', '虎', '魚', '鳥', '馬', '牛', '狗', '雞', '鼠', '龜', '鶴'],
      },
      {
        label: '食物',
        words: ['米飯', '魚肉', '酒', '水果', '茶', '粥', '糕點'],
      },
      {
        label: '居家器物',
        words: ['鍋', '碗', '床', '門', '井', '灶', '燈', '衣裳', '鏡子', '鑰匙'],
      },
      {
        label: '傳統場景',
        words: ['祠堂', '神枱', '祖屋', '河流', '山', '橋', '市集', '婚禮', '田地'],
      },
    ],
  },
  {
    id: 'modern',
    name: '現代夢境心理學派',
    subtitle: '車禍、墜落、被追趕、遲到、鏡子夢、現代生活場景',
    sources: [
      '凱利·布爾克利《A Field Guide to Dreams》',
      'Deirdre Barrett《The Committee of Sleep》',
      'Calvin Hall 夢境內容分析',
    ],
    groups: [
      {
        label: '常見現代夢',
        words: ['車禍', '墜落', '被追趕', '遲到', '鏡子夢'],
      },
      {
        label: '現代生活場景',
        words: ['地鐵', '辦公室', '手機', '飛機', '塞車', '電梯', '商場迷路', '醫院', '機場', '電腦當機', '找不到座位', '公開演講', '考試', '找不到出口'],
      },
    ],
  },
];
