/** Hide chrome without pausing, resizing or recreating the rain/audio scene. */
export function shortcutAction(event, hidden) {
  if (event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return null;
  const target = event.target;
  if (target?.isContentEditable || target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return null;
  if (event.key?.toLowerCase() === 'h') return hidden ? 'show' : 'hide';
  if (hidden && (event.key === 'Escape' || event.key === 'Tab')) return 'show';
  return null;
}

// Keep every renderer canvas (including the dynamically created 2D fallback).
// Recurse through canvas wrappers rather than hiding their scene as well.
export function collectUiRoots(root, excluded) {
  const result = [];
  for (const node of root.children) {
    if (node === excluded || node.matches?.('[data-rain-scene]') || ['CANVAS', 'SCRIPT', 'STYLE', 'LINK'].includes(node.tagName)) continue;
    if (node.querySelector('canvas')) result.push(...collectUiRoots(node, excluded));
    else result.push(node);
  }
  return result;
}

export function createImmersiveUi({ doc = document, mount = doc.body } = {}) {
  const button = doc.createElement('button');
  button.type = 'button'; button.className = 'rain-hide-ui';
  button.textContent = 'UIを隠す · H';
  const hint = doc.createElement('small'); hint.textContent = 'タップ / Hで戻る'; button.append(hint);
  button.title = '雨だけ表示。画面をタップ、H、Escキーで戻ります';
  button.setAttribute('aria-keyshortcuts', 'H');
  const status = doc.createElement('div'); status.className = 'rain-ui-status';
  status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  status.tabIndex = -1;
  const style = doc.createElement('style'); style.textContent = `
    .rain-hide-ui{position:relative;vertical-align:middle;margin:6px 0 6px 8px;padding:8px 10px;color:#dce6eb;background:#101b24de;border:1px solid #71828b77;border-radius:4px;font:11px/1.4 system-ui,sans-serif;cursor:pointer}
    .rain-hide-ui small{display:block;margin-top:2px;font-size:9px;color:#a6bac7}
    .rain-hide-ui:focus-visible{outline:2px solid #bceaff;outline-offset:3px}
    [data-rain-ui-hidden],[data-rain-ui-hidden] *{visibility:hidden!important;pointer-events:none!important}
    .rain-ui-status{position:fixed;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;pointer-events:none}
  `;
  doc.head.append(style); mount.append(button); doc.body.append(status);
  let hidden = false, previousFocus = null, saved = [];
  function show() {
    if (!hidden) return;
    hidden = false;
    for (const [node, inert] of saved) { node.removeAttribute('data-rain-ui-hidden'); node.inert = inert; }
    saved = [];
    status.textContent = '操作パネルを表示しました';
    const target = previousFocus?.isConnected && !previousFocus.closest('[hidden], [inert]') ? previousFocus : button;
    target.focus({ preventScroll: true });
  }
  function hide() {
    if (hidden) return;
    previousFocus = doc.activeElement === doc.body ? button : doc.activeElement;
    // Focus first, so no focused element is left inside an inert UI subtree.
    status.textContent = '雨だけ表示中。画面をタップ、H、Escキーで操作パネルに戻ります';
    status.focus({ preventScroll: true });
    saved = collectUiRoots(doc.body, status).map(node => [node, node.inert]);
    for (const [node] of saved) { node.inert = true; node.setAttribute('data-rain-ui-hidden', ''); }
    hidden = true;
  }
  const onKey = event => {
    const action = shortcutAction(event, hidden);
    if (!action) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (action === 'show') show(); else hide();
  };
  // Consume the whole restore gesture: it must not start audio, place rain,
  // navigate, or activate a control under the restored pointer position.
  const swallowPointer = event => {
    if (!hidden) return;
    event.stopImmediatePropagation();
    if (event.type === 'click') { event.preventDefault(); show(); }
  };
  button.addEventListener('click', hide);
  doc.addEventListener('keydown', onKey, true);
  const pointerEvents = ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click'];
  for (const type of pointerEvents) doc.addEventListener(type, swallowPointer, true);
  return { hide, show, get hidden() { return hidden; }, destroy() {
    show(); button.removeEventListener('click', hide); doc.removeEventListener('keydown', onKey, true);
    for (const type of pointerEvents) doc.removeEventListener(type, swallowPointer, true);
    button.remove(); status.remove(); style.remove();
  } };
}
