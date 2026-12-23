/* Game Shelf home page: the account panel. Needs shelf-account.js and window.SHELF_GAMES. */
(function () {
  'use strict';
  var A = window.shelfAccount, GAMES = window.SHELF_GAMES || [];
  var $ = function (id) { return document.getElementById(id); };
  var dlg = $('acct'), btn = $('acctBtn');
  if (!A || !dlg || !btn) return;

  var status = {};                                   // slug -> last sync result
  function el(tagName, cls, text) { var e = document.createElement(tagName); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function say(id, text, bad) { var m = $(id); m.textContent = text || ''; m.classList.toggle('bad', !!bad); }
  function busy(on) { dlg.querySelectorAll('button, input').forEach(function (b) { if (b.id !== 'acctClose') b.disabled = !!on; }); }

  /* ----- what a save says about your progress: only simple values that can be read reliably ----- */
  var FIELDS = ['cash', 'coins', 'money', 'gold', 'crumbs', 'bank', 'level', 'lvl', 'best', 'score', 'deepest', 'bosses', 'badges', 'xp', 'day'];
  function nice(n) { return Math.abs(n) >= 1000 ? Math.round(n).toLocaleString() : String(Math.round(n * 100) / 100); }
  function label(k) { k = k.replace(/^.*[-_.]/, ''); return k.charAt(0).toUpperCase() + k.slice(1); }
  function summarise(data) {
    var bits = [];
    Object.keys(data).sort().forEach(function (k) {
      if (bits.length >= 3) return;
      var v = data[k];
      if (/^-?\d+(\.\d+)?$/.test(v)) { if (/best|level|score/i.test(k)) bits.push(label(k.replace(/-\d+$/, '')) + ' ' + nice(+v)); return; }
      var o = null; try { o = JSON.parse(v); } catch (e) {}
      if (!o || typeof o !== 'object' || Array.isArray(o)) return;
      FIELDS.forEach(function (f) { if (bits.length < 3 && typeof o[f] === 'number' && isFinite(o[f])) bits.push(label(f) + ' ' + nice(o[f])); });
    });
    return bits.join(' · ');
  }

  var WORDS = { same: 'Backed up', pushed: 'Backed up', pulled: 'Restored from account', empty: '', conflict: 'Needs your choice', error: 'Could not sync', off: '' };
  function renderGames() {
    var list = $('acctGames'); list.textContent = '';
    GAMES.forEach(function (g) {
      var row = el('li'), head = el('div', 'g-head');
      var link = el('a', 'g-title', g.title); link.href = g.slug + '/'; head.appendChild(link);
      row.appendChild(head);
      if (g.own) { row.appendChild(el('div', 'g-note', 'Saves to your account inside the game.')); list.appendChild(row); return; }
      if (!g.save.length) { row.appendChild(el('div', 'g-note', 'This game has no saved progress.')); list.appendChild(row); return; }
      var data = A.collect(g.save), has = Object.keys(data).length > 0, st = status[g.slug];
      if (A.state.user && st && WORDS[st]) head.appendChild(el('span', 'g-chip' + (st === 'conflict' || st === 'error' ? ' warn' : ''), WORDS[st] || ''));
      row.appendChild(el('div', 'g-note', has ? (summarise(data) || 'Progress saved on this device') : 'Not played yet on this device'));
      if (st === 'conflict') {
        row.appendChild(el('div', 'g-note', 'Your account and this device have different progress.'));
        var pick = el('div', 'g-pick');
        [['Use account save', 'account'], ["Keep this device's", 'device']].forEach(function (o) {
          var b = el('button', 'btn sm', o[0]); b.type = 'button';
          b.addEventListener('click', function () { busy(true); A.resolve(g.slug, g.save, o[1]).then(function (r) { status[g.slug] = r; }, function () { status[g.slug] = 'error'; }).then(function () { busy(false); renderGames(); }); });
          pick.appendChild(b);
        });
        row.appendChild(pick);
      }
      list.appendChild(row);
    });
  }
  function syncAll() {
    if (!A.state.user) return Promise.resolve();
    say('acctSync', 'Syncing your games…');
    var chain = Promise.resolve();
    GAMES.forEach(function (g) {
      if (g.own || !g.save.length) return;
      chain = chain.then(function () { return A.sync(g.slug, g.save).then(function (r) { status[g.slug] = r; }, function () { status[g.slug] = 'error'; }); });
    });
    return chain.then(function () {
      var n = Object.keys(status).filter(function (k) { return status[k] === 'conflict'; }).length;
      var bad = Object.keys(status).some(function (k) { return status[k] === 'error'; });
      say('acctSync', bad ? 'Some games could not sync. Check your connection and reopen this panel.' : n ? n + (n === 1 ? ' game needs' : ' games need') + ' your choice below.' : 'All your games are backed up to your account.', bad);
      renderGames();
    });
  }

  function render() {
    var u = A.state.user;
    btn.textContent = u ? (A.state.name || 'Account') : 'Sign in';
    $('acctOut').hidden = !!u; $('acctIn').hidden = !u;
    if (u) { $('acctEmail').textContent = u.email || ''; if (document.activeElement !== $('acctName')) $('acctName').value = A.state.name || ''; }
    else { status = {}; say('acctSync', 'Sign in to back up your progress and use it on other devices.'); }
    renderGames();
  }
  A.onChange(render);

  function creds() { return { email: $('acctMail').value.trim(), pw: $('acctPw').value }; }
  function auth(kind) {
    var c = creds();
    if (!c.email || !c.pw) { say('acctMsg', 'Enter your email and password.', true); return; }
    if (kind === 'signUp' && c.pw.length < 6) { say('acctMsg', 'Use a password of at least 6 characters.', true); return; }
    busy(true); say('acctMsg', kind === 'signUp' ? 'Creating your account…' : 'Signing in…');
    A[kind](c.email, c.pw).then(function (r) {
      busy(false);
      if (!r.ok) { say('acctMsg', r.message, true); return; }
      if (r.confirm) { say('acctMsg', 'Check your email for a confirmation link, then sign in here.'); return; }
      $('acctPw').value = ''; say('acctMsg', ''); syncAll();
    });
  }
  $('acctForm').addEventListener('submit', function (e) { e.preventDefault(); auth('signIn'); });
  $('acctCreate').addEventListener('click', function () { auth('signUp'); });
  $('acctNameForm').addEventListener('submit', function (e) {
    e.preventDefault(); busy(true); say('acctNameMsg', 'Saving…');
    A.setName($('acctName').value).then(function (r) { busy(false); say('acctNameMsg', r.ok ? 'Saved. This is your name in the online games.' : r.message, !r.ok); if (r.ok) syncAll(); });
  });
  $('acctSignOut').addEventListener('click', function () { busy(true); A.signOut().then(function () { busy(false); say('acctMsg', 'Signed out. Your progress stays on this device.'); }); });
  $('acctClose').addEventListener('click', function () { dlg.close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  btn.addEventListener('click', function () {
    dlg.showModal(); render();
    A.refresh().then(function () { if (A.state.user) syncAll(); }, function (err) { say('acctMsg', (err && err.message) || 'Could not reach the account service.', true); });
  });

  render();
  if (A.hasToken()) A.refresh().catch(function () {});      // show the name on the button without opening the panel
})();
