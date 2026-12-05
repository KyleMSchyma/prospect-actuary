// Rest-of-2026 PPG "likely range" (80%) for NFL players, R93, LIVE 2026-12-05. Built from Football
// Trade_Values/research/kalman_credibility (kf_05_site_formula.py): a Kalman filter's uncertainty about the player's true
// level (history prior, weekly drift q, game noise r that grows with his level), plus the noise of the games he has left.
// The Kalman variance depends only on how many games he has played and how many weeks have passed, not on his points,
// so the browser can rebuild it. Centre = the live credible PPG shown on the site (values are unchanged).
// Out-of-sample check 2018-2025 (Football kf_site_formula_check.csv): veterans 82% inside, top-24 veterans 80%, rookies 80%.
// Parameters per position [q, r, P0] were fit by maximum likelihood on 2016-2025 weekly points (reference full-PPR scoring);
// in other scorings the width is scaled by (league credible PPG / reference credible PPG).
(function () {
  var K = {"QB": [0.9666, 36.0792, 13.4208], "RB": [0.5955, 41.1048, 13.15], "WR": [0.3542, 42.1425, 9.9699], "TE": [0.1531, 37.6533, 6.9191]};
  function postVar(W, n, q, r, P0) { n = Math.min(n, W); var V = P0;
    for (var w = 1; w <= W; w++) { if (w > 1) V += q; if (w > W - n) V = V * r / (V + r); } return V; }
  // pos, centre (league credible PPG), refLevel (reference history PPG, or credible if none), refCred (reference credible PPG),
  // week (weeks of 2026 played so far), games (his 2026 games), left (expected games left)
  function range(pos, centre, refLevel, refCred, week, games, left) {
    var p = K[pos]; if (!p || centre == null || isNaN(centre) || !(left >= 0.5) || !(week >= 1)) return null;
    var q = p[0], sc = Math.max(refLevel != null ? refLevel : centre, 3) / 10, r = p[1] * sc, P0 = p[2] * sc, h = Math.max(1, left);
    var v = postVar(Math.round(week), Math.round(games || 0), q, r, P0) + q * (h + 1) * (2 * h + 1) / (6 * h) + r / h;
    var s = refCred > 0 && centre > 0 ? centre / refCred : 1, hw = 1.2816 * Math.sqrt(v) * s;
    return [Math.max(centre - hw, 0), centre + hw];
  }
  function week(asof) { var m = /week (\d+)/i.exec(asof || ""); return m ? +m[1] : null; }
  var TIP = "Likely range (80%): in 2018-2025 tests, about 8 of 10 players' PPG over the rest of the season landed inside a range built this way. PPG in the games he plays.";
  window.PAVetRange = { params: K, range: range, week: week, tip: TIP };
})();
