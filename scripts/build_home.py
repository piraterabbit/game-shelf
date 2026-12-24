import json, html, sys
root = sys.argv[1]
games = json.load(open(f"{root}/games.json", encoding="utf8"))
games.sort(key=lambda g: g["title"].lower())

# Games flagged "online" in games.json get the shelf's multiplayer hook (shelf-online.js) inserted before
# their first script. Re-applied on every build, so pulling a fresh artifact copy does not lose it.
ONLINE_TAG = '<script src="../shelf-online.js" data-channel="{slug}"></script>\n'
for g in games:
    if not g.get("online"):
        continue
    path = f'{root}/{g["slug"]}/index.html'
    html_src = open(path, encoding="utf8").read()
    if "shelf-online.js" not in html_src:
        at = html_src.index("<script")
        open(path, "w", encoding="utf8").write(html_src[:at] + ONLINE_TAG.format(slug=g["slug"]) + html_src[at:])
        print("online hook added:", g["slug"])
# Games with saved progress get the shelf's account hook (shelf-account.js), which backs their localStorage keys
# up to the signed-in account and applies admin gifts. Paintfall has its own account system and is left alone.
# The tag is rewritten on every build, so its settings stay current after a game is updated.
import re

def unlock_ids(kind, src):
    """Item ids for an "unlock everything" gift, read from the game's own code so they track its updates."""
    def block(start, end):
        a = src.index(start)
        return src[a + len(start):src.index(end, a)]
    if kind == "getaway-cards":      # the vehicles on the menu
        return re.findall(r"(?:^|,)\s*([A-Za-z0-9_]+):['\"`]", block("const CARDS={", "};"))
    if kind == "maple-items":        # the shop's wearable items
        return re.findall(r"\bid:'([^']+)'", block("const ITEMS=[", "];"))
    if kind == "udder-skins":        # cow coats, farmer outfits and dart guns
        return {tab: re.findall(r"\{id:'([^']+)'", block(f"const {var}=[", "];")) for tab, var in (("cow", "COW"), ("farmer", "FARM"), ("gun", "GUN"))}
    raise KeyError(kind)

def grants_for(g, src):
    out = {}
    for kind, rule in (g.get("grants") or {}).items():
        rule = dict(rule)
        if "from" in rule:
            try:
                ids = unlock_ids(rule.pop("from"), src)
                if not ids or (isinstance(ids, dict) and not all(ids.values())):
                    raise ValueError("no ids found")
                rule["ids"] = ids
            except Exception as err:   # the game changed shape: leave this gift out rather than guess
                print(f"WARNING: unlock list for {g['slug']} could not be read ({err}); unlock gift disabled")
                continue
        out[kind] = rule
    return out

# Phone support. "touch" in games.json gives a keyboard-and-mouse game on-screen controls (shelf-touch.js);
# "mobile_css" is a small style fix for that game on small screens. Both are re-applied on every build.
TOUCH_RE = re.compile(r'<script src="\.\./shelf-touch\.js"[^>]*></script>\n?')
MCSS_RE = re.compile(r'<style data-shelf-mobile>.*?</style>\n?', re.S)
for g in games:
    path = f'{root}/{g["slug"]}/index.html'
    src = open(path, encoding="utf8").read()
    out = MCSS_RE.sub("", TOUCH_RE.sub("", src))
    if g.get("mobile_css"):
        at = out.lower().index("</head>")
        out = out[:at] + "<style data-shelf-mobile>" + g["mobile_css"] + "</style>\n" + out[at:]
    if g.get("touch"):
        m = re.search(r'<script src="\.\./shelf-account\.js"[^>]*></script>\n?', out)   # keep a stable order with the account hook
        at = m.end() if m else out.index("<script")
        out = out[:at] + '<script src="../shelf-touch.js" data-touch="{}"></script>\n'.format(
            html.escape(json.dumps(g["touch"], separators=(",", ":"), ensure_ascii=False), quote=True)) + out[at:]
    if out != src:
        open(path, "w", encoding="utf8").write(out)
        print("phone support written:", g["slug"])

ACCOUNT_RE = re.compile(r'<script src="\.\./shelf-account\.js"[^>]*></script>\n?')
for g in games:
    path = f'{root}/{g["slug"]}/index.html'
    html_src = open(path, encoding="utf8").read()
    bare = ACCOUNT_RE.sub("", html_src)
    g["_grants"] = grants_for(g, bare) if g.get("save") else {}
    tag = '<script src="../shelf-account.js" data-game="{}" data-title="{}" data-save="{}" data-grants="{}"></script>\n'.format(
        g["slug"], html.escape(g["title"], quote=True), ",".join(g.get("save", [])), html.escape(json.dumps(g["_grants"], separators=(",", ":")), quote=True))
    at = bare.index("<script")
    updated = bare[:at] + tag + bare[at:]
    if updated != html_src:
        open(path, "w", encoding="utf8").write(updated)
        print("account hook written:", g["slug"])

# Paintfall is built with its Supabase settings left empty, which switches its own accounts and online play off.
# Fill them in so its sign-in is the shelf's sign-in. Re-applied on every build.
PF_OFF = "VITE_SUPABASE_PUBLISHABLE_KEY:void 0,VITE_SUPABASE_URL:void 0"
PF_ON = 'VITE_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_PFlAlY8b0oudCapnwXR7zQ_3X4MoWjv",VITE_SUPABASE_URL:"https://fxexfdvvajpkwmwttlti.supabase.co"'
for g in games:
    if g.get("account") != "own":
        continue
    path = f'{root}/{g["slug"]}/index.html'
    html_src = open(path, encoding="utf8").read()
    if PF_OFF in html_src:
        open(path, "w", encoding="utf8").write(html_src.replace(PF_OFF, PF_ON))
        print("account settings filled in:", g["slug"])
SHELF_GAMES = json.dumps([{"slug": g["slug"], "title": g["title"], "save": g.get("save", []), "own": g.get("account") == "own",
                           "gifts": {k: v["label"] for k, v in g.get("_grants", {}).items()}} for g in games]).replace("</", "<\\/")

ACCOUNT_CSS = """
.btn.sm{height:36px;padding:0 14px;font-size:.88rem}
dialog#acct{width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);padding:0;border:1px solid #2c2c36;border-radius:16px;background:#12121a;color:var(--fg);box-shadow:0 30px 80px rgba(0,0,0,.6)}
dialog#acct::backdrop{background:rgba(0,0,0,.6)}
.a-top{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:18px 20px;border-bottom:1px solid var(--line);position:sticky;top:0;background:#12121a}
.a-top h2{margin:0;font-size:1.25rem}
.a-body{padding:18px 20px 22px;display:grid;gap:16px}
.a-body form{display:grid;gap:10px}
.a-body label{display:grid;gap:5px;font-size:.82rem;color:var(--mut)}
.a-body [hidden]{display:none}
.a-body select{width:100%;height:44px}
.a-body input{font:inherit;height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--line);background:#0b0b0d;color:var(--fg);min-width:0}
.a-body input:focus-visible,.a-body button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.a-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.a-row input{flex:1 1 160px}
.a-msg{min-height:1.3em;margin:0;font-size:.88rem;color:var(--mut)}
.a-msg.bad{color:#ff8b82}
.a-note{margin:0;font-size:.85rem;color:var(--mut)}
.a-who{margin:0;font-weight:600;overflow-wrap:anywhere}
.a-body h3{margin:6px 0 0;font-size:1rem}
#acctGames,.a-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
#acctGames li,.a-list li{border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:grid;gap:4px}
.g-head{display:flex;justify-content:space-between;align-items:center;gap:10px}
.g-title{font-weight:600}
.g-title:hover{text-decoration:underline}
.g-chip{font-size:.7rem;font-weight:700;letter-spacing:.04em;padding:3px 8px;border-radius:99px;background:rgba(123,214,58,.16);color:#a6e67a;white-space:nowrap}
.g-chip.warn{background:rgba(255,159,28,.18);color:#ffb54a}
.g-note{font-size:.85rem;color:var(--mut);overflow-wrap:anywhere}
.g-pick{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
"""

ACCOUNT_HTML = """
<dialog id="acct" aria-labelledby="acctTitle">
  <div class="a-top"><h2 id="acctTitle">Your account</h2><button class="btn sm" id="acctClose" type="button">Close</button></div>
  <div class="a-body">
    <div id="acctOut">
      <form id="acctForm" novalidate>
        <label>Username<input id="acctMail" type="text" maxlength="120" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
        <label>Password<input id="acctPw" type="password" autocomplete="current-password" required></label>
        <div class="a-row"><button class="btn pri sm" type="submit">Sign in</button><button class="btn sm" id="acctCreate" type="button">Create account</button></div>
      </form>
      <p class="a-note">No email needed: pick a username and a password. One account covers every game on the shelf. There is no password reset, so keep your password safe. Older email accounts still sign in with their email here.</p>
    </div>
    <div id="acctIn" hidden>
      <p class="a-who" id="acctEmail"></p>
      <form id="acctNameForm">
        <label>Display name<span class="a-row"><input id="acctName" maxlength="16" autocomplete="nickname" required><button class="btn pri sm" type="submit">Save</button></span></label>
        <p class="a-msg" id="acctNameMsg" role="status"></p>
      </form>
      <div class="a-row"><button class="btn sm" id="acctSignOut" type="button">Sign out</button></div>
    </div>
    <p class="a-msg" id="acctMsg" role="status"></p>
    <div id="acctFriends" hidden>
      <h3>Friends</h3>
      <form id="friendForm" novalidate>
        <label>Add a friend by display name<span class="a-row"><input id="friendWho" maxlength="16" autocomplete="off"><button class="btn pri sm" type="submit">Add</button></span></label>
        <p class="a-msg" id="friendMsg" role="status"></p>
      </form>
      <ul id="friendList" class="a-list"></ul>
    </div>
    <div id="acctAdmin" hidden>
      <h3 id="giftTitle">Admin: send a gift</h3>
      <form id="giftForm" novalidate>
        <label><span id="giftWhoLabel">Player name or email</span><input id="giftWho" maxlength="120" autocomplete="off" required></label>
        <label>Game<select id="giftGame"></select></label>
        <label>Gift<select id="giftKind"></select></label>
        <label id="giftAmountRow"><span id="giftAmountLabel">Amount</span><input id="giftAmount" type="number" min="1" max="1000000" step="1" value="500" inputmode="numeric"></label>
        <div class="a-row"><button class="btn pri sm" type="submit">Send gift</button></div>
        <p class="a-msg" id="giftMsg" role="status"></p>
      </form>
      <div id="helperBox" hidden>
        <h3>Admin: helpers</h3>
        <p class="a-note">A helper can send coin gifts up to their limit, and Paintfall boosts. No unlocks, guns or skins.</p>
        <form id="helperForm" novalidate>
          <label>Player name<input id="helperWho" maxlength="16" autocomplete="off"></label>
          <label>Most coins per gift<input id="helperCap" type="number" min="1" max="10000" step="1" value="100" inputmode="numeric"></label>
          <div class="a-row"><button class="btn pri sm" type="submit">Make helper</button></div>
          <p class="a-msg" id="helperMsg" role="status"></p>
        </form>
        <ul id="helperList" class="a-list"></ul>
      </div>
    </div>
    <h3>Your games</h3>
    <p class="a-msg" id="acctSync" role="status"></p>
    <ul id="acctGames"></ul>
  </div>
</dialog>
"""

n3 = sum(g["tag"] == "3D" for g in games)
n2 = len(games) - n3
e = html.escape

COLORS = ["#ff9f1c", "#ffd60a", "#7bd63a", "#3fa9f5", "#c06cf2", "#ff5a4f"]   # classic cartridge-label colours
cards = "\n".join(
    f'''      <a class="shot" href="{g["slug"]}/" data-tag="{g["tag"]}" data-title="{e(g["title"].lower())}" style="--c:{COLORS[i % len(COLORS)]}">
        <span class="lab"><span>Game Shelf</span><span>GS-26{i + 1:02d}</span></span>
        <span class="name">{e(g["title"])}</span>
        <span class="stripes" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span class="thumb"><img src="thumbs/{g["slug"]}.jpg" alt="" loading="lazy" width="960" height="600"></span>
        <span class="foot"><span>Game Program</span><span class="tag">{g["tag"]}</span></span>
      </a>'''
    for i, g in enumerate(games)
)

page = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Game Shelf</title>
<style>
:root{{--r-card:20px;--bg:#0a0a10;--fg:#f6ecd9;--mut:#a9a6b8;--line:rgba(246,236,217,.22);--chip:rgba(246,236,217,.12);--ink:#ff9f1c;--ink-fg:#1a0f06;--acc:#ffb84d;color-scheme:dark}}
*{{box-sizing:border-box}}
html{{scroll-behavior:smooth}}
body{{margin:0;min-height:100vh;color:var(--fg);background-color:var(--bg);background-image:linear-gradient(180deg,#ff5a4f 0 6px,#ff9f1c 6px 12px,#ffd60a 12px 18px,#7bd63a 18px 24px,#3fa9f5 24px 30px,transparent 30px),repeating-linear-gradient(0deg,rgba(255,255,255,.035) 0 1px,transparent 1px 4px),radial-gradient(120% 90% at 50% 0%,#1d1b2e 0%,#0d0c14 55%,#050508 100%);background-repeat:no-repeat,repeat,no-repeat;background-attachment:scroll,fixed,fixed;font:16px/1.45 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}}
a{{color:inherit;text-decoration:none}}
.wrap{{width:100%;margin:0;padding:0 clamp(16px,4vw,64px)}}
header.top{{display:grid;grid-template-columns:1fr;gap:clamp(24px,5vw,72px);padding:calc(30px + clamp(24px,4vw,40px)) 0 clamp(28px,4vw,48px)}}
.avatar{{width:64px;height:64px;border-radius:50%;background:var(--ink);color:var(--ink-fg);display:grid;place-items:center;font-weight:800;font-size:1.35rem;letter-spacing:-.02em}}
.who{{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:18px 0 10px}}
.who h1{{margin:0;font-size:1.9rem;letter-spacing:-.02em}}
.badge{{background:#0b0b0d;color:var(--ink);font-size:.7rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:5px 9px;border-radius:6px}}
.headline{{margin:0;font-size:clamp(2.1rem,5.2vw,3.6rem);line-height:1.04;letter-spacing:-.035em;font-weight:800;text-wrap:balance}}
.stats{{display:flex;gap:22px;flex-wrap:wrap;color:var(--mut);margin:22px 0 24px}}
.stats b{{color:var(--fg);font-weight:600}}
.actions{{display:flex;gap:12px;flex-wrap:wrap}}
.btn{{display:inline-flex;align-items:center;height:48px;padding:0 24px;border-radius:999px;font-weight:600;border:1px solid var(--line);background:rgba(11,11,13,.55);color:var(--fg);cursor:pointer;font:inherit;font-weight:600;transition:background .15s,transform .15s}}
.btn:hover{{background:var(--chip)}}
.btn.pri{{background:var(--ink);color:var(--ink-fg);border-color:var(--ink)}}
.btn.pri:hover{{background:#ffb54a}}
nav.bar{{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:14px 0;border-bottom:1px solid var(--line);margin-bottom:clamp(24px,4vw,40px)}}
.tabs{{display:flex;gap:4px;flex-wrap:wrap}}
.tab{{font:inherit;font-weight:600;background:none;border:0;padding:10px 18px;border-radius:999px;cursor:pointer;color:var(--fg)}}
.tab:hover{{background:var(--chip)}}
.tab[aria-selected=true]{{background:var(--chip)}}
.tab span{{color:var(--mut);font-weight:500;margin-left:4px}}
select{{font:inherit;font-weight:500;height:46px;padding:0 14px;border:1px solid var(--line);border-radius:10px;background:#0b0b0d;color:var(--fg);cursor:pointer}}
.grid{{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(20px,2.6vw,36px);padding-bottom:72px}}
.shot{{display:flex;flex-direction:column;gap:10px;background:#16161c;border:1px solid #2c2c36;color:#fff;border-radius:10px;padding:14px 14px 12px;font-family:"Arial Black","Helvetica Neue",Impact,system-ui,sans-serif;box-shadow:0 1px 0 #2a2a30 inset,0 10px 24px rgba(0,0,0,.45);transition:transform .2s,box-shadow .2s}}
.shot:hover,.shot:focus-visible{{transform:translateY(-4px);box-shadow:0 1px 0 #2a2a30 inset,0 18px 34px rgba(0,0,0,.6)}}
.shot:focus-visible{{outline:3px solid var(--c);outline-offset:4px}}
.lab,.foot{{display:flex;justify-content:space-between;align-items:center;gap:8px;font:700 .62rem/1 ui-monospace,"SF Mono",Menlo,Consolas,monospace;letter-spacing:.16em;text-transform:uppercase;color:#9a9aa3}}
.lab span:first-child{{color:var(--c)}}
.name{{display:flex;align-items:flex-end;min-height:2.1em;font-weight:900;font-size:clamp(1.05rem,1.55vw,1.5rem);line-height:1.05;letter-spacing:.01em;text-transform:uppercase;color:var(--c);overflow-wrap:anywhere}}
.stripes{{display:grid;gap:3px}}
.stripes i{{display:block;height:3px;background:var(--c)}}
.stripes i:nth-child(2){{opacity:.75}}.stripes i:nth-child(3){{opacity:.5}}.stripes i:nth-child(4){{opacity:.28}}
.thumb{{position:relative;display:block;aspect-ratio:8/5;border-radius:4px;overflow:hidden;background:#1a1a1f;border:2px solid #f4f1e8}}
.thumb img{{width:100%;height:100%;object-fit:cover;display:block;transition:transform .45s}}
.shot:hover .thumb img,.shot:focus-visible .thumb img{{transform:scale(1.045)}}
.tag{{color:#0b0b0d;background:var(--c);padding:3px 7px;border-radius:2px;letter-spacing:.1em}}
.empty{{grid-column:1/-1;color:var(--mut)}}
footer{{border-top:1px solid var(--line);padding:24px 0 40px;color:var(--mut);font-size:.9rem}}
@media (max-width:1200px){{.grid{{grid-template-columns:repeat(3,1fr)}}}}
@media (max-width:900px){{.grid{{grid-template-columns:repeat(2,1fr)}}}}
@media (max-width:560px){{.grid{{grid-template-columns:1fr}}nav.bar{{flex-direction:column;align-items:stretch}}select{{width:100%}}}}
{ACCOUNT_CSS}@media (prefers-reduced-motion:reduce){{*{{transition:none!important;scroll-behavior:auto!important}}}}
</style></head><body>
<div class="wrap">
  <header class="top">
    <div>
      <div class="avatar" aria-hidden="true">R</div>
      <div class="who"><h1>Game Shelf</h1><span class="badge">by Remi Alexander</span></div>
      <p class="headline">Browser games you can play right now.</p>
      <div class="stats"><span><b>{len(games)}</b> games</span><span><b>{n3}</b> in 3D</span><span><b>{n2}</b> in 2D</span></div>
      <div class="actions">
        <button class="btn pri" id="rand" type="button">Play a random game</button>
        <button class="btn" id="acctBtn" type="button">Sign in</button>
      </div>
    </div>
  </header>
  <nav class="bar" aria-label="Filter games">
    <div class="tabs" role="tablist">
      <button class="tab" role="tab" aria-selected="true" data-f="all" type="button">All<span>{len(games)}</span></button>
    </div>
    <select id="sort" aria-label="Sort games"><option value="az">A to Z</option><option value="za">Z to A</option></select>
  </nav>
  <main>
    <div class="grid" id="grid">
{cards}
    </div>
  </main>
  <footer>by Remi Alexander</footer>
{ACCOUNT_HTML}
</div>
<script>
(function(){{
  var grid=document.getElementById("grid"),shots=[].slice.call(grid.children),tabs=[].slice.call(document.querySelectorAll(".tab")),f="all";
  function apply(){{shots.forEach(function(s){{s.hidden=!(f==="all"||s.dataset.tag===f)}})}}
  tabs.forEach(function(t){{t.onclick=function(){{f=t.dataset.f;tabs.forEach(function(x){{x.setAttribute("aria-selected",x===t)}});apply()}}}});
  document.getElementById("sort").onchange=function(){{
    var dir=this.value==="za"?-1:1;
    shots.sort(function(a,b){{return dir*a.dataset.title.localeCompare(b.dataset.title)}}).forEach(function(s){{grid.appendChild(s)}});
  }};
  document.getElementById("rand").onclick=function(){{
    var v=shots.filter(function(s){{return !s.hidden}});if(v.length)location.href=v[Math.floor(Math.random()*v.length)].getAttribute("href");
  }};
}})();
</script>
<script>window.SHELF_GAMES = {SHELF_GAMES};</script>
<script src="shelf-account.js"></script>
<script src="shelf-home.js"></script>
</body></html>
'''
open(f"{root}/index.html", "w", encoding="utf8").write(page)
print(len(games), "games;", n3, "3D;", n2, "2D")
