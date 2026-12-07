import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const page = `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Technical documentation</title>
<style>body{font:18px/1.6 system-ui,sans-serif;max-width:850px;margin:35px auto}
.spacer{height:155vh} pre{background:#f0f0f0;padding:8px}</style>
<h1>Build guide</h1>
<p id="intro">Read <a href="#section"><strong>the guide</strong></a> and run npm run build --silent in /opt/app.</p>
<p id="terms">Review reverse <em>shell</em>, payload, exploit and flag.</p>
<p id="broken">Corrupt marker test: keep payload unchanged.</p>
<pre id="sample">npm run build --silent
/opt/app</pre>
<div class="monaco-editor" id="editor"><p>Editor block in English</p></div>
<p><code id="code">npm run build</code></p>
<button id="add" type="button">Add a paragraph</button>
<div id="dynamic"></div>
<div class="spacer"></div>
<h2 id="section">More documentation</h2>
<p id="below">This paragraph starts below the viewport.</p>
<script>
  document.querySelector('#add').addEventListener('click', () => {
    const para = document.createElement('p');
    para.id = 'added';
    para.textContent = 'This paragraph was added.';
    document.querySelector('#dynamic').replaceChildren(para);
  });
</script>`;

const phrases = [
  ['Build guide', 'Guia de build'], ['Read ', 'Leia '], ['the guide', 'o guia'],
  [' and run ', ' e execute '], [' in ', ' em '],
  ['Review ', 'Revise '], [' and ', ' e '],
  ['More documentation', 'Mais documentação'],
  ['This paragraph starts below the viewport.', 'Este parágrafo começa abaixo da área visível.'],
  ['This paragraph was added.', 'Este parágrafo foi adicionado.'],
];

export async function startDemo(port = 0) {
  const requests = [];
  const server = createServer(async (request, response) => {
    try {
      if (request.method === 'GET') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
        return;
      }
      const llm = request.url === '/v1/chat/completions';
      const deepl = request.url === '/v2/translate';
      const expected = llm ? 'Bearer' : 'DeepL-Auth-Key';
      if (request.method !== 'POST' || (!llm && !deepl) || request.headers.authorization !== expected + ' demo-local') {
        response.writeHead(401).end();
        return;
      }
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 200_000) { response.writeHead(413).end(); return; }
      }
      const payload = JSON.parse(body);
      const input = llm ? JSON.parse(payload.messages.at(-1).content) : { texto: payload.text[0], contexto: payload.context };
      requests.push({ engine: llm ? 'llm' : 'deepl', ...input });
      let text = input.texto;
      if (text.includes('Corrupt marker test')) text = 'Resposta de teste sem os marcadores necessários.';
      else for (const [source, target] of phrases) text = text.replaceAll(source, target);
      const result = llm ? { choices: [{ finish_reason: 'stop', message: { content: text } }] } :
        { translations: [{ text }] };
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
    } catch {
      response.writeHead(400).end();
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  return { server, requests, base: 'http://127.0.0.1:' + server.address().port };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { base } = await startDemo(8765);
  console.log('Página de teste: ' + base + '/');
  console.log('LLM: ' + base + '/v1 | modelo demo | chave demo-local');
  console.log('DeepL: ' + base + '/v2 | chave demo-local');
}
