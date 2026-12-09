import type { Rule } from './glossary.ts';

const artifacts = [
  /(?:https?|ftp|ssh|git):\/\/[^\s<>"'`]+|www\.[^\s<>"'`]+/giu,
  /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/giu,
  /\bCVE-\d{4}-\d{4,}\b/gi,
  /\b(?:[a-f\d]{128}|[a-f\d]{96}|[a-f\d]{64}|[a-f\d]{56}|[a-f\d]{40}|[a-f\d]{32}|[a-f\d]{16})\b/gi,
  /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?(?:\/\d{1,2})?\b/g,
  /(?<![\p{L}\p{N}:])(?:[\da-f]*:){2,}[\da-f:.]*(?:%[\w.-]+)?(?:\/\d{1,3})?(?![\p{L}\p{N}:])/giu,
  /(?<![\w/:])(?:(?:[a-z]:\\|\\\\|\.{1,2}[\\/]|~\/|\/)[\w.@%~+\\/-][\w.@%~+\\/:=-]*|[\w.@%~+-]+\/(?:[\w.@%~+-]+\/)*[\w.@%~+-]+\.[\w-]+)(?![\w/])/gim,
  /(?<![\w-])--?[\p{L}\p{N}][\w-]*(?:=(?:"[^"\n]*"|'[^'\n]*'|[^\s,;!?<>"'`]+))?/gu,
  /`[^`\n]+`/g,
];

const commandStart = /(?:^|\n)[ \t]*(?:\$ |PS [^>\r\n]*> )[^\r\n]+/g;
const command = /\b(?:(?:npm|pnpm|yarn|git|docker|kubectl|pip|pip3|cargo|dotnet)\s+(?:run|install|test|build|clone|status|checkout|switch|pull|push|compose|exec|apply|get|add|restore|list|show|publish)|(?:cd|ls|pwd|cat|echo|mkdir|cp|mv|python3?|node|curl|wget|grep|rg|nmap|gobuster|ssh|ipconfig|ping)(?=\s+(?:--?[\w-]|(?:\.{0,2}\/|~\/|[a-z]:\\)|[^\s,.;!?]+\.(?:js|mjs|ts|py|txt|json|ya?ml|sh)\b)))(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|--?[\w-]+(?:=[\w.@%+:~\/\\=-]+)?|(?:https?:\/\/|[./~]|[a-z]:\\)[\w.@%+:~\/\\?&=#-]+|[\w-]+\.(?:js|mjs|ts|py|txt|json|ya?ml|sh)\b|[a-z0-9][\w-]*(?=[ \t]+--?[\w-]))){0,16}/gi;
const buildScript = /\b(?:npm|pnpm|yarn)\s+run[ \t]+[\w:-]+(?:[ \t]+--?[\w-]+(?:=[\w.-]+)?)*/gi;

export type ProtectedBlock = {
  text: string;
  gaps: string[];
  boundary: string[];
  term: string[];
  values: string[];
  prefix: string;
  hasProse: boolean;
};

type Match = { start: number; end: number; replacement: string | null; priority: number };

function escapes(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function technicalValue(match: string, regex: RegExp): string {
  let value = match.trim();
  if (regex === commandStart) return value;
  value = value.replace(/[.,;!?]+$/u, '');
  if (regex === artifacts[0]) {
    while (value.endsWith(')') && value.split(')').length > value.split('(').length) {
      value = value.slice(0, -1);
    }
  }
  if (regex === artifacts[5]) {
    try {
      const ip = value.split(/[/%]/u, 1)[0];
      new URL('http://[' + ip + ']');
    } catch {
      return '';
    }
  }
  return value;
}

const technicalPatterns = [commandStart, buildScript, command, ...artifacts];
const termKey = (term: string): string => term.toLowerCase().replace(/[\p{Zs}\t]+/gu, ' ');

function collectMatches(source: string, pattern: RegExp | null, rules: Map<string, Rule>): Match[] {
  const matches: Match[] = [];
  for (const [priority, regex] of technicalPatterns.entries()) {
    for (const match of source.matchAll(regex)) {
      const value = technicalValue(match[0], regex);
      const start = match.index + (match[0].length - match[0].trimStart().length);
      if (value) matches.push({ start, end: start + value.length, replacement: null, priority });
    }
  }
  if (pattern) {
    for (const match of source.matchAll(pattern)) {
      const rule = rules.get(termKey(match[0]));
      if (rule) matches.push({ start: match.index, end: match.index + match[0].length,
        replacement: rule.replacement, priority: technicalPatterns.length });
    }
  }
  return matches.sort((a, b) => a.start - b.start || a.priority - b.priority || b.end - a.end);
}

function splitMatches(gaps: string[], matches: Match[]): Match[][] {
  const parts: Match[][] = gaps.map(() => []);
  let gapIndex = 0;
  let offset = 0;
  let end = 0;
  for (const match of matches) {
    if (match.start < end) continue;
    end = match.end;
    let replacement = match.replacement;
    while (gapIndex < gaps.length && offset < match.end) {
      const limit = offset + gaps[gapIndex].length;
      const from = Math.max(match.start, offset);
      const to = Math.min(match.end, limit);
      if (from < to) {
        parts[gapIndex].push({ ...match, start: from - offset, end: to - offset, replacement });
        if (replacement !== null) replacement = '';
      }
      if (limit > match.end) break;
      gapIndex++;
      offset = limit;
    }
  }
  return parts;
}

export function protect(gaps: string[], glossary: Rule[], opaqueAfter: ReadonlySet<number> = new Set()): ProtectedBlock {
  const source = gaps.join('\n');
  let prefix = '⟦CTX';
  while (source.toLowerCase().includes(prefix.toLowerCase()) ||
    glossary.some(rule => rule.replacement?.toLowerCase().includes(prefix.toLowerCase()))) prefix += 'X';
  const values: string[] = [];
  const term: string[] = [];
  const boundary = gaps.slice(1).map((_, index) => prefix + 'B' + index + '⟧');
  const pattern = glossary.length ? new RegExp(
    '(?<![\\p{L}\\p{N}_])(?:' + glossary.map(rule => escapes(rule.term).replace(/[ \t]+/g, '[\\p{Zs}\\t]+')).join('|') +
    ')(?![\\p{L}\\p{N}_])', 'giu',
  ) : null;
  const rules = new Map(glossary.map(rule => [termKey(rule.term), rule]));
  let hasProse = false;
  const protectedGaps: string[] = [];
  let first = 0;
  for (let last = 0; last < gaps.length; last++) {
    if (last < gaps.length - 1 && !opaqueAfter.has(last)) continue;
    const run = gaps.slice(first, last + 1);
    first = last + 1;
    const matches = splitMatches(run, collectMatches(run.join(''), pattern, rules));
    run.forEach((gap, index) => {
      let end = 0;
      let text = '';
      for (const match of matches[index]) {
        const marker = prefix + 'T' + term.length + '⟧';
        term.push(marker);
        values.push(match.replacement ?? gap.slice(match.start, match.end));
        const prose = gap.slice(end, match.start);
        hasProse ||= /\p{L}/u.test(prose);
        text += prose + marker;
        end = match.end;
      }
      const tail = gap.slice(end);
      hasProse ||= /\p{L}/u.test(tail);
      protectedGaps.push(text + tail);
    });
  }
  const text = protectedGaps.map((gap, index) => (boundary[index - 1] ?? '') + gap).join('');
  return { text, gaps: protectedGaps, boundary, term, values, prefix, hasProse };
}

export function validate(response: string, block: Pick<ProtectedBlock, 'text' | 'term' | 'boundary' | 'prefix'>): string[] | null {
  if (!response.trim() || response.length > block.text.length * 4 + 512) return null;
  const markerPattern = new RegExp(escapes(block.prefix) + '[BT]\\d+⟧', 'g');
  const markers = response.match(markerPattern) ?? [];
  const expected = new Set([...block.term, ...block.boundary]);
  if (markers.length !== expected.size || !markers.every(marker => expected.delete(marker))) return null;
  if (response.replace(markerPattern, '').toLowerCase().includes(block.prefix.toLowerCase())) return null;
  const originalProse = block.text.replace(markerPattern, '');
  const translatedProse = response.replace(markerPattern, '');
  if (/\p{L}/u.test(originalProse) && !/\p{L}/u.test(translatedProse)) return null;
  if (markers.filter(marker => marker.startsWith(block.prefix + 'B')).some((marker, index) =>
    marker !== block.boundary[index])) return null;
  const boundaryPattern = new RegExp(escapes(block.prefix) + 'B\\d+⟧', 'g');
  const termPattern = new RegExp(escapes(block.prefix) + 'T\\d+⟧', 'g');
  const gaps = response.split(boundaryPattern);
  const originalGaps = block.text.split(boundaryPattern);
  if (gaps.length !== originalGaps.length) return null;
  for (const [index, gap] of gaps.entries()) {
    const expectedTerms = (originalGaps[index].match(termPattern) ?? []).sort().join('');
    const actualTerms = (gap.match(termPattern) ?? []).sort().join('');
    if (expectedTerms !== actualTerms) return null;
    if (/\p{L}/u.test(originalGaps[index].replace(termPattern, '')) &&
        !/\p{L}/u.test(gap.replace(termPattern, ''))) return null;
  }
  return gaps;
}

export function restore(gap: string, block: ProtectedBlock): string {
  return gap.replace(new RegExp(escapes(block.prefix) + 'T(\\d+)⟧', 'g'),
    (_, index: string) => block.values[Number(index)]);
}
