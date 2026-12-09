import type { Theme } from '../../shared/types';

/** Finding the reader's selection on the page, and re-finding it after a reload. */

export interface ChatAnchor {
  /** Null after a reload: the conversation is restored from text, the live selection is not. */
  range: Range | null;
  text: string;
  images: string[];
  media: HTMLImageElement[];
  words: number;
  /** The block the conversation belongs to; null when the page changed and it could not be found. */
  element: Element | null;
  /** PDF page number, so the block can be reattached after the reader rebuilds its pages. */
  page: number | null;
  /** A page-wide Study chat: no quote and no highlight, just a bookmark beside the text. */
  study?: boolean;
}

export function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string) {
  const node = document.createElement(tag);
  node.className = className;
  return node as HTMLElementTagNameMap[K];
}

export function localId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }
}

/** Focus inside a chat block lands on its shadow host in the light tree. */
export function deepActiveElement(): Element | null {
  let active: Element | null = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

export function elementPath(element: Element): string {
  const parts: string[] = [];
  let node: Element | null = element;
  while (node && node !== document.documentElement) {
    let index = 1;
    for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling)
      if (sibling.tagName === node.tagName && !sibling.hasAttribute('data-fg-chat')) index += 1;
    parts.unshift(`${node.tagName.toLowerCase()}:nth-of-type(${index})`);
    node = node.parentElement;
  }
  return parts.join(' > ');
}

export function elementFromPath(path: string): Element | null {
  try {
    return document.querySelector(path);
  } catch {
    return null;
  }
}

/** Rebuild a live range from the saved quote so a restored block keeps its highlight. */
export function rangeForQuote(scope: ParentNode, text: string): Range | null {
  const quote = text.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!quote) return null;
  // Scripts and styles can hold a copy of the article text (hydration data, JSON-LD) with no line
  // boxes; a range built there would restore a highlight that can never be drawn.
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      const parent = node.parentElement;
      return parent && /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(parent.tagName)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT;
    },
  });
  const characters: string[] = [];
  const positions: { node: Text; offset: number }[] = [];
  let spaced = true;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.textContent ?? '';
    for (let offset = 0; offset < value.length; offset += 1) {
      const character = value[offset];
      if (/\s/.test(character)) {
        if (spaced || !characters.length) continue;
        spaced = true;
        characters.push(' ');
        positions.push({ node: node as Text, offset });
      } else {
        spaced = false;
        characters.push(character.toLowerCase());
        positions.push({ node: node as Text, offset });
      }
    }
  }
  const joined = characters.join('');
  // Prefer the whole quote so the restored range ends where the section does; a page edited since
  // the chat was saved still restores from a prefix rather than losing the highlight entirely.
  const lengths = [...new Set([quote.length, 240, 120, 80])].filter(
    (length) => length > 0 && length <= quote.length,
  );
  const rangeAt = (start: number, length: number) => {
    const begin = positions[start];
    const end = positions[start + length - 1];
    const range = document.createRange();
    range.setStart(begin.node, begin.offset);
    range.setEnd(end.node, Math.min(end.node.textContent?.length ?? 0, end.offset + 1));
    return range;
  };
  const drawable = (range: Range) =>
    [...range.getClientRects()].some((rect) => rect.width > 1 && rect.height > 1);
  // Pages often keep a second, hidden copy of their text; a match inside it can never be drawn, so
  // the first match is only the fallback and a visible one anywhere wins.
  let fallback: Range | null = null;
  let attempts = 0;
  for (const length of lengths) {
    const needle = quote.slice(0, length).trimEnd();
    if (!needle) continue;
    for (
      let start = joined.indexOf(needle);
      start >= 0 && attempts < 12;
      start = joined.indexOf(needle, start + 1)
    ) {
      const range = rangeAt(start, needle.length);
      attempts += 1;
      if (!fallback) fallback = range;
      if (drawable(range)) return range;
    }
    if (attempts >= 12) break;
  }
  return fallback;
}

export function elementAroundRange(range: Range): Element | null {
  const start =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  if (!start) return null;
  return (
    start.closest(
      'p, li, blockquote, figcaption, td, th, figure, pre, h1, h2, h3, h4, h5, h6, div, section, article',
    ) ?? start
  );
}

export function elementHoldsQuote(element: Element, text: string): boolean {
  const needle = text.replace(/\s+/g, ' ').trim().slice(0, 80).toLowerCase();
  if (!needle) return false;
  return (element.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase().includes(needle);
}

/** One tidy line that fits a chat header; long names end on a word boundary. */
export function shortenName(value: string, max = 48): string {  const text = value
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s"'“”‘’(]+/, '')
    .replace(/[\s"'“”‘’.,;:!?)\]]+$/, '');
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).trimEnd()}\u2026`;
}

/** The last heading before the section, like the title the model gives a new conversation. */
function nearestHeading(anchor: ChatAnchor): string {
  const start = anchor.range?.startContainer ?? anchor.element;
  if (!start?.isConnected) return '';
  const probe = document.createRange();
  if (anchor.range) probe.setStart(anchor.range.startContainer, anchor.range.startOffset);
  else probe.setStart(start, 0);
  probe.collapse(true);
  const scope =
    anchor.element?.closest('article, main, [role="main"]') ??
    document.querySelector('article, main, [role="main"]') ??
    document.body;
  if (!scope) return '';
  let name = '';
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node as Element;
    if (!/^H[1-6]$/.test(element.tagName)) continue;
    const heading = document.createRange();
    heading.selectNodeContents(element);
    // Headings below the selection come later in the page; stop at the first of them.
    if (probe.compareBoundaryPoints(Range.START_TO_START, heading) < 0) break;
    const text = shortenName(element.textContent ?? '', 64);
    if (text) name = text;
  }
  return name;
}

export function sectionName(anchor: ChatAnchor): string {
  return (
    nearestHeading(anchor) ||
    shortenName(anchor.text) ||
    shortenName(anchor.images[0] ?? '') ||
    shortenName(document.title, 48) ||
    (anchor.images.length ? 'Image' : 'Section')
  );
}

/** No attribute means System: the CSS `light-dark()` pairs follow the device. */
export function applyTheme(element: Element, theme: Theme) {
  if (theme === 'system') element.removeAttribute('data-theme');
  else element.setAttribute('data-theme', theme);
}
