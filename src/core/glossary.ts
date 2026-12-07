export type Rule = { term: string; replacement: string | null };
export type SiteRules = Record<string, Rule[]>;

export const DEFAULT_GLOSSARY = [
  'exploit', 'payload', 'reverse shell', 'shell', 'flag', 'enumeration',
  'privilege escalation', 'pivoting', 'CTF', 'hash', 'token', 'endpoint', 'middleware',
  'sandbox', 'framework', 'debugger', 'breakpoint', 'stack trace', 'heap', 'buffer overflow',
  'pipeline', 'commit', 'branch', 'pull request', 'webhook', 'cookie', 'fuzzing', 'zero-day',
  'nmap', 'gobuster', 'Burp Suite', 'Wireshark', 'Metasploit', 'PowerShell', 'Docker', 'Kubernetes',
].join('\n');

export function parseGlossary(source: string): Rule[] {
  const rules: Rule[] = [];
  for (const line of source.split(/\r?\n/)) {
    const normalized = line.trim();
    if (!normalized || normalized.startsWith('#')) continue;
    const separator = normalized.indexOf('=');
    const term = (separator < 0 ? normalized : normalized.slice(0, separator)).trim();
    const replacement = separator < 0 ? null : normalized.slice(separator + 1).trim();
    if (!term || replacement === '' || term.length > 200 || (replacement?.length ?? 0) > 500) {
      throw new Error('Entrada de glossário inválida: ' + term.slice(0, 60));
    }
    rules.push({ term, replacement });
  }
  return rules;
}

export function normalizeHost(value: string): string {
  const input = value.trim();
  try {
    const url = new URL('https://' + input);
    if (/[:/?#@*\\\s]/.test(input) || !url.hostname || url.hostname.startsWith('.') ||
        !url.hostname.replace(/\.$/, '').split('.').every(label => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) throw Error();
    return url.hostname.replace(/\.$/, '');
  } catch {
    throw new Error('Domínio inválido: ' + input.slice(0, 80));
  }
}

export function matchesHost(host: string, rule: string): boolean {
  host = host.toLowerCase().replace(/\.$/, '');
  return host === rule || host.endsWith('.' + rule);
}

export function parseDomains(source: string): string[] {
  return [...new Set(source.split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !line.startsWith('#')).map(normalizeHost))];
}

export function parseSiteGlossaries(source: string): SiteRules {
  const sections = Object.create(null) as Record<string, string[]>;
  let domain: string | undefined;
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const header = /^\[([^\]]+)\]$/u.exec(line);
    if (header) {
      domain = normalizeHost(header[1]);
      sections[domain] ??= [];
    } else {
      if (!domain) throw new Error('Comece o glossário por site com [domínio].');
      sections[domain].push(line);
    }
  }
  return Object.fromEntries(Object.entries(sections).map(([host, lines]) =>
    [host, parseGlossary(lines.join('\n'))]));
}

export function glossaryFor(defaults: Rule[], global: Rule[], sites: SiteRules, host: string): Rule[] {
  const rules = new Map<string, Rule>();
  const matching = Object.keys(sites).filter(domain => matchesHost(host, domain))
    .sort((a, b) => a.length - b.length);
  for (const rule of [...defaults, ...global, ...matching.flatMap(domain => sites[domain])]) {
    rules.set(rule.term.toLowerCase(), rule);
  }
  return [...rules.values()].sort((a, b) => b.term.length - a.term.length || a.term.localeCompare(b.term));
}
