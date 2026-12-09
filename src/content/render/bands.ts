import type { ChatAnchor } from './section';

/** Turning a selection's client rects into the outline bands painted over the page. */

function sameBox(a: DOMRect, b: DOMRect) {
  return (
    Math.abs(a.left - b.left) < 2 &&
    Math.abs(a.top - b.top) < 2 &&
    Math.abs(a.width - b.width) < 3 &&
    Math.abs(a.height - b.height) < 3
  );
}
export type Band = { left: number; top: number; right: number; bottom: number; media: boolean };
/**
 * PDF equations arrive as many small, vertically staggered text spans, so one outline per
 * fragment reads as a staircase. Join touching rects that share a line into a single band.
 */
export function mergeBands(bands: Band[]) {
  const joined = (a: Band, b: Band) => {
    if (a.media !== b.media) return false;
    const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    const minHeight = Math.min(a.bottom - a.top, b.bottom - b.top);
    const gap = Math.max(a.left, b.left) - Math.min(a.right, b.right);
    return minHeight > 0 && overlap > minHeight * 0.25 && gap <= 8;
  };
  for (let pass = 0; pass < 4; pass += 1) {
    let changed = false;
    for (let i = 0; i < bands.length; i += 1) {
      for (let j = i + 1; j < bands.length; j += 1) {
        if (!joined(bands[i], bands[j])) continue;
        bands[i].left = Math.min(bands[i].left, bands[j].left);
        bands[i].top = Math.min(bands[i].top, bands[j].top);
        bands[i].right = Math.max(bands[i].right, bands[j].right);
        bands[i].bottom = Math.max(bands[i].bottom, bands[j].bottom);
        bands.splice(j, 1);
        j -= 1;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return bands;
}
/**
 * Chrome adds a full-column rect for every block the range fully contains, so selecting a few
 * paragraphs paints solid boxes over all of them. Each text node's own line boxes hug the words
 * the reader actually selected.
 */
export function lineRects(range: Range): DOMRect[] {
  const root =
    range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentNode
      : range.commonAncestorContainer;
  if (!root) return [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const rects: DOMRect[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    const start = text === range.startContainer ? range.startOffset : 0;
    const end = text === range.endContainer ? range.endOffset : text.data.length;
    if (end <= start || !range.intersectsNode(text)) continue;
    const line = document.createRange();
    line.setStart(text, start);
    line.setEnd(text, end);
    const boxes = line.getClientRects();
    for (let index = 0; index < boxes.length; index += 1) rects.push(boxes[index]);
  }
  return rects;
}
/** Each open block keeps an accent outline over its section, so scrolling never erases it. */
function bandsFor(range: Range, media: Iterable<HTMLImageElement> = []): Band[] {
  if (!range.startContainer.isConnected) return [];
  const bandOf = (rect: DOMRect, isMedia: boolean): Band => ({
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    media: isMedia,
  });
  const bands: Band[] = [];
  const mediaRects: DOMRect[] = [];
  for (const image of media) {
    if (!image.isConnected) continue;
    const rect = image.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue;
    mediaRects.push(rect);
    bands.push(bandOf(rect, true));
  }
  for (const rect of lineRects(range)) {
    if (rect.width < 2 || rect.height < 2) continue;
    if (mediaRects.some((box) => sameBox(box, rect))) continue;
    bands.push(bandOf(rect, false));
  }
  return mergeBands(bands);
}
export function anchorBands(anchor: ChatAnchor): Band[] {
  return anchor.range ? bandsFor(anchor.range, anchor.media) : [];
}
