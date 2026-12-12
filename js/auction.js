/* Iowa AT PAC — Silent Auction frontend
 * Talks to the Apps Script "Public API" web app.
 * ---------------------------------------------------------------
 * SET THIS after you deploy the Apps Script Public API web app:
 */
var AUCTION_API = "https://script.google.com/macros/s/AKfycbx2tyrIPK7pr5s5kDdQ7UIwYrVEjJPPKU6t2ZnwnCW5HAzI9tQhJI4UkipS88KMNfF6Nw/exec";
/* --------------------------------------------------------------- */

(function () {
  "use strict";

  var statusEl = document.getElementById("auction-status");
  var gridEl = document.getElementById("auction-grid");
  var signinEl = document.getElementById("auction-signin");
  if (!gridEl) return; // not the auction page

  var STATE = null;
  var POLL_MS = 8000;
  var configured = /^https:\/\/script\.google\./.test(AUCTION_API);

  var store = {
    get token() { try { return localStorage.getItem("iapac_token"); } catch (e) { return null; } },
    get name()  { try { return localStorage.getItem("iapac_name") || ""; } catch (e) { return ""; } },
    get email() { try { return localStorage.getItem("iapac_email") || ""; } catch (e) { return ""; } },
    set: function (t, n, em) { try { localStorage.setItem("iapac_token", t); localStorage.setItem("iapac_name", n || ""); localStorage.setItem("iapac_email", em || ""); } catch (e) {} },
    clear: function () { try { localStorage.removeItem("iapac_token"); } catch (e) {} }
  };

  /* ---------- API ---------- */
  function apiGet() {
    return fetch(AUCTION_API + "?action=getAuction", { method: "GET" }).then(function (r) { return r.json(); });
  }
  function apiPost(payload) {
    return fetch(AUCTION_API, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  /* ---------- helpers ---------- */
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  function money(n){var c=(STATE&&STATE.auction&&STATE.auction.currency)||"$";return c+(Number(n)||0).toLocaleString(undefined,{minimumFractionDigits:0,maximumFractionDigits:2});}
  function isMe(email){return store.email && String(email||"").toLowerCase()===store.email.toLowerCase();}

  /* ---------- render ---------- */
  function renderStatus() {
    if (!statusEl) return;
    if (!configured) { statusEl.innerHTML = '<div class="auc-banner draft">The auction is being set up. Please check back soon.</div>'; return; }
    if (!STATE) return;
    var a = STATE.auction, s = a.status, html = "";
    if (s === "open") {
      html = '<div class="auc-banner open"><span class="dot"></span> Bidding is open' + countdown(a.endAt, " · ends in ") + '</div>';
    } else if (s === "scheduled") {
      html = '<div class="auc-banner soon">Bidding opens ' + esc(fmt(a.startAt)) + '</div>';
    } else if (s === "closed") {
      html = '<div class="auc-banner closed">This auction has ended. Thank you to everyone who bid.</div>';
    } else {
      html = '<div class="auc-banner draft">The auction will open soon. Check back closer to the event.</div>';
    }
    statusEl.innerHTML = html;
  }

  function renderSignin() {
    if (!signinEl) return;
    if (!configured || !STATE || STATE.auction.status !== "open") { signinEl.innerHTML = ""; return; }
    if (store.token) {
      signinEl.innerHTML = 'Signed in as <b>' + esc(store.name || store.email) + '</b> · <button class="linklike" id="auc-signout">Sign out</button>';
      var so = document.getElementById("auc-signout"); if (so) so.onclick = function () { store.clear(); render(); };
    } else {
      signinEl.innerHTML = '<button class="linklike" id="auc-signin-link">Sign in to bid</button>';
      var sl = document.getElementById("auc-signin-link"); if (sl) sl.onclick = function () { openSignin(); };
    }
  }

  function render() {
    renderStatus();
    renderSignin();
    if (!configured) { gridEl.innerHTML = ""; return; }
    if (!STATE) return;
    var items = STATE.items || [];
    if (!items.length) {
      gridEl.innerHTML = '<p class="muted" style="grid-column:1/-1;text-align:center;">Items will be posted here soon.</p>';
      return;
    }
    var open = STATE.auction.status === "open";
    gridEl.innerHTML = "";
    items.forEach(function (it) {
      var card = document.createElement("div");
      card.className = "auc-item";
      var leads = open && isMe(leaderEmailFor(it.id));
      var media = it.imageUrl
        ? '<div class="auc-photo"><img src="' + esc(it.imageUrl) + '" alt="' + esc(it.name) + '" loading="lazy"></div>'
        : '<div class="auc-photo is-empty" data-label="' + esc(it.name) + '"></div>';
      var bidline = Number(it.highBid) > 0
        ? '<div class="auc-high">' + money(it.highBid) + ' <span class="auc-sub">high bid · ' + esc(it.bidCount || 0) + ' bids</span></div>'
        : '<div class="auc-high">' + money(it.startingBid) + ' <span class="auc-sub">starting bid</span></div>';
      var leadTag = leads ? '<div class="auc-lead">You are the top bidder</div>' : (it.highBidderName ? '<div class="auc-sub">Top: ' + esc(it.highBidderName) + '</div>' : '');
      var btn = open && (it.status === "open")
        ? '<button class="btn btn-primary auc-bid" data-id="' + esc(it.id) + '">Place bid (' + money(it.minNext) + '+)</button>'
        : '<button class="btn btn-outline" disabled>' + (open ? "Closed" : "Bidding closed") + '</button>';
      card.innerHTML = media +
        '<div class="auc-body"><h3>' + esc(it.name) + '</h3>' +
        (it.description ? '<p class="auc-desc">' + esc(it.description) + '</p>' : '') +
        bidline + leadTag + btn + '</div>';
      gridEl.appendChild(card);
    });
    gridEl.querySelectorAll(".auc-bid").forEach(function (b) {
      b.onclick = function () { onBidClick(b.getAttribute("data-id")); };
    });
  }

  function leaderEmailFor() { return null; } // server masks emails; "you lead" set on successful bid

  /* ---------- bidding ---------- */
  function onBidClick(id) {
    var item = (STATE.items || []).filter(function (x) { return String(x.id) === String(id); })[0];
    if (!item) return;
    if (!store.token) { openSignin(function () { openBid(item); }); return; }
    openBid(item);
  }

  function openBid(item) {
    modal(
      '<h3>' + esc(item.name) + '</h3>' +
      '<p class="muted">Current ' + (Number(item.highBid) > 0 ? "high bid " + money(item.highBid) : "starting bid " + money(item.startingBid)) + '. Minimum next bid ' + money(item.minNext) + '.</p>' +
      '<label>Your bid amount</label>' +
      '<input id="bidAmount" type="number" inputmode="decimal" min="' + item.minNext + '" step="1" value="' + item.minNext + '">' +
      '<div class="modal-actions"><button class="btn btn-primary" id="bidSubmit">Place bid</button>' +
      '<button class="btn btn-ghost-dark" data-close>Cancel</button></div>' +
      '<p class="modal-msg" id="bidMsg"></p>'
    );
    document.getElementById("bidSubmit").onclick = function () {
      var amt = Number(document.getElementById("bidAmount").value);
      var msg = document.getElementById("bidMsg");
      if (!(amt >= item.minNext)) { msg.textContent = "Bid must be at least " + money(item.minNext) + "."; return; }
      this.disabled = true; msg.textContent = "Placing bid…";
      apiPost({ action: "placeBid", token: store.token, itemId: item.id, amount: amt, name: store.name })
        .then(function (res) {
          if (res.ok) { closeModal(); toast("You are the top bidder on " + item.name + "!"); refresh(); }
          else if (res.needAuth) { store.clear(); closeModal(); openSignin(function () { openBid(item); }); }
          else { msg.textContent = res.error || "Could not place bid."; document.getElementById("bidSubmit").disabled = false; if (res.minNext) item.minNext = res.minNext; }
        })
        .catch(function () { msg.textContent = "Network error. Try again."; document.getElementById("bidSubmit").disabled = false; });
    };
  }

  /* ---------- sign-in (email code) ---------- */
  function openSignin(after) {
    modal(
      '<h3>Sign in to bid</h3>' +
      '<p class="muted">We will email you a one-time code to confirm your address.</p>' +
      '<label>Name</label><input id="suName" value="' + esc(store.name) + '">' +
      '<label>Email</label><input id="suEmail" type="email" value="' + esc(store.email) + '">' +
      '<label>Phone (optional)</label><input id="suPhone" type="tel">' +
      '<div class="modal-actions"><button class="btn btn-primary" id="suSend">Send code</button>' +
      '<button class="btn btn-ghost-dark" data-close>Cancel</button></div>' +
      '<p class="modal-msg" id="suMsg"></p>'
    );
    document.getElementById("suSend").onclick = function () {
      var name = v("suName"), email = v("suEmail"), phone = v("suPhone"), msg = document.getElementById("suMsg");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = "Enter a valid email."; return; }
      this.disabled = true; msg.textContent = "Sending…";
      apiPost({ action: "requestCode", email: email, name: name, phone: phone })
        .then(function (res) {
          if (res.ok) { codeStep(name, email, phone, after); }
          else { msg.textContent = res.error || "Could not send code."; document.getElementById("suSend").disabled = false; }
        })
        .catch(function () { msg.textContent = "Network error. Try again."; document.getElementById("suSend").disabled = false; });
    };
  }

  function codeStep(name, email, phone, after) {
    modal(
      '<h3>Enter your code</h3>' +
      '<p class="muted">We emailed a 6-digit code to <b>' + esc(email) + '</b>. It expires in 10 minutes.</p>' +
      '<label>6-digit code</label><input id="suCode" inputmode="numeric" maxlength="6" placeholder="123456">' +
      '<div class="modal-actions"><button class="btn btn-primary" id="suVerify">Verify</button>' +
      '<button class="btn btn-ghost-dark" data-close>Cancel</button></div>' +
      '<p class="modal-msg" id="suMsg"></p>'
    );
    document.getElementById("suVerify").onclick = function () {
      var code = v("suCode"), msg = document.getElementById("suMsg");
      if (!/^\d{6}$/.test(code)) { msg.textContent = "Enter the 6-digit code."; return; }
      this.disabled = true; msg.textContent = "Verifying…";
      apiPost({ action: "verifyCode", email: email, code: code, name: name, phone: phone })
        .then(function (res) {
          if (res.ok && res.token) { store.set(res.token, res.name || name, res.email || email); closeModal(); render(); toast("You are signed in."); if (typeof after === "function") after(); }
          else { msg.textContent = res.error || "Invalid code."; document.getElementById("suVerify").disabled = false; }
        })
        .catch(function () { msg.textContent = "Network error. Try again."; document.getElementById("suVerify").disabled = false; });
    };
  }

  /* ---------- modal + toast ---------- */
  var backdrop;
  function modal(html) {
    closeModal();
    backdrop = document.createElement("div");
    backdrop.className = "auc-modal-backdrop";
    backdrop.innerHTML = '<div class="auc-modal" role="dialog" aria-modal="true"><button class="auc-modal-x" data-close aria-label="Close">&times;</button>' + html + '</div>';
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop || e.target.hasAttribute("data-close")) closeModal(); });
  }
  function closeModal() { if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); backdrop = null; }

  var toastEl;
  function toast(m) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "auc-toast"; document.body.appendChild(toastEl); }
    toastEl.textContent = m; toastEl.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  /* ---------- time ---------- */
  function fmt(iso) { if (!iso) return ""; var d = new Date(iso); return isNaN(d) ? iso : d.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function countdown(endIso, prefix) {
    if (!endIso) return "";
    var ms = Date.parse(endIso) - Date.now(); if (isNaN(ms) || ms <= 0) return "";
    var d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000), m = Math.floor(ms % 3600000 / 60000);
    var parts = []; if (d) parts.push(d + "d"); if (h || d) parts.push(h + "h"); parts.push(m + "m");
    return (prefix || "") + parts.join(" ");
  }

  function v(id) { return (document.getElementById(id).value || "").trim(); }

  /* ---------- load + poll ---------- */
  function refresh() {
    if (!configured) { render(); return; }
    apiGet().then(function (res) {
      if (res && res.ok) { STATE = res; render(); }
      else { gridEl.innerHTML = '<p class="muted" style="grid-column:1/-1;text-align:center;">The auction is not available right now.</p>'; }
    }).catch(function () {
      if (!STATE) gridEl.innerHTML = '<p class="muted" style="grid-column:1/-1;text-align:center;">Could not load the auction. Please refresh.</p>';
    });
  }

  render();     // paint setup/loading state immediately
  refresh();
  setInterval(function () { if (!document.hidden && !backdrop) refresh(); }, POLL_MS);
})();
