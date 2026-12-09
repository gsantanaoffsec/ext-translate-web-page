<h1 align="center">Tradução para páginas técnicas</h1>

<p align="center"><strong>Português (BR)</strong> · <a href="./README.en.md">English (US)</a></p>

<p align="center">Traduza páginas para português brasileiro no Chrome, Firefox e Zen.<br>
Preserve código, comandos, links e termos técnicos.</p>

<p align="center"><a href="#instalação">Instalação</a> · <a href="#configuração">Provedores</a> · <a href="#como-usar">Como usar</a> · <a href="#desenvolvimento">Desenvolvimento</a></p>

> **Use sem pagar por uma API.** O Contexto PT pode traduzir com um modelo local via Ollama. Veja a [configuração abaixo](#ollama-local).

## Instalação

Na máquina de build, use Node.js 20 ou superior com npm.

```sh
git clone https://github.com/gsantanaoffsec/ext-translate-web-page.git
cd ext-translate-web-page
npm ci
```

Gere e carregue a extensão correspondente ao seu navegador.

| Navegador | Build | Instalação local |
| --- | --- | --- |
| Chrome | `npm run build:chrome` | Abra `chrome://extensions`, ative **Modo do desenvolvedor**, clique em **Carregar sem compactação** e selecione `dist/chrome`. |
| Firefox e Zen | `npm run build:firefox` | Abra `about:debugging#/runtime/this-firefox`, clique em **Carregar extensão temporária** e selecione `dist/firefox/manifest.json`. Repita após reiniciar o navegador. |

Recarregue as páginas que já estavam abertas antes de instalar a extensão.

## Configuração

Abra o popup do **Contexto PT**, entre em **Opções** e escolha um provedor.

| Provedor | URL base | Campos |
| --- | --- | --- |
| LLM compatível com Chat Completions | Por exemplo, `https://api.openai.com/v1` | Identificador do modelo e chave da API. |
| DeepL | `https://api-free.deepl.com/v2` para Free ou `https://api.deepl.com/v2` para Pro | Chave da API do plano correspondente. |

Salve e autorize o acesso ao endereço do provedor quando o navegador solicitar. Provedores remotos usam HTTPS. Para testes locais, HTTP é aceito em `localhost` e `127.0.0.1`.

### Ollama local

1. Instale e abra o [Ollama](https://ollama.com/download). Baixe um modelo local.
2. Em **Opções**, selecione **LLM compatível com Chat Completions**.
3. Use a URL `http://127.0.0.1:11434/v1`, informe o nome exato do modelo baixado e preencha o campo da chave com `ollama`.
4. Salve e autorize o acesso ao servidor local. O Ollama ignora o valor da chave e executa a tradução no computador. [Documentação do Ollama](https://docs.ollama.com/api/openai-compatibility)

### Glossário e regras por site

O glossário padrão inclui termos como `reverse shell`, `payload`, `exploit` e `flag`. Você pode editá-lo ou criar regras globais e por domínio.

| Entrada | Resultado |
| --- | --- |
| `reverse shell` | Preserva o termo como aparece no texto original. |
| `flag = sinalizador` | Aplica uma tradução fixa. |
| `[example.org]` | Inicia uma seção no glossário por site. As regras nas linhas seguintes se aplicam ao domínio e a seus subdomínios. |

Regras por site prevalecem sobre as globais, que prevalecem sobre o glossário padrão. Você também pode cadastrar domínios para tradução automática ou ignorá-los. A lista de ignorados tem prioridade.

## Como usar

1. Abra uma página e clique em **Traduzir página** no popup ou pressione `Alt+Shift+Y`.
2. A extensão começa pelos blocos visíveis e traduz os demais conforme você rola. Ela também processa novos parágrafos adicionados à página.
3. Passe o mouse sobre um bloco traduzido para conferir o texto original. Use **Mostrar original** ou o mesmo atalho para reverter a página sem recarregá-la.

### Fidelidade e privacidade

A extensão envia ao provedor os blocos com marcadores, o domínio, o título da página e o título da seção. Os marcadores protegem trechos técnicos, como comandos, URLs e termos do glossário. Links e formatação são preservados no documento. Se a resposta falhar na validação dos marcadores, a extensão repete a solicitação uma vez e mantém o bloco original se a falha persistir.

A chave da API fica no armazenamento local da extensão e é usada para autenticar as solicitações ao provedor configurado. Você pode apagar o cache de traduções em **Opções**.

A extensão atua no documento HTML principal. Iframes, Shadow DOM, páginas internas do navegador e PDFs ficam fora do escopo. A detecção de comandos em texto livre e de editores personalizados usa heurísticas. Confira o original quando a precisão da redação for importante.

## Desenvolvimento

| Tecnologia | Uso |
| --- | --- |
| TypeScript, HTML e CSS | Lógica de tradução, popup e tela de opções. |
| WebExtensions, Manifest V3 e webextension-polyfill | APIs e compatibilidade entre navegadores. |
| Node.js e esbuild | Geração dos pacotes para Chrome e Firefox. |
| node:test e jsdom | Testes unitários de marcadores, glossário, formatação e reversão. |
| Chat Completions e DeepL API | Integrações com os provedores de tradução. |

### Testes

```sh
npm run typecheck
npm test
node scripts/demo.mjs
```

A demonstração local abre em `http://127.0.0.1:8765/`. Para usar o LLM simulado, configure a URL `http://127.0.0.1:8765/v1`, o modelo `demo` e a chave `demo-local`. Para usar o DeepL simulado, configure `http://127.0.0.1:8765/v2` com a mesma chave. O servidor local responde apenas a frases preparadas para o teste.

| Cenário | Resultado esperado |
| --- | --- |
| Proteção de conteúdo | Código, comando, caminho e editor ficam intactos. O link continua clicável e em negrito. |
| Resposta inválida | A linha “Corrupt marker test” permanece no original após duas respostas com marcadores inválidos. |
| Glossário por site | Sob `[127.0.0.1]`, configure `flag = sinalizador` e confira a substituição. |
| Original e cache | Confira o original ao passar o mouse. Alterne a tradução sem recarregar a página. Os blocos já traduzidos podem ser recuperados do cache. |
| Scroll e conteúdo dinâmico | O parágrafo abaixo da dobra é traduzido após a rolagem. O botão **Add a paragraph** insere um parágrafo que também é traduzido. |
| Regras de site | Adicione `127.0.0.1` à lista automática e recarregue a página. Adicione o domínio à lista de ignorados e confira o retorno ao original. |

### Validação nos navegadores

O pacote original foi testado no Chrome for Testing, Firefox e Zen com provedores LLM e DeepL simulados. Foram verificados a autorização para o servidor local, o botão do popup, a reversão, o cache, a rolagem e a tradução de conteúdo dinâmico.

A preservação dos elementos de código também foi verificada no Firefox em conteúdo público usando o provedor simulado.

| Página | Elementos `pre` e `code` preservados |
| --- | ---: |
| [TryHackMe · Linux Fundamentals](https://tryhackme.com/room/linuxfundamentalspart1) | 84 |
| [HTB Academy · Linux Fundamentals](https://academy.hackthebox.com/course/preview/linux-fundamentals) | 35 |
| [Claude Academy · Claude Platform 101](https://academy.claude.com/courses/claude-platform-101) | 2 |

O que falta validar está em [`2FINISH.md:1`](./2FINISH.md#L1).
