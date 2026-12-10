import { characterCSS, createCharacter } from './render/compositor';
import { renderMarkdown } from './render/markdown';
import { ASK_CSS, CHAT_CSS, COMPANION_CSS, MARKDOWN_CSS } from './render/styles';
import { anchorBands, lineRects, type Band } from './render/bands';
import {
  applyTheme,
  deepActiveElement,
  elementAroundRange,
  elementFromPath,
  elementHoldsQuote,
  elementPath,
  localId,
  make,
  rangeForQuote,
  sectionName,
  shortenName,
  type ChatAnchor,
} from './render/section';
import { captureSection, pagePassage, requestAsk, requestAskStream, type SectionCapture } from './ask';
import { findPassages, viewportPassage, wikiPassages } from './retrieve';
import { notesContext, readNotes, saveNote, takeNote } from '../shared/notes';
import { asksAboutBaleen } from '../shared/help';
import { characterById, costumeFor } from '../shared/characters';
import {
  MODELS,
  MODEL_LABELS,
  PICKER_MODELS,
  PROVIDER_LABELS,
  providerForModel,
} from '../shared/types';
import { modelIcon } from '../shared/modelIcon';
import { typeAhead } from '../shared/typeAhead';
import type {
  ChatExportScope,
  ChatTurn,
  Look,
  Model,
  Position,
  Provider,
  Settings,
} from '../shared/types';
import type { WikiContext } from '../shared/wiki';

function clampPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
) {
  return {
    x: Math.max(8, Math.min(Math.max(8, viewportWidth - width - 8), x)),
    y: Math.max(8, Math.min(Math.max(8, viewportHeight - height - 8), y)),
  };
}
/**
 * The page holds exactly one card. A reloaded extension orphans its old content script, whose
 * chrome.* calls are already dead, so that script can never unmount its card and a new mount would
 * otherwise stack a second girl on top of it.
 */
export function clearStaleHosts() {
  for (const stale of document.querySelectorAll('#fungusan-gal, #fungusan-ask, [data-fg-chat]'))
    stale.remove();
}


/** One color per open section, so overlapping conversations stay tellable apart. */
interface HighlightColor {
  id: string;
  label: string;
  dot: string;
  fill: string;
  media: string;
  line: string;
}

const HIGHLIGHT_COLORS: HighlightColor[] = [
  { id: 'olive', label: 'Olive', dot: '#849f5d', fill: 'rgba(132,159,93,.16)', media: 'rgba(132,159,93,.10)', line: 'rgba(132,159,93,.8)' },
  { id: 'amber', label: 'Amber', dot: '#d99a2b', fill: 'rgba(217,154,43,.18)', media: 'rgba(217,154,43,.10)', line: 'rgba(217,154,43,.8)' },
  { id: 'sky', label: 'Sky', dot: '#4d9fdc', fill: 'rgba(77,159,220,.16)', media: 'rgba(77,159,220,.10)', line: 'rgba(77,159,220,.8)' },
  { id: 'rose', label: 'Rose', dot: '#d9689b', fill: 'rgba(217,104,155,.16)', media: 'rgba(217,104,155,.10)', line: 'rgba(217,104,155,.8)' },
  { id: 'violet', label: 'Violet', dot: '#9a7bd1', fill: 'rgba(154,123,209,.16)', media: 'rgba(154,123,209,.10)', line: 'rgba(154,123,209,.8)' },
  { id: 'teal', label: 'Teal', dot: '#3fae9c', fill: 'rgba(63,174,156,.16)', media: 'rgba(63,174,156,.10)', line: 'rgba(63,174,156,.8)' },
  { id: 'indigo', label: 'Indigo', dot: '#5f6fd6', fill: 'rgba(95,111,214,.16)', media: 'rgba(95,111,214,.10)', line: 'rgba(95,111,214,.8)' },
  { id: 'lime', label: 'Lime', dot: '#8cb43a', fill: 'rgba(140,180,58,.16)', media: 'rgba(140,180,58,.10)', line: 'rgba(140,180,58,.8)' },
  { id: 'coral', label: 'Coral', dot: '#e07352', fill: 'rgba(224,115,82,.16)', media: 'rgba(224,115,82,.10)', line: 'rgba(224,115,82,.8)' },
  { id: 'plum', label: 'Plum', dot: '#b2599f', fill: 'rgba(178,89,159,.16)', media: 'rgba(178,89,159,.10)', line: 'rgba(178,89,159,.8)' },
];

const CHAT_WIDTH = 380;
const CHAT_HEIGHT = 320;
const CHAT_MIN_WIDTH = 280;
const CHAT_MIN_HEIGHT = 200;
const CHAT_MAX_WIDTH = 760;
const CHAT_MAX_HEIGHT = 900;
const COLLAPSED_WIDTH = 20;
const STUDY_CHIP_WIDTH = 40;
const CHAT_SIZE_KEY = 'fg:chatSize:v1';

function highlightColor(value: unknown): HighlightColor | null {
  return typeof value === 'string'
    ? (HIGHLIGHT_COLORS.find((color) => color.id === value) ?? null)
    : null;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  kind?: 'error';
  /** The model that wrote this reply; missing on messages saved before it was recorded. */
  model?: Model;
  /** The model's chain of thought, only for answers asked with thinking enabled. */
  reasoning?: string;
  /** Milliseconds spent waiting on an answer that came with reasoning. */
  thoughtFor?: number;
  /** True while text is still arriving; the caret shows the answer is not finished. */
  streaming?: boolean;
}


interface StoredChat {
  id?: unknown;
  at?: unknown;
  name?: unknown;
  text?: unknown;
  images?: unknown;
  page?: unknown;
  study?: unknown;
  path?: unknown;
  messages?: unknown;
  collapsed?: unknown;
  color?: unknown;
  dx?: unknown;
  dy?: unknown;
  x?: unknown;
  y?: unknown;
  w?: unknown;
  h?: unknown;
}

interface ChatModelSwitch {
  element: HTMLDivElement;
  buttons: HTMLButtonElement[];
  sync(): void;
}

/** Which dimension a resize grip drives: one edge, or both at once from the corner. */
type ResizeAxis = 'x' | 'y' | 'both';

interface ChatBlock {
  id: string;
  at: number;
  key: string;
  host: HTMLDivElement;
  root: ShadowRoot;
  anchor: ChatAnchor;
  messages: ChatMessage[];
  busy: boolean;
  closed: boolean;
  token: number;
  input: HTMLTextAreaElement;
  send: HTMLButtonElement;
  thread: HTMLDivElement;
  /** Work-in-progress bubble; sits between the thread and the composer, never in the transcript. */
  progress: HTMLDivElement;
  wrap: HTMLDivElement;
  usage: HTMLSpanElement;
  copy: HTMLButtonElement;
  collapse: HTMLButtonElement;
  color: HighlightColor;
  colorButton: HTMLButtonElement;
  palette: HTMLDivElement;
  /** Starts as "New Chat"; after the first exchange it becomes a short auto title. */
  name: string;
  nameEl: HTMLSpanElement;
  note: HTMLParagraphElement;
  model: ChatModelSwitch;
  collapsed: boolean;
  /** Where the user dragged the window, relative to its anchored position. */
  offsetX: number;
  offsetY: number;
  /** Absolute page spot of a bookmark chip, so it returns to exactly where it was dropped. */
  chipX: number | null;
  chipY: number | null;
  /** Window size in CSS pixels; kept even while the viewport is too small to draw it whole. */
  width: number;
  height: number;
}


export function createHost(
  initial: Settings,
  actions: {
    hide(): void;
    position(value: Position): void;
    model(value: Model): void;
  },
) {
  const element = document.createElement('div');
  element.id = 'fungusan-gal';
  element.style.cssText =
    'all:initial!important;position:absolute!important;top:0!important;left:0!important;width:0!important;height:0!important;z-index:2147483647!important;pointer-events:none!important;';
  const shadow = element.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `${characterCSS}
    ${COMPANION_CSS}
    ${MARKDOWN_CSS}
  `;
  const wrapper = document.createElement('div');
  wrapper.className = 'companion';
  const character = createCharacter(costumeFor(initial.model, initial.outfits));
  const grip = document.createElement('button');
  grip.className = 'grip';
  grip.setAttribute(
    'aria-label',
    'Baleen. Click to talk with her about the page; drag or use arrow keys to move.',
  );
  grip.title = 'Click to talk · drag to move';
  const say = document.createElement('div');
  say.className = 'say';
  say.hidden = true;
  say.setAttribute('role', 'region');
  say.setAttribute('aria-label', 'Talk with Baleen');
  const sayReply = document.createElement('button');
  sayReply.type = 'button';
  sayReply.className = 'say-reply';
  sayReply.hidden = true;
  const processBubble = document.createElement('div');
  processBubble.className = 'process';
  processBubble.hidden = true;
  processBubble.setAttribute('role', 'status');
  processBubble.setAttribute('aria-live', 'polite');
  const processDots = make('span', 'process-dots');
  processDots.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < 3; index += 1) processDots.append(make('span', 'process-dot'));
  // The dots carry the thought visually; the label stays for screen readers.
  const processText = make('span', 'process-text');
  processBubble.append(processDots, processText);
  const talkForm = document.createElement('form');
  talkForm.className = 'say-form';
  const talkInput = document.createElement('textarea');
  talkInput.rows = 1;
  talkInput.className = 'say-input';
  talkInput.placeholder = 'Message Baleen\u2026';
  talkInput.setAttribute('aria-label', 'Message Baleen');
  talkInput.setAttribute('enterkeyhint', 'send');
  talkInput.autocomplete = 'off';
  const talkSend = document.createElement('button');
  talkSend.type = 'submit';
  talkSend.className = 'say-send';
  talkSend.title = 'Send \u00b7 Shift+Enter for a new line';
  talkSend.setAttribute('aria-label', 'Send');
  talkSend.disabled = true;
  talkSend.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  talkForm.append(talkInput, talkSend);
  say.append(sayReply, talkForm);
  const highlightLayer = document.createElement('div');
  highlightLayer.className = 'ask-highlight';
  highlightLayer.setAttribute('aria-hidden', 'true');
  const highlightBoxes: HTMLSpanElement[] = [];
  wrapper.append(character.element, grip, say, processBubble);
  // The highlight layer lives outside the fixed card: the card stays pinned to the viewport, while
  // the bands are positioned against the document so scrolling moves them with the words.
  shadow.append(style, highlightLayer, wrapper);
  clearStaleHosts();
  document.documentElement.append(element);
  let current = initial,
    x = 0,
    y = 0,
    width = 150,
    height = 300;
  let drag: {
    id: number;
    x: number;
    y: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null = null;
  let modelChoice: Model = initial.model;
  let blocks: ChatBlock[] = [];
  let talkMessages: ChatMessage[] = [];
  let talkBusy = false;
  let talkToken = 0;
  let talkMode: 'ask' | 'reply' = 'ask';
  let sayHideTimer = 0;
  let highlightFrame = 0;
  let repairTimer = 0;
  let lookTimer = 0;
  let restTimer = 0;
  let toneUntil = 0;
  let hiddenSince = 0;
  let nextGreetingAt = 0;
  let restored = false;
  let pageWatcher: MutationObserver | null = null;
  const placeKey = () => `${location.origin}${location.pathname}${location.search}`;
  const storageKey = () => `fg:chats:v1:${placeKey()}`;
  const talkStorageKey = () => `fg:talk:v1:${placeKey()}`;
  /**
   * Conversations belong to the site, not the tab: they live in local storage so a reload, a new
   * tab and a browser restart all bring the windows and their bookmarks back. Returns null when the
   * page blocks storage, and the callers fall back to session storage.
   */
  function chatStore(): Storage | null {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
  /**
   * The page is never read: every look comes from something the user does in her own panel.
   * `hold` returns to idle after that many ms; idle itself settles into the heavier rest sway.
   */
  function look(next: Look, hold = 0) {
    window.clearTimeout(lookTimer);
    window.clearTimeout(restTimer);
    character.setLook(next);
    if (hold) lookTimer = window.setTimeout(() => look('idle'), hold);
    else if (next === 'idle') restTimer = window.setTimeout(() => look('rest'), 45_000);
  }
  /** The arriving answer reads as spoken, then resolves into the exchange's tone. */
  function deliver(tone: 'happy' | 'sad') {
    toneUntil = Date.now() + 2100;
    look('speak');
    lookTimer = window.setTimeout(() => look(tone, 1400), 700);
  }
  function settleLook() {
    window.setTimeout(() => {
      if (!focusedBlock()) look('idle');
    }, 0);
  }
  function modelSwitch() {
    const picker = make('div', 'model-pick');
    const trigger = make('button', 'model-trigger');
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', 'Chat model');
    const triggerIcon = make('span', 'model-glyph');
    const triggerName = make('span', 'model-name');
    trigger.append(triggerIcon, triggerName);
    const menu = make('div', 'model-menu');
    menu.hidden = true;
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', 'Chat model');
    const options: HTMLButtonElement[] = [];
    for (const id of PICKER_MODELS) {
      const option = make('button', 'model-option');
      option.type = 'button';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.dataset.model = id;
      option.innerHTML = `${modelIcon(id)}<span class="model-opt-name">${MODEL_LABELS[id]}</span>`;
      option.onclick = () => {
        closeMenu(true);
        chooseModel(id);
      };
      menu.append(option);
      options.push(option);
    }
    picker.append(trigger, menu);
    /* The footer sits at the panel's bottom and the panel clips its content, so the list is a
       fixed box placed by hand: above the trigger when it fits, below it otherwise. */
    function placeMenu() {
      const rect = trigger.getBoundingClientRect();
      const height = menu.offsetHeight;
      const left = Math.max(8, Math.min(rect.left, innerWidth - menu.offsetWidth - 8));
      let top = rect.top - height - 4;
      if (top < 8) top = rect.bottom + 4;
      if (top + height > innerHeight - 8) top = Math.max(8, innerHeight - height - 8);
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
    }
    const closeOnOutside = (event: PointerEvent) => {
      if (!event.composedPath().includes(picker)) closeMenu();
    };
    const closeOnViewport = () => closeMenu();
    const chosenOption = () =>
      options.find((option) => option.getAttribute('aria-selected') === 'true') ?? options[0];
    function openMenu(focusSelected = false) {
      if (trigger.disabled) return;
      if (menu.hidden) {
        menu.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        placeMenu();
        addEventListener('pointerdown', closeOnOutside, true);
        addEventListener('scroll', closeOnViewport, true);
        addEventListener('resize', closeOnViewport);
      }
      if (!focusSelected) return;
      const chosen = chosenOption();
      chosen.focus();
      // The list scrolls inside its own box; never let the page move under it.
      if (menu.scrollHeight > menu.clientHeight)
        menu.scrollTop = chosen.offsetTop - menu.clientHeight / 2 + chosen.offsetHeight / 2;
    }
    function closeMenu(refocus = false) {
      if (menu.hidden) return;
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      removeEventListener('pointerdown', closeOnOutside, true);
      removeEventListener('scroll', closeOnViewport, true);
      removeEventListener('resize', closeOnViewport);
      if (refocus) trigger.focus();
    }
    trigger.onclick = () => (menu.hidden ? openMenu(true) : closeMenu(true));
    trigger.onkeydown = (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        openMenu(true);
      } else if (event.key === 'Escape') closeMenu();
    };
    const move = (step: number) => {
      const index = options.indexOf(deepActiveElement() as HTMLButtonElement);
      options[(index + step + options.length) % options.length].focus();
    };
    const pickOption = typeAhead(
      options,
      (option) => option.querySelector('.model-opt-name')?.textContent ?? '',
      () => deepActiveElement() as HTMLButtonElement | null,
    );
    menu.onkeydown = (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        move(1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        move(-1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        options[0].focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        options[options.length - 1].focus();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      } else if (event.key === 'Tab') closeMenu();
      else if (pickOption(event)) event.preventDefault();
    };
    return {
      element: picker,
      buttons: [trigger, ...options],
      sync() {
        triggerName.textContent = MODEL_LABELS[modelChoice];
        triggerIcon.innerHTML = modelIcon(modelChoice);
        trigger.title = MODEL_LABELS[modelChoice];
        for (const option of options)
          option.setAttribute('aria-selected', String(option.dataset.model === modelChoice));
      },
    };
  }
  function syncModels() {
    for (const block of blocks) {
      block.model.sync();
      for (const button of block.model.buttons) button.disabled = block.busy;
    }
  }
  function focusedBlock(): ChatBlock | null {
    const active = deepActiveElement();
    if (!active) return null;
    for (const block of blocks) if (block.root.contains(active) || block.host === active) return block;
    return null;
  }
  function chooseModel(next: Model) {
    if (next === modelChoice) return;
    modelChoice = next;
    syncModels();
    actions.model(next);
  }
  function closeTalk() {
    stopSayHide();
    hideProcess();
    if (say.hidden) return;
    say.hidden = true;
    settleLook();
  }
  /** Keep the bubble above her unless there is more room below. */
  function fitPanel() {
    const below = y + height / 2 < innerHeight / 2;
    wrapper.classList.toggle('below', below);
    placeTalk();
  }
  /** Keep her whole speech bubble on screen; the tail follows the shift to stay on her head. */
  function placeTalk() {
    const bubble = processBubble.hidden ? say : processBubble;
    if (bubble.hidden) return;
    bubble.style.setProperty('--say-shift', '0px');
    const pill = bubble.getBoundingClientRect();
    const room = 8;
    const shift =
      pill.left < room
        ? room - pill.left
        : pill.right > innerWidth - room
          ? innerWidth - room - pill.right
          : 0;
    bubble.style.setProperty('--say-shift', `${Math.round(shift)}px`);
  }
  function formatUsage(usage?: { input: number; output: number }) {
    return usage
      ? `${usage.input.toLocaleString()} in \u00b7 ${usage.output.toLocaleString()} out`
      : '';
  }
  function lastReply(): ChatMessage | undefined {
    for (let index = talkMessages.length - 1; index >= 0; index -= 1)
      if (talkMessages[index].role === 'assistant') return talkMessages[index];
    return undefined;
  }
  /** One pill: the input before she speaks, her sentence after; history stays out of sight. */
  function renderTalk() {
    const reply = talkMode === 'reply' ? lastReply() : undefined;
    say.dataset.mode = talkBusy ? 'process' : reply ? 'reply' : 'ask';
    talkForm.hidden = talkBusy || !!reply;
    sayReply.hidden = talkBusy || !reply;
    if (reply && !talkBusy) {
      sayReply.textContent = reply.text;
      if (reply.kind) sayReply.dataset.kind = reply.kind;
      else delete sayReply.dataset.kind;
      sayReply.disabled = false;
    }
    fitTalkInput();
    syncTalkSend();
    placeTalk();
  }
  /** The process bubble is its own speech bubble; it never doubles as a chat message. */
  function showProcess(label: string) {
    // Keep the label current even while the surface is closed, so reopening shows the latest step.
    processText.textContent = label;
    if (say.hidden) return;
    processBubble.hidden = false;
    placeTalk();
  }
  function hideProcess() {
    processBubble.hidden = true;
    processText.textContent = '';
  }
  /** Her answer is spoken once: it stays up for as long as it takes to read, then fades. */
  function stopSayHide() {
    window.clearTimeout(sayHideTimer);
    sayHideTimer = 0;
    delete say.dataset.leaving;
  }
  function hideSayAfterAnswer() {
    stopSayHide();
    const characters = lastReply()?.text.length ?? 0;
    const hold = Math.min(15_000, Math.max(2_500, 1_500 + characters * 45));
    sayHideTimer = window.setTimeout(() => {
      if (say.hidden || talkMode !== 'reply') return;
      say.dataset.leaving = 'true';
      sayHideTimer = window.setTimeout(() => {
        sayHideTimer = 0;
        closeTalk();
      }, 220);
    }, hold);
  }
  function readTalk(): ChatMessage[] {
    try {
      const raw = JSON.parse(sessionStorage.getItem(talkStorageKey()) ?? '[]') as unknown;
      if (!Array.isArray(raw)) return [];
      const messages: ChatMessage[] = [];
      for (const value of raw) {
        if (!value || typeof value !== 'object') continue;
        const item = value as ChatMessage;
        if ((item.role !== 'user' && item.role !== 'assistant') || typeof item.text !== 'string')
          continue;
        const text = item.text.trim();
        // Older builds stored a "pending" placeholder in the transcript; drop it.
        if (!text || String(item.kind) === 'pending') continue;
        messages.push({
          role: item.role,
          text: text.slice(0, 8000),
          ...(item.kind === 'error' ? { kind: 'error' as const } : {}),
          ...(typeof item.model === 'string' && (MODELS as readonly string[]).includes(item.model)
            ? { model: item.model as Model }
            : {}),
        });
      }
      return messages.slice(-24);
    } catch {
      return [];
    }
  }
  function saveTalk() {
    try {
      if (talkMessages.length)
        sessionStorage.setItem(talkStorageKey(), JSON.stringify(talkMessages.slice(-24)));
      else sessionStorage.removeItem(talkStorageKey());
    } catch {
      /* Session storage can be unavailable or full; the chat still works in memory. */
    }
  }
  /** Drop the reading-chat transcript and any reply still in flight. */
  function clearTalk(): number {
    const count = talkMessages.length;
    talkToken += 1;
    talkMessages = [];
    talkBusy = false;
    saveTalk();
    hideProcess();
    closeTalk();
    renderTalk();
    settleLook();
    return count;
  }
  function openTalk() {
    say.hidden = false;
    stopSayHide();
    // Her last sentence was said once; clicking her opens the field, never a replay of it.
    talkMode = talkBusy ? 'reply' : 'ask';
    fitPanel();
    renderTalk();
    if (talkBusy) showProcess(processText.textContent || 'Thinking\u2026');
    else {
      talkInput.focus({ preventScroll: true });
      look('listen');
    }
  }
  function toggleTalk() {
    if (say.hidden && processBubble.hidden) openTalk();
    else closeTalk();
  }
  // A selection collapses the moment the reader clicks her bubble, so the text they just pointed
  // at stays a focus candidate for a few minutes.
  let lastSelection = { text: '', at: 0 };
  /**
   * The section the reader is pointing at: a live selection first, then the one they just made,
   * then the nearest open section chat, then the block under the middle of the viewport.
   * "These questions" has a referent.
   */
  function readingFocus(): string {
    const selected = captureSection();
    if (selected?.text) return selected.text;
    if (lastSelection.text && Date.now() - lastSelection.at < 300_000) return lastSelection.text;
    const middle = innerHeight / 2;
    let nearest = '';
    let distance = innerHeight * 1.5;
    for (const block of blocks) {
      if (block.closed || block.anchor.study) continue;
      const rect = block.host.getBoundingClientRect();
      const offset = Math.abs((rect.top + rect.bottom) / 2 - middle);
      if (offset < distance) {
        nearest = block.anchor.text;
        distance = offset;
      }
    }
    return nearest || viewportPassage();
  }
  async function sendTalk() {
    if (talkBusy) return;
    const prompt = talkInput.value.trim();
    if (!prompt) return;
    // A question about Baleen herself is answered from the built-in reference, not the page, so it
    // also works on pages with no readable text. Other messages carry only their matching passages.
    const currentHelp = asksAboutBaleen(prompt);
    const lastUser = talkMessages
      .filter((message) => message.role === 'user' && !message.kind)
      .pop();
    const help = currentHelp || asksAboutBaleen(lastUser?.text);
    const passages = currentHelp ? '' : findPassages(prompt, undefined, readingFocus());
    if (!passages && !help) {
      talkMessages.push({
        role: 'assistant',
        text: 'This page has no readable text to talk about.',
        kind: 'error',
      });
      talkMode = 'reply';
      renderTalk();
      saveTalk();
      hideSayAfterAnswer();
      return;
    }
    const history: ChatTurn[] = talkMessages
      .filter((message) => !message.kind)
      .slice(-6)
      .map((message) => ({ role: message.role, content: message.text.slice(0, 600) }));
    talkBusy = true;
    const token = ++talkToken;
    talkInput.value = '';
    fitTalkInput();
    syncTalkSend();
    talkMessages.push({ role: 'user', text: prompt });
    talkMode = 'reply';
    renderTalk();
    showProcess('Thinking\u2026');
    saveTalk();
    look('thinking');
    try {
      const notes = notesContext(await readNotes());
      const answer = await requestAsk({
        action: 'talk',
        model: modelChoice,
        text: passages,
        title: document.title,
        prompt,
        history,
        notes,
        thinking: false,
      });
      if (token !== talkToken) return;
      const reply = takeNote(answer.text);
      talkMessages.push({
        role: 'assistant',
        // A reply carrying only a hidden line still needs a visible bubble.
        text: reply.text || (reply.note ? 'Noted.' : answer.text),
        model: modelChoice,
      });
      if (reply.note) void saveNote(reply.note.key, reply.note.value);
      deliver('happy');
    } catch (error) {
      if (token !== talkToken) return;
      talkMessages.push({
        role: 'assistant',
        text: error instanceof Error ? error.message : 'Baleen did not answer.',
        kind: 'error',
      });
      deliver('sad');
    } finally {
      if (token === talkToken) {
        talkBusy = false;
        hideProcess();
        renderTalk();
        saveTalk();
        hideSayAfterAnswer();
      }
    }
  }
  const TALK_MAX_HEIGHT = 100;
  /** The field is one line until the message needs more; past five lines it scrolls. */
  function fitTalkInput() {
    talkInput.style.height = 'auto';
    talkInput.style.height = `${Math.min(talkInput.scrollHeight, TALK_MAX_HEIGHT)}px`;
    talkInput.style.overflowY = talkInput.scrollHeight > TALK_MAX_HEIGHT ? 'auto' : 'hidden';
  }
  function syncTalkSend() {
    talkSend.disabled = talkBusy || !talkInput.value.trim();
  }
  sayReply.addEventListener('click', () => {
    if (talkBusy) return;
    stopSayHide();
    talkMode = 'ask';
    renderTalk();
    talkInput.focus({ preventScroll: true });
    look('listen');
  });
  talkForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void sendTalk();
  });
  // Enter sends; Shift+Enter starts a new line, and an IME's Enter confirms its candidate.
  talkInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    void sendTalk();
  });
  talkInput.addEventListener('focus', () => {
    if (!talkBusy && Date.now() >= toneUntil) look('listen');
  });
  talkInput.addEventListener('blur', settleLook);
  // Keying a message turns her attention on; it eases off a beat after the typing stops.
  talkInput.addEventListener('input', () => {
    fitTalkInput();
    syncTalkSend();
    if (talkBusy || Date.now() < toneUntil) return;
    look('listen', 2200);
  });
  say.addEventListener('keydown', (event) => event.stopPropagation());
  function paintHighlights() {
    highlightFrame = 0;
    const merged: { band: Band; color: HighlightColor }[] = [];
    for (const block of blocks)
      for (const band of anchorBands(block.anchor)) merged.push({ band, color: block.color });
    const count = Math.min(merged.length, 240);
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    for (let index = 0; index < count; index += 1) {
      let box = highlightBoxes[index];
      if (!box) {
        box = document.createElement('span');
        highlightLayer.append(box);
        highlightBoxes.push(box);
      }
      const { band, color } = merged[index];
      box.hidden = false;
      box.dataset.media = String(band.media);
      box.style.setProperty('--band-fill', color.fill);
      box.style.setProperty('--band-media', color.media);
      box.style.setProperty('--band-line', color.line);
      box.style.left = `${band.left + scrollX}px`;
      box.style.top = `${band.top + scrollY}px`;
      box.style.width = `${band.right - band.left}px`;
      box.style.height = `${band.bottom - band.top}px`;
    }
    for (let index = count; index < highlightBoxes.length; index += 1)
      highlightBoxes[index].hidden = true;
  }
  function queueHighlights() {
    if (highlightFrame) return;
    // jsdom has no requestAnimationFrame; synchronize immediately when it is unavailable.
    if (typeof requestAnimationFrame === 'function')
      highlightFrame = requestAnimationFrame(paintHighlights);
    else paintHighlights();
  }
  function chatKey(anchor: ChatAnchor): string {
    // A page has one Study chat; the toolbar tools reopen it instead of stacking new windows.
    if (anchor.study) return `study|${anchor.page ?? ''}`;
    // One conversation per section: walking a few paragraphs on should not start another chat.
    return `${anchor.page ?? ''}|${anchor.text.replace(/\s+/g, ' ').trim().slice(0, 200)}|${anchor.images.join('|')}`;
  }
  function anchorFromCapture(capture: SectionCapture): ChatAnchor | null {
    const page =
      capture.anchor?.closest<HTMLElement>('.page[data-page]') ??
      capture.range.startContainer.parentElement?.closest<HTMLElement>('.page[data-page]') ??
      null;
    const element =
      page ??
      capture.anchor ??
      (capture.range.commonAncestorContainer instanceof Element
        ? capture.range.commonAncestorContainer
        : capture.range.commonAncestorContainer.parentElement);
    if (!element) return null;
    return {
      range: capture.range,
      text: capture.text,
      images: capture.images,
      media: capture.media,
      words: capture.words,
      element,
      page: page ? Number(page.dataset.page) || null : null,
    };
  }
  /** Where a page-wide Study chat sits: the first readable block the reader can see. */
  function studyElement(): Element | null {
    const pages = [...document.querySelectorAll<HTMLElement>('.page[data-page]')];
    const scope =
      pages.find((page) => {
        const rect = page.getBoundingClientRect();
        return rect.bottom > 0 && rect.top < innerHeight;
      }) ??
      pages[0] ??
      document.querySelector<HTMLElement>('main, article, [role="main"]') ??
      document.body;
    if (!scope) return null;
    // A PDF page is one tall container; its text lives in absolutely positioned line spans.
    const pdf = scope.matches('.page[data-page]');
    let first: Element | null = null;
    for (const node of scope.querySelectorAll(
      pdf ? '.textLayer span' : 'p, li, blockquote, figcaption, dd, td',
    )) {
      if (node.closest('[data-fg-chat], #fungusan-gal, #fungusan-ask')) continue;
      if (!pdf && (node.textContent ?? '').replace(/\s+/g, ' ').trim().length < 20) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      first ??= node;
      if (rect.bottom > 0 && rect.top < innerHeight) return node;
    }
    return first ?? (pdf ? scope.querySelector('.textLayer span') : null) ?? scope;
  }
  function studyAnchor(): ChatAnchor {
    return {
      range: null,
      text: '',
      images: [],
      media: [],
      words: 0,
      element: studyElement(),
      page: null,
      study: true,
    };
  }
  /** The conversation floats over the page in document coordinates, so it scrolls with the section
   * instead of being inserted into the article's flow and stretching the layout. */
  function blockWidth(block: ChatBlock) {
    // A collapsed row is a chip: narrower and shorter than the open conversation.
    const limit = block.collapsed
      ? block.anchor.study
        ? STUDY_CHIP_WIDTH
        : COLLAPSED_WIDTH
      : block.width;
    return Math.min(limit, Math.max(140, innerWidth - 16));
  }
  function applyBlockWidth(block: ChatBlock) {
    block.host.style.setProperty('width', `${blockWidth(block)}px`, 'important');
  }
  /** Growth happens from the top-left, so a window never jumps while a grip is dragged; only the
   * left edge gives way, and only to keep the whole window on screen. */
  function sizeBlock(block: ChatBlock, left: number) {
    applyBlockWidth(block);
    applyBlockSize(block);
    const originX = block.anchor.study ? 0 : scrollX;
    const maxLeft = originX + innerWidth - blockWidth(block) - 4;
    const next = Math.max(originX + 4, Math.min(left, maxLeft));
    block.host.style.setProperty('left', `${Math.round(next)}px`, 'important');
  }
  /** Re-seating against the section can move the window when a new height changes which side of it
   * fits, so the spot just resized into is folded into the drag offset first. */
  function adoptPlacement(block: ChatBlock) {
    const originX = block.anchor.study ? 0 : scrollX;
    const originY = block.anchor.study ? 0 : scrollY;
    const box = block.host.getBoundingClientRect();
    const left = box.left + originX;
    const top = box.top + originY;
    placeBlock(block);
    const seated = block.host.getBoundingClientRect();
    block.offsetX += left - (seated.left + originX);
    block.offsetY += top - (seated.top + originY);
    placeBlock(block);
  }
  function placeBlock(block: ChatBlock) {
    const width = blockWidth(block);
    applyBlockWidth(block);
    // A page study is pinned to the viewport at her lower left, so it stays in sight while the
    // reader scrolls instead of drifting off with the page.
    if (block.anchor.study) {
      placeStudyBlock(block, width);
      return;
    }
    // A bookmark that was dragged keeps the exact page spot it was dropped in, so it stays put
    // through a reload even when the section moved.
    if (block.collapsed && block.chipX != null && block.chipY != null) {
      const maxLeft = Math.max(4, document.documentElement.scrollWidth - width - 4);
      block.host.style.setProperty(
        'left',
        `${Math.round(Math.max(4, Math.min(block.chipX, maxLeft)))}px`,
        'important',
      );
      block.host.style.setProperty('top', `${Math.round(Math.max(4, block.chipY))}px`, 'important');
      return;
    }
    let rect: {
      left: number;
      top: number;
      bottom: number;
      width: number;
      height: number;
    } | null = null;
    const range = block.anchor.range;
    if (range && !range.collapsed && range.startContainer.isConnected) {
      const lines = lineRects(range);
      const last = lines.length ? lines[lines.length - 1] : range.getBoundingClientRect();
      // Sit after the last selected line: a section spanning several screens would otherwise put
      // the window at its very end, far from where the reader is looking.
      const box =
        lines.length > 0
          ? lines.reduce(
              (union, line) => ({
                left: Math.min(union.left, line.left),
                top: Math.min(union.top, line.top),
                right: Math.max(union.right, line.right),
                bottom: Math.max(union.bottom, line.bottom),
              }),
              { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
            )
          : null;
      if (box && box.right > box.left && box.bottom > box.top)
        rect = {
          left: box.left,
          top: box.top,
          bottom: last.bottom,
          width: box.right - box.left,
          height: box.bottom - box.top,
        };
    }
    if (!rect && block.anchor.element?.isConnected) {
      const box = block.anchor.element.getBoundingClientRect();
      rect = { left: box.left, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
    }
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    if (!rect || (!rect.width && !rect.height)) {
      block.host.style.setProperty(
        'left',
        `${Math.round(scrollX + innerWidth - width - 12)}px`,
        'important',
      );
      block.host.style.setProperty('top', `${Math.round(scrollY + 16)}px`, 'important');
      return;
    }
    const gap = 10;
    const baseLeft = Math.max(
      scrollX + 8,
      Math.min(rect.left + scrollX, scrollX + innerWidth - width - 8),
    );
    const height = block.host.getBoundingClientRect().height || 160;
    // Prefer below the section; step above it only when the viewport has no room below.
    const fitsBelow = rect.bottom + gap + height <= innerHeight - 8;
    const fitsAbove = rect.top - gap - height >= 8;
    // A whole-page or otherwise oversized anchor has no edge on screen; keep the window in view
    // near the part of the anchor the reader can actually see.
    const baseTop =
      !fitsBelow && !fitsAbove && rect.height > innerHeight - 24
        ? Math.max(
            scrollY + 8,
            Math.min(rect.top + scrollY, scrollY + innerHeight - height - 8),
          )
        : !fitsBelow && fitsAbove
          ? rect.top + scrollY - height - gap
          : rect.bottom + scrollY + gap;
    // A dragged window keeps its distance from the anchored position through rescrolls and reloads.
    const left = baseLeft + block.offsetX;
    const top = baseTop + block.offsetY;
    block.host.style.setProperty('left', `${Math.round(left)}px`, 'important');
    block.host.style.setProperty('top', `${Math.round(top)}px`, 'important');
  }
  /** The open study window sits on the viewport's bottom edge, just left of her, and follows when
   * she is moved; a collapsed bookmark keeps the spot it was given as an independent object. */
  function placeStudyBlock(block: ChatBlock, width: number) {
    const box = block.host.getBoundingClientRect();
    const height = box.height || (block.collapsed ? (block.anchor.study ? 40 : 24) : CHAT_HEIGHT);
    const gap = 12;
    const margin = 8;
    const her = wrapper.getBoundingClientRect();
    const clampX = (value: number) => Math.max(margin, Math.min(value, innerWidth - width - margin));
    const clampY = (value: number) =>
      Math.max(margin, Math.min(value, innerHeight - height - margin));
    if (block.collapsed && block.chipX != null && block.chipY != null) {
      block.host.style.setProperty('left', `${Math.round(clampX(block.chipX))}px`, 'important');
      block.host.style.setProperty('top', `${Math.round(clampY(block.chipY))}px`, 'important');
      return;
    }
    // Her lower-left corner is the anchor: the window's bottom edge lines up with her feet and its
    // right edge clears her. On a narrow screen it moves above her instead of covering her.
    let left = clampX(her.left - width - gap);
    let top = clampY(her.bottom - height);
    if (her.left - width - gap < margin) {
      left = clampX(her.left + her.width / 2 - width / 2);
      top = clampY(her.top - height - gap);
    }
    block.host.style.setProperty(
      'left',
      `${Math.round(clampX(left + block.offsetX))}px`,
      'important',
    );
    block.host.style.setProperty(
      'top',
      `${Math.round(clampY(top + block.offsetY))}px`,
      'important',
    );
  }
  /** The window lives on <html>, independent of the page's own stacking and layout. */
  function attachBlock(block: ChatBlock) {
    if (block.host.parentElement !== document.documentElement)
      document.documentElement.append(block.host);
    placeBlock(block);
    // A restored thread is laid out only after it joins the page, so scroll it to its newest turn.
    if (!block.collapsed) block.thread.scrollTop = block.thread.scrollHeight;
  }
  /** A quote is only worth keeping while its text is still in the page and can actually be drawn. */
  function rangeAlive(range: Range | null): range is Range {
    if (!range || range.collapsed) return false;
    if (!range.startContainer.isConnected || !range.endContainer.isConnected) return false;
    if (!range.toString().trim()) return false;
    return [...range.getClientRects()].some((rect) => rect.width > 1 && rect.height > 1);
  }
  function elementDraws(element: Element | null): boolean {
    if (!element?.isConnected) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1;
  }
  function reanchor(block: ChatBlock) {
    const anchor = block.anchor;
    // A DOM rebuild (the PDF reader's zoom, a hydrated page) re-homes a range's endpoints instead
    // of detaching them, so a connected but collapsed, empty or undrawable range no longer covers
    // the quoted text.
    if (rangeAlive(anchor.range)) return;
    anchor.range = null;
    if (anchor.study) {
      // A rebuilt page may have replaced the block the card was seated on; use today's block.
      if (!elementDraws(anchor.element)) anchor.element = studyElement();
      return;
    }
    if (!anchor.text) return;
    const scope =
      (anchor.page != null
        ? document.querySelector<HTMLElement>(`.page[data-page="${anchor.page}"]`)
        : elementDraws(anchor.element)
          ? anchor.element
          : null) ??
      document.querySelector<HTMLElement>('main, article, [role="main"]') ??
      document.body;
    anchor.range = rangeForQuote(scope, anchor.text);
    const wider =
      document.querySelector<HTMLElement>('main, article, [role="main"]') ?? document.body;
    if (wider !== scope) {
      const broad = rangeForQuote(wider, anchor.text);
      // A narrow scope can satisfy the prefix fallback while missing the rest of the quote.
      if (broad && (!anchor.range || broad.toString().length > anchor.range.toString().length))
        anchor.range = broad;
    }
    // A hidden or detached copy of the text (an unopened tab, a collapsed drawer) is no better than
    // no range: leaving it empty lets the repair retries pick the text up once it is drawn.
    if (!rangeAlive(anchor.range)) anchor.range = null;
    if (anchor.page == null && anchor.range && !elementDraws(anchor.element))
      anchor.element = elementAroundRange(anchor.range);
  }
  /** Whether a restored block is still waiting for its text to exist or be redrawn. */
  function blocksNeedRepair(): boolean {
    return blocks.some((block) => {
      if (block.closed) return false;
      if (block.anchor.study) return !block.anchor.element?.isConnected;
      if (!block.anchor.text) return false;
      const range = block.anchor.range;
      return (
        !range ||
        range.collapsed ||
        !range.startContainer.isConnected ||
        !range.endContainer.isConnected
      );
    });
  }
  function repairSettled() {
    if (blocksNeedRepair()) scheduleRepair();
  }
  function thoughtBlock(message: ChatMessage): HTMLDetailsElement {
    const details = document.createElement('details');
    details.className = 'thought';
    const summary = document.createElement('summary');
    const seconds = Math.round((message.thoughtFor ?? 0) / 1000);
    summary.textContent =
      !message.thoughtFor || seconds < 1 ? 'Thought for a moment' : `Thought for ${seconds}s`;
    const body = document.createElement('div');
    body.className = 'thought-body markdown';
    body.append(renderMarkdown(message.reasoning ?? ''));
    details.append(summary, body);
    return details;
  }
  function renderThread(block: ChatBlock) {
    block.thread.replaceChildren();
    for (const message of block.messages) {
      const line = document.createElement('div');
      line.className = message.role === 'user' ? 'msg-user' : 'msg-assistant';
      if (message.kind) line.dataset.kind = message.kind;
      if (message.role === 'assistant' && !message.kind) {
        line.classList.add('markdown');
        if (message.streaming) line.classList.add('streaming');
        if (message.reasoning) line.append(thoughtBlock(message));
        line.append(renderMarkdown(message.text));
        bindBlockDrag(block, line, true);
      } else {
        line.textContent = message.text;
      }
      block.thread.append(line);
    }
    if (block.messages.length) block.thread.scrollTop = block.thread.scrollHeight;
  }
  function showProgress(block: ChatBlock, label: string) {
    block.progress.textContent = label;
    block.progress.hidden = false;
  }
  function hideProgress(block: ChatBlock) {
    block.progress.hidden = true;
    block.progress.textContent = '';
  }
  function resizeChatInput(block: ChatBlock) {
    block.input.style.height = 'auto';
    block.input.style.height = `${Math.min(110, Math.max(32, block.input.scrollHeight))}px`;
  }
  function syncBlock(block: ChatBlock) {
    const readable =
      !!block.anchor.text || block.anchor.images.length > 0 || block.anchor.study === true;
    block.send.disabled = block.busy || !readable || !block.input.value.trim();
    block.model.sync();
    for (const button of block.model.buttons) button.disabled = block.busy;
  }
  /** The next unused palette entry, so a new section never looks like one already open. */
  function autoColor(): HighlightColor {
    const used = new Set(blocks.map((block) => block.color.id));
    return (
      HIGHLIGHT_COLORS.find((color) => !used.has(color.id)) ??
      HIGHLIGHT_COLORS[blocks.length % HIGHLIGHT_COLORS.length]
    );
  }
  function clampSize(value: number, min: number, max: number) {
    return Math.round(Math.min(Math.max(value, min), Math.max(min, max)));
  }
  /** New conversations start at the size the last one was left at, so sizing sticks. */
  function readChatSize(): { width: number; height: number } | null {
    try {
      const store = chatStore();
      const raw = JSON.parse(
        store?.getItem(CHAT_SIZE_KEY) ?? sessionStorage.getItem(CHAT_SIZE_KEY) ?? 'null',
      ) as {
        w?: unknown;
        h?: unknown;
      } | null;
      if (typeof raw?.w !== 'number' || typeof raw?.h !== 'number') return null;
      if (!Number.isFinite(raw.w) || !Number.isFinite(raw.h)) return null;
      return {
        width: clampSize(raw.w, CHAT_MIN_WIDTH, CHAT_MAX_WIDTH),
        height: clampSize(raw.h, CHAT_MIN_HEIGHT, CHAT_MAX_HEIGHT),
      };
    } catch {
      return null;
    }
  }
  function rememberChatSize(width: number, height: number) {
    try {
      (chatStore() ?? sessionStorage).setItem(CHAT_SIZE_KEY, JSON.stringify({ w: width, h: height }));
    } catch {
      /* Storage can be unavailable; the window still works without it. */
    }
  }
  /** The window always has a height of its own, and the thread takes the remaining room and scrolls. */
  function applyBlockSize(block: ChatBlock) {
    if (block.collapsed) {
      block.wrap.style.removeProperty('height');
      return;
    }
    // The stored height is kept; only the drawn height gives way on a short viewport, so the window
    // grows back when the viewport does instead of silently staying small.
    const limit = Math.max(CHAT_MIN_HEIGHT, innerHeight - 24);
    block.wrap.style.height = `${Math.min(block.height, limit)}px`;
  }
  /** A grip drags one edge, or the corner, and keeps the opposite edges still. */
  function bindGrip(block: ChatBlock, grip: HTMLButtonElement, axis: ResizeAxis) {
    const clampWidth = (value: number) =>
      clampSize(value, CHAT_MIN_WIDTH, Math.min(CHAT_MAX_WIDTH, innerWidth - 24));
    const clampHeight = (value: number) =>
      clampSize(value, CHAT_MIN_HEIGHT, Math.min(CHAT_MAX_HEIGHT, innerHeight - 24));
    const resize = (width: number, height: number, left: number) => {
      if (axis !== 'y') block.width = width;
      if (axis !== 'x') block.height = height;
      sizeBlock(block, left);
    };
    grip.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || block.collapsed) return;
      event.preventDefault();
      event.stopPropagation();
      const box = block.wrap.getBoundingClientRect();
      const startX = event.clientX;
      const startY = event.clientY;
      const startWidth = box.width;
      const startHeight = box.height;
      const startLeft = box.left + (block.anchor.study ? 0 : scrollX);
      try {
        grip.setPointerCapture(event.pointerId);
      } catch {
        /* Synthetic pointers cannot be captured; the grip listeners still track the drag. */
      }
      const move = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== event.pointerId) return;
        resize(
          clampWidth(startWidth + moveEvent.clientX - startX),
          clampHeight(startHeight + moveEvent.clientY - startY),
          startLeft,
        );
      };
      const end = (endEvent: PointerEvent) => {
        if (endEvent.pointerId !== event.pointerId) return;
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', end);
        grip.removeEventListener('pointercancel', end);
        if (grip.hasPointerCapture(event.pointerId)) grip.releasePointerCapture(event.pointerId);
        rememberChatSize(block.width, block.height);
        adoptPlacement(block);
        saveChats();
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', end);
      grip.addEventListener('pointercancel', end);
    });
    // Arrow keys resize from the keyboard; Shift makes a bigger step.
    grip.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? 60 : 20;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      if ((!dx && !dy) || (axis === 'x' && dy) || (axis === 'y' && dx)) return;
      event.preventDefault();
      event.stopPropagation();
      const box = block.host.getBoundingClientRect();
      resize(
        clampWidth(box.width + dx),
        clampHeight(box.height + dy),
        box.left + (block.anchor.study ? 0 : scrollX),
      );
      rememberChatSize(block.width, block.height);
      adoptPlacement(block);
      saveChats();
    });
  }
  /**
   * The header and each rendered answer are drag handles: grabbing either moves the window, and
   * the offset is kept through scrolls and reloads. Links, buttons and other controls inside an
   * answer keep their own behavior.
   */
  function bindBlockDrag(block: ChatBlock, handle: HTMLElement, fromAnswer = false) {
    let dragging = false;
    let armed = false;
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      // The bookmark is itself a button, so it is allowed through the control filter below.
      const chip = block.collapsed;
      if (
        !chip &&
        (event.target as Element | null)?.closest(
          'a, button, input, textarea, select, summary, [contenteditable="true"]',
        )
      )
        return;
      // An answer and a bookmark both wait for real movement, so a click still places the caret,
      // selects a word or opens the chat; the open header takes the press straight away.
      dragging = !fromAnswer && !chip;
      armed = true;
      const startX = event.clientX;
      const startY = event.clientY;
      const startLeft = parseFloat(block.host.style.left) || 0;
      const startTop = parseFloat(block.host.style.top) || 0;
      const baseLeft = startLeft - block.offsetX;
      const baseTop = startTop - block.offsetY;
      if (!fromAnswer && !chip) event.preventDefault();
      const move = (moveEvent: PointerEvent) => {
        if (!armed || moveEvent.pointerId !== event.pointerId) return;
        if (!dragging) {
          if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) <= 4) return;
          dragging = true;
          block.wrap.classList.add('moving');
          document.getSelection()?.removeAllRanges();
        }
        moveEvent.preventDefault();
        const box = block.host.getBoundingClientRect();
        const originX = block.anchor.study ? 0 : scrollX;
        const maxLeft = Math.max(originX + 4, originX + innerWidth - box.width - 4);
        const left = Math.max(
          originX + 4,
          Math.min(startLeft + moveEvent.clientX - startX, maxLeft),
        );
        // A study window is fixed to the viewport, so it cannot be dropped past the bottom edge.
        const maxTop = block.anchor.study ? Math.max(4, innerHeight - box.height - 4) : Infinity;
        const top = Math.max(4, Math.min(startTop + moveEvent.clientY - startY, maxTop));
        // A study bookmark is a free object: dragging it must not drag the open window with it.
        if (!(block.collapsed && block.anchor.study)) {
          block.offsetX = left - baseLeft;
          block.offsetY = top - baseTop;
        }
        if (block.collapsed) {
          block.chipX = left;
          block.chipY = top;
        }
        block.host.style.setProperty('left', `${Math.round(left)}px`, 'important');
        block.host.style.setProperty('top', `${Math.round(top)}px`, 'important');
      };
      const end = (endEvent: PointerEvent) => {
        if (endEvent.pointerId !== event.pointerId || !armed) return;
        armed = false;
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', end, true);
        window.removeEventListener('pointercancel', end, true);
        if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
        block.wrap.classList.remove('moving');
        if (dragging) {
          // The bookmark is also the expand button, so a drag must not fire its click as well.
          if (block.collapsed) {
            const swallow = (clickEvent: Event) => {
              clickEvent.preventDefault();
              clickEvent.stopPropagation();
            };
            handle.addEventListener('click', swallow, { capture: true });
            window.setTimeout(() => handle.removeEventListener('click', swallow, true), 0);
          }
          saveChats();
        }
        dragging = false;
      };
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', end, true);
      window.addEventListener('pointercancel', end, true);
      // The bookmark is a button: capturing the pointer would retarget its click away from the
      // expand handler, so its drag relies on the window listeners alone.
      if (!fromAnswer && !chip) {
        try {
          handle.setPointerCapture(event.pointerId);
        } catch {
          /* Synthetic pointers cannot be captured; the window listeners still track the drag. */
        }
      }
    });
  }
  function createChatBlock(
    anchor: ChatAnchor,
    messages: ChatMessage[] = [],
    stored?: StoredChat,
  ): ChatBlock {
    const host = document.createElement('div');
    host.setAttribute('data-fg-chat', '');
    applyTheme(host, current.theme);
    // A page study stays pinned to the viewport beside her; a section chat scrolls with its words.
    host.style.cssText = `all:initial!important;display:block!important;position:${anchor.study ? 'fixed' : 'absolute'}!important;top:0!important;left:0!important;width:380px!important;z-index:2147483647!important;pointer-events:auto!important;`;
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CHAT_CSS;
    const wrap = make('div', 'wrap');
    if (anchor.study) wrap.classList.add('study');
    const head = make('div', 'head');
    const titles = make('div', 'titles');
    const storedName = stored && typeof stored.name === 'string' ? shortenName(stored.name, 64) : '';
    const name = storedName || (anchor.study ? 'Page study' : 'New Chat');
    const nameEl = make('span', 'name');
    nameEl.textContent = name;
    nameEl.title = name;
    titles.append(nameEl);
    const collapse = make('button', 'collapse');
    collapse.type = 'button';
    collapse.textContent = '\u2212';
    const chatNoun = anchor.study ? 'page chat' : 'section chat';
    collapse.setAttribute('aria-label', `Collapse ${chatNoun}`);
    collapse.setAttribute('aria-expanded', 'true');
    collapse.title = 'Collapse';
    const close = make('button', 'close');
    close.type = 'button';
    close.textContent = '\u00d7';
    close.setAttribute('aria-label', `Close ${chatNoun}`);
    const colorButton = make('button', 'color');
    colorButton.type = 'button';
    colorButton.setAttribute('aria-expanded', 'false');
    const palette = make('div', 'palette');
    palette.hidden = true;
    palette.setAttribute('role', 'group');
    palette.setAttribute('aria-label', 'Highlight color');
    for (const option of HIGHLIGHT_COLORS) {
      const swatch = make('button', 'swatch');
      swatch.type = 'button';
      swatch.dataset.color = option.id;
      swatch.style.setProperty('--dot', option.dot);
      swatch.setAttribute('aria-label', `Highlight ${option.label.toLowerCase()}`);
      swatch.title = option.label;
      palette.append(swatch);
    }
    // Study has no quote to paint, so it gets no highlight colour to pick.
    if (anchor.study) head.append(titles, collapse, close);
    else head.append(colorButton, titles, collapse, close);
    const thread = make('div', 'thread');
    thread.setAttribute('role', 'log');
    thread.setAttribute('aria-live', 'polite');
    const progress = make('div', 'process');
    progress.hidden = true;
    progress.setAttribute('role', 'status');
    progress.setAttribute('aria-live', 'polite');
    const note = make('p', 'note');
    note.hidden = true;
    const form = make('form', 'form');
    const input = make('textarea', 'input');
    input.rows = 1;
    input.placeholder = anchor.study ? 'Ask about this page\u2026' : 'Ask about this section\u2026';
    input.setAttribute(
      'aria-label',
      anchor.study ? 'Question about this page' : 'Question about the selected section',
    );
    const send = make('button', 'send');
    send.type = 'submit';
    send.textContent = '\u2191';
    send.setAttribute('aria-label', 'Send question');
    send.disabled = true;
    form.append(input, send);
    const foot = make('div', 'foot');
    const model = modelSwitch();
    const usage = make('span', 'usage');
    const copy = make('button', 'copy');
    copy.type = 'button';
    copy.textContent = 'Copy';
    copy.hidden = true;
    foot.append(model.element, usage, copy);
    const grips: Array<{
      element: HTMLButtonElement;
      axis: ResizeAxis;
      label: string;
      hint: string;
    }> = [
      {
        element: make('button', 'grip grip-x'),
        axis: 'x',
        label: 'Change section chat width',
        hint: 'Drag to change width. Arrow keys work too, Shift for bigger steps.',
      },
      {
        element: make('button', 'grip grip-y'),
        axis: 'y',
        label: 'Change section chat height',
        hint: 'Drag to change height. Arrow keys work too, Shift for bigger steps.',
      },
      {
        element: make('button', 'grip grip-corner'),
        axis: 'both',
        label: 'Resize section chat',
        hint: 'Drag to resize. Arrow keys work too, Shift for bigger steps.',
      },
    ];
    for (const grip of grips) {
      grip.element.type = 'button';
      grip.element.title = grip.hint;
      grip.element.setAttribute('aria-label', grip.label);
    }
    wrap.append(head);
    if (!anchor.study) wrap.append(palette);
    wrap.append(thread, progress, note, form, foot, ...grips.map((grip) => grip.element));
    root.append(style, wrap);
    const imageCount = anchor.media.length || anchor.images.length;
    note.hidden = !imageCount;
    note.textContent = imageCount
      ? anchor.images.length
        ? 'Baleen reads text only: image captions and alt text are sent, never pixels.'
        : 'Baleen reads text only: this image has no caption or alt text. Select the caption too, or ask about the page text.'
      : '';
    const lastSize = readChatSize();
    const block: ChatBlock = {
      id: stored && typeof stored.id === 'string' && stored.id ? stored.id : localId(),
      at:
        stored && typeof stored.at === 'number' && Number.isFinite(stored.at)
          ? stored.at
          : Date.now(),
      key: chatKey(anchor),
      host,
      root,
      anchor,
      messages,
      busy: false,
      closed: false,
      token: 0,
      input,
      send,
      thread,
      progress,
      wrap,
      usage,
      copy,
      collapse,
      color: highlightColor(stored?.color) ?? autoColor(),
      colorButton,
      palette,
      name,
      nameEl,
      note,
      model,
      collapsed: false,
      offsetX:
        stored && typeof stored.dx === 'number' && Number.isFinite(stored.dx)
          ? Math.max(-20000, Math.min(20000, stored.dx))
          : 0,
      offsetY:
        stored && typeof stored.dy === 'number' && Number.isFinite(stored.dy)
          ? Math.max(-20000, Math.min(20000, stored.dy))
          : 0,
      chipX: null,
      chipY: null,
      width:
        stored && typeof stored.w === 'number' && Number.isFinite(stored.w)
          ? clampSize(stored.w, CHAT_MIN_WIDTH, CHAT_MAX_WIDTH)
          : (lastSize?.width ?? CHAT_WIDTH),
      height:
        stored && typeof stored.h === 'number' && Number.isFinite(stored.h)
          ? clampSize(stored.h, CHAT_MIN_HEIGHT, CHAT_MAX_HEIGHT)
          : (lastSize?.height ?? CHAT_HEIGHT),
    };
    renderThread(block);
    applyBlockSize(block);
    setBlockColor(block, block.color, false);
    collapse.onclick = () => setCollapsed(block, !block.collapsed);
    for (const swatch of palette.querySelectorAll<HTMLButtonElement>('button')) {
      swatch.onclick = () => {
        const next = highlightColor(swatch.dataset.color);
        if (!next) return;
        setBlockColor(block, next);
        palette.hidden = true;
        colorButton.setAttribute('aria-expanded', 'false');
        placeBlock(block);
      };
    }
    colorButton.onclick = () => {
      // The chip hides the palette to stay small, so choosing a color opens the conversation.
      if (block.collapsed) setCollapsed(block, false);
      palette.hidden = !palette.hidden;
      colorButton.setAttribute('aria-expanded', String(!palette.hidden));
      if (!palette.hidden) placeBlock(block);
    };
    // The header is the drag handle: the window still anchors to its section unless moved, and the
    // offset is kept so a dragged window stays where it was put through scrolls and reloads.
    bindBlockDrag(block, head);
    for (const grip of grips) bindGrip(block, grip.element, grip.axis);
    close.onclick = () => closeBlock(block);
    copy.onclick = () => {
      const last = [...block.messages]
        .reverse()
        .find((message) => message.role === 'assistant' && !message.kind);
      if (last) void copyValue(last.text, copy, 'Copy');
    };
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void sendChat(block);
    });
    input.addEventListener('input', () => {
      resizeChatInput(block);
      syncBlock(block);
    });
    input.addEventListener('focus', () => {
      // A focus caused by refocusing after an answer must not cut its reaction short.
      if (!block.busy && Date.now() >= toneUntil) look('listen');
    });
    input.addEventListener('blur', settleLook);
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      void sendChat(block);
    });
    // Keep the host page from treating a click in the conversation as a page interaction.
    host.addEventListener('pointerdown', (event) => {
      const path = event.composedPath();
      if (!block.palette.hidden && !path.includes(block.palette) && !path.includes(colorButton)) {
        block.palette.hidden = true;
        colorButton.setAttribute('aria-expanded', 'false');
      }
      event.stopPropagation();
    });
    host.addEventListener('click', (event) => event.stopPropagation());
    host.addEventListener('keydown', (event) => event.stopPropagation());
    syncBlock(block);
    resizeChatInput(block);
    // A study bookmark's spot is remembered even while the window is open, so collapsing again
    // returns it to where the reader left it.
    if (typeof stored?.x === 'number' && Number.isFinite(stored.x)) block.chipX = stored.x;
    if (typeof stored?.y === 'number' && Number.isFinite(stored.y)) block.chipY = stored.y;
    if (stored?.collapsed === true) {
      setCollapsed(block, true, false);
    }
    return block;
  }
  function setBlockColor(block: ChatBlock, color: HighlightColor, remember = true) {
    block.color = color;
    block.root.querySelector<HTMLElement>('.wrap')?.style.setProperty('--section', color.dot);
    block.colorButton.setAttribute('aria-label', `Highlight color: ${color.label}`);
    block.colorButton.title = `Highlight color: ${color.label}`;
    for (const button of block.palette.querySelectorAll<HTMLButtonElement>('button'))
      button.setAttribute('aria-pressed', String(button.dataset.color === color.id));
    queueHighlights();
    if (remember) saveChats();
  }
  function setCollapsed(block: ChatBlock, next: boolean, remember = true) {
    const wasCollapsed = block.collapsed;
    block.collapsed = next;
    block.root.querySelector('.wrap')?.classList.toggle('collapsed', next);
    block.collapse.textContent = next ? '+' : '\u2212';
    block.collapse.setAttribute('aria-expanded', String(!next));
    block.collapse.setAttribute(
      'aria-label',
      next
        ? `Expand ${block.anchor.study ? 'page chat' : 'section chat'}`
        : `Collapse ${block.anchor.study ? 'page chat' : 'section chat'}`,
    );
    block.collapse.title = next ? 'Expand' : 'Collapse';
    if (next) {
      block.palette.hidden = true;
      block.colorButton.setAttribute('aria-expanded', 'false');
      // The bookmark keeps the exact page spot it sits in, and expanding again starts there
      // instead of jumping back to the section. A block restored from storage is not in the page
      // yet; its stored spot is already on the block and must not be replaced by the host's 0,0.
      // A study bookmark keeps its own chipX/chipY instead, seated below at first collapse.
      if (block.host.isConnected && !block.anchor.study) {
        const left = Number.parseFloat(block.host.style.left);
        const top = Number.parseFloat(block.host.style.top);
        if (Number.isFinite(left) && Number.isFinite(top)) {
          block.chipX = left;
          block.chipY = top;
        }
      }
    }
    // Collapsing frees vertical space and expanding needs more: re-place against the section.
    applyBlockSize(block);
    if (block.host.isConnected) {
      if (!next && wasCollapsed) {
        if (block.anchor.study) {
          // The fixed window grows from her lower-left; the chip's spot is only the bookmark's.
          placeBlock(block);
        } else {
          block.chipX = null;
          block.chipY = null;
          adoptPlacement(block);
          // A bookmark parked near the right edge must not push the wider window off screen.
          const box = block.host.getBoundingClientRect();
          const over = box.left + scrollX - (scrollX + innerWidth - box.width - 4);
          if (over > 0) {
            block.offsetX -= over;
            placeBlock(block);
          }
        }
      } else placeBlock(block);
      // The first collapse seats the study bookmark by her lower-left; from then on it keeps that
      // spot, so moving her leaves the bookmark where the reader put it.
      if (next && block.anchor.study && block.chipX == null) {
        const box = block.host.getBoundingClientRect();
        block.chipX = box.left;
        block.chipY = box.top;
      }
    }
    if (remember) saveChats();
  }
  function openChat(capture: SectionCapture, focus = false) {
    hideAskChip();
    const anchor = anchorFromCapture(capture);
    if (!anchor) return;
    const key = chatKey(anchor);
    const existing = blocks.find((block) => block.key === key);
    if (existing) {
      if (existing.collapsed) setCollapsed(existing, false);
      existing.host.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (focus) existing.input.focus({ preventScroll: true });
      return;
    }
    const block = createChatBlock(anchor);
    blocks.push(block);
    attachBlock(block);
    syncModels();
    saveChats();
    queueHighlights();
    if (focus) block.input.focus({ preventScroll: true });
  }
  /**
   * The first exchange names the conversation. A failed title request falls back to the section
   * heading, so the header never stays "New Chat" after a real question.
   */
  async function nameChat(block: ChatBlock, question: string, answer: string) {
    let title = '';
    try {
      const result = await requestAsk({
        action: 'title',
        model: modelChoice,
        text: `Reader: ${question.slice(0, 900)}\n\nBaleen: ${answer.slice(0, 900)}`,
        title: document.title,
      });
      title = shortenName(result.text, 48);
    } catch {
      title = '';
    }
    if (block.closed || block.name !== 'New Chat') return;
    const next = title || sectionName(block.anchor) || shortenName(question, 48);
    if (!next) return;
    block.name = next;
    block.nameEl.textContent = next;
    block.nameEl.title = next;
    saveChats();
  }
  /** The visible part of a streamed reply: a memory marker that has begun to arrive stays hidden. */
  function streamText(value: string): string {
    const at = value.indexOf('[[BALEEN-');
    return (at >= 0 ? value.slice(0, at) : value).trimEnd();
  }
  async function sendChat(block: ChatBlock) {
    if (block.busy || block.closed) return;
    if (!block.anchor.text && !block.anchor.images.length && !block.anchor.study) return;
    const prompt = block.input.value.trim();
    if (!prompt) return;
    const first = !block.messages.some(
      (message) => message.role === 'assistant' && !message.kind,
    );
    const history: ChatTurn[] = block.messages
      .filter((message) => !message.kind)
      .slice(-6)
      .map((message) => ({ role: message.role, content: message.text }));
    block.busy = true;
    block.input.value = '';
    resizeChatInput(block);
    block.messages.push({ role: 'user', text: prompt });
    block.usage.textContent = '';
    block.copy.hidden = true;
    renderThread(block);
    syncBlock(block);
    saveChats();
    showProgress(block, 'Thinking\u2026');
    look('thinking');
    const token = ++block.token;
    const started = Date.now();
    // The answer grows in the thread as it is written; reasoning stays buffered until the end.
    const streamed: ChatMessage = { role: 'assistant', text: '', model: modelChoice, streaming: true };
    let raw = '';
    let placed = false;
    let lastPaint = 0;
    let paintTimer = 0;
    const paint = () => {
      if (block.closed || token !== block.token) return;
      const wait = 70 - (Date.now() - lastPaint);
      if (wait > 0) {
        if (paintTimer) return;
        paintTimer = window.setTimeout(() => {
          paintTimer = 0;
          if (block.closed || token !== block.token) return;
          lastPaint = Date.now();
          renderThread(block);
          syncBlock(block);
        }, wait);
        return;
      }
      lastPaint = Date.now();
      renderThread(block);
      syncBlock(block);
    };
    try {
      const notes = notesContext(await readNotes());
      const answer = await requestAskStream(
        {
          action: 'chat',
          model: modelChoice,
          text: block.anchor.study
            ? findPassages(prompt, undefined, viewportPassage()) || pagePassage()
            : block.anchor.text,
          images: block.anchor.images,
          title: document.title,
          prompt,
          history,
          notes,
          thinking: true,
        },
        (piece) => {
          if (block.closed || token !== block.token) return;
          raw += piece;
          streamed.text = streamText(raw);
          if (!placed) {
            placed = true;
            block.messages.push(streamed);
            hideProgress(block);
          }
          paint();
        },
      );
      if (block.closed || token !== block.token) return;
      const reply = takeNote(answer.text);
      const shown = reply.text || (reply.note ? 'Noted — I will remember that.' : '');
      if (!placed) {
        placed = true;
        block.messages.push(streamed);
      }
      streamed.text = shown || answer.text;
      streamed.streaming = false;
      streamed.reasoning = answer.reasoning;
      streamed.thoughtFor = answer.reasoning ? Date.now() - started : undefined;
      if (reply.note) void saveNote(reply.note.key, reply.note.value);
      block.usage.textContent = formatUsage(answer.usage);
      block.copy.hidden = false;
      if (first && !block.anchor.study) void nameChat(block, prompt, shown);
      deliver('happy');
    } catch (error) {
      if (block.closed || token !== block.token) return;
      streamed.streaming = false;
      block.messages.push({
        role: 'assistant',
        text: error instanceof Error ? error.message : 'Baleen did not answer.',
        kind: 'error',
      });
      deliver('sad');
    } finally {
      if (!block.closed && token === block.token) {
        block.busy = false;
        hideProgress(block);
        renderThread(block);
        syncBlock(block);
        saveChats();
        block.input.focus({ preventScroll: true });
      }
    }
  }
  function closeBlock(block: ChatBlock) {
    if (block.closed) return;
    block.closed = true;
    block.token += 1;
    block.host.remove();
    blocks = blocks.filter((item) => item !== block);
    saveChats();
    syncModels();
    queueHighlights();
    settleLook();
  }
  function closeAllChats() {
    const count = blocks.length;
    if (!count) return count;
    for (const block of blocks) {
      block.closed = true;
      block.token += 1;
      block.host.remove();
    }
    blocks = [];
    saveChats();
    syncModels();
    queueHighlights();
    settleLook();
    return count;
  }
  /**
   * Everything a wiki compile needs from the live page. Conversations are snapshotted here so the
   * export tab can finish even if the reader closes or navigates this tab.
   */
  function wikiContext(): WikiContext {
    const turns = (messages: ChatMessage[]) =>
      messages
        .filter((message) => message.kind !== 'error' && message.text.trim())
        .slice(-10)
        .map((message) => ({ role: message.role, text: message.text.slice(0, 1200) }));
    const study = blocks
      .filter((block) => block.messages.some((message) => message.role === 'user'))
      .slice(-4)
      .map((block) => ({ name: block.name, turns: turns(block.messages) }));
    return {
      // The PDF reader tags its tab with “ · PDF”; the compiled source page wants the document name.
      title: document.title.replace(/\s·\sPDF$/, '') || 'Untitled page',
      url: location.href,
      passages: wikiPassages(),
      talk: turns(talkMessages),
      study,
    };
  }
  function chatHistoryMarkdown(scope: ChatExportScope): string {
    const studyBlocks =
      scope === 'study'
        ? blocks.filter((block) => block.messages.some((message) => message.role === 'user'))
        : [];
    const talked =
      scope === 'talk' && talkMessages.some((message) => message.role === 'user');
    if (!studyBlocks.length && !talked) return '';
    const lines = [
      scope === 'talk' ? '# Baleen reading chat' : '# Baleen study chats',
      '',
    ];
    lines.push(`- Page: ${document.title || 'Untitled'}`);
    lines.push(`- URL: ${location.href}`);
    lines.push(`- Exported: ${new Date().toISOString()}`);
    // The model belongs to a conversation, not the page. Replies record the model that wrote them;
    // turns saved before that was recorded fall back to the selected model, so every chat is named.
    const chatMeta = (messages: ChatMessage[]) => {
      const used: Model[] = [];
      for (const message of messages)
        if (message.role === 'assistant' && message.model && !used.includes(message.model))
          used.push(message.model);
      if (!used.length) used.push(modelChoice);
      const providers: Provider[] = [];
      for (const id of used) {
        const provider = providerForModel(id);
        if (!providers.includes(provider)) providers.push(provider);
      }
      const label = used.length > 1 ? 'Models' : 'Model';
      lines.push(
        '',
        `- ${label}: ${used.map((id) => MODEL_LABELS[id]).join(', ')}`,
        `- Provider: ${providers.map((id) => PROVIDER_LABELS[id]).join(', ')}`,
        `- Messages: ${messages.length}`,
      );
    };
    const transcript = (messages: ChatMessage[]) => {
      lines.push('');
      for (const message of messages) {
        const label = message.role === 'user' ? 'You' : 'Baleen';
        const suffix = message.kind === 'error' ? ' (error)' : '';
        lines.push(`**${label}${suffix}:**`, message.text, '');
      }
    };
    let sections = 0;
    for (const block of studyBlocks) {
      sections += 1;
      lines.push('', `## ${sections}. ${block.name}`);
      chatMeta(block.messages);
      if (block.anchor.images.length)
        lines.push('', `_Images (text only): ${block.anchor.images.join(' \u00b7 ')}_`);
      transcript(block.messages);
    }
    if (talked) {
      lines.push('', '## Reading chat');
      chatMeta(talkMessages);
      transcript(talkMessages);
    }
    return `${lines.join('\n').trimEnd()}\n`;
  }
  const STUDY_REQUESTS: Record<'keywords' | 'summarize', { ask: string; progress: string }> = {
    keywords: { ask: 'Extract the key terms from this page.', progress: 'Finding keywords\u2026' },
    summarize: { ask: 'Summarize this page.', progress: 'Summarizing\u2026' },
  };
  /** Ask a page-wide question and land the answer in the shared page Study chat. */
  async function runStudy(block: ChatBlock, action: 'keywords' | 'summarize', text: string) {
    const request = STUDY_REQUESTS[action];
    block.busy = true;
    block.messages.push({ role: 'user', text: request.ask });
    block.usage.textContent = '';
    block.copy.hidden = true;
    renderThread(block);
    syncBlock(block);
    saveChats();
    showProgress(block, request.progress);
    look('thinking');
    const token = ++block.token;
    try {
      const answer = await requestAsk({
        action,
        model: modelChoice,
        text,
        title: document.title,
        thinking: false,
      });
      if (block.closed || token !== block.token) return;
      block.messages.push({ role: 'assistant', text: answer.text, model: modelChoice });
      block.usage.textContent = formatUsage(answer.usage);
      block.copy.hidden = false;
      deliver('happy');
    } catch (error) {
      if (block.closed || token !== block.token) return;
      block.messages.push({
        role: 'assistant',
        text: error instanceof Error ? error.message : 'Baleen did not answer.',
        kind: 'error',
      });
      deliver('sad');
    } finally {
      if (!block.closed && token === block.token) {
        block.busy = false;
        hideProgress(block);
        renderThread(block);
        syncBlock(block);
        saveChats();
      }
    }
  }
  /**
   * Keywords and Summarize open in a window pinned beside her, not in the popup. One Study chat per
   * page holds every page-wide action, so asking again reveals the same bookmark instead of
   * opening another window.
   */
  function studyPage(action: 'keywords' | 'summarize') {
    const text = pagePassage();
    if (!text) throw new Error('This page has no readable text to study.');
    hideAskChip();
    const anchor = studyAnchor();
    const existing = blocks.find((block) => block.key === chatKey(anchor));
    if (existing) {
      // The fixed window is already in sight; expanding it is the whole reveal.
      if (existing.collapsed) setCollapsed(existing, false);
      const at = existing.messages.findIndex(
        (message) => message.role === 'user' && message.text === STUDY_REQUESTS[action].ask,
      );
      const answered =
        at >= 0 &&
        existing.messages
          .slice(at + 1)
          .some((message) => message.role === 'assistant' && !message.kind);
      if (existing.busy || answered) return;
      void runStudy(existing, action, text);
      return;
    }
    const block = createChatBlock(anchor);
    blocks.push(block);
    attachBlock(block);
    syncModels();
    saveChats();
    queueHighlights();
    void runStudy(block, action, text);
  }
  function saveChats() {
    const items = blocks.map((block) => ({
      id: block.id,
      at: block.at,
      name: block.name,
      text: block.anchor.text.slice(0, 6000),
      images: block.anchor.images.slice(0, 6),
      page: block.anchor.page,
      study: block.anchor.study === true ? true : undefined,
      path:
        block.anchor.page == null && block.anchor.element?.isConnected
          ? elementPath(block.anchor.element)
          : null,
      messages: block.messages.slice(-40),
      collapsed: block.collapsed,
      color: block.color.id,
      dx: Math.round(block.offsetX),
      dy: Math.round(block.offsetY),
      w: block.width,
      h: block.height,
      x: block.chipX != null ? Math.round(block.chipX) : null,
      y: block.chipY != null ? Math.round(block.chipY) : null,
    }));
    const store = chatStore() ?? sessionStorage;
    const write = (target: Storage, value: unknown[]) => {
      if (value.length) target.setItem(storageKey(), JSON.stringify(value));
      else target.removeItem(storageKey());
    };
    try {
      write(store, items);
      if (store !== sessionStorage) sessionStorage.removeItem(storageKey());
    } catch {
      // Local storage can be full or blocked: fall back to this tab, keeping the newest turns.
      try {
        write(
          sessionStorage,
          items.map((item) => ({ ...item, messages: item.messages.slice(-10) })),
        );
      } catch {
        /* Storage can be unavailable or full; the page keeps working without it. */
      }
    }
  }
  function restoreChats() {
    if (restored) return;
    restored = true;
    let items: unknown = null;
    let legacy = false;
    try {
      const saved = chatStore()?.getItem(storageKey());
      legacy = saved == null;
      items = JSON.parse(saved ?? sessionStorage.getItem(storageKey()) ?? '[]');
    } catch {
      return;
    }
    if (!Array.isArray(items)) return;
    for (const raw of items.slice(0, 12)) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as StoredChat;
      const text = typeof item.text === 'string' ? item.text.slice(0, 6000) : '';
      const images = Array.isArray(item.images)
        ? item.images.filter((value): value is string => typeof value === 'string').slice(0, 6)
        : [];
      const page =
        typeof item.page === 'number' && Number.isFinite(item.page) ? item.page : null;
      const study = item.study === true;
      let element =
        page == null && typeof item.path === 'string' ? elementFromPath(item.path) : null;
      if (page == null && text && (!element || !elementHoldsQuote(element, text))) {
        // Paths drift when the page inserts or reorders nodes; the quote is the sturdier anchor.
        const found = rangeForQuote(document.body, text);
        const around = found ? elementAroundRange(found) : null;
        if (around) element = around;
      }
      if (page == null && !element && !text && !images.length && !study) continue;
      const messages: ChatMessage[] = Array.isArray(item.messages)
        ? item.messages
            .filter(
              (value): value is ChatMessage =>
                !!value &&
                typeof value === 'object' &&
                ((value as ChatMessage).role === 'user' ||
                  (value as ChatMessage).role === 'assistant') &&
                typeof (value as ChatMessage).text === 'string' &&
                String((value as ChatMessage).kind) !== 'pending',
            )
            .map((message) => ({
              role: message.role,
              text: message.text.slice(0, 8000),
              ...(message.kind === 'error' ? { kind: 'error' as const } : {}),
              ...(typeof message.model === 'string' &&
              (MODELS as readonly string[]).includes(message.model)
                ? { model: message.model as Model }
                : {}),
              ...(typeof message.reasoning === 'string' && message.reasoning.trim()
                ? { reasoning: message.reasoning.slice(0, 12_000) }
                : {}),
              ...(typeof message.thoughtFor === 'number' && Number.isFinite(message.thoughtFor)
                ? { thoughtFor: message.thoughtFor }
                : {}),
            }))
            .slice(-40)
        : [];
      const anchor: ChatAnchor = {
        range: null,
        text,
        images,
        media: [],
        words: text.split(/\s+/).filter(Boolean).length,
        element,
        page,
        ...(study ? { study: true } : {}),
      };
      if (blocks.some((block) => block.key === chatKey(anchor))) continue;
      const block = createChatBlock(anchor, messages, item);
      blocks.push(block);
      attachBlock(block);
      reanchor(block);
      placeBlock(block);
    }
    // Write the restored set back: conversations an older build left in session storage move to
    // local storage and start surviving reloads and new tabs. A set already in local storage is
    // left alone so its saved node paths survive a page that has not finished loading.
    if (legacy) saveChats();
    syncModels();
    queueHighlights();
  }
  function scheduleRepair() {
    window.clearTimeout(repairTimer);
    repairTimer = window.setTimeout(() => {
      for (const block of blocks) {
        if (block.closed) continue;
        if (!block.host.isConnected) attachBlock(block);
        reanchor(block);
        placeBlock(block);
      }
      queueHighlights();
    }, 120);
  }
  function legacyCopy(value: string): boolean {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;';
    document.body.append(area);
    area.select();
    let copied = false;
    try {
      copied = typeof document.execCommand === 'function' && document.execCommand('copy');
    } catch {
      copied = false;
    }
    area.remove();
    return copied;
  }
  async function copyText(value: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      /* Fall back to the selection copy below. */
    }
    return legacyCopy(value);
  }
  async function copyValue(value: string, button: HTMLButtonElement, idle: string) {
    const copied = await copyText(value);
    button.textContent = copied ? 'Copied' : 'Failed';
    setTimeout(() => {
      if (button.isConnected) button.textContent = idle;
    }, 1200);
  }
  // A settled selection offers a conversation; it never opens one on its own, so a drag is never
  // interrupted and the browser keeps its selection and copy behavior.
  // Mounted after the companion host so it ties at the top z-index and wins the tree order; the
  // section highlights live in that host and must never paint over the chip.
  const askHost = document.createElement('div');
  askHost.id = 'fungusan-ask';
  askHost.style.cssText =
    'all:initial!important;position:fixed!important;top:0!important;left:0!important;z-index:2147483647!important;display:none!important;pointer-events:auto!important;';
  const askRoot = askHost.attachShadow({ mode: 'open' });
  const askStyle = document.createElement('style');
  askStyle.textContent = ASK_CSS;
  const askButton = document.createElement('button');
  askButton.type = 'button';
  askButton.title = 'Open a section chat';
  askButton.setAttribute('aria-label', 'Ask Baleen about the selected text');
  askButton.innerHTML =
    '<svg class="ask-mark" viewBox="0 0 128 128" aria-hidden="true"><g transform="scale(0.091429)"><path fill="#0E2A55" fill-rule="evenodd" d="M92.3 242 L100 241.5 L104.4 244 L114.7 267 L123.6 282 L151 312.4 L183 337.4 L229 364.3 L261 378.4 L303 392.5 L356 404.5 L435 416.6 L467 424.6 L497 434.6 L538 452.8 L564 467.5 L594 488.5 L616.9 509 L632.5 525 L648.5 545 L666.5 573 L676.5 592 L692.3 631 L716.7 714 L732.6 760 L748.6 799 L773.7 851 L813.5 920 L845.7 968 L865 993.5 L887 988.5 L925 984.5 L966 984.5 L1010 989.5 L1041 995.5 L1085 1007.5 L1132 1024.5 L1174 1043 L1171 1043.4 L1117 1026.5 L1075 1017.5 L1036 1011.5 L993 1007.5 L946 1006.5 L903 1009.5 L861 1016.5 L825.2 1027 L842 1018.5 L868 1009.5 L860 1008.5 L813 1017.5 L786 1025.5 L765 1036.5 L740 1052.7 L725 1064.5 L711 1078.5 L694.5 1055 L680 1040.5 L646 1026.5 L606 1006.5 L578 998.5 L554 994.5 L541.5 994 L557 1006.5 L563.5 1013 L563 1014.3 L530 998.5 L478 985.5 L429 979.5 L370 978.5 L329 981.5 L301 985.5 L257 995.5 L217.1 1009 L233 995.5 L252 983.5 L281 969.5 L315 957.5 L338 951.5 L374 945.5 L398 943.5 L439 943.5 L470 946.5 L505 952.5 L561 968.5 L607 988.5 L643 1009.6 L658 1021.5 L658.4 1019 L650.5 1000 L636.5 974 L599.3 918 L565.3 876 L519 827.6 L479 791.9 L438 759.6 L314 675.5 L250 627.4 L221 602.5 L192.5 575 L170.5 551 L145.6 520 L120.5 483 L95.5 437 L80.7 401 L69.5 362 L65.5 336 L65.5 304 L67.6 289 L71.7 273 L78.5 257 L84.5 248 L92.3 242 Z M1295.8 242 L1303 241.5 L1312.5 249 L1324.5 273 L1329.5 293 L1331.4 309 L1330.5 347 L1322.4 388 L1306.4 433 L1283.5 478 L1259.4 515 L1239.4 541 L1213.5 570 L1183 599.5 L1154 624.5 L1095 668.4 L973 751.8 L910 802.7 L865.6 846 L824 896.6 L796.5 841 L769.5 773 L749.6 708 L737.5 651 L734.5 623 L734.5 607 L737.5 585 L745.5 561 L765.6 528 L791 500.5 L824 474.6 L852 457.5 L894 437.5 L933 423.5 L966 414.5 L996 408.6 L1061 399.5 L1109 388.5 L1157 371.5 L1194 353.5 L1233 327.4 L1257.3 305 L1277.5 279 L1285.2 264 L1290.5 248 L1295.8 242 Z M357.1 998 L402 997.5 L461 1003.5 L507 1013.5 L554 1029.6 L593 1048.6 L632 1074.5 L665.4 1104 L691 1133.6 L710 1112.3 L732 1092.5 L755 1076.7 L783 1061.5 L814 1048.7 L843 1039.5 L874 1032.5 L902 1028.5 L967 1026.5 L1009 1029.6 L1052 1035.5 L1097 1044.5 L1135 1054.6 L1172 1066.5 L1207.3 1081 L1131 1071.5 L1079 1068.5 L1016 1069.5 L951 1076.5 L894 1087.5 L839 1102.5 L779 1123.5 L703 1155.5 L697 1157.5 L687 1157.5 L599 1111.7 L543 1086.5 L490 1067.7 L431 1051.5 L371 1039.5 L308 1031.5 L242 1030.5 L183 1036.5 L216 1023.5 L262 1010.5 L311 1001.6 L357.1 998 Z"/></g></svg>' +
    '<span class="ask-label">Ask</span>';
  askRoot.append(askStyle, askButton);
  let pendingCapture: SectionCapture | null = null;
  let askTimer = 0;
  let askHeld = false;
  askHost.addEventListener('pointerdown', (event) => {
    // Keep the page selection alive; letting the button take focus would collapse it.
    askHeld = true;
    pendingCapture = captureSection() ?? pendingCapture;
    event.preventDefault();
    event.stopPropagation();
  });
  askHost.addEventListener('pointerup', () => {
    window.setTimeout(() => {
      askHeld = false;
    }, 0);
  });
  askButton.addEventListener('click', (event) => {
    event.preventDefault();
    const capture = captureSection() ?? pendingCapture;
    hideAskChip();
    if (capture) openChat(capture, true);
  });
  document.documentElement.append(askHost);
  function hideAskChip() {
    window.clearTimeout(askTimer);
    askTimer = 0;
    askHeld = false;
    pendingCapture = null;
    const wasOpen = askHost.style.getPropertyValue('display') === 'block';
    askHost.style.setProperty('display', 'none', 'important');
    if (wasOpen) settleLook();
  }
  function revealAskChip() {
    if (focusedBlock()) {
      hideAskChip();
      return;
    }
    const capture = captureSection();
    if (!capture) {
      hideAskChip();
      return;
    }
    pendingCapture = capture;
    lastSelection = { text: capture.text, at: Date.now() };
    askHost.style.setProperty('display', 'block', 'important');
    const lines = capture.range.getClientRects();
    const line = lines.length ? lines[lines.length - 1] : capture.range.getBoundingClientRect();
    const pill = askButton.getBoundingClientRect();
    if (!line.width && !line.height) {
      hideAskChip();
      return;
    }
    let left = line.right + 6;
    let top = line.bottom + 8;
    if (left + pill.width > innerWidth - 8) left = Math.max(8, line.right - pill.width);
    if (top + pill.height > innerHeight - 8) top = Math.max(8, line.top - pill.height - 8);
    // The hover word needs room; near the right edge it opens to the left instead.
    askButton.dataset.side = left + pill.width + 54 > innerWidth - 8 ? 'left' : 'right';
    askHost.style.setProperty('left', `${Math.round(left)}px`, 'important');
    askHost.style.setProperty('top', `${Math.round(top)}px`, 'important');
    look('listen');
  }
  function queueAskChip() {
    window.clearTimeout(askTimer);
    askTimer = window.setTimeout(revealAskChip, 30);
  }
  const abort = new AbortController();
  document.addEventListener(
    'pointerdown',
    (event) => {
      const path = event.composedPath();
      if (path.includes(askHost)) return;
      hideAskChip();
      if (path.includes(element)) return;
      closeTalk();
    },
    { capture: true, signal: abort.signal },
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'e') {
        const capture = captureSection();
        if (!capture) return;
        event.preventDefault();
        openChat(capture, true);
        return;
      }
      if (event.key !== 'Escape') return;
      const active = focusedBlock();
      if (active) {
        event.preventDefault();
        event.stopPropagation();
        closeBlock(active);
        return;
      }
      hideAskChip();
      if (!say.hidden) {
        event.preventDefault();
        event.stopPropagation();
        closeTalk();
        grip.focus();
      }
    },
    { capture: true, signal: abort.signal },
  );
  // Coming back to the tab after a real absence earns one hop; a quick alt-tab earns nothing, and
  // the five-minute cooldown keeps a day of tab switching from turning into a greeting machine.
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        hiddenSince = Date.now();
        return;
      }
      const away = hiddenSince ? Date.now() - hiddenSince : 0;
      hiddenSince = 0;
      if (away < 30_000 || Date.now() < nextGreetingAt) return;
      if (!current.animate || talkBusy || Date.now() < toneUntil) return;
      if (!say.hidden || focusedBlock()) return;
      nextGreetingAt = Date.now() + 5 * 60_000;
      look('happy', 1600);
    },
    { signal: abort.signal },
  );
  // A settled selection offers the action instead of opening a conversation, so a paused drag is
  // never cut short and the browser keeps its selection for copying.
  document.addEventListener(
    'pointerup',
    (event) => {
      if (event.button !== 0) return;
      const path = event.composedPath();
      if (path.includes(askHost) || path.includes(element)) return;
      if (path.some((node) => node instanceof Element && node.hasAttribute('data-fg-chat'))) return;
      if (focusedBlock()) return;
      const live = document.getSelection();
      if (!live || live.isCollapsed) {
        hideAskChip();
        return;
      }
      queueAskChip();
    },
    { capture: true, signal: abort.signal },
  );
  // Shift+Arrow selections get the same offer; in every case the selection itself is untouched.
  document.addEventListener(
    'keyup',
    (event) => {
      if (!event.shiftKey && event.key !== 'Shift') return;
      const path = event.composedPath();
      if (path.includes(askHost) || path.includes(element)) return;
      const live = document.getSelection();
      if (!live || live.isCollapsed) {
        hideAskChip();
        return;
      }
      queueAskChip();
    },
    { capture: true, signal: abort.signal },
  );
  document.addEventListener(
    'selectionchange',
    () => {
      const live = document.getSelection();
      if (askHeld) return;
      if (!live || live.isCollapsed) hideAskChip();
    },
    { signal: abort.signal },
  );
  // Chat pages scroll nested containers, and scroll events do not bubble, so capture them.
  window.addEventListener(
    'scroll',
    () => {
      hideAskChip();
      if (blocksNeedRepair()) scheduleRepair();
      else queueHighlights();
    },
    { capture: true, passive: true, signal: abort.signal },
  );
  function move(nextX: number, nextY: number) {
    ({ x, y } = clampPosition(nextX, nextY, width, height, innerWidth, innerHeight));
    wrapper.style.left = `${x}px`;
    wrapper.style.top = `${y}px`;
    fitPanel();
    // The open study window lives beside her and moves with her; a collapsed bookmark is its own
    // object and stays exactly where the reader left it.
    for (const block of blocks) if (block.anchor.study && !block.collapsed) placeBlock(block);
  }
  function persist() {
    const distances = [x, innerWidth - width - x, y, innerHeight - height - y];
    const closest = Math.min(...distances);
    if (closest < 42) {
      const edge = distances.indexOf(closest);
      move(
        edge === 0 ? 8 : edge === 1 ? innerWidth - width - 8 : x,
        edge === 2 ? 8 : edge === 3 ? innerHeight - height - 8 : y,
      );
    }
    actions.position({
      x: x / Math.max(1, innerWidth - width),
      y: y / Math.max(1, innerHeight - height),
    });
  }
  function resize(scale: number) {
    const art = characterById(costumeFor(current.model, current.outfits));
    // Trimmed art: this is the height of the drawn figure, not of a padded canvas.
    height = Math.min(
      // 312 is what 120% used to draw; 100% now means that size.
      312 * scale,
      Math.max(120, innerHeight - 24),
      Math.max(120, innerWidth - 24) / art.aspect,
    );
    width = height * art.aspect;
    wrapper.style.width = `${width}px`;
    wrapper.style.height = `${height}px`;
    const position = current.position;
    move(
      position ? position.x * (innerWidth - width) : innerWidth - width - 16,
      position ? position.y * (innerHeight - height) : innerHeight - height - 20,
    );
  }
  function apply(value: Settings) {
    current = value;
    wrapper.dataset.hidden = String(value.hidden);
    wrapper.dataset.animated = String(value.animate);
    if (value.hidden) closeTalk();
    modelChoice = value.model;
    applyTheme(wrapper, value.theme);
    applyTheme(askHost, value.theme);
    for (const block of blocks) applyTheme(block.host, value.theme);
    syncModels();
    character.setCharacter(costumeFor(value.model, value.outfits));
    character.setAnimated(value.animate);
    resize(value.scale);
    // The viewport moved the anchor rects and may have changed how much room a window has, so the
    // windows are re-seated beside their sections at their stored size.
    for (const block of blocks) {
      applyBlockSize(block);
      attachBlock(block);
    }
    queueHighlights();
  }
  grip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    // The page selection stays as it was: a click here talks about the page, not the selection.
    event.preventDefault();
    grip.focus();
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      originX: x,
      originY: y,
      moved: false,
    };
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4)
      drag.moved = true;
    move(drag.originX + event.clientX - drag.x, drag.originY + event.clientY - drag.y);
  });
  const endDrag = () => {
    if (drag) {
      drag = null;
      persist();
    }
  };
  grip.addEventListener('pointerup', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const clicked = !drag.moved;
    drag = null;
    persist();
    if (clicked) toggleTalk();
  });
  grip.addEventListener('pointercancel', endDrag);
  grip.addEventListener('lostpointercapture', endDrag);
  grip.addEventListener('keydown', (event) => {
    const amount = event.shiftKey ? 30 : 10;
    if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      move(
        x + (event.key === 'ArrowLeft' ? -amount : event.key === 'ArrowRight' ? amount : 0),
        y + (event.key === 'ArrowUp' ? -amount : event.key === 'ArrowDown' ? amount : 0),
      );
      persist();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleTalk();
    } else if (event.key === 'Escape' && say.hidden) actions.hide();
  });
  window.addEventListener(
    'resize',
    () => {
      hideAskChip();
      apply(current);
      fitTalkInput();
    },
    { signal: abort.signal },
  );
  apply(initial);
  look('idle');
  talkMessages = readTalk();
  renderTalk();
  // Pages finish rendering after this script too (hydration, the PDF reader's zoom), and a rebuild
  // detaches the nodes a restored quote was matched to. Watch the page and re-anchor when needed.
  if (typeof MutationObserver === 'function' && document.body) {
    pageWatcher = new MutationObserver(() => {
      if (blocksNeedRepair()) scheduleRepair();
    });
    pageWatcher.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  // Text and webfonts settle at their own pace, so give late content a few chances to arrive.
  for (const delay of [400, 1200, 3000]) window.setTimeout(repairSettled, delay);
  void document.fonts?.ready.then(repairSettled).catch(() => undefined);
  restoreChats();
  return {
    element,
    apply,
    study: studyPage,
    exportChats: chatHistoryMarkdown,
    wikiContext,
    clearTalk,
    closeChats: closeAllChats,
    chatCount: () => blocks.length,
    destroy() {
      saveChats();
      saveTalk();
      abort.abort();
      hideAskChip();
      askHost.remove();
      pageWatcher?.disconnect();
      window.clearTimeout(lookTimer);
      window.clearTimeout(restTimer);
      window.clearTimeout(repairTimer);
      if (highlightFrame) cancelAnimationFrame(highlightFrame);
      for (const block of blocks) {
        block.closed = true;
        block.token += 1;
        block.host.remove();
      }
      blocks = [];
      character.destroy();
      element.remove();
    },
  };
}
