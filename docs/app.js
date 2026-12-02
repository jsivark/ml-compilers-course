// Progressive enhancements: search, progress, course map state, daily artwork.
// The site works fully without this file.
(function () {
  var root = document.documentElement;
  root.classList.add("js");

  // ---------- animated favicon (Chrome/Safari draw SVG favicons as still frames) ----------
  (function () {
    var link = document.querySelector('link[rel="icon"]');
    if (!link || /firefox/i.test(navigator.userAgent)) return; // Firefox animates the SVG itself
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var g = c.getContext("2d"); if (!g) return;
    var INK = "#24489c", PAPER = "#f6f3ec", GOLD = "#ffcf5a";
    var lerp = function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    function along(pts, t) { return t < .5 ? lerp(pts[0], pts[1], t * 2) : lerp(pts[1], pts[2], t * 2 - 1); }
    var L = [[5, 5], [11, 16], [5, 27]], R = [[27, 5], [21, 16], [27, 27]];
    function frame(now) {
      var p = (now % 2000) / 2000, ph = (now % 1000) / 1000 * Math.PI * 2;
      g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 32, 32);
      g.fillStyle = INK; g.beginPath(); g.roundRect ? g.roundRect(0, 0, 32, 32, 7) : g.rect(0, 0, 32, 32); g.fill();
      g.strokeStyle = PAPER; g.lineWidth = 1.8; g.lineCap = "round";
      [L, R].forEach(function (k) { g.beginPath(); g.moveTo(k[0][0], k[0][1]); g.lineTo(k[1][0], k[1][1]); g.lineTo(k[2][0], k[2][1]); g.stroke(); });
      g.strokeStyle = GOLD; g.beginPath(); // the photon: a travelling wave between the vertices
      for (var x = 11; x <= 21; x += .25) { var y = 16 + 1.8 * Math.sin((x - 11) / 10 * Math.PI * 3 - ph) * Math.sin((x - 11) / 10 * Math.PI); x == 11 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke();
      g.fillStyle = GOLD; [L, R].forEach(function (k) { var q = along(k, p); g.beginPath(); g.arc(q[0], q[1], 1.6, 0, 7); g.fill(); });
      g.fillStyle = PAPER; [[11, 16], [21, 16]].forEach(function (n) { g.beginPath(); g.arc(n[0], n[1], 1.6, 0, 7); g.fill(); });
      link.href = c.toDataURL("image/png");
    }
    setInterval(function () { if (!document.hidden) frame(performance.now()); }, 80);
  })();
  var base = document.querySelector('meta[name="base"]').content; // "" or "../"
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  // ---------- copy buttons on code blocks ----------
  document.querySelectorAll("pre").forEach(function (pre) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "copy"; b.textContent = "Copy"; b.setAttribute("aria-label", "Copy code");
    b.addEventListener("click", function () {
      var txt = (pre.querySelector("code") || pre).innerText;
      var ok = function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1500); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(ok, function () {});
      else { var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); ok(); } catch (e) {} ta.remove(); }
    });
    pre.classList.add("has-copy"); pre.appendChild(b);
  });

  // ---------- link previews (hover cards, like Wikipedia) ----------
  (function () {
    if (!window.matchMedia || !matchMedia("(hover: hover) and (pointer: fine)").matches) return; // mouse only
    var data = null, card = null, timer = null, cur = null;
    function load() {
      if (data) return Promise.resolve(data);
      return fetch(base + "previews.json").then(function (r) { return r.json(); }).then(function (d) { return (data = d); });
    }
    function key(a) {
      var h = a.getAttribute("href") || "";
      if (/^https?:\/\//.test(h)) return h;
      if (a.origin !== location.origin) return null;
      var m = a.pathname.match(/(modules\/\d\d\.html|[a-z]+\.html)$/) || (/\/$/.test(a.pathname) ? [0, "index.html"] : null);
      return m ? m[1] : null;
    }
    function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
    function show(a, p, k) {
      if (!card) { card = document.createElement("div"); card.className = "pv"; card.setAttribute("role", "tooltip");
        card.addEventListener("mouseleave", hide); document.body.appendChild(card); }
      var ext = /^https?:/.test(k), site = p.s || (ext ? host(k) : "");
      card.innerHTML =
        (p.i ? '<div class="pv-img"><img alt="" referrerpolicy="no-referrer" src="' + esc(p.i) + '"></div>' : "") +
        '<div class="pv-body"><div class="pv-k">' + (p.ic ? '<img class="pv-ic" alt="" referrerpolicy="no-referrer" src="' + esc(p.ic) + '">' : "") +
        esc([site, p.ty].filter(Boolean).join(" · ") || p.k || "") + "</div>" +
        '<div class="pv-t">' + esc(p.st || p.t) + "</div>" +
        (p.d ? '<p class="pv-d">' + esc(p.d) + "</p>" : "") +
        (p.n ? '<p class="pv-n"><b>' + esc(p.k ? p.k + " in this course" : "In this course") + ":</b> " + esc(p.n) + (p.n.length >= 320 ? "…" : "") + "</p>" : "") +
        "</div>";
      card.querySelectorAll("img").forEach(function (im) {
        im.addEventListener("error", function () { (im.closest(".pv-img") || im).remove(); });
        im.addEventListener("load", function () { place(a); });
      });
      card.classList.add("on"); place(a);
    }
    function place(a) {
      if (!card || cur !== a) return;
      var r = a.getBoundingClientRect(), w = Math.min(380, innerWidth - 32);
      card.style.width = w + "px";
      card.style.left = Math.max(16, Math.min(r.left + scrollX, scrollX + innerWidth - w - 16)) + "px";
      var hdr = 64, spaceBelow = innerHeight - r.bottom - 8, spaceAbove = r.top - hdr - 8;
      card.classList.remove("compact");
      if (card.offsetHeight > Math.max(spaceBelow, spaceAbove)) card.classList.add("compact"); // shorter image if it would not fit
      var h = card.offsetHeight;
      var top = (h <= spaceBelow || spaceBelow >= spaceAbove) ? r.bottom + 8 : r.top - h - 8;
      top = Math.max(hdr, Math.min(top, innerHeight - h - 8)); // keep it on screen, below the header
      card.style.top = top + scrollY + "px";
    }
    function hide() { clearTimeout(timer); cur = null; if (card) card.classList.remove("on"); }
    document.addEventListener("mouseover", function (e) {
      var a = e.target.closest && e.target.closest("a[href]:not(header.top a):not(.pv a):not(.search a)"); if (!a || a === cur) return;
      var k = key(a); if (!k) return;
      cur = a; clearTimeout(timer);
      timer = setTimeout(function () { load().then(function (d) { if (cur === a && d[k]) show(a, d[k], k); }); }, 450);
    });
    document.addEventListener("mouseout", function (e) {
      var a = e.target.closest && e.target.closest("a[href]:not(header.top a):not(.pv a):not(.search a)");
      var to = e.relatedTarget;
      if (a && a === cur && !(to && (a.contains(to) || (card && card.contains(to))))) hide(); // moving within the link or onto the card keeps it open
    });
    addEventListener("scroll", hide, { passive: true });
  })();

  // ---------- progress ----------
  var done = store.get("done", {});
  // Module 2 (C++) was inserted in Nov 2026: shift progress saved under the old numbering once.
  if (!store.get("numbering41", false)) {
    var moved = {};
    Object.keys(done).forEach(function (k) { var n = +k; moved[n >= 2 ? n + 1 : n] = done[k]; });
    done = moved; store.set("done", done); store.set("numbering41", true);
  }
  function paintProgress() {
    document.querySelectorAll("a[data-mod]").forEach(function (a) {
      a.classList.toggle("done", !!done[a.dataset.mod]);
    });
    var n = Object.keys(done).filter(function (k) { return done[k]; }).length;
    document.querySelectorAll("[data-progress]").forEach(function (el) {
      el.textContent = n ? n + " of 41 modules done" : "";
    });
    document.querySelectorAll("[data-part-progress]").forEach(function (el) {
      var ids = el.dataset.partProgress.split(","), k = ids.filter(function (i) { return done[i]; }).length;
      el.textContent = k ? k + "/" + ids.length : "";
    });
    var b = document.querySelector(".mark");
    if (b) { var on = !!done[b.dataset.mod]; b.classList.toggle("on", on); b.textContent = on ? "✓ Done" : "Mark module done"; }
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".mark");
    if (!b) return;
    done[b.dataset.mod] = !done[b.dataset.mod];
    store.set("done", done);
    paintProgress();
  });
  paintProgress();

  // ---------- "Ready to move on" checkboxes ----------
  var ready = store.get("ready", {});
  var boxes = document.querySelectorAll("input.rd");
  function paintReady() {
    var n = Array.prototype.filter.call(boxes, function (x) { return x.checked; }).length;
    var all = boxes.length && n === boxes.length;
    var note = document.querySelector(".rd-all"); if (note) note.hidden = !all;
    var bar = document.querySelector(".rbar span"); if (bar) bar.style.width = (boxes.length ? 100 * n / boxes.length : 0) + "%";
    var t = document.querySelector(".rtxt"); if (t) t.textContent = n + " of " + boxes.length + " true";
  }
  boxes.forEach(function (x) {
    x.checked = !!ready[x.dataset.k];
    x.addEventListener("change", function () { if (x.checked) ready[x.dataset.k] = true; else delete ready[x.dataset.k]; store.set("ready", ready); paintReady(); });
  });
  paintReady();

  // ---------- module page: collapsible sections + "On this page" navigator ----------
  (function () {
    var main = document.querySelector("main"), toc = main && main.querySelector(".toc");
    if (!toc) return;
    var mod = (document.querySelector(".mark") || {}).dataset; mod = mod ? mod.mod : location.pathname;
    var colAll = store.get("collapsed", {}), col = colAll[mod] || {};
    var NAMES = { steps: "Steps", build: "Build", project: "Project", help: "Help", deeper: "Go deeper", stretch: "Stretch project" };
    var SKIP = { outcomes: 1 };
    var secs = [], cur = null;
    Array.prototype.slice.call(main.children).forEach(function (el) {
      if (el.matches("nav.pn")) { cur = null; return; }
      if (el.tagName === "H2" || el.matches("section.proj")) {
        var h = el.tagName === "H2" ? el : el.querySelector("h2");
        if (!h) return;
        var id = el.id || h.id || (/after this module/i.test(h.textContent) ? "outcomes" : "sec" + secs.length);
        cur = { el: el, h: h, id: id, body: [] }; secs.push(cur); return;
      }
      if (cur && cur.el.tagName === "H2") cur.body.push(el);
    });
    secs.forEach(function (s) {
      var box, inner = document.createElement("div"), body = document.createElement("div");
      body.className = "sec-body"; inner.className = "sec-in"; body.appendChild(inner);
      if (s.el.tagName === "H2") {
        box = document.createElement("div"); box.className = "sec";
        s.el.parentNode.insertBefore(box, s.el); box.appendChild(s.el);
        s.body.forEach(function (x) { inner.appendChild(x); });
        box.appendChild(body);
      } else { // the project <section>: fold everything after its heading
        box = s.el; box.classList.add("sec");
        var n = s.h.nextSibling, rest = [];
        while (n) { rest.push(n); n = n.nextSibling; }
        rest.forEach(function (x) { inner.appendChild(x); }); box.appendChild(body);
      }
      box.id = s.id; if (s.h.id === s.id) s.h.removeAttribute("id");
      s.box = box;
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "sec-t"; btn.setAttribute("aria-expanded", "true");
      btn.setAttribute("aria-label", "Fold or unfold this section");
      s.h.classList.add("sec-h"); s.h.appendChild(btn);
      s.h.addEventListener("click", function (e) { if (e.target.closest("a")) return; toggle(s, !box.classList.contains("shut"), true); });
      if (col[s.id]) toggle(s, true, false);
    });
    function toggle(s, shut, save) {
      s.box.classList.toggle("shut", shut);
      s.h.querySelector(".sec-t").setAttribute("aria-expanded", String(!shut));
      if (save) { if (shut) col[s.id] = 1; else delete col[s.id]; colAll[mod] = col; store.set("collapsed", colAll); }
      if (s.link) paintRail();
    }
    function openFor(target) {
      secs.forEach(function (s) { if (s.box.contains(target) && s.box.classList.contains("shut")) toggle(s, false, true); });
    }
    function fromHash() { var t = location.hash && document.getElementById(location.hash.slice(1)); if (t) openFor(t); }
    addEventListener("hashchange", fromHash); fromHash();

    // navigator: a rail on wide screens, a floating button + sheet on narrow ones
    var nav = document.createElement("nav"); nav.className = "rail"; nav.setAttribute("aria-label", "On this page");
    nav.innerHTML = '<p class="rail-h">On this page</p><ol></ol><div class="rail-x"><button type="button" data-a="open">Expand all</button><button type="button" data-a="shut">Collapse all</button><a href="#">Top ↑</a></div>';
    var ol = nav.querySelector("ol");
    secs.forEach(function (s) {
      if (SKIP[s.id]) return;
      var li = document.createElement("li");
      li.innerHTML = '<a href="#' + s.id + '"><span class="rail-t"></span><span class="rail-p"></span></a>';
      li.querySelector(".rail-t").textContent = NAMES[s.id] || s.h.firstChild.textContent;
      s.link = li.querySelector("a"); ol.appendChild(li);
    });
    var fab = document.createElement("button"); fab.type = "button"; fab.className = "rail-fab"; fab.setAttribute("aria-label", "On this page");
    fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h10M4 18h13"/></svg>';
    document.body.appendChild(nav); document.body.appendChild(fab);
    fab.addEventListener("click", function () { document.body.classList.toggle("rail-open"); });
    nav.addEventListener("click", function (e) {
      var a = e.target.closest("a"), b = e.target.closest("button");
      if (b) { var shut = b.dataset.a === "shut"; secs.forEach(function (s) { toggle(s, shut, true); }); }
      if (a) { var t = document.getElementById(a.getAttribute("href").slice(1)); if (t) openFor(t); }
      if (a || b) document.body.classList.remove("rail-open");
    });
    document.addEventListener("click", function (e) {
      if (document.body.classList.contains("rail-open") && !e.target.closest(".rail,.rail-fab")) document.body.classList.remove("rail-open");
    });
    function place() {
      var r = main.getBoundingClientRect(), room = innerWidth - r.right;
      var wide = room >= 200;
      document.body.classList.toggle("rail-side", wide);
      nav.style.left = wide ? (r.right + 28) + "px" : "";
    }
    function paintRail() {
      var y = 130, act = null;
      secs.forEach(function (s) { if (s.box.getBoundingClientRect().top < y) act = s; });
      if (!act) act = secs[0];
      secs.forEach(function (s) {
        if (!s.link) return;
        if (SKIP[act.id]) act = secs.filter(function (x) { return x.link; })[0];
        s.link.classList.toggle("on", s === act);
        s.link.classList.toggle("folded", s.box.classList.contains("shut"));
        var p = "";
        if (s.id === "project" || s.id === "steps") { var t = s.box.querySelector(".ptxt"); p = t ? t.textContent.replace(" done", "") : ""; }
        if (s.id === "help") { var r = document.querySelector(".rtxt"); p = r ? r.textContent.replace(" true", "") : ""; }
        s.link.querySelector(".rail-p").textContent = p;
      });
    }
    var tick = false;
    addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(function () { tick = false; paintRail(); }); } }, { passive: true });
    addEventListener("resize", place);
    document.addEventListener("click", function () { setTimeout(paintRail, 0); });
    document.addEventListener("change", function () { setTimeout(paintRail, 0); });
    place(); paintRail();
  })();

  // ---------- steppers (module steps and project steps): done ticks, progress, expand all, deep links ----------
  (function () {
    var lists = document.querySelectorAll(".stepper"); if (!lists.length) return;
    var pdone = store.get("pdone", {});
    var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    lists.forEach(function (box) {
      var list = box.querySelector(".psteps");
      var btns = list.querySelectorAll(".pdone"), all = list.querySelectorAll("details");
      var bar = box.querySelector(".pbar"), txt = box.querySelector(".ptxt"), note = box.querySelector(".pall"), exp = box.querySelector(".pexp");
      function paint(fromClick) {
        var n = 0, cur = null;
        btns.forEach(function (b) {
          var on = !!pdone[b.dataset.k]; if (on) n++;
          var li = b.closest(".pstep");
          b.setAttribute("aria-pressed", on); li.classList.toggle("done", on);
          if (!on && !cur) cur = li;
        });
        list.querySelectorAll(".pstep.now").forEach(function (x) { if (x !== cur) x.classList.remove("now"); });
        if (cur) cur.classList.add("now");
        bar.firstElementChild.style.width = (100 * n / btns.length) + "%"; bar.setAttribute("aria-valuenow", n);
        txt.textContent = n + " of " + btns.length + " done";
        var fin = n === btns.length;
        if (note) note.hidden = !fin;
        if (fin && fromClick && !calm && box.dataset.burst) burst(bar);
      }
      btns.forEach(function (b) {
        b.addEventListener("click", function () {
          var k = b.dataset.k; if (pdone[k]) delete pdone[k]; else pdone[k] = true;
          store.set("pdone", pdone); paint(true);
          // finishing a step closes it and opens the next unfinished one
          var li = b.closest(".pstep");
          if (pdone[k]) { li.querySelector("details").open = false;
            var nx = li.nextElementSibling; while (nx && nx.classList.contains("done")) nx = nx.nextElementSibling;
            if (nx) nx.querySelector("details").open = true; }
        });
      });
      function label() { exp.textContent = Array.prototype.every.call(all, function (d) { return d.open; }) ? "Collapse all" : "Expand all"; }
      exp.addEventListener("click", function () { var open = exp.textContent === "Expand all"; all.forEach(function (d) { d.open = open; }); label(); });
      all.forEach(function (d) { d.addEventListener("toggle", label); });
      paint(false);
      if (!/^#[ps]\d+$/.test(location.hash)) { var first = list.querySelector(".pstep:not(.done) details"); if (first) first.open = true; }
      label();
    });
    function hash() { var m = /^#([ps]\d+)$/.exec(location.hash); if (m) { var li = document.getElementById(m[1]); if (li && li.classList.contains("pstep")) li.querySelector("details").open = true; } }
    addEventListener("hashchange", hash); hash();

    function burst(el) {
      var r = el.getBoundingClientRect(), c = document.createElement("canvas"), g = c.getContext("2d");
      var W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
      c.className = "burst"; c.width = W * dpr; c.height = H * dpr; g.scale(dpr, dpr); document.body.appendChild(c);
      var col = getComputedStyle(el).getPropertyValue("--pc").trim() || getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
      var ps = [], x0 = r.left + r.width, y0 = r.top + r.height / 2;
      for (var i = 0; i < 60; i++) { var a = Math.PI * (1 + i / 60) + (i % 7) * .05, v = 3 + (i * 37 % 11) / 2;
        ps.push({ x: x0, y: y0, vx: Math.cos(a) * v * .9, vy: Math.sin(a) * v - 2, s: 2 + i % 3, c: i % 3 ? col : "#d4a63a" }); }
      var t0 = performance.now();
      (function f(now) { var t = (now - t0) / 1000; g.clearRect(0, 0, W, H);
        ps.forEach(function (p) { p.vy += .18; p.x += p.vx; p.y += p.vy; g.globalAlpha = Math.max(0, 1 - t / 1.2); g.fillStyle = p.c; g.fillRect(p.x, p.y, p.s, p.s * 1.6); });
        if (t < 1.2) requestAnimationFrame(f); else c.remove(); })(t0);
    }
  })();

  // ---------- help: filter the stuck tips ----------
  (function () {
    var q = document.querySelector(".hfilter"); if (!q) return;
    var tips = document.querySelectorAll(".tips .tip"), cnt = document.querySelector(".hcount"), none = document.querySelector(".hnone");
    q.addEventListener("input", function () {
      var w = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), n = 0;
      tips.forEach(function (li) {
        var hit = w.every(function (x) { return li.textContent.toLowerCase().indexOf(x) >= 0; });
        li.hidden = !hit; if (hit) n++;
        var d = li.querySelector("details"); if (d) d.open = !!w.length && hit && n <= 3;
      });
      cnt.textContent = w.length ? n + " of " + tips.length + " tips" : tips.length + " tips";
      none.hidden = n > 0;
    });
  })();

  // ---------- gentle reveal of cards as they scroll in ----------
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".pstep,.tips .tip,.dgrid li,.rc,.deeper ul.extra li,details.xd,.ogrid li,.bcard").forEach(function (el, k) {
      var r = el.getBoundingClientRect(); if (r.top < innerHeight) return; // already on screen: no animation
      el.classList.add("rv"); el.style.transitionDelay = (k % 6) * 40 + "ms"; io.observe(el);
    });
  }

  // ---------- light/dark toggle ----------
  document.addEventListener("click", function (e) {
    if (!e.target.closest(".theme")) return;
    var n = root.dataset.theme == "dark" ? "light" : "dark";
    root.dataset.theme = n;
    try { localStorage.setItem("theme", n); } catch (err) {}
  });

  // ---------- phone menu and course-map drawer ----------
  document.addEventListener("click", function (e) {
    if (e.target.closest(".menu-btn")) { document.body.classList.toggle("menu-open"); return; }
    if (e.target.closest(".map-btn")) { document.body.classList.toggle("map-open"); return; }
    if (document.body.classList.contains("map-open") && !e.target.closest(".map")) document.body.classList.remove("map-open");
  });

  // ---------- search (Cmd/Ctrl+K or "/") ----------
  var idx = null, box = null;
  function openSearch() {
    if (!box) {
      box = document.createElement("div");
      box.className = "search";
      box.innerHTML = '<div class="search-panel" role="dialog" aria-label="Search the course"><input type="search" placeholder="Search modules, topics and resources" aria-label="Search"><ol></ol><p class="search-hint">↑ ↓ to move · Enter to open · Esc to close</p></div>';
      document.body.appendChild(box);
      box.addEventListener("click", function (e) { if (e.target === box) closeSearch(); });
      var input = box.querySelector("input"), list = box.querySelector("ol"), sel = 0, hits = [];
      function render() {
        var q = input.value.trim().toLowerCase();
        if (!idx) { list.innerHTML = "<li class='muted'>Loading…</li>"; return; }
        var words = q.split(/\s+/).filter(Boolean);
        hits = !words.length ? idx.filter(function (r) { return r.k === "module"; }) :
          idx.filter(function (r) { var t = r.s; return words.every(function (w) { return t.indexOf(w) >= 0; }); })
             .sort(function (a, b) { return (a.k === "module" ? 0 : 1) - (b.k === "module" ? 0 : 1); });
        hits = hits.slice(0, 40); sel = Math.min(sel, Math.max(hits.length - 1, 0));
        list.innerHTML = hits.length ? hits.map(function (r, i) {
          var u = String(r.u), ext = /^https?:\/\//i.test(u);
          var href = ext ? u : /^modules\/\d\d\.html(#\w+)?$/.test(u) ? base + u : "#";
          return '<li' + (i === sel ? ' class="sel"' : "") + '><a href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : "") + '><span class="sk">' + esc(r.k) + '</span>' + esc(r.t) + '<span class="sm">' + esc(r.m) + "</span></a></li>";
        }).join("") : "<li class='muted'>No matches</li>";
      }
      input.addEventListener("input", function () { sel = 0; render(); });
      input.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { sel = Math.min(sel + 1, hits.length - 1); render(); e.preventDefault(); }
        else if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); render(); e.preventDefault(); }
        else if (e.key === "Enter") { var a = list.querySelectorAll("a")[sel]; if (a) a.click(); }
      });
      box.render = render;
      fetch(base + "search.json").then(function (r) { return r.json(); }).then(function (d) {
        idx = d.map(function (r) { r.s = (r.t + " " + r.m + " " + (r.x || "")).toLowerCase(); return r; }); render();
      }).catch(function () { list.innerHTML = "<li class='muted'>Search is unavailable offline from file://; it works on the website.</li>"; });
    }
    box.classList.add("open");
    var inp = box.querySelector("input"); inp.value = ""; box.render(); inp.focus();
  }
  function closeSearch() { if (box) box.classList.remove("open"); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  document.addEventListener("keydown", function (e) {
    if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !/input|textarea/i.test(e.target.tagName))) { e.preventDefault(); openSearch(); }
    else if (e.key === "Escape") closeSearch();
  });
  document.querySelectorAll(".search-open").forEach(function (b) { b.addEventListener("click", openSearch); });

  // ---------- daily public-domain artwork (Cleveland Museum of Art open access, CC0) ----------
  // A new random painting each day, fetched live from the museums' open-access APIs.
  if (store.get("art-off", false)) root.classList.add("no-art");
  var today = new Date().toISOString().slice(0, 10);
  var art = store.get("art", null);
  if (art && !art.lic) art = null; // refresh entries saved before credits included date and licence
  // https only, on the museum's own host or a subdomain of it
  function okUrl(u, host) {
    try { var x = new URL(u); return x.protocol === "https:" && (x.hostname === host || x.hostname.slice(-host.length - 1) === "." + host); }
    catch (e) { return false; }
  }
  function okArt(a) { return !!a && okUrl(a.img, "clevelandart.org") && okUrl(a.link, "clevelandart.org"); }
  if (art && !okArt(art)) art = null; // drop a cached record with an unexpected link or image host
  function showArt(a) {
    if (!okArt(a)) return;
    var im = new Image();
    im.onload = function () {
      var bg = document.querySelector(".art-bg");
      bg.style.backgroundImage = 'url("' + a.img.replace(/"/g, "") + '")';
      bg.classList.add("on");
      var who = (a.by || "Unknown artist") + (a.date ? ", " + a.date : "");
      var t = a.title.length > 90 ? a.title.slice(0, 88).replace(/\s+\S*$/, "") + "…" : a.title;
      var text = "<i>" + esc(t) + "</i> · " + esc(who) + " · " + esc(a.src) + " (" + esc(a.lic || "public domain") + ")";
      var line = '<a href="' + esc(a.link) + '" target="_blank" rel="noopener" title="View this artwork on the museum website">' + text + " ↗</a>";
      var c = document.querySelector(".art-credit");
      if (c) c.innerHTML = "Background artwork: " + line + ' · <button type="button" class="art-toggle">' + (root.classList.contains("no-art") ? "show art" : "hide art") + "</button>";
      var cap = document.createElement("a");
      cap.className = "art-cap"; cap.href = a.link; cap.target = "_blank"; cap.rel = "noopener";
      cap.title = "View this artwork on the museum website"; cap.innerHTML = text + " ↗";
      document.body.appendChild(cap);
    };
    im.onerror = function () { if (retries++ < 2) fresh(); };
    im.src = a.img;
  }
  // Only CC0 works (free for any use, no restrictions), from a curated museum collection:
  // a third of the time the curators' highlights (paintings, prints, drawings), otherwise any public-domain painting.
  function api(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function fromCleveland() {
    var pool = Math.random() < 0.35 ? "&highlight=1" : "&type=Painting";
    var u = "https://openaccess-api.clevelandart.org/api/artworks/?cc0=1&has_image=1" + pool + "&fields=title,creators,creation_date,images,url,share_license_status&limit=1";
    return api(u + "&skip=0").then(function (d) {
      var n = d.info.total; if (!n) throw new Error("none");
      return api(u + "&skip=" + Math.floor(Math.random() * n));
    }).then(function (d) {
      var o = d.data[0];
      if (o.share_license_status !== "CC0" || !o.images || !o.images.web) throw new Error("not CC0");
      // skip text pages, fragments and very long or thin images (scrolls, strips) that make poor backgrounds
      var w = +o.images.web.width, h = +o.images.web.height;
      if (/\b(text|folio|fragment|leaf|calligraphy|inscription)\b/i.test(o.title) || (w && h && (w / h > 2.2 || w / h < 0.45))) throw new Error("skip");
      if (!okUrl(o.images.web.url, "clevelandart.org") || !okUrl(o.url, "clevelandart.org")) throw new Error("bad url");
      return { title: o.title, by: (o.creators[0] && o.creators[0].description || "").replace(/\s*\(.*\)$/, ""), date: (o.creation_date || "").replace(/\s*\(.*$/, ""), img: o.images.web.url, link: o.url, src: "Cleveland Museum of Art", lic: "CC0" };
    });
  }
  var retries = 0;
  function fresh() {
    fromCleveland().catch(fromCleveland).catch(fromCleveland).catch(fromCleveland).catch(fromCleveland).then(function (a) { a.day = today; store.set("art", a); showArt(a); }).catch(function () { if (art) showArt(art); });
  }
  if (art && art.day === today && art.src.indexOf("Cleveland") === 0) showArt(art);
  else {
    fresh();
  }
  document.addEventListener("click", function (e) {
    if (!e.target.classList.contains("art-toggle")) return;
    var off = !root.classList.contains("no-art");
    root.classList.toggle("no-art", off); store.set("art-off", off);
    e.target.textContent = off ? "show art" : "hide art";
  });
})();
