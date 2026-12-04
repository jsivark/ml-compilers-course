// Progressive enhancements: search, progress, course map state, daily artwork.
// The site works fully without this file.
(function () {
  var root = document.documentElement;
  root.classList.add("js");
  // December 2026 only: a quiet winter edition (art, snow, pine green, advent card, a star on the favicon)
  var NOW = new Date(), xmas = NOW.getFullYear() === 2026 && NOW.getMonth() === 11;
  if (xmas) root.classList.add("xmas");

  // ---------- animated favicon (Chrome/Safari draw SVG favicons as still frames) ----------
  (function () {
    var link = document.querySelector('link[rel="icon"]');
    if (!link || (!xmas && /firefox/i.test(navigator.userAgent))) return; // Firefox animates the SVG itself
    var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still && !xmas) return;
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var g = c.getContext("2d"); if (!g) return;
    var INK = "#7a2e2a", PAPER = "#f4ecdf", GOLD = "#ffcf5a";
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
      if (xmas) { // a small gold star above the photon, gently twinkling
        var r = 3.3 * (0.88 + 0.12 * Math.sin(now / 420)); g.fillStyle = GOLD; g.beginPath();
        for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; g.lineTo(16 + rr * Math.cos(a), 7.5 + rr * Math.sin(a)); }
        g.closePath(); g.fill();
      }
      link.href = c.toDataURL("image/png");
    }
    if (still) { frame(500); return; }
    setInterval(function () { if (!document.hidden) frame(performance.now()); }, 80);
  })();
  // ---------- snowfall on every page, and stars in dark mode (December only) ----------
  // Flakes and stars fade out over the reading column on wide screens, so text stays clear.
  (function () {
    if (!xmas || !window.requestAnimationFrame) return;
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var cv = document.createElement("canvas"); cv.className = "snow"; cv.setAttribute("aria-hidden", "true");
    var g = cv.getContext("2d"); if (!g) return;
    document.body.appendChild(cv);
    var W = 0, H = 0, dpr = 1, flakes = [], stars = [], color = "#fff", edge = "", starc = "", dark = false, cl = 0, cr = 0;
    function size() {
      dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      var cs = getComputedStyle(root);
      color = cs.getPropertyValue("--snow").trim() || "#fff";
      edge = cs.getPropertyValue("--snow-edge").trim(); if (edge === "none") edge = "";
      starc = cs.getPropertyValue("--star").trim(); dark = !!starc && starc !== "none";
      var col = document.querySelector("main"), r = col && col.getBoundingClientRect();
      if (r && W >= 760 && r.width < W - 120) { cl = r.left - 8; cr = r.right + 8; } else { cl = cr = 0; }
      var n = Math.min(110, Math.round(W / 13));
      while (flakes.length < n) flakes.push(make(true));
      flakes.length = n;
      stars = [];                       // dark mode only: a sky of light stars, some with a sparkle
      if (dark) for (var k = 0, m = Math.min(60, Math.round(W / 26)); k < m; k++)
        stars.push({ x: Math.random() * W, y: Math.random() * H * 0.75, r: 0.7 + Math.random() * 1.2,
                     p: Math.random() * 6.28, sp: 0.0008 + Math.random() * 0.0016, big: Math.random() < 0.25 });
    }
    function clear(x) { // 1 in the margins, fading to 0 over the reading column
      if (!cr) return 1;
      var d = Math.min(x - cl, cr - x); return d <= 0 ? 1 : Math.max(0, 1 - d / 40);
    }
    function star(sx, t) {
      var k = clear(sx.x); if (!k) return;
      var a = k * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * sx.sp + sx.p)));
      g.shadowColor = starc; g.shadowBlur = 6;
      g.globalAlpha = a; g.fillStyle = starc; g.beginPath(); g.arc(sx.x, sx.y, sx.r, 0, 6.29); g.fill();
      if (sx.big) { // a thin four-point sparkle
        var L = 4 + 4 * a; g.strokeStyle = starc; g.lineWidth = 0.8; g.globalAlpha = a * 0.85; g.beginPath();
        g.moveTo(sx.x - L, sx.y); g.lineTo(sx.x + L, sx.y); g.moveTo(sx.x, sx.y - L); g.lineTo(sx.x, sx.y + L); g.stroke();
      }
      g.shadowBlur = 0;
    }
    function make(any) {
      return { x: Math.random() * W, y: any ? Math.random() * H : -6, r: 1 + Math.random() * 2,
               v: 0.2 + Math.random() * 0.45, s: Math.random() * 6.28, w: 0.3 + Math.random() * 0.6 };
    }
    var last = 0;
    function tick(t) {
      requestAnimationFrame(tick);
      if (document.hidden || t - last < 30) return; last = t;
      g.clearRect(0, 0, W, H);
      stars.forEach(function (sx) { star(sx, t); });
      g.fillStyle = color;
      if (edge) { g.shadowColor = edge; g.shadowBlur = 3; g.strokeStyle = edge; g.lineWidth = 0.7; } // light mode: white flakes with a warm rim and soft shadow, so they read on paper
      flakes.forEach(function (f, i) {
        f.y += f.v; f.s += 0.012; f.x += Math.sin(f.s) * f.w * 0.3;
        if (f.y > H + 4) flakes[i] = f = make(false);
        var k = clear(f.x); if (!k) return;
        g.globalAlpha = k * (0.7 + f.r / 10); g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.29); g.fill(); if (edge) g.stroke();
      });
      g.shadowBlur = 0;
    }
    size(); addEventListener("resize", size);
    if (window.matchMedia) { var mq = matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", size); }
    new MutationObserver(size).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    requestAnimationFrame(tick);
  })();
  // ---------- a tiny Santa cap on the "M" of the site title in the top bar, on every page (December only) ----------
  (function () {
    if (!xmas) return;
    var h = document.querySelector(".top .brand"); if (!h || h.textContent.indexOf("ML Compilers") !== 0) return;
    var t = h.firstChild; if (!t || t.nodeType !== 3) return;
    var m = document.createElement("span"); m.className = "cap-m"; m.textContent = t.data.charAt(0);
    t.data = t.data.slice(1); h.insertBefore(m, t);
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 40 32"); svg.setAttribute("class", "scap"); svg.setAttribute("aria-hidden", "true");
    [["path", { d: "M7 23 C9 12 16 4 26 5 C31 5.5 34 9 35 13 C31 10.5 28.5 10.5 27.5 12.5 C28.5 16 30.5 20 32 23 Z", class: "scap-r" }],
     ["path", { d: "M12 14 C16 9 21 7 25 7.5", class: "scap-s" }],
     ["rect", { x: 4, y: 21, width: 31, height: 7.5, rx: 3.75, class: "scap-w" }],
     ["circle", { cx: 35.2, cy: 14.2, r: 3.4, class: "scap-w" }]].forEach(function (d) {
      var e = document.createElementNS(NS, d[0]); for (var k in d[1]) e.setAttribute(k, d[1][k]); svg.appendChild(e);
    });
    m.appendChild(svg);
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
      el.textContent = k ? k + " of " + ids.length + " done" : "";
    });
    var b = document.querySelector(".mark");
    if (b) { var on = !!done[b.dataset.mod]; b.classList.toggle("on", on); b.textContent = on ? "✓ Done" : "Mark module done"; }
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".mark");
    if (!b) return;
    done[b.dataset.mod] = !done[b.dataset.mod];
    store.set("done", done); store.set("last", +b.dataset.mod);
    paintProgress();
    if (done[b.dataset.mod]) document.dispatchEvent(new CustomEvent("course:progress", { detail: b }));
  });
  paintProgress();

  // ---------- front page: continue where you left off ----------
  (function () {
    var box = document.querySelector("[data-continue]"); if (!box) return;
    var pd = store.get("pdone", {}), last = store.get("last", null);
    var links = Array.prototype.slice.call(document.querySelectorAll("#modules a[data-mod][data-steps]"));
    var started = last !== null || Object.keys(done).some(function (k) { return done[k]; }) || Object.keys(pd).length;
    if (!started || !links.length) return;
    var from = 0;
    if (last !== null) links.forEach(function (a, n) { if (+a.dataset.mod === +last) from = n; });
    var pick = null;
    for (var n = from; n < links.length && !pick; n++) if (!done[links[n].dataset.mod]) pick = links[n];
    for (n = 0; n < links.length && !pick; n++) if (!done[links[n].dataset.mod]) pick = links[n];
    if (!pick) { box.innerHTML = "Every module is marked done. Congratulations."; box.hidden = false; return; }
    var id = pick.dataset.mod, ns = +pick.dataset.steps, np = +pick.dataset.psteps, hash = "", where = "";
    for (var j = 0; j < ns; j++) if (!pd[id + ":s" + j]) { hash = "#s" + (j + 1); where = "step " + (j + 1) + " of " + ns; break; }
    if (!hash) for (j = 0; j < np; j++) if (!pd[id + ":p" + j]) { hash = "#p" + (j + 1); where = "project step " + (j + 1) + " of " + np; break; }
    var a = document.createElement("a"); a.href = pick.getAttribute("href") + hash; a.innerHTML = pick.innerHTML;
    box.textContent = "";
    var l = document.createElement("span"); l.className = "cont-l"; l.textContent = "Continue where you left off"; box.appendChild(l);
    box.appendChild(a);
    if (where) { var w = document.createElement("span"); w.className = "cont-w"; w.textContent = where; box.appendChild(w); }
    box.hidden = false;
  })();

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
    x.addEventListener("change", function () { if (x.checked) ready[x.dataset.k] = true; else delete ready[x.dataset.k]; store.set("ready", ready); store.set("last", +x.dataset.k.split(":")[0]); paintReady(); });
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
      }
      btns.forEach(function (b) {
        b.addEventListener("click", function () {
          var k = b.dataset.k; if (pdone[k]) delete pdone[k]; else pdone[k] = true;
          store.set("pdone", pdone); store.set("last", +k.split(":")[0]); paint(true);
          if (pdone[k]) document.dispatchEvent(new CustomEvent("course:progress", { detail: b }));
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

  // ---------- daily reading: today's SICP part in full, plus a Feynman chapter link ----------
  // A part is shown until it is marked read; the next one appears from the following day.
  // The card lives on the front page; every other page gets a "Reading" item in the top bar
  // that opens the same card in a side panel, and a once-a-day nudge after a tick.
  (function () {
    if (!window.fetch) return;
    var home = document.querySelector("[data-daily]");
    var today = new Date().toLocaleDateString("en-CA");          // local yyyy-mm-dd
    function load() {
      var s = store.get("daily", null) || {};
      return { i: +s.i || 0, done: s.done || null, f: +s.f || 0, fdone: s.fdone || null, log: Array.isArray(s.log) ? s.log : [] };
    }
    function advance(s) {   // a part marked read on an earlier day moves on to the next one
      if (s.done && s.done < today) { s.i++; s.done = null; }
      if (s.fdone && s.fdone < today) { s.f++; s.fdone = null; }
      return s;
    }
    var st = advance(load());
    store.set("daily", st);
    // Before any write: re-read the date and the stored state (another tab, or midnight, may have moved on).
    // If this card no longer shows the current part, redraw it instead of writing to a part it isn't showing.
    function fresh(box) {
      today = new Date().toLocaleDateString("en-CA");
      st = advance(load()); store.set("daily", st);
      if (box && (box._i !== st.i || box._f !== st.f)) { remount(); return false; }
      return true;
    }
    function remount() {
      boxes.forEach(function (b) { mount(b, { open: b === panelBox }).catch(function () {}); });
      paintBtn();
    }
    var R = base + "reading/";
    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    var got = null;
    function data() {
      if (!got) got = Promise.all([fetch(R + "sicp/index.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
                                   fetch(R + "feynman.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })])
        .then(function (res) { return { bk: res[0], fy: res[1] && res[1].chapters ? res[1] : null }; });
      return got;
    }
    function part(d) { return d.bk.parts[st.i] || null; }
    function feyn(d) { return d.fy && st.f < d.fy.chapters.length ? d.fy.chapters[st.f] : null; }
    function unread(d) { return !!part(d) && st.done !== today; }
    function mins(p) { return Math.max(1, Math.round(p.words / 230)); }
    function changed() { store.set("daily", st); document.dispatchEvent(new CustomEvent("daily:change")); }
    function toggleRead(box) {
      if (!fresh(box)) return;
      if (st.done === today) { st.done = null; st.log = st.log.filter(function (d) { return d !== today; }); }
      else { st.done = today; if (st.log.indexOf(today) < 0) st.log.push(today); st.log = st.log.slice(-60); }
      changed();
    }

    function streak() {
      if (xmas) { // an advent row: 24 windows, opened by the days you read
        var w = el("span", "d-streak d-advent"), nread = 0;
        for (var n = 1; n <= 24; n++) {
          var ds = "2026-12-" + (n < 10 ? "0" : "") + n, on = st.log.indexOf(ds) >= 0; if (on) nread++;
          var win = el("i", (on ? "on" : "") + (ds === today ? " now" : "") + (ds > today ? " later" : "")); win.title = "December " + n + (on ? " · read" : "");
          w.appendChild(win);
        }
        w.setAttribute("aria-label", "Advent: read on " + nread + " of 24 days");
        return w;
      }
      var w = el("span", "d-streak"); w.setAttribute("aria-label", "Days read this week");
      for (var k = 6; k >= 0; k--) {
        var d = new Date(); d.setDate(d.getDate() - k); var ds = d.toLocaleDateString("en-CA");
        var dot = el("i", st.log.indexOf(ds) >= 0 ? "on" : ""); dot.title = ds; w.appendChild(dot);
      }
      return w;
    }

    // render the card into a box; opts.open shows the whole part straight away (the side panel)
    function mount(box, opts) {
      return data().then(function (d) {
        var p = part(d);
        if (!p) { render(box, d, null, "", opts); return; }
        return fetch(R + "sicp/" + p.file).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
          .then(function (frag) { render(box, d, p, frag, opts); });
      });
    }
    function render(box, d, p, frag, opts) {
      var bk = d.bk, c = feyn(d);
      box._i = st.i; box._f = st.f;   // which part and chapter this card shows
      box.textContent = "";
      box.appendChild(el("span", "d-ribbon")).setAttribute("aria-hidden", "true");
      var h = el("div", "d-h");
      h.appendChild(el("span", "d-k", xmas ? "Today's reading · Advent" : "Today's reading"));
      if (p) h.appendChild(el("span", "d-day", "Day " + (st.i + 1) + " of " + bk.parts.length));
      h.appendChild(streak());
      box.appendChild(h);
      var paintDone = function () {};
      if (p) {
        var src = el("p", "d-src");
        src.appendChild(el("span", "d-lam", "λ")).setAttribute("aria-hidden", "true");
        src.appendChild(document.createTextNode("SICP · " + (p.sec.indexOf(".") < 0 ? "Chapter " : "§") + p.sec + (p.of > 1 ? " · part " + p.part + " of " + p.of : "") + " · about " + mins(p) + " min"));
        box.appendChild(src);
        box.appendChild(el("h3", "d-t", p.title));
        var body = el("div", "d-body"); body.innerHTML = frag; box.appendChild(body);   // our own build output, sanitised at build time
        var open = !!(opts && opts.open); box.classList.toggle("open", open);
        var more = el("button", "d-more", open ? "Fold it away" : "Read today's part"); more.type = "button"; more.setAttribute("aria-expanded", open);
        more.addEventListener("click", function () {
          var o = box.classList.toggle("open"); more.setAttribute("aria-expanded", o);
          more.textContent = o ? "Fold it away" : "Read today's part";
          if (!o) box.scrollIntoView({ block: "nearest", behavior: "smooth" });
        });
        var foot = el("div", "d-foot");
        var done = el("button", "d-done"); done.type = "button";
        var note = el("span", "d-note");
        paintDone = function () {
          var on = st.done === today;
          box.classList.toggle("read", on);
          done.textContent = on ? "Read ✓" : "Mark as read"; done.setAttribute("aria-pressed", on);
          note.textContent = on ? "The next part arrives tomorrow." : "";
        };
        done.addEventListener("click", function () { toggleRead(box); });
        foot.appendChild(more); foot.appendChild(done); foot.appendChild(note);
        box.appendChild(foot);
      } else {
        box.classList.add("read");
        box.appendChild(el("p", "d-fin", c ? "You have read all of SICP, one part a day. Wonderful. Feynman carries on below."
                                           : "You have read all of SICP and every Feynman lecture. Wonderful."));
      }
      paintDone();
      // keep this card in step when the other copy (or another tab) changes the state
      box._sync = function () { paintDone(); var s2 = streak(), s1 = box.querySelector(".d-streak"); if (s1) s1.replaceWith(s2); };
      if (c) {
        var f = el("div", "d-feyn");
        f.appendChild(el("span", "d-k", p ? "Also today · Feynman" : "Today · Feynman"));
        var a = el("a", "d-fa", "Vol. " + c.vol + " · Ch. " + c.ch + " · " + c.title); a.href = c.url; a.target = "_blank"; a.rel = "noopener";
        a.appendChild(el("span", "", " ↗")).setAttribute("aria-hidden", "true");
        f.appendChild(a);
        var lab = el("label", "d-fl"), cb = el("input"); cb.type = "checkbox"; cb.checked = st.fdone === today;
        lab.appendChild(cb); lab.appendChild(el("span", "", "Finished this chapter"));
        cb.addEventListener("change", function () { var on = cb.checked; if (!fresh(box)) return; st.fdone = on ? today : null; changed(); });
        f.appendChild(lab);
        f.appendChild(el("span", "d-fn", "Chapter " + (st.f + 1) + " of " + d.fy.chapters.length + " · read it on Caltech's site; the next chapter shows the day after you tick it."));
        box.appendChild(f);
        var sync0 = box._sync; box._sync = function () { sync0(); cb.checked = st.fdone === today; };
      }
      var lic = el("p", "d-lic");
      lic.innerHTML = 'SICP by Abelson, Sussman and Sussman, HTML edition by Andres Raba, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>, adapted into daily parts · <a href="' + bk.source + '" target="_blank" rel="noopener">full book</a>. The Feynman Lectures © Caltech; linked, not copied.';
      box.appendChild(lic);
      box.hidden = false;
    }
    var boxes = [], panelBox = null;
    if (home) { boxes.push(home); mount(home).catch(function () { home.hidden = true; }); }

    // ---- side panel (every page except the front page, which has the card itself) ----
    var dr = null, closeBtn = null, back = null;
    function openPanel(ret) {   // ret: where focus goes back to on close
      if (home) { home.scrollIntoView({ behavior: "smooth", block: "start" }); home.classList.remove("flash"); void home.offsetWidth; home.classList.add("flash"); return; }
      if (!dr) {
        dr = el("div", "d-drawer"); dr.hidden = true;
        var shade = el("div", "d-shade"); shade.addEventListener("click", closePanel);
        var panel = el("div", "d-panel"); panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true"); panel.setAttribute("aria-label", "Today's reading");
        closeBtn = el("button", "d-x", "Close ×"); closeBtn.type = "button"; closeBtn.addEventListener("click", closePanel);
        panelBox = el("section", "daily");
        panel.appendChild(closeBtn); panel.appendChild(panelBox); dr.appendChild(shade); dr.appendChild(panel); document.body.appendChild(dr);
        boxes.push(panelBox);
        mount(panelBox, { open: true }).catch(function () { panelBox.textContent = "Today's reading could not be loaded. Try again later."; panelBox.hidden = false; });
      }
      back = ret && ret.focus ? ret : document.activeElement;
      dr.hidden = false; document.body.classList.add("drawer-open");
      requestAnimationFrame(function () { dr.classList.add("on"); });
      closeBtn.focus();
    }
    function closePanel() {
      if (!dr || dr.hidden) return;
      dr.classList.remove("on"); document.body.classList.remove("drawer-open");
      setTimeout(function () { if (!dr.classList.contains("on")) dr.hidden = true; }, 320);
      var to = back && back.isConnected && back !== document.body ? back : btn;
      if (to && to.focus) to.focus();
    }
    document.addEventListener("keydown", function (e) {
      if (!dr || dr.hidden) return;
      if (e.key === "Escape") { closePanel(); return; }
      if (e.key === "Tab") { // keep focus inside the panel while it is open
        var f = dr.querySelectorAll("button, a[href], input"), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    // ---- the "Reading" item in the top bar ----
    var brand = document.querySelector(".top .brand"), btn = null;
    if (brand) {
      btn = el("button", "rd-btn"); btn.type = "button"; btn.hidden = true;
      btn.appendChild(el("span", "rd-dot")).setAttribute("aria-hidden", "true");
      var lab = btn.appendChild(el("span", "rd-l", "Daily"));
      lab.appendChild(el("span", "rd-l2", " read"));   // very narrow phones show just "Daily"
      var minsEl = btn.appendChild(el("span", "rd-m"));
      brand.insertAdjacentElement("afterend", btn);
      btn.addEventListener("click", function () { openPanel(btn); });
    }
    function paintBtn() {
      if (!btn) return;
      data().then(function (d) {
        var p = part(d), c = feyn(d);
        if (!p && !c) { btn.hidden = true; return; }
        var u = unread(d);
        btn.classList.toggle("unread", u); btn.classList.toggle("read", !!p && !u);
        minsEl.textContent = p && u ? "· " + mins(p) + " min" : "";
        var what = p ? "Today's reading, about " + mins(p) + " minutes" : "Today's Feynman chapter";
        btn.setAttribute("aria-label", what + (u ? ", not read yet" : p ? ", read" : ""));
        btn.title = u ? "Today's SICP part, about " + mins(p) + " minutes · opens here without leaving the page" : p ? "Read today ✓ · the next part arrives tomorrow" : "Your Feynman chapter";
        btn.hidden = false;
      }).catch(function () { btn.hidden = true; });
    }
    paintBtn();

    // ---- a nudge, at most once a day, when you finish a step or a module and have not read yet ----
    document.addEventListener("course:progress", function (e) {
      if (home || store.get("nudged", "") === today) return;
      data().then(function (d) {
        if (!unread(d) || document.querySelector(".d-nudge")) return;
        var at = e.detail && e.detail.closest ? e.detail : null; if (!at) return;
        var stepper = at.closest(".stepper"), pbar = stepper && stepper.querySelector(".pbar");
        var anchor = pbar ? pbar.parentNode : at.parentNode;
        var n = el("p", "d-nudge"); n.setAttribute("role", "status");
        n.appendChild(el("span", "", "Nice. Today's reading is waiting · about " + mins(part(d)) + " min"));
        var go = el("button", "d-nudge-go", "Read it now →"); go.type = "button"; go.addEventListener("click", function () { openPanel(at); n.remove(); });
        var x = el("button", "d-nudge-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Dismiss"); x.addEventListener("click", function () { at.focus(); n.remove(); });
        n.appendChild(go); n.appendChild(x);
        anchor.insertAdjacentElement("afterend", n);
        store.set("nudged", today);
      });
    });

    function syncAll() {
      boxes.forEach(function (b) { if (b._sync) b._sync(); });
      paintBtn();
      if (st.done === today) document.querySelectorAll(".d-nudge").forEach(function (n) { n.remove(); });
    }
    document.addEventListener("daily:change", syncAll);
    addEventListener("storage", function (e) {   // another tab marked it read
      if (e.key !== "daily") return;
      var s = load(), moved = s.i !== st.i || s.f !== st.f; st = s;
      if (moved) remount(); else syncAll();   // a new part: redraw the cards so they show it
    });
  })();

  // ---------- print: open every step, tip and section, then restore ----------
  (function () {
    var shut = [];
    addEventListener("beforeprint", function () {
      shut = Array.prototype.filter.call(document.querySelectorAll("details"), function (d) { return !d.open; });
      shut.forEach(function (d) { d.open = true; });
    });
    addEventListener("afterprint", function () { shut.forEach(function (d) { d.open = false; }); shut = []; });
  })();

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
    if (document.body.classList.contains("drawer-open")) return; // the reading panel is open: Escape it first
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
    if (xmas) { // winter scenes and old Christmas prints
      var qs = ["snow", "snow", "winter", "winter", "nativity", "christmas"];
      pool = "&q=" + qs[Math.floor(Math.random() * qs.length)] + (Math.random() < 0.5 ? "&type=Painting" : "&type=Print");
    }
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
      if (xmas && !/snow|winter|christmas|nativity|magi|shepherds|skat|sleigh|frost|evergreen/i.test(o.title)) throw new Error("not wintry");
      if (!okUrl(o.images.web.url, "clevelandart.org") || !okUrl(o.url, "clevelandart.org")) throw new Error("bad url");
      return { title: o.title, by: (o.creators[0] && o.creators[0].description || "").replace(/\s*\(.*\)$/, ""), date: (o.creation_date || "").replace(/\s*\(.*$/, ""), img: o.images.web.url, link: o.url, src: "Cleveland Museum of Art", lic: "CC0" };
    });
  }
  var retries = 0;
  function fresh() {
    var tries = fromCleveland(); for (var k = 0; k < (xmas ? 8 : 4); k++) tries = tries.catch(fromCleveland);
    tries.then(function (a) { a.day = today; a.x = xmas; store.set("art", a); showArt(a); }).catch(function () { if (art) showArt(art); });
  }
  if (art && art.day === today && art.src.indexOf("Cleveland") === 0 && !!art.x === xmas) showArt(art);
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
