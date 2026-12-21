# 13 — 历史记录的 IN / OUT 方向标记

> 日志 → Plan → TDD → 验证结果。2026-12-20 立项，基线为 v0.9.34（`0de63a6`）。

## 1. 日志：要解决什么

**用户的问题**：搜索栏左侧的 IN / OUT 按钮告诉 AI 一条内容是「读到 / 学到的」还是「自己想表达的」。翻历史记录时看不出某条当时选的是哪个。

**用户确认的行为（2026-12-20）**

| 编号 | 行为 |
|---|---|
| R1 | 自己查词时，方向仍由用户手动选；提交的那一刻把按钮方向写进这条历史记录 |
| R2 | 点开一条历史，按钮自动显示当时的方向，后续处理（气泡、追问、重新请求）也用当时的方向 |
| R3 | 历史列表每条旁边显示 IN / OUT 标记，不点开也能看到 |
| R4 | 看完历史再查别的词，按钮回到用户之前自己选的方向 |
| R5 | 同一个词查过多次，标记记最近一次查询的方向 |
| R6 | 看历史时手动切按钮，不改这条的标记；重新查询一次才更新 |
| R7 | 以前的旧记录没有方向：不显示标记、不猜测，点开时使用用户自己选的方向 |
| R8 | 只对现有 100 条历史生效，上限不变 |

**改动前的实际情况（读代码确认）**

- `HistoryEntry` 只有 `word / lookupAiMode / coreAiMode`，没有方向。
- `App.handleWordSelect(word, fromHistory = true)` 取的是按钮**当前**的方向。当时用 OUT 查、现在按钮在 IN 时：
  - `ProfileInsightChip` 因方向不一致不显示当时的气泡；
  - 追问经 `recordAiChatEvent` 以 IN 写入学习画像；
  - 缓存已丢失时，重新请求也按 IN 发给 AI。
- `migrateEntry` 在重载时按字段重建条目，新字段若不在这里保留，刷新后就会丢。
- **排查中发现的相邻问题**：输入新词后不按回车、直接点 AI Lookup / Pure Core 标签时，`handleModeChange` 使用的是**上一条查询**的方向快照（刚打开应用时则是 `irrelevant`）。加标记后，这条路径会写出与按钮不一致的标记，因此一并修复。

## 2. Plan：改哪些、做成什么样

| 文件 | 改动 |
|---|---|
| `src/stores/historyStore.ts` | `HistoryEntry.direction?: LearningDirection`；`add` / `upgrade` 增加可选 `direction`；`migrateEntry` 保留合法值、丢弃非法值 |
| `src/stores/searchStore.ts` | 新增 `historyReplay: { word, returnTo } \| null` 与 `openHistoryDirection` / `leaveHistoryDirection`；`setQuery` 换成别的词、`clear` 时自动恢复；手动切换即成为新的用户选择 |
| `src/utils/historyDirection.ts`（新） | `resolveSubmitDirection(word, fromHistory)`：App 在首个异步等待前调用，返回本次查询该用的方向 |
| `src/hooks/useSearch.ts` | `selectWord(word, direction?)` 把方向写入历史 |
| `src/App.tsx` | 普通搜索、历史点击、强制 AI、标签切换四条入口统一使用该方向 |
| `src/components/SearchBar/HistoryList.tsx` | 每条显示中性小标记 IN / OUT，旧记录不显示 |
| `src/i18n/index.ts` | 标记的中英文说明文字 |

**约定**

- 「回放」是临时状态：不写入设置，也不改用户自己的选择。连续点开多条历史，`returnTo` 始终是第一条之前的选择。
- 点开历史只把该条移到最前，**不写方向**；只有查询（回车、联想词、结果页点词、✨、扩展划词、未提交时点标签）才写。
- 正在看历史条目 X 时不改文字直接重新搜索 X，以按钮此刻显示的方向为准（所见即所得）。
- `upgrade` 不修改已有条目的方向；条目不存在而需要新建时才使用传入方向。
- 按钮方向原样记录，即使该查询的语言被判为 `irrelevant`；是否进入画像仍由 `resolveLearningRoute` 决定。

**不做**：不为旧记录猜方向；不把同一个词拆成 IN / OUT 两条；不改 AI prompt、缓存键和数据库。

## 3. TDD：测试设计

先写测试并在**未改代码**时运行，确认它们因缺少功能而失败；基线行为类用例（标 ◎）应在改动前后都通过。

| 编号 | 用例 | 层 | 对应 |
|---|---|---|---|
| T1 | 提交时写入方向；同词再次查询更新方向并置顶 | historyStore | R1 R5 |
| T2 | 不带方向的置顶 / `upgrade` 保留原方向；`upgrade` 新建时写入方向 | historyStore | R6 |
| T3 | 重载后方向保留；旧记录、字符串旧格式、非法值 → 无方向，且词条本身不丢 | historyStore | R7 |
| T4 | 超过 100 条仍截断为 100，且各条方向不串位 | historyStore | R8 |
| T5 | 点开带标记的历史 → 按钮与返回方向为该标记；旧记录 → 用户自己的选择 | 搜索状态 | R2 R7 |
| T6 | 输入别的词 / 清空 / 直接查另一个词 → 恢复；同词（大小写、空格）不恢复 | 搜索状态 | R4 |
| T7 | 连续点开多条 → 恢复到最初选择；回放中手动切换 → 成为新选择 | 搜索状态 | R4 R6 |
| T8 | `selectWord` 把方向写入历史；历史回访不改方向 | useSearch | R1 R6 |
| T9 | 真实 `App` 处理函数：点历史后发给 AI 的 route 是当时方向，普通搜索、✨、标签切换各自正确 | App | R1 R2 |
| T10 | 历史列表渲染：IN / OUT 标记出现，旧记录没有 | HistoryList | R3 |

**功能完成后再补两类针对测试本身的检验**

- **蜕变测试（随仓库保留）**：对随机操作序列检查不依赖具体答案的关系——
  M1 只浏览历史不改变任何标记；M2 浏览任意条历史后查新词，按钮与没浏览过一样；M3 全部 IN / OUT 对调，结果也恰好对调；M4 重载前后一致；M5 查询大小写 / 首尾空格不影响结果。
- **变异测试（一次性）**：逐个故意改坏实现，确认测试会失败；存活的变异须补测试或说明等价。

## 4. 结果

2026-12-20 完成，未提交、未发版。

**TDD 红 → 绿**

| 阶段 | 结果 |
|---|---|
| 基线 | 57 个文件 / 668 项通过 |
| 第一次红 | 25 项失败，但 App 层 16 项是测试环境缺 `window` 导致，**不算有效的红**；修复环境并加 3 项对照用例 |
| 有效的红 | 22 项因方向缺失 / 错误的断言失败；7 项通过（3 项对照，其余为「不应变化」类，其中 2 项 T6 随后收紧） |
| 实现后 | 29 项全部通过 |
| 最终全量 | 60 个文件 / 704 项通过；`tsc -b`、Web 构建、扩展构建通过；ESLint 0 error / 90 warning（与基线相同） |

全量回归时有 1 项旧测试失败：`appHydrationContract.test.ts` 匹配源码原文 `await selectWord(word)`，而该函数新增了参数。它保护的顺序（先恢复设置与缓存，再查词）未变；已放宽为匹配 `await selectWord(word`，并增加「必须找到」的断言。

**蜕变测试**：M1–M5 各跑 60 组随机会话（每组 24 步，固定种子），全部通过；另有一项检查会话样本本身确实混合了 IN / OUT 与历史回放。测试在 `src/App.historyDirection.test.ts`。

**变异测试**：45 个变异，第一轮杀掉 39 个。存活的 6 个中，5 个是测试缺口，已补断言后杀掉（`upgrade` Lookup 轨改标记、旧记录 + 用户选 OUT、直接点旧记录的 route、标记说明文字、结果页 route 接线）。剩余 1 个等价：离开回放后不清空 `historyReplay`——此时按钮已等于 `returnTo`，再手动切换又会清掉它，用户看不到差别。变异只在内存中进行，脚本未入库。

**浏览器实测**（本地预览 + 页面内模拟 AI）：OUT 句子入 OUT 画像、IN 句子入 IN；按钮在 IN 时点开 OUT 历史，按钮变 OUT、气泡显示、追问以 `out` 入队；输入新词后回到 IN；旧记录无标记且保持无标记；刷新并清掉 AI 缓存后重新请求，内容标为 `<learner_original>`；375px 宽与深色显示正常。

**边界**：未用真实 AI 服务；未在 Android / iOS / Tauri 实机验证。

**发现但未改的旧问题**

- 关闭「历史记录」后，AI 查询仍会写入历史：`App.upgradeHistory` 不检查 `historyEnabled`，而 `upgrade` 会新建条目。
- AI 结果缓存不区分方向：同一句先用 IN、再用 OUT 查，第二次直接显示 IN 时的分析（标记会更新为 OUT）；需 Try Again 或 ✨ 才会按 OUT 重新分析。

---

# 第二部分：两个旧问题（2026-12-21）

## 5. 日志

用户在第一部分验收后决定两个都修。

**P1 关闭「历史记录」后，AI 查询仍写入历史。** `useSearch` 与 ✨ 都检查 `historyEnabled`，但 `App.upgradeHistory` 不检查；`historyStore.upgrade` 遇到不存在的条目会新建，于是每次 AI 查询都在关闭状态下写入一条，开关关着时也会修改已有条目的轨道标记。已用临时测试确认。

**P2 AI 结果不区分 IN / OUT。** 结果缓存（`combinedCache` / `combinedPhraseCache` 及旧的 `aiFullCache` / `phraseCache` 半边缓存）与进行中请求（`inflight` / `drafts`）都只按「查询 + normal/bypass」区分。同一内容换方向再查，会直接显示上一个方向生成的分析，或接回上一个方向仍在进行的请求。方向会改变发给 AI 的内容：句子标为 `<learner_original>`（本人写的）还是 `<external_material>`（读到的），注入哪一侧的画像，气泡能下什么判断，以及是否记录订正证据。已用临时测试确认（换方向后新请求数为 0）。

## 6. Plan

**P1**：`App.upgradeHistory` 在 `historyEnabled` 为 false 时直接返回，不新建也不修改条目。只改这一处，其余写入点已有检查。

**P2**：每条 AI 结果记录生成它的方向，命中时比对。

| 文件 | 改动 |
|---|---|
| `src/types/index.ts` | `AiFullResult` / `PhraseResult` 增加 `learningRoute?: LearningRoute` |
| `src/services/ai.ts` | `withCheckedInsight`（所有单词 / 词组 / 句子结果的出口）写入 `learningRoute` |
| `src/utils/combinedResult.ts` | `madeForRoute(result, route)`：结果没有记录方向（旧缓存）或调用方未给方向时视为可用 |
| `src/stores/resultStore.ts` | `getCachedCombined` / `getCachedCombinedPhrase` / `getCachedAiFull` 增加可选 `route`，不一致返回 null（含旧半边缓存的重建路径）；`beginCombined` / `showCombinedDraft` 记录并比对方向 |
| `src/hooks/useAiLookup.ts` | 两个 combined 触发函数把方向传给缓存查询与进行中请求的接回 |
| `src/App.tsx` | 所有读缓存的地方传入本次查询的方向 |

**约定**

- 每个查询仍只保留一份缓存，记最近一次的方向，与历史标记一致。来回切换方向，每次都会重新请求。
- 同一查询的 Lookup ↔ Pure Core 切换方向不变，仍直接用缓存。
- 单词也适用：方向决定注入哪一侧的画像以及气泡判断。
- 被判为 `irrelevant` 的输入（例如日文）不论按钮如何，方向都一样，不会因切按钮而重新请求。
- 旧缓存没有记录方向，照常使用，不为此重新请求、不额外花费；它们会在下一次请求后自然换成带方向的结果。
- 历史星标只表示「有缓存」，不改。

## 7. TDD

| 编号 | 用例 | 层 |
|---|---|---|
| U1 | 关闭历史后：普通搜索、词库命中、✨、标签切换都不新增条目；已有条目一字不变 | App |
| U2 | 打开历史时同样流程正常写入（对照） | App |
| C1 | 带方向的缓存：同方向命中；不同方向返回 null；没有方向的旧缓存与不给方向的调用照常命中；旧半边缓存重建同样比对 | resultStore |
| C2 | 真实请求层：同一句 IN → OUT 再请求，第二次以 `<learner_original>` 发送；OUT 再查不请求；`irrelevant` 输入切按钮不请求 | useAiLookup + fetch |
| C3 | 进行中的 IN 请求不会被 OUT 查询接回 | useAiLookup + fetch |
| C4 | App 层：不同方向的缓存不显示、改为请求；同方向或旧缓存照常显示；Instant 模式下的 `aiFullCache` 同样比对 | App |
| C5 | 每个结果都带有生成时的方向 | ai.ts |

**蜕变关系**（随仓库保留）：M6 同一内容连续查询，请求次数等于「方向变化次数 + 1」，与连续重复无关；M7 IN / OUT 全部对调，请求次数不变；M8 不含打开历史的随机会话，关闭历史只改变历史本身，发给 AI 的方向序列与打开时完全相同，且历史保持原样。

## 8. 第二部分结果

2026-12-21 完成，未提交、未发版。

**TDD 红 → 绿**

| 阶段 | 结果 |
|---|---|
| 第一次红 | 17 项失败；其中请求层 4 项的数字不对：测试把「预览骨架」请求也计入（每次查询实为 2 个分析请求 + 1 个预览），C3 在请求未发全时就计数。只修测试，代码未动 |
| 有效的红 | 请求层 6 项失败（换方向后新请求数为 0、结果没有方向等），2 项对照通过（同方向接回进行中请求、日文输入切按钮不重发） |
| 实现后第一次 | 2 项失败。① C3：类型检查与测试同时指出 `showCombinedDraft` 把 draft 当结果读 `learningRoute`（应读 `d.route`），比对恒为真，已改。② U1：`useSearch` 用渲染时的 `historyEnabled`，在服务端渲染测试中是初始值；真实页面会重新渲染所以不出错，但闭包值可能过期，改为调用时读取，与 ✨ 路径一致 |
| 全量 | 62 个文件 / 731 项通过；`tsc -b`、Web 构建、扩展构建通过；ESLint 0 error / 90 warning（与基线相同） |

**变异测试**：第二批 29 个变异，第一轮存活 3 个，都是 App 里单词路径的缺口（词库未收录的单词、Lookup 模式下的词库单词、点开词库单词的历史），补测试后全部杀掉。追 #23 时发现实现问题：判断历史条目用的是普通搜索还是 ✨ 时，我也按方向过滤了缓存，会让一条 ✨ 搜过的句子在换方向时被当成普通搜索重发。已改为判断通道不看方向、复用结果才看方向，并加测试；对应变异（「通道判断使用方向」）被杀。第一批 45 个变异在新代码上重跑，结果不变（44 杀 / 1 等价）。合计 74 个，杀 73 个。

**蜕变测试**：M6 / M7 各 25 组随机方向序列（请求次数 = 方向变化次数 + 1，IN / OUT 对调不变）；M8 60 组随机会话（关闭历史时，发给 AI 的方向序列与按钮完全相同，已有历史一字不变）。全部通过。

**浏览器实测**（本地预览 + 模拟 AI）：同一句 IN 两次 → 只请求一次，标为 `<external_material>`；切 OUT 再查 → 重新请求，标为 `<learner_original>`，订正记入 OUT 画像，气泡显示；OUT 再查 → 0 个请求。英文单词同样（同方向 0、换方向 2、再查 0）。在设置页真实关闭「Search History」后，搜句子、搜生词、未提交直接点 Pure Core，历史一字未变。

**测试中观察到的旧问题（已在第三部分修复）**：模拟回复故意少给 `pos` 时，单词标题 `WordHeader` 对 undefined 调用 `.split` 崩溃，错误卡片在之后的新查询中也不会自动消失，需点 Retry。真实 AI 的 schema 要求 `pos`，但模型漏字段时同样会触发。

---

# 第三部分：AI 漏字段时单词页崩溃，错误卡片不复位（2026-12-21）

## 9. 日志

第二部分浏览器实测时发现：模拟 AI 的单词回复少了 `pos`，结果页整块变成「Rendering error」。之后查别的词、换模式，错误卡片都不消失，只有点 Retry 才恢复。用户确认要修，并要求和前两部分一样先写测试、确认修复且不影响其他功能。

原因：
1. `WordHeader` 直接执行 `pos.split('/')`。AI 漏写 `pos`、写成 `null`，或写成数组 `["noun","verb"]` 都会抛错。`aiFullLookup` 解析后只补了 `meanings / examples`，其余字段原样交给页面。`phonetic` 或 `correctForm` 不是文字（例如对象）时，React 也会报错。
2. `ErrorBoundary` 只在点 Retry 时清除错误状态，新的查询结果到来也不清。

## 10. Plan

| 改动 | 位置 | 做法 |
|---|---|---|
| 字段整理 | 新增 `utils/aiTextFields.ts` | `posText`：文字原样，数组取其中的文字用 `/` 连接，其他一律空串；`plainText`：文字原样，数字转文字，其他空串 |
| 入口整理 | `services/ai.ts` 的 `aiFullLookup` | 解析后 `pos`、`phonetic` 一律整理成文字；`correctForm` 只在「有值但不是文字」时整理 |
| 入口整理 | `aiPhraseQuery` | `correctForm` 同上，在交给画像校验之前整理 |
| 显示兜底 | `WordHeader` | 对 `word / phonetic / pos` 再整理一次，兼容已经存进缓存的旧数据 |
| 错误复位 | `ErrorBoundary` + `App` | 新增可选 `resetKeys`；出错状态下，任一项变化（按 `Object.is` 比较）就清除错误。App 传入当前模式和五种结果对象。打字不改变这些值，同一份坏数据不会反复重试 |

不改：AI prompt 与 schema；格式正常的结果不受影响（文字原样保留）。

## 11. 测试清单（先写，实现前应失败）

| 编号 | 内容 | 实现前预期 |
|---|---|---|
| H1 | `WordHeader` 的 `pos` 为 undefined / null / 数字 / 对象时正常渲染并显示单词；`phonetic` 为对象时不渲染 | 失败（抛错） |
| H1 对照 | `pos: 'noun/verb'` 显示两个标签 | 通过 |
| H1b | `pos: ['noun','verb']` 显示两个标签 | 失败 |
| H2 | `aiFullLookup` 回复缺 `pos / phonetic` → 结果为空串；`pos` 数组 → `noun/verb`；`correctForm` 数组 → 文字 | 失败 |
| H2 对照 | 格式正常的回复原样返回 | 通过 |
| H3 | `aiPhraseQuery` 的 `correctForm` 为数组 → 文字，OUT 订正提示不报错 | 失败 |
| E1 | `ErrorBoundary` 出错后 `resetKeys` 变化 → 恢复显示内容；不变 → 仍显示错误卡片；未出错时变化不影响 | 失败（无此功能） |
| E2 | App 把模式和五种结果传给 `resetKeys` | 失败 |

## 12. 第三部分结果

2026-12-21 完成。

**TDD 红 → 绿**

| 阶段 | 结果 |
|---|---|
| 实现前 | 16 项失败，原因都与缺少功能相符：`split` 报错、对象不能作为 React 内容、字段未整理、错误卡片未复位、App 未传 `resetKeys`。6 项通过：3 项对照，另 3 项是「不该复位时不复位」的守卫（修复前本来就成立，留着防止改过头） |
| 实现后 | 22 项全过；全量回归时 `profileWiring.test.ts` 失败。它检查源码中有 `withCheckedInsight(parsed`，保证 AI 提示都经过校验。我没有改这个测试，而是把整理字段的调用改成单独一行 |
| 全量 | 66 个文件 / 760 项通过；`tsc -b`、Web 构建、扩展构建通过；ESLint 0 error / 90 warning（与基线相同） |

**变异测试**：23 个变异，第一轮存活 3 个，都是测试缺口：
- `resetKeys` 变短也算变化；
- 数字形式的单词（AI 把 `1984` 写成数字）；
- `aiFullLookup` 的第二条解析路径。`callApi` 已把回复截到最外层 `{ }`，只有前后带方括号注释的回复（如 `[draft] {...} [end]`）才会走到这条路径。

补测试后 23 个全部被杀。

**蜕变测试（M9）**：300 组随机输入，检查三条规律：
- 文字原样不变；
- 整理两次与一次相同，且结果只会是文字或不存在；
- 词性列表与 `/` 连接的文字结果一致。

第一次运行就发现 `correctForm: null` 整理后仍为 `null`，与「只剩文字或不存在」的设计不符。现有页面都先判断有无值，所以不会崩。已改为删除，并加 H2 测试。

**浏览器实测**（本地预览 + 模拟 AI）：
- 回复缺 `pos` → 正常显示单词、无标签；`pos: ["noun","verb"]`、`phonetic: null` → 两个标签，控制台无报错。
- 用开发服务器模块往页面状态里放入读取即抛错的结果 → 出现错误卡片。只打字，卡片保留；查下一个词，自动显示新结果；再制造一次错误后切换模式，同样自动恢复。
- 测试数据已清除。

**已知未覆盖**：没有用真实 AI 服务测试，也没有在 Android / iOS / Tauri 实机测试。`PhraseView` 等其他页面只整理了 `correctForm`，其余字段沿用原有的防护。
