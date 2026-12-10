/** The shadow hosts' stylesheets, kept apart from the DOM logic that installs them. */
/** Formatting shared by chat answers and Study results; the alias falls back across both palettes. */
export const MARKDOWN_CSS = `
  .markdown {
    --md-ink:var(--ink, var(--fg-ink)); --md-sunken:var(--sunken, var(--fg-sunken));
    --md-line:var(--line, var(--fg-line)); --md-accent:var(--accent, var(--fg-accent));
    --md-muted:var(--muted, var(--fg-muted)); --md-faint:var(--faint, var(--fg-faint));
    --md-mono:var(--mono, var(--fg-mono));
    --md-sans:var(--sans, var(--fg-sans, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif));
    white-space:normal;
  }
  .markdown > :first-child { margin-top:0; }
  .markdown > :last-child { margin-bottom:0; }
  .markdown p,.markdown ul,.markdown ol,.markdown pre,.markdown table,
  .markdown blockquote,.markdown .math-display { margin:0 0 6px; }
  .markdown ul,.markdown ol { padding-left:16px; }
  .markdown li { margin:1px 0; }
  .markdown li > ul,.markdown li > ol { margin:2px 0; }
  .markdown strong { color:var(--md-ink); font-weight:600; }
  .markdown h1,.markdown h2,.markdown h3,.markdown h4,.markdown h5,.markdown h6 {
    margin:8px 0 4px; color:var(--md-ink); font:600 12px/1.4 var(--md-sans);
  }
  .markdown code {
    padding:1px 4px; border:1px solid var(--md-line); border-radius:3px;
    background:var(--md-sunken); color:var(--md-ink); font:10px/1.5 var(--md-mono);
  }
  .markdown pre {
    padding:7px 8px; border:1px solid var(--md-line); border-radius:3px;
    background:var(--md-sunken); overflow:auto; scrollbar-width:thin;
  }
  .markdown pre code {
    padding:0; border:0; background:none; white-space:pre;
    font:10px/1.55 var(--md-mono);
  }
  .markdown blockquote {
    padding-left:8px; border-left:2px solid var(--md-line); color:var(--md-muted);
  }
  .markdown blockquote p:last-child { margin-bottom:0; }
  .markdown a { color:var(--md-accent); text-decoration:underline; text-underline-offset:2px; }
  .markdown hr { margin:8px 0; border:0; border-top:1px solid var(--md-line); }
  .markdown table { width:100%; border-collapse:collapse; font-size:10px; }
  .markdown th,.markdown td {
    padding:3px 5px; border:1px solid var(--md-line); text-align:left; vertical-align:top;
  }
  .markdown th { background:var(--md-sunken); color:var(--md-ink); font-weight:600; }
  .markdown math { font-size:1.06em; }
  .markdown .math-display { overflow-x:auto; overflow-y:hidden; }
  .markdown .math-display math { display:block; margin:0 auto; }
`;

export const CHAT_CSS = `
  :host { all:initial; display:block; pointer-events:auto; }
  * { box-sizing:border-box; }
  .wrap {
    --bg:light-dark(#ffffff,#000000); --sunken:light-dark(#fafafa,#111111); --ink:light-dark(#0a0a0a,#f5f5f5);
    --body:light-dark(#404040,#d4d4d4); --muted:light-dark(#737373,#a3a3a3); --faint:light-dark(#a3a3a3,#737373);
    --line:light-dark(#e5e5e5,#262626); --stone:light-dark(#d4d4d4,#404040);
    --accent:light-dark(#849f5d,#9ab86e); --accent-hover:light-dark(#728b4f,#adcb80);
    --accent-strong:light-dark(#617a3e,#9ab86e); --accent-text:light-dark(#5c7539,#a9c77e);
    --cream:#f5f2ec; --navy:#0e2a55;
    --accent-soft:light-dark(rgba(132,159,93,.08),rgba(154,184,110,.14));
    --accent-line:light-dark(rgba(132,159,93,.45),rgba(154,184,110,.5));
    --danger:light-dark(#b91c1c,#f87171); --on-accent:light-dark(#ffffff,#000000);
    --shadow:0 12px 34px light-dark(rgba(17,24,39,.14),rgba(0,0,0,.55)),0 1px 2px light-dark(rgba(17,24,39,.08),rgba(0,0,0,.4));
    --mono:ui-monospace,SFMono-Regular,Menlo,monospace;
    --sans:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;
    color-scheme:light dark;
    position:relative; display:flex; flex-direction:column; overflow:clip; border:1px solid var(--line); border-radius:10px;
    background:var(--bg); box-shadow:var(--shadow); color:var(--body); text-align:left;
    font:11.5px/1.6 var(--sans);
  }
  :host([data-theme="light"]) .wrap { color-scheme:light; }
  :host([data-theme="dark"]) .wrap { color-scheme:dark; }
  button { font:inherit; color:inherit; cursor:pointer; border:0; background:transparent; }
  button:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
  .head { display:flex; align-items:center; gap:4px; padding:7px 6px 7px 9px; cursor:grab; touch-action:none; }
  .head:active { cursor:grabbing; }
  .titles { flex:1; min-width:0; overflow:hidden; }
  .name { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--ink); font:600 12.5px/1.5 var(--sans); letter-spacing:.01em; }
  .close,.collapse,.color { flex:none; display:flex; align-items:center; justify-content:center; width:20px; height:20px; padding:0; border:0; border-radius:5px; color:var(--muted); font:13px/1 var(--sans); transition:background .15s,color .15s; }
  .color { width:18px; }
  .color::before { content:""; width:8px; height:8px; border-radius:50%; background:var(--section, var(--accent)); box-shadow:0 0 0 1px light-dark(rgba(0,0,0,.1),rgba(255,255,255,.16)); }
  .close:hover,.collapse:hover,.color:hover,.close:focus-visible,.collapse:focus-visible,.color:focus-visible { background:var(--sunken); color:var(--ink); }
  .palette { position:absolute; top:34px; left:7px; z-index:3; display:flex; align-items:center; gap:8px; padding:7px 9px; border:1px solid var(--line); border-radius:8px; background:var(--bg); box-shadow:var(--shadow); }
  .palette[hidden] { display:none!important; }
  .palette button { width:12px; height:12px; padding:0; border-radius:50%; background:var(--dot); box-shadow:inset 0 0 0 1px rgba(0,0,0,.16); transition:transform .12s; }
  .palette button:hover,.palette button:focus-visible { transform:scale(1.2); }
  .palette button[aria-pressed="true"] { box-shadow:0 0 0 1px var(--bg),0 0 0 2px var(--ink); }
  /* Collapsed, the window is just a bookmark in the section's colour: no name, no chrome. */
  .wrap.collapsed { border:0; background:transparent; box-shadow:none; overflow:visible; }
  .wrap.collapsed .head { width:100%; height:100%; padding:0; gap:0; cursor:grab; }
  .wrap.collapsed .titles,
  .wrap.collapsed .close,
  .wrap.collapsed .color,
  .wrap.collapsed .palette,
  .wrap.collapsed .thread,
  .wrap.collapsed .process,
  .wrap.collapsed .note,
  .wrap.collapsed .form,
  .wrap.collapsed .foot,
  .wrap.collapsed .grip { display:none!important; }
  .wrap.collapsed .collapse {
    display:block; width:18px; height:28px; margin:1px; padding:0; border:0;
    border-radius:3px 3px 1px 1px; background:var(--section, var(--accent));
    clip-path:polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%);
    box-shadow:0 2px 6px light-dark(rgba(17,24,39,.18), rgba(0,0,0,.45));
    color:transparent; font-size:0; line-height:0; cursor:grab;
  }
  .wrap.collapsed .collapse:hover { filter:brightness(1.1); }
  .wrap.collapsed .collapse:focus-visible { outline:2px solid var(--section, var(--accent)); outline-offset:2px; }
  /* A page study is not a section ribbon: it is the brand book tile from the extension menu,
     cream with a navy glyph, in both schemes. */
  .wrap.collapsed.study .collapse {
    display:flex; align-items:center; justify-content:center;
    width:100%; height:40px; margin:0; padding:0;
    border:1px solid light-dark(rgba(14,42,85,.14),rgba(0,0,0,.4)); border-radius:10px;
    background:var(--cream); color:var(--navy); clip-path:none;
    box-shadow:0 1px 2px light-dark(rgba(17,24,39,.06),rgba(0,0,0,.38)),0 4px 14px light-dark(rgba(17,24,39,.1),rgba(0,0,0,.42));
    font-size:0; line-height:0; cursor:grab;
    transition:background .15s,border-color .15s,box-shadow .15s;
  }
  .wrap.collapsed.study .collapse::before {
    content:""; flex:none; width:20px; height:20px; background:currentColor;
    -webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 6.5C10 5 7.2 4.5 4.5 5.3v12.4c2.7-.8 5.5-.3 7.5 1.2 2-1.5 4.8-2 7.5-1.2V5.3C16.8 4.5 14 5 12 6.5Z'/%3E%3Cpath d='M12 6.5V19'/%3E%3C/svg%3E") center/contain no-repeat;
    mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 6.5C10 5 7.2 4.5 4.5 5.3v12.4c2.7-.8 5.5-.3 7.5 1.2 2-1.5 4.8-2 7.5-1.2V5.3C16.8 4.5 14 5 12 6.5Z'/%3E%3Cpath d='M12 6.5V19'/%3E%3C/svg%3E") center/contain no-repeat;
  }
  .wrap.collapsed.study .collapse:hover {
    filter:none; background:light-dark(#efeade,#f7f4ee); border-color:light-dark(rgba(14,42,85,.24),rgba(0,0,0,.55));
    box-shadow:0 2px 4px light-dark(rgba(17,24,39,.08),rgba(0,0,0,.42)),0 8px 22px light-dark(rgba(17,24,39,.14),rgba(0,0,0,.5));
  }
  .wrap.collapsed.study .collapse:focus-visible { outline-color:var(--accent); }
  .thread { flex:1 1 auto; min-height:0; display:flex; flex-direction:column; gap:10px; margin-right:14px; padding:9px 0 8px 12px; overflow:auto; scrollbar-width:thin; }
  .thread[hidden],.note[hidden],.copy[hidden] { display:none!important; }
  .msg-user { align-self:flex-end; max-width:86%; padding:6px 10px; border-radius:10px; background:color-mix(in srgb, var(--section, var(--accent)) 12%, transparent); box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--section, var(--accent)) 28%, transparent); color:var(--ink); font:12px/1.55 var(--sans); white-space:pre-wrap; overflow-wrap:anywhere; }
  .msg-assistant { align-self:stretch; color:var(--ink); font:12.5px/1.7 var(--sans); overflow-wrap:anywhere; }
  .msg-assistant[data-kind] { white-space:pre-wrap; font:11.5px/1.6 var(--sans); }
  /* Work in progress has its own bubble between the thread and the composer, never a message. */
  .process {
    display:flex; align-items:center; gap:6px; align-self:flex-start;
    max-width:calc(100% - 26px); margin:0 14px 6px 12px; padding:5px 9px;
    border:1px solid var(--line); border-radius:10px;
    background:var(--sunken); color:var(--muted); font:11.5px/1.6 var(--sans);
  }
  .process[hidden] { display:none!important; }
  .process::before {
    content:""; flex:none; width:5px; height:5px; border-radius:50%;
    background:var(--section, var(--accent)); animation:fg-think 1.2s ease-in-out infinite;
  }
  @keyframes fg-think { 0%,100%{opacity:.35} 50%{opacity:1} }
  @media (prefers-reduced-motion:reduce) {
    .process::before { animation:none; }
  }
  .msg-assistant[data-kind="error"] { color:var(--danger); font-size:10.5px; }
  .msg-assistant.streaming::after {
    content:""; display:inline-block; width:5px; height:11px; margin-left:2px;
    vertical-align:-1px; background:var(--section, var(--accent));
    animation:fg-caret .9s steps(1) infinite;
  }
  @keyframes fg-caret { 0%,49%{opacity:1} 50%,100%{opacity:0} }
  @media (prefers-reduced-motion:reduce) { .msg-assistant.streaming::after { animation:none; } }
  .msg-assistant.markdown h1,.msg-assistant.markdown h2,.msg-assistant.markdown h3,
  .msg-assistant.markdown h4,.msg-assistant.markdown h5,.msg-assistant.markdown h6 {
    font:600 13px/1.45 var(--sans);
  }
  .msg-assistant.markdown p,.msg-assistant.markdown li,
  .msg-assistant.markdown blockquote {
    font:12.5px/1.7 var(--sans);
  }
  .msg-assistant.markdown code { font:10.5px/1.6 var(--mono); }
  .msg-assistant.markdown { cursor:grab; }
  .msg-assistant.markdown a,.msg-assistant.markdown summary { cursor:pointer; }
  .wrap.moving,.wrap.moving * { user-select:none!important; }
  .thought { align-self:stretch; margin-bottom:4px; }
  .thought summary { display:flex; align-items:center; gap:5px; padding:0; color:var(--muted); font:10.5px/1.6 var(--sans); cursor:pointer; list-style:none; }
  .thought summary::-webkit-details-marker { display:none; }
  .thought summary::before { content:"\\25B8"; color:var(--faint); font-size:9px; transition:transform .15s; }
  .thought[open] summary::before { transform:rotate(90deg); }
  .thought-body { margin:3px 0 2px; padding-left:10px; border-left:2px solid var(--line); max-height:170px; overflow:auto; color:var(--muted); font:11.5px/1.65 var(--sans); overflow-wrap:anywhere; scrollbar-width:thin; }
  .thought-body.markdown p,.thought-body.markdown li { font:inherit; }
  /* Three grips mark how the window scales: the whole right edge stretches width, the whole bottom
     edge height, and the corner both at once. Hover draws an accent line along the edge so the full
     length reads as draggable. The thread keeps a gutter on its right so the width grip clears its
     scrollbar. */
  .grip { position:absolute; z-index:2; padding:0; border:0; background:transparent; touch-action:none; opacity:.8; transition:opacity .15s; }
  .grip:hover,.grip:focus-visible,.wrap:hover .grip { opacity:1; }
  .grip-x::after,.grip-y::after { content:""; position:absolute; border-radius:2px; background:var(--accent); opacity:0; transition:opacity .15s; }
  .grip-x::after { top:0; bottom:0; right:2px; width:2px; }
  .grip-y::after { left:0; right:0; bottom:2px; height:2px; }
  .grip-x:hover::after,.grip-x:focus-visible::after,.grip-y:hover::after,.grip-y:focus-visible::after { opacity:.55; }
  .grip-x { top:36px; bottom:26px; right:0; width:10px; cursor:ew-resize; }
  .grip-y { left:0; right:26px; bottom:0; height:10px; cursor:ns-resize; }
  .grip-corner { z-index:3; right:0; bottom:0; width:26px; height:26px; cursor:nwse-resize; }
  .grip-corner::before { content:""; position:absolute; right:5px; bottom:5px; width:13px; height:13px; border-right:2px solid var(--muted); border-bottom:2px solid var(--muted); border-radius:0; background:none; }
  .grip-corner:hover::before,.grip-corner:focus-visible::before { border-color:var(--accent); background:none; }
  .wrap.collapsed .grip { display:none; }
  .note { margin:0; padding:0 12px 6px; color:var(--faint); font:9.5px/1.5 var(--sans); }
  .form { display:flex; align-items:center; gap:6px; margin:0 10px; padding:5px 5px 5px 9px; border:1px solid var(--line); border-radius:10px; background:var(--sunken); transition:border-color .15s,box-shadow .15s; }
  .form:focus-within { border-color:color-mix(in srgb, var(--section, var(--accent)) 55%, transparent); box-shadow:0 0 0 2px color-mix(in srgb, var(--section, var(--accent)) 14%, transparent); }
  .input { flex:1; min-width:0; min-height:32px; max-height:110px; padding:7px 0; border:0; background:transparent; color:var(--ink); font:12px/1.5 var(--sans); resize:none; overflow-y:auto; scrollbar-width:thin; }
  .input::placeholder { color:var(--faint); }
  .input:focus-visible { outline:none; }
  .send { flex:none; display:flex; align-items:center; justify-content:center; width:30px; height:30px; padding:0; border:0; border-radius:50%; background:var(--section, var(--accent)); color:var(--on-accent); font:20px/1 var(--mono); transition:background .15s,color .15s; }
  .send:hover:not(:disabled) { filter:brightness(1.1); }
  .send:disabled { background:var(--sunken); color:var(--faint); cursor:default; }
  .foot { display:flex; align-items:center; gap:4px; padding:5px 28px 9px 10px; }
  .model-pick { position:relative; flex:none; }
  .model-trigger { display:flex; align-items:center; gap:6px; padding:3px 8px 3px 7px; border-radius:6px; color:var(--muted); font:11px/1.5 var(--sans); white-space:nowrap; transition:background .15s,color .15s; }
  .model-trigger::after { content:""; width:4px; height:4px; margin:-2px 1px 0 0; border-right:1px solid currentColor; border-bottom:1px solid currentColor; transform:rotate(45deg); }
  .model-trigger:hover:not(:disabled),.model-trigger[aria-expanded="true"] { background:var(--sunken); color:var(--ink); }
  .model-trigger:disabled { opacity:.5; cursor:default; }
  .model-trigger .model-glyph { width:13px; height:13px; }
  .model-glyph { display:block; flex:none; width:11px; height:11px; fill:currentColor; }
  .model-menu { position:fixed; z-index:9; min-width:184px; max-height:min(320px,70vh); overflow:auto; padding:3px; border:1px solid var(--line); border-radius:8px; background:var(--bg); box-shadow:var(--shadow); }
  .model-menu[hidden] { display:none!important; }
  .model-option { display:flex; align-items:center; gap:6px; width:100%; padding:4px 7px; border-radius:5px; color:var(--body); font:10.5px/1.5 var(--sans); text-align:left; }
  .model-option .model-glyph { width:12px; height:12px; color:var(--faint); }
  .model-option:hover { background:var(--sunken); color:var(--ink); }
  .model-option:focus-visible { background:var(--sunken); color:var(--ink); outline:2px solid var(--accent); outline-offset:-2px; }
  .model-option[aria-selected="true"] { background:var(--accent-soft); color:var(--ink); }
  .model-option[aria-selected="true"] .model-glyph { color:var(--accent); }
  .model-opt-name { flex:1; min-width:0; }
  .usage { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--faint); font:9px/1.5 var(--mono); text-align:right; }
  .copy { flex:none; padding:2px 5px; border-radius:5px; color:var(--muted); font:9.5px/1.5 var(--sans); transition:background .15s,color .15s; }
  .copy:hover { background:var(--sunken); color:var(--ink); }
  @media (max-width:640px) { .head { padding:6px 5px 6px 8px; } .thread { padding:8px 0 2px 10px; } .form { margin:0 8px; } .foot { padding:4px 26px 8px 8px; } }
  ${MARKDOWN_CSS}
`;

/** The chip that offers a conversation after a selection settles; it never mutates the page. */
export const ASK_CSS = `
  :host { all:initial; }
  * { box-sizing:border-box; }
  button {
    --ask-cream:#f5f2ec; --ask-navy:#0e2a55; --ask-accent:light-dark(#849f5d,#9ab86e);
    position:relative; display:flex; align-items:center; justify-content:center;
    width:34px; height:34px; padding:0;
    border:1px solid light-dark(rgba(132,159,93,.45),rgba(154,184,110,.5)); border-radius:999px;
    background:var(--ask-cream); color:var(--ask-navy); cursor:pointer; color-scheme:light dark;
    box-shadow:0 1px 2px light-dark(rgba(17,24,39,.08),rgba(0,0,0,.45)),0 6px 20px light-dark(rgba(17,24,39,.12),rgba(0,0,0,.5));
    transition:border-color .12s,box-shadow .12s,transform .12s;
    animation:fg-ask-in .13s ease-out;
  }
  .ask-mark { flex:none; display:block; width:19px; height:19px; }
  /* The word waits beside the circle so the resting chip stays one small mark. */
  .ask-label {
    position:absolute; left:calc(100% + 6px); top:4px; height:26px;
    display:flex; align-items:center; padding:0 11px 0 10px;
    border:1px solid light-dark(rgba(132,159,93,.45),rgba(154,184,110,.5)); border-radius:999px;
    background:var(--ask-cream); color:var(--ask-navy);
    box-shadow:0 4px 14px light-dark(rgba(17,24,39,.1),rgba(0,0,0,.45));
    font:500 12px/1 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif; white-space:nowrap;
    opacity:0; visibility:hidden; transform:translateX(-4px); pointer-events:none;
    transition:opacity .14s ease,transform .14s ease,visibility .14s,border-color .12s;
  }
  button:hover { border-color:var(--ask-accent); box-shadow:0 2px 4px light-dark(rgba(17,24,39,.1),rgba(0,0,0,.5)),0 9px 26px light-dark(rgba(17,24,39,.16),rgba(0,0,0,.55)); }
  button:hover .ask-label, button:focus-visible .ask-label {
    opacity:1; visibility:visible; transform:none; border-color:var(--ask-accent);
  }
  /* Near the right edge the word opens to the left instead of leaving the viewport. */
  button[data-side="left"] .ask-label {
    left:auto; right:calc(100% + 6px); padding:0 10px 0 11px;
    transform:translateX(4px);
  }
  button[data-side="left"]:hover .ask-label, button[data-side="left"]:focus-visible .ask-label { transform:none; }
  button:active { transform:translateY(.5px); }
  button:focus-visible { outline:2px solid var(--ask-accent); outline-offset:2px; }
  @keyframes fg-ask-in { from { opacity:0; transform:translateY(-3px); } to { opacity:1; transform:none; } }
  @media (prefers-reduced-motion: reduce) {
    button { animation:none; }
    .ask-label { transition:none; }
  }
  :host([data-theme="light"]) button { color-scheme:light; }
  :host([data-theme="dark"]) button { color-scheme:dark; }
`;

/** The card's own stylesheet, layered over the character rules and the shared markdown rules. */
export const COMPANION_CSS = `
    :host { all: initial; } * { box-sizing:border-box; }
    .companion {
      --fg-bg:light-dark(#ffffff,#000000); --fg-sunken:light-dark(#fafafa,#111111);
      --fg-ink:light-dark(#0a0a0a,#f5f5f5); --fg-body:light-dark(#404040,#d4d4d4);
      --fg-muted:light-dark(#737373,#a3a3a3); --fg-faint:light-dark(#a3a3a3,#737373);
      --fg-line:light-dark(#e5e5e5,#262626); --fg-stone:light-dark(#d4d4d4,#404040);
      --fg-accent:#849f5d; --fg-accent-hover:light-dark(#728b4f,#9ab86e);
      --fg-accent-soft:light-dark(rgba(132,159,93,.08),rgba(132,159,93,.14));
      --fg-accent-line:rgba(132,159,93,.45);
      --fg-glass:light-dark(rgba(255,255,255,.95),rgba(0,0,0,.95));
      --fg-danger:light-dark(#b91c1c,#f87171); --fg-on-accent:#ffffff;
      --fg-shadow:0 16px 40px light-dark(rgba(17,24,39,.16),rgba(0,0,0,.55));
      --fg-soft-shadow:0 8px 24px light-dark(rgba(17,24,39,.14),rgba(0,0,0,.5));
      --fg-mono:ui-monospace,SFMono-Regular,Menlo,monospace;
      --fg-sans:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;
      --fg-cute:ui-rounded,'SF Pro Rounded','Arial Rounded MT Bold','Nunito','Quicksand',system-ui,sans-serif;
      color-scheme:light dark; position:fixed; pointer-events:none;
      font:12px/1.5 var(--fg-sans); color:var(--fg-body);
    }
    .companion[data-theme="light"] { color-scheme:light; }
    .companion[data-theme="dark"] { color-scheme:dark; }
    /* Display off hides the character and her own chat, not the inline chat surfaces that live
       outside this wrapper: selections, the Ask chip, and open section windows keep working. */
    .companion[data-hidden="true"] .fg-character,
    .companion[data-hidden="true"] .grip,
    .companion[data-hidden="true"] .say,
    .companion[data-hidden="true"] .process { display:none!important; }
    button { font:inherit; color:inherit; cursor:pointer; border:0; }
    button:focus-visible { outline:2px solid var(--fg-accent); outline-offset:2px; }
    .grip { position:absolute; inset:0; width:100%; height:100%; background:transparent; pointer-events:auto; cursor:grab; touch-action:none; border-radius:12px; }
    .grip:active { cursor:grabbing; } .grip:focus-visible { outline:2px solid var(--fg-accent); outline-offset:3px; }
    .ask-highlight span[hidden] { display:none!important; }
    /* Her reading chat is one speech bubble over her head, never a chat window. Clicking her opens
       an obvious little field; once she answers, the field gives way to her sentence for a few
       seconds before the bubble leaves, so a reply is spoken once and not replayed later. */
    .say {
      position:absolute; bottom:calc(100% + 10px); left:50%;
      transform:translateX(calc(-50% + var(--say-shift, 0px)));
      width:max-content; max-width:min(292px, calc(100vw - 20px));
      pointer-events:auto; transition:opacity .2s ease;
    }
    .say[hidden] { display:none!important; }
    .say[data-leaving="true"] { opacity:0; pointer-events:none; }
    /* During a turn the bubble is only an anchor; the process bubble beside it carries the words. */
    .say[data-mode="process"] { visibility:hidden; }
    /* The ask field and her sentence are one bubble: same fill, hairline, radius and tail. */
    .say[data-mode="reply"],
    .say[data-mode="ask"] {
      display:flex; align-items:center; padding:6px 10px;
      border:1px solid var(--fg-accent-line); border-radius:14px;
      background:var(--fg-bg); box-shadow:var(--fg-soft-shadow);
    }
    .say[data-mode="ask"]:focus-within {
      border-color:var(--fg-accent);
      box-shadow:var(--fg-soft-shadow), 0 0 0 2px var(--fg-accent-soft);
    }
    .say[data-mode="reply"]::after,
    .say[data-mode="ask"]::after {
      content:""; position:absolute; bottom:-5px; left:calc(50% - var(--say-shift, 0px));
      width:9px; height:9px; border-right:1px solid var(--fg-accent-line);
      border-bottom:1px solid var(--fg-accent-line); border-bottom-right-radius:2px;
      background:var(--fg-bg); transform:translateX(-50%) rotate(45deg);
    }
    .companion.below .say { top:calc(100% + 10px); bottom:auto; }
    .companion.below .say[data-mode="reply"]::after,
    .companion.below .say[data-mode="ask"]::after {
      top:-5px; bottom:auto; border:0; border-top:1px solid var(--fg-accent-line);
      border-left:1px solid var(--fg-accent-line); border-radius:0; border-top-left-radius:2px;
    }
    .say-reply {
      display:block; max-width:100%; padding:0; border:0; background:transparent;
      color:var(--fg-ink); text-align:left;
      font:500 13px/1.5 var(--fg-cute);
      white-space:pre-wrap; overflow-wrap:anywhere; cursor:text;
    }
    .say-reply[hidden],.say-form[hidden] { display:none!important; }
    .say-reply[data-kind="error"] { color:var(--fg-danger); }
    /* While she works, a thought bubble floats over her head: three drifting dots with a short
       trail toward her, no words. Her own bubble stays an empty, invisible anchor so opening and
       closing it keeps working. */
    .process {
      position:absolute; bottom:calc(100% + 14px); left:50%;
      transform:translateX(calc(-50% + var(--say-shift, 0px)));
      display:flex; align-items:center; justify-content:center;
      width:44px; height:24px;
      border:1px solid var(--fg-accent-line); border-radius:999px;
      background:var(--fg-bg); box-shadow:var(--fg-soft-shadow);
      pointer-events:none; animation:fg-thought-in .18s ease-out;
    }
    .process[hidden] { display:none!important; }
    .process::before,.process::after {
      content:""; position:absolute; border-radius:50%;
      background:var(--fg-bg); box-shadow:inset 0 0 0 1px var(--fg-accent-line);
    }
    /* The trail stays on her head even when the bubble shifts to fit the viewport. */
    .process::before { left:calc(50% - var(--say-shift, 0px)); bottom:-7px; width:6px; height:6px; margin-left:-13px; }
    .process::after { left:calc(50% - var(--say-shift, 0px)); bottom:-14px; width:4px; height:4px; margin-left:-21px; }
    .process-dots { display:flex; align-items:center; gap:4px; }
    .process-dot {
      width:5px; height:5px; border-radius:50%; background:var(--fg-accent);
      animation:fg-thought-dot 1.15s ease-in-out infinite;
    }
    .process-dot:nth-child(2) { animation-delay:.15s; }
    .process-dot:nth-child(3) { animation-delay:.3s; }
    /* The words are for assistive tech; sighted readers get the dots. */
    .process-text {
      position:absolute; width:1px; height:1px; margin:-1px; padding:0;
      overflow:hidden; clip-path:inset(50%); white-space:nowrap; border:0;
    }
    .companion.below .process { top:calc(100% + 14px); bottom:auto; }
    .companion.below .process::before { bottom:auto; top:-7px; }
    .companion.below .process::after { bottom:auto; top:-14px; }
    @keyframes fg-thought-in {
      from {
        opacity:0;
        transform:translateX(calc(-50% + var(--say-shift, 0px))) translateY(3px) scale(.86);
      }
    }
    @keyframes fg-thought-dot {
      0%,100% { opacity:.35; transform:translateY(0); }
      40% { opacity:1; transform:translateY(-2px); }
    }
    .companion[data-animated="false"] .process,
    .companion[data-animated="false"] .process-dot { animation:none; }
    .companion[data-animated="false"] .process-dot { opacity:1; }
    @media (prefers-reduced-motion:reduce) {
      .process,.process-dot { animation:none; }
      .process-dot { opacity:1; }
    }
    /* The bubble is the field. It grows with the message instead of clipping at one line: Enter
       sends, Shift+Enter starts a new line, and past five lines it scrolls. */
    .say[data-mode="ask"] { padding:6px 8px 6px 12px; border-radius:16px; }
    .say-form { display:flex; align-items:flex-end; gap:6px; width:min(272px, calc(100vw - 40px)); }
    .say-input {
      flex:1 1 auto; width:0; min-width:0; min-height:20px; padding:3px 0; border:0;
      background:transparent; color:var(--fg-ink);
      font:13px/1.45 var(--fg-sans); resize:none; overflow-y:hidden;
    }
    .say-input::placeholder { color:var(--fg-faint); }
    .say-input:focus-visible { outline:none; }
    .say-send {
      flex:none; display:flex; align-items:center; justify-content:center;
      width:26px; height:26px; padding:0; border-radius:999px;
      background:transparent; color:var(--fg-faint);
      transition:color .12s,background .12s,opacity .12s;
    }
    .say-send svg { display:block; width:15px; height:15px; }
    .say-send:disabled { opacity:.4; cursor:default; }
    .say-send:not(:disabled) { color:var(--fg-ink); }
    .say-send:not(:disabled):hover { color:var(--fg-accent-hover); background:var(--fg-accent-soft); }
    /* Bands sit in document coordinates, so the page scrolls them natively with the text. Fixed
       positioning repainted on scroll trailed the compositor by a frame and read as drift. */
    .ask-highlight { position:absolute; top:0; left:0; pointer-events:none; }
    .ask-highlight span { position:absolute; border-radius:3px; background:var(--band-fill,rgba(132,159,93,.16)); box-shadow:inset 0 0 0 1px var(--band-line,rgba(132,159,93,.45)); }
    .ask-highlight span[data-media="true"] { background:var(--band-media,rgba(132,159,93,.1)); box-shadow:inset 0 0 0 2px var(--band-line,rgba(132,159,93,.8)); }
`;
