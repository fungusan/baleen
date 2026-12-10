import type { CharacterId, Model } from './types';

export interface Character {
  id: CharacterId;
  /** Accessible name for the card. */
  name: string;
  /** Costume name, shown when a model offers more than one drawing. */
  label: string;
  /** Glow colour, taken from the character's palette in the supplied art. */
  accent: string;
  /** Width / height of the trimmed full-body art, so the overlay box hugs the figure. */
  aspect: number;
}
// A model offers one or more drawings and the reader picks among them. DeepSeek V4 Pro pairs the
// maid with the moon-staff gown and Kimi K3.1 Pro pairs the pumpkin cat with the moonlit flute;
// Qwen4 Max has one drawing. Each model's first entry is its default.
export const CHARACTERS: readonly Character[] = [
  {
    id: 'baleen',
    name: 'Baleen',
    label: 'Maid',
    accent: '#2f4a8a',
    aspect: 0.553,
  },
  {
    id: 'baleen-pro-witch',
    name: 'Baleen',
    label: 'Witch',
    accent: '#5b4a7e',
    aspect: 0.5548,
  },
  {
    id: 'baleen-kimi',
    name: 'Baleen',
    label: 'Moonlit',
    accent: '#3b3f7a',
    aspect: 0.5346,
  },
  {
    id: 'baleen-kimi-halloween',
    name: 'Baleen',
    label: 'Pumpkin',
    accent: '#b8601f',
    aspect: 0.5375,
  },
  {
    id: 'baleen-qwen',
    name: 'Baleen',
    label: 'Fan',
    accent: '#5667c9',
    aspect: 0.5192,
  },
];
const COSTUMES: Record<Model, readonly CharacterId[]> = {
  'deepseek-v4-pro': ['baleen', 'baleen-pro-witch'],
  'kimi-k3.1-pro': ['baleen-kimi-halloween', 'baleen-kimi'],
  'qwen4-max': ['baleen-qwen'],
};
export const costumesFor = (model: Model): readonly CharacterId[] => COSTUMES[model];
/** The chosen drawing for a model, falling back to its first when nothing valid was stored. */
export const costumeFor = (
  model: Model,
  outfits: Partial<Record<Model, CharacterId>>,
): CharacterId => {
  const chosen = outfits[model];
  return chosen && COSTUMES[model].includes(chosen) ? chosen : COSTUMES[model][0];
};
export const characterById = (id: CharacterId): Character =>
  CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
/**
 * Art lives at a stable path, so Chrome happily serves a cached copy after a rebuild. Tagging the
 * URL with the extension version and art revision makes every release fetch the current render.
 */
const ART_REVISION = '46';
const assetVersion = () => {
  try {
    const version =
      typeof chrome !== 'undefined' &&
      !!chrome.runtime?.id &&
      typeof chrome.runtime?.getManifest === 'function'
        ? chrome.runtime.getManifest().version
        : 'dev';
    return `${version}-${ART_REVISION}`;
  } catch {
    // A reloaded extension invalidates this context: the getManifest reference survives, but
    // calling it throws. The tag only busts the art cache, so fall back quietly.
    return `dev-${ART_REVISION}`;
  }
};
/** The idle render for one outfit; she has no other drawings. */
export const artURL = (id: CharacterId) => `characters/${id}/full.webp?v=${assetVersion()}`;
/** Outfits that also ship a looped idle clip, played in place of the still. */
const LOOPS: ReadonlySet<CharacterId> = new Set([
  'baleen',
  'baleen-pro-witch',
  'baleen-kimi',
  'baleen-kimi-halloween',
  'baleen-qwen',
]);
export const loopURL = (id: CharacterId): string | null =>
  LOOPS.has(id) ? `characters/${id}/idle.webm?v=${assetVersion()}` : null;
