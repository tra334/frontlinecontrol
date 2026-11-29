/* Custom vehicle packs for your own units. Static image when not responding, flashing image when responding. */
(function () {
  let cfg = null, rows = {}, ok = {}, ov = null, cur = "", find = "", pubs = [], base = "", view = "mine", fetching = false;
  const openGroups = new Set();
  const seen = {};
  const tick = '<svg width="15" height="15" viewBox="0 0 24 24" role="img" aria-label="Verified admin pack" style="vertical-align:-2px"><circle cx="12" cy="12" r="11" fill="#1d9bf0"/><path d="m7 12.5 3.5 3.5L17 9" fill="none" stroke="#fff" stroke-width="3"/></svg>';
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const css = document.createElement("style");
  css.textContent = ".vimg{display:flex;flex-direction:column;align-items:center;cursor:pointer}.leaflet-container .leaflet-marker-pane .vimg img,.vimg img{max-width:48px!important;max-height:48px!important}.vimg span{font:700 10px/12px system-ui;color:#fff;background:#000b;border-radius:6px;padding:1px 5px}";
  css.textContent += ".cp{position:fixed;inset:0;z-index:9500;background:#0008;display:flex;justify-content:center;align-items:center}.cp-box{background:var(--card);color:var(--tx);width:100%;max-width:520px;height:100%;max-height:820px;display:flex;flex-direction:column;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}.cp-head{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid var(--bd);font-size:18px}.cp-body{flex:1;min-height:0;overflow:auto;padding:12px 16px 24px}.cp-tabs,.cp-pair{display:flex;gap:8px}.cp-tabs{margin-bottom:12px}.cp-tabs>*{flex:1}.cp-btn{border:1px solid var(--bd);background:transparent;color:var(--tx);border-radius:8px;padding:8px 12px;margin:4px 4px 4px 0;font:600 14px system-ui;cursor:pointer}.cp-btn.main{background:var(--a);border-color:var(--a);color:#fff}.cp-btn.danger{color:#ef4444}.cp-card{border:1px solid var(--bd);border-radius:12px;padding:12px;margin:8px 0}.cp-name{border:0;background:none;padding:0;color:var(--tx);font:700 16px system-ui;text-decoration:underline;cursor:pointer}.cp-sub{color:var(--mu);font-size:12px;margin:4px 0}.cp-slot{flex:1;min-width:0;text-align:center}.cp-img{display:block;width:100%;height:72px;object-fit:contain;background:#8883;border-radius:8px}.cp-check{display:flex;gap:10px;align-items:center;padding:8px 0}.cp-check[hidden]{display:none}.cp-find{width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid var(--bd);background:var(--card);color:var(--tx);font-size:16px}.cp-stations{max-height:260px;overflow:auto}.vxthumb{width:52px;height:38px;object-fit:contain;flex:none;cursor:pointer;background:#8882;border-radius:6px}.cp summary{font-weight:700;padding:10px 0;cursor:pointer}";
  document.head.appendChild(css);

  async function load(list, src) {
    if (!cfg) cfg = (await fcIcons.call("/api/icons/packs")).config;
    const before = JSON.stringify([rows, ok, pubs]); base = src; pubs = (await fcIcons.call("/api/icons/public")).packs; rows = {}; ok = {};
    list.forEach(r => { if (r.slot[0] !== "v") return; rows[r.slot] = r; if (r.status === "approved") ok[r.slot] = src + r.id; });
    others().forEach(p => { for (const k in p.images) ok["v" + p.id + "_" + k] = src + p.images[k]; });
    if (before !== JSON.stringify([rows, ok, pubs])) { draw(); repaint(); }
  }
  // marker html for a unit, or null to keep the normal callsign marker
  function html(u) {
    if (!cfg) return null;
    const pid = cfg.stations[u.sid] || cfg.global, key = "v" + pid + "_" + u.ty + "_";
    const still = pid && ok[key + "s"]; if (!still) return null;
    const lit = (u.st === "out" || u.st === "hosp") && !calm.matches;
    return '<div class="vimg"><img src="' + ((lit && ok[key + "f"]) || still) + '" alt="' + esc(u.cs) + '" draggable="false">' + (cfg.label ? "<span>" + esc(u.cs) + "</span>" : "") + "</div>";
  }
  // redraw station lists so thumbnails follow pack changes
  function repaint() { try { const v = document.querySelector("#v"); if (v) v.dataset.n = v.dataset.k = ""; iconRefresh(); } catch (e) { console.warn("repaint", e); } }
  async function save() {
    try { cfg = (await fcIcons.call("/api/icons/packs", "POST", new Blob([JSON.stringify(cfg)], { type: "application/json" }))).config; } catch (e) { toast(e.message); cfg = null; await fcIcons.tick(); }
    draw(); repaint();
  }
  const others = () => pubs.filter(p => !cfg.packs.some(m => m.id === p.id));
  const SERVICES = { f: "Fire", p: "Police", a: "Ambulance", aa: "Air ambulance", ph: "Police air support" };
  const btn = (attr, text, kind) => '<button type="button" class="cp-btn ' + (kind || "") + '" ' + attr + ">" + text + "</button>";
  const img = attr => '<img class="cp-img" alt="Preview" loading="lazy" ' + attr + ">";
  const check = (attr, on, text) => '<label class="cp-check"><input type="checkbox" ' + attr + (on ? " checked" : "") + "><span>" + text + "</span></label>";
  const usedBy = (pid, sid) => (cfg.stations[sid] || cfg.global) === pid;
  const uses = pid => cfg.global === pid ? "Used everywhere" : S.st.some(s => cfg.stations[s.id] === pid) ? "Used at " + S.st.filter(s => cfg.stations[s.id] === pid).length + " station(s)" : "";
  const item = (p, sub) => '<div class="cp-card"><button type="button" class="cp-name" data-open="' + p.id + '">' + esc(p.name) + "</button> " + (p.verified ? tick : "") + '<div class="cp-sub">' + [sub, uses(p.id)].filter(Boolean).join(" · ") + "</div></div>";
  function listHtml() {
    if (view === "public") return pubs.map(p => item(p, "by " + esc(p.author || "Unknown player"))).join("") || '<p class="cp-sub">No public packs yet.</p>';
    return (cfg.packs.map(p => item(p, p.public ? (p.listed ? "Public" : "Waiting for approval") : "Private")).join("") || '<p class="cp-sub">You have no packs yet.</p>') +
      btn("data-new", "New pack", "main") + check("data-label", cfg.label, "Show callsign under vehicle images") +
      '<p class="cp-sub">For building icons, open a station and choose Change icon.</p>';
  }
  const useHtml = pid => "<h4>Where to use it</h4>" + btn("data-all", cfg.global === pid ? "Stop using everywhere" : "Use everywhere", "main") +
    '<p class="cp-sub">Or tick individual stations.</p><input type="search" class="cp-find" placeholder="Search stations" value="' + esc(find) + '"><div class="cp-stations">' +
    (S.st.map(s => check('data-station="' + s.id + '"', usedBy(pid, s.id), esc(s.name) + ' <small class="cp-sub">' + (SERVICES[s.sv] || "") + "</small>")).join("") || '<p class="cp-sub">Build a station first.</p>') + "</div>";
  function slot(t, k, name) {
    const s = "v" + cur + "_" + t + "_" + k, r = rows[s];
    return '<div class="cp-slot"><div class="cp-sub">' + name + (r ? ": " + r.status : "") + "</div>" +
      (r && r.status !== "rejected" ? img('data-pv="' + r.id + '"' + (r.status === "approved" ? ' src="' + base + r.id + '"' : "")) : '<div class="cp-img"></div>') +
      "<div>" + btn('data-up="' + s + '"', r ? "Replace" : "Upload") + (r ? btn('data-rm="' + s + '" aria-label="Remove ' + name + ' image"', "✕") : "") + "</div></div>";
  }
  const vehicle = (t, inner) => '<div class="cp-card"><b>' + esc(U[t][1]) + '</b><div class="cp-pair">' + inner + "</div></div>";
  function groups(types, inner) {
    return [...new Set(types.map(t => U[t][0]))].map(sv => '<details data-group="' + sv + '"' + (openGroups.has(sv) ? " open" : "") + "><summary>" + (SERVICES[sv] || sv) + "</summary>" +
      types.filter(t => U[t][0] === sv).map(t => vehicle(t, inner(t))).join("") + "</details>").join("");
  }
  function ownHtml(p) {
    return "<h3>" + esc(p.name) + "</h3>" + useHtml(p.id) + "<h4>Vehicle images</h4>" +
      '<p class="cp-sub">PNG, WebP, GIF or APNG up to 200×200 and 3 MB. Each vehicle needs an approved static image; flashing is optional.</p>' +
      groups(Object.keys(U), t => slot(t, "s", "Static") + slot(t, "f", "Flashing")) + "<h4>Sharing</h4>" +
      check("data-pub", p.public, "Share publicly" + (p.public ? (p.listed ? " (listed)" : " (waiting for approval)") : "")) + btn("data-del", "Delete pack", "danger");
  }
  function publicHtml(p) {
    const types = Object.keys(U).filter(t => p.images[t + "_s"]);
    const show = (t, k, name) => p.images[t + "_" + k] ? '<div class="cp-slot"><div class="cp-sub">' + name + "</div>" + img('src="' + base + p.images[t + "_" + k] + '"') + "</div>" : "";
    return "<h3>" + esc(p.name) + " " + (p.verified ? tick : "") + '</h3><p class="cp-sub">by ' + esc(p.author || "Unknown player") + "</p><h4>Images</h4>" +
      types.map(t => vehicle(t, show(t, "s", "Static") + show(t, "f", "Flashing"))).join("") + useHtml(p.id);
  }
  // pending previews need a signed-in request each, so fetch them slowly (server rate limit)
  async function previews() {
    if (fetching) return; fetching = true;
    try {
      let e;
      while (ov && (e = ov.querySelector("img[data-pv]:not([src])"))) {
        const id = e.dataset.pv;
        if (!seen[id]) { seen[id] = (await fcIcons.call("/api/icons/preview?id=" + id)).src; await new Promise(r => setTimeout(r, 220)); }
        if (ov) ov.querySelectorAll('img[data-pv="' + id + '"]').forEach(i => i.src = seen[id]);
      }
    } catch (x) { console.warn("preview", x); }
    fetching = false;
  }
  function pick(slot) {
    const i = document.createElement("input"); i.type = "file"; i.accept = "image/png,image/apng,image/gif,image/webp";
    i.onchange = async () => {
      const f = i.files[0]; if (!f) return;
      if (f.size > 3 * 1048576) return toast("Images can be up to 3 MB");
      try { await fcIcons.upload(slot, f); toast("Sent for approval. It applies to this vehicle type wherever the pack is used."); await fcIcons.tick(); } catch (x) { toast(x.message); }
    };
    i.click();
  }
  const packFor = u => cfg && (cfg.stations[u.sid] || cfg.global);
  // small static preview shown beside the callsign in station lists
  function thumb(u) {
    const src = ok["v" + packFor(u) + "_" + u.ty + "_s"];
    return src ? '<img class="vxthumb" src="' + src + '" alt="" onclick="openUI(' + u.id + ')">' : "";
  }
  // quick change from a vehicle's three-dot menu (the file picker must open straight from the tap)
  function change(unitId, kind) {
    const u = S.un.find(x => x.id === unitId); if (!u) return;
    const pid = packFor(u);
    if (!pid || !cfg.packs.some(p => p.id === pid)) { toast("First use one of your own packs at this station"); return open(); }
    pick("v" + pid + "_" + u.ty + "_" + kind);
  }
  function draw() {
    if (!ov || !cfg) return;
    const p = (view === "mine" ? cfg.packs : pubs).find(x => x.id === cur);
    if (!p) cur = "";
    const body = ov.querySelector("[data-body]"), top = body.scrollTop;
    body.innerHTML = p ? btn("data-back", "‹ Back to packs") + (view === "mine" ? ownHtml(p) : publicHtml(p))
      : '<div class="cp-tabs">' + [["mine", "My packs"], ["public", "Public packs"]].map(v => btn('data-view="' + v[0] + '"', v[1], view === v[0] ? "main" : "")).join("") + "</div>" + listHtml();
    body.scrollTop = top;
    const on = (q, ev, fn) => body.querySelectorAll(q).forEach(e => e[ev] = () => fn(e));
    const go = () => { draw(); body.scrollTop = 0; };
    on("[data-view]", "onclick", e => { view = e.dataset.view; go(); });
    on("[data-open]", "onclick", e => { cur = e.dataset.open; find = ""; openGroups.clear(); go(); });
    on("[data-back]", "onclick", () => { cur = ""; go(); });
    on("details", "ontoggle", e => openGroups[e.open ? "add" : "delete"](e.dataset.group));
    on("[data-all]", "onclick", () => { if (cfg.global === cur) cfg.global = ""; else { cfg.global = cur; cfg.stations = {}; } save(); });
    on("[data-station]", "onchange", e => {
      const id = e.dataset.station;
      if (e.checked) cfg.stations[id] = cur; else if (cfg.global === cur) cfg.stations[id] = "none"; else delete cfg.stations[id];
      save();
    });
    const search = body.querySelector(".cp-find");
    if (search) { search.oninput = () => { find = search.value; body.querySelectorAll(".cp-stations label").forEach(l => l.hidden = !l.textContent.toLowerCase().includes(find.toLowerCase())); }; search.oninput(); }
    on("[data-label]", "onchange", e => { cfg.label = e.checked; save(); });
    on("[data-pub]", "onchange", e => {
      if (e.checked && !confirm("Share this pack publicly? Only continue if you have the rights to every image in it. An admin must approve it first.")) { e.checked = false; return; }
      p.public = e.checked; save();
    });
    on("[data-new]", "onclick", () => {
      if (cfg.packs.length >= 5) return toast("You can have up to 5 packs");
      const name = prompt("Pack name, for example London police"); if (!name) return;
      cur = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, "0")).join("");
      cfg.packs.push({ id: cur, name }); save();
    });
    on("[data-del]", "onclick", () => { if (confirm("Delete this pack and its images?")) { cfg.packs = cfg.packs.filter(x => x.id !== cur); cur = ""; save(); } });
    on("[data-up]", "onclick", e => pick(e.dataset.up));
    on("[data-rm]", "onclick", async e => { try { await fcIcons.call("/api/icons/remove?slot=" + e.dataset.rm, "POST"); await fcIcons.tick(); } catch (x) { toast(x.message); } });
    previews();
  }
  async function open() {
    try { if (!cfg) cfg = (await fcIcons.call("/api/icons/packs")).config; await fcIcons.tick(); } catch (e) { return toast(e.message); }
    if (ov) ov.remove();
    cur = ""; view = "mine";
    ov = document.createElement("div"); ov.className = "cp";
    ov.innerHTML = '<div class="cp-box"><div class="cp-head"><b>Custom icons</b><button type="button" class="cp-btn" data-x>Close</button></div><div class="cp-body" data-body></div></div>';
    ov.querySelector("[data-x]").onclick = () => { ov.remove(); ov = null; };
    document.body.appendChild(ov); draw();
  }
  window.fcPacks = { rows: load, html, open, thumb, change };
})();
