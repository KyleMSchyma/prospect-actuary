/* Prospect Actuary: multi-year class picker for the prospect boards (pre-draft, post-draft / Adjusted).
 *
 * PAYears.init(select, {def:"2027"}) turns a <select> of draft classes (first option value "" = all classes,
 * then one option per year) into a button + panel of year chips, so several classes can be shown together.
 * The <select> stays in the page, hidden, and remains the thing the page listens to:
 *   - one year chosen   -> select.value = that year (same as before)
 *   - no year / all     -> select.value = "" (All classes)
 *   - several years     -> select.value = "multi" (an extra hidden option)
 * Every change fires "change" on the select. Pages filter rows with PAYears.ok(select, p.cls).
 * Setting the select directly (the phone filter sheet's Reset does) is picked up and the chips follow.
 * URL: ?class=2027 | ?class=2024,2025,2026 | ?class=all. The page URL is kept in step (replaceState).
 * Nothing here recomputes grades or ranks: it only decides which classes are shown.
 */
(function(){
  "use strict";
  const css = `
.yr{position:relative;display:inline-block}
.yr-btn{font:inherit;font-size:.9rem;border:1px solid var(--line,#ccd);background:var(--panel,#fff);color:var(--ink,#123);border-radius:5px;padding:5px 28px 5px 12px;cursor:pointer;text-transform:none;letter-spacing:0;min-width:150px;text-align:left;position:relative;white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis}
.yr-btn::after{content:"";position:absolute;right:11px;top:50%;margin-top:-5px;width:6px;height:6px;border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;transform:rotate(45deg)}
.yr-btn[aria-expanded=true]::after{transform:rotate(-135deg);margin-top:-1px}
.yr-pop{position:absolute;z-index:40;top:calc(100% + 4px);left:0;width:300px;max-width:calc(100vw - 24px);background:var(--panel,#fff);border:1px solid var(--line,#ccd);border-radius:8px;box-shadow:0 8px 24px rgba(10,20,40,.16);padding:10px;text-transform:none;letter-spacing:0;font-size:.85rem;color:var(--ink,#123)}
.yr-pop[hidden]{display:none}
.yr-pop .yr-hint{margin:0 0 8px;color:var(--muted,#667);font-size:.78rem;line-height:1.35}
.yr-quick{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.yr-quick button,.yr-grid button{font:inherit;font-size:.85rem;border:1px solid var(--line,#ccd);background:var(--panel,#fff);color:var(--ink,#123);border-radius:5px;padding:6px 8px;cursor:pointer;min-height:34px}
.yr-quick button{font-size:.78rem;padding:5px 9px}
.yr-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.yr-grid button[aria-pressed=true],.yr-quick button[aria-pressed=true]{background:var(--accent,#e8590c);border-color:var(--accent,#e8590c);color:#fff;font-weight:600}
.yr-grid button:focus-visible,.yr-quick button:focus-visible,.yr-btn:focus-visible{outline:2px solid var(--accent,#e8590c);outline-offset:2px}
.yr-foot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px;color:var(--muted,#667);font-size:.78rem}
.yr-foot button{font:inherit;font-size:.85rem;border:0;background:var(--navy,#14213d);color:#fff;border-radius:5px;padding:6px 14px;cursor:pointer;min-height:34px}
.m-sheet .yr{display:block}
.m-sheet .yr-btn,.m-sheet .yr-pop{font-family:var(--f-body,inherit);font-size:.95rem}
.m-sheet .yr-btn{width:100%;max-width:none;min-height:40px}
.m-sheet .yr-pop{position:static;width:auto;max-width:none;box-shadow:none;margin-top:6px}
.m-sheet .yr-grid button{min-height:40px}
@media (max-width:520px){.yr-pop{width:calc(100vw - 32px)}.yr-grid button{min-height:40px}}
`;
  let styled = false;
  function addStyle(){ if (styled) return; styled = true; const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); }

  // "2024-2026" for a run of years, else "2019, 2021, 2024", else "2019, 2021 +3 more"
  function summary(ys, labelOf){
    if (!ys.length) return "All classes";
    if (ys.length === 1) return labelOf(ys[0]);
    const n = ys.map(Number).sort((a,b)=>a-b);
    if (n[n.length-1] - n[0] === n.length - 1) return `${n[0]}-${n[n.length-1]} (${n.length} classes)`;
    if (n.length <= 3) return n.join(", ");
    return `${n.slice(0,2).join(", ")} +${n.length-2} more`;
  }

  function init(sel, opt){
    opt = opt || {};
    const def = String(opt.def || "2027");
    addStyle();
    const years = [...sel.options].map(o => o.value).filter(v => /^\d{4}$/.test(v));          // newest first, as listed
    const label = {}; [...sel.options].forEach(o => { label[o.value] = o.textContent; });
    const drafted = years.filter(y => !/\(/.test(label[y]));                                     // years without "(projected)" / "(mock draft)"
    let multi = [...sel.options].find(o => o.value === "multi");
    if (!multi) { multi = document.createElement("option"); multi.value = "multi"; multi.hidden = true; sel.appendChild(multi); }

    // state: a Set of chosen years; empty = all classes
    let chosen = new Set();
    try {
      const v = new URLSearchParams(location.search).get("class");
      if (v == null) chosen = new Set([def]);
      else if (v !== "all" && v !== "") chosen = new Set(v.split(/[,\s]+/).filter(y => years.includes(y)));
      if (v != null && v !== "all" && v !== "" && !chosen.size) chosen = new Set([def]);   // nothing valid in ?class=
    } catch (e) { chosen = new Set([def]); }
    if (chosen.size === years.length) chosen = new Set();

    const wrap = document.createElement("span"); wrap.className = "yr";
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "yr-btn";
    btn.setAttribute("aria-haspopup", "true"); btn.setAttribute("aria-expanded", "false");
    const pop = document.createElement("div"); pop.className = "yr-pop"; pop.hidden = true; pop.setAttribute("role", "group"); pop.setAttribute("aria-label", "Draft classes to show");
    const qdef = [["all","All classes"],[def, def + " only"]];
    if (drafted.length >= 3) qdef.push(["last3", `Last 3 drafted (${drafted[2]}-${String(drafted[0]).slice(2)})`]);
    if (drafted.length >= 5) qdef.push(["last5", `Last 5 drafted (${drafted[4]}-${String(drafted[0]).slice(2)})`]);
    pop.innerHTML = `<p class="yr-hint">Tap years to add or remove them. Several years show as one board; grades stay as graded in each class.</p>` +
      `<div class="yr-quick">${qdef.map(([k,t]) => `<button type="button" data-q="${k}">${t}</button>`).join("")}</div>` +
      `<div class="yr-grid">${years.map(y => `<button type="button" data-y="${y}" title="${label[y]}">${y}${/\(/.test(label[y]) ? "*" : ""}</button>`).join("")}</div>` +
      `<div class="yr-foot"><span>${years.some(y => /\(/.test(label[y])) ? "* " + label[years.find(y => /\(/.test(label[y]))].replace(/^\d{4}\s*/, "").replace(/[()]/g, "") : ""}</span><button type="button" data-yrdone>Done</button></div>`;
    wrap.appendChild(btn); wrap.appendChild(pop);
    sel.hidden = true; sel.setAttribute("aria-hidden", "true"); sel.tabIndex = -1;
    sel.parentNode.insertBefore(wrap, sel.nextSibling);
    const lab = sel.closest("label"); if (lab) { const id = "yrBtn_" + sel.id; btn.id = id; lab.setAttribute("for", id); }

    const list = () => [...chosen].sort((a,b) => b - a);
    function paint(){
      const l = list();
      btn.textContent = summary(l, y => label[y] || y);
      btn.title = l.length > 1 ? "Classes shown: " + l.slice().reverse().join(", ") : "";
      pop.querySelectorAll("[data-y]").forEach(b => b.setAttribute("aria-pressed", chosen.has(b.dataset.y)));
      const is = k => k === "all" ? !chosen.size : k === "last3" ? same(drafted.slice(0,3)) : k === "last5" ? same(drafted.slice(0,5)) : same([k]);
      pop.querySelectorAll("[data-q]").forEach(b => b.setAttribute("aria-pressed", is(b.dataset.q)));
    }
    const same = a => a.length === chosen.size && a.every(y => chosen.has(y));
    function toSelect(){
      const l = list();
      if (!l.length) sel.value = "";
      else if (l.length === 1) sel.value = l[0];
      else { multi.textContent = summary(l, y => y); sel.value = "multi"; }
    }
    function toUrl(){
      try {
        const u = new URL(location.href), l = list();
        if (l.length === 1 && l[0] === def) u.searchParams.delete("class");
        else u.searchParams.set("class", l.length ? l.slice().reverse().join(",") : "all");
        history.replaceState(history.state, "", u.toString().replace(/%2C/gi, ","));
      } catch (e) {}
    }
    let quiet = false;
    function commit(){ if (chosen.size === years.length) chosen = new Set(); paint(); toSelect(); toUrl(); quiet = true; sel.dispatchEvent(new Event("change", {bubbles:true})); quiet = false; }
    // something else set the select (phone sheet Reset, or a page): follow it
    sel.addEventListener("change", () => {
      if (quiet) return;
      const v = sel.value;
      if (v === "multi") return;
      chosen = v ? new Set([v]) : new Set(); paint(); toUrl();
    });
    pop.addEventListener("click", e => {
      e.preventDefault(); e.stopPropagation();   // inside the <label>: never let a tap fall through to the label's button
      const b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-yrdone")) { close(true); return; }
      if (b.dataset.y) { const y = b.dataset.y; chosen.has(y) ? chosen.delete(y) : chosen.add(y); }
      else if (b.dataset.q) { const k = b.dataset.q; chosen = new Set(k === "all" ? [] : k === "last3" ? drafted.slice(0,3) : k === "last5" ? drafted.slice(0,5) : [k]); }
      commit();
    });
    function open(){ pop.hidden = false; btn.setAttribute("aria-expanded", "true"); const f = pop.querySelector("[data-y]"); if (f) f.focus({preventScroll:true}); }
    function close(focus){ if (pop.hidden) return; pop.hidden = true; btn.setAttribute("aria-expanded", "false"); if (focus) btn.focus({preventScroll:true}); }
    btn.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); pop.hidden ? open() : close(); });
    document.addEventListener("click", e => { if (!wrap.contains(e.target)) close(); });
    wrap.addEventListener("keydown", e => { if (e.key === "Escape" && !pop.hidden) { e.stopPropagation(); close(true); } });

    sel._yrs = () => chosen;
    paint(); toSelect();
    return { years: () => list(), set: ys => { chosen = new Set((ys || []).map(String).filter(y => years.includes(y))); commit(); } };
  }

  // true when class `cls` is among the chosen ones (or all classes are shown)
  function ok(sel, cls){
    if (sel._yrs) { const s = sel._yrs(); return !s.size || s.has(String(cls)); }
    return !sel.value || sel.value == cls;
  }
  // how many classes are on the board: 0 = all
  function count(sel){ return sel._yrs ? sel._yrs().size : (sel.value ? 1 : 0); }
  // the ?class= value for links to the other model pages
  function param(sel){ if (!sel._yrs) return sel.value || "all"; const l = [...sel._yrs()].sort(); return l.length ? l.join(",") : "all"; }

  window.PAYears = { init, ok, count, param };
})();
