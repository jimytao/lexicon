# Lexicon

**AI-Powered English Dictionary & Context Comprehension Tool for Browser, Desktop & Mobile** | **[中文版](./README.md)**

> 💡 **Not a flashcard app, but a deep reading & context comprehension assistant.**  
> Lexicon combines **dual offline local dictionaries (Oxford 9th Bilingual + Oxford 10th Monolingual)** with **multimodal AI context analysis**. Instead of force-feeding flashcards or spaced repetition, Lexicon is built for real-world reading, translation, comics, and writing—helping you **instantly look up definitions and deeply understand tone, feel anchors, preposition metaphors, and native speaker usage**.

---

## 🎬 See It in Action (2.5 min)

A full walkthrough with the word `resilient`: choose the interface language and dictionary → offline lookup → AI scene explanation and picture → word roots and mnemonics → exercises with AI feedback → AI chat. No sound, English captions; waiting time for the AI is cut.

https://github.com/user-attachments/assets/16200b0c-8cc5-4685-a53b-ac33e8d3e670

---

## 🖼️ Real Application Screenshots

| AI Lookup & Memory Anchor (AI Lookup) | Comic & Manga OCR Translation (Comic Translation) |
| :---: | :---: |
| ![AI Lookup Result](./docs/images/02_lookup_result_en.png) | ![Comic Translation](./docs/images/03_comic_translate_en.png) |
| *Example query `dart`: AI adds a real-life scene under each dictionary definition* | *Import manga/comics; OCR extracts the text and lists each line with its translation (Japanese → English shown)* |

| Clean Home Interface & 3 Modes (Home Screen) | Flexible AI Provider & Web Search (Settings) |
| :---: | :---: |
| ![Home Screen](./docs/images/01_home_screen.png) | ![Settings Panel](./docs/images/05_settings.png) |
| *Minimalist glassmorphic UI; supports Instant / AI Lookup / Pure Core modes* | *Configurable Gemini (Flash Lite), DeepSeek, OpenAI, Ollama & Tavily / Brave Web Search* |

---

## 💡 Why Choose Lexicon?

There are many vocabulary flashcard apps (such as Anki, RemNote, etc.) focused on card repetition and spaced memory algorithms. Lexicon has a completely different purpose:

1. **No Rote Memorization**: We believe real vocabulary acquisition comes from deep context comprehension during reading, not mindless card flipping.
2. **Zero-Latency Offline Dictionaries**: Built-in Oxford Advanced Learner's Dictionary 9th Edition (Bilingual, ~52k entries) and 10th Edition (Monolingual English, ~84k entries) stored in local SQLite WASM. Works instantly without internet.
3. **Dual-Track AI Parsing**: Beyond dictionary definitions, AI breaks down emotional nuances, etymology, root mnemonics, synonym fit, and contextual practice cards.
4. **Cognitive Preposition Visualizer**: Visual breakdown of metaphoric prepositions (`up`, `out`, `off`, `through`) to master authentic English collocations naturally.
5. **Batch Image & Comic OCR Translation**: Tailored for manga readers, study notes, and document screenshots, featuring parallel OCR, smooth pan-and-zoom, and side-by-side bilingual overlay.

---

## 🚀 Key Feature Highlights

### 1. Three Dedicated Lookup Modes
- **Instant**: Offline local dictionary lookup with 0ms latency. Queries out of dictionary auto-trigger combined AI search.
- **AI Lookup**: Presents local L1 definitions alongside AI-generated vivid scene imagery, root breakdowns, mnemonics, example verification, and follow-up Q&A chat (supporting rich Markdown formatting and responsive comparison tables).
- **Pure Core**: Replaces definition walls with **usage imagery (short gloss, feel anchors, emotional tone)**, concept trees, collocations, register notes, and output practice cards. Modules are reorderable via drag-and-drop.
- **Auto-Expanding Input**: Search bar dynamically expands from 1 to 4 lines with strict text wrapping for smooth mobile typing.
- **Dual-Track Cache & Comparison**: Single AI request generates both Lookup and Pure Core analyses, allowing instant 0ms track switching.
- **Independent Reading Positions**: Within one query, Instant, AI Lookup, and Pure Core each remember their own scroll position. Unvisited modes start at the top, and a new query resets all three.
- **IN / OUT Learner Profile**: For English you choose IN or OUT in the search bar; your native language is always OUT, and any other language is translated as usual without a tag. Each submission snapshots its IN/OUT direction, so later toggles only prepare the next search. History shows the direction each entry used and restores it when reopened; asking the same text in the other direction gets a fresh analysis. Only English and your native language enter the profile (English only in English-English); other languages stay outside it, while evidence remains isolated by direction and dictionary-owned learner language.

- **Optional learning connections**: AI may briefly revisit a real earlier mistake or improvement, compare related constructions, or add a useful extension. It omits the tip when nothing adds value; there is no quota. External reading and AI corrections are not treated as your own writing.

### 2. Multi-Dictionary Local Engines & Smart Routing
- **Authoritative Offline Engines**: Oxford 9th Edition Bilingual (~52k entries) + 10th Edition Monolingual (~84k entries) + SPDict English-Vietnamese dictionary (~83k entries).
- **Main Dictionary & Monolingual Hot-Toggle**: Choose English-Chinese, English-Vietnamese, or English-English as the main dictionary, or pick Other language and type your own (e.g. `日本語` or `Japanese`) to have AI explain everything in it without a local dictionary; per-type monolingual switches temporarily override it with English-English, and the dictionary, AI response language, and Profile identity switch together.
- **Reverse Routing for Chinese & Vietnamese**: Type Chinese or Vietnamese to find the English word, everyday words first. Several candidates appear with their matching meanings as you type, and when the dictionary has no exact match the AI takes over, with native speaker mindset analysis.

- **Dictionary labels**: English-Chinese and English-English show supplied countability and transitivity labels; English-Vietnamese preserves its supplied grammar/domain labels without inventing missing countability information.

### 3. Cognitive Preposition Imagery
- Cognitive breakdown of core metaphoric prepositions (`up`, `out`, `off`, `through`, etc.).
- Single metaphor "Regenerate" button for targeted spatial refresh.

### 4. Image & Comic Translation
- **Camera Capture & Batch Import**: Take instant photo on iOS / Android / Web / PC, or batch import local images for parallel OCR and AI translation.
- **Smooth Zoom & Pan Viewer**: Dual-touch / scroll-wheel canvas viewer with instant overlay comparison between original and translated text.
- **Continuous Multi-Image Reading**: Switching images starts at that image's first translation while keeping the original pinned below the safe area, without reopening the top controls or hiding early lines.
- **Compare & Transient Reading**: Side-by-side comparison and instant translation overlay reading.

### 5. Flexible AI Engines & Real-Time Web Search (Tavily / Brave)
- **Universal Provider Integration**: Supports Google Gemini, OpenAI, DeepSeek, Claude, OpenRouter, SiliconFlow, and local privacy-first Ollama models.
- **Live Web Search (Tavily / Brave Search)**: Web retrieval for slang, trending news terms, jargon, and contemporary phrases. Switch search provider with a button in Settings — each keeps its own API key; turning the "Web Search" toggle off fully disables web retrieval.
  - Tavily works on all targets (Web / desktop / Android / iOS); **Brave works on desktop and mobile only** (blocked by browser CORS on the web build — Settings shows a note).
- **Web images for senses**: a result sense can show an image found via web search; if one fails to load the next candidate is tried automatically, falling back to a "no image" placeholder.

### 6. Cross-Platform Coverage
- **Desktop**: Windows (Tauri v2) / macOS (dmg)
- **Mobile**: Android (APK) / iOS (Capacitor 8)
- **Browser Extension**: Chrome, Edge, and other Chromium browsers on Windows / macOS (MV3 Side Panel, in-page selection, context-menu and keyboard lookup; source build: npm run pack:ext)
- **Web**: WASM SQLite offline web app

---

## 🌐 Browser Extension (Preview)

The Lexicon extension reuses the complete App experience: Dict / Image / Settings and all three modes—Instant, AI Lookup, and Pure Core. It runs in the Chrome/Edge Side Panel on Windows and macOS, while settings, history, and AI caches stay in browser-local storage.

### Download & First Installation

1. Download the package for your system (it ships in the same [Releases v0.9.37](https://github.com/jimytao/lexicon/releases/tag/v0.9.37) as the desktop, Android and iOS builds):
   - Windows / Linux: **[lexicon-extension-0.9.37.zip](https://github.com/jimytao/lexicon/releases/download/v0.9.37/lexicon-extension-0.9.37.zip)**
   - macOS: **[lexicon-extension-0.9.37-macos.zip](https://github.com/jimytao/lexicon/releases/download/v0.9.37/lexicon-extension-0.9.37-macos.zip)**
   - Both packages have the same features; do not download Source code or any `.db` files.
2. **Extract the ZIP completely** into a permanent folder, such as `Documents/Lexicon Extension`. Do not run directly inside the archive, and do not move or delete this folder after installation.
3. Open your browser's extension management page:
   - Chrome: Navigate to `chrome://extensions`
   - Edge: Navigate to `edge://extensions`
4. Turn on **Developer mode** (top-right or left sidebar).
5. Click **Load unpacked**, and select the extracted folder that **directly contains `manifest.json`**. If there is an outer folder of the same name, open it and select the inner folder.
6. Once loaded, pin Lexicon to your browser toolbar; click the Lexicon icon to open the Side Panel. On first search, it will automatically download the default bilingual dictionary for offline Instant lookup.

### Updating Extension

The extension version tracks the main Lexicon releases. When an update is detected, the extension will display an in-app notice; clicking it opens that new version's Release page (the same Release as the other platforms' packages). Because preview builds are installed unpacked, browsers cannot auto-replace local files.

> The old `extension-preview` Release has not been updated since v0.9.28 and only keeps past builds; download new versions from the matching versioned Release.

1. Download the ZIP for your system from the new version's Release **Assets**, and extract it completely.
2. Replace your previous extracted directory with the new one while keeping the folder path unchanged; do not loosely mix new files into the old directory.
3. Return to `chrome://extensions` or `edge://extensions`, find Lexicon, and click the **Reload** button on the extension card.
4. Open the Lexicon Side Panel, and verify the new version in **Settings → Current Version**.

Locally saved settings, search history, AI cache, and downloaded dictionaries reside in the extension's dedicated storage. They will be preserved across directory replacements as long as the extension is reloaded under the same extension ID; do not click "Remove" unless you intend to reset local data.

### Troubleshooting Installation

- Browser cannot find manifest: Check your selected folder; choose the directory directly containing `manifest.json`.
- Version does not update after replacing files: Verify files were replaced, and click **Reload** in the extensions manager; restart the Side Panel if necessary.
- Extension corrupted or folder missing: Move the folder back to its original path, or remove the broken entry and click **Load unpacked** again.
- Managed enterprise/school browsers may disable Developer mode by policy, which cannot be bypassed by Lexicon.

> The lexicon.db, lexicon_en.db, and lexicon_vi.db files in the dictionaries Preview Release are remotely managed assets; users should not download them manually. The extension downloads the required dictionary on demand from Main Dictionary and per-query monolingual settings.

### Web Selection Lookup

- Select text on any web page; the floating lookup button smartly docks at the end of your selection: click it to open the Side Panel and search immediately.
- You can also use the Lexicon context-menu item; press `Alt+L` on Windows / Linux or `Command+Shift+L` on macOS for the current selection.
- If Chromium refuses to open the panel because of a page/user-gesture restriction, the query is preserved; clicking the Lexicon toolbar icon resumes it.
- The selection button can be disabled in Settings. Lexicon reads only text you actively select, never the full page.

---
## 📦 Download & Installation

> 🔄 **In-App Auto-Update Notice**:  
> Both **Windows** and **Android** native builds feature **seamless in-app automatic update checks**. When a new release is available, Lexicon will automatically prompt you with update notes or allow a one-click update directly in Settings, eliminating the need to manually re-download installer files.

### Windows
- **[Lexicon_0.9.37_x64-setup.exe](https://github.com/jimytao/lexicon/releases/download/v0.9.37/Lexicon_0.9.37_x64-setup.exe)** (recommended, supports in-app auto updates)
- **[Lexicon_0.9.37_x64_en-US.msi](https://github.com/jimytao/lexicon/releases/download/v0.9.37/Lexicon_0.9.37_x64_en-US.msi)** (MSI Package)

### macOS Desktop (v0.9.37)
- **[Lexicon_0.9.37_universal.dmg](https://github.com/jimytao/lexicon/releases/download/v0.9.37/Lexicon_0.9.37_universal.dmg)** (Universal binary supporting Apple Silicon M1-M4 & Intel Macs)

> **⚠️ macOS First-Launch Guide ("Unidentified Developer" / "App Damaged" Bypass):**  
> As an open-source build without a paid Apple Developer ID certificate, macOS Gatekeeper blocks opening by default. Use any of the 3 simple methods below:
> 1. **Right-Click Open (Recommended & Easiest)**: Drag `Lexicon.app` to your `Applications` folder. Hold the `Control` key on your keyboard and right-click `Lexicon` → Select **Open**, then click **Open** again in the security prompt.
> 2. **System Settings Security Authorization**: If blocked directly, open **System Settings → Privacy & Security**, scroll down to the "Security" section, find "Lexicon was blocked", and click **Open Anyway**.
> 3. **Terminal Quarantine Removal (Ultimate Fix)**: If macOS claims the app is "damaged and cannot be opened", open **Terminal** and run the following command (enter your Mac user password when prompted):  
>    ```bash
>    sudo xattr -rd com.apple.quarantine /Applications/Lexicon.app
>    ```

### Android (v0.9.37)
- **[Lexicon_0.9.37_universal_signed.apk](https://github.com/jimytao/lexicon/releases/download/v0.9.37/Lexicon_0.9.37_universal_signed.apk)** (recommended, supports in-app auto update checks)
- For ABI splits, see [Releases v0.9.37](https://github.com/jimytao/lexicon/releases/tag/v0.9.37).

### iOS (Sideload)
1. Install **[Sideloadly](https://sideloadly.io/)** (official iTunes + iCloud setup).
2. Connect iPhone via USB, unlock, and trust the computer.
3. Download `.ipa` from GitHub Releases → Drag into Sideloadly → Sign with Apple ID.
4. Before launching: Settings → General → VPN & Device Management → Trust your Apple ID.

---

## ⚙️ API Key & AI Configuration Guide

To activate AI enhancements, configure an API Key for your preferred provider. Lexicon connects to most providers through OpenAI-compatible endpoints (including Google Gemini), while Anthropic Claude and Perplexity use their native APIs, with current token parameters and provider-default sampling settings.

> **💡 Model Selection Advice**: For dictionary lookups and language learning workflows, **we strongly recommend selecting lightweight, high-speed model series** (such as `gemini-3.1-flash-lite-preview`, `Flash`, `Flash Lite`, `Mini`, `Haiku`, `Small`, etc.).

| AI Provider | Official Portal | Recommended Model Series |
|---|---|---|
| **Google Gemini** | [Google AI Studio](https://aistudio.google.com/app/apikey) | `Flash` / `Flash Lite` series (ultra fast & low cost) |
| **DeepSeek** | [DeepSeek Platform](https://platform.deepseek.com/api_keys) | `DeepSeek Chat` fast lightweight model |
| **OpenAI (ChatGPT)** | [OpenAI API Platform](https://platform.openai.com/api-keys) | Lightweight models such as `gpt-6-luna`, subject to your account's model list |
| **OpenRouter** | [OpenRouter Keys](https://openrouter.ai/keys) | Global aggregator; pick models tagged with `Flash` or `Mini` |
| **SiliconFlow** | [SiliconFlow Cloud](https://cloud.siliconflow.cn/account/ak) | Free & low-cost hosted endpoints for `DeepSeek` / `Qwen` |
| **Anthropic (Claude)** | [Anthropic Console](https://console.anthropic.com/settings/keys) | `Claude Haiku` lightweight series |
| **Ollama (Local Private)** | [Ollama Website](https://ollama.com/) | Privacy-first local models; set endpoint to `http://localhost:11434/v1` |
| **Tavily (Real-Time Search)** | [Tavily AI Platform](https://tavily.com/) | Real-time web retrieval API tailored for AI contextual analysis |
| **Brave Search (Real-Time Search)** | [Brave Search API](https://brave.com/search/api/) | Independent-index web search API; an alternative to Tavily (desktop / mobile only — blocked by browser CORS on the web build) |

### Quick 5-Step Setup:
1. Obtain an API Key from any provider portal above.
2. Launch Lexicon and click **Settings** on the bottom navigation bar.
3. Expand **"AI Provider & Model"**, select your provider, and paste your API Key.
4. Click **"Fetch Models"** to load the provider's current list, including all Anthropic pages. Services without model discovery use a catalog with its source shown; you can also enter a model ID manually. Each provider restores its own saved model when you switch.
5. Click **"Test Connection"** to verify and start searching!

Model lists contain text-chat candidates and do not guarantee account access or quota. GLM uses an official documentation catalog with a source and check date; Yi's public API has been discontinued. Perplexity now uses the Agent API; legacy Sonar configurations require a new model selection.

**Response speed**: "Speed first" in Settings (on by default) runs lookup, translation and chat at the lowest reasoning level each model supports (thinking off or the lowest effort); if a provider rejects a level, the next one is tried automatically. Settings shows the active policy for the current model. Claude uses the native API with prompt caching, and chat replies stream as they are generated. Background profile diagnostics retain the model default. Short meaning or translation previews can appear before full analysis for out-of-dictionary words and phrases/sentences. Actual latency still depends on the model, network, web retrieval, and output size.

**Other providers and local servers**: Select **Custom** and enter the OpenAI-compatible API base URL, such as `http://localhost:11434/v1` for Ollama or `http://localhost:1234/v1` for LM Studio. Leave the key empty if authentication is disabled. **Fetch Models** queries that server's `/models`, accepting common list formats and pagination. If discovery is unavailable, enter an ID from the provider's documentation. An API key alone cannot identify an unknown service's protocol or base URL.

---

## ⌨️ Useful Shortcuts & Tips

- **Ctrl + Enter** (Mac: **Cmd + Enter**): Same as the ✨ button. Skips the local dictionary and runs a full AI search. A dictionary entry already on screen is not sent to the AI.
- **AI icon on search bar (✨)**: Bypass local dictionary and query AI directly.
- **Comic / Image Workflow**: Take photo / Import images → Batch translate → Side-by-side read.
- **Cache Management**: Clear history and cache at the bottom of the Settings page.

---

## 🛠️ Local Development & Building

Requires [Node.js](https://nodejs.org/) LTS (≥ 18).

```bash
git clone https://github.com/jimytao/lexicon.git
cd lexicon
npm install
npm run dev
```

Open the local server URL in your browser (e.g. `http://localhost:5173/`).

### Building Production Bundles
```bash
npm run build
npm run tauri:build
npx cap sync android && cd android && ./gradlew assembleRelease
```

For release and workflow guidelines, see [`workflow.md`](./workflow.md) and [`AGENT.md`](./AGENT.md).

---

## 🧱 Tech Stack

- **Frontend / Core**: React 18 + TypeScript (strict) · Vite 6 · Tailwind CSS v4 · Zustand
- **Local Engine / OCR**: sql.js (SQLite WASM) · Tesseract.js
- **Cross-Platform**: Tauri v2 (Desktop) · Capacitor v8 (Mobile)

---

## License

The source code of this project is released under the [MIT License](LICENSE).

The MIT License does **not** cover the dictionary data in `public/assets/databases/`, or the same data distributed in installers and releases. That content belongs to its respective rights holders (Oxford Advanced Learner's Dictionary 9th bilingual and 10th editions: Oxford University Press and related rights holders; SPDict: its authors), and this project cannot relicense it. Third-party dependencies remain under their own licenses.
