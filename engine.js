// 首都高兜圈引擎 v2
// 數據來源：維基百科各路線出入口表（km 位置）同 JCT 條目座標、首都高官方出入口限制說明。
// OpenStreetMap 喺開發環境攞唔到，所以路網係人手由出入口表砌，只包括北東部、灣岸、都心一帶。
// 標咗 note 嘅接駁或者距離未核實。

(function (root) {
  'use strict';

  // ---- 收費 ----------------------------------------------------------
  // ETC 普通車：(料金距離 × 32.472 円/km + 150 円) × 1.1，下限 300、上限 2,130（2026-10-01 起）。
  const TOLL = { perKm: 32.472, base: 150, tax: 1.1, min: 300, max: 2130 };
  function tollFor(km) {
    const raw = (km * TOLL.perKm + TOLL.base) * TOLL.tax;
    return Math.min(TOLL.max, Math.max(TOLL.min, Math.round(raw / 10) * 10));
  }

  // ---- 路線（每條線兩個方向）------------------------------------------
  // up：km 增加方向，down：km 減少方向
  const LINES = {
    C2: { up: 'C2o', down: 'C2i', pts: [
      ['大井JCT', 0], ['大橋JCT', 9.4], ['西新宿JCT', 13.0], ['熊野町JCT', 20.4], ['板橋JCT', 21.4],
      ['王子南', 25.4], ['王子北', 26.1], ['江北JCT', 27.9], ['扇大橋C35', 28.4], ['扇大橋C36', 29.4],
      ['千住新橋C37', 31.4], ['千住新橋C38', 32.4], ['小菅JCT', 33.6], ['小菅', 34.1], ['堀切JCT', 34.8],
      ['四つ木C41', 35.7], ['四つ木C42', 36.6], ['平井大橋', 38.3], ['小松川JCT', 40.5], ['船堀橋', 42.2],
      ['清新町', 44.4], ['葛西JCT', 46.9]] },
    B: { up: 'BE', down: 'BW', pts: [
      ['大黒PA', 17.4], ['川崎浮島JCT', 29.0], ['東海JCT', 38.6], ['大井JCT', 41.1], ['有明JCT', 44.9], ['東雲JCT', 45.9],
      ['辰巳JCT', 47.6], ['葛西JCT', 50.9]] },
    C1: { up: 'C1o', down: 'C1i', ring: 14.3, pts: [
      ['江戸橋JCT', 0], ['京橋JCT', 1.0], ['汐留', 3.2], ['浜崎橋JCT', 4.3], ['一ノ橋JCT', 6.6],
      ['谷町JCT', 8.0], ['三宅坂JCT', 10.2], ['竹橋JCT', 12.3], ['神田橋JCT', 13.3]] },
    M: { up: 'Mn', down: 'Ms', pts: [
      ['江戸橋JCT', 0], ['箱崎JCT', 0.9], ['両国JCT', 2.1], ['駒形', 4.0], ['向島606', 6.2], ['向島607', 6.3],
      ['堤通609', 7.5], ['堤通610', 8.5], ['堀切JCT', 9.5]] },
    F: { up: 'Fs', down: 'Fn', pts: [['箱崎JCT', 0], ['辰巳JCT', 5.6]] },
    D: { up: 'De', down: 'Dw', pts: [['芝浦JCT', 0], ['有明JCT', 5.0]] },
    H: { up: 'Hs', down: 'Hn', pts: [['浜崎橋JCT', 0], ['芝浦JCT', 1.0]], note: '浜崎橋JCT–芝浦JCT 距離係估算' },
  };

  const LINE_LABEL = {
    C2o: '中央環状線 外回り', C2i: '中央環状線 内回り',
    BW: '湾岸線 羽田・横浜方面', BE: '湾岸線 浦安・東関道方面',
    C1o: '都心環状線 外回り（霞が関・竹橋方面）', C1i: '都心環状線 内回り（銀座・江戸橋方面）',
    Mn: '6号向島線 向島・堀切方面', Ms: '6号向島線 箱崎・江戸橋方面',
    Fs: '9号深川線 辰巳・湾岸線方面', Fn: '9号深川線 箱崎方面',
    De: '11号台場線（レインボーブリッジ）有明方面', Dw: '11号台場線（レインボーブリッジ）芝浦方面',
    Hn: '1号羽田線 浜崎橋・都心方面', Hs: '1号羽田線 芝浦・台場方面',
  };

  // 座標：維基百科 JCT 條目（大井、浜崎橋、熊野町精度較低）；標 * 嘅係估計
  const COORDS = {
    '三宅坂JCT': [35.680556, 139.743333], '両国JCT': [35.6908, 139.7892], '堀切JCT': [35.74417, 139.82356],
    '大井JCT': [35.61, 139.76], '大橋JCT': [35.652083, 139.687417], '大黒PA': [35.46, 139.68],
    '小松川JCT': [35.698972, 139.860694], '小菅JCT': [35.75414, 139.82092], '有明JCT': [35.6311, 139.7842],
    '東雲JCT': [35.63806, 139.797056], '板橋JCT': [35.75056, 139.70944], '江北JCT': [35.766056, 139.762583],
    '江戸橋JCT': [35.684028, 139.778639], '浜崎橋JCT': [35.65, 139.76], '熊野町JCT': [35.74, 139.71],
    '竹橋JCT': [35.69206, 139.75639], '箱崎JCT': [35.681472, 139.786472], '芝浦JCT': [35.648333, 139.757778],
    '葛西JCT': [35.647, 139.85058], '谷町JCT': [35.666389, 139.738611], '辰巳JCT': [35.64444, 139.81306],
    '西新宿JCT': [35.6905, 139.684], '一ノ橋JCT': [35.6545, 139.7385], '東海JCT': [35.597, 139.757],
    '神田橋JCT': [35.6905, 139.7635], '川崎浮島JCT': [35.5164, 139.7889], '海ほたるPA': [35.4642, 139.8752], '浮島IC': [35.5185, 139.7915], '京橋JCT': [35.677, 139.771], '汐留': [35.664, 139.762],
  };
  const APPROX = new Set(['川崎浮島JCT', '西新宿JCT', '一ノ橋JCT', '東海JCT', '神田橋JCT', '京橋JCT', '汐留']);

  // ---- 圖 ------------------------------------------------------------
  const edges = {}; // from -> [{to, km, note, tag}]
  function addEdge(from, to, km, note, tag) {
    (edges[from] = edges[from] || []).push({ to, km: Math.round(km * 10) / 10, note, tag });
  }
  const pointOfNode = (n) => n.slice(n.indexOf(':') + 1);
  const lineOfNode = (n) => n.slice(0, n.indexOf(':'));

  const TAGS = { C2o: 'c2', C2i: 'c2', BW: 'bay', BE: 'bay', C1o: 'c1', C1i: 'c1', De: 'rainbow', Dw: 'rainbow',
    Mn: 'muko', Ms: 'muko', Fs: 'fuka', Fn: 'fuka', Hn: 'haneda', Hs: 'haneda' };

  for (const id in LINES) {
    const L = LINES[id], p = L.pts;
    for (let i = 0; i + 1 < p.length; i++) {
      const d = p[i + 1][1] - p[i][1];
      addEdge(`${L.up}:${p[i][0]}`, `${L.up}:${p[i + 1][0]}`, d, L.note, TAGS[L.up]);
      addEdge(`${L.down}:${p[i + 1][0]}`, `${L.down}:${p[i][0]}`, d, L.note, TAGS[L.down]);
    }
    if (L.ring) { // 環狀線收口
      const last = p[p.length - 1], d = L.ring - last[1];
      addEdge(`${L.up}:${last[0]}`, `${L.up}:${p[0][0]}`, d, null, TAGS[L.up]);
      addEdge(`${L.down}:${p[0][0]}`, `${L.down}:${last[0]}`, d, null, TAGS[L.down]);
    }
  }
  // C1 日本橋一帶（神田橋–江戸橋）有長期工程，夜間封路多
  for (const e of edges['C1o:神田橋JCT']) e.note = 'C1 神田橋JCT–江戸橋JCT（日本橋）一帶長期工程，夜間成日封路';
  for (const e of edges['C1i:江戸橋JCT']) if (e.to === 'C1i:神田橋JCT') e.note = 'C1 神田橋JCT–江戸橋JCT（日本橋）一帶長期工程，夜間成日封路';
  for (const n of ['C1o:京橋JCT', 'C1i:汐留']) for (const e of edges[n]) e.note = 'C1 銀座一帶 2026 年 10 月起有出入口長期封閉，主線開放情況出發前要確認';

  // JCT 轉線（0 km）
  const J = (a, b, note) => addEdge(a, b, 0, note);
  const U = '接駁方向未核實';
  // C2 ↔ 灣岸（組成環）
  J('C2o:葛西JCT', 'BW:葛西JCT'); J('BW:大井JCT', 'C2o:大井JCT');
  J('C2i:大井JCT', 'BE:大井JCT'); J('BE:葛西JCT', 'C2i:葛西JCT');
  J('C2i:大井JCT', 'BW:大井JCT', '大井JCT：中央環状線内回り → 湾岸線横浜方面 ' + U);
  // 大黒PA 掉頭
  addEdge('BW:大黒PA', 'BE:大黒PA', 0.5, '大黒PA 週末夜晚成日臨時封閉，出發前睇首都高交通資訊', 'daikoku');
  // 海ほたるPA：川崎浮島JCT 落アクアライン（NEXCO 東日本，唔係首都高），去到海ほたるPA Uターン返嚟。
  // 首都高收費喺川崎浮島JCT 截斷：入口→浮島計一次，浮島→出口再計一次。
  // 川崎浮島JCT 喺湾岸線大約 29.0 km（東扇島 26.5、浮島 29.5 之間，估算）；浮島→海ほたる 9.8 km。
  const AQUA_KM = 9.8 * 2;
  const AQUA_NOTE = '海ほたる：首都高喺川崎浮島JCT 截斷分兩次計；アクアライン Uターン按到達時間收費（平日 800 円）';
  addEdge('BW:川崎浮島JCT', 'BE:川崎浮島JCT', AQUA_KM, AQUA_NOTE, 'umihotaru');
  addEdge('BE:川崎浮島JCT', 'BW:川崎浮島JCT', AQUA_KM, AQUA_NOTE, 'umihotaru');
  // 灣岸 ↔ 台場線（有明JCT）
  J('BW:有明JCT', 'Dw:有明JCT');
  J('De:有明JCT', 'BE:有明JCT', '有明JCT：台場線 → 湾岸線浦安方面 ' + U);
  J('De:有明JCT', 'BW:有明JCT', '有明JCT：台場線 → 湾岸線羽田方面 ' + U);
  // 台場線 ↔ 1號羽田線（芝浦JCT）
  J('Dw:芝浦JCT', 'Hn:芝浦JCT'); J('Hs:芝浦JCT', 'De:芝浦JCT');
  // 1號羽田線 ↔ C1（浜崎橋JCT）
  J('Hn:浜崎橋JCT', 'C1i:浜崎橋JCT');
  J('Hn:浜崎橋JCT', 'C1o:浜崎橋JCT', '浜崎橋JCT：羽田線 → 都心環状線外回り ' + U);
  J('C1o:浜崎橋JCT', 'Hs:浜崎橋JCT');
  J('C1i:浜崎橋JCT', 'Hs:浜崎橋JCT', '浜崎橋JCT：都心環状線内回り → 羽田線 ' + U);
  // C1 ↔ 向島線（江戸橋JCT）
  J('C1i:江戸橋JCT', 'Mn:江戸橋JCT'); J('C1o:江戸橋JCT', 'Mn:江戸橋JCT');
  J('Ms:江戸橋JCT', 'C1o:江戸橋JCT');
  J('Ms:江戸橋JCT', 'C1i:江戸橋JCT', '江戸橋JCT：向島線 → 都心環状線内回り（神田橋方面）' + U);
  // 向島線 ↔ 深川線（箱崎JCT）
  J('Ms:箱崎JCT', 'Fs:箱崎JCT'); J('Fn:箱崎JCT', 'Mn:箱崎JCT'); J('Fn:箱崎JCT', 'Ms:箱崎JCT');
  J('Mn:箱崎JCT', 'Fs:箱崎JCT', '箱崎JCT：向島線（江戸橋方面嚟）→ 深川線 ' + U);
  // 深川線 ↔ 灣岸（辰巳JCT）
  J('Fs:辰巳JCT', 'BW:辰巳JCT'); J('BW:辰巳JCT', 'Fn:辰巳JCT');
  J('Fs:辰巳JCT', 'BE:辰巳JCT', '辰巳JCT：深川線 → 湾岸線浦安方面 ' + U);
  J('BE:辰巳JCT', 'Fn:辰巳JCT', '辰巳JCT：湾岸線（大井方面嚟）→ 深川線 ' + U);
  // 向島線 ↔ C2（堀切JCT）
  J('Mn:堀切JCT', 'C2o:堀切JCT'); J('Mn:堀切JCT', 'C2i:堀切JCT');
  J('C2o:堀切JCT', 'Ms:堀切JCT'); J('C2i:堀切JCT', 'Ms:堀切JCT');

  // ---- 出入口 --------------------------------------------------------
  // 維基百科「X 方面出入口」= 入口駛向 X 方面、出口由 X 方面駛嚟。
  const RAMPS = {};
  function ramp(ic, code, point, inLine, outLine, extra) {
    if (inLine) {
      const id = `IN:${ic}(${code})`;
      RAMPS[id] = { ic, code, at: point, kind: 'in', label: `${ic}入口（${LINE_LABEL[inLine]}）`, ...extra };
      addEdge(id, `${inLine}:${point}`, 0);
    }
    if (outLine) {
      const id = `OUT:${ic}(${code})`;
      RAMPS[id] = { ic, code, at: point, kind: 'out', label: `${ic}出口（${LINE_LABEL[outLine]}）`, ...extra };
      addEdge(`${outLine}:${point}`, id, 0);
    }
  }
  ramp('王子南', 'C33', '王子南', 'C2i', 'C2o');
  ramp('王子北', 'C34', '王子北', 'C2o', 'C2i');
  ramp('扇大橋', 'C36', '扇大橋C36', 'C2o', 'C2i');
  ramp('千住新橋', 'C37', '千住新橋C37', 'C2i', 'C2o');
  ramp('千住新橋', 'C38', '千住新橋C38', 'C2o', 'C2i');
  ramp('小菅', 'C40', '小菅', 'C2o', 'C2i');
  ramp('四つ木', 'C41', '四つ木C41', 'C2i', 'C2o');
  ramp('四つ木', 'C42', '四つ木C42', 'C2o', 'C2i');
  ramp('平井大橋', 'C43', '平井大橋', 'C2i', 'C2o');
  ramp('船堀橋', 'C46', '船堀橋', 'C2o', 'C2i');
  ramp('清新町', 'C47', '清新町', 'C2i', 'C2o');
  ramp('駒形', '605', '駒形', 'Ms', 'Mn');
  ramp('向島', '606', '向島606', 'Ms', 'Mn');
  ramp('向島', '607', '向島607', 'Mn', 'Ms');
  ramp('堤通', '609', '堤通609', 'Ms', 'Mn');
  ramp('堤通', '610', '堤通610', 'Mn', 'Ms');
  // 扇大橋 C35：入口只通川口線、出口只接川口線嚟嘅車，唔喺呢個路網入面，所以唔加。

  // 浮島IC：アクアライン自己嘅出入口（接地面路國道409號），畀「一程行地面路」去海ほたる用；唔算首都高出入口
  const AQ_IN = 'IN:浮島IC(アクア)', AQ_OUT = 'OUT:浮島IC(アクア)';
  RAMPS[AQ_IN] = { ic: '浮島IC', code: 'CA', at: '浮島IC', kind: 'in', aqua: true, label: '浮島IC（アクアライン入口，地面路國道409號）' };
  RAMPS[AQ_OUT] = { ic: '浮島IC', code: 'CA', at: '浮島IC', kind: 'out', aqua: true, label: '浮島IC（アクアライン出口，落地面路）' };
  for (const n of ['BE:川崎浮島JCT', 'BW:川崎浮島JCT']) {
    addEdge(AQ_IN, n, AQUA_KM, AQUA_NOTE, 'umihotaru');  // 地面路上アクアライン → 海ほたる Uターン → 上首都高
    addEdge(n, AQ_OUT, AQUA_KM, AQUA_NOTE, 'umihotaru'); // 首都高 → アクアライン → 海ほたる Uターン → 浮島IC 落地面
  }
  addEdge(AQ_IN, AQ_OUT, AQUA_KM, AQUA_NOTE, 'umihotaru'); // 淨係行アクアライン

  const ICS = [...new Set(Object.values(RAMPS).filter((r) => !r.aqua).map((r) => r.ic))];

  // 每個路網點嘅座標：有 JCT 座標就用，冇就喺同一條線上按 km 插值
  const POINT_XY = {};
  for (const id in LINES) {
    const p = LINES[id].pts;
    const known = p.filter(([n]) => COORDS[n]);
    for (const [n, km] of p) {
      if (COORDS[n]) { POINT_XY[n] = COORDS[n]; continue; }
      if (POINT_XY[n]) continue;
      let a = null, b = null;
      for (const k of known) { if (k[1] <= km) a = k; if (k[1] >= km && !b) b = k; }
      if (a && b && a !== b) {
        const t = (km - a[1]) / (b[1] - a[1]);
        POINT_XY[n] = [0, 1].map((i) => COORDS[a[0]][i] + t * (COORDS[b[0]][i] - COORDS[a[0]][i]));
      } else if (a || b) POINT_XY[n] = COORDS[(a || b)[0]];
    }
  }

  POINT_XY['海ほたるPA'] = COORDS['海ほたるPA']; POINT_XY['浮島IC'] = COORDS['浮島IC']; // 唔喺首都高路網，但導航同地圖要用

  // 每個 IC 嘅大約位置（用出入口喺路線上嘅插值座標）
  const IC_XY = {};
  for (const id in RAMPS) if (!IC_XY[RAMPS[id].ic]) IC_XY[RAMPS[id].ic] = POINT_XY[RAMPS[id].at];

  // 兩點直線距離（km）
  function hav(a, b) {
    const t = Math.PI / 180, dLa = (b[0] - a[0]) * t, dLo = (b[1] - a[1]) * t;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin(dLo / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }
  // 地面路大約係直線距離嘅 1.3 倍
  const ROAD_FACTOR = 1.3;
  function surfaceKm(from, to) { return Math.round(hav(from, to) * ROAD_FACTOR * 10) / 10; }

  // ---- 最短路線（收費用）----------------------------------------------
  function shortest(from, to) {
    const dist = { [from]: 0 }, prev = {}, done = new Set();
    for (;;) {
      let u = null;
      for (const n in dist) if (!done.has(n) && (u === null || dist[n] < dist[u])) u = n;
      if (u === null) return null;
      if (u === to) break;
      done.add(u);
      for (const e of edges[u] || []) {
        if (e.to.startsWith('OUT:') && e.to !== to) continue;
        if (e.tag === 'umihotaru') continue;
        const nd = dist[u] + e.km;
        if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = u; }
      }
    }
    const path = [to];
    while (path[0] !== from) path.unshift(prev[path[0]]);
    return { km: Math.round(dist[to] * 10) / 10, path };
  }

  const tollCache = {};
  function tollBetween(inId, outId) {
    const k = inId + '>' + outId;
    if (!(k in tollCache)) {
      const s = shortest(inId, outId);
      tollCache[k] = s ? { km: s.km, toll: tollFor(s.km) } : null;
    }
    return tollCache[k];
  }

  // 去海ほたる：首都高分兩段（入口→川崎浮島JCT、川崎浮島JCT→出口），每段由浮島兩邊行車線取較短
  const UKI = ['BW:川崎浮島JCT', 'BE:川崎浮島JCT'];
  const ukiCache = {};
  function tollToUki(inId) {
    const k = 'to>' + inId;
    if (!(k in ukiCache)) {
      const km = Math.min(...UKI.map((n) => { const s = shortest(inId, n); return s ? s.km : Infinity; }));
      ukiCache[k] = isFinite(km) ? { km, toll: tollFor(km) } : null;
    }
    return ukiCache[k];
  }
  function tollFromUki(outId) {
    const k = 'from>' + outId;
    if (!(k in ukiCache)) {
      const km = Math.min(...UKI.map((n) => { const s = shortest(n, outId); return s ? s.km : Infinity; }));
      ukiCache[k] = isFinite(km) ? { km, toll: tollFor(km) } : null;
    }
    return ukiCache[k];
  }
  // アクアライン ETC 普通車（2026-04-01 至 2027-03-31 社會實驗）：平日全日 800 円；
  // 土日祝用上り線時間帶收費，海ほたるPA Uターン都係用上り線收費（按經過 Uターン 收費站時間）。
  const AQUA_HOLIDAY = [[0, 4, 400], [4, 13, 800], [13, 19, 1600], [19, 20, 800], [20, 24, 400]];
  function aquaFeeAt(hour, holiday) {
    if (!holiday) return { yen: 800, band: '平日全日' };
    const h = ((hour % 24) + 24) % 24;
    const b = AQUA_HOLIDAY.find(([a, z]) => h >= a && h < z);
    return { yen: b[2], band: `土日祝 ${b[0]}:00–${b[1]}:00` };
  }
  let aquaFee = 800; // アクアライン 海ほたる Uターン（ETC 普通車），generate({ aquaFee }) 可以改

  // ---- 路線結果 ------------------------------------------------------
  function describe(nodes) {
    let km = 0;
    const notes = new Set(), tags = new Set(), steps = [], usedEdges = [];
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i];
      const e = edges[a].find((x) => x.to === b);
      km += e.km;
      if (e.note) notes.add(e.note);
      if (e.tag) tags.add(e.tag);
      if (e.km > 0 && !a.startsWith('IN:') && e.tag !== 'umihotaru') usedEdges.push(a + '>' + b);
      const r = km - e.km; // 呢個轉向發生嘅位置
      if (e.tag === 'umihotaru') {
        const fromIC = a.startsWith('IN:'), toIC = b.startsWith('OUT:');
        steps.push(fromIC ? { km: 0, point: '浮島IC', text: '行地面路去浮島IC，上「アクアライン 木更津方面」' }
          : { km: r, point: '川崎浮島JCT', text: '川崎浮島JCT 轉「アクアライン 木更津方面」（離開首都高）' });
        steps.push({ km: r + e.km / 2, point: '海ほたるPA', text: '入海ほたるPA 休息，之後跟「川崎方面」Uターン' });
        steps.push(toIC ? { km, point: '浮島IC', text: '浮島IC 出口落（地面路國道409號），之後行地面返屋企' }
          : { km, point: '川崎浮島JCT', text: `川崎浮島JCT 轉「${LINE_LABEL[lineOfNode(b)]}」（${fromIC ? '' : '重新'}上首都高）` });
      } else if (a.startsWith('IN:')) {
        steps.push({ km: 0, point: RAMPS[a].at, text: `${RAMPS[a].ic}入口上「${LINE_LABEL[lineOfNode(b)]}」` });
      } else if (b.startsWith('OUT:')) {
        steps.push({ km: r, point: RAMPS[b].at, text: `${RAMPS[b].ic}出口落` });
      } else if (e.tag === 'daikoku') {
        steps.push({ km: r, point: '大黒PA', text: '入大黒PA 休息，之後跟「東京方面」出返灣岸線' });
      } else if (lineOfNode(a) !== lineOfNode(b)) {
        steps.push({ km: r, point: pointOfNode(b), text: `${pointOfNode(b)} 轉「${LINE_LABEL[lineOfNode(b)]}」` });
      } else if (pointOfNode(b).endsWith('JCT') && !(nodes[i + 1] && lineOfNode(nodes[i + 1]) !== lineOfNode(b) && !nodes[i + 1].startsWith('OUT:'))
        && !(nodes[i + 1] && edges[b].some((x) => x.to === nodes[i + 1] && x.tag === 'umihotaru'))) {
        // 經過 JCT 但唔轉線：都要講，導航同 Google Maps 先唔會走捷徑
        steps.push({ km, point: pointOfNode(b), pass: true, text: `${pointOfNode(b)} 直行（${LINE_LABEL[lineOfNode(b)]}）` });
      }
    }
    // 經過自己入口所屬嘅 IC 但唔落：提醒
    return { driveKm: Math.round(km * 10) / 10, notes: [...notes], tags: [...tags], steps, usedEdges };
  }

  function makeRoute(nodes, extra) {
    const inId = nodes[0], outId = nodes[nodes.length - 1];
    const d = describe(nodes);
    let t, parts;
    if (d.tags.includes('umihotaru')) {
      const a = RAMPS[inId].aqua ? null : tollToUki(inId), b = RAMPS[outId].aqua ? null : tollFromUki(outId);
      parts = [];
      if (a) parts.push({ label: `首都高（${RAMPS[inId].ic}→川崎浮島JCT，${a.km} km）`, yen: a.toll });
      parts.push({ label: 'アクアライン 海ほたる Uターン', yen: aquaFee, aqua: true });
      if (b) parts.push({ label: `首都高（川崎浮島JCT→${RAMPS[outId].ic}，${b.km} km）`, yen: b.toll });
      t = { km: Math.round(((a ? a.km : 0) + (b ? b.km : 0)) * 10) / 10, toll: parts.reduce((x, p) => x + p.yen, 0) };
    } else t = tollBetween(inId, outId);
    const stopMin = (d.tags.includes('daikoku') ? 30 : 0) + (d.tags.includes('umihotaru') ? 30 : 0);
    return {
      id: nodes.join('|').length.toString(36) + '-' + hash(nodes.join('|')),
      nodes, ...d, entry: RAMPS[inId], exit: RAMPS[outId], inId, outId,
      tollKm: t.km, toll: t.toll, tollParts: parts, stopMin, ...extra,
    };
  }
  function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.codePointAt(0)) | 0; return (h >>> 0).toString(36); }

  // ---- 兜圈生成器 ----------------------------------------------------
  // 由指定入口出發，喺 km 上限之內搵最長嘅合法路線，出口收費唔超過上限，
  // 必經 tag 全部要經過。每條有方向嘅路段最多行一次。
  const MAX_USE = 2;
  const REPEAT_PENALTY = 0.5; // 重複行嘅路段只計一半分，優先揀少重複嘅路線
  function generate({ entries, maxKm, maxKmFor, maxKmForPair, tollCap = 300, must = [], limit = 6, budget = 600000, stopKm = 0, aquaFee: fee, aquaLeg = ['both'] }) {
    if (fee != null) aquaFee = fee;
    const wantAqua = must.includes('umihotaru');
    const homeICs = new Set(entries.filter((i) => !RAMPS[i].aqua).map((i) => RAMPS[i].ic));
    // 去海ほたる嘅走法：both 來回首都高、go 去程首都高返程地面、back 去程地面返程首都高、none 來回地面
    const leg = new Set(wantAqua ? aquaLeg : []);
    const results = [];
    let expansions = 0;
    const outs = Object.keys(RAMPS).filter((r) => RAMPS[r].kind === 'out' && !RAMPS[r].aqua);
    for (const inId of entries) {
      const fromIC = !!RAMPS[inId].aqua;
      if (fromIC && !(leg.has('back') || leg.has('none'))) continue;
      if (wantAqua && !fromIC && !(leg.has('both') || leg.has('go'))) continue;
      const okOut = new Set(outs.filter((o) => {
        if (RAMPS[o].ic === RAMPS[inId].ic) return false; // 同一個 IC 入出唔建議
        const t = tollBetween(inId, o);
        return t && t.toll <= tollCap;
      }));
            // 去程（入口→浮島）收費由入口決定，冇得慳；返程揀同返屋企附近出口一樣平嘅出口（同一個 IC 入出都得，因為係兩次收費）
      const aquaOk = wantAqua && (fromIC || !!tollToUki(inId));
      const homeOuts = outs.filter((o) => homeICs.has(RAMPS[o].ic) && tollFromUki(o));
      const back = homeOuts.length ? Math.min(...homeOuts.map((o) => tollFromUki(o).toll)) : Infinity;
      const okOut2 = new Set(aquaOk ? outs.filter((o) => tollFromUki(o) && tollFromUki(o).toll <= Math.max(back, tollCap)) : []);
      if (wantAqua ? !(okOut2.size || leg.has('go') || leg.has('none')) : !okOut.size) continue;
      let aqua = false;
      const used = new Map(); // 有方向路段 -> 用咗幾次（最多 MAX_USE 次，等經典「兜一圈返嚟再過入口」得）
      const path = [inId];
      const kmCap = maxKmFor ? maxKmFor(inId) : maxKm;
      if (!(kmCap > 0)) continue;
      const best = new Map(); // key: 出口 + tags -> 最長
      let lastZero = false;
      let local = 0; // 每個入口各自有搜尋上限，唔好俾第一個入口用晒
      (function dfs(node, km, repKm, extra) {
        expansions++;
        if (++local > budget) return;
        for (const e of edges[node] || []) {
          if (e.to.startsWith('OUT:')) {
            const toIC = !!RAMPS[e.to].aqua;
            if (toIC) { // 經アクアライン落浮島IC 行地面
              if (aqua || !(fromIC ? leg.has('none') : leg.has('go') && aquaOk)) continue;
            } else {
              if (fromIC ? !leg.has('back') : aqua && !leg.has('both')) continue;
              if (!(aqua ? okOut2 : okOut).has(e.to)) continue;
            }
            if (maxKmForPair && km + e.km + extra > maxKmForPair(inId, e.to)) continue;
            const tags = new Set(e.tag ? [e.tag] : []); // 計 tags 只喺終點做，避免每步複製
            for (let i = 1; i < path.length; i++) {
              const ed = edges[path[i - 1]].find((x) => x.to === path[i]);
              if (ed.tag) tags.add(ed.tag);
            }
            if (!must.every((m) => tags.has(m))) continue;
            const key = e.to + '|' + [...tags].sort().join(',');
            const score = km + e.km - REPEAT_PENALTY * repKm;
            if (!best.has(key) || best.get(key).score < score) best.set(key, { score, repKm, nodes: [...path, e.to] });
            continue;
          }
          const k = node + '>' + e.to;
          if (e.km > 0 && (used.get(k) || 0) >= MAX_USE) continue;
          // 喺同一個 JCT 連續轉兩次線 = 掉頭，現實做唔到
          if (e.km === 0 && lastZero && !node.startsWith('IN:')) continue;
          if (e.tag === 'umihotaru' && (!aquaOk || aqua)) continue; // 只行一次，而且要揀咗先行
          if (e.tag === 'umihotaru' && !(fromIC ? leg.has('back') : leg.has('both'))) continue; // 海ほたる之後上首都高
          const add = e.tag === 'daikoku' || e.tag === 'umihotaru' ? stopKm : 0; // PA 休息時間折算做里數
          if (km + e.km + extra + add > kmCap) continue;
          const again = e.km > 0 && (used.get(k) || 0) > 0;
          if (e.km > 0) used.set(k, (used.get(k) || 0) + 1);
          path.push(e.to);
          const saved = lastZero; lastZero = e.km === 0;
          if (e.tag === 'umihotaru') aqua = true;
          dfs(e.to, km + e.km, repKm + (again ? e.km : 0), extra + add);
          if (e.tag === 'umihotaru') aqua = false;
          lastZero = saved;
          path.pop();
          if (e.km > 0) used.set(k, used.get(k) - 1);
        }
      })(inId, 0, 0, 0);
      for (const v of best.values()) results.push({ ...makeRoute(v.nodes), score: v.score, repeatKm: Math.round(v.repKm * 10) / 10 });
    }
    results.sort((a, b) => b.score - a.score || a.toll - b.toll);
    // 揀有分別嘅結果：tags 組合唔同，或者里數差 8 km 以上
    const picked = [];
    for (const r of results) {
      const sigOf = (x) => x.tags.slice().sort().join(',') + (x.entry.aqua ? '|A>' : '') + (x.exit.aqua ? '|>A' : '');
      const sig = sigOf(r);
      if (picked.some((p) => sigOf(p) === sig && Math.abs(p.driveKm - r.driveKm) < 8)) continue;
      picked.push(r);
      if (picked.length >= limit) break;
    }
    return { routes: picked, expansions };
  }

  function entriesFor(ic) {
    return Object.keys(RAMPS).filter((r) => RAMPS[r].kind === 'in' && RAMPS[r].ic === ic);
  }
  function aquaEntry() { return AQ_IN;
  }

  // ---- Google Maps ---------------------------------------------------
  // 一條連結最多 9 個途經點 + 終點，所以長路線拆開幾段。每段由「而家位置」出發，
  // 段與段之間唔重疊（重疊嘅話 Google 會叫你掉頭返去上一段終點）。
  const GNAME = (p) => p.endsWith('JCT') ? p.replace('JCT', 'ジャンクション') : p === '大黒PA' ? '大黒パーキングエリア' : p === '海ほたるPA' ? '海ほたるパーキングエリア' : null;
  const SHORT = (p) => p.replace('JCT', '');
  const PER_LEG = 10; // 9 個途經點 + 1 個終點
  function gmapsLegs(route) {
    const seq = [{ q: route.entry.aqua ? 'アクアライン 浮島インターチェンジ' : `首都高 ${route.entry.ic}入口`, name: route.entry.ic }];
    for (const s of route.steps.slice(1, -1)) {
      const q = GNAME(s.point);
      if (q && seq[seq.length - 1].q !== q) seq.push({ q, name: SHORT(s.point) });
    }
    seq.push({ q: route.exit.aqua ? 'アクアライン 浮島インターチェンジ' : `首都高 ${route.exit.ic}出入口`, name: route.exit.ic });
    const legs = [];
    for (let i = 0; i < seq.length; i += PER_LEG) {
      const part = seq.slice(i, i + PER_LEG);
      const p = new URLSearchParams({ api: '1', travelmode: 'driving', destination: part[part.length - 1].q });
      if (part.length > 1) p.set('waypoints', part.slice(0, -1).map((x) => x.q).join('|'));
      legs.push({ url: 'https://www.google.com/maps/dir/?' + p.toString().replace(/%7C/g, '|'),
        from: part[0].name, to: part[part.length - 1].name, count: part.length });
    }
    return legs;
  }
  const gmapsUrl = (route) => gmapsLegs(route)[0].url;

  // ---- 租車預算 ------------------------------------------------------
  const BUDGET_DEFAULTS = {
    mode: 'share', people: 1, surfaceKm: 10, avgKmh: 55, surfaceKmh: 30, bufferMin: 30,
    kmPerL: 15, fuelYen: 165,
    rentalBase: 5500, rentalHours: 6, rentalExtraPerHour: 1100, insurance: 1100, etcCard: 330,
    timesClass: 'basic', timesPerKm: 20,
  };
  // Times Car（2025-12 起）：油費已包。時間收費行超過 20 km 先收距離費；套票由第 1 km 起收。
  const TIMES = {
    basic:   { name: 'ベーシック', per15: 220, pack6: 4290, night: 2640 },
    middle:  { name: 'ミドル',     per15: 330, pack6: 6490, night: 3960 },
    premium: { name: 'プレミアム', per15: 440, pack6: 8690, night: 5280 },
  };
  const TIMES_FREE_KM = 20;
  function timesPlans(km, hours, cls, perKm) {
    const t = TIMES[cls] || TIMES.basic;
    const plans = [{ name: '時間收費', time: Math.ceil(hours * 4) * t.per15, distance: Math.round(Math.max(0, km - TIMES_FREE_KM) * perKm) }];
    if (hours <= 6) plans.push({ name: '6 小時套票', time: t.pack6, distance: Math.round(km * perKm) });
    if (hours <= 15) plans.push({ name: '夜間套票（18:00–9:00）', time: t.night, distance: Math.round(km * perKm) });
    for (const p of plans) p.total = p.time + p.distance;
    return plans.sort((a, b) => a.total - b.total);
  }
  // 首都高按 avgKmh，地面路按 surfaceKmh（夜晚市區大約 30 km/h）
  function hoursFor(driveKm, stopMin, o, surface) {
    const sk = surface ?? o.surfaceKm, sv = o.surfaceKmh || o.avgKmh;
    return Math.ceil((((driveKm / o.avgKmh + sk / sv) * 60 + (stopMin || 0) + o.bufferMin) / 60) * 4) / 4;
  }
  function budgetFor(route, opt) {
    const o = { ...BUDGET_DEFAULTS, ...opt };
    const surface = route.surfaceKm ?? o.surfaceKm;
    const km = route.driveKm + surface;
    const hours = hoursFor(route.driveKm, route.stopMin, o, surface);
    const fuel = Math.round((km / o.kmPerL) * o.fuelYen);
    const b = { km: Math.round(km * 10) / 10, hours, toll: route.toll, time: 0, fuel: 0, distance: 0, extras: 0 };
    if (o.mode === 'rental') {
      b.time = o.rentalBase + Math.max(0, Math.ceil(hours - o.rentalHours)) * o.rentalExtraPerHour;
      b.fuel = fuel; b.extras = o.insurance + o.etcCard;
    } else if (o.mode === 'share') {
      b.plans = timesPlans(km, hours, o.timesClass, o.timesPerKm);
      b.plan = b.plans[0].name; b.time = b.plans[0].time; b.distance = b.plans[0].distance;
    } else b.fuel = fuel;
    b.total = b.toll + b.time + b.fuel + b.distance + b.extras;
    b.perPerson = Math.ceil(b.total / Math.max(1, o.people) / 10) * 10;
    return b;
  }
  // 由時間上限反推可以行幾多 km 首都高
  function maxKmForHours(h, opt, surface) {
    const o = { ...BUDGET_DEFAULTS, ...opt };
    const sv = o.surfaceKmh || o.avgKmh;
    return Math.max(0, ((h * 60 - o.bufferMin) / 60 - (surface ?? o.surfaceKm) / sv) * o.avgKmh);
  }

  // ---- 覆蓋率 --------------------------------------------------------
  // 以「無方向路段」計：同一段路兩個方向算一段
  const SEGMENTS = (() => {
    const s = new Set();
    for (const from in edges) for (const e of edges[from]) {
      if (e.km <= 0 || from.startsWith('IN:') || e.to.startsWith('OUT:') || e.tag === 'daikoku' || e.tag === 'umihotaru') continue;
      s.add(segKey(from, e.to));
    }
    return s;
  })();
  function segKey(a, b) {
    const L = lineOfNode(a).replace(/(o|i|E|W|n|s|e|w)$/, '');
    return L + ':' + [pointOfNode(a), pointOfNode(b)].sort().join('~');
  }
  function segmentsOf(route) { return [...new Set(route.usedEdges.map((k) => segKey(...k.split('>'))))]; }

  const api = {
    IC_XY, hav, surfaceKm, ROAD_FACTOR, TOLL, tollFor, LINES, LINE_LABEL, edges, RAMPS, ICS, POINT_XY, APPROX, shortest, tollBetween,
    generate, entriesFor, makeRoute, gmapsUrl, gmapsLegs, BUDGET_DEFAULTS, TIMES, timesPlans, budgetFor, hoursFor,
    maxKmForHours, SEGMENTS, segmentsOf, pointOfNode, lineOfNode, tollToUki, tollFromUki, aquaEntry, AQUA_KM, AQUA_HOLIDAY, aquaFeeAt,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShutoEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
