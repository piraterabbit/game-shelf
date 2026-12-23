/* Game Shelf: on-screen controls for games that only listen to a keyboard and mouse.
   The build adds this to a game whose games.json entry has "touch", as
     <script src="../shelf-touch.js" data-touch='{...}'></script>
   Nothing is drawn until the page sees a touch, so desktop players never see it.

   data-touch:
     show     CSS selector; the controls show only while it matches a visible element (omit: always)
     stick    {up,down,left,right}: key codes for a thumb stick, bottom left
     pad      [{label, code}]: hold buttons, bottom left (used when there is no stick)
     buttons  [{label, code | click:true, toggle, big, when}]: bottom right. click fires the game's mouse click.
     top      [{label, code, when}]: small buttons, top centre. "when" is a selector that must match for the button to show.
     look     true: dragging on the game's canvas turns the view, by sending the mouse moves the game expects       */
(function () {
  'use strict';
  var tag = document.currentScript, cfg = {};
  try { cfg = JSON.parse((tag && tag.dataset.touch) || '{}') || {}; } catch (e) { return; }
  var started = false, root = null, held = {}, toggles = [];

  function keyOf(code) {
    if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
    if (/^Digit\d$/.test(code)) return code.slice(5);
    return { Space: ' ', ShiftLeft: 'Shift', Period: '.', Comma: ',' }[code] || code;
  }
  function key(type, code) {
    if (type === 'keydown' ? held[code] : !held[code]) return;
    held[code] = type === 'keydown';
    window.dispatchEvent(new KeyboardEvent(type, { code: code, key: keyOf(code), bubbles: true, cancelable: true }));
  }
  function releaseAll() { Object.keys(held).forEach(function (c) { key('keyup', c); }); toggles.forEach(function (t) { t(false); }); }
  function mouse(type, target, x, y, mx, my, buttons) {
    var e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: buttons, movementX: mx, movementY: my });
    if (e.movementX !== mx) { try { Object.defineProperty(e, 'movementX', { value: mx }); Object.defineProperty(e, 'movementY', { value: my }); } catch (x2) {} }
    target.dispatchEvent(e);
  }
  function canvas() { var all = document.querySelectorAll('canvas'), best = null; all.forEach(function (c) { if (!best || c.width * c.height > best.width * best.height) best = c; }); return best; }
  function seen(sel) { if (!sel) return true; var e = null; try { e = document.querySelector(sel); } catch (x) {} return !!e && e.getClientRects().length > 0; }

  function mk(cls, text) { var e = document.createElement('div'); e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(b, cls) {
    var e = mk('st-b ' + cls + (b.big ? ' st-big' : ''), b.label), on = false;
    e.setAttribute('role', 'button'); e.setAttribute('aria-label', b.label);
    function set(v) { on = v; e.classList.toggle('st-on', v); if (b.code) key(v ? 'keydown' : 'keyup', b.code); }
    if (b.toggle) toggles.push(function (v) { if (on !== v) set(v); });
    e.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); try { e.setPointerCapture(ev.pointerId); } catch (x) {}
      if (b.click) { var c = canvas(); if (c) { var r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; mouse('mousedown', c, x, y, 0, 0, 1); mouse('mouseup', c, x, y, 0, 0, 0); } e.classList.add('st-on'); return; }
      set(b.toggle ? !on : true);
    });
    function up() { if (b.click) { e.classList.remove('st-on'); return; } if (!b.toggle) set(false); }
    e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up);
    e._when = b.when || '';
    return e;
  }
  function stick(s) {
    var base = mk('st-stick'), nub = mk('st-nub'), id = null;
    base.appendChild(nub);
    function move(ev) {
      var r = base.getBoundingClientRect(), dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height / 2), max = r.width / 2;
      var d = Math.hypot(dx, dy) || 1, k = Math.min(1, max / d); dx *= k; dy *= k;
      nub.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      var t = max * 0.32;
      key(dx < -t ? 'keydown' : 'keyup', s.left); key(dx > t ? 'keydown' : 'keyup', s.right);
      key(dy < -t ? 'keydown' : 'keyup', s.up); key(dy > t ? 'keydown' : 'keyup', s.down);
    }
    function end(ev) { if (ev.pointerId !== id) return; id = null; nub.style.transform = ''; [s.left, s.right, s.up, s.down].forEach(function (c) { key('keyup', c); }); }
    base.addEventListener('pointerdown', function (ev) { ev.preventDefault(); id = ev.pointerId; try { base.setPointerCapture(id); } catch (x) {} move(ev); });
    base.addEventListener('pointermove', function (ev) { if (ev.pointerId === id) move(ev); });
    base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
    return base;
  }

  /* Drag on the canvas to look: the game hears a held left button and mouse moves; a short tap is a click. */
  function look() {
    var id = null, last = null, c = null;
    function find(list) { for (var i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i]; return null; }
    document.addEventListener('touchstart', function (ev) {
      if (ev.target.tagName !== 'CANVAS' || !seen(cfg.show)) return;
      ev.preventDefault();                                   // no browser-made mouse events: the ones below replace them
      if (id !== null) return;
      var t = ev.changedTouches[0]; id = t.identifier; c = ev.target; last = { x: t.clientX, y: t.clientY };
      mouse('mousedown', c, last.x, last.y, 0, 0, 1);
    }, { passive: false, capture: true });
    document.addEventListener('touchmove', function (ev) {
      var t = id === null ? null : find(ev.changedTouches); if (!t) return;
      ev.preventDefault();
      mouse('mousemove', c, t.clientX, t.clientY, Math.round((t.clientX - last.x) * 1.6), Math.round((t.clientY - last.y) * 1.6), 1);
      last = { x: t.clientX, y: t.clientY };
    }, { passive: false, capture: true });
    function end(ev) { var t = id === null ? null : find(ev.changedTouches); if (!t) return; id = null; mouse('mouseup', c, t.clientX, t.clientY, 0, 0, 0); }
    document.addEventListener('touchend', end, true); document.addEventListener('touchcancel', end, true);
  }

  function build() {
    var css = document.createElement('style');
    css.textContent =
      '.st-root{position:fixed;inset:0;z-index:2147483000;pointer-events:none;font:700 13px/1 system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
      '.st-root[hidden]{display:none}' +
      (cfg.look ? 'canvas{touch-action:none}' : '') +
      '.st-l,.st-r,.st-t{position:absolute;display:flex;gap:10px;pointer-events:none}' +
      '.st-l{left:calc(14px + env(safe-area-inset-left));bottom:calc(18px + env(safe-area-inset-bottom));align-items:flex-end}' +
      '.st-r{right:calc(14px + env(safe-area-inset-right));bottom:calc(18px + env(safe-area-inset-bottom));flex-wrap:wrap-reverse;justify-content:flex-end;align-items:flex-end;max-width:min(46vw,230px)}' +
      '.st-t{left:50%;top:calc(8px + env(safe-area-inset-top));transform:translateX(-50%)}' +
      '.st-b{pointer-events:auto;touch-action:none;display:grid;place-items:center;width:62px;height:62px;border-radius:50%;background:rgba(18,18,26,.55);color:#fff;border:2px solid rgba(255,255,255,.55);letter-spacing:.03em;text-align:center}' +
      '.st-b.st-big{width:78px;height:78px;font-size:15px}' +
      '.st-b.st-pad{width:70px;height:70px;font-size:24px}' +
      '.st-b.st-top{width:auto;height:34px;padding:0 14px;border-radius:17px;font-size:12px}' +
      '.st-b.st-on{background:rgba(255,159,28,.85);color:#1a1200;border-color:#fff}' +
      '.st-b[hidden]{display:none}' +
      '.st-stick{pointer-events:auto;touch-action:none;width:118px;height:118px;border-radius:50%;background:rgba(18,18,26,.4);border:2px solid rgba(255,255,255,.45);display:grid;place-items:center}' +
      '.st-nub{width:50px;height:50px;border-radius:50%;background:rgba(255,255,255,.75)}';
    document.head.appendChild(css);
    root = mk('st-root'); root.hidden = true;
    var l = mk('st-l'), r = mk('st-r'), t = mk('st-t');
    if (cfg.stick) l.appendChild(stick(cfg.stick));
    (cfg.pad || []).forEach(function (b) { l.appendChild(button(b, 'st-pad')); });
    (cfg.buttons || []).forEach(function (b) { r.appendChild(button(b, '')); });
    (cfg.top || []).forEach(function (b) { t.appendChild(button(b, 'st-top')); });
    root.appendChild(l); root.appendChild(r); root.appendChild(t);
    document.body.appendChild(root);
    root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    if (cfg.look) look();
    setInterval(function () {
      var show = seen(cfg.show);
      if (root.hidden === show) { root.hidden = !show; if (!show) releaseAll(); }
      root.querySelectorAll('.st-b').forEach(function (b) { if (b._when) b.hidden = !seen(b._when); });
    }, 200);
    window.addEventListener('blur', releaseAll);
    document.documentElement.classList.add('shelf-touch');
  }
  function start() { if (started || !document.body) return; started = true; build(); }
  window.addEventListener('touchstart', start, { passive: true, capture: true });
  if (window.matchMedia && matchMedia('(hover:none) and (pointer:coarse)').matches) {
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }
})();
