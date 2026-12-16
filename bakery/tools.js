const icons = {
  down: "M6 9l6 6 6-6",
  right: "M9 5l7 7-7 7",
  left: "M15 5l-7 7 7 7",
  cal: "M3 5h18v16H3z M3 10h18 M7 3v4 M17 3v4",
  search: "M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5",
  exp: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  tick: "M4 12l5 5L20 6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2",
  edit: "M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4",
  plus: "M4 12h16M12 4v16",
  filter: "M3 7h6m4 0h8M3 17h11m4 0h3M9 5h4v4H9zM14 15h4v4h-4z",
  book: "M5 3h14v18l-7-5-7 5z",
  box: "M2 7l10-5 10 5v10l-10 5-10-5zM2 7l10 5 10-5M12 12v10M7 5l10 5",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  chart: "M3 4v16h18M6 15l5-6 4 3 6-8",
  bars: "M5 20V9M12 20V3M19 20V13",
  cam: "M2 6h13v13H2zM15 10l7-4v12l-7-4",
  expand: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
  pause: "M8 5v14M16 5v14",
  close: "M5 5l14 14M19 5L5 19",
  back: "M11 5l-8 7 8 7M3 12h18",
  alert: "M12 3L2 21h20zM12 10v4m0 3v.2",
  save: "M4 3h13l4 4v14H3V3z M8 3v6h8V3M7 21v-8h10v8",
  reset: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  play: "M6 4l13 8L6 20z",
  arrow: "M3 12h17M14 6l6 6-6 6",
  settings: "M4 7h16M4 12h16M4 17h16",
};
const icon = (k, s = 18) =>
  '<svg width="' +
  s +
  '" height="' +
  s +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  icons[k] +
  '"/></svg>';

Object.assign(icons, {
  star: "M12 2.8l2.9 6 6.7.9-4.9 4.7 1.2 6.6-5.9-3.1L6.1 21l1.2-6.6-4.9-4.7 6.7-.9z",
  panel: "M3 4h18v16H3z M9 4v16",
  sliders: "M4 5h16M4 12h16M4 19h16M9 3v4M15 10v4M7 17v4",
  flask: "M9 3h6M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8",
  people:
    "M15 21v-2q0-5-6-5t-6 5v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 4q6 4 0 7M17 14q5 1 5 7",
  menu: "M5 12h.2M12 12h.2M19 12h.2",
  home: "M3 10l9-7 9 7v11h-7v-7h-4v7H3z",
  user: "M4 21q0-7 8-7t8 7M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  bell: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 2 4 0",
  grip: "M9 5h.2M9 12h.2M9 19h.2M15 5h.2M15 12h.2M15 19h.2",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 7v.5",
  list: "M9 5h12M9 12h12M9 19h12M3 5h.5M3 12h.5M3 19h.5",
  pin: "M6 3h12l-2 8 4 4H4l4-4zM12 15v7",
  target:
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
});
Object.assign(icons, {
  home: "M3 4h7v7H3z M14 4h7v4h-7z M3 15h7v5H3z M14 12h7v8h-7z",
  cal: "M3 6q0-2 2-2h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2z M3 10h18 M8 2v4 M16 2v4 M7 14h2 M12 14h2 M7 17h2",
  people:
    "M5 20V5q0-1 1-1h12q1 0 1 1v15M3 20h18M9 8h1m4 0h1m-6 4h1m4 0h1m-5 8v-4h4v4",
  chart: "M3 19V5 M3 19h18 M7 14l4-5 4 3 6-7",
  flask: "M4 20V4m16 0v16M4 7h3c5 0 5 10 10 10h3M4 17h3q2 0 3-2m4-6q1-2 3-2h3",
  target: "M4 19V12M10 19V7M16 19v-4M14 7l2 2 5-6",
  sliders:
    "M3 6h8m4 0h6M3 12h3m4 0h11M3 18h11m4 0h3 M15 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  clock: "M4 9a8.5 8.5 0 1 1 1 9M4 4v5h5M12 7v5l3 2",
});

const $ = (sel) => document.querySelector(sel),
  all = (sel) => Array.from(document.querySelectorAll(sel));
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fm = (n) =>
  n == null ? "—" : n.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
const sign = (n) => (n > 0 ? "+" : "") + fm(n),
  sum = (xs) => xs.reduce((a, b) => a + b, 0);
const i = (k, s = 17) => icon(k, s).replace("1.8", "1.65"),
  dd = i("down", 14),
  v = '<span class="divider"></span>';
const cmd = (id, text, k = "", cls = "", title = "") =>
  '<button type="button" class="b ' +
  cls +
  '" data-do="' +
  esc(id) +
  '" ' +
  (title ? 'title="' + esc(title) + '" aria-label="' + esc(title) + '"' : "") +
  ">" +
  (k ? i(k) : "") +
  text +
  "</button>";
const tabs = (id, ls, current, style = "tabs") =>
  '<div class="' +
  style +
  '">' +
  ls
    .map((s, k) =>
      cmd(id + ":" + k, s, "", "tab " + (current === k ? "on" : "")),
    )
    .join("") +
  "</div>";
const star = (filled) =>
  '<span class="' +
  (filled ? "star" : "muted") +
  '">' +
  i("star").replace(
    'fill="none"',
    filled ? 'fill="currentColor"' : 'fill="none"',
  ) +
  "</span>";
const select = (id, options, value) =>
  '<select aria-label="' +
  esc(id) +
  '" id="' +
  id +
  '">' +
  options
    .map(
      ([k, t]) =>
        '<option value="' +
        esc(k) +
        '" ' +
        (String(value) === String(k) ? "selected" : "") +
        ">" +
        esc(t) +
        "</option>",
    )
    .join("") +
  "</select>";
const date = (d, style = { day: "numeric", month: "short" }) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("ru-RU", {
    ...style,
    timeZone: "UTC",
  });
const note = (t) => '<p class="hint">' + t + "</p>";
const line = (name, color, dash = false) =>
  '<span class="litem"><span class="line" style="border-color:' +
  color +
  ";border-top-style:" +
  (dash ? "dashed" : "solid") +
  '"></span>' +
  name +
  "</span>";
const table = (header, rows) =>
  '<div class="scroll"><table><thead><tr>' +
  header.map((x) => "<th>" + x + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map((r) => "<tr>" + r.map((x) => "<td>" + x + "</td>").join("") + "</tr>")
    .join("") +
  "</tbody></table></div>";
const fmtDate = () => new Date().toLocaleString("ru-RU");
const key = "crumb.forecaster.v4";
const views = new Map([
  ["studio", "dev"],
  ["partners", "partners"],
  ["production", "factory"],
]);
const requestedView = views.get(new URLSearchParams(location.search).get("view"));
const edition = requestedView || document.body.dataset.edition || "main";
const editions = {
  main: ["Forecaster", "plan"],
  dev: ["Forecast Studio", "experiments"],
  partners: ["Partners", "clients"],
  cv: ["Контроль СИЗ", "safety"],
  factory: ["Выпуск", "production"],
};
const [brand, landing] = editions[edition];
const facts = ["actual", "ship", "sales", "short"];
const comparisons = ["previous", "shipLast", "salesLast"];
const names = {
  sales: "Продажи",
  short: "Недопоставка",
  shipLast: "Отгрузки год назад",
  salesLast: "Продажи год назад",
  average: "Среднее 4 недель",
  smooth: "Сглаживание",
  blend: "Ансамбль",
  regular: "База без акций",
  actual: "Факт заказов",
  ship: "Отгрузки",
  season: "Сезонный профиль",
  promo: "Регрессия с промо",
  median: "Медиана 8 недель",
  previous: "Заказы год назад",
  plan: "Мой план",
};
const colors = {
  sales: "#33699b",
  short: "#af4740",
  shipLast: "#9d81ab",
  salesLast: "#56889d",
  average: "#776323",
  smooth: "#6776bc",
  blend: "#913d70",
  regular: "#80886a",
  actual: "var(--fact)",
  plan: "var(--plan)",
  ship: "#796c99",
  season: "var(--forecast)",
  promo: "#ce6b2b",
  previous: "#8897a4",
  median: "#9a536e",
};
const models = [
  "season",
  "promo",
  "previous",
  "median",
  "average",
  "smooth",
  "blend",
];
const pages = {
  events: ["list", "Журнал смены"],
  summary: ["home", "Обзор"],
  plan: ["cal", "План заказов"],
  clients: ["people", "Клиенты"],
  supply: ["box", "Автозаказ"],
  production: ["box", "План выпуска"],
  lab: ["flask", "Model Lab · 52 недели"],
  experiments: ["flask", "Эксперименты"],
  accuracy: ["target", "Точность"],
  rules: ["sliders", "Коэффициенты"],
  cases: ["bars", "Другие расчёты"],
  safety: ["cam", "Контроль СИЗ"],
  history: ["clock", "История правок"],
  profile: ["user", "Мой профиль"],
};
const logo =
  '<svg width="26" height="28" viewBox="0 0 26 28"><path d="M1 15h6v12H1zM10 8h6v19h-6zM19 1h6v26h-6z" fill="var(--brand)"/></svg>';
const defaults = {
  dark: false,
  tableFirst: false,
  tree: false,
  quiet: false,
  compact: false,
  collapsed: false,
  showFav: true,
  remember: true,
  start: landing,
  favorite: edition === "cv" ? [] : [207, 34, 378, 241],
  visible: ["actual", "plan", "season", "promo"],
};
let state = {
  calendar: 1,
  prefs: { ...defaults },
  edits: {},
  bases: {},
  log: [],
  clients: {},
  decisions: {},
  batches: {},
  last: null,
};
let version;
function read() {
  version = localStorage.getItem(key);
  if (version) {
    state = JSON.parse(version);
    state.prefs = { ...defaults, ...state.prefs };
    if (!state.calendar) {
      const iso = (d) =>
        new Date(Date.UTC(2025, 11, 29 + Number(d))).toISOString().slice(0, 10);
      for (const edits of Object.values(state.edits))
        for (const d of Object.keys(edits)) {
          edits[iso(d)] = edits[d];
          delete edits[d];
        }
      for (const field of ["clients", "batches"])
        for (const id of Object.keys(state[field])) {
          const [sku, d] = id.split("-");
          state[field][sku + "-" + iso(d)] = state[field][id];
          delete state[field][id];
        }
      for (const l of state.log) for (const e of l.entries) e.date = iso(e.d);
      state.prefs.visible = [
        ...new Set(["actual", "plan", ...state.prefs.visible]),
      ];
      if (state.prefs.start === "experiments" && edition === "main")
        state.prefs.start = "plan";
      state.calendar = 1;
    }
  }
}
function commit(changes) {
  try {
    if (localStorage.getItem(key) !== version)
      throw Error(
        "Данные изменились в другой вкладке. Скопируйте правки и обновите страницу.",
      );
    const next = { ...state, ...changes },
      raw = JSON.stringify(next);
    localStorage.setItem(key, raw);
    version = raw;
    state = next;
    return true;
  } catch (e) {
    alert("Не сохранено. " + e.message);
    return false;
  }
}
let timer;
function toast(text) {
  $("#toast").textContent = text;
  $("#toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").hidden = true), 2800);
}
async function get(path) {
  if (window.demoGet) return window.demoGet(path);
  const r = await fetch(path);
  if (!r.ok) throw Error("Ошибка загрузки " + r.status);
  return r.json();
}
function csv(rows) {
  const data = rows
    .map((row) =>
      row
        .map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"')
        .join(";"),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + data], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "forecast.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function graph(sets, bins, focus) {
  const width = $("#curves")?.clientWidth || $("#chart")?.clientWidth || $("#content").clientWidth;
  const W = Math.max(280, Math.round(width)),
    H = 223,
    nums = sets.flatMap((s) => s.values).filter((n) => n != null),
    high = Math.max(1, ...nums),
    low = Math.min(...nums);
  const step =
    [
      1, 2, 3, 4, 5, 8, 10, 20, 25, 40, 50, 75, 100, 150, 200, 250, 300, 400,
      500, 600, 800, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 10000, 20000,
      25000, 50000, 100000, 150000, 200000, 300000, 500000,
    ].find((k) => Math.ceil(high / k) - Math.floor(low / k) <= 4) ||
    Math.ceil(high / 4);
  const base = Math.max(0, Math.ceil(high / step) - 4) * step,
    left = high >= 100000 ? 74 : high >= 1000 ? 56 : 33;
  const dx = (W - left - 40) / Math.max(1, bins.length - 1);
  const x = (j) => (bins.length === 1 ? W / 2 : left + j * dx),
    y = (z) => H - 33 - ((z - base) / (4 * step)) * (H - 54);
  let html = "";
  if (bins.length === 35 && bins[0].s) {
    for (let j = 7; j < 35; j += 7)
      html +=
        '<path d="M' +
        (x(j) - dx / 2) +
        ' 10V190" stroke="var(--line)" stroke-dasharray="3 4"/>';
    const today = bins.findIndex((b) => b.s === ws.today);
    if (today >= 0)
      html +=
        '<path d="M' +
        Math.max(34,Math.min(W - 34,x(today))) +
        ' 17V190" stroke="#ba6931" stroke-dasharray="4 3"/><text x="' +
        x(today) +
        '" y="12" text-anchor="middle" fill="var(--orange)">Сегодня</text>';
  }
  if (focus >= 0) {
    let width = Math.min(105, dx);
    html +=
      '<rect x="' +
      (x(focus) - width / 2) +
      '" y="12" height="' +
      (H - 45) +
      '" width="' +
      width +
      '" fill="var(--selected)"/>';
  }
  for (let k = 0; k <= 4; k++) {
    let n = base + k * step;
    html +=
      '<path d="M' +
      left +
      " " +
      y(n) +
      'H' + (W - 12) + '" stroke="var(--line)"/><text x="' +
      (left - 11) +
      '" y="' +
      (y(n) + 4) +
      '" text-anchor="end">' +
      fm(n) +
      "</text>";
  }
  bins.forEach((g, k) => {
    const stride = Math.max(1, Math.ceil((bins.length - 1) / Math.max(1, Math.floor((W - left - 40) / (bins.length < 10 ? 82 : 74)))));
    if (k !== bins.length - 1 && (k % stride || bins.length - 1 - k < stride * 0.65)) return;
    html +=
      '<text x="' +
      x(k) +
      '" y="216" text-anchor="middle">' +
      g.label +
      "</text>";
  });
  for (let s of sets) {
    const points = s.values
      .map((z, k) => (z == null ? "" : x(k) + "," + y(z)))
      .join(" ");
    if (!points.trim()) continue;
    html +=
      '<polyline stroke="' +
      s.color +
      '" stroke-width="' +
      (s.dash ? "2.2" : "2.6") +
      '" stroke-dasharray="' +
      (s.dash ? "6 5" : "none") +
      '" fill="none" stroke-linejoin="round" stroke-linecap="round" points="' +
      points +
      '"/>';
    s.values.forEach((z, k) => {
      if (z == null || (k !== focus && bins.length > 14 && s.values.some((n, idx) => n != null && idx !== k))) return;
      html +=
        '<circle cx="' +
        x(k) +
        '" cy="' +
        y(z) +
        '" r="' +
        (k === focus ? 4.7 : 3.3) +
        '" stroke="var(--paper)" stroke-width="1.3" fill="' +
        s.color +
        '"/>';
    });
  }
  bins.forEach((g, k) => {
    html +=
      '<rect data-tip="' +
      k +
      '" x="' +
      (x(k) - dx / 2) +
      '" width="' +
      dx +
      '" y="0" height="220" fill="transparent"/>';
  });
  return (
    '<svg viewBox="0 0 ' + W + ' 223" role="img" aria-label="График заказов. Значения доступны в таблице" style="width:100%;font:12px Segoe UI,sans-serif;fill:var(--dim)">' +
    html +
    "</svg>"
  );
}
