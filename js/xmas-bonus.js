/* Christmas bonus: one gift per day, 1 to 24 December.
   - Days follow the UTC calendar, so each new day opens at 00:00 UTC.
   - Missed days can be back-claimed from 1 December, until the event ends at the end of 24 December (UTC).
   - Each day's gift is fixed by the day and year (not by when it is claimed), so every device and the server agree. The random part is only which days include a free station and which type.
   - Cash: £20,000 on day 1, rising £10,000 every day to £250,000 on day 24. No random top-up and no rank multiplier, so the step is always exactly £10,000.
   - Some days also grant a free station (fire, police or ambulance) as a voucher, placed on the map at no cost (S.xs).
   - Claims are stored in S.xm = { y: year, c: { day: timestamp } }. Server mode sends claimxmas to the game server instead.
   - Shown at the top of the Ranks tab (desktop) and the Ranks page of the mobile menu. */
(function () {
  "use strict";
  const XM_MONTH = 11, XM_LAST = 24;
  const busy = {};
  const STN = { f: { n: "Fire station", i: "🚒" }, p: { n: "Police station", i: "🚓" }, a: { n: "Ambulance station", i: "🚑" } };

  function utc() {
    const t = new Date();
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
  }

  /* small seeded generator: same seed, same numbers, on every device and on the server */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* what a day gives, before anything is claimed. Same inputs always give the same gift. */
  function xmReward(y, d) {
    const r = mulberry32(y * 100 + d);
    const stR = r(), typeR = r();
    /* cash is fixed: £20,000 on day 1, rising £10,000 every day (day 24 = £250,000) */
    const cash = 20000 + 10000 * (d - 1);
    /* the random part is which days give a free station, and which type */
    const station = stR < 0.25 ? ["f", "p", "a"][Math.floor(typeR * 3)] : null;
    return { cash, station };
  }

  function xmState() {
    const u = utc();
    let phase = "before";
    if (u.m === XM_MONTH && u.d >= 1 && u.d <= XM_LAST) phase = "live";
    else if (u.m === XM_MONTH && u.d > XM_LAST) phase = "ended";
    const claimed = (S.xm && S.xm.y === u.y && S.xm.c) ? S.xm.c : {};
    const today = phase === "live" ? u.d : (phase === "ended" ? XM_LAST : 0);
    const days = [];
    for (let d = 1; d <= XM_LAST; d++) {
      let status;
      if (claimed[d]) status = "claimed";
      else if (phase === "before") status = "locked";
      else if (phase === "ended") status = "missed";
      else status = d <= today ? "avail" : "locked";
      days.push({ d, status, reward: xmReward(u.y, d) });
    }
    return { phase, y: u.y, today, claimed, days };
  }

  window.xmClaim = async function (d, quiet) {
    const st = xmState();
    const cur = st.days[d - 1];
    if (st.phase !== "live" || !cur || cur.status !== "avail" || busy[d]) return false;
    busy[d] = 1;
    const { cash, station } = cur.reward;
    try {
      if (window.SRV && SRV.on) {
        /* the server runs this same function in its sandbox (engine.js FN_OK), so the claim and the save follow the browser code */
        await SRV.act({ type: "fn", name: "xmClaim", args: [d] });
      } else {
        S.xm = { y: st.y, c: Object.assign({}, st.claimed, { [d]: Date.now() }) };
        S.cr += cash;
        try { ldg("bn", "Christmas bonus (day " + d + ")", cash); } catch (e) {}
        if (station) {
          S.xs = Object.assign({ f: 0, p: 0, a: 0 }, S.xs);
          S.xs[station]++;
        }
        try { log("🎄 Christmas bonus (day " + d + "): +£" + fmt(cash) + (station ? " and a free " + STN[station].n.toLowerCase() + " to place" : "")); } catch (e) {}
        persist();
      }
    } catch (e) {
      console.error("Christmas bonus claim failed", e);
      try { toast("Couldn't claim day " + d + ". Try again."); } catch (x) {}
      return false;
    } finally {
      busy[d] = 0;
    }
    try { paint(); } catch (e) {}
    if (!quiet) {
      try { toast("🎄 Day " + d + " claimed: +£" + fmt(cash) + (station ? ". " + STN[station].i + " Free " + STN[station].n.toLowerCase() + " ready to place on the map" : "")); } catch (e) {}
    }
    return true;
  };

  window.xmClaimAll = async function () {
    const ready = xmState().days.filter(x => x.status === "avail");
    let n = 0, total = 0, stations = 0;
    for (const x of ready) {
      if (await xmClaim(x.d, true)) { n++; total += x.reward.cash; if (x.reward.station) stations++; }
    }
    if (n) {
      let msg = "🎄 " + n + " gift" + (n > 1 ? "s" : "") + " claimed: +£" + fmt(total);
      if (stations) msg += ". " + stations + " free station" + (stations > 1 ? "s" : "") + " to place";
      try { toast(msg); } catch (e) {}
    }
  };

  function xmCard() {
    const st = xmState();
    const head = (icon, title, sub) =>
      `<div class="xm-head"><span class="xm-ttl">${icon} ${title}</span><span class="xm-sub">${sub}</span></div>`;

    if (st.phase === "before") {
      return `<div class="xm-card xm-tease">${head("🎄", "Christmas bonus", "Opens 1 December")}
        <p class="xm-note">A gift every day from 1 to 24 December, with some days including a free station. Each day resets at 00:00 UTC.</p></div>`;
    }

    const avail = st.days.filter(x => x.status === "avail");
    const got = st.days.filter(x => x.status === "claimed").length;
    const ended = st.phase === "ended";
    const vouchers = S.xs || {};
    const owed = ["f", "p", "a"].filter(k => (vouchers[k] || 0) > 0).map(k => STN[k].i + "×" + vouchers[k]).join(" ");

    const sub = ended ? "Ended" : (avail.length ? avail.length + " gift" + (avail.length > 1 ? "s" : "") + " ready" : "All caught up");
    const tiles = st.days.map(x => {
      /* gifts stay hidden until claimed: only a claimed day shows its cash and station */
      if (x.status === "claimed") {
        const st2 = x.reward.station ? `<i class="xm-st">${STN[x.reward.station].i} free</i>` : "";
        return `<div class="xm-t xm-c"><small>Day ${x.d}</small><b>✓</b><span>£${fmt(x.reward.cash)}</span>${st2}</div>`;
      }
      if (x.status === "avail") return `<button type="button" class="xm-t xm-a" onclick="xmClaim(${x.d})"><small>Day ${x.d}</small><b>🎁</b><span>Open</span></button>`;
      if (x.status === "missed") return `<div class="xm-t xm-m"><small>Day ${x.d}</small><b>–</b><span>Missed</span></div>`;
      return `<div class="xm-t xm-l"><small>Day ${x.d}</small><b>🔒</b><span>???</span></div>`;
    }).join("");

    const btn = avail.length > 1
      ? `<button type="button" class="xm-all" onclick="xmClaimAll()">Claim all ready (${avail.length})</button>`
      : "";
    const ownedNote = owed ? ` Free stations to place: ${owed}.` : "";
    const note = ended
      ? `The Christmas bonus has ended. You claimed ${got} of 24 gifts.${ownedNote}`
      : `${got} of 24 claimed. Miss a day and you can claim it later, until 24 December. Days reset at 00:00 UTC.${ownedNote}`;

    return `<div class="xm-card">${head("🎄", "Christmas bonus", sub)}
      <div class="xm-grid">${tiles}</div>
      ${btn ? `<div class="xm-act">${btn}</div>` : ""}
      <p class="xm-note">${note}</p></div>`;
  }
  /* one line for the mobile menu's Bonuses section; null hides the row (outside 1 to 24 December) */
  window.xmBonusSub = function () {
    const st = xmState();
    if (st.phase !== "live") return null;
    const n = st.days.filter(x => x.status === "avail").length;
    return n ? n + " gift" + (n > 1 ? "s" : "") + " ready" : "All caught up";
  };

  window.xmCardHtml = xmCard;

  /* Put the card at the top of the Ranks tab (desktop) and the Ranks page of the mobile menu */
  const wrapTab = window.rkH;
  if (typeof wrapTab === "function") {
    window.rkH = function () {
      return wrapTab.apply(this, arguments).replace('<div class="rk-tab">', '<div class="rk-tab">' + xmCard());
    };
  }
  const wrapFlat = window.rkFlatH;
  if (typeof wrapFlat === "function") {
    window.rkFlatH = function () {
      return xmCard() + wrapFlat.apply(this, arguments);
    };
  }
})();
