// 由設定生成路線（喺 Web Worker 或者主線程都用得）。唔掂 DOM。
// 瀏覽器：self.ShutoPlanner；Node：module.exports
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.ShutoPlanner = factory(root.ShutoEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const TAG_NAME = { rainbow: '彩虹橋', daikoku: '大黒PA', c1: '都心環狀', bay: '灣岸線', fuka: '深川線', muko: '向島線', c2: '中央環狀', haneda: '羽田線', umihotaru: '海ほたる' };
  const LEGS = { auto: ['both', 'go', 'back', 'none'], both: ['both'], go: ['go'], back: ['back'], none: ['none'] };
  const pad = (n) => String(n).padStart(2, '0');

  function nearby(plan, origin) {
    return E.ICS.map((ic) => ({ ic, d: E.surfaceKm(origin, E.IC_XY[ic]) })).filter((x) => x.d <= plan.radius).sort((a, b) => a.d - b.d);
  }
  function defaultDepart() { // 今日 21:00（過咗就而家）
    const d = new Date(); if (d.getHours() < 21) d.setHours(21, 0, 0, 0);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  // 舊嘅出發時間（已經過咗好耐）唔用
  const departVal = (plan) => (plan.departAt && new Date(plan.departAt).getTime() > Date.now() - 6 * 3600000) ? plan.departAt : defaultDepart();

  // 海ほたる：按到達時間計アクアライン費
  function aquaPrice(x, plan, opt) {
    const st = x.steps.find((s) => s.point === '海ほたるPA');
    const t0 = new Date(departVal(plan));
    const at = new Date(t0.getTime() + (x.toIn / (opt.surfaceKmh || 30) + st.km / opt.avgKmh) * 3600000);
    const holiday = plan.dayType === 'holiday' || (plan.dayType === 'auto' && (at.getDay() === 0 || at.getDay() === 6));
    const f = E.aquaFeeAt(at.getHours() + at.getMinutes() / 60, holiday);
    x.aquaAt = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
    x.tollParts = x.tollParts.map((p) => p.aqua ? { ...p, yen: f.yen, label: `アクアライン 海ほたる Uターン（約 ${x.aquaAt} 到，${f.band}）` } : p);
    x.toll = x.tollParts.reduce((s, p) => s + p.yen, 0);
    if (holiday && f.yen > 400) { // 週末貴價時段：提一提幾點之後會平
      const h = at.getHours(), nb = E.AQUA_HOLIDAY.find(([a, , y]) => a > h && y < f.yen);
      if (nb) x.aquaTip = `${nb[0]}:00 之後 Uターン 只係 ${nb[2]} 円（而家估 ${f.yen} 円）`;
    }
  }

  function build(plan, opt, origin, budget) {
    const near = nearby(plan, origin).filter((x) => !plan.off.includes(x.ic));
    const entries = near.flatMap((x) => E.entriesFor(x.ic));
    const sf = (ic) => E.surfaceKm(origin, E.IC_XY[ic]);
    const minBack = near.length ? Math.min(...near.map((x) => x.d)) : 0;
    const icOf = (id) => E.RAMPS[id].ic;
    const maxKmFor = (inId) => E.maxKmForHours(plan.hours, opt, sf(icOf(inId)) + minBack);
    const maxKmForPair = (i, x) => E.maxKmForHours(plan.hours, opt, sf(icOf(i)) + sf(icOf(x)));
    const aquaOn = plan.must.includes('umihotaru');
    const legs = aquaOn ? LEGS[plan.aquaLeg] || LEGS.auto : ['both'];
    const seen = new Set(), all = [];
    for (const leg of legs) {
      const es = leg === 'back' || leg === 'none' ? entries.concat([E.aquaEntry()]) : entries;
      const res = E.generate({ entries: es, maxKmFor, maxKmForPair, tollCap: plan.tollCap, must: plan.must, aquaLeg: [leg],
        limit: legs.length > 1 ? 4 : 10, stopKm: (30 / 60) * opt.avgKmh, budget: budget || (legs.length > 1 ? 250000 : 600000) });
      for (const r of res.routes) if (!seen.has(r.id)) { seen.add(r.id); all.push(r); }
    }
    return all.map((r) => {
      const toIn = sf(r.entry.ic), back = sf(r.exit.ic);
      const x = { ...r, toIn, back, surfaceKm: Math.round((toIn + back) * 10) / 10 };
      if (r.tollParts) aquaPrice(x, plan, opt);
      return { ...x, b: E.budgetFor(x, opt) };
    }).filter((r) => r.b.hours <= plan.hours + 0.01)
      .sort((a, b) => b.driveKm - a.driveKm);
  }

  // 砌唔到嘅時候，試下放寬唔同條件，搵出最少改動嘅建議（用細啲嘅搜尋上限，快啲有結果）
  function suggestions(plan, opt, origin) {
    const caps = [300, 400, 600, 1000], radii = [3, 5, 8, 15];
    const tries = [];
    for (const h of [plan.hours + 0.5, plan.hours + 1, plan.hours + 2]) if (h <= 8) tries.push([`時間加到 ${h} 小時`, { hours: h }]);
    if (!plan.must.includes('umihotaru')) { const nc = caps.find((c) => c > plan.tollCap); if (nc) tries.push([`收費上限加到 ${nc} 円`, { tollCap: nc }]); }
    for (const m of plan.must) tries.push([`唔使一定經${TAG_NAME[m]}`, { must: plan.must.filter((x) => x !== m) }]);
    if (plan.off.length) tries.push(['用返全部附近入口', { off: [] }]);
    const nr = radii.find((x) => x > plan.radius); if (nr) tries.push([`搵 ${nr} km 內嘅入口`, { radius: nr }]);
    const out = [];
    for (const [label, change] of tries) {
      const r = build({ ...plan, ...change }, opt, origin, 120000);
      if (r.length) out.push({ label, change, best: Math.max(...r.map((x) => x.driveKm)) });
      if (out.length >= 4) break;
    }
    return out;
  }

  function compute({ plan, opt, origin }) {
    const routes = build(plan, opt, origin);
    if (plan.sort === 'value') routes.sort((a, b) => a.b.total - b.b.total || b.driveKm - a.driveKm);
    return { routes, sugg: routes.length ? [] : suggestions(plan, opt, origin) };
  }

  return { TAG_NAME, LEGS, nearby, defaultDepart, departVal, build, suggestions, compute };
});
