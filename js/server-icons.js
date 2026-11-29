/* Building icons stored on the game server. Only approved images are drawn. Replaces the local-only picker in state.js. */
(function () {
  const API = window.FC_API || "https://api.frontlinecontrol.co.uk", SRC = API + "/api/icons/img/";
  const signedIn = () => typeof AU !== "undefined" && AU && AU.access_token;
  async function call(path, method, body) {
    try { await sb("/auth/v1/user", { auth: 1 }); } catch (e) {}
    if (!signedIn()) throw new Error("Sign in to use custom icons");
    const h = { Authorization: "Bearer " + AU.access_token };
    if (body) h["Content-Type"] = body.type || "application/octet-stream";
    const r = await fetch(API + path, { method: method || "GET", headers: h, body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.reason || "Request failed (" + r.status + ")");
    return j;
  }
  const upload = (slot, blob) => call("/api/icons?slot=" + slot, "POST", blob);
  const flag = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  async function refresh() {
    if (!signedIn() || typeof gameOn === "undefined" || !gameOn) return;
    const rows = (await call("/api/icons/mine")).icons, ok = {};
    let changed = false;
    rows.forEach(r => {
      if (r.status === "approved" && /^[sh]/.test(r.slot)) ok[r.slot] = SRC + r.id;
      if (r.status === "rejected" && !flag("fc_icon_no_" + r.id)) { flag("fc_icon_no_" + r.id, "1"); toast("Icon not approved" + (r.reason ? ": " + r.reason : "")); }
    });
    if (window.fcPacks) await fcPacks.rows(rows, SRC);
    for (const k in IMGS) if (IMGS[k].startsWith(SRC) && !ok[k]) { delete IMGS[k]; changed = true; }
    for (const k in ok) if (IMGS[k] !== ok[k]) { IMGS[k] = ok[k]; changed = true; }
    if (changed) { imgSave(); iconRefresh(); }
    const local = Object.keys(IMGS).filter(k => IMGS[k].startsWith("data:") && !rows.some(r => r.slot === k));
    if (local.length && !flag("fc_icon_offered")) {
      flag("fc_icon_offered", "1");
      if (confirm("Upload your " + local.length + " custom building icon(s) for approval? They stay on this device until approved."))
        for (const k of local) await upload(k, await (await fetch(IMGS[k])).blob());
    }
  }
  window.pickIcon = (k, id) => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/png,image/apng,image/gif,image/webp";
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > 3 * 1048576) return toast("Images can be up to 3 MB");
      try { await upload(k + id, f); toast("Icon sent for approval"); } catch (e) { toast(e.message); }
    };
    inp.click();
  };
  window.clearIcon = async (k, id) => {
    try { if (signedIn()) await call("/api/icons/remove?slot=" + k + id, "POST"); delete IMGS[k + id]; imgSave(); iconRefresh(); }
    catch (e) { toast(e.message); }
  };
  const tick = () => refresh().catch(e => console.warn("icons", e));
  window.fcIcons = { call, upload, tick };
  setTimeout(tick, 6000); setInterval(tick, 60000);
})();
