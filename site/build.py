#!/usr/bin/env python3
"""Build the course website from curriculum/*.json into docs/ (served by GitHub Pages).

  python3 site/build.py
"""
import base64, hashlib, html, json, os, re, shutil, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "curriculum")
OUT = os.environ.get("SITE_OUT") or os.path.join(ROOT, "docs")
STYLE = "style.css"
E = lambda s: html.escape(str(s or ""), quote=True)

PARTS = [
  ("start", "Start here", "Orientation", range(0, 1),
   "Set up your tools, learn how to study this material, and start the public repo and learning log that become your portfolio."),
  ("foundations", "Part I", "Foundations", range(1, 11),
   "What CMU's prerequisites (15-213 Computer Systems, 10-301 Machine Learning) would have taught you: C, the C++ that ML tools are written in, how machines run code, the math, and deep learning from scratch."),
  ("bridge", "Part II", "Bridge", range(11, 19),
   "What a compiler course assumes you know: interpreters, compiling to assembly, IRs, rewriting, autodiff, ML frameworks, performance, and GPUs."),
  ("course", "Part III", "The Course", range(19, 33),
   "The 10-411 syllabus in order. One repo, one ./compile, more capable with each module: from constant folding to tensor-core GEMMs and flash attention."),
  ("frontier", "Part IV", "Frontier", range(33, 41),
   "From course graduate to top-lab level: the industrial tools (Triton, CUTLASS, MLIR, XLA), scheduling theory, low-precision numerics, accelerator design, training at scale, and research and open-source work."),
]
KIND = {"watch": "Watch", "read": "Read", "do": "Do", "build": "Build", "implement": "Implement",
        "test": "Test", "measure": "Measure", "practice": "Practice"}
KO = ["lecture", "course", "talk", "video", "paper", "book", "blog", "repo", "problems"]
KN = {"lecture": "Lectures", "course": "Courses", "talk": "Talks", "video": "Videos", "paper": "Papers", "book": "Books", "blog": "Blogs and articles", "repo": "Code to read", "problems": "Problem sets", "assignment": "Assignments"}

EXTRA_JS = ""
TOGGLE = ""
THEME_JS = ""
PREVIEW = True
MAP = {}  # depth -> course map html (preview)
if True:
  THEME_JS = "<script>try{var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch(e){}</script>"
  TOGGLE = '<button class="theme" type="button" aria-label="Switch light or dark">◐</button>'  # handled in app.js
_THEME_HASH = base64.b64encode(hashlib.sha256(THEME_JS[len("<script>"):-len("</script>")].encode()).digest()).decode()
CSP = ("default-src 'self'; script-src 'self' 'sha256-" + _THEME_HASH + "'; style-src 'self' https://fonts.googleapis.com; "
       "font-src https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://openaccess-api.clevelandart.org; "
       "base-uri 'none'; form-action 'none'; object-src 'none'")


def page(title, body, depth=0, here="", part=""):
  up = "../" * depth
  return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="{CSP}"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title><link rel="icon" type="image/svg+xml" href="{up}favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono&display=swap">
<link rel="stylesheet" href="{up}style.css">{THEME_JS}{f'<meta name="base" content="{up}"><script src="{up}app.js" defer></script>' if PREVIEW else ''}</head>
<body data-part="{part}"{' class="has-map"' if (PREVIEW and part) else ''}>{'<div class="art-bg" aria-hidden="true"></div>' if PREVIEW else ''}<header class="top"><div class="bar">{'<button class="map-btn" type="button" aria-label="Course map">☰</button>' if (PREVIEW and part) else ''}<a class="brand" href="{up}index.html">ML Compilers From Zero</a>{'<button class="menu-btn" type="button" aria-label="Menu">Menu</button>' if PREVIEW else ''}
<nav><a href="{up}index.html#modules"{' class="on"' if here=='modules' else ''}>Modules</a><a href="{up}assignments.html"{' class="on"' if here=='assign' else ''}>Assignments</a><a href="{up}portfolio.html"{' class="on"' if here=='portfolio' else ''}>Portfolio</a><a href="{up}projects.html"{' class="on"' if here=='projects' else ''}>Capstone</a><a href="{up}library.html"{' class="on"' if here=='library' else ''}>Library</a><a href="{up}about.html"{' class="on"' if here=='about' else ''}>About</a><a href="https://github.com/jsivark/ml-compilers-course">GitHub</a>{'<button class="search-open" type="button" aria-label="Search">Search <kbd>⌘K</kbd></button>' if PREVIEW else ''}{TOGGLE}</nav></div></header>
{MAP.get(depth, "") if (PREVIEW and part) else ""}<main class="wrap">{linkify(body)}</main>
<footer class="wrap foot">An independent, free rebuild of CMU 10-411 <i>Compilers for Machine Learning</i>, based on the course's public topic list and Week 1 handout. Not affiliated with CMU. © 2026 jsivark · <a href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0 — reuse freely with credit</a> · <a href="{up}about.html">How this was made</a> · <a href="https://github.com/jsivark/ml-compilers-course/issues">Report a mistake</a>{'<br><span class="art-credit"></span>' if PREVIEW else ''}</footer>
{EXTRA_JS}</body></html>"""

URL = re.compile(r"https?://[^\s<>\"']+")
def _label(u):
  h, _, path = u.split("://", 1)[1].partition("/")
  h = h.removeprefix("www.")
  parts = [x for x in path.split("/") if x]
  if "github.com" in h and len(parts) >= 2:
    return parts[1] + (" · " + parts[-1] if len(parts) > 2 else "") + " on GitHub"
  if "arxiv.org" in h and parts: return "arXiv " + parts[-1]
  lab = h + ("/" + "/".join(parts) if parts else "")
  return lab if len(lab) <= 42 else h + "/…/" + parts[-1]
CODECH = set("()[]{}=*%^_<>\\|~")
def _is_code(w):
  if len(w) < 2 or not any(c.isalnum() for c in w): return False
  if w in {"sizeof", "printf", "malloc", "calloc", "realloc", "memcpy", "strlen", "argc", "argv", "argc/argv", "malloc/free", "nullptr", "__global__", "numpy"}: return True
  if re.fullmatch(r"[<>~]?\d+(\.\d+)?%\+?", w): return False                 # 70%, >97%
  if re.fullmatch(r"\(([^()\[\]{}=*%^_<>\\|~]*)\)", w): return False     # (optional), (4)
  if re.fullmatch(r"-{1,2}[A-Za-z][\w=,.-]*", w): return True            # -Wall, --links
  if re.search(r"\.(c|h|py|cu|json|md|uir|bin|s)$", w) and "/" not in w[:-3]: return True
  return any(c in CODECH for c in w) or w.endswith("'\\0'")
def codeify(text):
  """Wrap code-like words in <code> (text is already HTML-escaped)."""
  def word(m):
    w = html.unescape(m.group(0)); pre = post = ""
    while w and w[-1] in ".,;:!?": post = w[-1] + post; w = w[:-1]
    if w.startswith("(") and w.count("(") > w.count(")"): pre, w = "(", w[1:]
    if w.endswith(")") and w.count(")") > w.count("("): post, w = ")" + post, w[:-1]
    if not _is_code(w): return m.group(0)
    return E(pre) + "<code>" + E(w) + "</code>" + E(post)
  parts = re.split(r"`([^`]+)`", text)   # explicit `code` spans first
  return "".join(f"<code>{x}</code>" if i % 2 else re.sub(r"\S+", word, x) for i, x in enumerate(parts))

def linkify(htm):
  out, inside = [], False
  for tok in re.split(r"(<[^>]+>)", htm):
    if tok.startswith("<"):
      t = tok.lower()
      if re.match(r"<(a|pre|code|title|h1)[ >]", t): inside = True
      elif re.match(r"</(a|pre|code|title|h1)>", t): inside = False
      out.append(tok); continue
    if inside: out.append(tok); continue
    if "`" in tok and "http" in tok:  # `code` spans win over bare URLs inside them
      parts = re.split(r"`([^`]+)`", tok)
      if len(parts) > 1:
        out.append("".join(f"<code>{x}</code>" if i % 2 else linkify(x) for i, x in enumerate(parts))); continue
    if "http" not in tok: out.append(codeify(tok)); continue
    if "](http" in tok:  # [label](url) written in course text
      parts = re.split(r"\[([^\]]+)\]\((https?://[^)\s<>\"']+)\)", tok)
      if len(parts) > 1:
        buf = []
        for j in range(0, len(parts), 3):
          buf.append(linkify(parts[j]) if "http" in parts[j] else codeify(parts[j]))
          if j + 2 < len(parts):
            buf.append(f'<a href="{E(html.unescape(parts[j+2]))}" target="_blank" rel="noopener">{parts[j+1]}</a>')
        out.append("".join(buf)); continue
    def rep(m):
      u = m.group(0); tail = ""
      while u and u[-1] in ".,;:)]": tail = u[-1] + tail; u = u[:-1]
      raw = html.unescape(u)
      return f'<a href="{E(raw)}" target="_blank" rel="noopener">{E(_label(raw))}</a>{tail}'
    pieces = re.split(r"(https?://[^\s<>\"']+)", tok)
    out.append("".join(URL.sub(rep, x) if i % 2 else codeify(x) for i, x in enumerate(pieces)))
  return "".join(out)

SENT = re.compile(r"(?<!\be\.g)(?<!\bi\.e)(?<!\bvs)(?<!\bch)(?<!\bet al)(?<=[.!?])\s+(?=[A-Z(])")
def numbered(t):
  """Readable blocks: '(1) a (2) b' or 3+ sentences become a list; short text stays a paragraph."""
  t = str(t or "").strip()
  if t.startswith("(1) "):
    items = [x.strip() for x in re.split(r"(?:^|\s)\(\d\)\s", t) if x.strip()]
    return "<ol>" + "".join(f"<li>{E(x)}</li>" for x in items) + "</ol>"
  sents = SENT.split(t)
  if len(sents) < 3: return f"<p>{E(t)}</p>"
  return '<ul class="sents">' + "".join(f"<li>{E(x)}</li>" for x in sents) + "</ul>"

def lead(t, cap=110):
  """Split text into (head, rest) for a collapsible card: a short lead-in ending in ':'
  wins, else the first sentence. Falls back to the whole text as head when it is short."""
  t = str(t or "").strip()
  cands = []
  tick = 0  # first ": " outside a `code span`, with balanced brackets before it
  for k, ch in enumerate(t[:cap + 1]):
    if ch == "`": tick ^= 1
    elif ch == ":" and not tick and k >= 3 and t[k+1:k+2] == " ":
      h = t[:k]
      if h.count("(") == h.count(")") and h.count("[") == h.count("]"): cands.append((h, t[k+1:]))
      break
  s = LEAD_SENT.split(t, 1)
  if len(s) == 2 and 3 <= len(s[0]) <= cap * 1.6: cands.append((s[0].rstrip("."), s[1]))
  if cands:
    h, r = min(cands, key=lambda c: len(c[0]))
    if len(h) < 12 and " " not in h.strip():  # "Windows: WSL is slow. Keep..." -> head runs to the first sentence
      s2 = LEAD_SENT.split(r.strip(), 1)
      if len(s2) == 2 and len(s2[0]) <= cap: return f"{h.strip()}: {s2[0].rstrip('.')}", s2[1].strip()
    return h.strip(), r.strip()
  return (t, "") if len(t) <= cap * 1.6 else (t[:cap].rsplit(" ", 1)[0] + "…", t)

def paras(t, n=3):
  """Long prose as short paragraphs of n sentences."""
  ss = [x for x in LEAD_SENT.split(str(t or "").strip()) if x]
  return "".join(f"<p>{E(' '.join(ss[k:k+n]))}</p>" for k in range(0, len(ss), n))

LEAD_SENT = re.compile(r"(?<!\be\.g)(?<!\bi\.e)(?<!\bvs)(?<!\bch)(?<!\bet al)(?<=[.!?])\s+(?=[A-Z(`])")

def link(t, u):
  return f'<a href="{E(u)}" target="_blank" rel="noopener">{E(t)}</a>' if u else E(t)

def load():
  mods = {}
  for f in sorted(os.listdir(SRC)):
    if f.endswith(".json"):
      for m in json.load(open(os.path.join(SRC, f))): mods[int(m["id"])] = m
  return mods

def part_of(i):
  for p in PARTS:
    if i in p[3]: return p

KILN = {}

def lede_split(t):
  t = str(t or "")
  ss = [x for x in LEAD_SENT.split(t) if x.strip()]
  if len(t) < 260 or len(ss) < 2: return f'<p class="lede">{E(t)}</p>'
  k = 1 if len(ss[0]) >= 110 else 2
  head, rest = " ".join(ss[:k]), " ".join(ss[k:])
  return f'<p class="lede">{E(head)}</p>' + (f'<p class="lede-more">{E(rest)}</p>' if rest else "")

def module_page(m, mods):
  i = m["id"]; p = part_of(i)
  def step(j, s):
    kind = s.get("kind", "")
    k = E(KIND.get(kind, kind).capitalize())
    ss = [x for x in LEAD_SENT.split(str(s.get("detail") or "")) if x.strip()]
    d = ("" if not ss else f"<p>{E(ss[0])}</p>" if len(ss) < 3 else '<ul class="do">' + "".join(f"<li>{E(x)}</li>" for x in ss) + "</ul>")
    u = s.get("url")
    host = E((urllib.parse.urlparse(u).hostname or "").removeprefix("www.")) if u else ""
    src = (f'<p class="src"><a href="{E(u)}" target="_blank" rel="noopener">{ {"watch": "Watch on", "read": "Read on"}.get(kind, "Open")} {host} <span aria-hidden="true">↗</span></a></p>' if u else "")
    go = f'<a class="go" href="{E(u)}" target="_blank" rel="noopener" aria-label="Open {E(s["title"])} in a new tab">↗</a>' if u else ""
    return (f'<li class="pstep mstep" id="s{j+1}"><button class="pdone" type="button" data-k="{i}:s{j}" aria-pressed="false" aria-label="Mark step {j+1} done">'
            f'<span class="pn-num">{j+1}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>'
            f'<details><summary><span class="sm">{E(s["title"])}</span><span class="kchip k-{E(kind)}">{k}</span>{go}</summary>'
            f'<div class="pbody">{src}{d}</div></details></li>')
  steps = "".join(step(j, s) for j, s in enumerate(m["steps"]))
  nsteps = len(m["steps"])
  check = "".join(f'<li><label><input type="checkbox" class="rd" data-k="{i}:{j}"><span>{E(c)}</span></label></li>' for j, c in enumerate(m.get("check", [])))
  ex = lambda x: f"<li>{E(x)}</li>" if isinstance(x, str) else f'<li>{link(x["title"], x.get("url"))}{" — " + E(x["note"]) if x.get("note") else ""}</li>'
  extra = "".join(ex(x) for x in m.get("extra", []))
  sol = "".join(f'<li>{link(x["title"], x.get("url"))}{" <span class=n>(" + E(x["for"]) + ")</span>" if x.get("for") else ""}{"<br><span class=n>" + E(x["note"]) + "</span>" if x.get("note") else ""}</li>' for x in m.get("solutions", []))
  groups = {}
  for x in m.get("deeper", []): groups.setdefault(x.get("kind", "blog"), []).append(x)
  deeper = "".join(
    f'<h3>{E(KN.get(k, k.title()))}</h3><ul class="extra">' + "".join(
      f'<li>{link(x["title"], x.get("url"))}{" <span class=n>· " + E(x["by"]) + "</span>" if x.get("by") else ""}{"<br><span class=n>" + E(x["note"]) + "</span>" if x.get("note") else ""}</li>' for x in groups[k]) + "</ul>"
    for k in sorted(groups, key=lambda k: KO.index(k) if k in KO else 99))
  cw = f' · 10-411 week {int(m["course_week"])}' if m.get("course_week") else ""
  meta = " · ".join(x for x in [m.get("effort") and f'about {E(m["effort"])}', m.get("difficulty") and f'difficulty {int(m["difficulty"])} of 5'] if x)
  outcomes = "".join(f"<li>{E(o)}</li>" for o in m.get("outcomes", []))
  def tip(o):
    h, r = lead(o)
    if not r: return f'<li class="tip solo"><p>{E(h)}</p></li>'
    return f'<li class="tip"><details><summary><span class="sm">{E(h)}</span></summary><div class="tbody"><p>{E(r)}</p></div></details></li>'
  stuck = "".join(tip(o) for o in m.get("stuck", []))
  nstuck = len(m.get("stuck", []))
  pr = m.get("project") or {}
  proj = ""
  TL = {"main": "kiln, the main project", "skill": "Skill project", "optional": "Optional project", "capstone": "Capstone", "setup": "Setup project"}
  if pr.get("track") == "merged":
    proj = (f'<section class="proj" id="project"><h2>Project</h2><p>{E(pr.get("note"))} '
            f'<a href="{pr["into"]:02d}.html">Go to Module {pr["into"]:02d}</a>.</p></section>')
    pr = {}
  if pr:
    tr = pr.get("track", "")
    tag = TL.get(tr, "")
    if tr == "main":
      vs = sorted(((int(k), v) for k, v in KILN.items()), key=lambda t: t[0])
      before = [k for k, _ in vs if k < i]; after = [k for k, _ in vs if k > i]
      tag += (f' · {E(pr["version"])} adds {E(pr["adds"])}'
              + (f' · builds on <a href="{before[-1]:02d}.html">{E(KILN[before[-1]])}</a>' if before else "")
              + (f' · next: <a href="{after[0]:02d}.html">{E(KILN[after[0]])}</a>' if after else ""))
    tagh = f'<p class="hint">{tag}</p>' if tag else ""
    dl = "".join(f"<li>{E(d)}</li>" for d in pr.get("deliverables", []))
    def pstep(j, d):
      txt = d if isinstance(d, str) else d["text"]
      h, r = lead(txt)
      ss = [x for x in LEAD_SENT.split(r) if x.strip()] if r else []
      body = ("" if not ss else f"<p>{E(ss[0])}</p>" if len(ss) < 3 else
              '<ul class="do">' + "".join(f"<li>{E(x)}</li>" for x in ss) + "</ul>")
      if not isinstance(d, str):
        body += f'<pre><code>{E(d["code"])}</code></pre>' + (f'<p>{E(d["after"])}</p>' if d.get("after") else "")
      return (f'<li class="pstep" id="p{j+1}"><button class="pdone" type="button" data-k="{i}:p{j}" aria-pressed="false" aria-label="Mark project step {j+1} done">'
              f'<span class="pn-num">{j+1}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>'
              f'<details><summary><span class="sm">{E(h)}</span></summary><div class="pbody">{body}</div></details></li>')
    steps_p = pr.get("steps", [])
    ps = "".join(pstep(j, d) for j, d in enumerate(steps_p))
    rb = pr.get("rubric", {})
    refs = "".join(f"<li>{link(r['title'], r.get('url'))}</li>" for r in pr.get("references", []))
    facts = " · ".join(x for x in [steps_p and f"{len(steps_p)} steps", pr.get("deliverables") and f'{len(pr["deliverables"])} deliverables', rb and "graded solid / exceptional"] if x)
    proj = (f'<section class="proj" id="project"><p class="eyebrow">Portfolio project{" · " + facts if facts else ""}</p><h2>{E(pr.get("title"))}</h2>{tagh}<div class="brief">{paras(pr.get("brief"))}</div>'
            + (f'<div class="stepper"><div class="ptools"><div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="{len(steps_p)}" aria-valuenow="0"><span></span></div>'
               f'<span class="ptxt" aria-live="polite">0 of {len(steps_p)} done</span><button class="pexp" type="button">Expand all</button></div>'
               f'<ol class="psteps">{ps}</ol><p class="pall" hidden>Every step is done. Check the deliverables and rubric below, then tag the release.</p></div>' if ps else "")
            + (f'<h3>Deliverables</h3><ul class="dgrid">{dl}</ul>' if dl else "")
            + (f'<h3>Rubric</h3><div class="rub2"><div class="rc solid"><p class="rl">Solid</p><p>{E(rb.get("solid"))}</p></div><div class="rc exc"><p class="rl">Exceptional</p><p>{E(rb.get("exceptional"))}</p></div></div>' if rb else "")
            + (f'<h3>References</h3><ul class="refs">{refs}</ul>' if refs else "") + "</section>")
  prev = f'<a href="{i-1:02d}.html">← {i-1:02d} {E(mods[i-1]["title"])}</a>' if i-1 in mods else "<span></span>"
  nxt = f'<a href="{i+1:02d}.html">{i+1:02d} {E(mods[i+1]["title"])} →</a>' if i+1 in mods else "<span></span>"
  body = f"""<nav class="pn top">{prev}{nxt}</nav><p class="crumb"><a href="../index.html#{p[0]}">{p[1]} · {p[2]}</a>{cw}</p>
<h1><span class="num">{i:02d}</span>{E(m["title"])}</h1>
{lede_split(m.get("why"))}
<div class="mhead">{f'<p class="mmeta">{meta}</p>' if meta else ''}{f'<button class="mark" type="button" data-mod="{i}">Mark module done</button>' if PREVIEW else ''}</div>
<nav class="toc"><a href="#steps">Steps</a><a href="#build">Build</a>{'<a href="#project">Project</a>' if proj else ''}<a href="#help">Help</a>{'<a href="#deeper">Go deeper</a>' if (deeper or extra) else ''}{'<a href="#stretch">Stretch</a>' if m.get("stretch") else ''}</nav>
{f'<h2>After this module you can</h2><ul class="ogrid">{outcomes}</ul>' if outcomes else ''}
<h2 id="steps">Steps</h2><p class="hint">Work through these in order. Each step points at one specific unit. Tick a step when you finish it.</p>
<div class="stepper"><div class="ptools"><div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="{nsteps}" aria-valuenow="0"><span></span></div><span class="ptxt" aria-live="polite">0 of {nsteps} done</span><button class="pexp" type="button">Expand all</button></div>
<ol class="psteps">{steps}</ol></div>
<h2 id="build">Build</h2><div class="bcard"><p class="bl">What you will have at the end</p><div class="build">{numbered(m.get("build"))}</div>{'<p class="bgo"><a href="#project">See the project <span aria-hidden="true">↓</span></a></p>' if proj else ''}</div>
{proj}
<h2 id="help">Help</h2>
{f'<div class="callout stuck"><h3>If you get stuck</h3><div class="htools"><input type="search" class="hfilter" placeholder="Filter by error or symptom, e.g. segfault" aria-label="Filter tips"><span class="hcount" aria-live="polite">{nstuck} tips</span></div><ul class="tips">{stuck}</ul><p class="hnone" hidden>No tip matches. Try a word from the error message.</p></div>' if stuck else ''}
{f'<div class="callout ready" id="ready"><h3>Ready to move on when</h3><p class="hint">Tick each one when it is true. Your ticks are saved in this browser.</p><div class="ptools"><div class="pbar rbar"><span></span></div><span class="rtxt" aria-live="polite"></span></div><ul class="check">{check}</ul><p class="rd-all" hidden>All ticked. Mark the module done at the top of the page and start the next one.</p></div>' if check else ''}
{f'<details class="xd"><summary><span class="sm">Reference implementations ({len(m.get("solutions", []))})</span></summary><div class="xbody"><p class="hint">Make a real attempt first. When you are stuck, or after you finish, compare your work with these.</p><ul class="extra">{sol}</ul></div></details>' if sol else ''}
{'<h2 id="deeper">Go deeper <span class="n">(optional)</span></h2>' if (deeper or extra) else ''}
{f'<div class="deeper">{deeper}' + (f'<h3>More reading</h3><ul class="extra">{extra}</ul>' if extra else '') + '</div>' if (deeper or extra) else ''}
{f'<h2 id="stretch">Stretch project <span class="n">(optional)</span></h2><div class="xd xcard"><div class="xbody">{numbered(m.get("stretch"))}</div></div>' if m.get("stretch") else ''}
<nav class="pn">{prev}{nxt}</nav>"""
  html_ = page(f'{i:02d} {m["title"]} · ML Compilers From Zero', body, 1, "", p[0])
  return html_.replace(f'<a data-mod="{i}" ', f'<a data-mod="{i}" class="cur" aria-current="page" ', 1)

def index(mods):
  parts = ""
  for pid, pn, name, rng, blurb in PARTS:
    rows = "".join(
      f'<li><a href="modules/{i:02d}.html" data-mod="{i}" data-steps="{len(mods[i]["steps"])}" data-psteps="{len((mods[i].get("project") or {}).get("steps", []))}"><span class="num">{i:02d}</span>{E(mods[i]["title"])}</a>'
      f'<span class="meta">{E((mods[i].get("effort") or "").split(" (")[0] or str(len(mods[i]["steps"])) + " steps")}{" · level " + str(int(mods[i]["difficulty"])) if mods[i].get("difficulty") else ""}</span></li>'
      for i in rng if i in mods)
    pp = f' <span class="pp" data-part-progress="{",".join(str(i) for i in rng)}"></span>' if PREVIEW else ""
    parts += f'<section id="{pid}"><h2>{pn} · {name}{pp}</h2><p class="sub">{E(blurb)}</p><ol class="mods">{rows}</ol></section>'
  body = f"""<h1>ML Compilers From Zero</h1>
<p class="lede">A free, self-paced path from intermediate Python and basic C to writing your own machine-learning compiler, modelled on CMU 10-411 <i>Compilers for Machine Learning</i>. Every module is a short, ordered list of specific lectures, chapters, problems and projects. Each one ends with something you build.</p>
<p class="cont" data-continue hidden></p>
<section class="daily" data-daily hidden aria-label="Today's reading"></section>
<h2>How to use this</h2>
<ul class="how">
<li><b>Go in order.</b> Each module assumes the ones before it. If you already know a topic, do its <i>Build</i> step anyway. If it's easy, skip ahead.</li>
<li><b>No deadlines.</b> Move on when the build works and you can answer every “ready to move on when” question without notes.</li>
<li><b>Get the code.</b> The assignments, tests and this site's source are in the <a href="https://github.com/jsivark/ml-compilers-course">course repository on GitHub</a>.</li>

<li><b>Build one system, plus focused projects.</b> Your main project, kiln, grows from a C tensor core in Module 1 to a compiler that trains a GPT on your GPU in Module 39. Each version works on its own. Skill projects along the way teach what kiln does not cover. See the <a href="portfolio.html">portfolio</a>.</li>
<li><b>Effort estimates are honest, not deadlines.</b> Hard modules take longer. Being stuck is normal, and every module has an “if you get stuck” section.</li>
<li><b>Write the code yourself.</b> Use AI to explain things and to debug, not to write your compiler. The real course has the same rule.</li>
</ul>
<div id="modules">{parts}</div>"""
  if PREVIEW:  # table of contents first, how-to folded below
    head, rest = body.split("<h2>How to use this</h2>")
    how, mods_ = rest.split('<div id="modules">')
    body = (head + '<p class="progress" data-progress></p><div id="modules">' + mods_
            + '<details class="how-box"><summary>How to use this course</summary>' + how + "</details>")
  return page("ML Compilers From Zero — a free course on machine learning compilers", body, 0, "modules")

def portfolio(mods):
  P = lambda i: mods[i]["project"]
  def li(i, sub):
    return (f'<li><a href="modules/{i:02d}.html"><span class="num">{i:02d}</span>{E(P(i)["title"])}</a>'
            f'<p>{E(sub)}</p></li>')
  by = lambda t: [i for i in sorted(mods) if mods[i].get("project", {}).get("track") == t]
  def sec(h, intro, ids, sub):
    if not ids: return ""
    return f'<h2>{h}</h2><p>{intro}</p><ol class="pf">' + "".join(li(i, sub(i)) for i in ids) + "</ol>"
  ex = lambda i: P(i).get("rubric", {}).get("exceptional", "")
  kv = lambda i: (P(i)["version"] + " adds " + P(i)["adds"] + ".") if P(i).get("version") else "Create the repo."
  body = ('<h1>Portfolio</h1><p class="lede">Two kinds of projects. <b>kiln</b> is one system you grow through the whole course: a small ML library with its own compiler, ending with a GPT trained on your own GPU. '
          '<b>Skill projects</b> are done once each and teach things kiln does not cover. Every kiln version is complete, tested and publishable on its own.</p>'
          + sec("kiln, version by version", "Tag each version in your kiln repo. If an earlier version is too messy to build on, refactor it before you move on; that is part of the work.", by("setup") + by("main"), kv)
          + sec("Skill projects", "One repo each, or folders in one monorepo. Below each is the bar for exceptional work.", by("skill"), ex)
          + sec("Capstone", "One capstone in three phases. Module 40 adds a research track.", by("capstone"), ex)
          + sec("Optional projects", "For readers who want these specialisms.", by("optional"), ex)
          + '<h2>How to present it</h2><ul class="how"><li>A README for every kiln version and skill project: how to run it, results tables and plots.</li>'
          '<li>A write-up for each on your blog or notes site. Explain the why, the measurements and what failed. This is the strongest signal you can send.</li>'
          '<li>Pin kiln first, then your best two or three skill projects (usually a GPU kernel worklog and mycc).</li></ul>')
  return page("Portfolio · ML Compilers From Zero", body, 0, "portfolio")

def md_to_html(md):
  """tiny markdown subset for README -> assignments page"""
  out, code, lst, tbl = [], False, None, []
  def inline(s):
    s = E(s)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    # one pass, so a URL inside [text](url) is never linked a second time
    s = re.sub(r'\[([^\]]+)\]\((https?://[^)\s]+)\)|(?<![">])(https?://[^\s<)*]+)',
               lambda m: f'<a href="{m[2]}">{m[1]}</a>' if m[2] else f'<a href="{m[3]}">{m[3]}</a>', s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"\*([^*]+)\*", r"<i>\1</i>", s)
    return s
  def flush():
    nonlocal lst, tbl
    if lst: out.append(f"<{lst}>" + "".join(items) + f"</{lst}>"); lst = None
    if tbl:
      rows = [r for r in tbl if not re.match(r"^\|[-| ]+\|$", r)]
      cells = lambda r: [c.strip() for c in r.strip("|").split("|")]
      h = "".join(f"<th>{inline(c)}</th>" for c in cells(rows[0]))
      b = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in cells(r)) + "</tr>" for r in rows[1:])
      out.append(f'<div class="tw"><table><tr>{h}</tr>{b}</table></div>'); tbl = []
  items = []
  for line in md.splitlines():
    if line.startswith("```"):
      flush()
      if code: out[-1] = out[-1].rstrip("\n") + "</pre>"
      else: out.append("<pre>")
      code = not code; continue
    if code: out[-1] += E(line) + "\n"; continue
    if line.startswith("|"): tbl.append(line); continue
    m = re.match(r"^(#{1,3}) (.*)", line)
    if m: flush(); lvl = len(m[1]) + (0 if len(m[1]) > 1 else 0); out.append(f"<h{lvl}>{inline(m[2])}</h{lvl}>"); continue
    m = re.match(r"^\s*(?:- |(\d+)\. )(.*)", line)
    if m:
      kind = "ol" if m[1] else "ul"
      if lst != kind: flush(); lst = kind; items = []
      items.append(f"<li>{inline(m[2])}</li>"); continue
    if line.strip() == "---": flush(); out.append("<hr>"); continue
    if not line.strip(): flush(); continue
    flush(); out.append(f"<p>{inline(line)}</p>")
  flush()
  return "\n".join(out)

def assignments():
  md = open(os.path.join(ROOT, "README.md")).read()
  md = md[md.index("\n## "):]  # skip H1, website link and repo blurb
  intro = ('<h1>Assignments</h1><p class="lede">The compiler you build across Part III. Get the starter repo, which has the specs, test suites and a test runner:</p>'
           '<pre>git clone https://github.com/jsivark/ml-compilers-course.git\ncd ml-compilers-course\npython3 run_tests.py 1   # runs ./compile on tests/week01</pre>')
  return page("Assignments · ML Compilers From Zero", intro + md_to_html(md), 0, "assign")

def static(name):
  return open(os.path.join(ROOT, "site", name)).read()

def main():
  mods = load()
  if PREVIEW:
    for d in (0, 1):
      up = "../" * d
      groups = "".join(
        f'<li><p>{E(pn)} · {E(name)}</p><ol>' + "".join(
          f'<li><a data-mod="{i}" href="{up}modules/{i:02d}.html"><span class="num">{i:02d}</span>{E(mods[i]["title"])}</a></li>' for i in rng if i in mods) + "</ol></li>"
        for pid, pn, name, rng, _ in PARTS)
      MAP[d] = f'<aside class="map" aria-label="Course map"><ol>{groups}</ol></aside>'
  KILN.update({i: m["project"]["version"] for i, m in mods.items() if m.get("project", {}).get("track") == "main"})
  if os.path.exists(OUT): shutil.rmtree(OUT)
  os.makedirs(os.path.join(OUT, "modules"))
  BASE = "https://jsivark.github.io/ml-compilers-course/"
  HOME_D = "A free, self-paced course on machine learning compilers: from Python and C to building your own ML compiler (IR, rewrites, codegen, GPU kernels, Triton). Modelled on CMU 10-411."
  DESC = {f"modules/{i:02d}.html": m.get("why", "").replace("`", "") for i, m in mods.items()}
  def seo(p, s):
    d = E((DESC.get(p) or HOME_D)[:300]); u = BASE + ("" if p == "index.html" else p)
    t = s[s.index("<title>")+7:s.index("</title>")]
    tags = (f'<meta name="description" content="{d}"><link rel="canonical" href="{u}">'
            f'<meta property="og:type" content="website"><meta property="og:title" content="{t}"><meta property="og:description" content="{d}"><meta property="og:url" content="{u}">')
    return s.replace("</title>", "</title>" + tags, 1)
  PAGES = []
  def w(p, s):
    if p.endswith(".html"): s = seo(p, s); PAGES.append(p)
    open(os.path.join(OUT, p), "w").write(s)
  w("style.css", static(STYLE))
  w("favicon.svg", static("favicon.svg"))
  rd = os.path.join(ROOT, "site", "reading")
  if PREVIEW and os.path.isdir(rd): shutil.copytree(rd, os.path.join(OUT, "reading"))  # daily reading card data (raw, no page wrapper)
  if PREVIEW:
    w("app.js", static("app.js"))
    idx = []
    for i, m in mods.items():
      u = f"modules/{i:02d}.html"; mt = f"Module {i:02d} · {m['title']}"
      body_txt = " ".join([m.get("why", ""), m.get("build", ""), m.get("stretch", "")] + m.get("outcomes", []) + m.get("check", []) + m.get("stuck", [])).replace("`", "")
      idx.append({"k": "module", "t": f"{i:02d} {m['title']}", "m": m.get("why", "")[:120].replace("`", ""), "u": u, "x": body_txt})
      for st in m.get("steps", []): idx.append({"k": st.get("kind", "step"), "t": st["title"], "m": mt, "u": u + "#steps", "x": st.get("detail", "").replace("`", "")})
      pr = m.get("project") or {}
      if pr.get("title"): idx.append({"k": "project", "t": pr["title"], "m": mt, "u": u + "#project"})
      for x in m.get("deeper", []) + m.get("solutions", []):
        if x.get("url"): idx.append({"k": x.get("kind", "code"), "t": x["title"] + (" · " + x["by"] if x.get("by") else ""), "m": mt, "u": x["url"]})
    kinds = {"module", "project", "step", "code"} | set(KIND) | set(KN)
    for r in idx:
      if not (re.fullmatch(r"https?://[^\s<>\"'`]+", r["u"]) or re.fullmatch(r"modules/\d\d\.html(#\w+)?", r["u"])):
        raise ValueError(f"search.json: bad url {r['u']!r} in {r['m']!r}")
      if r["k"] not in kinds: raise ValueError(f"search.json: bad kind {r['k']!r} in {r['m']!r}")
    w("search.json", json.dumps(idx, ensure_ascii=False))
    # link previews (hover cards): url -> {t,b,k,n}, from the course's own data
    pv = {}
    def add(u, t, by="", k="", n=""):
      if not u or not re.fullmatch(r"https?://[^\s<>\"'`]+", u): return
      cur = pv.get(u)
      if cur and len(cur.get("n", "")) >= len(n or ""): return
      pv[u] = {k2: v for k2, v in (("t", t), ("b", by), ("k", KIND.get(k) or KN.get(k) or k), ("n", (n or "").replace("`", "")[:320])) if v}
    for i, m in mods.items():
      pv[f"modules/{i:02d}.html"] = {"t": f"Module {i:02d} · {m['title']}", "k": "Module", "n": m.get("why", "").replace("`", "")[:320]}
      for st in m.get("steps", []): add(st.get("url"), st["title"], "", st.get("kind", ""), st.get("detail", ""))
      for x in m.get("deeper", []) + m.get("solutions", []) + [e for e in m.get("extra", []) if isinstance(e, dict)]:
        add(x.get("url"), x.get("title", ""), x.get("by", ""), x.get("kind", ""), x.get("note", "") or x.get("detail", ""))
      for r in (m.get("project") or {}).get("references", []): add(r.get("url"), r.get("title", ""), "", "", "")
    lp_path = os.path.join(ROOT, "site", "link_previews.json")
    lp = json.load(open(lp_path)) if os.path.exists(lp_path) else {}
    safe = lambda v: v if isinstance(v, str) and re.fullmatch(r"https://[^\s<>\"'`]+", v) else ""
    for u, r in lp.items():
      if u in pv and "error" not in r:
        pv[u].update({k2: v for k2, v in (("s", r.get("site", "")), ("st", r.get("title", "")), ("d", r.get("desc", "")),
                      ("i", safe(r.get("img"))), ("ic", safe(r.get("icon"))), ("ty", r.get("type", ""))) if v})
    for u, r in lp.items():  # links that appear only in page text, the library or the footer
      if u not in pv and "error" not in r and r.get("title"):
        pv[u] = {k2: v for k2, v in (("t", r.get("title", "")), ("s", r.get("site", "")), ("d", r.get("desc", "")),
                 ("i", safe(r.get("img"))), ("ic", safe(r.get("icon"))), ("ty", r.get("type", ""))) if v}
      elif u not in pv and "error" not in r:  # page gave no title (e.g. a consent wall): label from the URL
        pu = urllib.parse.urlparse(u); path = urllib.parse.unquote(pu.path).strip("/")
        lab = ("YouTube channel " + path) if "youtube.com" in pu.netloc and path.startswith("@") else \
              ("YouTube playlist" if "youtube.com" in pu.netloc and "list=" in pu.query else (path.split("/")[-1] or pu.netloc))
        pv[u] = {k2: v for k2, v in (("t", lab), ("s", r.get("site", "")), ("ic", safe(r.get("icon"))), ("ty", r.get("type", ""))) if v}
    for pg, (t, d) in {"index.html": ("ML Compilers From Zero", HOME_D),
                       "assignments.html": ("Assignments", "The compiler assignments for Modules 19-29: the ./compile contract, the test folders and how to run them."),
                       "portfolio.html": ("Portfolio", "Every module's portfolio project in one place: kiln versions, skill projects and the capstone."),
                       "projects.html": ("Capstone", "The capstone project: proposal, baseline, ablations and a public technical report."),
                       "library.html": ("Library", "Books, courses, channels and blogs worth keeping beyond the module pages."),
                       "about.html": ("About", "Who the course is for, how it is modelled on CMU 10-411, the license and how to contribute.")}.items():
      pv[pg] = {"t": t, "k": "Page", "n": d[:320]}
    w("previews.json", json.dumps(pv, ensure_ascii=False))
  w(".nojekyll", "")
  w("index.html", index(mods))
  w("assignments.html", assignments())
  w("portfolio.html", portfolio(mods))
  for name, here, title in (("projects.html", "projects", "Capstone"), ("library.html", "library", "Library"), ("about.html", "about", "About")):
    w(name, page(f"{title} · ML Compilers From Zero", static(name), 0, here))
  for i, m in mods.items(): w(f"modules/{i:02d}.html", module_page(m, mods))
  w("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{BASE}{'' if q == 'index.html' else q}</loc></url>\n" for q in PAGES) + "</urlset>\n")
  print(f"built {len(mods)} modules into {OUT}")

if __name__ == "__main__":
  main()
