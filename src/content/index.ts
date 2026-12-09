import browser from 'webextension-polyfill';
import { apply, BLOCKS, capture, HEADINGS, isCurrent, PROTECTED, revert } from '../core/dom.ts';
import type { Change } from '../core/dom.ts';
import { glossaryFor, matchesHost, parseDomains, parseGlossary, parseSiteGlossaries } from '../core/glossary.ts';
import type { Rule } from '../core/glossary.ts';
import { protect, restore, validate } from '../core/placeholders.ts';
import { CREDENTIAL, SETTINGS, settingsFrom } from '../core/settings.ts';
import type { Context, Failure, Request, Result } from '../core/settings.ts';
import { originalTooltip } from './tooltip.ts';

type Snapshot = ReturnType<typeof capture>;
type Candidate = { snapshot: Snapshot; context: Context; status: 'waiting' | 'running' | 'done' };
type Session = {
  changes: Map<Element, { change: Change; original: string }>;
  candidates: Map<Element, Candidate>;
  visible: Set<Element>; rules: Rule[];
  activeRequests: number; failures: number; error?: Failure;
  paused: boolean; frame: number; intersection: IntersectionObserver; mutations: MutationObserver;
  disposeTooltip: () => void;
};

const domain = location.hostname;
let session: Session | undefined;
let manual: boolean | undefined;
let lastError: Failure | undefined;
let disabled = false;
let revision = 0;
const fatal = new Set<Failure>(['settings', 'permission', 'api-key', 'rate-limit', 'ignored']);

function stop(): void {
  const active = session;
  if (!active) return;
  session = undefined;
  active.intersection.disconnect();
  active.mutations.disconnect();
  if (active.frame) cancelAnimationFrame(active.frame);
  active.disposeTooltip();
  for (const { change } of active.changes.values()) revert(change);
}

function status() {
  return { translated: session !== undefined, count: session?.changes.size ?? 0,
    failures: session?.failures ?? 0, error: lastError ?? session?.error,
    pending: (session?.activeRequests ?? 0) > 0 };
}

function schedule(active: Session): void {
  if (session !== active || active.frame) return;
  active.frame = requestAnimationFrame(() => {
    active.frame = 0;
    if (session === active) scan(active);
  });
}

function screenVisible(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || rect.bottom <= 0 || rect.right <= 0 ||
      rect.top >= innerHeight || rect.left >= innerWidth) return false;
  const style = getComputedStyle(element);
  return style.visibility === 'visible' && style.contentVisibility !== 'hidden';
}

function scan(active: Session): void {
  const title = document.title.trim().slice(0, 500);
  for (const [element, record] of active.changes) {
    if (isCurrent(record.change.current)) continue;
    if (element.isConnected) revert(record.change);
    active.changes.delete(element);
  }
  for (const [element, candidate] of active.candidates) {
    if (isCurrent(candidate.snapshot)) continue;
    active.intersection.unobserve(element);
    active.candidates.delete(element);
    active.visible.delete(element);
  }
  let section = '';
  const sections: Array<{ element: Element; title: string }> = [];
  for (const element of document.querySelectorAll(BLOCKS + ',' + HEADINGS)) {
    if (element.closest(PROTECTED)) continue;
    if (element.matches(HEADINGS)) {
      section = (active.changes.get(element)?.original ?? element.textContent ?? '').trim().slice(0, 500);
      const scope = element.closest('section,article,aside,main,[role=region]') ?? document.body;
      if (scope) sections.push({ element: scope, title: section });
    }
    if (active.candidates.has(element) || active.changes.has(element)) continue;
    const snapshot = capture(element);
    const prose = snapshot.gaps.map(gap => gap.original).join('');
    if (!/\p{L}/u.test(prose) || prose.length > 10_000 || snapshot.gaps.length > 350) continue;
    while (sections.length && !sections[sections.length - 1].element.contains(element)) sections.pop();
    section = sections[sections.length - 1]?.title ?? '';
    const candidate: Candidate = { snapshot, context: { title, section, domain }, status: 'waiting' };
    active.candidates.set(element, candidate);
    active.intersection.observe(element);
  }
  pump(active);
}

function pump(active: Session): void {
  if (session !== active || active.paused || document.visibilityState === 'hidden') return;
  for (const element of active.visible) {
    if (active.activeRequests >= 2) break;
    const candidate = active.candidates.get(element);
    if (!candidate || candidate.status !== 'waiting' || !screenVisible(element)) continue;
    candidate.status = 'running';
    active.activeRequests++;
    void run(active, candidate).catch(() => { active.error = 'provider'; active.failures++; }).finally(() => {
      active.activeRequests--;
      if (active.candidates.get(element) === candidate) {
        candidate.status = 'done';
        active.intersection.unobserve(element);
        active.visible.delete(element);
      }
      pump(active);
    });
  }
}

async function run(active: Session, candidate: Candidate): Promise<void> {
  const { snapshot, context } = candidate;
  const element = snapshot.block;
  const originalGaps = snapshot.gaps.map(gap => gap.original);
  const block = protect(originalGaps, active.rules, snapshot.opaqueAfter);
  if (block.text.length > 14_000 || block.term.length + block.boundary.length > 700) return;
  if (!isCurrent(snapshot)) { schedule(active); return; }
  const result: Result = block.hasProse
    ? await browser.runtime.sendMessage({
      type: 'translate', text: block.text, prefix: block.prefix, original: originalGaps, context,
    } satisfies Request) as Result
    : { text: block.text };
  if (session !== active || active.candidates.get(element) !== candidate || !isCurrent(snapshot)) {
    schedule(active);
    return;
  }
  if ('error' in result) {
    active.failures++;
    active.error = result.error;
    if (fatal.has(result.error)) active.paused = true;
    return;
  }
  const gaps = validate(result.text, block);
  if (!gaps) { active.failures++; active.error = 'invalid'; return; }
  const translated = gaps.map(gap => restore(gap, block));
  if (translated.every((gap, index) => gap === snapshot.gaps[index].original)) return;
  const original = element.textContent ?? '';
  const change = apply(snapshot, translated);
  active.candidates.delete(element);
  active.intersection.unobserve(element);
  active.visible.delete(element);
  active.changes.set(element, { change, original });
}

async function configure(): Promise<void> {
  const version = ++revision;
  stop();
  lastError = undefined;
  const data = await browser.storage.local.get(SETTINGS);
  if (version !== revision) return;
  const settings = settingsFrom(data[SETTINGS]);
  disabled = parseDomains(settings.ignored).some(host => matchesHost(domain, host));
  if (disabled) { lastError = 'ignored'; return; }
  if (!(manual ?? parseDomains(settings.auto).some(host => matchesHost(domain, host)))) return;

  const readiness = await browser.runtime.sendMessage({ type: 'provider-status' }) as { error?: Failure };
  if (version !== revision) return;
  if (readiness.error) { lastError = readiness.error; return; }

  const rules = glossaryFor(parseGlossary(settings.defaults), parseGlossary(settings.glossary),
    parseSiteGlossaries(settings.siteGlossary), domain);
  const changes = new Map<Element, { change: Change; original: string }>();
  const active: Session = {
    changes, candidates: new Map(), visible: new Set(), rules,
    failures: 0, activeRequests: 0, paused: false, frame: 0,
    intersection: new IntersectionObserver(entries => {
      for (const entry of entries) {
        const candidate = active.candidates.get(entry.target);
        if (entry.isIntersecting && candidate?.status === 'waiting') active.visible.add(entry.target);
        else active.visible.delete(entry.target);
      }
      pump(active);
    }),
    mutations: new MutationObserver(records => {
      if (records.some(record =>
        !(record.target instanceof Element && record.target.closest('[data-contexto-tooltip]')))) schedule(active);
    }),
    disposeTooltip: originalTooltip(changes),
  };
  session = active;
  active.mutations.observe(document.documentElement, {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'contenteditable', 'translate', 'open'],
  });
  scan(active);
}

async function configureSafely(): Promise<void> {
  try { await configure(); } catch { lastError = 'provider'; }
}

const initial = configureSafely();

document.addEventListener('visibilitychange', () => { if (session) schedule(session); });
browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (SETTINGS in changes || CREDENTIAL in changes)) void configureSafely();
});
browser.runtime.onMessage.addListener((message: unknown, sender: browser.Runtime.MessageSender) => {
  if (sender.id !== browser.runtime.id || !message || typeof message !== 'object' || !('type' in message)) return undefined;
  if (message.type === 'status') return initial.then(status);
  if (message.type !== 'toggle') return undefined;
  return initial.then(async () => {
    if (disabled) return status();
    manual = !session;
    await configureSafely();
    return status();
  });
});
