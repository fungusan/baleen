import { artURL, characterById, loopURL } from '../../shared/characters';
import { isExtension } from '../../shared/settings';
import type { CharacterId, Look } from '../../shared/types';
import characterCSS from './character.css?inline';
export { characterCSS };

/** Only one status mark survives: the heart she shows when pleased with the exchange. */
const HEART = '\u2661';

/** The idle render with a transparent background; every look is CSS on this one image. */
export function createCharacter(id: CharacterId) {
  const element = document.createElement('div');
  element.className = 'fg-character';
  const body = document.createElement('div');
  body.className = 'fg-body';
  const image = document.createElement('img');
  image.className = 'fg-art';
  image.draggable = false;
  image.alt = '';
  // Outfits that ship a clip play it in place of the still: same frame, same drop shadow, but the
  // sway and blink come from the recording. Only one of the two is ever painted.
  const video = document.createElement('video');
  video.className = 'fg-art fg-loop';
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('aria-hidden', 'true');
  video.tabIndex = -1;
  const emote = document.createElement('span');
  emote.className = 'fg-emote';
  emote.setAttribute('aria-hidden', 'true');
  body.append(image, video);
  element.append(body, emote);
  let look: Look = 'idle';
  let animated = true;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  function source(value: string) {
    const url = value;
    if (!isExtension()) return `/${url}`;
    try {
      return chrome.runtime.getURL(url);
    } catch {
      // The extension was reloaded after the check; the card is being torn down anyway.
      return `/${url}`;
    }
  }
  // Decorative motion is the clip's job; stop the decoder when it would be unseen or unwanted.
  function syncPlayback() {
    const live =
      animated &&
      !document.hidden &&
      !calm.matches &&
      element.dataset.motion === 'video' &&
      element.dataset.loopReady === 'true';
    if (live) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }
  function loopReady() {
    if (element.dataset.motion !== 'video') return;
    element.dataset.loopReady = 'true';
    syncPlayback();
  }
  function loopFailed() {
    // Fall back to the still rather than holding a hidden image over a dead video.
    element.dataset.loopReady = 'false';
    syncPlayback();
  }
  function setLook(value: Look) {
    if (value === look) return;
    look = value;
    element.dataset.pose = value;
    emote.textContent = value === 'happy' ? HEART : '';
  }
  function setCharacter(value: CharacterId) {
    if (element.dataset.character === value) return;
    const character = characterById(value);
    element.dataset.character = value;
    element.style.setProperty('--accent', character.accent);
    element.setAttribute('aria-label', character.name);
    image.src = source(artURL(value));
    image.alt = character.name;
    const loop = loopURL(value);
    element.dataset.loopReady = 'false';
    if (loop) {
      element.dataset.motion = 'video';
      video.src = source(loop);
      video.load();
    } else {
      delete element.dataset.motion;
      video.removeAttribute('src');
      video.load();
    }
    syncPlayback();
  }
  function setAnimated(value: boolean) {
    animated = value;
    element.dataset.animated = String(value);
    syncPlayback();
  }
  function visibility() {
    element.dataset.paused = String(document.hidden);
    syncPlayback();
  }
  document.addEventListener('visibilitychange', visibility);
  calm.addEventListener('change', syncPlayback);
  video.addEventListener('loadeddata', loopReady);
  video.addEventListener('error', loopFailed);
  setCharacter(id);
  element.dataset.pose = look;
  setAnimated(true);
  visibility();
  return {
    element,
    setCharacter,
    setLook,
    setAnimated,
    destroy() {
      document.removeEventListener('visibilitychange', visibility);
      calm.removeEventListener('change', syncPlayback);
      video.removeEventListener('loadeddata', loopReady);
      video.removeEventListener('error', loopFailed);
      video.pause();
      video.removeAttribute('src');
      video.load();
      element.remove();
    },
  };
}
