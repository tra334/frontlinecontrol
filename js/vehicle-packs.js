/* Custom vehicle packs for your own units. Static image when not responding, flashing image when responding. */
(function () {
  let cfg = null, rows = {}, ok = {}, ov = null, cur = "";
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const css = document.createElement("style");
  css.textContent = ".vimg{display:flex;flex-direction:column;align-items:center;cursor:pointer}.leaflet-container .leaflet-marker-pane .vimg img,.vimg img{max-width:48px!important;max-height:48px!important}.vimg span{font:700 10px/12px system-ui;color:#fff;background:#000b;border-radius:6px;padding:1px 5px}";
  document.head.appendChild(css);

  async function load(list, src) {
    if (!cfg) cfg = (await fcIcons.call("/api/icons/packs")).config;
    const before = JSON.stringify([rows, ok]); rows = {}; ok = {};
    list.forEach(r => { if (r.slot[0] !== "v") return; rows[r.slot] = r.status; if (r.status === "approved") ok[r.slot] = src + r.id; });
    if (before !== JSON.stringify([rows, ok])) draw();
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
  const opts = (v, first) => first.concat(cfg.packs.map(p => [p.id, p.name])).map(o => '<option value="' + o[0] + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("");
  const row = (label, body) => '<div style="display:flex;gap:8px;align-items:center;margin:8px 0"><span style="flex:1;min-width:0">' + label + "</span>" + body + "</div>";
  function draw() {
    if (!ov || !cfg) return;
    if (!cfg.packs.some(p => p.id === cur)) cur = cfg.packs.length ? cfg.packs[0].id : "";
    const slot = (t, k, name) => {
      const s = "v" + cur + "_" + t + "_" + k;
      return '<button class="s g" data-up="' + s + '">' + name + (rows[s] ? ": " + rows[s] : "") + "</button>" + (rows[s] ? '<button class="s g" data-rm="' + s + '" aria-label="Remove ' + name + ' image">✕</button>' : "");
    };
    const body = ov.querySelector("[data-body]"), top = body.scrollTop;
    body.innerHTML = '<p style="color:var(--mu)">PNG, WebP, GIF or APNG up to 200×200 and 3 MB. Each vehicle needs an approved static image; flashing is optional.</p>' +
      row("Use everywhere", '<select data-global>' + opts(cfg.global, [["", "Callsign markers"]]) + "</select>") +
      row("Show callsign under images", '<input type="checkbox" data-label' + (cfg.label ? " checked" : "") + ">") +
      "<details><summary>Choose by station</summary>" + S.st.map(s => row(esc(s.name), '<select data-station="' + s.id + '">' + opts(cfg.stations[s.id] || "", [["", "Same as everywhere"], ["none", "Callsign markers"]]) + "</select>")).join("") + "</details><hr>" +
      row("Edit pack", "<select data-cur>" + opts(cur, []) + '</select><button class="s g" data-new>New</button>' + (cur ? '<button class="s g" data-del>Delete</button>' : "")) +
      (cur ? Object.keys(U).map(t => row(esc(U[t][1]), slot(t, "s", "Static") + slot(t, "f", "Flashing"))).join("") : "");
    body.scrollTop = top;
    const on = (q, ev, fn) => body.querySelectorAll(q).forEach(e => e[ev] = () => fn(e));
    on("[data-global]", "onchange", e => { cfg.global = e.value; save(); });
    on("[data-label]", "onchange", e => { cfg.label = e.checked; save(); });
    on("[data-station]", "onchange", e => { cfg.stations[e.dataset.station] = e.value; save(); });
    on("[data-cur]", "onchange", e => { cur = e.value; draw(); });
    on("[data-new]", "onclick", () => {
      if (cfg.packs.length >= 5) return toast("You can have up to 5 packs");
      const name = prompt("Pack name, for example London police"); if (!name) return;
      cur = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, "0")).join("");
      cfg.packs.push({ id: cur, name }); if (cfg.packs.length === 1) cfg.global = cur; save();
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
  }
  async function open() {
    try { if (!cfg) cfg = (await fcIcons.call("/api/icons/packs")).config; await fcIcons.tick(); } catch (e) { return toast(e.message); }
    if (ov) ov.remove();
    ov = document.createElement("div");
    ov.style.cssText = "position:fixed;inset:0;z-index:9500;background:#0008;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:var(--card);color:var(--tx);border-radius:14px;width:100%;max-width:460px;max-height:100%;display:flex;flex-direction:column;padding:14px"><div style="display:flex;justify-content:space-between"><b>Vehicle packs</b><button class="s g" data-x>Close</button></div><div data-body style="overflow:auto;min-height:0"></div></div>';
    ov.querySelector("[data-x]").onclick = () => { ov.remove(); ov = null; };
    document.body.appendChild(ov); draw();
  }
  window.fcPacks = { rows: load, html, open };
})();
