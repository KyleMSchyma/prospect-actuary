/* Prospect Actuary: the workbench (UX spec M1, Kyle 2026-11-30). Loaded by shared/nav.js on every page.
 *
 * One small store, saved in this browser ("pa-workbench"), for the players and picks someone collects while browsing:
 *   give / get : a trade in progress, in the Trade Calculator's own link format ("Name|POS", "pick-1.01")
 *   cmp        : up to 4 players to compare (data/players.json ids, the compare page's format)
 * and the bottom tray that shows them on every page, with live totals and buttons into the Trade Calculator and
 * Player comparison. Values come from shared/engine.js for the saved league, like everywhere else; nothing new is modelled.
 * The tray uses the calculator's own 10% rule: within 10% of each other is "too close to call".
 *
 *   PAWork.state()                     -> {give:[], get:[], cmp:[]}  items {t, id, n, p}
 *   PAWork.addTrade(item)              -> "give" | "get" (first add goes to You give, the next to You get when it is empty)
 *   PAWork.toggleCompare(item)         -> true when added, false when removed, null when 4 are already in
 *   PAWork.has(kind, item)  PAWork.remove(kind, key)  PAWork.swap()  PAWork.clear(kind)
 * Every change fires window "pa:state-change" with detail {key:"workbench", state}; other tabs follow through "storage".
 * No per-row table buttons (Kyle 2026-11-14: one "Start a trade" button per table); items come from search and profiles.
 */
(function(){
  if (window.PAWork) return;
  const KEY = "pa-workbench", MINK = "pa-wb-min", MAXC = 4;
  const root = (window.PANav && window.PANav.root != null) ? window.PANav.root : (window.PA_ROOT != null ? window.PA_ROOT : "../");
  const here = (location.pathname.match(/([^\/]+)\/(index\.html)?$/) || [])[1] || "";
  const esc = t => String(t==null ? "" : t).replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const fmt = x => (Math.round(x/100)*100).toLocaleString("en-US");      // nearest 100, like every value on the site
  const clean = a => Array.isArray(a) ? a.filter(x=>x && typeof x.n==="string" && (x.t || x.id)).slice(0, 12) : [];
  function read(){ try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"); return {give: clean(o.give), get: clean(o.get), cmp: clean(o.cmp).filter(x=>x.id).slice(0, MAXC)}; }
    catch(e){ return {give:[], get:[], cmp:[]}; } }
  let W = read();
  function write(){ try { localStorage.setItem(KEY, JSON.stringify(W)); } catch(e){} fire(); }
  function fire(){ draw(); try { window.dispatchEvent(new CustomEvent("pa:state-change", {detail:{key:"workbench", state: state()}})); } catch(e){} }
  const state = () => JSON.parse(JSON.stringify(W));
  const keyOf = (kind, it) => kind==="cmp" ? it.id : it.t;
  const has = (kind, it) => kind==="trade" ? W.give.concat(W.get).some(x=>x.t===it.t) : W[kind].some(x=>keyOf(kind, x)===keyOf(kind, it));
  function item(it){ return {t: it.t || null, id: it.id || null, n: String(it.n||"").slice(0, 60), p: it.p || ""}; }
  function addTrade(it){ it = item(it); if (!it.t) return null;
    if (has("trade", it)) return W.give.some(x=>x.t===it.t) ? "give" : "get";
    const side = W.give.length && !W.get.length ? "get" : "give";
    W[side].push(it); write(); return side; }
  function toggleCompare(it){ it = item(it); if (!it.id) return null;
    if (has("cmp", it)) { W.cmp = W.cmp.filter(x=>x.id!==it.id); write(); return false; }
    if (W.cmp.length >= MAXC) return null;
    W.cmp.push(it); write(); return true; }
  function remove(kind, key){ if (kind==="trade") { W.give = W.give.filter(x=>x.t!==key); W.get = W.get.filter(x=>x.t!==key); }
    else W[kind] = W[kind].filter(x=>keyOf(kind, x)!==key); write(); }
  function swap(){ [W.give, W.get] = [W.get, W.give]; write(); }
  function clear(kind){ if (kind==="trade" || !kind) { W.give = []; W.get = []; } if (kind==="cmp" || !kind) W.cmp = []; write(); }
  window.addEventListener("storage", e=>{ if (e.key===KEY) { W = read(); fire(); } });

  // ---------- toast ----------
  let toastT = null;
  function toast(msg){ let t = document.getElementById("paToast");
    if (!t) { t = document.createElement("div"); t.id = "paToast"; t.className = "pa-toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(()=>t.classList.remove("on"), 1800); }

  // ---------- values: the same engine as the rest of the site, loaded only when the tray has a trade in it ----------
  let VAL = null;
  const loadScript = src => new Promise((ok, no)=>{ const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  function values(){
    if (!VAL) VAL = (async ()=>{
      if (!window.PALeague) await loadScript(root + "shared/league.js");
      if (!window.PAEngine) await loadScript(root + "shared/engine.js");
      if (!window.TV) await loadScript(root + "trade-values/data/tv.js");
      const E = window.PAEngine(window.TV, window.TVAGE); if (!E) return null;
      const idx = {}; window.TV.players.forEach((pl,i)=>idx[pl.n+"|"+pl.p] = i);
      return {E, idx};
    })().catch(()=>null);
    return VAL;
  }
  function priced(V){
    const L = window.PALeague, S = L.load(), mode = L.loadMode(), C = V.E.compute(S);
    const one = it => { const m = /^pick-(\d\.\d\d)$/.exec(it.t || "");
      if (m) { const pk = C.picks.find(x=>x.slot===m[1]); return mode==="d" && pk ? pk.v : 0; }
      const i = V.idx[it.t]; return i==null ? 0 : Math.max(0, mode==="d" ? C.d[i] : C.r[i]); };
    const a = W.give.reduce((s,x)=>s+one(x), 0), b = W.get.reduce((s,x)=>s+one(x), 0);
    return {a, b, mode, S, one};
  }
  // the calculator's verdict rule: gap / bigger side under 10% = too close to call
  function verdict(a, b){
    if (!W.give.length || !W.get.length) return W.give.length || W.get.length ? `Add to “${W.give.length ? "You get" : "You give"}”` : "";
    const d = b - a, mx = Math.max(a, b); if (!(mx > 0)) return "Both sides are worth 0";
    if (Math.abs(d)/mx < 0.10) return "Too close to call";
    return d > 0 ? `You win by ${fmt(d)}` : `You lose by ${fmt(-d)}`;
  }

  // ---------- the tray ----------
  const onCalc = here === "trade-calculator", onCmp = here === "compare";
  let tray = null, mini = false; try { mini = localStorage.getItem(MINK) === "1"; } catch(e){}
  const chip = (kind, it, extra) => `<span class="wb-chip"><span class="pos pos-${esc(it.p)}">${esc(it.p==="PICK" ? "PK" : it.p)}</span><span class="nm">${esc(it.n)}</span>${extra||""}<button type="button" class="x" data-rm="${esc(kind)}" data-k="${esc(kind==="cmp" ? it.id : it.t)}" aria-label="Remove ${esc(it.n)}">×</button></span>`;
  function calcUrl(){ const L = window.PALeague, S = L ? L.load() : null, lg = S && L.param(S), mode = L && L.loadMode()==="r" ? "redraft" : "dynasty";
    const q = [`mode=${mode}`]; if (W.give.length) q.push("give=" + W.give.map(x=>encodeURIComponent(x.t)).join("~"));
    if (W.get.length) q.push("get=" + W.get.map(x=>encodeURIComponent(x.t)).join("~")); if (lg) q.push(lg);
    return `${root}trade-calculator/?${q.join("&")}`; }
  function cmpUrl(){ const L = window.PALeague, lg = L ? L.param(L.load()) : ""; return `${root}compare/?ids=${W.cmp.map(x=>encodeURIComponent(x.id)).join(",")}${lg ? "&"+lg : ""}`; }
  function place(){ if (!tray) return;
    const bn = document.querySelector(".pa-bnav"), off = bn && getComputedStyle(bn).display !== "none" ? bn.offsetHeight : 0;
    tray.style.bottom = off + "px";
    document.documentElement.style.setProperty("--wb-h", (tray.hidden ? 0 : tray.offsetHeight) + "px");
    document.body.classList.toggle("pa-wb-on", !tray.hidden); }
  async function draw(){
    const showT = !onCalc && (W.give.length || W.get.length), showC = !onCalc && !onCmp && W.cmp.length;
    if (!tray) { if (!showT && !showC) return; tray = document.createElement("aside"); tray.className = "pa-wb"; tray.setAttribute("aria-label", "Workbench: your trade and comparison"); document.body.appendChild(tray);
      tray.addEventListener("click", e=>{
        const rm = e.target.closest("[data-rm]"); if (rm) { remove(rm.dataset.rm, rm.dataset.k); return; }
        const b = e.target.closest("[data-act]"); if (!b) return;
        const a = b.dataset.act;
        if (a==="swap") swap(); else if (a==="clear-t") clear("trade"); else if (a==="clear-c") clear("cmp");
        else if (a==="min" || a==="max") { mini = a==="min"; try { localStorage.setItem(MINK, mini ? "1" : "0"); } catch(e){} draw(); } });
      window.addEventListener("resize", place); }
    tray.hidden = !showT && !showC; if (tray.hidden) { place(); return; }
    tray.classList.toggle("mini", mini);
    const nT = W.give.length + W.get.length, nC = W.cmp.length;
    if (mini) {
      tray.innerHTML = `<div class="in"><button type="button" class="wb-open" data-act="max" aria-expanded="false">` +
        `${showT ? `<span>Trade <b>${nT}</b></span>` : ""}${showC ? `<span>Compare <b>${nC}/${MAXC}</b></span>` : ""}<span class="wb-more">Show ▴</span></button></div>`;
      place(); return; }
    tray.innerHTML = `<div class="in">` +
      (showT ? `<section class="wb-sec wb-trade" aria-label="Trade in progress"><div class="wb-row">` +
        `<div class="wb-side"><span class="lbl" style="color:var(--sideA)">You give <b class="num" id="wbA">…</b></span><div class="wb-chips">${W.give.map(x=>chip("trade", x)).join("") || `<span class="muted small">nothing yet</span>`}</div></div>` +
        `<button type="button" class="btn wb-swap" data-act="swap" aria-label="Swap sides" title="Swap sides">⇄</button>` +
        `<div class="wb-side"><span class="lbl" style="color:var(--sideB)">You get <b class="num" id="wbB">…</b></span><div class="wb-chips">${W.get.map(x=>chip("trade", x)).join("") || `<span class="muted small">nothing yet</span>`}</div></div>` +
        `</div><div class="wb-foot"><span class="wb-v" id="wbV"></span><span class="wb-acts"><button type="button" class="btn sm" data-act="clear-t">Clear</button><a class="btn primary sm" href="${esc(calcUrl())}">Open in <span class="wb-long">Trade </span>Calculator →</a></span></div></section>` : "") +
      (showC ? `<section class="wb-sec wb-cmp" aria-label="Players to compare"><div class="wb-row"><span class="lbl">Compare <b>${nC}/${MAXC}</b></span><div class="wb-chips">${W.cmp.map(x=>chip("cmp", x)).join("")}</div>` +
        `<span class="wb-acts"><button type="button" class="btn sm" data-act="clear-c">Clear</button><a class="btn primary sm" href="${esc(cmpUrl())}">Compare<span class="wb-long"> side by side</span> →</a></span></div></section>` : "") +
      `<button type="button" class="wb-min" data-act="min" aria-label="Minimize the tray" title="Minimize"><span class="wb-long">Minimize </span>▾</button></div>`;
    place();
    if (showT) { const V = await values(); if (!V || !tray || tray.hidden || mini) return;
      const P = priced(V), A = document.getElementById("wbA"), B = document.getElementById("wbB"), v = document.getElementById("wbV");
      if (A) A.textContent = fmt(P.a); if (B) B.textContent = fmt(P.b);
      if (v) { const red = P.mode==="r", pk = red && W.give.concat(W.get).some(x=>/^pick-/.test(x.t));
        v.innerHTML = `<b>${esc(verdict(P.a, P.b))}</b> <span class="muted small wb-long">${red ? "Redraft" : "Dynasty"} values, ${esc(window.PALeague.short(P.S))}${pk ? ". Picks count in dynasty only" : ""}</span>`; }
      place(); }
  }
  window.addEventListener("pa:state-change", e=>{ if (e.detail && e.detail.key==="league") { VAL && draw(); } });
  window.PAWork = {state, addTrade, toggleCompare, has, remove, swap, clear, toast, MAXC,
    // a ready-made click handler: buttons carrying data-wb="trade|cmp" data-t data-id data-n data-p
    click(btn){ const it = {t: btn.dataset.t, id: btn.dataset.id, n: btn.dataset.n, p: btn.dataset.p};
      if (btn.dataset.wb==="trade") { const side = addTrade(it); if (side) toast(`${it.n} is in “${side==="give" ? "You give" : "You get"}”`); }
      else { const r = toggleCompare(it); toast(r===null ? `Compare holds ${MAXC} players. Remove one first.` : r ? `${it.n} added to Compare (${W.cmp.length}/${MAXC})` : `${it.n} removed from Compare`); }
      mark(); },
    mark };
  // buttons anywhere on the page show whether their item is already in the tray
  function mark(scope){ (scope || document).querySelectorAll("[data-wb]").forEach(b=>{
    const it = {t: b.dataset.t, id: b.dataset.id}, on = b.dataset.wb==="trade" ? has("trade", it) : has("cmp", it);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    if (b.dataset.wb==="cmp") { const full = !on && W.cmp.length >= MAXC; b.classList.toggle("full", full); b.title = full ? `Compare holds ${MAXC} players` : on ? "Remove from Compare" : "Add to Compare"; }
    else b.title = on ? "In your trade (see the tray)" : "Add to your trade"; }); }
  window.addEventListener("pa:state-change", ()=>mark());
  document.addEventListener("click", e=>{ const b = e.target.closest("button[data-wb]"); if (b && !b.closest(".pa-results")) { e.preventDefault(); window.PAWork.click(b); } });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ()=>{ draw(); mark(); }); else { draw(); mark(); }
})();
