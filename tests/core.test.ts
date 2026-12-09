import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { protect, validate, restore } from '../src/core/placeholders.ts';
import { glossaryFor, parseGlossary, parseSiteGlossaries } from '../src/core/glossary.ts';
import { capture, apply, revert, isCurrent } from '../src/core/dom.ts';

test('preserva artefatos técnicos e mantém pontuação da frase livre', () => {
  const block = protect(['Open https://example.org/a, contact dev@example.org, use npm run build --silent in /opt/app. See 192.0.2.12, 2001:db8::1, CVE-2024-12345 and d41d8cd98f00b204e9800998ecf8427e.'], []);
  assert.equal(block.values.length, 8);
  assert.equal(block.gaps[0].includes('npm'), false);
  assert.equal(block.values[2], 'npm run build --silent');
  assert.equal(block.values[3], '/opt/app');
  assert.equal(restore(block.gaps[0], block), 'Open https://example.org/a, contact dev@example.org, use npm run build --silent in /opt/app. See 192.0.2.12, 2001:db8::1, CVE-2024-12345 and d41d8cd98f00b204e9800998ecf8427e.');
});

test('prioriza glossário do site, usa maior termo e preserva a caixa original', () => {
  const rules = glossaryFor(parseGlossary('reverse shell\nflag'), parseGlossary('flag = marcador'),
    parseSiteGlossaries('[example.org]\nflag = sinalizador'), 'lab.example.org');
  const block = protect(['Reverse Shell, flag, Flagship.'], rules);
  assert.deepEqual(block.values, ['Reverse Shell', 'sinalizador']);
  assert.match(block.gaps[0], /Flagship/);
});

test('preserva um termo que atravessa tags inline', () => {
  const block = protect(['Explain reverse ', 'shell', ' in context.'], parseGlossary('reverse shell\nshell'));
  assert.deepEqual(block.values, ['reverse ', 'shell']);
  assert.equal(block.gaps.join('').includes('reverse'), false);
});

test('preserva IPv6 com compressão no final', () => {
  const block = protect(['Addresses: 2001:db8:: and ::1.'], []);
  assert.deepEqual(block.values, ['2001:db8::', '::1']);
});

test('recusa marcador omitido, repetido, trocado ou modificado e aceita reordenar termos', () => {
  const block = protect(['Use flag and payload ', 'here', '.'], parseGlossary('flag\npayload'));
  assert.ok(validate(block.text, block));
  assert.equal(validate(block.text.replace(block.term[0], ''), block), null);
  assert.equal(validate(block.text + block.term[0], block), null);
  assert.equal(validate(block.text.replace(block.term[0], block.term[0].toLowerCase()), block), null);
  assert.equal(validate(block.text.replace(block.boundary[0], block.boundary[1]), block), null);
  const swapped = block.text.replace(block.term[0], '~').replace(block.term[1], block.term[0]).replace('~', block.term[1]);
  assert.ok(validate(swapped, block));
  const moved = block.text.replace(block.term[0], '').replace(block.boundary[0], block.boundary[0] + block.term[0]);
  assert.equal(validate(moved, block), null);
  assert.equal(validate(block.text.replace('here', ''), block), null);
});

test('restaura a formatação inline com as mesmas tags e preserva código e eventos', () => {
  const { document } = new JSDOM('<p>Read <a href="/guide"><strong>the guide</strong></a> before <code>npm run build</code>.</p>').window;
  const paragraph = document.querySelector('p')!;
  const link = paragraph.querySelector('a')!;
  const strong = paragraph.querySelector('strong')!;
  const code = paragraph.querySelector('code')!;
  const original = paragraph.innerHTML;
  let clicked = false;
  link.addEventListener('click', event => { event.preventDefault(); clicked = true; });
  const snapshot = capture(paragraph);
  const block = protect(snapshot.gaps.map(gap => gap.original), []);
  const translated = block.text.replace('Read ', 'Leia ').replace('the guide', 'o guia').replace(' before ', ' antes de ');
  assert.ok(validate(translated, block));
  const change = apply(snapshot, validate(translated, block)!.map(gap => restore(gap, block)));
  assert.equal(paragraph.querySelector('strong'), strong);
  assert.equal(paragraph.querySelector('code'), code);
  assert.equal(code.textContent, 'npm run build');
  assert.equal(paragraph.textContent, 'Leia o guia antes de npm run build.');
  link.click();
  assert.equal(clicked, true);
  assert.equal(isCurrent(change.current), true);
  revert(change);
  assert.equal(paragraph.innerHTML, original);
});

test('reversão preserva a edição de uma SPA e HTML retornado permanece texto', () => {
  const { document } = new JSDOM('<p>Read <strong>this</strong>.</p>').window;
  const p = document.querySelector('p')!;
  const change = apply(capture(p), ['<img src=x>', 'isto', '.']);
  assert.equal(p.querySelector('img'), null);
  p.querySelector('strong')!.firstChild!.nodeValue = 'Updated';
  assert.equal(isCurrent(change.current), false);
  revert(change);
  assert.equal(p.textContent, 'Read Updated.');
});

test('protege comandos, caminhos e URLs que atravessam formatação inline', () => {
  const { document } = new JSDOM('<p>Run <strong>npm</strong> run build in <em>/opt</em>/app and read https://<span>example.org</span>/guide.</p>').window;
  const snapshot = capture(document.querySelector('p')!);
  const block = protect(snapshot.gaps.map(gap => gap.original), [], snapshot.opaqueAfter);
  assert.deepEqual(block.values, ['npm', ' run build', '/opt', '/app', 'https://', 'example.org', '/guide']);
  assert.doesNotMatch(block.text, /npm|build|\/opt|example\.org/);
  const translated = validate(block.text.replace('Run ', 'Execute ').replace(' in ', ' em ').replace(' and read ', ' e leia '), block);
  assert.ok(translated);
  const strong = snapshot.block.querySelector('strong');
  apply(snapshot, translated.map(gap => restore(gap, block)));
  assert.equal(snapshot.block.querySelector('strong'), strong);
  assert.equal(snapshot.block.textContent, 'Execute npm run build em /opt/app e leia https://example.org/guide.');
});

test('mantém separados os trechos divididos por código ou quebra de linha', () => {
  const { document } = new JSDOM('<p>Run npm<code>literal</code> run build and reverse<br> shell.</p>').window;
  const snapshot = capture(document.querySelector('p')!);
  const block = protect(snapshot.gaps.map(gap => gap.original), parseGlossary('reverse shell'), snapshot.opaqueAfter);
  assert.deepEqual(block.values, []);
  assert.match(block.text, /Run npm/);
  assert.doesNotMatch(block.text, /literal/);
});
