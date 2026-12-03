# 首都高兜圈

用最少錢喺首都高行最遠嘅個人工具。ETC 普通車。

## 原理

首都高 ETC 收費按「入口去出口之間只行首都高嘅最短路線距離」計，同實際行咩路線無關。
揀一對方向啱、距離近嘅入口同出口，中間兜幾大個圈都係收最低收費。

收費公式（2026-10-01 起）：`(收費距離 km × 32.472 + 150) × 1.1`，最低 300 円，最高 2,130 円。

## 功能

- **兜圈生成器**：揀出發地點（屋企、GPS 或者某個 IC 附近）同搵入口嘅範圍，App 自動試晒附近入口；再揀時間上限、收費上限、必經地方（彩虹橋、大黒PA、都心環狀、灣岸線、深川線），
  自動搵出喺時間之內行得最遠、收費唔超過上限嘅合法路線。唔准喺 JCT 連續轉兩次線（即係掉頭），每段有方向嘅路最多行一次，
  唔會建議同一個 IC 入出。
- **地圖**：用 JCT 真實座標畫，出入口按 km 插值。
- **預算**：Times Car（自動比較時間收費、6 小時套票、夜間套票）、租車公司、自己架車。
- **導航模式**：GPS 里程推算位置，接近 JCT 自動校正，1 km 同 300 m 前廣東話語音提示，隧道冇訊號可以手動前進。
  「行錯咗」會由你而家位置計收費最低嘅出口（收費只睇入口同出口）。
- **行車紀錄**：記錄行程、輸入實際 ETC 同車費、路網制霸百分比。

資料（設定、紀錄）只存喺手機瀏覽器（localStorage）。

## 檔案

- `index.html`：介面
- `engine.js`：路網、收費、生成器、預算（瀏覽器同 Node 都用得）
- `manifest.webmanifest`、`icon.svg`：加到主畫面用

本地試：用瀏覽器開 `index.html`。Node 試生成器：

```
node -e "const E=require('./engine.js');const r=E.generate({entries:E.entriesFor('扇大橋').concat(E.entriesFor('千住新橋')),maxKm:120});for(const x of r.routes)console.log(x.driveKm,'km',x.toll,'円',x.entry.ic,'→',x.exit.ic)"
```

## GPS 導航要用 GitHub Pages

Claude artifact 預覽唔准用 GPS。要導航，喺 GitHub repo 嘅 Settings → Pages 揀 `claude/elegant-goodall-heq1fc`
（或者 merge 咗之後揀 `main`）branch 嘅根目錄。私人 repo 用 Pages 要 GitHub 付費計劃，否則要將 repo 轉公開。

## 數據來源同限制

- 出入口位置同距離：維基百科各路線條目；JCT 座標：維基百科 JCT 條目（大井、浜崎橋、熊野町只有兩位小數）。
- 扇大橋出入口限制：首都高官網。其他出入口方向按維基百科「X 方面出入口」推斷。
- OpenStreetMap 喺開發環境攞唔到（Overpass、Geofabrik 連線被切斷），所以路網係人手砌，只包括中央環狀線、灣岸線（到大黒PA）、
  都心環狀線、6 號向島線、9 號深川線、11 號台場線、1 號羽田線一小段。
- 好多 JCT 轉線方向未核實，App 入面用黃色標記。第一次行之前用首都高官方料金検索核對入口同出口。
