// 首都高兜圈計價引擎
// 數據來源：維基百科各路線出入口表（km 位置）、首都高官方出入口限制說明。
// 只模擬咗扇大橋附近兜圈會用到嘅路段，唔係成個首都高網絡。

(function (root) {
  'use strict';

  // ---- 收費 ----------------------------------------------------------
  // ETC 普通車：(料金距離 × 32.472 円/km + 150 円) × 1.1，下限 300、上限 2,130。
  // 2026-10-01 起嘅單價（維基百科註釋）。尾數處理以官方為準，呢度四捨五入到 10 円。
  const TOLL = { perKm: 32.472, base: 150, tax: 1.1, min: 300, max: 2130 };

  function tollFor(km) {
    const raw = (km * TOLL.perKm + TOLL.base) * TOLL.tax;
    const rounded = Math.round(raw / 10) * 10;
    return Math.min(TOLL.max, Math.max(TOLL.min, rounded));
  }

  // ---- 路網 ----------------------------------------------------------
  // 中央環狀線（C2）：km 由大井JCT 起計，外回り（順時針）= km 增加方向。
  const C2 = [
    ['大井JCT', 0.0], ['大橋JCT', 9.4], ['西新宿JCT', 13.0], ['熊野町JCT', 20.4],
    ['王子北', 26.1], ['江北JCT', 27.9], ['扇大橋C35', 28.4], ['扇大橋C36', 29.4],
    ['千住新橋C37', 31.4], ['千住新橋C38', 32.4], ['小菅JCT', 33.6], ['堀切JCT', 34.8],
    ['四つ木C41', 35.7], ['葛西JCT', 46.9],
  ];
  // 灣岸線：km 由幸浦起計，西行（橫濱方面）= km 減少方向。
  const BAY = [
    ['大黒PA', 17.4], ['大井JCT', 41.1], ['有明JCT', 44.9], ['葛西JCT', 50.9],
  ];

  const edges = {}; // from -> [{to, km, note}]
  function addEdge(from, to, km, note) {
    (edges[from] = edges[from] || []).push({ to, km: Math.round(km * 10) / 10, note });
  }
  function addLine(prefixUp, prefixDown, pts) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, ka] = pts[i], [b, kb] = pts[i + 1];
      const d = Math.abs(kb - ka);
      addEdge(prefixUp + a, prefixUp + b, d);
      addEdge(prefixDown + b, prefixDown + a, d);
    }
  }

  // C2 外回り (o) 沿 km 增加；內回り (i) 沿 km 減少
  addLine('C2o:', 'C2i:', C2);
  // 灣岸線：東行 (E) 沿 km 增加；西行 (W) 沿 km 減少
  addLine('BE:', 'BW:', BAY);

  // 扇大橋 C35：內回り入口只可以去川口線（唔可以去王子方面），
  // 外回り出口只接受由川口線嚟嘅車。主線照通，只係 ramp 本身受限。
  addEdge('IN:扇大橋C35(內)', '川口線', 0.5, '扇大橋內回り入口只可以去川口線');

  // 環狀連接：C2 同灣岸線喺大井JCT、葛西JCT 接駁成一個圈
  addEdge('C2o:葛西JCT', 'BW:葛西JCT', 0);
  addEdge('BW:大井JCT', 'C2o:大井JCT', 0);
  addEdge('C2i:大井JCT', 'BE:大井JCT', 0);
  addEdge('BE:葛西JCT', 'C2i:葛西JCT', 0);
  addEdge('C2i:大井JCT', 'BW:大井JCT', 0.3, '大井JCT：中央環狀線內回り → 灣岸線橫濱方面嘅接駁未核實');

  // 大黒PA 掉頭（喺收費區內，唔使出閘）
  addEdge('BW:大黒PA', 'BE:大黒PA', 0.5, '大黒PA 週末夜晚成日臨時封閉，出發前睇首都高交通資訊');

  // 彩虹橋路線：灣岸西行 → 有明JCT → 11 號台場線 → 芝浦JCT → 1 號羽田線 → 浜崎橋JCT
  //            → C1（汐留、京橋方向）→ 江戸橋JCT → 6 號向島線 → 堀切JCT
  addEdge('BW:有明JCT', 'D:有明JCT', 0);
  addEdge('D:有明JCT', 'D:芝浦JCT', 5.0);
  addEdge('D:芝浦JCT', 'H:浜崎橋JCT', 1.0, '芝浦JCT → 浜崎橋JCT 距離係估算');
  addEdge('H:浜崎橋JCT', 'C1:汐留', 1.1);
  addEdge('C1:汐留', 'C1:江戸橋JCT', 3.2, 'C1 銀座一帶 2026 年 10 月起有出入口長期封閉，主線開放情況出發前要確認');
  addEdge('C1:江戸橋JCT', 'M:堀切JCT', 9.5);
  addEdge('M:堀切JCT', 'C2o:堀切JCT', 0);
  addEdge('M:堀切JCT', 'C2i:堀切JCT', 0);

  // 出入口（ramp）：IN 節點只有出邊，OUT 節點只有入邊
  const RAMPS = {
    'IN:扇大橋(外)':   { label: '扇大橋入口（外回り，湾岸線方面）', code: 'C36', at: '扇大橋C36' },
    'IN:千住新橋(內)': { label: '千住新橋入口（內回り，大宮・東北道方面）', code: 'C37', at: '千住新橋C37' },
    'OUT:千住新橋(外)':{ label: '千住新橋出口（外回り）', code: 'C37', at: '千住新橋C37' },
    'OUT:扇大橋(內)':  { label: '扇大橋出口（內回り）', code: 'C36', at: '扇大橋C36' },
    'OUT:四つ木(外)':  { label: '四つ木出口（外回り）', code: 'C41', at: '四つ木C41' },
  };
  addEdge('IN:扇大橋(外)', 'C2o:扇大橋C36', 0);
  addEdge('IN:千住新橋(內)', 'C2i:千住新橋C37', 0);
  addEdge('C2o:千住新橋C37', 'OUT:千住新橋(外)', 0);
  addEdge('C2i:扇大橋C36', 'OUT:扇大橋(內)', 0);
  addEdge('C2o:四つ木C41', 'OUT:四つ木(外)', 0);

  // ---- 最短路線（Dijkstra）-------------------------------------------
  // 收費按「只行首都高嘅最短路線距離」計，同實際行咩路無關。
  function shortest(from, to) {
    const dist = { [from]: 0 }, prev = {}, done = new Set();
    for (;;) {
      let u = null;
      for (const n in dist) if (!done.has(n) && (u === null || dist[n] < dist[u])) u = n;
      if (u === null) return null;
      if (u === to) break;
      done.add(u);
      for (const e of edges[u] || []) {
        const nd = dist[u] + e.km;
        if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = u; }
      }
    }
    const path = [to];
    while (path[0] !== from) path.unshift(prev[path[0]]);
    return { km: Math.round(dist[to] * 10) / 10, path };
  }

  // ---- 預設路線 ------------------------------------------------------
  // via：途經嘅節點（會用最短路線連接相鄰兩點，但只沿住列明嘅方向行）
  const ROUTES = [
    {
      id: 'c2-out',
      name: 'C2 外回り一周',
      desc: '由扇大橋上，順時針兜成個中央環狀線（經山手隧道、灣岸線），喺千住新橋落。',
      via: ['IN:扇大橋(外)', 'C2o:葛西JCT', 'BW:大井JCT', 'C2o:西新宿JCT', 'C2o:江北JCT', 'OUT:千住新橋(外)'],
      gmaps: ['首都高 扇大橋入口', '葛西ジャンクション', '大井ジャンクション', '西新宿ジャンクション', '江北ジャンクション'],
      gmapsDest: '首都高 千住新橋出入口',
      steps: [
        '扇大橋入口上「湾岸線方面」（外回り，ETC 專用）',
        '沿中央環狀線外回り直去，經小菅JCT、堀切JCT',
        '葛西JCT 跟「湾岸線・羽田方面」',
        '大井JCT 轉返中央環狀線（山手隧道，大橋・新宿方面）',
        '經西新宿JCT、熊野町JCT、王子、江北JCT',
        '扇大橋外回り出口由王子方面嚟落唔到，繼續行',
        '千住新橋出口落',
      ],
    },
    {
      id: 'c2-in',
      name: 'C2 內回り一周（喺扇大橋落）',
      desc: '由千住新橋上，逆時針兜一圈，最後喺扇大橋落，啱啱返到屋企附近。',
      via: ['IN:千住新橋(內)', 'C2i:江北JCT', 'C2i:西新宿JCT', 'C2i:大井JCT', 'BE:葛西JCT', 'OUT:扇大橋(內)'],
      gmaps: ['首都高 千住新橋出入口', '江北ジャンクション', '西新宿ジャンクション', '大井ジャンクション', '葛西ジャンクション'],
      gmapsDest: '首都高 扇大橋出入口',
      steps: [
        '千住新橋入口上「大宮・東北道方面」（內回り）',
        '江北JCT 跟中央環狀線「池袋・新宿方面」（唔好入川口線）',
        '經王子、熊野町JCT、西新宿JCT、山手隧道、大橋JCT',
        '大井JCT 轉灣岸線「浦安・東関道方面」',
        '經有明JCT、辰巳JCT，葛西JCT 轉返中央環狀線「小菅・東北道方面」',
        '經堀切JCT、小菅JCT、千住新橋',
        '扇大橋出口落',
      ],
    },
    {
      id: 'daikoku',
      name: 'C2 + 大黒PA 夜景',
      desc: '內回り去大井，沿灣岸線一路去大黒PA 休息掉頭，再由灣岸線返葛西，喺扇大橋落。',
      stopMin: 30,
      via: ['IN:千住新橋(內)', 'C2i:西新宿JCT', 'C2i:大井JCT', 'BW:大黒PA', 'BE:大黒PA', 'BE:葛西JCT', 'OUT:扇大橋(內)'],
      gmaps: ['首都高 千住新橋出入口', '西新宿ジャンクション', '大井ジャンクション', '大黒パーキングエリア', '有明ジャンクション', '葛西ジャンクション'],
      gmapsDest: '首都高 扇大橋出入口',
      steps: [
        '千住新橋入口上「大宮・東北道方面」（內回り）',
        '江北JCT 跟中央環狀線「池袋・新宿方面」',
        '經西新宿JCT、山手隧道、大橋JCT',
        '大井JCT 轉灣岸線「横浜方面」',
        '經空港中央、川崎浮島JCT、鶴見つばさ橋，入大黒PA',
        '大黒PA 出返「東京方面」（灣岸線東行）',
        '經大井JCT、有明JCT，葛西JCT 轉中央環狀線「小菅・東北道方面」',
        '扇大橋出口落',
      ],
    },
    {
      id: 'rainbow-full',
      name: '彩虹橋 + C1 + C2 一周',
      desc: '灣岸線轉台場線過彩虹橋，入都心環狀線、向島線返堀切，再兜多一個 C2 外回り，喺千住新橋落。',
      via: ['IN:扇大橋(外)', 'C2o:葛西JCT', 'BW:有明JCT', 'D:芝浦JCT', 'C1:江戸橋JCT', 'M:堀切JCT', 'C2o:葛西JCT', 'BW:大井JCT', 'C2o:西新宿JCT', 'OUT:千住新橋(外)'],
      gmaps: ['首都高 扇大橋入口', '葛西ジャンクション', 'レインボーブリッジ', '江戸橋ジャンクション', '堀切ジャンクション', '大井ジャンクション', '西新宿ジャンクション', '江北ジャンクション'],
      gmapsDest: '首都高 千住新橋出入口',
      steps: [
        '扇大橋入口上「湾岸線方面」（外回り）',
        '葛西JCT 跟「湾岸線・羽田方面」',
        '有明JCT 轉 11 號台場線，過彩虹橋',
        '芝浦JCT → 浜崎橋JCT 轉都心環狀線「銀座方面」',
        '江戸橋JCT 轉 6 號向島線「向島・堀切方面」',
        '堀切JCT 轉中央環狀線「葛西・湾岸線方面」（外回り）',
        '再經葛西JCT、灣岸線、大井JCT、山手隧道、西新宿、王子、江北',
        '千住新橋出口落',
      ],
    },
    {
      id: 'rainbow-short',
      name: '彩虹橋短程',
      desc: '灣岸線、彩虹橋、C1、向島線，返到堀切後喺四つ木落。比較短，收費稍高少少。',
      via: ['IN:扇大橋(外)', 'C2o:葛西JCT', 'BW:有明JCT', 'D:芝浦JCT', 'C1:江戸橋JCT', 'M:堀切JCT', 'C2o:堀切JCT', 'OUT:四つ木(外)'],
      gmaps: ['首都高 扇大橋入口', '葛西ジャンクション', 'レインボーブリッジ', '江戸橋ジャンクション', '堀切ジャンクション'],
      gmapsDest: '首都高 四つ木出入口',
      steps: [
        '扇大橋入口上「湾岸線方面」（外回り）',
        '葛西JCT 跟「湾岸線・羽田方面」',
        '有明JCT 轉 11 號台場線，過彩虹橋',
        '芝浦JCT → 浜崎橋JCT 轉都心環狀線「銀座方面」',
        '江戸橋JCT 轉 6 號向島線',
        '堀切JCT 轉中央環狀線「葛西・湾岸線方面」',
        '四つ木出口落',
      ],
    },
  ];

  // 沿住 via 點逐段連接。每段用「唔經其他 via 點」嘅最短路；兩點相同節點代表兜完一圈。
  function buildRoute(route) {
    const nodes = [route.via[0]];
    const notes = new Set();
    let km = 0;
    for (let i = 0; i + 1 < route.via.length; i++) {
      const a = route.via[i], b = route.via[i + 1];
      const seg = shortest(a, b);
      if (!seg) throw new Error(`${route.id}: ${a} → ${b} 冇路`);
      km += seg.km;
      for (let j = 1; j < seg.path.length; j++) {
        const e = edges[seg.path[j - 1]].find((x) => x.to === seg.path[j]);
        if (e.note) notes.add(e.note);
        nodes.push(seg.path[j]);
      }
    }
    const entry = route.via[0], exit = route.via[route.via.length - 1];
    const tollPath = shortest(entry, exit);
    return {
      ...route,
      nodes,
      driveKm: Math.round(km * 10) / 10,
      entry: RAMPS[entry], exit: RAMPS[exit],
      tollKm: tollPath.km,
      toll: tollFor(tollPath.km),
      notes: [...notes],
    };
  }

  function gmapsUrl(route) {
    const p = new URLSearchParams({
      api: '1',
      destination: route.gmapsDest,
      travelmode: 'driving',
      waypoints: route.gmaps.join('|'),
    });
    return 'https://www.google.com/maps/dir/?' + p.toString().replace(/%7C/g, '|');
  }

  // ---- 租車預算 ------------------------------------------------------
  // 預設數字只係估計，用家要按自己用開嘅公司改。
  const BUDGET_DEFAULTS = {
    mode: 'rental',       // 'rental' 租車公司 | 'share' Times Car | 'own' 自己架車
    people: 1,
    surfaceKm: 10,        // 由取車點去入口、出口返還車點嘅地面路
    avgKmh: 55,           // 夜晚首都高平均車速
    bufferMin: 30,        // 取車、還車、入油嘅時間
    kmPerL: 15, fuelYen: 165,
    rentalBase: 5500, rentalHours: 6, rentalExtraPerHour: 1100, insurance: 1100, etcCard: 330,
    timesClass: 'basic', timesPerKm: 20,
  };

  // Times Car（タイムズカー）2025-12 起嘅收費：油費已包。
  // 時間收費：每 15 分鐘，行超過 20 km 先收距離費。
  // 套票：距離費由第 1 km 起計。夜間套票 18:00 至翌日 9:00。
  const TIMES = {
    basic:   { name: 'ベーシック', per15: 220, pack6: 4290, night: 2640 },
    middle:  { name: 'ミドル',     per15: 330, pack6: 6490, night: 3960 },
    premium: { name: 'プレミアム', per15: 440, pack6: 8690, night: 5280 },
  };
  const TIMES_FREE_KM = 20;

  function timesPlans(km, hours, cls, perKm) {
    const t = TIMES[cls] || TIMES.basic;
    const q = Math.ceil(hours * 4);
    const plans = [
      { name: '時間收費', time: q * t.per15, distance: Math.round(Math.max(0, km - TIMES_FREE_KM) * perKm) },
    ];
    if (hours <= 6) plans.push({ name: '6 小時套票', time: t.pack6, distance: Math.round(km * perKm) });
    if (hours <= 15) plans.push({ name: '夜間套票（18:00–9:00）', time: t.night, distance: Math.round(km * perKm) });
    for (const p of plans) p.total = p.time + p.distance;
    plans.sort((a, b) => a.total - b.total);
    return plans;
  }

  function budgetFor(route, opt) {
    const o = { ...BUDGET_DEFAULTS, ...opt };
    const km = route.driveKm + o.surfaceKm;
    const minutes = (km / o.avgKmh) * 60 + (route.stopMin || 0) + o.bufferMin;
    const hours = Math.ceil((minutes / 60) * 4) / 4; // 進位到 15 分鐘
    const fuel = Math.round((km / o.kmPerL) * o.fuelYen);
    const b = { km: Math.round(km * 10) / 10, hours, toll: route.toll, time: 0, fuel: 0, distance: 0, extras: 0 };
    if (o.mode === 'rental') {
      const over = Math.max(0, Math.ceil(hours - o.rentalHours));
      b.time = o.rentalBase + over * o.rentalExtraPerHour;
      b.fuel = fuel;
      b.extras = o.insurance + o.etcCard;
    } else if (o.mode === 'share') {
      b.plans = timesPlans(km, hours, o.timesClass, o.timesPerKm);
      b.plan = b.plans[0].name;
      b.time = b.plans[0].time;
      b.distance = b.plans[0].distance;
    } else {
      b.fuel = fuel;
    }
    b.total = b.toll + b.time + b.fuel + b.distance + b.extras;
    b.perPerson = Math.ceil(b.total / Math.max(1, o.people) / 10) * 10;
    return b;
  }

  const api = { TOLL, tollFor, edges, RAMPS, ROUTES, shortest, buildRoute, gmapsUrl, BUDGET_DEFAULTS, budgetFor, TIMES, timesPlans };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShutoEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
