/* Custom vehicle packs for your own units. Static image when not responding, flashing image when responding. */
(function () {
  let cfg = null, rows = {}, ok = {}, ov = null, cur = "", pubs = [], base = "", view = "mine", fetching = false;
  const seen = {};
  const tick = '<svg width="15" height="15" viewBox="0 0 24 24" role="img" aria-label="Verified admin pack" style="vertical-align:-2px"><circle cx="12" cy="12" r="11" fill="#1d9bf0"/><path d="m7 12.5 3.5 3.5L17 9" fill="none" stroke="#fff" stroke-width="3"/></svg>';
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const css = document.createElement("style");
  css.textContent = ".vimg{display:flex;flex-direction:column;align-items:center;cursor:pointer}.leaflet-container .leaflet-marker-pane .vimg img,.vimg img{max-width:48px!important;max-height:48px!important}.vimg span{font:700 10px/12px system-ui;color:#fff;background:#000b;border-radius:6px;padding:1px 5px}";
  document.head.appendChild(css);

  async function load(list, src) {
    if (!cfg) cfg = (await fcIcons.call("/api/icons/packs")).config;
    const before = JSON.stringify([rows, ok, pubs]); base = src; pubs = (await fcIcons.call("/api/icons/public")).packs; rows = {}; ok = {};
    list.forEach(r => { if (r.slot[0] !== "v") return; rows[r.slot] = r; if (r.status === "approved") ok[r.slot] = src + r.id; });
    others().forEach(p => { for (const k in p.images) ok["v" + p.id + "_" + k] = src + p.images[k]; });
    if (before !== JSON.stringify([rows, ok, pubs])) draw();
  }
  // marker html for a unit, or null to keep the normal callsign marker
  function html(u) {
    if (!cfg) return null;
    const pid = cfg.stations[u.sid] || cfg.global, key = "v" + pid + "_" + u.ty + "_";
    const still = pid && ok[key + "s"]; if (!still) return null;
    const lit = (u.st === "out" || u.st === "hosp") && !calm.matches;
    return '<div class="vimg"><img src="' + ((lit && ok[key + "f"]) || still) + '" alt="' + esc(u.cs) + '" draggable="false">' + (cfg.label ? "<span>" + esc(u.cs) + "</span>" : "") + "</div>";
  }
  async function save() {
    try { cfg = (await fcIcons.call("/api/icons/packs", "POST", new Blob([JSON.stringify(cfg)], { type: "application/json" }))).config; } catch (e) { toast(e.message); cfg = null; await fcIcons.tick(); }
    draw();
  }
  const others = () => pubs.filter(p => !cfg.packs.some(m => m.id === p.id));
  const opts = (v, first, list) => first.concat(list).map(o => '<option value="' + o[0] + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("");
  const usable = () => cfg.packs.map(p => [p.id, p.name]).concat(others().map(p => [p.id, p.name + (p.verified ? " \u2714" : "") + " (public)"]));
  const row = (label, body) => '<div style="display:flex;gap:8px;align-items:center;margin:8px 0"><span style="flex:1;min-width:0">' + label + "</span>" + body + "</div>";
  const thumb = attr => "<img " + attr + ' alt="Preview" style="width:64px;height:48px;object-fit:contain;background:#8886;border-radius:6px">';
  function slot(t, k, name) {
    const s = "v" + cur + "_" + t + "_" + k, r = rows[s];
    return '<div style="flex:1;min-width:0">' + (r && r.status !== "rejected" ? thumb('data-pv="' + r.id + '"' + (r.status === "approved" ? ' src="' + base + r.id + '"' : "")) : "") +
      '<div><button class="s g" data-up="' + s + '">' + name + (r ? ": " + r.status : "") + "</button>" + (r ? '<button class="s g" data-rm="' + s + '" aria-label="Remove ' + name + ' image">✕</button>' : "") + "</div></div>";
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
  function mineHtml() {
    const p = cfg.packs.find(x => x.id === cur);
    return '<p style="color:var(--mu)">PNG, WebP, GIF or APNG up to 200×200 and 3 MB. Each vehicle needs an approved static image; flashing is optional. For building icons, open a station and choose Change icon.</p>' +
      row("Use everywhere", "<select data-global>" + opts(cfg.global, [["", "Callsign markers"]], usable()) + "</select>") +
      row("Show callsign under images", '<input type="checkbox" data-label' + (cfg.label ? " checked" : "") + ">") +
      "<details><summary>Choose by station</summary>" + S.st.map(s => row(esc(s.name), '<select data-station="' + s.id + '">' + opts(cfg.stations[s.id] || "", [["", "Same as everywhere"], ["none", "Callsign markers"]], usable()) + "</select>")).join("") + "</details><hr>" +
      row("Edit pack", "<select data-cur>" + opts(cur, [], cfg.packs.map(x => [x.id, x.name])) + '</select><button class="s g" data-new>New</button>' + (p ? '<button class="s g" data-del>Delete</button>' : "")) +
      (p ? row("Share publicly" + (p.public ? (p.listed ? " (listed)" : " (waiting for approval)") : ""), '<input type="checkbox" data-pub' + (p.public ? " checked" : "") + ">") +
        Object.keys(U).map(t => '<div style="margin:12px 0"><div>' + esc(U[t][1]) + '</div><div style="display:flex;gap:8px;align-items:flex-end">' + slot(t, "s", "Static") + slot(t, "f", "Flashing") + "</div></div>").join("") : "");
  }
  const publicHtml = () => pubs.map(p => '<div style="margin:12px 0">' + row("<b>" + esc(p.name) + "</b> " + (p.verified ? tick : ""), '<button class="s g" data-use="' + p.id + '">' + (cfg.global === p.id ? "In use" : "Use everywhere") + "</button>") +
    Object.keys(p.images).filter(k => k.endsWith("_s")).map(k => thumb('src="' + base + p.images[k] + '" loading="lazy"')).join(" ") + "</div>").join("") || "<p>No public packs yet.</p>";
  function draw() {
    if (!ov || !cfg) return;
    if (!cfg.packs.some(p => p.id === cur)) cur = cfg.packs.length ? cfg.packs[0].id : "";
    const body = ov.querySelector("[data-body]"), top = body.scrollTop;
    const tab = (v, n) => '<button class="s' + (view === v ? "" : " g") + '" data-view="' + v + '">' + n + "</button> ";
    body.innerHTML = '<div style="margin:10px 0">' + tab("mine", "My packs") + tab("public", "Public packs") + "</div>" + (view === "mine" ? mineHtml() : publicHtml());
    body.scrollTop = top;
    const on = (q, ev, fn) => body.querySelectorAll(q).forEach(e => e[ev] = () => fn(e));
    on("[data-view]", "onclick", e => { view = e.dataset.view; draw(); });
    on("[data-use]", "onclick", e => { cfg.global = e.dataset.use; save(); });
    on("[data-pub]", "onchange", e => {
      if (e.checked && !confirm("Share this pack publicly? Only continue if you have the rights to every image in it. An admin must approve it first.")) { e.checked = false; return; }
      cfg.packs.find(p => p.id === cur).public = e.checked; save();
    });
    on("[data-global]", "onchange", e => { cfg.global = e.value; save(); });
    on("[data-label]", "onchange", e => { cfg.label = e.checked; save(); });
    on("[data-station]", "onchange", e => { cfg.stations[e.dataset.station] = e.value; save(); });
    on("[data-cur]", "onchange", e => { cur = e.value; draw(); });
    on("[data-new]", "onclick", () => {
      if (cfg.packs.length >= 5) return toast("You can have up to 5 packs");
      const name = prompt("Pack name, for example London police"); if (!name) return;
      cur = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, "0")).join("");
      cfg.packs.push({ id: cur, name }); if (cfg.packs.length === 1 && !cfg.global) cfg.global = cur; save();
    });
    on("[data-del]", "onclick", () => { if (confirm("Delete this pack and its images?")) { cfg.packs = cfg.packs.filter(p => p.id !== cur); save(); } });
    on("[data-up]", "onclick", e => {
      const i = document.createElement("input"); i.type = "file"; i.accept = "image/png,image/apng,image/gif,image/webp";
      i.onchange = async () => {
        const f = i.files[0]; if (!f) return;
        if (f.size > 3 * 1048576) return toast("Images can be up to 3 MB");
        try { await fcIcons.upload(e.dataset.up, f); toast("Image sent for approval"); await fcIcons.tick(); } catch (x) { toast(x.message); }
      };
      i.click();
    });
    on("[data-rm]", "onclick", async e => { try { await fcIcons.call("/api/icons/remove?slot=" + e.dataset.rm, "POST"); await fcIcons.tick(); } catch (x) { toast(x.message); } });
    previews();
  }
  async function open() {
    try { if (!cfg) cfg = (await fcIcons.call("/api/icons/packs")).config; await fcIcons.tick(); } catch (e) { return toast(e.message); }
    if (ov) ov.remove();
    ov = document.createElement("div");
    ov.style.cssText = "position:fixed;inset:0;z-index:9500;background:#0008;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:var(--card);color:var(--tx);border-radius:14px;width:100%;max-width:460px;max-height:100%;display:flex;flex-direction:column;padding:14px"><div style="display:flex;justify-content:space-between"><b>Custom icons</b><button class="s g" data-x>Close</button></div><div data-body style="overflow:auto;min-height:0"></div></div>';
    ov.querySelector("[data-x]").onclick = () => { ov.remove(); ov = null; };
    document.body.appendChild(ov); draw();
  }
  window.fcPacks = { rows: load, html, open };
})();
