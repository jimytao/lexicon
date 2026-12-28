/**
 * Languages a learner may type as their native language, and how to recognise text
 * written in them. A language missing here still works: its name reaches the AI as typed
 * and its text is recognised by alphabet only.
 */

export type Script =
  | 'Latin' | 'Han' | 'Kana' | 'Hangul' | 'Cyrillic' | 'Arabic' | 'Hebrew' | 'Greek'
  | 'Devanagari' | 'Bengali' | 'Tamil' | 'Telugu' | 'Thai' | 'Lao' | 'Khmer' | 'Myanmar'
  | 'Georgian' | 'Armenian' | 'Other'

export interface KnownLanguage {
  /** English name, interpolated into prompts. */
  name: string
  /** Set when a built-in dictionary serves this language. */
  builtin?: 'zh' | 'vi' | 'en'
  aliases: string[]
  scripts: Script[]
  /** Latin script only: accented letters the language uses. */
  marks?: string
  /** English borrowed accented words from it (café, piñata), so for its speakers they are their own. */
  lender?: true
  /** Latin script only: one of these words is enough to recognise the language. */
  strong?: string
  /** Latin script only: function words; two different ones are needed. No everyday English words. */
  common?: string
}

export const KNOWN_LANGUAGES: readonly KnownLanguage[] = [
  { name: 'Chinese', builtin: 'zh', scripts: ['Han'], aliases: ['simplified chinese', 'mandarin', 'mandarin chinese', 'china', '中文', '汉语', '漢語', '国语', '國語', '普通话', '普通話', '简体中文', '简体', '中国', '中国語', '중국어'] },
  {
    name: 'Vietnamese', builtin: 'vi', scripts: ['Latin'], aliases: ['tiếng việt', 'tieng viet', 'vietnam', 'việt nam', '越南语', '越南語', '越南文', '越南', 'ベトナム語', '베트남어'], marks: 'àáâãèéêìíòóôõùúýăđơư',
    strong: 'chúng của điều được không muốn này người những nói tôi với',
    common: 'anh ban bạn cach cách cho cua của dieu điều dien diễn dat đạt em khong không la là muon muốn nay này noi nói toi tôi trong va và voi với xin',
  },
  { name: 'English', builtin: 'en', scripts: ['Latin'], aliases: ['british english', 'american english', '英语', '英語', '英文', '영어'] },
  { name: 'Traditional Chinese', scripts: ['Han'], aliases: ['taiwanese mandarin', '繁體中文', '繁体中文', '正體中文', '繁體', '臺灣中文', '台灣中文'] },
  { name: 'Cantonese', scripts: ['Han'], aliases: ['粤语', '粵語', '广东话', '廣東話', '広東語'] },
  { name: 'Japanese', scripts: ['Kana', 'Han'], aliases: ['日本語', '日本语', '日语', '日語', '日文', '日本', 'にほんご', 'ニホンゴ', 'nihongo', 'japan', '일본어'] },
  { name: 'Korean', scripts: ['Hangul'], aliases: ['한국어', '한국말', '조선말', 'korea', 'south korea', '韩语', '韓語', '韩文', '韓文', '韩国语', '韓国語', '韩国', '朝鲜语'] },
  { name: 'Russian', scripts: ['Cyrillic'], aliases: ['русский', 'русский язык', 'russia', '俄语', '俄語', '俄文', 'ロシア語', '러시아어'] },
  { name: 'Ukrainian', scripts: ['Cyrillic'], aliases: ['українська', 'українська мова', 'ukraine', '乌克兰语', '烏克蘭語', 'ウクライナ語'] },
  { name: 'Bulgarian', scripts: ['Cyrillic'], aliases: ['български', 'bulgaria', '保加利亚语'] },
  { name: 'Serbian', scripts: ['Cyrillic', 'Latin'], aliases: ['српски', 'srpski', 'serbia', '塞尔维亚语'], marks: 'čćžšđ' },
  { name: 'Mongolian', scripts: ['Cyrillic', 'Other'], aliases: ['монгол', 'mongolia', '蒙古语', '蒙古語'] },
  { name: 'Kazakh', scripts: ['Cyrillic', 'Latin'], aliases: ['қазақша', 'қазақ тілі', 'kazakhstan', '哈萨克语'], marks: 'äöüñğşūı' },
  { name: 'Arabic', scripts: ['Arabic'], aliases: ['العربية', 'عربي', '阿拉伯语', '阿拉伯語', '阿拉伯文', 'アラビア語', '아랍어'] },
  { name: 'Persian', scripts: ['Arabic'], aliases: ['فارسی', 'farsi', 'iran', '波斯语', '波斯語', 'ペルシア語'] },
  { name: 'Urdu', scripts: ['Arabic'], aliases: ['اردو', 'pakistan', '乌尔都语'] },
  { name: 'Hebrew', scripts: ['Hebrew'], aliases: ['עברית', 'israel', '希伯来语', '希伯來語', 'ヘブライ語'] },
  { name: 'Greek', scripts: ['Greek'], aliases: ['ελληνικά', 'ελληνικα', 'greece', '希腊语', '希臘語', 'ギリシャ語'] },
  { name: 'Hindi', scripts: ['Devanagari'], aliases: ['हिन्दी', 'हिंदी', '印地语', '印地語', 'ヒンディー語'] },
  { name: 'Marathi', scripts: ['Devanagari'], aliases: ['मराठी', '马拉地语'] },
  { name: 'Nepali', scripts: ['Devanagari'], aliases: ['नेपाली', 'nepal', '尼泊尔语'] },
  { name: 'Bengali', scripts: ['Bengali'], aliases: ['বাংলা', 'bangla', 'bangladesh', '孟加拉语', '孟加拉語'] },
  { name: 'Tamil', scripts: ['Tamil'], aliases: ['தமிழ்', '泰米尔语'] },
  { name: 'Telugu', scripts: ['Telugu'], aliases: ['తెలుగు', '泰卢固语'] },
  { name: 'Thai', scripts: ['Thai'], aliases: ['ไทย', 'ภาษาไทย', 'thailand', '泰语', '泰語', '泰文', 'タイ語', '태국어'] },
  { name: 'Lao', scripts: ['Lao'], aliases: ['ລາວ', 'ພາສາລາວ', 'laos', '老挝语'] },
  { name: 'Khmer', scripts: ['Khmer'], aliases: ['ខ្មែរ', 'ភាសាខ្មែរ', 'cambodian', 'cambodia', '高棉语', '柬埔寨语'] },
  { name: 'Burmese', scripts: ['Myanmar'], aliases: ['မြန်မာ', 'မြန်မာဘာသာ', 'myanmar', '缅甸语', '緬甸語'] },
  { name: 'Georgian', scripts: ['Georgian'], aliases: ['ქართული', '格鲁吉亚语'] },
  { name: 'Armenian', scripts: ['Armenian'], aliases: ['հայերեն', 'armenia', '亚美尼亚语'] },
  {
    name: 'French', scripts: ['Latin'], aliases: ['français', 'francais', 'france', '法语', '法語', '法文', 'フランス語', '프랑스어'], marks: 'éèêëàâçîïôùûüÿœæ', lender: true,
    strong: "bonjour merci voudrais voulez c'est n'est j'ai qu'est vous je", common: 'nous ne allez avec une est pas dans suis sont mais que qui les des du elle ils sur très tu et un le la mon bien aussi sais',
  },
  {
    name: 'German', scripts: ['Latin'], aliases: ['deutsch', 'germany', '德语', '德語', '德文', 'ドイツ語', '독일어'], marks: 'äöüß', lender: true,
    strong: 'ich nicht danke bitte möchte guten auch', common: 'der die das und ist ein eine einen einem morgen geht wie sind mit für von wir sie heute aber zu dir mir kann habe es sehr',
  },
  {
    name: 'Spanish', scripts: ['Latin'], aliases: ['español', 'espanol', 'castellano', 'spain', '西班牙语', '西班牙語', '西班牙文', 'スペイン語', '스페인어'], marks: 'áéíóúüñ', lender: true,
    strong: 'hola gracias quiero usted porque estoy pero', common: 'como está estás estas para una que los las por el la ir fiesta muy es tengo con un mi yo cómo qué del esto cosa',
  },
  {
    name: 'Italian', scripts: ['Latin'], aliases: ['italiano', 'italy', '意大利语', '意大利語', '義大利語', '意大利文', 'イタリア語', '이탈리아어'], marks: 'àèéìíîòóùú',
    strong: 'grazie buongiorno vorrei perché gli voglio', common: 'sono una con non che il la questa questo sera molto di della un ho vuoi cosa anche io è ma',
  },
  {
    name: 'Portuguese', scripts: ['Latin'], aliases: ['português', 'portugues', 'portugal', 'brazil', 'brasil', '葡萄牙语', '葡萄牙語', '葡萄牙文', 'ポルトガル語', '포르투갈어'], marks: 'ãõáâàéêíóôúüç', lender: true,
    strong: 'obrigado obrigada não você uma coisa', common: 'eu quero para com que os um está ir muito mas por isso meu minha ele ela bom dia é',
  },
  {
    name: 'Dutch', scripts: ['Latin'], aliases: ['nederlands', 'netherlands', '荷兰语', '荷蘭語', 'オランダ語'], marks: 'ëïéèö',
    strong: 'dankjewel alstublieft goedemorgen', common: 'het een niet ik dat zijn maar voor wat jij naar ook deze heb kan',
  },
  {
    name: 'Swedish', scripts: ['Latin'], aliases: ['svenska', 'sweden', '瑞典语', '瑞典語', 'スウェーデン語'], marks: 'åäöé',
    common: 'jag är och det inte att som vill har med på för vad du kan',
  },
  {
    name: 'Danish', scripts: ['Latin'], aliases: ['dansk', 'denmark', '丹麦语', '丹麥語'], marks: 'æøåé',
    common: 'jeg er og det ikke som vil har med på hvad du kan af',
  },
  {
    name: 'Norwegian', scripts: ['Latin'], aliases: ['norsk', 'bokmål', 'norway', '挪威语', '挪威語'], marks: 'æøåéò',
    common: 'jeg er og det ikke å som vil har med på hva du kan av',
  },
  {
    name: 'Finnish', scripts: ['Latin'], aliases: ['suomi', 'finland', '芬兰语', '芬蘭語'], marks: 'äöå',
    strong: 'kiitos minä sinä', common: 'ja ei se että olen haluan mutta hän',
  },
  {
    name: 'Polish', scripts: ['Latin'], aliases: ['polski', 'poland', '波兰语', '波蘭語', 'ポーランド語'], marks: 'ąćęłńóśźż',
    strong: 'dziękuję cześć jestem', common: 'nie się na że jak chcę dzień dobry mam',
  },
  {
    name: 'Czech', scripts: ['Latin'], aliases: ['čeština', 'cestina', 'česky', '捷克语', '捷克語'], marks: 'áčďéěíňóřšťúůýž',
    strong: 'děkuji dobrý', common: 'je se na že jak chci jsem není',
  },
  {
    name: 'Hungarian', scripts: ['Latin'], aliases: ['magyar', 'hungary', '匈牙利语', '匈牙利語'], marks: 'áéíóöőúüű',
    strong: 'köszönöm vagyok', common: 'nem és egy az hogy ez',
  },
  {
    name: 'Romanian', scripts: ['Latin'], aliases: ['română', 'romana', 'romania', '罗马尼亚语', '羅馬尼亞語'], marks: 'ăâîșşțţ',
    strong: 'mulțumesc vreau', common: 'nu și este sunt pentru că un cu mai la din',
  },
  {
    name: 'Turkish', scripts: ['Latin'], aliases: ['türkçe', 'turkce', 'turkey', 'türkiye', '土耳其语', '土耳其語', 'トルコ語', '터키어'], marks: 'çğıöşüâîû',
    strong: 'teşekkürler merhaba istiyorum değil', common: 'bir ve bu için çok ben ne var mı gibi',
  },
  {
    name: 'Indonesian', scripts: ['Latin'], aliases: ['bahasa indonesia', 'indonesia', '印尼语', '印尼語', '印度尼西亚语', 'インドネシア語', '인도네시아어'],
    strong: 'terima kasih tidak saya', common: 'yang dan ini itu untuk dengan ada mau aku kamu bisa dari ingin',
  },
  {
    name: 'Malay', scripts: ['Latin'], aliases: ['bahasa melayu', 'melayu', 'malaysia', '马来语', '馬來語', 'マレー語'],
    strong: 'terima kasih tidak saya', common: 'yang dan ini itu untuk dengan ada mahu aku awak boleh dari nak',
  },
  {
    name: 'Filipino', scripts: ['Latin'], aliases: ['tagalog', 'philippines', '菲律宾语', '菲律賓語', '他加禄语', 'フィリピン語'], marks: 'ñ',
    strong: 'salamat ako', common: 'gusto hindi ang ng mga sa na ko mo ay ito kumusta',
  },
]

/** Longest name accepted; it is repeated many times inside every prompt. */
const MAX_NAME_LENGTH = 40

/** One line, without characters that would break the JSON schemas it is written into. */
export function cleanLanguageName(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const line = raw.replace(/["\\{}<>`]/g, '').replace(/[\p{C}\s]+/gu, ' ').trim()
  return [...line].slice(0, MAX_NAME_LENGTH).join('').trim()
}

const key = (name: string) => name.normalize('NFC').toLowerCase()

const BY_ALIAS = new Map(
  KNOWN_LANGUAGES.flatMap((language) => [language.name, ...language.aliases].map((alias) => [key(alias), language] as const)),
)

export function findKnownLanguage(name: string): KnownLanguage | undefined {
  return BY_ALIAS.get(key(cleanLanguageName(name)))
}

/** Like findKnownLanguage, and also sees the French in "Canadian French". */
export function findRelatedLanguage(name: string): KnownLanguage | undefined {
  return findKnownLanguage(name)
    ?? cleanLanguageName(name).split(/[^\p{L}\p{M}]+/u).map((word) => BY_ALIAS.get(key(word))).find(Boolean)
}
