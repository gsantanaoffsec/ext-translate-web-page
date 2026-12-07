import { build } from 'esbuild';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const target = process.argv[2];
if (!['chrome', 'firefox'].includes(target)) throw new Error('Escolha chrome ou firefox');
const outdir = 'dist/' + target;
const firefox = target === 'firefox';
await mkdir(outdir, { recursive: true });
const manifest = {
  manifest_version: 3,
  name: 'Contexto PT',
  version: '1.0.0',
  description: 'Traduz páginas técnicas para português brasileiro com glossário e preservação de código.',
  permissions: ['storage'],
  optional_host_permissions: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
  background: firefox ? { scripts: ['background.js'] } : { service_worker: 'background.js' },
  action: { default_title: 'Contexto PT', default_popup: 'popup.html' },
  options_ui: { page: 'options.html', open_in_tab: true },
  commands: {
    toggle: { suggested_key: { default: 'Alt+Shift+Y' }, description: 'Traduzir ou mostrar o original' }
  },
  content_scripts: [{
    matches: ['http://*/*', 'https://*/*'],
    js: ['content.js'],
    run_at: 'document_idle'
  }],
  ...(firefox ? { browser_specific_settings: { gecko: {
    id: 'contexto-pt@local.extension', strict_min_version: '128.0',
    data_collection_permissions: { required: ['websiteContent', 'browsingActivity'] }
  } } } : {})
};
await build({
  entryPoints: {
    background: 'src/background/index.ts', content: 'src/content/index.ts',
    options: 'src/options/index.ts', popup: 'src/popup/index.ts'
  },
  bundle: true, outdir, format: 'iife', platform: 'browser', target: firefox ? 'firefox128' : 'chrome120',
});
const license = require.resolve('webextension-polyfill/package.json');
await Promise.all([
  writeFile(outdir + '/manifest.json', JSON.stringify(manifest, null, 2) + '\n'),
  ...['popup.html', 'options.html', 'ui.css'].map(file => copyFile('static/' + file, outdir + '/' + file)),
  copyFile(join(dirname(license), 'LICENSE'), outdir + '/LICENSE-webextension-polyfill.txt'),
]);
console.log('Manifest V3 preparado em ' + outdir);
