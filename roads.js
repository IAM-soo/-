// 真實道路幾何：將 engine.js 嘅路線貼落 OpenStreetMap 首都高路網（shuto-roads.json），
// 計真實距離、每一步喺邊度分岔、分岔向左定向右，同埋導航時將 GPS 投影落路線。
// 瀏覽器：window.ShutoRoads；Node：module.exports
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ShutoRoads = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // engine 線路代號 -> OSM ref
  const REF = { C2: 'C2', B: 'B', C1: 'C1', M: '6', F: '9', D: '11', H: '1' };
  const lineKey = (line) => line.replace(/[a-z]$|[EWNS]$/, '');
  const refOfNode = (node) => REF[lineKey(node.slice(0, node.indexOf(':')))];

  const RAD = Math.PI / 180;
  // 細範圍用平面近似（km）
  function dxy(a, b) { // a,b = [lon,lat]
    const kx = 111.32 * Math.cos(((a[1] + b[1]) / 2) * RAD);
    return [(b[0] - a[0]) * kx, (b[1] - a[1]) * 110.57];
  }
  const dist = (a, b) => { const d = dxy(a, b); return Math.hypot(d[0], d[1]); };
  const bearing = (a, b) => { const d = dxy(a, b); return Math.atan2(d[0], d[1]) / RAD; }; // 0 = 北
  const turn = (b1, b2) => ((b2 - b1 + 540) % 360) - 180; // 正 = 向右

  // 細二元堆
  function Heap() { this.k = []; this.v = []; }
  Heap.prototype.push = function (key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  };
  Heap.prototype.pop = function () {
    const k = this.k, v = this.v, top = v[0], tk = k[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    this.lastKey = tk; return top;
  };
  Heap.prototype.size = function () { return this.k.length; };

  function load(data, E) {
    const n = data.v.length / 2;
    const P = new Array(n);
    for (let i = 0; i < n; i++) P[i] = [data.v[2 * i] / 1e6, data.v[2 * i + 1] / 1e6];
    const out = Array.from({ length: n }, () => []), inn = Array.from({ length: n }, () => []);
    for (let k = 0; k < data.e.length; k += 4) {
      const a = data.e[k], b = data.e[k + 1];
      const e = { a, b, ref: data.refs[data.e[k + 2]], ramp: !!data.e[k + 3], len: dist(P[a], P[b]) };
      out[a].push(e); inn[b].push(e);
    }
    // 有啲主線冇 ref（OSM 名同線分開畫），沿住冇分岔嘅主線由前後補返
    for (let changed = true, round = 0; changed && round < 200; round++) {
      changed = false;
      for (let v = 0; v < n; v++) for (const e of out[v]) {
        if (e.ref || e.ramp) continue;
        const pre = inn[e.a].filter((x) => !x.ramp), nxt = out[e.b].filter((x) => !x.ramp);
        const r = (pre.length === 1 && pre[0].ref) || (nxt.length === 1 && nxt[0].ref);
        if (r) { e.ref = r; changed = true; }
      }
    }
    // 格網索引（約 1 km）
    const G = new Map(), cell = (p) => Math.floor(p[0] / 0.011) + ',' + Math.floor(p[1] / 0.009);
    for (let i = 0; i < n; i++) { const c = cell(P[i]); if (!G.has(c)) G.set(c, []); G.get(c).push(i); }
    function near(p, km) {
      const r = Math.ceil(km) + 1, cx = Math.floor(p[0] / 0.011), cy = Math.floor(p[1] / 0.009), res = [];
      for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) {
        for (const i of G.get(x + ',' + y) || []) if (dist(p, P[i]) <= km) res.push(i);
      }
      return res;
    }

    // JCT 位置：OSM junction 點（同名嘅取中心），離維基座標 2.5 km 以內先信
    const norm = (s) => s.replace('ジャンクション', 'JCT');
    const byName = {}, byCode = {};
    for (const [name, ref, x, y] of data.pts) {
      const p = [x / 1e6, y / 1e6];
      (byName[norm(name)] = byName[norm(name)] || []).push(p);
      if (ref) (byCode[ref] = byCode[ref] || []).push(p);
    }
    const avg = (ps) => [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];
    function pointXY(point) {
      const name = point === '大黒PA' ? '大黒JCT' : point;
      const wiki = E.POINT_XY[point] ? [E.POINT_XY[point][1], E.POINT_XY[point][0]] : null;
      const ps = (byName[name] || []).filter((p) => !wiki || dist(p, wiki) < 2.5);
      if (ps.length) return avg(ps);
      if (wiki && !E.APPROX.has(point)) return wiki;
      return null;
    }
    function rampXY(rp) {
      const ps = byCode[rp.code];
      if (ps) return avg(ps);
      return [E.POINT_XY[rp.at][1], E.POINT_XY[rp.at][0]];
    }

    // 錨點：入口、每個 JCT（同一個 JCT 轉線嗰幾個節點當一個，用轉咗之後嗰條線）、出口
    // 海ほたるPA：去到就當 Uターン（PA 入面嘅路唔一定齊），下一段由對面行車線開始
    function pushPA(A) {
      const hx = pointXY('海ほたるPA');
      if (hx) A.push({ i: null, kind: 'pa', point: '海ほたるPA', jump: true, xy: hx, set: near(hx, 0.6).filter((v) => out[v].some((e) => /CA/.test(e.ref || '') || e.ramp)) });
    }
    function anchorsOf(route) {
      const nodes = route.nodes, A = [];
      for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i];
        if (nd.startsWith('IN:')) {
          const rp = E.RAMPS[nd], xy = rampXY(rp);
          A.push({ i, kind: 'in', xy, set: near(xy, 0.6).filter((v) => out[v].some((e) => e.ramp)) });
          if ((E.edges[nd] || []).some((e) => e.to === nodes[i + 1] && e.tag === 'umihotaru')) pushPA(A); // 浮島IC 上アクアライン
          continue;
        }
        if (nd.startsWith('OUT:')) {
          const rp = E.RAMPS[nd], xy = rampXY(rp);
          A.push({ i, kind: 'out', xy, set: near(xy, 0.6).filter((v) => inn[v].some((e) => e.ramp)) });
          continue;
        }
        const pt = E.pointOfNode(nd);
        if (!/JCT$|PA$/.test(pt)) continue;
        const toAqua = nodes[i + 1] && (E.edges[nd] || []).some((e) => e.to === nodes[i + 1] && e.tag === 'umihotaru');
        if (!toAqua && nodes[i + 1] && !nodes[i + 1].startsWith('OUT:') && E.pointOfNode(nodes[i + 1]) === pt) continue; // 同一個 JCT 轉線：用最後嗰個
        const xy = pointXY(pt); if (!xy) continue;
        // 轉線嘅匝道可以好長（例如葛西 JCT 去湾岸線西行要成 2 km 先併入），所以 JCT 附近嘅匝道點都算
        let f = i; while (f > 0 && E.pointOfNode(nodes[f - 1]) === pt && !nodes[f - 1].startsWith('IN:')) f--;
        const refs = new Set([refOfNode(nodes[f]), refOfNode(nd)]);
        A.push({ i, kind: 'jct', point: pt, xy, set: near(xy, 0.7).filter((v) => out[v].some((e) => e.ramp || refs.has(e.ref))) });
        if (toAqua) pushPA(A);
      }
      return A.filter((a) => a.set.length);
    }

    // 分層 Dijkstra：依次經過每個錨點附近嘅點，搵總距離最短
    function match(route) {
      const A = anchorsOf(route);
      if (A.length < 2 || A[0].kind !== 'in' || A[A.length - 1].kind !== 'out') return null;
      let seed = new Map(A[0].set.map((v) => [v, 0]));
      const layers = [];
      for (let k = 1; k < A.length; k++) {
        const target = new Set(A[k].set), D = new Map(), prev = new Map(), done = new Set(), h = new Heap();
        for (const [v, d] of seed) { D.set(v, d); h.push(d, v); }
        let best = Infinity; const got = new Map();
        while (h.size()) {
          const u = h.pop(), du = h.lastKey;
          if (done.has(u) || du > D.get(u)) continue;
          done.add(u);
          if (du > best + 3) break;
          if (target.has(u)) { got.set(u, du); if (du < best) best = du; }
          for (const e of out[u]) {
            const nd = du + e.len;
            if (!D.has(e.b) || nd < D.get(e.b)) { D.set(e.b, nd); prev.set(e.b, u); h.push(nd, e.b); }
          }
        }
        if (!got.size) return { fail: k, anchors: A, seed: [...seed] };
        layers.push({ prev, seed });
        if (A[k].jump) { // 跳過去對面行車線
          const at = [...got].sort((a, b) => a[1] - b[1])[0][0];
          layers[layers.length - 1].endAt = at;
          seed = new Map(A[k].set.map((v) => [v, best + 0.3]));
        } else seed = got;
      }
      // 由終點倒追
      let v = [...seed].sort((a, b) => a[1] - b[1])[0][0];
      const path = [v], idx = new Array(A.length);
      idx[A.length - 1] = 0;
      for (let k = layers.length - 1; k >= 0; k--) {
        const { prev, endAt } = layers[k];
        if (endAt != null && endAt !== v) { v = endAt; path.push(v); }
        while (prev.has(v)) { v = prev.get(v); path.push(v); }
        idx[k] = path.length - 1;
      }
      path.reverse();
      const anchorAt = idx.map((x) => path.length - 1 - x);
      return build(route, A, path, anchorAt);
    }

    function build(route, A, path, anchorAt) {
      const line = path.map((v) => P[v]), cum = [0];
      for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + dist(line[i - 1], line[i]));
      // 每個錨點喺路線上嘅位置：喺佢前後錨點之間搵最近錨點座標嘅點
      const at = A.map((a, k) => {
        const lo = k ? anchorAt[k - 1] : 0, hi = k < A.length - 1 ? anchorAt[k + 1] : path.length - 1;
        let bi = anchorAt[k], bd = Infinity;
        if (a.kind === 'jct') for (let i = lo; i <= hi; i++) { const d = dist(line[i], a.xy); if (d < bd) { bd = d; bi = i; } }
        return bi;
      });
      // 分岔點：路線經過嘅點有多過一條出路
      const forks = [];
      for (let i = 1; i < path.length - 1; i++) {
        const v = path[i], outs = out[v];
        if (outs.length < 2) continue;
        const take = outs.find((e) => e.b === path[i + 1]); if (!take) continue;
        const b0 = bearing(line[i - 1], line[i]);
        // 用分岔後 150 m 嘅方向比較，避免頭幾米重疊
        const dirAfter = (e) => {
          let p = e.b, len = e.len, last = P[p];
          while (len < 0.15 && out[p].length === 1) { const f = out[p][0]; len += f.len; p = f.b; last = P[p]; }
          return bearing(P[v], last);
        };
        const tb = dirAfter(take);
        const others = outs.filter((e) => e !== take).map((e) => ({ e, b: dirAfter(e) }));
        const side = others.every((o) => turn(o.b, tb) > 0) ? 'right' : others.every((o) => turn(o.b, tb) < 0) ? 'left' : 'middle';
        forks.push({ i, s: cum[i], side, take, others: others.map((o) => o.e), turn: turn(b0, tb) });
      }
      // 將 engine 步驟對上路線位置
      const nodeS = new Map();
      A.forEach((a, k) => { if (a.i != null) nodeS.set(a.i, cum[at[k]]); });
      const paAt = {}; A.forEach((a, k) => { if (a.kind === 'pa') paAt[a.point] = cum[at[k]]; });
      const steps = [];
      let ni = 0;
      for (const st of route.steps) {
        // 由上一步之後搵呢一步嘅節點
        let j = -1;
        for (let x = ni; x < route.nodes.length; x++) {
          const nd = route.nodes[x];
          const pt = nd.startsWith('IN:') || nd.startsWith('OUT:') ? E.RAMPS[nd].at : E.pointOfNode(nd);
          if (pt === st.point && (x > ni || x === 0)) { j = x; break; }
        }
        if (j < 0) j = ni;
        ni = j;
        // 揾最近有位置嘅錨點（同一個 JCT 嘅幾個節點）
        let s = null;
        for (let x = j; x < Math.min(route.nodes.length, j + 4) && s == null; x++) if (nodeS.has(x)) s = nodeS.get(x);
        if (s == null) { // 冇錨點：按 engine km 喺前後錨點之間插值
          let pa = null, pb = null;
          for (const [x, sv] of nodeS) { if (x <= j) pa = [x, sv]; else if (!pb) pb = [x, sv]; }
          const kmAt = (x) => engineKmAt(route, x);
          if (pa && pb) s = pa[1] + (pb[1] - pa[1]) * ((kmAt(j) - kmAt(pa[0])) / Math.max(0.01, kmAt(pb[0]) - kmAt(pa[0])));
          else s = pa ? pa[1] : 0;
        }
        if (paAt[st.point] != null) { steps.push({ ...st, s: paAt[st.point] }); continue; }
        const step = { ...st, s };
        // 轉線／出口：搵錨點前 2.5 km 到後 0.4 km 之內，路線離開本線（行 ramp 或轉 ref）嘅分岔
        if (!st.pass && st.km > 0) {
          const nd = route.nodes[j - 1] || '';
          const ref0 = nd ? refOfNode(nd.startsWith('IN:') ? route.nodes[j] : nd) : null;
          const cand = forks.filter((f) => f.s >= s - 2.5 && f.s <= s + 0.4 && (f.take.ramp || f.take.ref !== ref0) && f.others.some((o) => o.ref === ref0 && !o.ramp));
          let f = cand.sort((a, b) => Math.abs(a.s - s) - Math.abs(b.s - s))[0];
          // 本線喺 JCT 終止（例如中央環状線去到葛西）：用接近 JCT 時第一個分岔
          if (!f) f = forks.filter((x) => x.s >= s - 1.0 && x.s <= s + 0.4 && x.side !== 'middle').sort((a, b) => a.s - b.s)[0];
          if (f) { step.s = f.s; step.side = f.side; step.fork = true; }
        } else if (st.pass) {
          // 直行：附近有分岔就話佢知唔好跟住出去
          const cand = forks.filter((f) => f.s >= s - 1.5 && f.s <= s + 0.5 && !f.take.ramp && f.others.some((o) => o.ramp || o.ref !== f.take.ref));
          const f = cand.sort((a, b) => Math.abs(a.s - s) - Math.abs(b.s - s))[0];
          if (f) { step.s = f.s; step.side = f.side; step.fork = true; }
        }
        steps.push(step);
      }
      steps[0].s = 0;
      for (let k = 1; k < steps.length; k++) if (steps[k].s < steps[k - 1].s) steps[k].s = steps[k - 1].s;
      const total = cum[cum.length - 1];
      // 每個節點嘅大約位置（冇錨點嘅按 engine km 插值），畀「前面出口唔好落」用
      const nodeAt = route.nodes.map((nd, j) => {
        if (nodeS.has(j)) return nodeS.get(j);
        let pa = null, pb = null;
        for (const [x, sv] of nodeS) { if (x <= j) pa = [x, sv]; else if (!pb) pb = [x, sv]; }
        if (!pa || !pb) return pa ? pa[1] : 0;
        const ka = engineKmAt(route, pa[0]), kb = engineKmAt(route, pb[0]), kj = engineKmAt(route, j);
        return pa[1] + (pb[1] - pa[1]) * ((kj - ka) / Math.max(0.01, kb - ka));
      });
      steps[steps.length - 1].s = Math.max(steps[steps.length - 1].s, total - 0.05);
      return { line, cum, total, steps, forks, nodeAt, anchors: A.map((a, k) => ({ i: a.i, kind: a.kind, point: a.point, s: cum[at[k]] })) };
    }

    function engineKmAt(route, x) {
      let km = 0;
      for (let i = 1; i <= x; i++) { const e = E.edges[route.nodes[i - 1]].find((y) => y.to === route.nodes[i]); km += e ? e.km : 0; }
      return km;
    }

    return { match, P, out, near, pointXY };
  }

  // 將 GPS 投影到路線：喺 [s0, s1] 範圍搵最近嘅線段，heading 差太遠（對面線）唔要
  function locate(m, lonlat, s0, s1, heading) {
    let best = null;
    const L = m.line, C = m.cum;
    let i = 0;
    { let lo = 0, hi = C.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (C[mid] < s0) lo = mid + 1; else hi = mid; } i = Math.max(0, lo - 1); }
    for (; i < L.length - 1 && C[i] <= s1; i++) {
      const a = L[i], b = L[i + 1], ab = dxy(a, b), ap = dxy(a, lonlat);
      const l2 = ab[0] * ab[0] + ab[1] * ab[1];
      const t = l2 ? Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1]) / l2)) : 0;
      const off = Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1]);
      if (heading != null && l2 > 1e-6) {
        const segB = Math.atan2(ab[0], ab[1]) / RAD;
        if (Math.abs(turn(segB, heading)) > 100) continue;
      }
      if (!best || off < best.off) best = { off, s: C[i] + t * (C[i + 1] - C[i]), i };
    }
    return best;
  }

  // 由路線位置 s 攞座標同方向
  function pointAt(m, s) {
    const C = m.cum, L = m.line;
    let lo = 0, hi = C.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (C[mid] < s) lo = mid + 1; else hi = mid; }
    const i = Math.max(1, lo), a = L[i - 1], b = L[i];
    const t = C[i] > C[i - 1] ? Math.max(0, Math.min(1, (s - C[i - 1]) / (C[i] - C[i - 1]))) : 0;
    // 方向用前面 80 m
    let j = i; while (j < L.length - 1 && C[j] < s + 0.08) j++;
    return { lonlat: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], bearing: bearing(a, L[j]) };
  }

  return { load, locate, pointAt, dist, bearing, REF };
});
