import browser from 'webextension-polyfill';
import { DEFAULT_GLOSSARY } from '../core/glossary.ts';
import { BASE, CREDENTIAL, SETTINGS, endpoint, settingsFrom, validateSettings } from '../core/settings.ts';
import type { ProviderId, PublicSettings } from '../core/settings.ts';

const form = document.querySelector<HTMLFormElement>('#settings')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const provider = document.querySelector<HTMLSelectElement>('#provider')!;
const base = document.querySelector<HTMLInputElement>('#base')!;
const model = document.querySelector<HTMLInputElement>('#model')!;
const key = document.querySelector<HTMLInputElement>('#key')!;
const fields = {
  defaults: document.querySelector<HTMLTextAreaElement>('#defaults')!,
  glossary: document.querySelector<HTMLTextAreaElement>('#glossary')!,
  siteGlossary: document.querySelector<HTMLTextAreaElement>('#site-glossary')!,
  auto: document.querySelector<HTMLTextAreaElement>('#auto')!,
  ignored: document.querySelector<HTMLTextAreaElement>('#ignored')!,
};

function providerUI(): void {
  const llm = provider.value === 'llm';
  model.hidden = !llm;
  document.querySelector<HTMLElement>('#model-label')!.hidden = !llm;
  base.placeholder = BASE[provider.value as ProviderId];
}

async function display(): Promise<void> {
  const data = await browser.storage.local.get([SETTINGS, CREDENTIAL]);
  const settings = settingsFrom(data[SETTINGS]);
  provider.value = settings.provider;
  base.value = settings.base;
  model.value = settings.model;
  key.value = typeof data[CREDENTIAL] === 'string' ? data[CREDENTIAL] : '';
  for (const name of Object.keys(fields) as Array<keyof typeof fields>) fields[name].value = settings[name];
  providerUI();
}

provider.addEventListener('change', () => {
  base.value = BASE[provider.value as ProviderId];
  key.value = '';
  providerUI();
});
document.querySelector('#reset-defaults')!.addEventListener('click', () => { fields.defaults.value = DEFAULT_GLOSSARY; });
document.querySelector('#clear')!.addEventListener('click', async () => {
  try {
    const result = await browser.runtime.sendMessage({ type: 'clear-cache' }) as { ok?: boolean } | undefined;
    status.textContent = result?.ok ? 'Cache limpo.' : 'Não foi possível limpar o cache.';
  } catch { status.textContent = 'Não foi possível limpar o cache.'; }
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const settings: PublicSettings = {
    provider: provider.value as ProviderId, base: base.value.trim(), model: model.value.trim(),
    defaults: fields.defaults.value, glossary: fields.glossary.value, siteGlossary: fields.siteGlossary.value,
    auto: fields.auto.value, ignored: fields.ignored.value,
  };
  let origin: string;
  try {
    validateSettings(settings);
    origin = endpoint(settings).permission;
  } catch (error) { status.textContent = (error as Error).message; return; }

  const credential = key.value.trim();
  try {
    if (credential && !await browser.permissions.request({ origins: [origin] })) {
      status.textContent = 'O navegador não autorizou o acesso ao provedor.';
      return;
    }
    await browser.storage.local.set({ [SETTINGS]: settings, [CREDENTIAL]: credential });
    status.textContent = credential ? 'Opções salvas.' : 'Opções salvas. Informe uma chave para traduzir.';
  } catch { status.textContent = 'Não foi possível salvar as opções.'; }
});

void display().catch(() => { status.textContent = 'Não foi possível ler as opções.'; }).finally(() => {
  form.inert = false;
  form.removeAttribute('aria-busy');
});
