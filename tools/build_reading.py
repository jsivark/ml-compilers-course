#!/usr/bin/env python3
"""Build the SICP daily-reading data for the front-page reading card.

Usage: python3 tools/build_reading.py /path/to/sarabander/sicp

Reads the CC BY-SA 4.0 HTML5 edition of SICP (Andres Raba's edition,
github.com/sarabander/sicp) and writes:

  site/reading/sicp/index.json   book metadata and the ordered list of parts
  site/reading/sicp/NNNN.html    one cleaned HTML fragment per daily part
  site/reading/sicp/fig/...      the figures those fragments reference

A part is about two printed pages (~1300 words or less). Fragments carry no
inline styles or scripts (the site's CSP forbids them), no index anchors, and
renumbered per-part footnotes. Stdlib only; no network.
"""
import html
import json
import math
import os
import re
import shutil
import statistics
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

XH = "{http://www.w3.org/1999/xhtml}"
MML = "{http://www.w3.org/1998/Math/MathML}"
XMLNS = "{http://www.w3.org/XML/1998/namespace}"

BOOK = "Structure and Interpretation of Computer Programs"
AUTHORS = "Harold Abelson and Gerald Jay Sussman with Julie Sussman"
LICENSE = "CC BY-SA 4.0"
LICENSE_URL = "https://creativecommons.org/licenses/by-sa/4.0/"
SOURCE = "https://sarabander.github.io/sicp/"
BOOK_HTML = SOURCE + "html/"

MAX_WORDS = 1300
TARGET = 1000          # preferred part size when a unit has to be split
SHORT = 500            # a unit shorter than this shares a part with the next unit if both fit
CODE_LINE_WORDS = 4
FIG_PREFIX = "reading/sicp/fig/"   # img src, relative to the site root

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "reading", "sicp")

WARN = []


def warn(msg):
  WARN.append(msg)


def local(tag):
  return tag.split("}", 1)[1] if "}" in tag else tag


def ns(tag):
  return tag[1:].split("}", 1)[0] if tag.startswith("{") else ""


def cls(el):
  return (el.get("class") or "").split()


def words(text):
  return len(re.findall(r"[A-Za-z0-9À-ɏ][\w’'\-.]*", text))


# ---------------------------------------------------------------- reading the book

def file_order(htmldir):
  files = []
  for ch in range(1, 6):
    files.append(f"Chapter-{ch}.xhtml")
    sec = 1
    while os.path.exists(os.path.join(htmldir, f"{ch}_002e{sec}.xhtml")):
      files.append(f"{ch}_002e{sec}.xhtml")
      sec += 1
  return files


def heading_info(el):
  """(level, number, title) for a chapter/section/subsection heading, else None."""
  if el.tag not in (XH + "h2", XH + "h3", XH + "h4"):
    return None
  c = cls(el)
  if not ({"chapter", "section", "subsection"} & set(c)):
    return None
  num = title = ""
  for sp in el:
    sc = cls(sp)
    if "chapnum" in sc or "secnum" in sc:
      num = "".join(sp.itertext()).strip()
    elif "chaptitle" in sc or "sectitle" in sc:
      title = " ".join("".join(sp.itertext()).split())
  return {"h2": 1, "h3": 2, "h4": 3}[local(el.tag)], num, title


class Block:
  """One top-level block of body text (paragraph, code, figure, ...)."""
  def __init__(self, el, file):
    self.els = [el]        # leading id-only anchors are glued to the block that follows
    self.file = file
    self.heading = None    # set for synthetic unit-heading blocks
    self.glue_prev = False  # True: keep with the previous block
    self.weight = 0
    self.prose = 0


def is_anchor_only(el):
  return el.tag == XH + "a" and not el.get("href") and not len(el) and not (el.text or "").strip()


def load_file(htmldir, fname):
  tree = ET.parse(os.path.join(htmldir, fname))
  body = tree.getroot().find(XH + "body")
  section = body.find(XH + "section")
  notes = {}
  units = []      # list of dicts: sec,title,level,file,blocks
  pending = []    # anchors waiting for the next block
  for el in list(section):
    c = cls(el)
    tag = local(el.tag)
    if (el.tail or "").strip():
      warn(f"{fname}: top-level text after <{tag}> kept with that block: {(el.tail or '').strip()[:40]!r}")
    if tag == "nav" or (tag == "span" and "jump" in c):
      continue
    if tag == "div" and "footnote" in c:
      for fn in el:
        if fn.tag == XH + "div" and fn.get("id", "").startswith("FOOT"):
          notes[fn.get("id")] = fn
      continue
    if is_anchor_only(el):
      if el.get("id") in ("pagetop", "pagebottom"):
        continue
      pending.append(el)
      continue
    h = heading_info(el)
    if h:
      level, num, title = h
      units.append({"level": level, "sec": num, "title": title, "file": fname,
                    "anchors": [a.get("id") for a in pending], "blocks": []})
      pending = []
      continue
    if not units:
      warn(f"{fname}: <{tag}> before the first heading skipped")
      continue
    b = Block(el, fname)
    b.els = pending + [el]
    pending = []
    units[-1]["blocks"].append(b)
  return units, notes


# ---------------------------------------------------------------- weights

def code_lines(el):
  text = "".join(el.itertext())
  return sum(1 for ln in text.split("\n") if ln.strip())


def prose_words(el, notes, fn_seen):
  """Prose words in el, plus words in footnotes it references (not seen before)."""
  total = 0
  code = 0
  def walk(e):
    nonlocal total, code
    t = e.tag
    if t == XH + "pre":
      code += code_lines(e)
      return
    if t.startswith(MML):
      leaves = sum(1 for x in e.iter() if (x.text or "").strip())
      total_math[0] += leaves
      return
    if t == XH + "a" and "footnote_link" in cls(e):
      fid = (e.get("href") or "")[1:]
      if fid in notes and fid not in fn_seen:
        fn_seen.add(fid)
        fn = notes[fid]
        for ch in fn:
          walk(ch)
      return
    if t == XH + "a" and "footnote_backlink" in cls(e):
      return
    if e.text:
      total += words(e.text)
    for ch in e:
      walk(ch)
      if ch.tail:
        total += words(ch.tail)
  total_math = [0]
  walk(el)
  return total, code, total_math[0]


def weigh(block, notes):
  seen = set()
  p = c = m = 0
  for el in block.els:
    a, b, d = prose_words(el, notes, seen)
    p, c, m = p + a, c + b, m + d
  block.prose = p
  block.weight = p + CODE_LINE_WORDS * c + m // 4


# ---------------------------------------------------------------- partitioning

def ends_open(block):
  """A paragraph that leads into the code/math that follows (no closing punctuation)."""
  el = block.els[-1]
  if el.tag != XH + "p":
    return False
  text = "".join(el.itertext()).rstrip()
  return not text.endswith((".", "?", "!", "”", ")", "’"))


def partition(blocks):
  """Split blocks into the fewest balanced parts with each part <= MAX_WORDS."""
  w = [b.weight for b in blocks]
  total = sum(w)
  n = len(blocks)
  if total <= MAX_WORDS or n == 1:
    return [blocks]
  # cost of cutting before block i
  cut_cost = [0.0] * (n + 1)
  allowed = [True] * (n + 1)
  for i in range(1, n):
    b, prev = blocks[i], blocks[i - 1]
    if b.glue_prev:
      allowed[i] = False
    tag = local(b.els[-1].tag)
    if prev.heading is not None or local(prev.els[-1].tag) == "h5":
      allowed[i] = False          # never strand a heading at the end of a part
    elif b.heading is not None:
      cut_cost[i] = -40000.0      # cutting at a unit boundary is best
    elif local(b.els[0].tag) == "h5" or (len(b.els) > 1 and local(b.els[-1].tag) == "h5"):
      cut_cost[i] = -15000.0      # cutting at a sub-heading is good
    elif tag in ("div", "pre", "math") and ends_open(prev):
      cut_cost[i] = 60000.0       # keep "as follows:" with its code
  prefix = [0]
  for x in w:
    prefix.append(prefix[-1] + x)
  k0 = math.ceil(total / MAX_WORDS)
  for slack in (1.0, 1.06, 1.15, 10.0):
    limit = MAX_WORDS * slack
    for k in range(k0, k0 + 4):
      target = total / k
      INF = float("inf")
      # dp[j][i]: best cost for first i blocks in j parts
      dp = [[INF] * (n + 1) for _ in range(k + 1)]
      back = [[-1] * (n + 1) for _ in range(k + 1)]
      dp[0][0] = 0.0
      for j in range(1, k + 1):
        for i in range(1, n + 1):
          if i < n and not allowed[i]:
            continue
          best, arg = INF, -1
          for s in range(i - 1, -1, -1):
            size = prefix[i] - prefix[s]
            if size > limit and i - s > 1:
              break
            if dp[j - 1][s] == INF or (s > 0 and not allowed[s]):
              continue
            cost = dp[j - 1][s] + (size - target) ** 2 + (cut_cost[s] if s > 0 else 0)
            if cost < best:
              best, arg = cost, s
          dp[j][i], back[j][i] = best, arg
      if dp[k][n] < INF:
        cuts, i = [], n
        for j in range(k, 0, -1):
          s = back[j][i]
          cuts.append((s, i))
          i = s
        cuts.reverse()
        parts = [blocks[s:e] for s, e in cuts]
        if slack > 1.0:
          warn(f"{blocks[0].file}: split needed slack {slack} ({[sum(b.weight for b in p) for p in parts]})")
        return parts
  warn(f"{blocks[0].file}: could not partition; leaving whole")
  return [blocks]


# ---------------------------------------------------------------- rendering

ALLOWED = {"p", "em", "i", "b", "strong", "code", "var", "sup", "sub", "blockquote", "ul", "ol",
           "li", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption", "br", "abbr",
           "cite", "dfn", "kbd", "samp", "small", "h5", "figure", "figcaption", "img", "a"}
UNWRAP = {"span", "div", "section", "object", "font", "u", "tt"}
VOID = {"br", "img", "hr", "mspace", "none", "mprescripts", "malignmark"}


class Renderer:
  def __init__(self, num, htmldir, id_part, link_targets, figs):
    self.num = num
    self.pid = f"{num:04d}"
    self.htmldir = htmldir
    self.id_part = id_part
    self.link_targets = link_targets
    self.figs = figs
    self.notes = {}
    self.fn_order = []     # source ids, in reference order
    self.fn_file = {}

  def lid(self, sid):
    return f"r{self.pid}-{sid}"

  def esc(self, s):
    return html.escape(s or "", quote=False)

  def attr(self, k, v):
    return f' {k}="{html.escape(v, quote=True)}"'

  def children(self, el, file):
    out = [self.esc(el.text)]
    for ch in el:
      out.append(self.node(ch, file))
      out.append(self.esc(ch.tail))
    return "".join(out)

  def pre_text(self, el):
    out = [self.esc(el.text)]
    for ch in el:
      if ch.tag.startswith(MML):
        out.append(self.math(ch))
      elif ch.tag == XH + "i":
        out.append("<i>" + self.pre_text(ch) + "</i>")
      else:
        out.append(self.pre_text(ch))
      out.append(self.esc(ch.tail))
    return "".join(out)

  def pre(self, el, kind):
    body = self.pre_text(el).rstrip("\n")
    if body.startswith("\n"):
      body = "\n" + body
    return f'<pre class="{kind}">{body}</pre>'

  def math(self, el):
    t = local(el.tag)
    attrs = ""
    for k, v in el.attrib.items():
      lk = local(k).lower()
      if lk.startswith("on") or lk in ("style", "href", "id", "src") or ns(k):
        continue
      attrs += self.attr(lk, v)
    if t == "math":
      attrs = ' xmlns="http://www.w3.org/1998/Math/MathML"' + attrs
    inner = self.esc(el.text)
    for ch in el:
      inner += self.math(ch) if ch.tag.startswith(MML) else self.node(ch, None)
      inner += self.esc(ch.tail)
    if t in VOID and not inner.strip():
      return f"<{t}{attrs}/>"
    return f"<{t}{attrs}>{inner}</{t}>"

  def link(self, el, file):
    href = el.get("href") or ""
    c = cls(el)
    inner = self.children(el, file)
    if "footnote_link" in c and href.startswith("#"):
      sid = href[1:]
      if sid not in self.notes_by_file[file]:
        warn(f"{file}: footnote {sid} not found")
        return ""
      key = (file, sid)
      if key not in self.fn_order:
        self.fn_order.append(key)
      k = self.fn_order.index(key) + 1
      return (f'<a class="rfn" href="#fn-{self.pid}-{k}" id="fr-{self.pid}-{k}" '
              f'aria-label="Note {k}"><sup>{k}</sup></a>')
    if "footnote_backlink" in c:
      return ""
    if re.match(r"https?://", href):
      return f'<a href="{html.escape(href)}" target="_blank" rel="noopener">{inner}</a>'
    m = re.match(r"^([A-Za-z0-9_\-]+\.xhtml)?(#[^\s\"'<>]*)?$", href)
    if not m or not href:
      if href:
        warn(f"{file}: dropped odd link {href!r}")
      return inner
    page, frag = m.group(1), m.group(2) or ""
    if page:
      return (f'<a href="{BOOK_HTML}{page}{html.escape(frag)}" target="_blank" '
              f'rel="noopener">{inner}</a>')
    sid = frag[1:]
    where = self.id_part.get((file, sid))
    if where == self.num:
      return f'<a href="#{self.lid(sid)}">{inner}</a>'
    if where is not None:
      return (f'<a href="{BOOK_HTML}{file}{html.escape(frag)}" target="_blank" '
              f'rel="noopener">{inner}</a>')
    return inner   # page-internal navigation anchors (#pagetop, ...)

  def figure(self, el, file):
    obj = next((x for x in el.iter() if x.tag in (XH + "object", XH + "img")), None)
    fid = ""
    for a in el.iter(XH + "a"):
      if a.get("id", "").startswith("Figure-"):
        fid = a.get("id")
    cap_el = el.find(XH + "figcaption")
    cap = ""
    label = ""
    if cap_el is not None:
      cap = "".join(self.node(ch, file) + self.esc(ch.tail) for ch in cap_el) or self.esc(cap_el.text)
      txt = " ".join("".join(cap_el.itertext()).split())
      mm = re.match(r"(Figure\s+[\d.]+)", txt)
      label = mm.group(1) if mm else txt[:80]
    img = ""
    if obj is not None:
      src = obj.get("data") or obj.get("src") or ""
      if not src.startswith("fig/") or ".." in src:
        warn(f"{file}: unexpected figure source {src!r}")
      else:
        self.figs.add(src)
        alt = obj.get("alt") or label or ("Figure " + fid.replace("Figure-", "").replace("_002e", ".")) or "Figure"
        size = ""
        st = obj.get("style") or ""
        mw = re.search(r"width:\s*([\d.]+)ex", st)
        mh = re.search(r"height:\s*([\d.]+)ex", st)
        if mw and mh:
          size = self.attr("width", str(round(float(mw.group(1)) * 9))) + \
                 self.attr("height", str(round(float(mh.group(1)) * 9)))
        img = (f'<img src="{html.escape(FIG_PREFIX + src[4:])}"' + self.attr("alt", alt) +
               size + ' loading="lazy" decoding="async"/>')
    else:
      warn(f"{file}: figure without image")
    idattr = ""
    if fid and fid in self.link_targets and self.id_part.get((file, fid)) == self.num:
      idattr = self.attr("id", self.lid(fid))
    capt = f"<figcaption>{cap}</figcaption>" if cap else ""
    return f'<figure class="rfig"{idattr}>{img}{capt}</figure>'

  def node(self, el, file):
    if not isinstance(el.tag, str):
      return ""
    if el.tag.startswith(MML):
      return self.math(el)
    t = local(el.tag)
    c = cls(el)
    if t in ("script", "style", "link", "meta", "nav", "title", "head", "noscript", "iframe", "form",
             "input", "button", "embed"):
      return ""
    if t == "div" and "lisp" in c:
      pre = el.find(XH + "pre")
      return self.pre(pre if pre is not None else el, "lisp")
    if t == "div" and "example" in c:
      pre = el.find(XH + "pre")
      return self.pre(pre if pre is not None else el, "example")
    if t == "pre":
      return self.pre(el, "lisp" if "lisp" in c else "example")
    if t == "div" and "text-align: center" in (el.get("style") or ""):
      return f'<p class="rcenter">{self.children(el, file)}</p>'
    if t == "figure":
      return self.figure(el, file)
    if t == "a":
      if el.get("href"):
        return self.link(el, file)
      sid = el.get("id") or ""
      inner = self.children(el, file)
      if sid and sid in self.link_targets and self.id_part.get((file, sid)) == self.num:
        return f'<span id="{self.lid(sid)}"></span>' + inner
      return inner
    if t == "h5":
      inner = re.sub(r"^(\s*\d+(?:\.\d+)+)(?=\S)", r"\1 ", self.children(el, file))  # secnum and sectitle spans run together
      return f'<h5 class="rsub">{inner}</h5>'
    if t in UNWRAP:
      return self.children(el, file)
    if t not in ALLOWED:
      warn(f"{file}: unknown element <{t}> unwrapped")
      return self.children(el, file)
    attrs = ""
    if t == "abbr" and el.get("title"):
      attrs += self.attr("title", el.get("title"))
    if t in ("td", "th"):
      for k in ("colspan", "rowspan"):
        if el.get(k):
          attrs += self.attr(k, el.get(k))
    if t == "ol" and el.get("start"):
      attrs += self.attr("start", el.get("start"))
    if t in VOID:
      return f"<{t}{attrs}/>"
    return f"<{t}{attrs}>{self.children(el, file)}</{t}>"

  def footnotes(self):
    if not self.fn_order:
      return ""
    items = []
    k = 0
    while k < len(self.fn_order):    # footnote text may reference further footnotes
      ffile, sid = self.fn_order[k]
      fn = self.notes_by_file[ffile][sid]
      inner = "".join(self.node(ch, ffile) + self.esc(ch.tail) for ch in fn).strip()
      inner = re.sub(r"^<p>\s*", "<p>", inner)
      n = k + 1
      back = f' <a class="rback" href="#fr-{self.pid}-{n}" aria-label="Back to text">↩</a>'
      if inner.endswith("</p>"):
        inner = inner[:-4] + back + "</p>"
      else:
        inner += back
      items.append(f'<li id="fn-{self.pid}-{n}">{inner}</li>')
      k += 1
    return '<aside class="rnotes" aria-label="Notes"><ol>' + "".join(items) + "</ol></aside>"


# ---------------------------------------------------------------- well-formedness check

class Checker(HTMLParser):
  VOIDS = {"br", "img", "hr", "meta", "link", "input", "wbr", "col", "area", "source"}

  def __init__(self):
    super().__init__(convert_charrefs=True)
    self.stack, self.errors, self.text = [], [], []
    self.skip = 0
    self.bad = []

  def handle_starttag(self, tag, attrs):
    for k, v in attrs:
      if k.startswith("on") or k == "style":
        self.bad.append(f"{tag}[{k}]")
      if k in ("href", "src") and v and re.match(r"\s*(javascript|data|vbscript):", v, re.I):
        self.bad.append(f"{tag}[{k}={v[:20]}]")
    if tag in ("script", "style", "iframe", "object", "embed", "link", "meta"):
      self.bad.append(tag)
    if tag not in self.VOIDS:
      quiet = tag in ("pre", "math", "h4") or dict(attrs).get("class") == "rback"
      self.stack.append((tag, quiet))
      self.skip += quiet

  def handle_startendtag(self, tag, attrs):
    self.handle_starttag(tag, attrs)
    if tag not in self.VOIDS:
      self.skip -= self.stack.pop()[1]

  def handle_endtag(self, tag):
    if tag in self.VOIDS:
      return
    if not self.stack or self.stack[-1][0] != tag:
      self.errors.append(f"</{tag}> with open {[t for t, _ in self.stack[-3:]]}")
      if any(t == tag for t, _ in self.stack):
        while self.stack:
          t, q = self.stack.pop()
          self.skip -= q
          if t == tag:
            break
      return
    self.skip -= self.stack.pop()[1]

  def handle_data(self, data):
    if not self.skip:
      self.text.append(data)


def check_fragment(s):
  c = Checker()
  c.feed(s)
  c.close()
  if c.stack:
    c.errors.append(f"unclosed {c.stack}")
  # rback/rfn markers are not prose
  text = "".join(c.text).replace("↩", "")
  return c.errors, c.bad, text


def source_prose(htmldir, files):
  """Independent count: prose words in the book's body (no code, math, nav, headings)."""
  total = 0
  for f in files:
    s = open(os.path.join(htmldir, f), encoding="utf-8").read()
    s = s[s.index("<body"):]
    s = re.sub(r"<nav.*?</nav>", "", s, flags=re.S)
    s = re.sub(r"<pre.*?</pre>", "", s, flags=re.S)
    s = re.sub(r"<math.*?</math>", "", s, flags=re.S)
    s = re.sub(r"<h[234].*?</h[234]>", "", s, flags=re.S)
    s = re.sub(r'<h4 class="footnotes-heading">.*?</h4>', "", s, flags=re.S)
    s = re.sub(r'<a class="footnote_(back)?link"[^>]*><sup>\d+</sup></a>', "", s)
    s = re.sub(r'<span class="(top|bottom) jump".*?</span>', "", s, flags=re.S)
    s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
    s = re.sub(r"<[^>]+>", " ", s)
    total += words(html.unescape(s))
  return total


# ---------------------------------------------------------------- main

def main():
  if len(sys.argv) != 2:
    sys.exit("usage: build_reading.py /path/to/sicp-clone")
  htmldir = os.path.join(os.path.abspath(sys.argv[1]), "html")
  files = file_order(htmldir)

  units, notes_by_file = [], {}
  chapter = ""
  for f in files:
    us, notes = load_file(htmldir, f)
    notes_by_file[f] = notes
    for u in us:
      if u["level"] == 1:
        chapter = f'{u["sec"]} {u["title"]}'
      u["chapter"] = chapter
      for b in u["blocks"]:
        weigh(b, notes)
      u["weight"] = sum(b.weight for b in u["blocks"])
      units.append(u)

  # group short units with the unit that follows (same chapter)
  groups = []
  i = 0
  while i < len(units):
    g = [units[i]]
    while g[-1]["weight"] < SHORT and i + 1 < len(units) and units[i + 1]["chapter"] == g[0]["chapter"]:
      i += 1
      g.append(units[i])
    groups.append(g)
    i += 1

  parts = []   # dicts: unit, blocks, k, of
  for g in groups:
    flat = []
    for j, u in enumerate(g):
      if j > 0:
        hb = Block(None, u["file"])
        hb.els = [ET.Element(XH + "span")]
        hb.heading = u
        flat.append(hb)
      for b in u["blocks"]:
        b.unit = u
        flat.append(b)
      if j > 0:
        hb.unit = u
    for b in flat:
      if not hasattr(b, "unit"):
        b.unit = g[0]
    if not flat:
      flat_parts = [[]]
    else:
      flat_parts = partition(flat)
    for k, blks in enumerate(flat_parts, 1):
      parts.append({"group": g, "blocks": blks, "k": k, "of": len(flat_parts)})

  # where does each source id end up?
  id_part, link_targets = {}, set()
  for notes in notes_by_file.values():
    for fn in notes.values():
      for x in fn.iter():
        href = x.get("href") or ""
        if href.startswith("#") and "footnote" not in " ".join(cls(x)):
          link_targets.add(href[1:])
  for n, p in enumerate(parts, 1):
    for b in p["blocks"]:
      for el in b.els:
        for x in el.iter():
          if x.get("id"):
            id_part[(b.file, x.get("id"))] = n
          href = x.get("href") or ""
          if href.startswith("#") and "footnote_link" not in cls(x):
            link_targets.add(href[1:])
      if b.heading is not None:
        for a in b.heading["anchors"]:
          id_part[(b.file, a)] = n
    if p["k"] == 1:
      u = p["group"][0]
      for a in u["anchors"]:
        id_part[(u["file"], a)] = n

  # which parts does each unit's text appear in? ("part 2 of 3" is per unit)
  unit_parts = {}
  for n, p in enumerate(parts, 1):
    us = [p["group"][0]] if p["k"] == 1 else []
    us += [b.unit for b in p["blocks"]]
    for u in us:
      lst = unit_parts.setdefault(id(u), [])
      if not lst or lst[-1] != n:
        lst.append(n)

  if os.path.isdir(OUT):
    shutil.rmtree(OUT)
  os.makedirs(OUT)
  with open(os.path.join(OUT, "LICENSE.txt"), "w") as f:  # the terms travel with the files
    f.write('Structure and Interpretation of Computer Programs, second edition,\nby Harold Abelson and Gerald Jay Sussman with Julie Sussman.\nHTML5 edition by Andres Raba: https://github.com/sarabander/sicp\nLicense: CC BY-SA 4.0 — https://creativecommons.org/licenses/by-sa/4.0/\nAdapted for ml-compilers-course: split into daily parts, footnotes renumbered\nper part, markup simplified, figures converted to <img>. These files are\nshared under the same CC BY-SA 4.0 licence.\n')
  figs = set()
  index_parts = []
  out_prose = 0
  sizes = []
  errors = 0
  for n, p in enumerate(parts, 1):
    r = Renderer(n, htmldir, id_part, link_targets, figs)
    r.notes_by_file = notes_by_file
    first = p["blocks"][0] if p["blocks"] else None
    start_unit = first.unit if first is not None else p["group"][0]
    if p["k"] == 1:
      start_unit = p["group"][0]
    out = []
    def head(u, label=""):
      lab = f' <span class="rpart">{label}</span>' if label else ""
      ids = "".join(f'<span id="{r.lid(a)}"></span>' for a in u["anchors"]
                    if a in link_targets and id_part.get((u["file"], a)) == n)
      return (f'<h4 class="rsec">{ids}<span class="rnum">{html.escape(u["sec"])}</span> '
              f'{html.escape(u["title"])}{lab}</h4>')
    up = unit_parts[id(start_unit)]
    uk, uof = up.index(n) + 1, len(up)
    out.append(head(start_unit, f"part {uk} of {uof}" if uof > 1 else ""))
    r.fn_order = []
    for b in p["blocks"]:
      if b.heading is not None:
        if b is not first:
          hp = unit_parts[id(b.heading)]
          out.append(head(b.heading, f"part {hp.index(n) + 1} of {len(hp)}" if len(hp) > 1 else ""))
        continue
      for el in b.els:
        out.append(r.node(el, b.file))
    body = "\n".join(x for x in out if x.strip())
    body += "\n" + r.footnotes() if r.fn_order else ""
    body = re.sub(r"<p>\s*</p>", "", body)
    errs, bad, text = check_fragment(body)
    if errs or bad:
      errors += 1
      warn(f"part {n}: well-formedness {errs[:3]} unsafe {bad[:3]}")
    out_prose += words(text)
    fname = f"{n:04d}.html"
    with open(os.path.join(OUT, fname), "w", encoding="utf-8") as fh:
      fh.write(body + "\n")
    w = sum(b.weight for b in p["blocks"])
    sizes.append(w)
    index_parts.append({"n": n, "sec": start_unit["sec"], "title": start_unit["title"],
                        "chapter": start_unit["chapter"], "part": uk, "of": uof,
                        "words": w, "file": fname})

  for src in sorted(figs):
    dst = os.path.join(OUT, "fig", src[4:])
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copyfile(os.path.join(htmldir, src), dst)

  index = {"book": BOOK, "authors": AUTHORS, "license": LICENSE, "license_url": LICENSE_URL,
           "source": SOURCE, "edition": "HTML5 edition by Andres Raba (github.com/sarabander/sicp)",
           "parts": index_parts}
  with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as fh:
    json.dump(index, fh, ensure_ascii=False, indent=1)
    fh.write("\n")

  src_prose = source_prose(htmldir, files)
  total_bytes = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
  print(f"parts: {len(parts)}  units: {len(units)}")
  print(f"words min/median/max: {min(sizes)}/{int(statistics.median(sizes))}/{max(sizes)}")
  print(f"parts over {MAX_WORDS}: {sum(1 for s in sizes if s > MAX_WORDS)}; under 500: {sum(1 for s in sizes if s < 500)}")
  print(f"figures copied: {len(figs)}")
  print(f"bytes: {total_bytes}")
  print(f"prose words source {src_prose} vs parts {out_prose} ({100.0 * (out_prose - src_prose) / src_prose:+.2f}%)")
  print(f"fragments with errors: {errors}")
  for w_ in WARN:
    print("warning:", w_)


if __name__ == "__main__":
  main()
