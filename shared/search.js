/* Prospect Actuary: site-wide player search (the box in the site bar, the Dashboard's boxes, the Compare page).
 *
 * Searches the canonical player list (data/players.json via shared/data.js): every graded prospect and every player with a
 * trade value, one entry per person with a permanent id. A result keeps two measurements apart on purpose:
 *   Grade = how his prospect profile ranks WITHIN his position (pre-draft: college only; post-draft: adds draft slot and team)
 *   Value = what he is worth as a fantasy asset in YOUR league, on the 100,000-point scale (dynasty and redraft)
 * Choosing a result opens his player profile. Data loads only when someone starts typing.
 *   PASearch.attach(input, resultsBox, {root, mode:"site"|"asset"|"person", onPick(item)})
 *     site: results link to profiles (rookie picks link to the pick values) · asset: players with a value + 2027 picks (trade launcher) · person: returns the player
 */
(function(){
  if (window.PASearch) return;
  const esc = s => String(s==null?"":s).replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const fmt = x => (Math.round(x/100)*100).toLocaleString("en-US");
  const chipCls = g => !g ? "" : g[0]==="A"?"gA":g[0]==="B"?"gB":g[0]==="C"?"gC":g[0]==="D"?"gD":"gF";
  const chip = g => g ? `<span class="chip ${chipCls(g)}">${esc(g)}</span>` : "";
  const posb = p => `<span class="posb" style="color:var(--${p})">${p==="PICK"?"PICK":p}</span>`;
  const loadScript = src => new Promise((ok, bad)=>{ const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
  const norm = s => String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[.'’\-]/g,"").replace(/\b(jr|sr|ii|iii|iv|v)\b/g,"").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
  let READY = null;
  function load(root){
    if (!READY) READY = (window.PAData ? Promise.resolve() : loadScript(root+"shared/data.js")).then(()=>window.PAData.load(root));
    return READY;
  }
  function match(DB, q){
    const t = norm(q); if (!t) return [];
    const words = t.split(" ");
    return DB.players.map(p=>{
      if (!words.every(w=>p.w.some(x=>x.startsWith(w)) || (p.college && norm(p.college).includes(w)) || (p.team && p.team.toLowerCase()===w))) return null;
      const exact = p.k===t ? 3 : p.k.startsWith(t) ? 2 : p.w.some(x=>x.startsWith(words[0])) ? 1 : 0;
      return {p, s: exact*1e7 + (p.keys.tv ? 5e6 : 0) + (p.proj ? 4e6 : 0) + (p.cls||2000)*100};
    }).filter(Boolean).sort((a,b)=>b.s-a.s).slice(0, 8).map(x=>x.p);
  }
  function card(DB, p, S, root, mode, j){
    const lg = window.PALeague.param(S), amp = lg ? "&"+lg : "", R = DB.rows(p);
    const bits = [];
    if (p.team) bits.push(p.team); if (p.college) bits.push(p.college); if (p.cls) bits.push(p.proj ? `${p.cls} class (projected)` : `${p.cls} class`);
    if (p.pk) bits.push(`pick ${p.pk}`); else if (p.cls && !p.proj) bits.push("undrafted");
    const tvp = R.tv!=null ? DB.D.players[R.tv] : null; if (tvp && tvp.a!=null) bits.push(`age ${Number(tvp.a).toFixed(1)}`);
    const rows = [], grades = [];
    if (R.pre && R.pre.grade) grades.push(`Pre-draft ${chip(R.pre.grade)}`);
    if (R.post && R.post.post_grade) grades.push(`Post-draft ${chip(R.post.post_grade)}`);
    if (R.mock) grades.push(`2027 mock: pick ${R.mock.pick} ${esc(R.mock.team_abbr||"")} ${chip(R.mock.post_grade)}`);
    if (grades.length) rows.push(["Grade", grades.join(" &nbsp; ") + ` <span class="muted">within ${p.pos}</span>`]);
    const V = DB.values(p, S);
    if (V && V.kind==="nfl"){ const one = (lab, v, rk) => v < 50 ? `${lab} <span class="muted">below replacement</span>` : `${lab} <b class="num">${fmt(v)}</b>${rk?` <span class="muted">${rk}</span>`:""}`;
      rows.push(["Value", one("Dynasty", V.d, V.rd) + " &nbsp; " + one("Redraft", V.r, V.rr)]); }
    const HZ = window.PAHorizon, vo = V && V.kind==="nfl" && HZ && HZ.vet ? HZ.vet(p.gsis, tvp && tvp.n, p.pos) : null;
    if (vo) rows.push([`${HZ.vetSeason()} odds`, `<span class="pa-sodds">${HZ.bar(vo, p.pos)}<span class="muted small">${HZ.round100(vo).map((x,i)=>`${HZ.NAMES[i][0]} ${x}%`).join(" · ")}</span></span>`]);
    else if (V && V.kind==="prospect") rows.push(["Value", `Projected <b class="num">${fmt(V.d)}</b>${V.slot?` <span class="muted">≈ pick ${V.slot}</span>`:""}`]);
    else if (p.proj) rows.push(["Value", `<span class="muted">Priced through the 2027 rookie picks until he is drafted</span>`]);
    else if (p.cls && p.cls >= 2016) rows.push(["Value", `<span class="muted">Not in the trade values (retired, unsigned, or not valued yet)</span>`]);
    const href = window.PAData.url(root, p.id) + amp;
    // + Trade / + Compare put him in the workbench tray (shared/workbench.js) without leaving the page (UX spec M1)
    const wb = (kind, lab) => `<button type="button" class="wbb" data-wb="${kind}" data-t="${esc(p.keys.tv||"")}" data-id="${esc(p.id)}" data-n="${esc(p.name)}" data-p="${esc(p.pos)}">${lab}</button>`;
    const acts = [`<a href="${href}">Profile</a>`, wb("cmp", "+ Compare")];
    if (R.tv!=null) acts.push(wb("trade", "+ Trade"));
    return `<div class="pa-res" role="option" id="${mode}O${j}" data-j="${j}" data-href="${esc(href)}" aria-selected="${j===0}">` +
      `<div class="top"><span class="nm">${esc(p.name)}</span>${posb(p.pos)}<span class="meta">${esc(bits.join(" · "))}</span></div>` +
      (rows.length ? `<div class="rows">${rows.map(([k,v])=>`<span class="k">${k}</span><span class="v">${v}</span>`).join("")}</div>` : "") +
      (mode==="site" ? `<div class="acts">${acts.join("")}</div>` : "") + `</div>`;
  }
  // rookie picks for the site search: only when the query looks like a pick ("1.01", "pick 3", "rookie picks", "2027 1st")
  function pickRows(DB, q, S, root){
    if (!DB.E) return [];
    const raw = String(q).toLowerCase().trim(), m = raw.match(/\b([1-5])\.(\d{1,2})\b/), word = /\b(picks?|rookie|1st|2nd|3rd|4th|round)\b/.test(raw);
    if (!m && !word) return [];
    const C = DB.E.compute(S), lg = window.PALeague.param(S), amp = lg ? "&"+lg : "";
    let P = C.picks;
    if (m) P = P.filter(p=>p.slot.startsWith(m[1]+"."+m[2]));
    else { const r = raw.match(/\b([1-5])(st|nd|rd|th)?\b/); if (r) P = P.filter(p=>p.slot.startsWith(r[1]+".")); }
    return P.slice(0, m ? 3 : 6).map(p=>({pick:true, slot:p.slot, n:p.n, v:p.v, href:`${root}trade-values/?mode=dynasty&pos=PICK${amp}`, calc:`${root}trade-calculator/?mode=dynasty&get=${encodeURIComponent("pick-"+p.slot)}${amp}`}));
  }
  function pickCard(p, j){
    return `<div class="pa-res" role="option" id="siteP${j}" data-j="${j}" data-href="${esc(p.href)}" aria-selected="${j===0}">` +
      `<div class="top"><span class="nm">2027 rookie pick ${esc(p.slot)}</span>${posb("PICK")}<span class="meta">rookie pick, not a player</span></div>` +
      `<div class="rows"><span class="k">Value</span><span class="v">Dynasty <b class="num">${fmt(p.v)}</b> <span class="muted">in your league</span></span></div>` +
      `<div class="acts"><a href="${esc(p.href)}">All pick values</a><button type="button" class="wbb" data-wb="trade" data-t="pick-${esc(p.slot)}" data-n="2027 Pick ${esc(p.slot)}" data-p="PICK">+ Trade</button></div></div>`;
  }
  // asset mode (Dashboard trade launcher): players with a value and 2027 picks, one line each
  // sheet "d" (dynasty: players and picks) or "r" (redraft: players only, rest-of-2026 values)
  function assetRows(DB, q, sheet){
    if (!DB.E) return [];
    const C = DB.E.compute(window.PALeague.load()), t = norm(q), words = t.split(" "), red = sheet==="r";
    const out = DB.D.players.map((pl,i)=>({id:pl.n+"|"+pl.p, i, n:pl.n, p:pl.p, tm:pl.tm, v:red ? C.r[i] : C.d[i], k:norm(pl.n)}));
    if (!red) C.picks.forEach(pk=>out.push({id:"pick-"+pk.slot, slot:pk.slot, n:pk.n, p:"PICK", tm:"", v:pk.v, k:norm(pk.n+" pick rookie "+pk.slot)}));
    return out.filter(a=>words.every(w=>a.k.includes(w))).sort((a,b)=>(b.k.startsWith(t)-a.k.startsWith(t)) || b.v-a.v).slice(0,8);
  }

  function attach(input, box, opt){
    if (!input || !box) return;
    opt = opt || {}; const root = opt.root!=null ? opt.root : (window.PA_ROOT||""); const mode = opt.mode || "site";
    let items = [], sel = 0, DB = null, seq = 0;
    const close = () => { box.hidden = true; input.setAttribute("aria-expanded","false"); input.removeAttribute("aria-activedescendant"); };
    async function open(){
      const q = input.value.trim(), my = ++seq;
      if (!q) { close(); return; }
      if (!DB) { box.innerHTML = `<div class="hint">Loading players…</div>`; box.hidden = false; DB = await load(root); if (my!==seq) return; }
      if (mode==="asset") {
        items = assetRows(DB, q, opt.sheet ? opt.sheet() : "d");
        box.innerHTML = items.length ? items.map((a,j)=>`<div class="pa-res" role="option" id="${input.id}O${j}" data-j="${j}" aria-selected="${j===0}"><div class="top"><span class="nm">${esc(a.n)}</span>${posb(a.p)}<span class="meta">${esc(a.tm||"")}</span><span class="num" style="margin-left:auto">${fmt(a.v)}</span></div></div>`).join("")
          : `<div class="none">No player or 2027 pick matches.</div>`;
      } else {
        const S = window.PALeague.load(); items = match(DB, q);
        if (mode==="site") { const pk = pickRows(DB, q, S, root); items = (pk.length && /\d\.\d/.test(q) ? pk.concat(items) : items.concat(pk)).slice(0, 9); }
        box.innerHTML = items.length ? items.map((p,j)=>p.pick ? pickCard(p, j) : card(DB, p, S, root, mode, j)).join("") + (mode==="site" ? `<div class="hint">Grade = rank within position. Value = worth in your league (${esc(window.PALeague.short(S))}), 100,000-point scale.</div>` : "")
          : `<div class="none">No player, prospect or rookie pick matches “${esc(q)}”.</div>`;
      }
      sel = 0; box.hidden = false; input.setAttribute("aria-expanded","true"); mark(); if (window.PAWork) window.PAWork.mark(box);
    }
    function mark(){ box.querySelectorAll("[data-j]").forEach(el=>el.setAttribute("aria-selected", +el.dataset.j===sel));
      const el = box.querySelector(`[data-j="${sel}"]`); if (el) { input.setAttribute("aria-activedescendant", el.id); el.scrollIntoView({block:"nearest"}); } }
    function go(j){
      const it = items[j]; if (!it) return;
      if (mode==="asset" || mode==="person") { input.value = ""; close(); if (opt.onPick) opt.onPick(it); return; }
      const el = box.querySelector(`[data-j="${j}"]`); if (el && el.dataset.href) location.href = el.dataset.href;
    }
    input.addEventListener("input", open);
    input.addEventListener("focus", ()=>{ load(root); if (input.value.trim()) open(); });
    input.addEventListener("keydown", e=>{
      if (e.key==="ArrowDown"){ e.preventDefault(); if (items.length){ sel=(sel+1)%items.length; mark(); } }
      else if (e.key==="ArrowUp"){ e.preventDefault(); if (items.length){ sel=(sel-1+items.length)%items.length; mark(); } }
      else if (e.key==="Enter"){ if (!box.hidden && items.length){ e.preventDefault(); go(sel); } }
      else if (e.key==="Escape"){ close(); input.blur(); }
    });
    box.addEventListener("mousedown", e=>{ const w = e.target.closest("button[data-wb]");
      if (w) { e.preventDefault(); if (window.PAWork) window.PAWork.click(w); return; }   // tray buttons keep the results open
      if (e.target.closest("a")) return; const el = e.target.closest("[data-j]"); if (el){ e.preventDefault(); go(+el.dataset.j); } });
    input.addEventListener("blur", ()=>setTimeout(close, 180));
  }
  // parseCSV kept for pages that read the CSVs directly (Dashboard)
  const parseCSV = t => { if (window.PAData) return window.PAData.parseCSV(t);
    const lines = t.trim().split(/\r?\n/), split = l => { const o = []; let c = "", q = false; for (let i=0;i<l.length;i++){ const ch = l[i];
      if (q){ if (ch==='"'){ if (l[i+1]==='"'){ c+='"'; i++; } else q=false; } else c+=ch; } else if (ch==='"') q=true; else if (ch===','){ o.push(c); c=""; } else c+=ch; } o.push(c); return o; };
    const h = split(lines[0]); return lines.slice(1).map(l=>{ const r = split(l), o = {}; h.forEach((k,i)=>o[k]=r[i]===""||r[i]==="NA"?null:r[i]); return o; }); };
  window.PASearch = {attach, load, norm, parseCSV};
})();
