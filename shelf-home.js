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
  function busy(on) { dlg.querySelectorAll('button, input, select').forEach(function (b) { if (b.id !== 'acctClose') b.disabled = !!on; }); }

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

  /* ----- admin: send coins or unlocks to a player ----- */
  var GIFT_GAMES = GAMES.filter(function (g) { return g.own || (g.gifts && Object.keys(g.gifts).length); }), adminFor = null;
  // Paintfall's gifts, as its own gift function accepts them. value = kind:item; amount = [min, max, default, label].
  var PF = [['money:', 'Give shot points', [1, 1000000, 500, 'Amount']], ['boost:health', 'Boost: full health'],
    ['boost:rapid', 'Boost: rapid fire', [1, 600, 60, 'Seconds']], ['boost:speed', 'Boost: speed', [1, 600, 60, 'Seconds']], ['boost:shield', 'Boost: shield', [1, 600, 60, 'Seconds']]]
    .concat(['marker', 'smg', 'scatter', 'cluster', 'revolver', 'triple', 'mortar'].map(function (g) { return ['gun:' + g, 'Gun: ' + g]; }))
    .concat(['chrome', 'ember', 'prism'].map(function (s) { return ['skin:' + s, 'Skin: ' + s]; }));
  var COINS = [1, 1000000, 500, 'Amount'], SEMI = false, CAP = 1000000;
  function capped(r) { return r && r[3] === 'Amount' ? [r[0], Math.min(r[1], CAP), Math.min(r[2], CAP), r[3]] : r; }   // coin amounts follow the sender's limit
  function pfList() { return SEMI ? PF.filter(function (r) { return /^(money|boost):/.test(r[0]); }) : PF; }
  function giftGame() { return GIFT_GAMES.filter(function (x) { return x.slug === $('giftGame').value; })[0]; }
  function amountRule() {                              // null when the chosen gift takes no amount
    var g = giftGame(), v = $('giftKind').value; if (!g) return null;
    if (g.own) { var row = PF.filter(function (r) { return r[0] === v; })[0]; return capped((row && row[2]) || null); }
    return v === 'coins' ? capped(COINS) : null;
  }
  function showAmount() {
    var r = amountRule(), box = $('giftAmount'); $('giftAmountRow').hidden = !r; if (!r) return;
    $('giftAmountLabel').textContent = r[3]; box.min = r[0]; box.max = r[1]; box.value = r[2];
  }
  function fillGifts() {
    var g = giftGame(), sel = $('giftKind'); sel.textContent = '';
    if (!g) return;
    if (g.own) pfList().forEach(function (r) { var o = el('option', null, r[1]); o.value = r[0]; sel.appendChild(o); });
    else Object.keys(g.gifts).filter(function (k) { return !SEMI || k === 'coins'; }).forEach(function (k) { var o = el('option', null, k === 'coins' ? 'Give ' + g.gifts[k] : 'Unlock ' + g.gifts[k]); o.value = k; sel.appendChild(o); });
    showAmount();
  }
  function checkAdmin() {
    var u = A.state.user, id = u ? u.id : null;
    if (id === adminFor) return;
    adminFor = id; $('acctAdmin').hidden = true;
    if (!u) return;
    A.adminLevel().then(function (lv) {
      if (lv.level === 'none' || adminFor !== id) return;
      SEMI = lv.level === 'semi'; CAP = lv.cap || 1000000;
      $('giftTitle').textContent = SEMI ? 'Helper: send a gift (up to ' + CAP.toLocaleString() + ' coins each)' : 'Admin: send a gift';
      $('giftWhoLabel').textContent = SEMI ? 'Player name' : 'Player name or email';
      var sel = $('giftGame'); sel.textContent = '';
      GIFT_GAMES.filter(function (g) { return !SEMI || g.own || g.gifts.coins; }).forEach(function (g) { var o = el('option', null, g.title); o.value = g.slug; sel.appendChild(o); });
      fillGifts(); $('acctAdmin').hidden = false;
      $('helperBox').hidden = SEMI; if (!SEMI) loadHelpers();
    });
  }
  /* ----- admin: who is a helper ----- */
  function up1(t) { return t.charAt(0).toUpperCase() + t.slice(1) + '.'; }
  function loadHelpers() {
    A.helpers().then(function (rows) {
      var list = $('helperList'); list.textContent = '';
      rows.forEach(function (h) {
        var row = el('li'), head = el('div', 'g-head'), acts = el('div', 'g-pick');
        head.appendChild(el('span', 'g-title', h.name)); head.appendChild(el('span', 'g-chip', 'Up to ' + h.coin_cap.toLocaleString() + ' coins'));
        var rm = el('button', 'btn sm', 'Remove helper'); rm.type = 'button';
        rm.addEventListener('click', function () {
          busy(true);
          A.helperRemove(h.name).then(function (r) { busy(false); say('helperMsg', r.ok ? h.name + ' is no longer a helper.' : up1(r.message), !r.ok); loadHelpers(); });
        });
        acts.appendChild(rm); row.appendChild(head); row.appendChild(acts); list.appendChild(row);
      });
      if (!rows.length) list.appendChild(el('li', 'g-note', 'No helpers yet.'));
    });
  }
  $('helperForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var who = $('helperWho').value.trim(), cap = Math.floor(+$('helperCap').value);
    if (!who) { say('helperMsg', 'Enter a player name.', true); return; }
    if (!(cap >= 1 && cap <= 10000)) { say('helperMsg', 'Enter a coin limit from 1 to 10,000.', true); return; }
    busy(true); say('helperMsg', 'Saving…');
    A.helperSet(who, cap).then(function (r) {
      busy(false); say('helperMsg', r.ok ? who + ' is now a helper, up to ' + cap.toLocaleString() + ' coins a gift.' : up1(r.message), !r.ok);
      if (r.ok) $('helperWho').value = '';
      loadHelpers();
    });
  });
  $('giftGame').addEventListener('change', fillGifts);
  $('giftKind').addEventListener('change', showAmount);
  $('giftForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var who = $('giftWho').value.trim(), kind = $('giftKind').value, g = giftGame(), rule = amountRule(), amount = rule ? Math.floor(+$('giftAmount').value) : 0;
    if (!who) { say('giftMsg', 'Enter a player name or email.', true); return; }
    if (!g) return;
    if (rule && !(amount >= rule[0] && amount <= rule[1])) { say('giftMsg', 'Enter ' + rule[3].toLowerCase() + ' from ' + rule[0].toLocaleString() + ' to ' + rule[1].toLocaleString() + '.', true); return; }
    busy(true); say('giftMsg', 'Sending…');
    var sent = g.own ? A.givePaintfall(who, kind.split(':')[0], kind.split(':')[1], amount) : A.give(who, g.slug, kind, amount);
    sent.then(function (r) {
      busy(false);
      say('giftMsg', r.ok ? 'Sent. ' + who + ' gets it the next time they open the game while signed in.' : r.message.charAt(0).toUpperCase() + r.message.slice(1) + '.', !r.ok);
    });
  });

  /* ----- friends ----- */
  var friends = [], friendsFor = null;
  function ago(t) {
    var m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
    if (m < 3) return 'just now'; if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    var d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago');
  }
  function gameTitle(slug) { var g = GAMES.filter(function (x) { return x.slug === slug; })[0]; return g ? g.title : null; }
  function friendAct(p, okText) {
    busy(true);
    p.then(function (r) { busy(false); say('friendMsg', r.ok ? okText : r.message.charAt(0).toUpperCase() + r.message.slice(1) + '.', !r.ok); loadFriends(); });
  }
  function friendBtn(text, fn, pri) { var b = el('button', 'btn sm' + (pri ? ' pri' : ''), text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function renderFriends() {
    var list = $('friendList'); list.textContent = '';
    var order = { incoming: 0, friend: 1, outgoing: 2 };
    friends.slice().sort(function (a, b) { return order[a.state] - order[b.state] || a.name.localeCompare(b.name); }).forEach(function (f) {
      var row = el('li'), head = el('div', 'g-head'), acts = el('div', 'g-pick');
      head.appendChild(el('span', 'g-title', f.name));
      if (f.state === 'incoming') head.appendChild(el('span', 'g-chip warn', 'Wants to be friends'));
      if (f.state === 'outgoing') head.appendChild(el('span', 'g-chip warn', 'Request sent'));
      row.appendChild(head);
      if (f.state === 'friend') {
        var t = f.last_game && gameTitle(f.last_game);
        var nowT = f.online && f.now_game && gameTitle(f.now_game);
        if (f.online) head.appendChild(el('span', 'g-chip', nowT ? 'Playing now' : 'Online'));
        if (nowT) { t = nowT; f = Object.assign({}, f, { last_game: f.now_game, last_at: null }); }
        var note = el('div', 'g-note', nowT ? 'Playing ' : t ? 'Last played ' : 'No saved games yet.');
        if (t) { var a = el('a', 'g-title', t); a.href = f.last_game + '/'; note.appendChild(a); if (f.last_at) note.appendChild(document.createTextNode(' · ' + ago(f.last_at))); }
        row.appendChild(note);
        acts.appendChild(friendBtn('Remove', function () { friendAct(A.friendRemove(f.id), 'Removed ' + f.name + '.'); }));
      } else if (f.state === 'incoming') {
        acts.appendChild(friendBtn('Accept', function () { friendAct(A.friendRespond(f.id, true), 'You and ' + f.name + ' are now friends.'); }, true));
        acts.appendChild(friendBtn('Decline', function () { friendAct(A.friendRespond(f.id, false), 'Request declined.'); }));
      } else {
        acts.appendChild(friendBtn('Cancel', function () { friendAct(A.friendRemove(f.id), 'Request cancelled.'); }));
      }
      row.appendChild(acts); list.appendChild(row);
    });
    if (!friends.length) list.appendChild(el('li', 'g-note', 'No friends yet. Ask a friend for their display name and add them here.'));
    btnLabel();
  }
  function btnLabel() {
    var u = A.state.user, n = friends.filter(function (f) { return f.state === 'incoming'; }).length;
    btn.textContent = u ? (A.state.name || 'Account') + (n ? ' · ' + n + ' new' : '') : 'Sign in';
  }
  function loadFriends() {
    var u = A.state.user;
    if (!u) { friends = []; friendsFor = null; return; }
    friendsFor = u.id;
    A.ping('').then(A.friends).then(function (rows) { if (friendsFor === u.id) { friends = rows; renderFriends(); } });
  }
  $('friendForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var who = $('friendWho').value.trim();
    if (!who) { say('friendMsg', 'Enter your friend\'s display name.', true); return; }
    if (!A.state.name) { say('friendMsg', 'Choose a display name first, so friends can find you.', true); return; }
    busy(true); say('friendMsg', 'Sending…');
    A.friendAdd(who).then(function (r) {
      busy(false);
      var T = { sent: 'Request sent to ' + who + '.', accepted: 'You and ' + who + ' are now friends.', already: 'You are already friends with ' + who + '.', pending: 'You have already asked ' + who + '.' };
      say('friendMsg', r.ok ? T[r.result] || 'Done.' : r.message.charAt(0).toUpperCase() + r.message.slice(1) + '.', !r.ok);
      if (r.ok) $('friendWho').value = '';
      loadFriends();
    });
  });

  function render() {
    checkAdmin();
    var u = A.state.user;
    if (!u) friends = [];
    btnLabel();
    $('acctOut').hidden = !!u; $('acctIn').hidden = !u; $('acctFriends').hidden = !u;
    if (u && friendsFor !== u.id) loadFriends(); else if (u) renderFriends();
    if (!u) friendsFor = null;
    if (u) { var ln = A.loginName(u.email); $('acctEmail').textContent = ln ? 'Signed in as ' + ln : (u.email || ''); if (document.activeElement !== $('acctName')) $('acctName').value = A.state.name || ''; }
    else { status = {}; say('acctSync', 'Sign in to back up your progress and use it on other devices.'); }
    renderGames();
  }
  A.onChange(render);

  function creds() { return { email: $('acctMail').value.trim(), pw: $('acctPw').value }; }
  function auth(kind) {
    var c = creds();
    if (!c.email || !c.pw) { say('acctMsg', 'Enter your username and password.', true); return; }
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
    dlg.showModal(); say('friendMsg', ''); render();
    A.refresh().then(function () { if (A.state.user) { syncAll(); loadFriends(); } }, function (err) { say('acctMsg', (err && err.message) || 'Could not reach the account service.', true); });
  });

  setInterval(function () { if (A.state.user && document.visibilityState === 'visible') loadFriends(); }, 30000);
  render();
  if (A.hasToken()) A.refresh().catch(function () {});      // show the name on the button without opening the panel
})();
