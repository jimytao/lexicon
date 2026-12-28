# 05 — React 组件树与状态管理

## 2026-10-29 核验后的学习联系

- `ProfileInsightChip` 文案改为“学习联想 / Learning connection”，仍只在有经校验的文本时挂载，不增加常驻卡片。支持可选回顾、结构对比或一句延伸，不要求每次给表现评价。
- `AiChatBox` 的 context 可是订正版，但 routeQuery 始终是提交原文；`askQuestion` 分别标记两者，`recordAiChatEvent` 保存原始 routeQuery 作为事件上下文。
- `AiFullResult` / `PhraseResult` 增 `profileInsightVersion`；代码写入当前版本 4，缓存读取保留旧分析，隐藏版本不是 4 的提示。
- `WeaknessPattern` 增由程序维护的 `verifiedProductionIds` / `verifiedProductionTexts`，禁止从模型负载直接采纳；详见 `08` 和 `12`。

## 组件树总览

```
<App>
├── 底部导航（3 Tab，i18n）        # Dict / Image / Settings；首次挂载后 hidden 保活
└── <main>
    │
    ├── (view === 'dictionary')
    │   ├── <SearchBar /> + <SegmentedControl />   # IN/OUT 方向钮 + Instant / AI / Core
    │   └── 条件渲染
    │       ├── <ResultView />         # 词库命中 + Instant/AI (+ LexiconMemoryBadge 只读 + ProfileInsightChip)
    │       ├── <CoreCognitiveView />  # Mode 3 Core（Usage Image + WordGraph + WordChoice…；无置顶 NativeMind）
    │       ├── <AiFullView />         # 词库无结果全量查词 (+ Badge 只读)
    │       └── <PhraseView />         # 词组/句子；Lookup vs Core 分轨（Core：感觉/情绪附释义；wordChoice 可拖）
    │           └── 共用 <SectionHeading />  # 结果页板块标题（无色点/无 AI pill/无 emoji）
    │
    ├── (view === 'translate')
    │   └── <ImageTranslateView />
    │       ├── <ImageViewer />            # 列表模式：原始比例允许 pan-y；放大后接管平移
    │       ├── <TranslationList />        # 当前图片的逐条译文
    │       └── <CameraModal />            # Web / Desktop 摄像头实时拍照模态框
    │
    └── (view === 'settings')
        └── <SettingsView />           # Group + Accordion + ProfileModal
            └── <ProfileModal />       # 同一 Profile 按 IN/OUT 展示；显示待归纳数量与诚实的近期热度标签

### Profile 细化（Direction A + G，2026-09-07）

- **`src/utils/profileHeat.ts`**（纯函数）：`recencyWeight` / `weaknessHeat` / `weaknessTier` / `sortActiveByHeat` / `hotWeaknesses(limit=3)` + `DEFAULT_CONFIDENCE = 0.2`。详见 `08-ai-learning-system-and-profile.md` §4.2.1。
- **`WeaknessPattern`** 新增可选 `confidence?: number`（0–1）+ `lastExposedAt?: string`（ISO）；`getProfile()` 读时回填。
- **`buildProfilePromptContext(variant, route, learnerLanguage)`**（`src/services/profile.ts`）：compact 只注入同方向同词典语言的 hot 弱点（≤3）与近期探索（≤2）；full 注入 active 弱点（≤6）与探索（≤3）；mastered 不进入 live prompt。详见 `08` §4.2.2。
- **`AiFullResult` / `PhraseResult`** 新增可选 `profileInsight?: string`（AI 按需返回对象，经 gateProfileInsight 后保存文本，不直接透传）。
- **`<ProfileInsightChip insight dismissKey onOpen />`**（`src/components/ResultView/ProfileInsightChip.tsx`）：结果头部浅色 chip，`sessionStorage` 记 dismiss；挂载于 `ResultView/index.tsx`（App 传 `combinedResult?.lookup?.profileInsight`）+ `AiFullView` / `CoreCognitiveView` / `PhraseView`。

### IN / OUT 学习方向（2026-09-24）

- `SearchBar` 左侧方向胶囊替代静态放大镜：只呈现当前 `IN ↓` 或 `OUT ↑`，输入为空或英语时可单击切换；输入母语时锁定为 OUT，其他语言显示「—」（`directionLock`），此时单击不改变用户自己的选择。单击后把焦点还给 textarea；不会增加提交步骤。方向按钮按下时不主动夺走鼠标焦点，textarea 重新聚焦会取消尚未执行的 200ms blur 任务；延迟关闭前还会复核真实 DOM 焦点，因此连续切换方向时历史记录保持稳定。
- `resolveLearningRoute(query, selectedDirection, dictionaryRoutingSettings)` 返回 `'in' | 'out' | 'irrelevant'`，并服从单词 / 短语 / 句子的英英覆盖：英文使用手动方向，母语固定 `out`，英英没有母语；第三语言与非语言内容仍为 irrelevant。
- `App.handleWordSelect` 在 hydration / DB 查询前捕获 `directionSnapshot`，并把解析出的 route 显式传给 `triggerCombinedLookup` / `triggerCombinedPhraseQuery`；提交后再切换胶囊只影响下一条查询。
- **历史方向（2026-12-20）**：查询时把 route 写入 `HistoryEntry.direction`（`historyTag`：irrelevant 不带标签，并清除旧标签）；`HistoryList` 按同一规则校正旧标签的显示；点开历史由 `resolveSubmitDirection(word, true)` 取当时方向并让按钮显示它，换成别的词后恢复用户自己的选择。`HistoryList` 用中性小字显示 IN / OUT。四条入口（普通搜索、历史、✨、标签切换）都经 `beginSearchRoute` 固定方向，勿直接读 `learningDirection`。详见 `13-history-direction-tag.md`。
- `resolveLearnerLanguagePolicy(query, settings)` 从同一有效词典给出 `zh` / `vi` / `en` Profile 身份。`ProfileModal` 使用一个 `UserLanguageProfile`，但证据按 IN / OUT + learnerLanguage 隔离；手动归纳按钮显示真实 pending 数，0 条时显示最新并禁用。
- `ProfileInsightChip` 需要 `direction`，并优先用 App 保存的 `learningRoute` 快照复核；兼容回退才用 `routeQuery`（原始查询，而非 AI 修正后的英文）重新解析。旧缓存没有方向元数据时保持隐藏。

# SHELVED（未挂载，勿接回导航 / 结果页）
# ├── <MemoryView />
# ├── <AILearningDigestCard />
# └── <UserNoteEditor />              # DB API 保留；结果页不挂载
```

### 图片翻译多图阅读定位

- `ImageTranslateView` 的图片仍使用 `sticky top-safe`；图片与当前译文列表位于同一个非 sticky `readingSection` 中，保证 sticky 的有效范围覆盖整份当前译文。
- 用户通过缩略图或左右按钮切图时，滚动目标是 `readingSection` 的自然文档位置减去 sticky safe-area top，而不是第一条译文本身。此时顶部语言/操作区已滑出，第一条译文仍完整排在图片下面。
- 外层实际滚动容器是 `App.tsx` 的 `h-screen overflow-y-auto` 容器，禁止改用 `window.scrollTo()`。设置页等各 Tab 根节点也不得再加 `max-h-screen overflow-y-auto`：外层有 `pb-safe`，底部安全区不为 0 时会同时出现两条滚动条。
- `ImageViewer` 在 compact 列表模式且未放大时使用 `touch-action: pan-y`；放大后改为 `none`，避免图片查看手势与页面滚动互相抢占。

### 查词模式滚动位置

- Instant、AI Lookup 与 Pure Core 共用 `App.tsx` 的外层滚动容器，但同一次查询内通过 `modeScrollPositionsRef` 分别保存 `scrollTop`。
- 点击分段控件时先记录离开模式的位置；目标模式完成 React 提交后，由 `useLayoutEffect` 无动画恢复。未访问模式默认位置为 0。
- 新搜索、历史词条跳转与强制 AI 查询会清空三种模式的位置，防止上一个词的阅读进度污染新结果。
- 若目标模式当前内容高度变短，恢复值会钳制到可滚动范围内。

## Zustand Store 设计

### searchStore

```ts
// src/stores/searchStore.ts
import { create } from 'zustand'

interface SearchStore {
  query: string              // 搜索框当前内容
  queryType: QueryType       // 'word' | 'phrase' | 'sentence'，setQuery 时自动推断
  suggestions: SuggestItem[] // 补全列表
  mode: Mode                 // 'instant' | 'ai'
  learningDirection: LearningDirection // 按钮显示的方向，也是下一次查询使用的方向：'in' | 'out'
  historyReplay: { word; returnTo } | null // 正在显示某条历史的方向；returnTo 是用户自己的选择
  setQuery: (q: string) => void
  setQueryType: (t: QueryType) => void
  setMode: (m: Mode) => void
  setLearningDirection: (d: LearningDirection) => void // 用户选择，同时结束回放
  openHistoryDirection: (word: string, stored?: LearningDirection) => void
  leaveHistoryDirection: (nextQuery: string) => void // setQuery / clear 自动调用；同词不离开
  setSuggestions: (s: SuggestItem[]) => void
  clear: () => void
}

// detectQueryType(input): 含标点或 ≥5 词 → sentence，含空格 → phrase，其余 → word
// setQuery 内部自动调用 detectQueryType
```

### resultStore

```ts
// src/stores/resultStore.ts
import { create } from 'zustand'

type AiStatus = 'idle' | 'loading' | 'success' | 'error'

interface ResultStore {
  wordResult: WordResult | null
  relatedPhrases: SuggestItem[]
  aiAnalysis: AiAnalysis | null
  aiFullResult: AiFullResult | null      // AI 全量查词结果（词库缺失时）
  phraseResult: PhraseResult | null      // AI 词组/句子查询结果
  // chat 已迁至 chatStore（persist lexicon-chat）；key = cognitiveCacheKey(word, lookup|core)
  aiStatus: AiStatus
  aiError: string | null
  aiCache: Map<string, AiAnalysis>
  aiFullCache: Map<string, AiFullResult>
  phraseCache: Map<string, PhraseResult>
  // 2026-12-21：getCachedCombined / getCachedCombinedPhrase / getCachedAiFull 接受可选 route，
  // 结果的 learningRoute 与之不同则返回 null（旧缓存无该字段照常命中）；beginCombined / showCombinedDraft 同样记录与比对

  setWordResult: (r: WordResult | null) => void  // 同时重置 aiFullResult/phraseResult
  setRelatedPhrases: (phrases: SuggestItem[]) => void
  setAiStatus: (s: AiStatus) => void
  setAiAnalysis: (word: string, a: AiAnalysis) => void
  setAiFullResult: (word: string, r: AiFullResult) => void
  setPhraseResult: (key: string, r: PhraseResult) => void
  setAiError: (e: string) => void
  getCachedAi: (word: string) => AiAnalysis | null
  getCachedAiFull: (word: string) => AiFullResult | null
  getCachedPhrase: (key: string) => PhraseResult | null
  reset: () => void
}
```

### settingsStore

```ts
// src/stores/settingsStore.ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface SettingsStore {
  aiProvider: string              // 选中的服务商 id（如 'gemini'、'openai'、'custom'）
  aiEndpoint: string
  aiModel: string
  aiApiKeys: Record<string, string>  // 按 providerId 存储，如 { gemini: 'AIza...' }
  historyEnabled: boolean
  appearance: 'light' | 'dark' | 'system'  // 外观偏好；system 跟随 OS；persist
  webSearchEnabled: boolean          // 联网搜索总开关；OFF（非 === true）时 performWebSearch/searchWebImage 直接返回空，不发请求
  searchProvider: 'tavily' | 'brave' // 联网搜索服务商（按钮式选择，语义同 aiProvider），默认 'tavily'
  searchApiKeys: Record<string, string> // 按 searchProvider 存储，如 { tavily: 'tvly-...', brave: 'BSA...' }
  tavilyApiKey: string               // @deprecated 旧字段；与 searchApiKeys.tavily 双写，merge 时迁移
  maxExercises: number            // 练习题数，1–10，默认 5
  customNativeLanguage: string // mainDictionary 为 other 时的母语，用户自填
  mainDictionary: 'en-zh' | 'en-vi' | 'en-en' | 'other' // 默认词典；Monolingual 按查询类型临时覆盖为英英
  defaultLearningDirection: LearningDirection // 搜索栏初始方向，默认 'in'
  chatRichContextDefault: boolean  // Chat 默认开启完整语境
  pronunciationAccent: 'uk' | 'us' // 默认发音口音偏好
  autoPlayPronunciation: boolean  // 查词时自动播放发音
  setAiProvider: (v: string) => void
  setAiEndpoint: (v: string) => void
  setAiModel: (v: string) => void
  setApiKeyForProvider: (providerId: string, key: string) => void
  setHistoryEnabled: (v: boolean) => void
  setWebSearchEnabled: (v: boolean) => void
  setSearchProvider: (v: 'tavily' | 'brave') => void
  setSearchApiKeyForProvider: (providerId: 'tavily' | 'brave', key: string) => void
  setAppearance: (v: 'light' | 'dark' | 'system') => void
  setMaxExercises: (v: number) => void
  setMainDictionary: (v: 'en-zh' | 'en-vi' | 'en-en' | 'other') => void
  setCustomNativeLanguage: (v: string) => void
  setDefaultLearningDirection: (v: LearningDirection) => void
  setChatRichContextDefault: (v: boolean) => void
  setPronunciationAccent: (v: 'uk' | 'us') => void
  setAutoPlayPronunciation: (v: boolean) => void
}

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      aiProvider: '',
      aiEndpoint: import.meta.env.VITE_AI_ENDPOINT ?? '',
      aiModel: import.meta.env.VITE_AI_MODEL ?? 'gemini-2.0-flash',
      aiApiKeys: {},
      historyEnabled: true,
      appearance: 'system',
      maxExercises: 5,
      defaultLearningDirection: 'in',
      setAiProvider: (aiProvider) => set({ aiProvider }),
      setAiEndpoint: (aiEndpoint) => set({ aiEndpoint }),
      setAiModel: (aiModel) => set({ aiModel }),
      setApiKeyForProvider: (providerId, key) =>
        set((state) => ({ aiApiKeys: { ...state.aiApiKeys, [providerId]: key } })),
      setHistoryEnabled: (historyEnabled) => set({ historyEnabled }),
      setAppearance: (appearance) => set({ appearance }),
      setMaxExercises: (maxExercises) => set({ maxExercises }),
    }),
    {
      name: 'lexicon-settings',
      // merge: legacy `darkMode: boolean` → appearance light|dark；无值则 system
      //        legacy `tavilyApiKey: string` → searchApiKeys.tavily
    }
  )
)
```

- `setAiProvider(id)` 只恢复 `aiModels[id]`，未配置时设为空；不继承上一 provider 的模型。`setAiModel` 同时写当前 `aiModel` 与对应 `aiModels[id]`。Settings 的模型列表 / 测试连接结果绑定 provider、endpoint、key（测试另含 model）；配置变化时隐藏旧状态并取消旧请求。
- `AiChatBox` 把 `askQuestion` 的 `onDelta` 流式片段累积到本地 `streamingText` 并以 `ChatMarkdown` 渲染（未收到首段前显示 thinking 动画）；完成后仍以完整回复写入 chatStore / DB。`settingsStore.aiSpeedFirst`（默认 true）控制前台速度优先梯子，Settings 在 AI Provider 区下方提供开关。
- `AiChatBox` 收到 `askQuestion` 的可选 metadata 回调后，将 `reasoningContent / aiProvider / aiModel` 与 assistant `ChatMessage` 一起保存；仅用于 Kimi 的同模型协议回放，不渲染到对话正文、不进入学习者事件。旧 JSON 对话仍兼容，不修改 DB 表结构。
- `AiFullView` / `CoreCognitiveView` / `PhraseView` 在 loading 时可通过 `shouldShowAiPreview` 展示当前 partial skeleton 的只读词义 / 译文；完整模块、补全、练习和 Chat 仍等正式半结果。不要把 pending 清空或把预览当最终 success 来实现早显示。
- 导出纯函数 `resolveSearchApiKey({ searchProvider, searchApiKeys, tavilyApiKey })` → 返回「当前联网搜索服务商」对应的 Key（含旧 `tavilyApiKey` 兼容）。`ai.ts` 的 `getConfig()` 与 `SettingsView` / `MeaningList` 均经此解析，不要各自读 `searchApiKeys[...]`。
- 联网搜索是否发请求，唯一入口在 `ai.ts` 的 `webSearchReady(config)`：`webSearchEnabled === true && searchApiKey.length > 0`。开关切换**不**触碰结果缓存。
- `ai.ts` 的 `searchFetch(url, init)`：4 个搜索函数专用的 `fetch`——`isTauri()` 时动态 import `@tauri-apps/plugin-http` 的 `fetch`（Rust 发请求、无 CORS，Brave 桌面端靠它），否则全局 `fetch`（Capacitor 上已是原生）；插件加载失败回退全局 `fetch`。
- `searchWebImage(query)` 返回 `string[]`（按可靠度排序的候选图 URL，`[]` = 无）。`MeaningList` 逐个 `<img>` 尝试，`onError` 按 `failedSrc` 幂等前进，全挂 → 「无图 / Reload」。

### appearance（主题解析）

```ts
// src/services/appearance.ts
export type AppearanceMode = 'light' | 'dark' | 'system'
export function resolveDark(appearance, systemPrefersDark?): boolean
export function applyDocumentAppearance(isDark: boolean): void
export function subscribeSystemPrefersDark(onChange): () => void
export async function syncNativeWindowTheme(appearance): Promise<void> // Tauri setTheme；Web/Capacitor no-op
```

- `App.tsx`：按 `appearance` 同步 `html.dark` + `color-scheme`；`system` 时监听 `matchMedia`
- `useResolvedDark()`：POS badge 等 JS 分支用
- 首屏：`index.html` 内联脚本处理 `appearance` / 旧 `darkMode` + system

### historyStore

```ts
// src/stores/historyStore.ts
// 独立于 DBService，完全在 localStorage 持久化，最多保留 100 条

interface HistoryEntry {
  word: string
  lookupAiMode: AiMode
  coreAiMode: AiMode
  direction?: LearningDirection  // 最近一次查询的 IN / OUT；旧记录没有，不猜测
}

interface HistoryStore {
  words: HistoryEntry[]
  add: (word, aiMode?, cognitive?, direction?) => void   // 置顶，去重；省略 direction 则保留原方向
  upgrade: (word, aiMode, cognitive?, direction?) => void // 不改已有条目的方向，仅新建时写入
  remove: (word: string) => void
  clear: () => void
}

// persist key: 'lexicon-history'
```

## 核心自定义 Hook

### useSearch

`skipNextSuggestRef` 保存已提交的归一化查询或 `null`，只跳过同次提交造成的回填；不同前缀必须正常请求补全，清空输入时重置。这样重复搜索同词后一次粘贴新前缀也能出现词典联想（执行记录 S01）。

```ts
// src/hooks/useSearch.ts
// 负责：debounce 查询补全 + 按 queryType 分支处理查词

export function useSearch() {
  // 300ms debounce 触发补全（单词模式排除词组，词组模式匹配词组）

  // selectWord 流程：
  // 1. detectQueryType(word) → word / phrase / sentence
  // 2. sentence → 不查词库，直接 AI 词组查询，自动切 AI mode
  // 3. phrase → 先 db.lookup，无结果则 AI 词组查询，自动切 AI mode
  // 4. word → 先 db.lookup，无结果则 AI 全量查词，自动切 AI mode
  // 5. 有结果 → 正常流程（AI mode 下触发 analyzeWord）

  return { query, setQuery, selectWord }
}
```

### useAiLookup

```ts
// src/hooks/useAiLookup.ts
// 负责：调用 AI API，管理 AbortController + generation gate（旧单请求路径）与按查询分轨的 inflight 表（双半请求），写入 cache
// 导出：

export function useAiLookup() {
  // trigger(word, meanings) — 标准 AI 分析（词库有结果时）
  // triggerFullLookup(word) — AI 全量查词（词库无结果时）；30s 超时 → setAiError
  // triggerPhraseQuery(phrase) — AI 词组/句子查询
  // repairCollocationNotes / repairConceptExamples — 只补缺失释义
  // triggerCombinedLookup / triggerCombinedPhraseQuery(q, forceRefresh, tag) — 双半请求：
  //   每次有独立请求 id；同查询进行中则挂回（不重发），forceRefresh（Try Again / ⭐）换新 id 并 abort 旧请求；
  //   换查询不取消旧请求（后台写完自己的缓存），最多 3 个查询并行，超出取消最早的；45 s 整体超时
  // triggerForceAi(word, route) — ✨ / Ctrl+Enter / Cmd+Enter。固定 tag `bypass`，
  //   并记下当前查询的通道。屏幕上已有词库结果时也不把义项写进 prompt。
  // rememberSearchLane / searchLaneTag — 普通搜索记 `normal`；强制 AI 之后的
  //   Try Again 和 Lookup↔Core 切换沿用 `bypass`，避免重发时又读到 wordResult。
  // cancelAi() — Instant 切回 / 语言路由变化：取消全部（含后台查询），作废 generation
  // 超时与用户取消经 classifyAiRequestError 区分；失败半的真实原因写入 aiHalfErrors

  return {
    trigger, triggerFullLookup, triggerPhraseQuery,
    triggerForceAi, rememberSearchLane, searchLaneTag,
    repairCollocationNotes, repairConceptExamples, cancelAi,
  }
}
```

相关纯函数（可单测）：`utils/abortSignal.ts`、`aiRequestErrors.ts`、`aiRequestGate.ts`、`historyTrack.ts`、`resultAiVisibility.ts`。

### useComposerFlowLayout

```ts
// src/hooks/useComposerFlowLayout.ts
// 负责：SearchBar 输入框的多行排版 —— 文字满宽、右下角按钮只遮最后一行

export function useComposerFlowLayout(value, { gap, maxHeight, collapsed }) {
  // 用隐藏镜像 div（复制 textarea 的字体 / 内边距 / 内容宽度）测量：
  //   1. 文字总高度 → textarea 高度
  //   2. 末尾零宽标记的 x 坐标 → 最后一行末尾是否顶到按钮
  // collides → reserveHeight 撑出一行空白供按钮占位；文字继续在上方满宽流动
  // 下沉量由实测几何推导（按钮胶囊比行高高出多少就沉多少），按钮改尺寸自动适配
  // collapsed（失焦）且内容多行 → 只把可视高度压回一行、scrollTop 归零、圆角回胶囊，
  //   value 完全不动；重新聚焦时 effect 以 collapsed=false 重跑，版式原样恢复

  return { textareaRef, mirrorRef, actionsRef, containerRef, reserveHeight, isMultiLine, isCollapsed }
}
```

**SearchBar 折叠交互**：`collapsed: !isFocused`。失焦（blur 后 200ms，让点击建议项不误触）→ 收成一行；
再次聚焦 → 展开，光标落到**文本末尾**并滚到底（长文不再 `select()`，避免一个按键清空全文）；
单行短查询仍保持原来的 `select()` 全选。光标定位放在 `useLayoutEffect` 里（声明在本 hook 之后），
必须等 hook 先把高度撑回去，否则 scrollTop 会被随后的高度变更重置。
blur 延迟由 `createCancelableDelay()` 管理；focus 必须取消旧任务，回调执行前必须检查 `document.activeElement`，禁止让过期 blur 把仍有真实光标的输入框标记为失焦。
单行或失焦折叠状态使用 `items-center`，展开的多行状态使用 `items-start`；只改变纵向对齐，不得改变 textarea 恒定满宽约束。

**硬约束（勿违反）**：

- textarea 宽度**必须恒定**（满宽），按钮用 `absolute` 脱离文档流。一旦让「是否换行」去改变 textarea 宽度，就会形成**布局反馈环**：换行 → 变宽 → 不需换行 → 变窄 → 又需换行，每敲一个字符抖一次，严重时 React `Maximum update depth exceeded` 崩溃。
- **不要数字符**判断换行，字符非等宽；一切阈值运行时按像素实测，随屏宽 / 字体自适应。
- 若必须临时钉住 textarea 宽度做测量，`flex-1` 的 `flex-basis: 0` 会让 inline `width` 失效，须同时设 `flex: none`。

### useComposerAutoGrow

```ts
// src/hooks/useComposerAutoGrow.ts
// 负责：AiChatBox 输入框的高度自适应（Send 按钮本就在框外，无需绕行逻辑）
// isMultiLine 仅用于圆角切换，不得反馈到宽度

export function useComposerAutoGrow(value, { maxHeight }) {
  return { textareaRef, isMultiLine }
}
```

相关纯函数（可单测）：`utils/composerAutoGrow.ts`（`singleLineHeight` / `wrapsToMultipleLines`）。

## 各组件 Props 接口

```ts
// SearchBar
interface SearchBarProps {
  onWordSelect: (word: string) => void
}

// HistoryList
interface HistoryListProps {
  onSelect: (word: string) => void  // 点击历史词等同于选词查询
}
// 读取 historyStore，支持单条 remove + 全部 clear

// SuggestList
interface SuggestListProps {
  items: SuggestItem[]
  onSelect: (word: string) => void
  visible: boolean
}

// WordHeader（2026-12-21：显示前用 plainText / posText 整理，兼容缓存里的缺失或非文字字段；
// pos 为列表时按 noun/verb 显示多个标签。第四部分：posLabels 按 / ; , | 和全角 ／ ； ， 、 拆分，
// 括号内不拆、去重；posColorKey 取开头英文单词选颜色，adjective→adj、adverb→adv、n→noun、v→verb）
interface WordHeaderProps {
  word: string
  phonetic: string
  pos: string
}

// ErrorBoundary（App 结果区）：resetKeys 任一项变化（Object.is）且正显示错误卡片时自动清除；
// App 传 [mode, wordResult, aiFullResult, phraseResult, combinedResult, combinedPhraseResult]

// MeaningList
// 渲染 cleanDictionaryMeaning()（src/utils/meaningLabels.ts）的结果：语法 / 语体标签
// 作为小标签与 POS 徽章同一行（bg-foreground/5，经 i18n `meaning.label.*` 本地化；
// 英文界面与越南语标签显示原文），主行与英文行只显示去标签后的文字。
// SuggestList / PhrasesSection 的 zhBrief 同样经 cleanDictionaryBrief()。
interface MeaningListProps {
  meanings: Meaning[]
  scenes?: Scene[]    // AI mode 时传入，与 meanings 对应
}

// ExampleList
interface ExampleListProps {
  examples: Example[]
}

// SemanticScene
interface SemanticSceneProps {
  meanings: Array<{ zh: string; scene: Scene }>
}

// EtymologyCard
interface EtymologyCardProps {
  etymology: Etymology
}

// SynonymList
interface SynonymListProps {
  synonyms: Synonym[]
  onSynonymClick: (word: string) => void  // 点击近义词可直接查词
}

// AiStatusBar
interface AiStatusBarProps {
  status: AiStatus
  error: string | null
  onRetry: () => void
}

// SkeletonBlock（通用 skeleton 组件）
interface SkeletonBlockProps {
  lines?: number      // 显示几行骨架
  variant?: 'text' | 'pill' | 'card'
}
```

## 关键交互时序

```
用户输入 "satisf"（单词模式）
  → debounce 300ms
  → db.suggest("satisf")，排除词组 [<5ms]
  → 渲染 SuggestList

用户输入 "good for"（词组模式）
  → debounce 300ms
  → db.suggest("good for")，前缀 + 模糊匹配词组条目
  → 渲染 SuggestList（词组建议）

用户点击 "satisfaction"（词库有结果）
  → db.lookup("satisfaction") [<10ms]
  → 渲染 WordHeader + InstantSection 立即可见
  → if mode === 'ai':
      → AiSection 渲染 skeleton
      → analyzeWord() [1-3s]
      → 数据返回 → skeleton 淡出，内容淡入
      → 末尾显示 AiChatBox

用户搜索 "RAG"（词库无结果，word 类型）
  → db.lookup("RAG") → null
  → 自动切到 AI mode
  → 渲染 AiFullView skeleton
  → aiFullLookup("RAG") [1-3s]
  → 返回 correctForm + 完整信息 → 渲染带「AI 查询」标签的视图

用户搜索 "it's good to me to do"（phrase 类型）
  → db.lookup → null
  → 自动切到 AI mode
  → 渲染 PhraseView skeleton
  → aiPhraseQuery() [1-3s]
  → 返回 correctForm="it's good for me to do" + 释义/场景/例句/练习
  → 大字显示正确形式，小字标注用户输入错误

用户在 AiChatBox 提问（props: context + cognitive + routeQuery + learningRoute + correctionContext）
  → askQuestion(context, history, signal, richContext, routeQuery, learningRoute, correctionContext) [1-3s]
  → correctionContext（订正 / 地道表达说明）始终发送；richContext 仅在完整语境开关打开时发送
  → 回答写入 chatStore[cognitiveCacheKey]（Lookup / Core 分轨，persist）
  → 成功后双写 user_word_memory.ai_conversations_json 对应桶 + Profile chat 事件
  → 问答语言 / learnerLanguage 按原始 routeQuery 判定，IN/OUT 使用当前结果的提交时快照；都不按 AI correctForm 或之后的按钮状态重猜
```

