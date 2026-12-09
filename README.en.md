<h1 align="center">Translation for technical web pages</h1>

<p align="center"><a href="./README.md">Português (BR)</a> · <strong>English (US)</strong></p>

<p align="center">Translate pages into Brazilian Portuguese in Chrome, Firefox, and Zen.<br>
Preserve code, commands, links, and technical terms.</p>

<p align="center"><a href="#installation">Installation</a> · <a href="#providers">Providers</a> · <a href="#usage">Usage</a> · <a href="#development">Development</a></p>

> **Use it without paying for an API.** Contexto PT can translate with a local model through Ollama. See the [setup below](#local-ollama).

## Installation

Build the extension with Node.js 20 or later and npm.

```sh
git clone https://github.com/gsantanaoffsec/ext-translate-web-page.git
cd ext-translate-web-page
npm ci
```

| Browser | Build command | Install locally |
| --- | --- | --- |
| Chrome | `npm run build:chrome` | Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `dist/chrome`. |
| Firefox and Zen | `npm run build:firefox` | Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `dist/firefox/manifest.json`. Repeat after restarting the browser. |

Reload any pages that were open before installation.

## Providers

Open the Contexto PT popup, select **Opções** (Options), and choose a provider.

| Provider | Base URL | Required information |
| --- | --- | --- |
| Chat Completions-compatible LLM | For example, `https://api.openai.com/v1` | Model ID and API key. |
| DeepL | `https://api-free.deepl.com/v2` for Free or `https://api.deepl.com/v2` for Pro | API key for your plan. |

Save your settings and grant access to the provider when prompted. Remote providers use HTTPS. HTTP is supported on `localhost` and `127.0.0.1`.

### Local Ollama

1. Install and start [Ollama](https://ollama.com/download), then download a local model.
2. In **Opções**, select the Chat Completions-compatible LLM provider.
3. Set the base URL to `http://127.0.0.1:11434/v1`, enter the exact model name, and type `ollama` in the API key field.
4. Save and grant access to the local server. Ollama ignores the key value and runs inference on your computer. [Ollama documentation](https://docs.ollama.com/api/openai-compatibility)

### Glossary and site rules

| Entry | Effect |
| --- | --- |
| `reverse shell` | Keeps the original spelling of the term. |
| `flag = sinalizador` | Uses a fixed translation. |
| `[example.org]` | Starts a site glossary section for the domain and its subdomains. |

Site rules override global rules, which override the built-in glossary. You can also list domains to translate automatically or skip. The skip list takes precedence.

## Usage

1. Select **Traduzir página** (Translate page) or press `Alt+Shift+Y`.
2. Visible blocks translate first. The extension picks up new blocks as you scroll or as the page adds content.
3. Hover over a translated block to see the source text. Select **Mostrar original** (Show original) or press the same shortcut to restore the page without reloading it.

### Fidelity and privacy

The provider receives text with placeholders, the domain, and the page and section titles. Placeholders protect recognized technical content such as commands, URLs, and glossary terms. Links and formatting stay in the document. If a response breaks the placeholders, the extension retries once and keeps the original block if validation fails again.

The API key stays in local extension storage. You can clear cached translations under **Opções**. The extension processes the main HTML document. Iframes, Shadow DOM, internal browser pages, and PDFs are outside its scope. Detection of unmarked commands and custom editors uses heuristics.

## Development

| Technology | Purpose |
| --- | --- |
| TypeScript, HTML, and CSS | Translation logic, popup, and options page. |
| WebExtensions, Manifest V3, and webextension-polyfill | Browser APIs and compatibility. |
| Node.js and esbuild | Chrome and Firefox builds. |
| node:test and jsdom | Unit tests for placeholders, glossary handling, formatting, and restoration. |
| Chat Completions and DeepL APIs | Translation provider integrations. |

```sh
npm run typecheck
npm test
node scripts/demo.mjs
```

The demo runs at `http://127.0.0.1:8765/` and translates predefined test phrases. Configure the simulated LLM at `http://127.0.0.1:8765/v1` with model `demo` and key `demo-local`. For simulated DeepL, use `http://127.0.0.1:8765/v2` and the same key.

Check that code and links stay intact, invalid responses leave the original in place, glossary rules apply, and translation works while scrolling or adding a paragraph. Toggle the translation to verify restoration and cache reuse.

The original package was tested in Chrome for Testing, Firefox, and Zen with simulated providers. Code preservation was also checked on public pages from TryHackMe, HTB Academy, and Claude Academy. [Browser validation results](./README.md#validação-nos-navegadores)

Remaining checks are listed in [`2FINISH.md:1`](./2FINISH.md#L1).
