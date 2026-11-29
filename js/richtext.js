/* Safe message formatting, shared by the game (inbox + banner) and the admin dashboard (editor + preview).
   Admins type a small markup; this turns it into HTML. All text is escaped first, so no HTML can be injected.
     **bold**   *italic*   __underline__   # Heading   ## Subheading   - bullet   1. numbered
     [link text](https://example.com)   and any bare link (https://…, www.…, or name.co.uk / .com / .org …) is clickable too.
   Links open in a new tab. Only http(s) and mailto links are ever produced. */
(function () {
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ESC[c]);
  const NOENT = "(?:(?!&quot;|&lt;|&gt;|&#39;)\\S)";
  const MD_LINK = /\[([^\]\n]+)\]\(\s*((?:https?:\/\/|mailto:)[^\s)]+)\s*\)/gi;
  const URL_RE = new RegExp("(?:https?:\\/\\/|www\\.)" + NOENT + "+", "gi");
  const MAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
  const DOM_RE = new RegExp("\\b(?:[a-z0-9-]+\\.)+(?:co\\.uk|org\\.uk|com|org|net|uk|io|gg|app|dev)\\b(?:\\/" + NOENT + "*)?", "gi");

  function anchor(href, label) {
    return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + "</a>";
  }
  /* Trim punctuation that belongs to the sentence, not the link. */
  function splitTrail(u) {
    let tail = "";
    for (;;) {
      const m = u.match(/(?:[.,;:!?]|&#39;|&quot;|\))$/);
      if (!m) break;
      if (m[0] === ")" && (u.match(/\(/g) || []).length >= (u.match(/\)/g) || []).length) break;
      tail = m[0] + tail; u = u.slice(0, -m[0].length);
    }
    return [u, tail];
  }

  function inline(raw) {
    let s = esc(raw);
    const hold = [];
    const stash = html => "\u0000" + (hold.push(html) - 1) + "\u0000";
    s = s.replace(MD_LINK, (_, label, url) => stash(anchor(url, label)));
    s = s.replace(URL_RE, m => {
      const [u, tail] = splitTrail(m);
      return stash(anchor(/^www\./i.test(u) ? "https://" + u : u, u)) + tail;
    });
    s = s.replace(MAIL_RE, m => stash(anchor("mailto:" + m, m)));
    s = s.replace(DOM_RE, m => {
      const [u, tail] = splitTrail(m);
      return stash(anchor("https://" + u, u)) + tail;
    });
    s = s.replace(/\*\*([^*\n](?:[^*\n]*[^*\n])?)\*\*/g, "<strong>$1</strong>")
         .replace(/__([^_\n](?:[^_\n]*[^_\n])?)__/g, "<u>$1</u>")
         .replace(/\*([^*\s](?:[^*\n]*[^*\s])?)\*/g, "<em>$1</em>");
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => hold[+i]);
  }

  function render(text) {
    const lines = String(text == null ? "" : text).replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let list = null, para = [];
    const endPara = () => { if (para.length) { out.push("<p>" + para.join("<br>") + "</p>"); para = []; } };
    const endList = () => { if (list) { out.push("</" + list + ">"); list = null; } };
    for (const line of lines) {
      let m;
      if (!line.trim()) { endPara(); endList(); continue; }
      if ((m = line.match(/^\s*(#{1,2})\s+(.+)$/))) { endPara(); endList(); out.push("<h" + (m[1].length + 2) + ">" + inline(m[2]) + "</h" + (m[1].length + 2) + ">"); continue; }
      if ((m = line.match(/^\s*[-•]\s+(.+)$/))) { endPara(); if (list !== "ul") { endList(); out.push("<ul>"); list = "ul"; } out.push("<li>" + inline(m[1]) + "</li>"); continue; }
      if ((m = line.match(/^\s*\d+[.)]\s+(.+)$/))) { endPara(); if (list !== "ol") { endList(); out.push("<ol>"); list = "ol"; } out.push("<li>" + inline(m[1]) + "</li>"); continue; }
      endList(); para.push(inline(line));
    }
    endPara(); endList();
    return out.join("");
  }

  /* Plain-text version (no markup) for short previews. */
  function plain(text) {
    return String(text == null ? "" : text)
      .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, "$1")
      .replace(/^\s*#{1,2}\s+/gm, "").replace(/^\s*[-•]\s+/gm, "")
      .replace(/\*\*|__/g, "").replace(/(^|\s)\*|\*(?=\s|$)/g, "$1");
  }

  window.FCRich = { render, plain, esc };
})();
