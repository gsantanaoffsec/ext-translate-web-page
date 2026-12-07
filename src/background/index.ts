import browser from 'webextension-polyfill';
import { validate, protect } from '../core/placeholders.ts';
import { glossaryFor, matchesHost, parseDomains, parseGlossary, parseSiteGlossaries } from '../core/glossary.ts';
import { CREDENTIAL, SETTINGS, endpoint, settingsFrom } from '../core/settings.ts';
import type { Context, Failure, Request, Result } from '../core/settings.ts';
import { providers, ProviderError } from '../providers/index.ts';
import { cacheKey, cacheRevision, lookup, remember, clear } from './cache.ts';

const inFlight = new Map<string, Promise<Result>>();

async function configured() {
  const data = await browser.storage.local.get([SETTINGS, CREDENTIAL]);
  const settings = settingsFrom(data[SETTINGS]);
  const key = data[CREDENTIAL];
  if (typeof key !== 'string' || !key || (settings.provider === 'llm' && !settings.model)) {
    throw new ProviderError('settings');
  }
  let destination;
  try { destination = endpoint(settings); } catch { throw new ProviderError('settings'); }
  if (!await browser.permissions.contains({ origins: [destination.permission] })) {
    throw new ProviderError('permission');
  }
  return { settings, key, url: destination.url };
}

function requestIsValid(message: Request): boolean {
  return typeof message.text === 'string' && message.text.length > 0 && message.text.length <= 14_000 &&
    typeof message.prefix === 'string' && /^⟦CTX[X]*$/.test(message.prefix) && message.prefix.length <= 100 &&
    Array.isArray(message.original) && message.original.length <= 350 &&
    message.original.every(value => typeof value === 'string') &&
    message.original.join('').length <= 10_000 &&
    message.context !== null && typeof message.context === 'object' &&
    [message.context.title, message.context.section, message.context.domain].every(
      value => typeof value === 'string' && value.length <= 500);
}

function providerContext(context: Context): Context {
  return { ...context, title: protect([context.title], []).gaps[0].replace(/⟦CTX[X]*T\d+⟧/g, '[trecho técnico]'),
    section: protect([context.section], []).gaps[0].replace(/⟦CTX[X]*T\d+⟧/g, '[trecho técnico]') };
}

async function translate(message: Request, senderUrl: string): Promise<Result> {
  try {
    if (!requestIsValid(message)) return { error: 'invalid' };
    const domain = new URL(senderUrl).hostname;
    if (domain !== message.context.domain) return { error: 'invalid' };
    const config = await configured();
    const { settings, url } = config;
    if (parseDomains(settings.ignored).some(host => matchesHost(domain, host))) return { error: 'ignored' };

    const markerPattern = new RegExp(message.prefix + '[BT]\\d+⟧', 'g');
    const markers = message.text.match(markerPattern) ?? [];
    const block = {
      text: message.text, prefix: message.prefix,
      term: markers.filter(marker => marker.startsWith(message.prefix + 'T')),
      boundary: markers.filter(marker => marker.startsWith(message.prefix + 'B')),
    };
    if (markers.length > 700 || !validate(message.text, block)) return { error: 'invalid' };
    const provider = providers[settings.provider];
    const glossary = glossaryFor(parseGlossary(settings.defaults), parseGlossary(settings.glossary),
      parseSiteGlossaries(settings.siteGlossary), domain);
    const key = await cacheKey([4, 'pt-BR', settings.provider, url.href, settings.model,
      message.text, message.original, message.context, glossary]);
    const version = cacheRevision();
    const stored = await lookup(key).catch(() => undefined);
    if (stored && validate(stored, block) && version === cacheRevision()) return { text: stored };
    const pendingKey = key + ':' + version;
    const existing = inFlight.get(pendingKey);
    if (existing) return await existing;

    const operation = (async (): Promise<Result> => {
      const context = providerContext(message.context);
      for (const retry of [false, true]) {
        const text = await provider.translate({ text: message.text, context, markers, retry }, config);
        if (!validate(text, block)) continue;
        await remember(key, text, version).catch(() => {});
        return { text };
      }
      return { error: 'invalid' };
    })();
    inFlight.set(pendingKey, operation);
    try { return await operation; } finally { inFlight.delete(pendingKey); }
  } catch (error) {
    return { error: error instanceof ProviderError ? error.reason : 'provider' };
  }
}

async function readiness(): Promise<{ error?: Failure }> {
  try { await configured(); return {}; }
  catch (error) { return { error: error instanceof ProviderError ? error.reason : 'provider' }; }
}

browser.runtime.onMessage.addListener((message: unknown, sender: browser.Runtime.MessageSender) => {
  if (!message || typeof message !== 'object' || !('type' in message)) return undefined;
  if (message.type === 'translate' && sender.tab && sender.frameId === 0 && sender.url) {
    return translate(message as Request, sender.url);
  }
  if (message.type === 'provider-status') return readiness();
  if (message.type === 'clear-cache' && sender.url?.startsWith(browser.runtime.getURL('options.html'))) {
    return clear().then(() => ({ ok: true }));
  }
  return undefined;
});

browser.commands.onCommand.addListener(async command => {
  if (command !== 'toggle') return;
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return;
  await browser.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});
