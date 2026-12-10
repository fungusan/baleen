import { costumesFor } from './characters';
import { DEFAULT_MODEL, MODELS, THEMES } from './types';
import type { CharacterId, Model, Settings, Theme } from './types';

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
// A retired model id still stored on an install maps to its surviving successor instead of
// quietly dropping the reader back to the default model.
const LEGACY_MODELS: Record<string, Model> = {
  'kimi-k3.1-pro-highspeed': 'kimi-k3.1-pro',
  'kimi-k3': 'kimi-k3.1-pro',
  'deepseek-v4-flash': 'deepseek-v4-pro',
  'deepseek-flash': 'deepseek-v4-pro',
  'qwen3.8-max': 'qwen4-max',
  'glm-5.3': 'deepseek-v4-pro',
  'glm-5.4': 'deepseek-v4-pro',
  'minimax-m3': 'deepseek-v4-pro',
  'minimax-m4': 'deepseek-v4-pro',
};
const model = (v: unknown): Model => {
  if (typeof v !== 'string') return DEFAULT_MODEL;
  const id = LEGACY_MODELS[v] ?? v;
  return (MODELS as readonly string[]).includes(id) ? (id as Model) : DEFAULT_MODEL;
};
/** Keeps only drawings the model actually offers, so a renamed or removed one falls back. */
const outfits = (v: unknown, current: unknown): Partial<Record<Model, CharacterId>> => {
  const raw = record(v);
  const kept: Partial<Record<Model, CharacterId>> = {};
  for (const id of MODELS) {
    const chosen = raw[id];
    if (typeof chosen === 'string' && (costumesFor(id) as readonly string[]).includes(chosen))
      kept[id] = chosen as CharacterId;
  }
  // A drawing stored under a retired id moves to the model that replaced it, so a swapped id
  // never costs the reader their costume.
  for (const [retired, target] of Object.entries(LEGACY_MODELS)) {
    if (kept[target]) continue;
    const chosen = raw[retired];
    if (typeof chosen === 'string' && (costumesFor(target) as readonly string[]).includes(chosen))
      kept[target] = chosen as CharacterId;
  }
  // K3's moonlit drawing moved with its retired id, so a reader last on K3 keeps that costume.
  if (current === 'kimi-k3') {
    const chosen = raw[current];
    kept['kimi-k3.1-pro'] =
      typeof chosen === 'string' &&
      (costumesFor('kimi-k3.1-pro') as readonly string[]).includes(chosen)
        ? (chosen as CharacterId)
        : 'baleen-kimi';
  }
  return kept;
};
const theme = (v: unknown): Theme =>
  typeof v === 'string' && (THEMES as readonly string[]).includes(v) ? (v as Theme) : 'system';
export function sanitizeSettings(raw: unknown): Settings {
  const v = record(raw);
  const p = record(v.position);
  return {
    version: 9,
    theme: theme(v.theme),
    scale: finite(v.scale) ? Math.max(0.6, Math.min(1.6, v.scale)) : 1,
    hidden: bool(v.hidden, false),
    animate: bool(v.animate, true),
    position:
      finite(p.x) && finite(p.y)
        ? { x: Math.max(0, Math.min(1, p.x)), y: Math.max(0, Math.min(1, p.y)) }
        : null,
    model: model(v.model),
    outfits: outfits(v.outfits, v.model),
  };
}
// Deliberately unchanged across the rename: the key is what keeps an existing install's
// preferences alive, and the sanitizer simply drops the per-site fields an older build wrote.
const KEY = 'fungusan-gal.settings.v2';
export const isExtension = () => typeof chrome !== 'undefined' && !!chrome.runtime?.id;
export async function readSettings(): Promise<Settings> {
  if (isExtension()) return sanitizeSettings((await chrome.storage.local.get(KEY))[KEY]);
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return sanitizeSettings(null);
  }
}
export async function writeSettings(settings: Settings): Promise<void> {
  const value = sanitizeSettings(settings);
  if (isExtension()) await chrome.storage.local.set({ [KEY]: value });
  else {
    localStorage.setItem(KEY, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(KEY, { detail: value }));
  }
}
export function watchSettings(listener: (settings: Settings) => void): () => void {
  if (isExtension()) {
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[KEY]) listener(sanitizeSettings(changes[KEY].newValue));
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }
  const local = (event: Event) =>
    listener(sanitizeSettings((event as CustomEvent<unknown>).detail));
  window.addEventListener(KEY, local);
  return () => window.removeEventListener(KEY, local);
}
