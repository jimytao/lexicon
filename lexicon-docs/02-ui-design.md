# 02 — UI 设计与交互逻辑

## 2026-10-29 核验后的交互约定

- 结果页“学习联想 / Learning connection”是可省略的一句回顾、结构对比或延伸，由 AI 判断是否有帮助；无内容时不占位，不要求固定频率或每次评价表现。展示沿用 `ProfileInsightChip`，关闭与方向快照规则见 `08` §4.2.2。
- 词典标签只展示来源中真实提供的信息。英汉 / 英英可显示可数性、及物性等；英越不补造可数性，已识别语法标签随中 / 英 UI 映射，领域词保留越南语。
- 重复搜索同词后，一次粘贴不同前缀也须在原有 300ms debounce 后出现联想，不需要再多输入一个字符。提交回填的跳过标记只能作用于该提交词面。

## 设计原则

- 极简：无多余装饰，信息密度高但不拥挤
- 学习感：信息呈现顺序遵循认知建构路径（概念→理解→溯源→对比→应用）
- 无障碍切换：Instant/AI mode 随时可切，不重置查词结果

## 页面结构（单页应用）

```
App
├── SearchPage（初始态，无查词结果时）
│   ├── SearchBar（含 mode 切换）
│   └── SuggestList（输入时展开）
│
└── ResultPage（有查词结果时）
    ├── SearchBar（收起态，顶部常驻）
    └── ResultView
        ├── WordHeader（单词、音标、词性）
        ├── [InstantSection] 释义 + 例句（始终渲染）
        └── [AiSection] AI 解析板块（AI mode 时渲染）
            ├── SemanticScene（语义情景）
            ├── Etymology（词根词缀）
            ├── Synonyms（近义词辨析）
            └── AiExamples（AI 补充例句，可选）
```

## SearchBar 详细设计

```
┌─────────────────────────────────────────┐
│ 🔍  satisf_                             │
├─────────────────────────────────────────┤
│ [ Instant ]  [ AI mode ]                │
└─────────────────────────────────────────┘
```

- mode 切换按钮紧贴搜索框下方，两个 pill button
- **Instant**：选中时 background-secondary，仅查本地词库
- **AI mode**：选中时带紫色 accent（`#EEEDFE` bg，`#3C3489` text），触发 AI 调用
- 切换 mode 不清空当前结果，AI 板块用 skeleton 占位直到数据返回
- 搜索框有 300ms debounce，防止过度触发补全查询
- **✨ 与 Ctrl+Enter / Cmd+Enter**：无论屏幕上是否已经有本地词典结果，都做一次不读词库的完整 AI 搜索。发给 AI 的请求不含牛津等本地义项。普通回车、点 AI Lookup 仍是「词典 + 补充」。

## SuggestList 设计

- 最多显示 8 条
- 每条：左侧单词（500 weight），右侧简短中文释义（tertiary color，12px）
- 高亮当前选中项（键盘上下键可导航）
- 点击或回车确认，进入 ResultPage

```tsx
// 示例数据结构
{ word: 'satisfaction', zhBrief: '满意；满足感' }
{ word: 'satisfy',      zhBrief: '使满意；满足' }
```

## ResultPage 信息排列顺序

### Instant mode 渲染顺序

1. **WordHeader** — 单词 + 音标 + 词性 badge
2. **释义**（来自本地词库，中英双语）
3. **例句**（来自本地词库）
4. **引导条**：小字提示"切换 AI mode 可查看：语义情景 · 词根词缀 · 近义词辨析"

### AI mode 渲染顺序

1. **WordHeader** — 单词 + 音标 + 词性 badge
2. **释义**（同 Instant，本地词库，无需等 AI）
3. **语义情景**（AI，skeleton 等待中）⬅ 最重要，紧跟释义
4. **词根词缀**（AI）
5. **近义词辨析**（AI）
6. **例句**（本地词库，始终可见）

> 释义和例句始终来自本地词库（L1），AI 板块是增量叠加，不替换。
> 这样即使 AI 请求失败，核心内容不受影响。

## AI 板块 Skeleton 动画

AI 数据加载期间，各板块显示 skeleton：

```tsx
// 语义情景 skeleton：两个灰色圆角矩形
// 词根词缀 skeleton：三个 pill + 一段文字块
// 近义词 skeleton：四个 pill
```

AI 数据返回后，skeleton 淡出，内容淡入（transition: opacity 0.3s）。

## AI badge 视觉标记

AI 解析板块统一在 section label 旁显示 badge：

```
● AI 解析
```

- 紫色小圆点 + "AI 解析" 文字
- 背景 `#EEEDFE`，文字 `#3C3489`
- 用于视觉上区分 L1 内容和 AI 内容

## 词性 Badge 颜色

| 词性 | 背景 | 文字 |
|------|------|------|
| noun | `#E6F1FB` | `#0C447C` |
| verb | `#EAF3DE` | `#27500A` |
| adj  | `#FAEEDA` | `#633806` |
| adv  | `#EEEDFE` | `#3C3489` |
| phrase | `#FAECE7` | `#712B13` |

## Settings 页（底部导航第三 Tab，全页 `SettingsView`）

> 早期曾规划为右滑抽屉；当前实现为底部导航 `settings` Tab + Group / Accordion 布局。详见 `05-components.md` 与 `09-ui-ux-design-system.md`。

- AI Provider / Endpoint / Model / API Key + 测试连接
- 默认搜索模式（Instant / AI / Pure Core）与模组开关
- 外观（深色模式、App 语言）
- 历史记录、AI Cache、Profile 诊断开关与 Profile 弹窗
- 版本与更新检测

## 颜色 token（与 Tailwind 配合使用）

```ts
// tailwind.config.ts 自定义 token
colors: {
  ai: {
    bg: '#EEEDFE',
    text: '#3C3489',
    dot: '#7F77DD',
  }
}
```

## 响应式断点与长文本防溢出/折叠

- 移动端（<640px）：单列，搜索栏全宽
- 平板/桌面（≥640px）：最大宽度 480px 居中，模拟移动 app 感
- PC（Tauri）：同平板布局，窗口默认 400×700px
- **长文本与 URL 防溢出**：所有标题（`h1`）、对比文本（`DiffText`）与容器强制使用 `break-words [overflow-wrap:anywhere]` 约束，防止无空格 URL 撑开 PC 窗口横向溢出。
- **长文本 UI 折叠**：针对 `correctForm` / `DiffText` 区域与 `meaning` 翻译文本，当文本数/行数较多时，默认显示前 4 行并带渐变遮罩，提供“展开全文/收起”控件。
