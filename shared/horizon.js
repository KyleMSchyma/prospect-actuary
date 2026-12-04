/* Prospect Actuary: now-vs-future views and tier odds, written once (UX spec M3, Kyle 2026-11-30).
 *
 * Win-Now / Balanced / Rebuild (Kyle 11-30: "basically now/future values; don't include the discount value"):
 *   Win-Now  = the rest-of-2026 part of a player's dynasty value              (engine parts[0], same split as /moves/)
 *   Rebuild  = the 2027-2031 part (dynasty value minus rest of 2026); 2027 rookie picks are all future
 *   Balanced = the full dynasty value, exactly what every table shows
 * All three are on the same 100,000 scale and add up: Win-Now + Rebuild = Balanced. No discount rate is changed, nothing
 * is re-modelled; the tables, the verdicts and R parity are untouched. Saved in this browser ("pa-horizon") and ?horizon=.
 *
 * Tier names (spec): Elite / Starter / Flex / Bench = the models' top / second / third tier / no tier season
 * (QB 8/16/24, RB 8/16/24, WR 12/24/36, TE 6/12/18). Prospects and 2027 picks: best finish in years 1-3 (draft models).
 * NFL players (11-30, M4, Kyle approved; Football A117): NEXT season's finish, from trade-values/data/vt.js (window.TVT,
 * written weekly by Football Trade_Values/dv_16_vet_tier_odds.R: 0.5 x recalibrated engine simulation + 0.5 x last-finish table).
 * Percentages are rounded to whole numbers that sum to 100 (largest remainder).
 */
(function(){
  if (window.PAHorizon) return;
  const H = [["win_now","Win-Now","Rest of 2026 only"],["balanced","Balanced","Full dynasty value, 2026-2031"],["rebuild","Rebuild","2027-2031 only"]];
  const TIERS = {QB:[8,16,24], RB:[8,16,24], WR:[12,24,36], TE:[6,12,18]};
  const NAMES = ["Elite","Starter","Flex","Bench"];
  const ok = h => H.some(x=>x[0]===h);
  function load(){ let h = null; try { h = new URLSearchParams(location.search).get("horizon"); } catch(e){}
    if (!ok(h)) try { h = localStorage.getItem("pa-horizon"); } catch(e){}
    return ok(h) ? h : "balanced"; }
  function save(h){ if (!ok(h)) return; try { localStorage.setItem("pa-horizon", h); } catch(e){}
    try { const u = new URL(location.href); if (h==="balanced") u.searchParams.delete("horizon"); else u.searchParams.set("horizon", h); history.replaceState(history.state, "", u); } catch(e){}
    try { window.dispatchEvent(new CustomEvent("pa:state-change", {detail:{key:"horizon", state:h}})); } catch(e){} }
  // now / future / all on the 100k scale for one engine row (C.dynAll entry) or a pick row
  function split(row, C){
    if (!row) return {now:0, fut:0, all:0};
    if (row.pick) return {now:0, fut:row.v, all:row.v};
    const f = row.raw > 0 ? row.v/row.raw : (C && C.topD ? 1e5/C.topD : 0);
    const now = Math.max(0, (row.parts && row.parts[0] ? row.parts[0].v : 0)*f), all = row.v;
    return {now, fut:Math.max(0, all-now), all};
  }
  const pick = (s, h) => h==="win_now" ? s.now : h==="rebuild" ? s.fut : s.all;
  const label = h => (H.find(x=>x[0]===h)||H[1])[1], desc = h => (H.find(x=>x[0]===h)||H[1])[2];
  // segmented control; onChange(h) after it is saved
  function toggle(el, onChange){
    const cur = load();
    el.classList.add("tabs","seg","pa-hz"); el.setAttribute("role","group"); el.setAttribute("aria-label","Value view: now or future");
    el.innerHTML = H.map(([k,l,d])=>`<button type="button" data-h="${k}" aria-pressed="${k===cur}" title="${d}">${l}</button>`).join("");
    el.addEventListener("click", e=>{ const b = e.target.closest("button[data-h]"); if (!b) return;
      el.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed", x===b)); save(b.dataset.h); if (onChange) onChange(b.dataset.h); });
    return el;
  }
  // whole-number percentages summing to 100 (largest remainder); input: probabilities summing to ~1
  function round100(ps){
    const t = ps.reduce((s,x)=>s+Math.max(0,x||0),0) || 1, raw = ps.map(x=>100*Math.max(0,x||0)/t), fl = raw.map(Math.floor);
    let left = 100 - fl.reduce((s,x)=>s+x,0);
    raw.map((x,i)=>({i, r:x-fl[i]})).sort((a,b)=>b.r-a.r).forEach(o=>{ if (left>0){ fl[o.i]++; left--; } });
    return fl;
  }
  // from the prospect files' cumulative odds (p_top, p_top2, p_any)
  function fromCum(pTop, pTop2, pAny){
    if (pTop==null || pAny==null) return null;
    const a = Math.max(0,+pTop), b = Math.max(a, pTop2==null ? a : +pTop2), c = Math.max(b, +pAny);
    return [a, b-a, c-b, Math.max(0, 1-c)];
  }
  // veteran next-season odds [E, S, F, B] by gsis id, or by "Name|POS" (the calculator's player key)
  let vIdx = null;
  function vet(gsis, n, pos){
    const T = window.TVT; if (!T || !T.r) return null;
    let r = gsis ? T.r[gsis] : null;
    if (!r && n) { if (!vIdx) { vIdx = {}; for (const g in T.r) { const x = T.r[g]; vIdx[x[0]+"|"+x[1]] = x; } } r = vIdx[n+"|"+pos]; }
    return r ? r.slice(2, 6).map(Number) : null;
  }
  const vetSeason = () => (window.TVT && window.TVT.season) || 2027;
  const COL = ["var(--tE)","var(--tS)","var(--tF)","var(--tB)"];
  const LET = ["E","S","F","B"];
  // What each tier means (Kyle 12-04: legend + tap for meaning). ctx "vet" = an NFL player's next-season finish,
  // "pro" = a prospect's / 2027 pick's best finish in years 1-3, anything else = all positions (mixed packages).
  // The odds are exclusive: Starter is a best finish of QB9-16, not "top 16 or better".
  const rng = (pos, i) => { const T = TIERS[pos]; return i===0 ? `${pos}1-${T[0]}` : `${pos}${T[i-1]+1}-${T[i]}`; };
  function defs(pos, ctx){
    const T = TIERS[pos];
    if (!T) return [0,1,2,3].map(i => i<3 ? ["QB","RB","WR","TE"].map(q=>rng(q, i)).join(" · ") : "below QB24 · RB24 · WR36 · TE18, or no season");
    if (ctx==="vet") return [0,1,2,3].map(i => i<3 ? `finishes ${rng(pos, i)} next season (${vetSeason()})` : `finishes outside the top ${T[2]} ${pos} next season, or misses it`);
    return [0,1,2,3].map(i => i<3 ? `best season in years 1-3 is ${rng(pos, i)}` : `no top-${T[2]} ${pos} season in years 1-3`);
  }
  function explain(pos, ctx, r){
    const D = defs(pos, ctx), known = !!TIERS[pos];
    const head = !known ? "What the tiers mean" : ctx==="vet" ? `${pos} odds: next season's finish` : `${pos} odds: best finish in years 1-3`;
    const tail = !known ? "NFL players: next season's finish. 2027 picks and prospects: best finish in years 1-3." : "Chances, not verdicts. The four add up to 100%.";
    return `<span class="pa-tkx" hidden><b>${head}</b>` + NAMES.map((n,i)=>`<span class="li" data-i="${i}"><i style="background:${COL[i]}"></i><b>${LET[i]} = ${n}</b>: ${D[i]}${r ? ` <b class="num">${r[i]}%</b>` : ""}</span>`).join("") +
      `<span class="muted">${tail} <a href="${window.PA_ROOT||""}guide/#tier-definitions">Tier definitions</a></span></span>`;
  }
  const tipOf = (D, i) => `${NAMES[i]}: ${D[i]}`;
  function bar(P, pos, opt){
    if (!P) return "";
    const r = round100(P), big = opt && opt.big, ctx = opt && opt.ctx, D = defs(pos, ctx);
    const tip = NAMES.map((n,i)=>`${n} ${r[i]}%`).join(" · ");
    const segs = r.map((v,i)=>v>0 ? `<i style="width:${v}%;background:${COL[i]}"></i>` : "").join("");
    const b = `<div class="pa-tbar${big?" big":""}" role="img" aria-label="${tip}" title="${tip}">${segs}</div>`;
    if (!big) return b;
    const leg = `<div class="pa-tbar-leg">${NAMES.map((n,i)=>`<button type="button" class="pa-tk" data-i="${i}" aria-expanded="false" title="${tipOf(D, i)}"><i style="background:${COL[i]}"></i>${n} <b class="num">${r[i]}%</b></button>`).join("")}<span class="muted pa-tkh">tap a tier for what it means</span></div>`;
    return `<div class="pa-tkw">${b}${leg}${explain(pos, ctx, r)}</div>`;
  }
  // compact odds for search rows: bar + tappable "E 11%" chips + a one-line key + the tap-open explainer
  function odds(P, pos, ctx){
    if (!P) return "";
    const r = round100(P), D = defs(pos, ctx);
    return `<span class="pa-tkw"><span class="pa-sodds">${bar(P, pos)}<span class="pa-tks">` +
      r.map((x,i)=>`<button type="button" class="pa-tk" data-i="${i}" aria-expanded="false" title="${tipOf(D, i)}">${LET[i]} <b class="num">${x}%</b></button>`).join("") +
      `</span></span><span class="pa-tkl">E Elite · S Starter · F Flex · B Bench · <button type="button" class="pa-tk pa-tkq" data-i="-1" aria-expanded="false">tap a letter for what it means</button></span>${explain(pos, ctx, r)}</span>`;
  }
  // a key with no percentages (packages that mix positions)
  function key(pos, ctx){
    const D = defs(pos, ctx);
    return `<span class="pa-tkw"><span class="pa-tkl pa-tbar-leg">${NAMES.map((n,i)=>`<button type="button" class="pa-tk" data-i="${i}" aria-expanded="false" title="${tipOf(D, i)}"><i style="background:${COL[i]}"></i>${n}</button>`).join("")}<span class="muted pa-tkh">tap a tier for what it means</span></span>${explain(pos, ctx)}</span>`;
  }
  // one delegated handler: tap (or click / Enter) a tier opens its meaning; tap it again to close. Works on phones,
  // where title= hover text never shows.
  document.addEventListener("click", e=>{
    const b = e.target && e.target.closest ? e.target.closest(".pa-tk") : null; if (!b) return;
    const w = b.closest(".pa-tkw"), x = w && w.querySelector(".pa-tkx"); if (!x) return;
    e.preventDefault(); e.stopPropagation();
    const i = b.dataset.i, shut = !x.hidden && x.dataset.i===i;
    x.hidden = shut; x.dataset.i = i;
    x.querySelectorAll(".li").forEach(li=>li.classList.toggle("on", !shut && li.dataset.i===i));
    w.querySelectorAll(".pa-tk").forEach(t=>t.setAttribute("aria-expanded", String(!shut && t.dataset.i===i)));
  }, true);
  window.PAHorizon = {H, TIERS, NAMES, load, save, split, pick, label, desc, toggle, round100, fromCum, bar, odds, key, defs, vet, vetSeason};
})();
