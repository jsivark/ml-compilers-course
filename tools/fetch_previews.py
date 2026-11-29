#!/usr/bin/env python3
"""Fetch each course link's own preview data (Open Graph image, title, description, icon)
into site/link_previews.json, which site/build.py merges into docs/previews.json.

  python3 tools/fetch_previews.py           # fetch links not yet cached
  python3 tools/fetch_previews.py --all     # refetch everything

Only metadata is stored; images stay on their own sites and load when a card opens.
"""
import concurrent.futures as cf, glob, html, json, os, re, sys, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "link_previews.json")
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
OKURL = re.compile(r"https://[^\s<>\"'`]+")

def urls():
  seen = set()
  for f in sorted(glob.glob(os.path.join(ROOT, "curriculum", "*.json"))):
    for m in json.load(open(f)):
      items = m.get("steps", []) + m.get("deeper", []) + m.get("solutions", []) + \
              [e for e in m.get("extra", []) if isinstance(e, dict)] + (m.get("project") or {}).get("references", [])
      for x in items:
        u = x.get("url")
        if u and u.startswith("http") and u not in seen: seen.add(u); yield u
  for f in sorted(glob.glob(os.path.join(ROOT, "docs", "**", "*.html"), recursive=True)):  # links in page text, library, footer
    for u in re.findall(r'<a [^>]*href="(https?://[^"]+)"', open(f).read()):
      u = html.unescape(u)
      if u not in seen: seen.add(u); yield u

def meta(doc, *names):
  for n in names:
    for pat in (rf'<meta[^>]+(?:property|name)=["\']{re.escape(n)}["\'][^>]*content=["\']([^"\']*)["\']',
                rf'<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']{re.escape(n)}["\']'):
      m = re.search(pat, doc, re.I)
      if m and m.group(1).strip(): return html.unescape(m.group(1).strip())
  return ""

def clean(s, n): s = re.sub(r"\s+", " ", s or "").strip(); return s[:n] + ("…" if len(s) > n else "")

def absurl(u, base):
  if not u: return ""
  u = urllib.parse.urljoin(base, u)
  return u if OKURL.fullmatch(u) else ""

def fetch(u):
  try:
    req = urllib.request.Request(u, headers={"User-Agent": UA, "Accept": "text/html,*/*;q=0.5"})
    with urllib.request.urlopen(req, timeout=15) as r:
      final = r.geturl(); ctype = r.headers.get("Content-Type", "")
      host = urllib.parse.urlparse(final).hostname or ""
      if "html" not in ctype:
        kind = "PDF" if "pdf" in ctype or u.lower().endswith(".pdf") else ctype.split(";")[0]
        return u, {"site": host, "type": kind}
      doc = r.read(400_000).decode(r.headers.get_content_charset() or "utf-8", "replace")
    head = doc.split("</head>", 1)[0]
    t = meta(head, "og:title", "twitter:title") or (re.search(r"<title[^>]*>(.*?)</title>", head, re.I | re.S) or [None, ""])[1]
    d = meta(head, "og:description", "twitter:description", "description")
    img = absurl(meta(head, "og:image", "og:image:url", "twitter:image", "twitter:image:src"), final)
    ic = re.search(r'<link[^>]+rel=["\'][^"\']*icon[^"\']*["\'][^>]*href=["\']([^"\']+)["\']', head, re.I) or \
         re.search(r'<link[^>]+href=["\']([^"\']+)["\'][^>]*rel=["\'][^"\']*icon[^"\']*["\']', head, re.I)
    rec = {"site": meta(head, "og:site_name") or host, "title": clean(html.unescape(t), 140),
           "desc": clean(d, 300), "img": img, "icon": absurl(ic.group(1), final) if ic else absurl("/favicon.ico", final)}
    return u, {k: v for k, v in rec.items() if v}
  except Exception as e:
    return u, {"error": str(e)[:80]}

def main():
  cache = json.load(open(OUT)) if os.path.exists(OUT) else {}
  todo = [u for u in urls() if "--all" in sys.argv or u not in cache or "error" in cache[u]]
  print(f"fetching {len(todo)} links")
  with cf.ThreadPoolExecutor(16) as ex:
    for i, (u, rec) in enumerate(ex.map(fetch, todo), 1):
      cache[u] = rec
      if i % 100 == 0: print(i)
  json.dump(dict(sorted(cache.items())), open(OUT, "w"), indent=0, ensure_ascii=False)
  ok = sum(1 for v in cache.values() if "error" not in v)
  print(f"{ok}/{len(cache)} ok, {sum(1 for v in cache.values() if v.get('img'))} with an image")

if __name__ == "__main__":
  main()
