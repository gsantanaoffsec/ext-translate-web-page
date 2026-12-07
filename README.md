# Contexto PT

Extensão Manifest V3 para ler páginas técnicas em português brasileiro. A tradução usa o parágrafo, item de lista ou outro bloco de texto junto com o título da página, o título da seção mais próxima e o domínio.

## Tecnologias utilizadas

| Tecnologia | Uso no projeto |
| --- | --- |
| TypeScript | Lógica de tradução, glossário, preservação do DOM e interface da extensão. |
| WebExtensions e Manifest V3 | Integração com Chrome, Firefox e Zen. |
| webextension-polyfill | API de extensões baseada em Promises nos navegadores compatíveis. |
| HTML e CSS | Popup e página de opções. |
| Node.js e esbuild | Geração dos builds para Chrome e Firefox. |
| node:test e jsdom | Testes unitários de marcadores, formatação, glossário e reversão. |
| Chat Completions e DeepL API | Provedores de tradução configuráveis. |

## Instalação local

1. **Chrome.** Extraia o ZIP do Chrome. Abra `chrome://extensions`, ative **Modo do desenvolvedor** e selecione **Carregar sem compactação**. Escolha a pasta com o `manifest.json`.
2. **Firefox e Zen.** Extraia o ZIP do Firefox. Abra `about:debugging#/runtime/this-firefox`, selecione **Carregar extensão temporária** e abra o `manifest.json`. Repita o carregamento após reiniciar o navegador.
3. Abra **Opções** pelo ícone da extensão. Configure o provedor, salve e autorize o acesso ao endereço solicitado pelo navegador. Recarregue as páginas abertas antes da instalação. Use **Traduzir página** no popup ou **Alt+Shift+Y** para traduzir e voltar ao original. Passe o mouse sobre um trecho traduzido para ver o texto original.

## Provedores

| Provedor | Configuração |
| --- | --- |
| LLM compatível com Chat Completions | Informe a URL base da API, o identificador exato do modelo e a chave. Por exemplo, para a OpenAI, a URL base é `https://api.openai.com/v1`. A extensão acrescenta `/chat/completions` à base quando necessário. |
| DeepL | Use `https://api-free.deepl.com/v2` para Free ou `https://api.deepl.com/v2` para Pro e informe a chave correspondente. A extensão usa a API de tradução com proteção XML. |

Use HTTPS para provedores remotos. HTTP é aceito em `localhost` e `127.0.0.1`. A chave é salva no armazenamento local da extensão e usada no cabeçalho de autenticação para o endereço configurado. O provedor recebe o texto com marcadores, o domínio, o título e a seção. O cache local é limitado e pode ser apagado em **Opções**.

## Glossário e sites

- Digite um termo por linha. `reverse shell` preserva a grafia encontrada na página. `flag = sinalizador` aplica a tradução indicada.
- O glossário global sobrescreve o vocabulário padrão. Em **Glossário por site**, use `[example.org]` antes das regras desse domínio. Um domínio mais específico tem prioridade.
- As listas de tradução automática e sites ignorados aceitam um domínio por linha e incluem subdomínios. Ignorar um domínio tem prioridade sobre a tradução automática e manual.

## Build e testes

Requer Node.js 20 ou superior. No diretório do código-fonte, execute:

```sh
npm ci
npm run typecheck
npm test
npm run build:chrome
npm run build:firefox
```

Os builds ficam em `dist/chrome` e `dist/firefox`. Os testes unitários usam um DOM local para conferir identidade das tags, eventos e reversão, além das regras de glossário e de validação de marcadores.

### Roteiro manual por fase

Para executar com dados locais e sem usar créditos, rode `node scripts/demo.mjs` e abra `http://127.0.0.1:8765/`. O provedor de teste substitui apenas as frases preparadas da página. Use `http://127.0.0.1:8765/v1`, modelo `demo` e chave `demo-local` para o LLM. Para simular DeepL, use `http://127.0.0.1:8765/v2` com a mesma chave.

| Fase | Teste manual |
| --- | --- |
| A · Build | Carregue o pacote de cada navegador e abra o popup. |
| B · Blocos e proteção | Traduza a página local. Confira que o link continua clicável, o negrito continua no link e `npm run build --silent`, `/opt/app`, o bloco de código e o editor continuam iguais. |
| C · Provedores e validação | Teste os dois provedores de demonstração. A linha “Corrupt marker test” deve ficar em inglês após duas respostas inválidas. Alterne duas vezes e confira que os blocos bem-sucedidos podem ser recuperados do cache. |
| D · Glossário | Confira `reverse shell`, `payload`, `exploit` e `flag`. Em **Glossário por site**, adicione `[127.0.0.1]` seguido por `flag = sinalizador` em outra linha. Salve e confira a substituição. |
| E · Original | Passe o mouse sobre “Leia”. Confira o tooltip, use **Mostrar original** e reconfira o link e o código sem recarregar a página. |
| F · Scroll e conteúdo dinâmico | Antes de rolar, a seção abaixo da dobra fica em inglês. Role até ela e confira a tradução. Volte ao topo e clique em **Add a paragraph**. O novo parágrafo deve traduzir uma vez. |
| G · Opções | Adicione `127.0.0.1` à lista automática e recarregue. Depois adicione o mesmo domínio aos ignorados e confira que a página volta ao original e o botão fica desabilitado. |

Para o aceite com conteúdo real, abra uma sala à qual você já tenha acesso e compare a versão traduzida com a original por meio do botão da extensão. Verifique especialmente códigos embutidos, caminhos e termos de segurança usados pelo site.

## Limites de fidelidade

A extensão altera nós de texto do documento principal e mantém as tags, os links e seus eventos. A resposta só aparece após validação. Marcadores ausentes, duplicados, fora de ordem ou deslocados para outra tag deixam o bloco no original após uma nova tentativa. Um provider pode devolver prosa imprecisa mesmo com marcadores válidos. Use o tooltip quando a redação exata importar.

A detecção de comandos sem formatação e de editores personalizados usa heurísticas. A extensão cobre editores comuns, conteúdo HTML no documento principal e blocos de até 10.000 caracteres antes de inserir marcadores. Iframes, conteúdo interno a Shadow DOM, páginas privilegiadas e PDFs ficam fora do escopo.

## Referências

- [Manifest V3 e background em Chrome e Firefox](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background)
- [Permissões opcionais de host](https://developer.chrome.com/docs/extensions/reference/api/permissions)
- [API Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)
- [API de tradução do DeepL](https://developers.deepl.com/api-reference/translate/request-translation)
