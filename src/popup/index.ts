import browser from 'webextension-polyfill';
import { errors } from '../core/settings.ts';
import type { Failure } from '../core/settings.ts';

const status = document.querySelector<HTMLParagraphElement>('#status')!;
const toggle = document.querySelector<HTMLButtonElement>('#toggle')!;
type View = { translated: boolean; count: number; failures: number; pending: boolean; error?: Failure };

async function update(type: 'status' | 'toggle'): Promise<void> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) throw Error();
    const view = await browser.tabs.sendMessage(tab.id, { type }) as View;
    toggle.textContent = view.translated ? 'Mostrar original' : 'Traduzir página';
    toggle.disabled = view.error === 'ignored';
    const summary = view.translated
      ? view.count + ' blocos traduzidos' + (view.failures ? ' · ' + view.failures + ' mantidos no original' : '') + '.'
      : 'Página no original.';
    status.textContent = view.error ? (view.translated ? summary + ' ' : '') + errors[view.error] :
      (view.pending ? 'Traduzindo os blocos visíveis… ' : '') + summary;
  } catch {
    status.textContent = 'Abra ou recarregue uma página HTTP ou HTTPS para traduzir.';
    toggle.disabled = true;
  }
}

toggle.addEventListener('click', async () => {
  toggle.disabled = true;
  await update('toggle');
});
document.querySelector('#options')!.addEventListener('click', () => { void browser.runtime.openOptionsPage(); });
void update('status');
window.setInterval(() => { if (!toggle.disabled) void update('status'); }, 900);
