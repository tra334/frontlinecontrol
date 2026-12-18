/* Messages from the Frontline Control Team.
   1. Inbox: a bell in the header opens a read-only list of every message admins have sent to all players.
   2. Banner: a message that admins chose to show as a banner pops up when the game opens; players close it with the x.
   Players can only read. There is no reply. Read/closed state is kept on this device.
   Server: GET /api/inbox (all messages, newest first). Falls back to GET /api/announcements (live ones only) if /api/inbox isn't there yet. */
(function () {
  const API = window.FC_API || "https://api.frontlinecontrol.co.uk";
  const FORUM = (window.FC_FORUM_URL || "https://forum.frontlinecontrol.co.uk").replace(/\/$/, "");
  const SEEN_KEY = "fc_seen_announcements";   // banners the player closed
  const READ_KEY = "fc_inbox_read";           // messages the player has opened in the inbox
  const POLL_MS = 5 * 60 * 1000;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rich = t => (window.FCRich ? window.FCRich.render(t) : "<p>" + esc(t) + "</p>");

  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } }
  function lsAdd(k, ids, keep) { try { const s = lsGet(k); ids.forEach(i => { if (!s.includes(i)) s.push(i); }); localStorage.setItem(k, JSON.stringify(s.slice(-keep))); } catch (e) { /* ignore */ } }

  let items = [];       // newest first
  let loaded = false;
  let overlay = null, bell = null, badge = null, lastFocus = null;

  const isRead = id => lsGet(READ_KEY).includes(id);
  const unread = () => items.filter(a => !isRead(a.id));

  function when(iso) {
    const d = new Date(iso); if (isNaN(d)) return "";
    try { return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return d.toDateString(); }
  }

  /* ---------- fetch ---------- */
  async function get(path) {
    const r = await fetch(API + path, { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    if (!j || !j.ok) throw new Error("bad reply");
    return j;
  }
  async function load() {
    try {
      let list;
      try { list = (await get("/api/inbox")).messages; }
      catch (e) { list = (await get("/api/announcements")).announcements; }
      items = (list || []).filter(a => a && a.id != null && a.title).sort((a, b) => String(b.created_at || b.starts_at || "").localeCompare(String(a.created_at || a.starts_at || "")) || b.id - a.id);
      loaded = true;
      paintBadge();
      if (overlay) paintList();
      maybeShowBanner();
    } catch (e) { /* no server, no inbox */ }
  }

  /* Banners are for signed-in players who are in the game: never on the sign-in screen, never for logged-out / offline (guest) players.
     AU (signed-in session) and gameOn come from cloud.js / menus.js. */
  function inGame() {
    try {
      return typeof AU !== "undefined" && !!(AU && AU.user && AU.user.id)
        && typeof gameOn !== "undefined" && gameOn === true
        && !document.getElementById("authov") && !document.getElementById("authmap");
    } catch (e) { return false; }
  }
  function maybeShowBanner() {
    if (!loaded || document.getElementById("fc_banner") || !inGame()) return;
    const dismissed = lsGet(SEEN_KEY);
    const next = items.find(a => a.banner !== false && a.live !== false && !dismissed.includes(a.id));
    if (next) showBanner(next);
  }

  /* ---------- banner ---------- */
  function showBanner(a) {
    const bar = document.createElement("div");
    bar.id = "fc_banner"; bar.className = "fcb"; bar.setAttribute("role", "status");
    bar.innerHTML = '<b class="fcb-t">' + esc(a.title) + '</b><div class="fcb-b fc-rich">' + rich(a.body) + '</div><button type="button" class="fcb-o">Open inbox</button><button type="button" class="fcb-x" aria-label="Close">×</button>';
    bar.querySelector(".fcb-x").onclick = () => { lsAdd(SEEN_KEY, [a.id], 50); bar.remove(); };
    bar.querySelector(".fcb-o").onclick = () => { lsAdd(SEEN_KEY, [a.id], 50); bar.remove(); openInbox(); };
    document.body.appendChild(bar);
  }

  /* ---------- header bell ---------- */
  function buildBell() {
    if (document.getElementById("hd_inbox")) return;
    const hd = document.querySelector("header"); if (!hd) return;
    bell = document.createElement("button");
    bell.id = "hd_inbox"; bell.type = "button";
    bell.setAttribute("aria-label", "Inbox"); bell.title = "Messages from the Frontline Control Team";
    bell.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="m3 7 9 6 9-6"/></svg><span>Inbox</span><i class="inb-n" hidden></i>';
    badge = bell.querySelector(".inb-n");
    bell.onclick = openInbox;
    const left = hd.firstElementChild, forum = document.getElementById("hd_forum");
    if (forum && forum.parentNode) forum.parentNode.insertBefore(bell, forum);
    else if (left) left.appendChild(bell); else hd.appendChild(bell);
    paintBadge();
  }
  function paintBadge() {
    if (!badge) return;
    const n = unread().length;
    badge.hidden = !n; badge.textContent = n > 9 ? "9+" : String(n);
    if (bell) bell.setAttribute("aria-label", n ? "Inbox, " + n + " unread" : "Inbox");
  }

  /* ---------- inbox panel ---------- */
  function openInbox() {
    if (overlay) return;
    lastFocus = document.activeElement;
    overlay = document.createElement("div");
    overlay.id = "fc_inbox"; overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); overlay.setAttribute("aria-label", "Inbox");
    overlay.innerHTML = '<div class="inb-box"><div class="inb-top"><b>Inbox</b><span class="inb-sub">Messages from the Frontline Control Team</span><button type="button" class="inb-x" aria-label="Close">×</button></div><div class="inb-list" id="inb_list"></div></div>';
    overlay.addEventListener("click", e => { if (e.target === overlay) closeInbox(); });
    overlay.querySelector(".inb-x").onclick = closeInbox;
    document.addEventListener("keydown", onKey);
    document.body.appendChild(overlay);
    paintList(true);
    overlay.querySelector(".inb-x").focus();
    if (!loaded) load();
  }
  function closeInbox() {
    if (!overlay) return;
    overlay.remove(); overlay = null;
    document.removeEventListener("keydown", onKey);
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* ignore */ }
  }
  function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); closeInbox(); } }

  const FOOTER = '<div class="inb-ft"><hr><p>If you require any help with Frontline Control or have questions, please join our community at <a href="' + esc(FORUM) + '" target="_blank" rel="noopener noreferrer">' + esc(FORUM.replace(/^https?:\/\//, "")) + "</a>.</p></div>";

  function paintList(first) {
    const box = overlay && overlay.querySelector("#inb_list"); if (!box) return;
    if (!loaded) { box.innerHTML = '<div class="inb-empty">Loading…</div>'; return; }
    if (!items.length) { box.innerHTML = '<div class="inb-empty">No messages yet.<br>Updates from the Frontline Control Team will appear here.</div>'; return; }
    const fresh = first ? unread().map(a => a.id) : (box.__fresh || []);
    box.__fresh = fresh;
    box.innerHTML = items.map(a => '<article class="inb-msg' + (fresh.includes(a.id) ? " is-new" : "") + '">'
      + '<div class="inb-from"><img src="logo.png" alt="" width="40" height="40"><div><b>Frontline Control Team</b><span>' + esc(when(a.created_at || a.starts_at)) + "</span></div>" + (fresh.includes(a.id) ? '<em class="inb-tag">NEW</em>' : "") + "</div>"
      + '<h4 class="inb-title">' + esc(a.title) + '</h4><div class="inb-body fc-rich">' + rich(a.body) + "</div>" + FOOTER + "</article>").join("");
    lsAdd(READ_KEY, items.map(a => a.id), 200);
    paintBadge();
  }

  window.FCInbox = { open: openInbox, close: closeInbox, refresh: load };

  function init() {
    buildBell();
    /* hamburger.js adds the Forum button later; keep the bell just before it. */
    let tries = 0; const t = setInterval(() => { const f = document.getElementById("hd_forum"); if (f && bell && bell.nextElementSibling !== f && f.parentNode === bell.parentNode) f.parentNode.insertBefore(bell, f); if (f || ++tries > 20) clearInterval(t); }, 500);
    setTimeout(load, 1500);
    setInterval(load, POLL_MS);
    setInterval(maybeShowBanner, 1000);   // shows a waiting banner as soon as the player is signed in and the game has started
    document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
