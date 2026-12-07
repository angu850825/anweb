// 由 world-atlas (Natural Earth 1:50m) 產生歐洲地圖的 SVG 路徑資料 -> europe-data.js
// 使用：cd tools && npm i d3-geo@3 topojson-client@3 world-atlas@2 && node build-europe.js
const fs = require("fs");
const path = require("path");
const world = require("world-atlas/countries-50m.json");
const topojson = require("topojson-client");
const d3 = require("d3-geo");

const W = 1000, H = 820;

// 可互動上色的國家：英文名(world-atlas) -> [代碼, 中文名]
const EU = {
  "Albania": ["AL", "阿爾巴尼亞"], "Andorra": ["AD", "安道爾"], "Austria": ["AT", "奧地利"],
  "Belarus": ["BY", "白俄羅斯"], "Belgium": ["BE", "比利時"], "Bosnia and Herz.": ["BA", "波士尼亞與赫塞哥維納"],
  "Bulgaria": ["BG", "保加利亞"], "Croatia": ["HR", "克羅埃西亞"], "Cyprus": ["CY", "賽普勒斯"],
  "Czechia": ["CZ", "捷克"], "Denmark": ["DK", "丹麥"], "Estonia": ["EE", "愛沙尼亞"],
  "Finland": ["FI", "芬蘭"], "France": ["FR", "法國"], "Germany": ["DE", "德國"],
  "Greece": ["GR", "希臘"], "Hungary": ["HU", "匈牙利"], "Iceland": ["IS", "冰島"],
  "Ireland": ["IE", "愛爾蘭"], "Italy": ["IT", "義大利"], "Kosovo": ["XK", "科索沃"],
  "Latvia": ["LV", "拉脫維亞"], "Liechtenstein": ["LI", "列支敦斯登"], "Lithuania": ["LT", "立陶宛"],
  "Luxembourg": ["LU", "盧森堡"], "Malta": ["MT", "馬爾他"], "Moldova": ["MD", "摩爾多瓦"],
  "Monaco": ["MC", "摩納哥"], "Montenegro": ["ME", "蒙特內哥羅"], "Netherlands": ["NL", "荷蘭"],
  "Macedonia": ["MK", "北馬其頓"], "Norway": ["NO", "挪威"], "Poland": ["PL", "波蘭"],
  "Portugal": ["PT", "葡萄牙"], "Romania": ["RO", "羅馬尼亞"], "Russia": ["RU", "俄羅斯"],
  "San Marino": ["SM", "聖馬利諾"], "Serbia": ["RS", "塞爾維亞"], "Slovakia": ["SK", "斯洛伐克"],
  "Slovenia": ["SI", "斯洛維尼亞"], "Spain": ["ES", "西班牙"], "Sweden": ["SE", "瑞典"],
  "Switzerland": ["CH", "瑞士"], "Ukraine": ["UA", "烏克蘭"], "United Kingdom": ["GB", "英國"],
  "Vatican": ["VA", "梵蒂岡"], "Turkey": ["TR", "土耳其"], "Georgia": ["GE", "喬治亞"],
  "Armenia": ["AM", "亞美尼亞"], "Azerbaijan": ["AZ", "亞塞拜然"], "Kazakhstan": ["KZ", "哈薩克"],
};
// 併入其他國家的屬地
const MERGE = { "N. Cyprus": "Cyprus", "Åland": "Finland", "Jersey": "United Kingdom",
  "Guernsey": "United Kingdom", "Isle of Man": "United Kingdom", "Faeroe Is.": "Denmark" };
// 只作為背景（灰色、不可點）
const BG = ["Morocco", "Algeria", "Tunisia", "Libya", "Egypt", "Syria", "Lebanon", "Israel",
  "Palestine", "Jordan", "Iraq", "Iran", "Saudi Arabia", "Turkmenistan", "Uzbekistan",
  "Greenland", "W. Sahara", "Kuwait", "Mauritania", "Mali", "Niger", "Chad", "Sudan"];
const MICRO = new Set(["AD", "LI", "LU", "MT", "MC", "SM", "VA"]);

const geoms = world.objects.countries.geometries;
const byName = n => geoms.filter(g => g.properties.name === n);

const projection = d3.geoConicConformal().rotate([-14, 0]).parallels([40, 64]);
// 以歐洲範圍框定投影
const frame = { type: "MultiPoint", coordinates: [[-24, 63], [-12, 35], [46, 36], [52, 56], [35, 71], [-10, 71], [10, 34], [25, 72]] };
projection.fitExtent([[10, 10], [W - 10, H - 10]], frame);
projection.clipExtent([[-400, -250], [W + 400, H + 250]]); // 畫得比視窗大，平移或寬螢幕時不會露出空白
const gp = d3.geoPath(projection).digits(1);

const countries = [];
for (const [en, [code, zh]] of Object.entries(EU)) {
  const parts = byName(en).concat(...Object.entries(MERGE).filter(([, t]) => t === en).map(([s]) => byName(s)));
  if (!parts.length) { console.error("找不到", en); continue; }
  const geom = parts.length > 1 ? topojson.merge(world, parts) : topojson.feature(world, parts[0]).geometry;
  const d = gp(geom);
  if (!d) { console.error("不在範圍內", en); continue; }
  // 標籤位置：最大多邊形的質心
  let poly = geom;
  if (geom.type === "MultiPolygon") {
    let best = 0;
    for (const p of geom.coordinates) {
      const g = { type: "Polygon", coordinates: p };
      const a = gp.area(g);
      if (a > best) { best = a; poly = g; }
    }
  }
  let c = gp.centroid(poly);
  const fix = { RU: [40, 57], NO: [9.5, 61.5], SE: [15, 60.5], FI: [26, 62.5], HR: [16, 45.5], KZ: [52, 48.5], GB: [-1.8, 52.8], DK: [9.2, 56.1], GR: [21.9, 39.6], IT: [12.6, 43] }[code];
  if (fix) c = projection(fix);
  countries.push({ id: code, en, zh, d, x: +c[0].toFixed(1), y: +c[1].toFixed(1), micro: MICRO.has(code) || undefined });
}
countries.sort((a, b) => a.zh.localeCompare(b.zh, "zh-Hant"));

const background = BG.flatMap(byName).map(g => gp(topojson.feature(world, g))).filter(Boolean);
const grat = gp(d3.geoGraticule().step([10, 10])());

const out = "// 自動產生，請勿手動編輯（tools/build-europe.js）。地圖資料：Natural Earth（公有領域）\n" +
  "window.EUROPE_MAP = " + JSON.stringify({ width: W, height: H, countries, background, graticule: grat }) + ";\n";
fs.writeFileSync(path.join(__dirname, "..", "europe-data.js"), out);
console.log("countries:", countries.length, "bytes:", out.length);
