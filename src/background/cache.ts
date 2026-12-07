import browser from 'webextension-polyfill';
import { CACHE } from '../core/settings.ts';

type Entry = { key: string; text: string };
let pending = Promise.resolve();
let revision = 0;

export function cacheRevision(): number { return revision; }

export async function cacheKey(parts: unknown[]): Promise<string> {
  const result = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(parts)));
  return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function entries(): Promise<Entry[]> {
  const data = await browser.storage.local.get(CACHE);
  return Array.isArray(data[CACHE]) ? data[CACHE] as Entry[] : [];
}

export async function lookup(key: string): Promise<string | undefined> {
  return (await entries()).find(entry => entry.key === key)?.text;
}

function serialize(operation: () => Promise<void>): Promise<void> {
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

export async function remember(key: string, text: string, version: number): Promise<void> {
  await serialize(async () => {
    if (version !== revision) return;
    const ordered = [{ key, text }, ...(await entries()).filter(entry => entry.key !== key)];
    const bounded: Entry[] = [];
    let size = 0;
    for (const entry of ordered.slice(0, 350)) {
      size += entry.text.length * 6 + 100;
      if (size > 1_800_000) break;
      bounded.push(entry);
    }
    await browser.storage.local.set({ [CACHE]: bounded });
  });
}

export async function clear(): Promise<void> {
  revision++;
  await serialize(() => browser.storage.local.remove(CACHE));
}
