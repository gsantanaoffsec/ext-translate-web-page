import { DEFAULT_GLOSSARY, parseDomains, parseGlossary, parseSiteGlossaries } from './glossary.ts';

export type ProviderId = 'llm' | 'deepl';
export type PublicSettings = {
  provider: ProviderId; base: string; model: string; defaults: string; glossary: string;
  siteGlossary: string; auto: string; ignored: string;
};
export type Context = { title: string; section: string; domain: string };
export type Request = { type: 'translate'; text: string; prefix: string; original: string[]; context: Context; };
export type Failure = 'settings' | 'permission' | 'api-key' | 'rate-limit' | 'provider' | 'invalid' | 'ignored';
export type Result = { text: string } | { error: Failure };
export const SETTINGS = 'settings';
export const CREDENTIAL = 'credential';
export const CACHE = 'translationCache';
export const BASE = { llm: 'https://api.openai.com/v1', deepl: 'https://api-free.deepl.com/v2' };
export const INITIAL: PublicSettings = {
  provider: 'llm', base: BASE.llm, model: '',
  defaults: DEFAULT_GLOSSARY, glossary: '', siteGlossary: '', auto: '', ignored: '',
};

export function settingsFrom(stored: unknown): PublicSettings {
  return { ...INITIAL, ...(stored && typeof stored === 'object' ? stored : {}) };
}

export function endpoint(settings: PublicSettings): { url: URL; permission: string } {
  let url: URL;
  try { url = new URL(settings.base); } catch { throw Error('Informe uma URL base válida.'); }
  const loopback = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) {
    throw Error('Use HTTPS ou HTTP local em localhost ou 127.0.0.1.');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw Error('Use uma URL base sem credenciais, parâmetro ou fragmento.');
  }
  const suffix = settings.provider === 'llm' ? '/chat/completions' : '/translate';
  url.pathname = url.pathname.replace(/\/+$/, '');
  if (!url.pathname.endsWith(suffix)) url.pathname = url.pathname.replace(/\/+$/, '') + suffix;
  return { url, permission: url.protocol + '//' + url.hostname + '/*' };
}

export function validateSettings(settings: PublicSettings): void {
  endpoint(settings);
  if (settings.provider === 'llm' && !settings.model.trim()) throw Error('Informe o modelo do LLM.');
  const rules = parseGlossary(settings.defaults).length + parseGlossary(settings.glossary).length +
    Object.values(parseSiteGlossaries(settings.siteGlossary)).flat().length;
  if (rules > 1000) throw Error('O glossário aceita até 1.000 termos.');
  parseDomains(settings.auto);
  parseDomains(settings.ignored);
}

export const errors: Record<Failure, string> = {
  settings: 'Configure o provedor nas opções.',
  permission: 'Autorize o acesso ao provedor nas opções.',
  'api-key': 'O provedor recusou a chave da API.',
  'rate-limit': 'O provedor limitou as solicitações. Tente novamente mais tarde.',
  provider: 'O provedor não respondeu à tradução.',
  invalid: 'O provedor devolveu marcadores inválidos. O bloco continua no original.',
  ignored: 'Este site está na lista de ignorados.',
};
