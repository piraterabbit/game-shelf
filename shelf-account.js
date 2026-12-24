/* Game Shelf accounts.
   One email-and-password account (the same one Paintfall uses) for the whole shelf, kept in Supabase Auth.
   - Sign-in state is shared by every page, because all games live on one origin.
   - Each game's saved progress (its localStorage keys) is backed up to the account in the shelf_saves table
     and restored on other devices. When a device and the account hold different progress, the player is asked
     which to keep; nothing is overwritten silently.
   - The account's display name becomes the player name in the online games.
   On a game page:  <script src="../shelf-account.js" data-game="slug" data-save="key,prefix*"></script>
   On the home page: <script src="shelf-account.js"></script>, then use window.shelfAccount.                      */
(function () {
  'use strict';
  var CFG = {
    url: 'https://fxexfdvvajpkwmwttlti.supabase.co',
    key: 'sb_publishable_PFlAlY8b0oudCapnwXR7zQ_3X4MoWjv',
    lib: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js',
    tokenKey: 'sb-fxexfdvvajpkwmwttlti-auth-token',     // supabase-js default, shared with Paintfall
    profileKey: 'shelf-profile',                         // {id, name, email} cache other shelf scripts can read
    nameKeys: ['gcName', 'udderchaos.name', 'primordial_name'],
    pushEveryMs: 20000,
    maxBytes: 350000
  };
  var tag = document.currentScript;
  var GAME = (tag && tag.dataset.game) || '';
  var PATTERNS = ((tag && tag.dataset.save) || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  var GRANTS = {};                                       // this game's gift rules: {coins: {key, path, label}, unlock: {key, path, type, ids, label}}
  try { GRANTS = JSON.parse((tag && tag.dataset.grants) || '{}') || {}; } catch (e) { GRANTS = {}; }

  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} },
    keys: function () { var out = []; try { for (var i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); } catch (e) {} return out; }
  };
  function readJSON(k) { try { return JSON.parse(ls.get(k) || 'null'); } catch (e) { return null; } }
  function hasToken() { return !!ls.get(CFG.tokenKey); }

  /* ---------- library and client ---------- */
  var clientPromise = null;
  function domReady() { return new Promise(function (r) { if (document.readyState !== 'loading') r(); else document.addEventListener('DOMContentLoaded', r, { once: true }); }); }
  function loadLib() {
    return domReady().then(function () {                 // a page may bring its own copy; wait for it instead of loading a second one
      if (window.supabase && window.supabase.createClient) return;
      return new Promise(function (resolve, reject) {
        var s = document.createElement('script'); s.src = CFG.lib; s.async = true;
        s.onload = function () { window.supabase && window.supabase.createClient ? resolve() : reject(new Error('account library missing')); };
        s.onerror = function () { reject(new Error('Could not load the account library. Check your connection.')); };
        document.head.appendChild(s);
      });
    });
  }
  function getClient() {
    if (!clientPromise) clientPromise = loadLib().then(function () {
      return window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    });
    clientPromise.catch(function () { clientPromise = null; });
    return clientPromise;
  }

  /* ---------- profile ---------- */
  var state = { user: null, name: '' }, listeners = [];
  function emit() { listeners.forEach(function (fn) { try { fn(state); } catch (e) {} }); }
  function cleanName(n) { return String(n == null ? '' : n).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16); }
  function seedNames(name, previous) {                    // fill in a game's name box unless the player chose their own
    if (!name) return;
    CFG.nameKeys.forEach(function (k) { var cur = ls.get(k); if (!cur || (previous && cur === previous)) ls.set(k, name); });
  }
  function cacheProfile() {
    var prev = readJSON(CFG.profileKey);
    if (!state.user) { ls.del(CFG.profileKey); return; }
    ls.set(CFG.profileKey, JSON.stringify({ id: state.user.id, name: state.name, email: state.user.email || '' }));
    seedNames(state.name, prev && prev.id === state.user.id ? prev.name : '');
  }
  function refresh() {
    return getClient().then(function (c) {
      return c.auth.getSession().then(function (r) {
        var u = r && r.data && r.data.session ? r.data.session.user : null;
        state.user = u; state.name = '';
        if (!u) { cacheProfile(); emit(); return state; }
        return c.rpc('my_name').then(function (n) { state.name = cleanName(n && n.data); cacheProfile(); emit(); return state; },
                                     function () { cacheProfile(); emit(); return state; });
      });
    });
  }
  var USER_DOMAIN = '@users.gameshelf.invalid';
  function loginMail(who) { who = String(who || '').trim(); return who.indexOf('@') >= 0 ? who : who.toLowerCase() + USER_DOMAIN; }
  function loginName(email) { email = String(email || ''); return email.slice(-USER_DOMAIN.length) === USER_DOMAIN ? email.slice(0, -USER_DOMAIN.length) : ''; }
  function fail(error) { return { ok: false, message: (error && error.message) || 'Something went wrong.' }; }

  /* ---------- saves ---------- */
  function matcher(patterns) {
    var exact = {}, prefixes = [];
    patterns.forEach(function (p) { if (p.slice(-1) === '*') prefixes.push(p.slice(0, -1)); else exact[p] = 1; });
    return function (k) { if (typeof k !== 'string' || k.indexOf('shelf-') === 0 || k.indexOf('sb-') === 0) return false; if (exact[k]) return true; for (var i = 0; i < prefixes.length; i++) if (prefixes[i] && k.indexOf(prefixes[i]) === 0) return true; return false; };
  }
  function collect(patterns) {
    var m = matcher(patterns), out = {};
    ls.keys().forEach(function (k) { if (m(k)) { var v = ls.get(k); if (typeof v === 'string') out[k] = v; } });
    return out;
  }
  function stable(obj) { return JSON.stringify(Object.keys(obj).sort().map(function (k) { return [k, obj[k]]; })); }
  function hash(obj) { var s = stable(obj), h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return s.length + ':' + (h >>> 0).toString(36); }
  function isEmpty(obj) { return Object.keys(obj).length === 0; }
  // A device that holds nothing but a filled-in player name has no progress of its own to protect.
  function nameOnly(obj) { return Object.keys(obj).every(function (k) { return CFG.nameKeys.indexOf(k) >= 0; }); }
  function metaKey(game) { return 'shelf-sync:' + game; }
  function writeMeta(game, t, h) { ls.set(metaKey(game), JSON.stringify({ u: state.user.id, t: t, h: h })); }
  function cleanRemote(data, patterns) {
    var m = matcher(patterns), out = {};
    if (data && typeof data === 'object') Object.keys(data).forEach(function (k) { if (m(k) && typeof data[k] === 'string') out[k] = data[k]; });
    return out;
  }
  function fetchRow(c, game) {
    return c.from('shelf_saves').select('data,updated_at').eq('user_id', state.user.id).eq('game', game).maybeSingle()
      .then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function push(c, game, patterns) {
    var local = collect(patterns);
    if (stable(local).length > CFG.maxBytes) return Promise.reject(new Error('This save is too large to back up.'));
    return c.from('shelf_saves').upsert({ user_id: state.user.id, game: game, data: local }, { onConflict: 'user_id,game' }).select('updated_at').single()
      .then(function (r) { if (r.error) throw r.error; writeMeta(game, r.data.updated_at, hash(local)); return 'pushed'; });
  }
  function pull(game, patterns, row) {
    var remote = cleanRemote(row.data, patterns), m = matcher(patterns);
    ls.keys().forEach(function (k) { if (m(k) && !(k in remote)) ls.del(k); });
    Object.keys(remote).forEach(function (k) { ls.set(k, remote[k]); });
    writeMeta(game, row.updated_at, hash(collect(patterns)));
    return 'pulled';
  }
  // Decide what to do for one game. Returns 'empty' | 'same' | 'pushed' | 'pulled' | 'conflict'.
  function sync(game, patterns) {
    if (!state.user || !patterns.length) return Promise.resolve('off');
    return getClient().then(function (c) {
      return fetchRow(c, game).then(function (row) {
        var local = collect(patterns), lh = hash(local), meta = readJSON(metaKey(game));
        if (meta && meta.u !== state.user.id) meta = null;               // this device last synced as someone else
        if (!row) return isEmpty(local) ? 'empty' : push(c, game, patterns);
        var remote = cleanRemote(row.data, patterns);
        if (hash(remote) === lh) { writeMeta(game, row.updated_at, lh); return 'same'; }
        if (isEmpty(local) || (!meta && nameOnly(local))) return pull(game, patterns, row);
        if (!meta) return 'conflict';
        var localChanged = meta.h !== lh, remoteChanged = meta.t !== row.updated_at;
        if (remoteChanged && !localChanged) return pull(game, patterns, row);
        if (localChanged && !remoteChanged) return push(c, game, patterns);
        return 'conflict';
      });
    });
  }
  function resolve(game, patterns, keep) {                 // keep: 'account' or 'device'
    return getClient().then(function (c) {
      if (keep === 'device') return push(c, game, patterns);
      return fetchRow(c, game).then(function (row) { return row ? pull(game, patterns, row) : 'empty'; });
    });
  }
  function pushIfChanged(game, patterns) {
    if (!state.user) return Promise.resolve('off');
    var meta = readJSON(metaKey(game)), local = collect(patterns);
    if (meta && meta.u === state.user.id && meta.h === hash(local)) return Promise.resolve('same');
    if (!meta && isEmpty(local)) return Promise.resolve('empty');
    return getClient().then(function (c) { return push(c, game, patterns); });
  }

  /* ---------- public interface ---------- */
  var api = window.shelfAccount = {
    hasToken: hasToken,
    state: state,
    onChange: function (fn) { listeners.push(fn); },
    refresh: refresh,
    /* "who" is a username, or the email of an older account. A username account is stored under a made-up address. */
    signIn: function (who, password) {
      return getClient().then(function (c) { return c.auth.signInWithPassword({ email: loginMail(who), password: password }); })
        .then(function (r) {
          if (r.error) return fail(/invalid login/i.test(r.error.message || '') ? { message: 'Wrong username or password.' } : r.error);
          return refresh().then(function () { return { ok: true }; });
        }, fail);
    },
    signUp: function (email, password) {
      if (email.indexOf('@') < 0) {
        var name = email.trim();
        return getClient().then(function (c) { return c.rpc('shelf_sign_up', { p_username: name, p_password: password }); }).then(function (r) {
          if (r.error) return fail(r.error);
          var why = { invalid: 'Usernames are 3 to 16 letters, numbers, _ or -.', weak: 'Use a password of at least 6 characters.', taken: 'That username is taken.', slow: 'Too many new accounts just now. Try again in a little while.' }[r.data];
          if (r.data !== 'ok') return { ok: false, message: why || 'Could not create the account.' };
          return api.signIn(name, password);
        }, fail);
      }
      return getClient().then(function (c) { return c.auth.signUp({ email: email, password: password }); })
        .then(function (r) {
          if (r.error) return fail(r.error);
          if (!r.data || !r.data.session) return { ok: true, confirm: true };   // email confirmation is switched on
          return refresh().then(function () { return { ok: true }; });
        }, fail);
    },
    signOut: function () {
      return getClient().then(function (c) { return c.auth.signOut(); }).then(function () { state.user = null; state.name = ''; cacheProfile(); emit(); return { ok: true }; }, fail);
    },
    setName: function (name) {
      var n = cleanName(name);
      return getClient().then(function (c) { return c.rpc('set_name', { p_name: n }); }).then(function (r) {
        if (r.error) return fail(r.error);
        if (r.data === 'taken') return { ok: false, message: 'That name is taken.' };
        if (r.data !== 'ok') return { ok: false, message: 'Names are 1 to 16 characters, with no @.' };
        state.name = n; cacheProfile(); emit(); return { ok: true };
      }, fail);
    },
    isAdmin: function () {
      if (!state.user) return Promise.resolve(false);
      return getClient().then(function (c) { return c.rpc('is_admin'); }).then(function (r) { return !r.error && r.data === true; }, function () { return false; });
    },
    adminLevel: function () {                            // {level: 'admin' | 'semi' | 'none', cap: most coins per gift}
      var none = { level: 'none', cap: 0 };
      if (!state.user) return Promise.resolve(none);
      return getClient().then(function (c) { return c.rpc('shelf_admin_level'); }).then(function (r) { return (!r.error && r.data && r.data.level) ? r.data : none; }, function () { return none; });
    },
    helpers: function () {                               // full admins only
      return getClient().then(function (c) { return c.rpc('shelf_helpers_list'); }).then(function (r) { return r.error ? [] : (r.data || []); }, function () { return []; });
    },
    helperSet: function (player, cap) {
      return getClient().then(function (c) { return c.rpc('shelf_helper_set', { p_player: player, p_cap: cap }); })
        .then(function (r) { return r.error ? fail(r.error) : { ok: true }; }, fail);
    },
    helperRemove: function (player) {
      return getClient().then(function (c) { return c.rpc('shelf_helper_remove', { p_player: player }); })
        .then(function (r) { return r.error ? fail(r.error) : { ok: true }; }, fail);
    },
    give: function (player, game, kind, amount) {
      return getClient().then(function (c) { return c.rpc('shelf_admin_give', { p_player: player, p_game: game, p_kind: kind, p_amount: amount || 0 }); })
        .then(function (r) { return r.error ? fail(r.error) : { ok: true }; }, fail);
    },
    friends: function () {
      if (!state.user) return Promise.resolve([]);
      return getClient().then(function (c) { return c.rpc('shelf_friends_list'); }).then(function (r) { return r.error ? [] : (r.data || []); }, function () { return []; });
    },
    ping: function (game) {                              // tells friends where you are; best effort
      if (!state.user) return Promise.resolve();
      return getClient().then(function (c) { return c.rpc('shelf_ping', { p_game: game || '' }); }).then(function () {}, function () {});
    },
    friendAdd: function (name) {
      return getClient().then(function (c) { return c.rpc('shelf_friend_request', { p_name: name }); })
        .then(function (r) { return r.error ? fail(r.error) : { ok: true, result: r.data }; }, fail);
    },
    friendRespond: function (id, accept) {
      return getClient().then(function (c) { return c.rpc('shelf_friend_respond', { p_id: id, p_accept: !!accept }); })
        .then(function (r) { return r.error ? fail(r.error) : { ok: true }; }, fail);
    },
    friendRemove: function (id) {
      return getClient().then(function (c) { return c.rpc('shelf_friend_remove', { p_id: id }); })
        .then(function (r) { return r.error ? fail(r.error) : { ok: true }; }, fail);
    },
    givePaintfall: function (player, kind, item, amount) {   // Paintfall's own gift function; collected inside Paintfall
      return getClient().then(function (c) { return c.rpc('admin_give', { p_player: player, p_kind: kind, p_item: item || '', p_amount: amount || 0 }); })
        .then(function (r) { return r.error ? fail(r.error) : { ok: true }; }, fail);
    },
    loginName: loginName, collect: collect, sync: sync, resolve: resolve
  };

  /* ---------- on a game page ---------- */
  if (!GAME) return;

  /* Friends tab: a small tab on the right edge, shown only to a signed-in player who has friends or requests. */
  (function () {
    var TITLE = (tag && tag.dataset.title) || 'this game', titles = null, box = null, open = false, rows = [];
    function mk(t, css, text) { var e = document.createElement(t); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
    function where(f) {
      if (!f.online) return { text: 'Offline', on: false };
      if (f.now_game === GAME) return { text: 'Playing ' + TITLE + ' now', on: true };
      if (f.now_game && titles && titles[f.now_game]) return { text: 'Playing ' + titles[f.now_game], on: true, href: '../' + f.now_game + '/' };
      return { text: 'Online', on: true };
    }
    function draw() {
      var friends = rows.filter(function (f) { return f.state === 'friend'; }), asks = rows.filter(function (f) { return f.state === 'incoming'; }).length;
      if (!friends.length && !asks) { if (box) box.style.display = 'none'; return; }
      if (!box) {
        box = mk('div', 'position:fixed;right:0;top:38%;text-align:right;z-index:2147483646;font:600 13px/1.35 system-ui,sans-serif;color:#f6ecd9;max-width:min(250px,80vw)');
        box.setAttribute('data-shelf-friends', '');
        (document.body || document.documentElement).appendChild(box);
      }
      box.style.display = ''; box.textContent = '';
      var here = friends.filter(function (f) { return f.online && f.now_game === GAME; }).length, on = friends.filter(function (f) { return f.online; }).length;
      var tab = mk('button', 'display:block;margin-left:auto;font:inherit;color:inherit;cursor:pointer;background:#12121a;border:1px solid #ff9f1c;border-right:0;border-radius:10px 0 0 10px;padding:7px 10px;opacity:' + (open ? 1 : .82),
        'Friends · ' + (here ? here + ' here' : on + ' online') + (asks ? ' · ' + asks + ' new' : ''));
      tab.type = 'button'; tab.setAttribute('aria-expanded', open ? 'true' : 'false');
      tab.addEventListener('click', function () { open = !open; tab.blur(); draw(); });      // blur: the game keeps the keyboard
      box.appendChild(tab);
      if (!open) return;
      var list = mk('div', 'margin-top:4px;background:#12121a;border:1px solid #ff9f1c;border-right:0;border-radius:10px 0 0 10px;padding:8px 10px;display:grid;gap:7px;max-height:44vh;overflow:auto;font-weight:500;text-align:left');
      friends.sort(function (a, b) { return (b.online - a.online) || a.name.localeCompare(b.name); }).forEach(function (f) {
        var w = where(f), row = mk('div'), dot = mk('span', 'display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:' + (w.on ? '#7bd63a' : '#5a5a66'));
        var name = mk('div', 'font-weight:700;overflow-wrap:anywhere'); name.appendChild(dot); name.appendChild(document.createTextNode(f.name));
        var sub = w.href ? mk('a', 'color:#ffb54a;font-size:12px', w.text + ' ›') : mk('div', 'color:#b9b3a6;font-size:12px', w.text);
        if (w.href) { sub.href = w.href; sub.style.display = 'block'; }
        row.appendChild(name); row.appendChild(sub); list.appendChild(row);
      });
      if (asks) { var a = mk('a', 'color:#ffb54a;font-size:12px', asks + (asks === 1 ? ' friend request' : ' friend requests') + ': answer on the main page ›'); a.href = '../'; list.appendChild(a); }
      box.appendChild(list);
    }
    function poll() {
      if (!state.user || document.visibilityState === 'hidden') return;
      api.ping(GAME).then(api.friends).then(function (r) { rows = r; draw(); });
    }
    function start() {
      if (!state.user) return;
      fetch('../games.json').then(function (r) { return r.json(); }).then(function (g) { titles = {}; g.forEach(function (x) { titles[x.slug] = x.title; }); draw(); }).catch(function () {});
      poll(); setInterval(poll, 30000);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') poll(); });
    }
    if (hasToken()) refresh().then(start).catch(function () {});
  })();

  if (!PATTERNS.length) return;

  /* Admin gifts. A gift collected from the server is queued locally, then applied to the save right here, before the
     game's own script has read it. A gift that cannot be applied yet (the game has no save) waits in the queue. */
  var pendingKey = 'shelf-pending:' + GAME;
  function applyGift(gift) {
    var rule = GRANTS[gift.kind]; if (!rule) return 'drop';
    var raw = ls.get(rule.key); if (raw == null) return 'wait';
    var save; try { save = JSON.parse(raw); } catch (e) { return 'wait'; }
    if (!save || typeof save !== 'object' || Array.isArray(save)) return 'wait';
    if (gift.kind === 'coins') {
      var have = typeof save[rule.path] === 'number' && isFinite(save[rule.path]) ? save[rule.path] : 0;
      save[rule.path] = Math.min(1e9, have + Math.max(0, Math.min(1000000, +gift.amount || 0)));
    } else if (rule.type === 'map') {
      var m = save[rule.path] && typeof save[rule.path] === 'object' ? save[rule.path] : {};
      rule.ids.forEach(function (id) { m[id] = true; }); save[rule.path] = m;
    } else if (rule.type === 'list') {
      var l = Array.isArray(save[rule.path]) ? save[rule.path] : [];
      rule.ids.forEach(function (id) { if (l.indexOf(id) < 0) l.push(id); }); save[rule.path] = l;
    } else if (rule.type === 'lists') {
      var o = save[rule.path] && typeof save[rule.path] === 'object' ? save[rule.path] : {};
      Object.keys(rule.ids).forEach(function (t) { var cur = Array.isArray(o[t]) ? o[t] : []; rule.ids[t].forEach(function (id) { if (cur.indexOf(id) < 0) cur.push(id); }); o[t] = cur; });
      save[rule.path] = o;
    } else return 'drop';
    return ls.set(rule.key, JSON.stringify(save)) ? 'done' : 'wait';
  }
  function giftText(gift) { var rule = GRANTS[gift.kind] || {}; return gift.kind === 'coins' ? (+gift.amount).toLocaleString() + ' ' + (rule.label || 'coins') : (rule.label || 'unlocks'); }
  function toast(text) {
    domReady().then(function () {
      var t = document.createElement('div'); t.setAttribute('role', 'status'); t.textContent = text;
      t.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483647;max-width:calc(100vw - 24px);background:#12121a;color:#f6ecd9;border:1px solid #ff9f1c;border-radius:999px;padding:9px 16px;font:600 14px/1.3 system-ui,-apple-system,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.5);pointer-events:none';
      (document.body || document.documentElement).appendChild(t); setTimeout(function () { t.remove(); }, 7000);
    });
  }
  (function applyPending() {
    var queue = readJSON(pendingKey); if (!Array.isArray(queue) || !queue.length) return;
    var left = [], got = [];
    queue.forEach(function (gift) { var r = gift && typeof gift === 'object' ? applyGift(gift) : 'drop'; if (r === 'wait') left.push(gift); else if (r === 'done') got.push(giftText(gift)); });
    if (left.length) ls.set(pendingKey, JSON.stringify(left)); else ls.del(pendingKey);
    if (got.length) toast('A gift arrived: ' + got.join(', '));
  })();
  function claimGifts() {
    if (!state.user || !Object.keys(GRANTS).length) return Promise.resolve();
    return getClient().then(function (c) { return c.rpc('shelf_claim_grants', { p_game: GAME }); }).then(function (r) {
      if (r.error || !Array.isArray(r.data) || !r.data.length) return;
      var queue = readJSON(pendingKey); if (!Array.isArray(queue)) queue = [];
      r.data.forEach(function (g) { if (g && GRANTS[g.kind]) queue.push({ kind: g.kind, amount: g.amount }); });
      if (!ls.set(pendingKey, JSON.stringify(queue))) return;
      location.reload();                                     // the next load applies it before the game starts
    });
  }

  if (!hasToken()) return;                                   // signed out: no syncing, nothing more to load

  function reloadOnce() {
    var k = 'shelf-reloaded:' + GAME;
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) { return; }
    location.reload();
  }
  function banner(onPick) {
    var box = document.createElement('div');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Saved progress');
    box.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483647;max-width:min(520px,calc(100vw - 24px));background:#12121a;color:#f6ecd9;border:1px solid #ff9f1c;border-radius:12px;padding:14px 16px;font:14px/1.4 system-ui,-apple-system,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.5)';
    var p = document.createElement('div'); p.textContent = 'Your account has different saved progress for this game than this device.'; p.style.marginBottom = '10px'; box.appendChild(p);
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap'; box.appendChild(row);
    [['Use account save', 'account', '#ff9f1c', '#1a0f06'], ["Keep this device's", 'device', 'transparent', '#f6ecd9']].forEach(function (b) {
      var el = document.createElement('button'); el.type = 'button'; el.textContent = b[0];
      el.style.cssText = 'font:600 14px system-ui,sans-serif;padding:8px 14px;border-radius:999px;border:1px solid #ff9f1c;cursor:pointer;background:' + b[2] + ';color:' + b[3];
      el.addEventListener('click', function () { box.remove(); onPick(b[1]); });
      ['keydown', 'keyup', 'pointerdown', 'mousedown'].forEach(function (ev) { el.addEventListener(ev, function (e) { e.stopPropagation(); }); });
      row.appendChild(el);
    });
    (document.body || document.documentElement).appendChild(box);
  }

  var paused = true;                                         // no background pushes until the first sync has settled
  refresh().then(function () {
    if (!state.user) return;
    return sync(GAME, PATTERNS).then(function (result) {
      if (result === 'pulled') { reloadOnce(); return; }
      try { sessionStorage.removeItem('shelf-reloaded:' + GAME); } catch (e) {}
      if (result === 'conflict') {
        banner(function (keep) {
          resolve(GAME, PATTERNS, keep).then(function (r) { paused = false; if (r === 'pulled') reloadOnce(); else claimGifts(); }, function () { paused = false; });
        });
        return;
      }
      paused = false;
      return claimGifts();
    });
  }).catch(function () { /* offline or blocked: the game carries on with its local save */ });

  function tick() { if (!paused) pushIfChanged(GAME, PATTERNS).catch(function () {}); }
  setInterval(tick, CFG.pushEveryMs);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') tick(); });
})();
