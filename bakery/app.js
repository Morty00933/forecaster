let items,
  ws,
  page,
  sku = 207,
  scope = "all",
  family = "",
  kind = "",
  future = edition !== "dev",
  grain = 0,
  day = 7,
  plotBins,
  plotSets,
  anchor = 7,
  pane = 0,
  visible,
  sets,
  bins,
  indices,
  menu = false,
  showTree = false;
const dateKey = (d) => ws.future.dates[d];
const todayIndex = () => ws.future.dates.indexOf(ws.today);
const dateNow = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
function switchTime(next) {
  if (next === future) return;
  future = next;
  day = next ? todayIndex() : 354;
  anchor = 7;
}
let pending = {},
  comment = "",
  base,
  changed = false;
const dialog = $("dialog"),
  prefs = () => state.prefs,
  current = () => (future ? ws.future : ws.past);
const unique = (ls) => Array.from(new Set(ls));
const fav = (id) => prefs().favorite.includes(id);
const selectIds = (s = scope, f = family, k = kind) =>
  items.flatMap((it, id) =>
    (s === "all" || (s === "top" ? current().leaders.includes(id) : fav(id))) &&
    (!f || it.family === f) &&
    (!k || it.kind === k)
      ? [id]
      : [],
  );
function reset() {
  pending = {};
  comment = "";
  base = state.bases[sku] || "season";
  changed = false;
}
function leave() {
  if (changed && !confirm("Отменить несохранённые изменения плана?"))
    return false;
  reset();
  return true;
}
function go(name) {
  if (location.hash === "#" + name) route();
  else location.hash = name;
}
function route() {
  const name = location.hash.slice(1);
  if (!leave()) {
    history.replaceState(null, "", "#" + page);
    return;
  }
  page = Object.hasOwn(pages, name) ? name : requestedView ? landing : prefs().start;
  if (edition === "cv" && !["safety", "events", "profile"].includes(page))
    page = "safety";
  if (page === "lab") switchTime(labFuture);
  if (page === "experiments" && edition === "dev") switchTime(false);
  if (page === "supply" || page === "plan" || page === "production" || page === "clients")
    switchTime(true);
  if (["accuracy", "rules", "summary"].includes(page)) switchTime(false);
  if (["clients", "production", "supply"].includes(page) && sku == null)
    sku = selectIds()[0] ?? 207;
  if (["clients", "production", "supply"].includes(page)) day = Math.max(day, 7);
  if (edition !== "cv" && sku != null && !selectIds().includes(sku)) {
    scope = "all";
    family = kind = "";
  }
  reset();
  pane =
    page === "accuracy" || (edition === "dev" && page === "experiments")
      ? 1
      : 0;
  menu = false;
  dialog.close();
  render();
  window.scrollTo(0, 0);
}
function nav(k) {
  return (
    '<a href="#' +
    k +
    '" class="nav ' +
    (page === k ? "on" : "") +
    '">' +
    (prefs().quiet ? "" : i(pages[k][0])) +
    pages[k][1] +
    "</a>"
  );
}
function render() {
  const p = prefs();
  const tableView = p.tableFirst && !p.dark && edition === "main";
  document.body.dataset.theme = p.dark ? "dark" : tableView ? "blue" : "light";
  const quickLinks = ["plan", "supply", "production", "lab", "history"];
  const quickNav = edition === "main" && (tableView || (showTree && p.dark))
    ? '<nav class="quick" aria-label="Быстрые переходы">' +
      quickLinks.map(k => '<a href="#' + k + '" title="' + pages[k][1] + '" aria-label="' +
        pages[k][1] + '"' + (k === page ? ' aria-current="page"' : '') + '>' +
        i(pages[k][0]) + '<span>' + pages[k][1] + '</span></a>').join("") + '</nav>'
    : "";
  document.body.className =
    (p.compact ? "compact " : "") +
    (menu ? "open " : "") +
    (p.collapsed ? "collapse" : "");
  const title = page === "experiments" ? "Сравнение моделей" : pages[page][1];
  document.title = title + " · " + brand;
  $("#root").innerHTML =
    '<aside><div class="brand">' +
    logo +
    (showTree ? "Товары" : brand) +
    '<span class="push"></span>' +
    cmd("menu", "", "panel", "plain", "Свернуть меню") +
    "</div>" +
    (edition === "cv" ? "" :
      '<div class="railSwitch">' + tabs("catalog", ["Меню","Товары"], +showTree, "switch") + "</div>") +
    (showTree ? '<input id="treeQuery" type="search" aria-label="Поиск по каталогу" placeholder="Найти товар" value="' +
      esc(treeQuery) + '">' + (scope === "all" ? "" : cmd("filters", scope === "top" ? "TOP-100" : "Избранное", "filter")) +
      '<div id="tree" class="rail"></div>' :
    (edition === "cv"
      ? ""
      : cmd(
          "find",
          'Поиск <span class="push"></span><span class="key">Ctrl K</span>',
          "search",
          "search",
        )) +
    '<div class="rail">' +
    {
      dev: ["experiments", "lab", "supply", "accuracy", "rules"],
      partners: ["clients", "plan", "supply", "production"],
      factory: ["production", "plan", "supply", "clients"],
      cv: ["safety", "events"],
      main: ["summary", "plan", "supply", "clients", "production"],
    }[edition]
      .map(nav)
      .join("") +
    (edition === "cv"
      ? ""
      : '<div class="cap">Анализ</div>' +
        {
          dev: ["summary", "plan", "cases"],
          main: ["experiments", "lab", "accuracy", "rules", "cases", "safety"],
          partners: ["summary", "accuracy"],
          factory: ["summary", "accuracy"],
        }[edition]
          .map(nav)
          .join("")) +
    (p.showFav && edition !== "cv"
      ? '<div class="cap j">Избранное' +
        cmd("favorites", "", "plus", "plain", "Добавить в избранное") +
        "</div>" +
        p.favorite
          .map((id) =>
            cmd(
              "pick:" + id,
              esc(items[id].label),
              "",
              "fav plain",
              items[id].label,
            ),
          )
          .join("")
      : "") +
    "</div>") +
    (edition === "cv" ? "" : nav("history")) +
    '<a class="account r" href="#profile"><span class="face">П</span><span>' +
    (edition === "cv" ? "Оператор" : "Прогнозист") +
    '<br><small>Мой профиль</small></span><span class="push"></span>' +
    dd +
    "</a></aside>" +
    (menu ? '<button class="dismiss" data-do="menu" aria-label="Закрыть меню"></button>' : "") +
    "<main><header>" + quickNav +
    cmd("menu", "", "settings", "plain burger", "Открыть меню") +
    '<span class="muted">' +
    (["experiments", "lab", "accuracy", "cases", "rules"].includes(page)
      ? "Анализ"
      : "Рабочее место") +
    "</span>" +
    i("right", 13) +
    pages[page][1] +
    '<span class="push"></span><small>Демонстрационные данные' + (window.demoGet ? ' · срез ' + ws.today : '') + '</small></header><section class="wrap"><div class="j flex"><h1>' +
    title +
    '</h1><div id="actions" class="r flex"></div></div><div id="content"></div></section></main>';
  catalogTree();
  if (!ensurePeriod()) return;

  if (page === "supply") supplyPage();
  else if (page === "lab") labPage();
  else if (["experiments", "plan", "accuracy"].includes(page)) forecastPage();
  else operations();
}
const layouts = [
  { title: "А · График", dark: false, tableFirst: false, tree: false },
  { title: "Б · Таблица", dark: false, tableFirst: true, tree: false },
  { title: "В · Каталог", dark: true, tableFirst: false, tree: true },
];
function viewSettings() {
  const active = layouts.findIndex(layout => ["dark", "tableFirst", "tree"].every(k => prefs()[k] === layout[k]));
  const presets = edition === "cv" ? "" :
    '<b>Расположение данных</b>' + tabs("layout", layouts.map(item => item.title), active, "switch presets");
  return presets + [
    ["dark", "Тёмная тема"],
    ...(edition === "cv" ? [] : [["tableFirst", "Таблица над графиком"], ["tree", "Открывать каталог вместо меню"]]),
  ].map(([key, title]) =>
    '<label class="r"><input type="checkbox" data-pref="' + key + '" ' +
    (prefs()[key] ? "checked" : "") + ">" + title + "</label>"
  ).join("");
}

let treeQuery = "";
function catalogTree() {
  const tree = $("#tree");
  if (!tree) return;
  const query = treeQuery.trim().toLowerCase();
  const groups = new Map();
  for (const id of selectIds(scope, "", "")) {
    const it = items[id];
    if (![it.label, it.family, it.kind, it.code].join(" ").toLowerCase().includes(query)) continue;
    if (!groups.has(it.family)) groups.set(it.family, new Map());
    const category = groups.get(it.family);
    if (!category.has(it.kind)) category.set(it.kind, []);
    category.get(it.kind).push(id);
  }
  const branch = (label, open, rows) =>
    "<details" + (open ? " open" : "") + "><summary>" + esc(label) + "</summary>" + rows + "</details>";
  tree.innerHTML = [...groups].map(([name, group]) =>
    branch(name, query || items[sku]?.family === name || family === name,
      [...group].map(([type, ids]) => branch(type, query || ids.includes(sku) || type === kind,
        ids.map(id => '<div class="leaf' + (id === sku ? ' selected' : '') + '">' +
          cmd("treepick:" + id, esc(items[id].label), "", "plain", items[id].label) +
          cmd("favorite:" + id, star(fav(id)), "", "plain", fav(id) ? "Убрать из избранного" : "В избранное") +
          "</div>").join(""))).join(""))
  ).join("") || note("Нет товаров. Проверьте поиск и фильтры.");
  if (!query && tree.querySelector(".selected")) {
    const row = tree.querySelector(".selected");
    tree.scrollTop = row.getBoundingClientRect().top - tree.getBoundingClientRect().top - 100;
  }
}

function summaryLine() {
  const past = bins.flatMap(b => b.g).filter(d => d < todayIndex());
  const open = bins.flatMap(b => b.g).filter(d => d >= todayIndex());
  const amount = (days, k) => days.length ? sum(indices.map(id => qty(id, days, k))) : null;
  const plan = amount(open, "plan");
  const expected = open.length ? sum(indices.map(id =>
    qty(id, open, id === sku ? base : state.bases[id] || "season"))) : null;
  const total = (title, n, days) => '<div><span>' + title + '<small> · ' + days.length +
    ' дн.</small></span><b>' + fm(n) + (n == null ? "" : " уп.") + "</b></div>";
  return total("Факт заказов", amount(past, "actual"), past) +
    total("По модели", expected, open) + total("План", plan, open);
}

function editPlan(d) {
  const input = document.querySelector('.qty[data-day="' + d + '"]');
  if (!input) return;
  const forecast = value(sku, d, base);
  const initial = value(sku, d, "plan");
  const previous = state.log.find(l => l.id === sku && l.entries.some(e => e.date === dateKey(d)));
  modal("Правка плана", `<form id="adjust" class="stack">
    <h3 class="r">${i("cal")} ${date(dateKey(d), {day:"numeric",month:"long",weekday:"short"})}</h3>
    <div class="j"><span>По модели</span><b>${fm(forecast)} уп.</b></div>
    <label class="j">План, уп.<span class="r stepper">
    ${cmd("less","−","","","Уменьшить")}<input id="amount" type="number" min="0" max="9999999" step="1" inputmode="numeric" required value="${initial}">
    ${cmd("more","+","","","Увеличить")}</span></label>
    <div class="j">Изменение к модели<b class="e" id="difference"></b></div>
    <label>Причина правки<select id="reason">
      <option value="">Выбрать причину</option><option>Дополнительная заявка</option>
      <option>Промоакция</option><option>Нет поставки</option><option>Закрытие точки</option>
    </select></label>
    <label>Комментарий<textarea id="remark" rows="2" maxlength="250" placeholder="Уточните причину">${esc(comment)}</textarea></label>
    <small>Причина и комментарий относятся ко всем правкам этого сохранения.</small>
    <button class="b primary" type="submit">Сохранить черновик</button>
    ${cmd("close","Отменить","","plain link")}
    ${previous ? '<small>Последняя правка · ' + esc(previous.time) + '<br>' + esc(previous.comment) + '</small>' : ""}
  </form>`);
  const amount = $("#amount");
  const update = () => {
    $("#difference").textContent = amount.validity.valid ? sign(amount.valueAsNumber - forecast) + " уп." : "—";
  };
  amount.oninput = update;
  update();
  $("#adjust").onsubmit = (e) => {
    e.preventDefault();
    const text = [$("#reason").value, $("#remark").value.trim()].filter(Boolean).join(" — ");
    if (text.length > 250) {
      $("#remark").setCustomValidity("Сократите комментарий вместе с причиной до 250 символов");
      $("#remark").reportValidity();
      return;
    }
    if (amount.valueAsNumber !== initial) pending[d] = amount.valueAsNumber;
    changed ||= amount.valueAsNumber !== initial || text !== comment;
    comment = text;
    if (!changed) return dialog.close();
    if (save()) dialog.close();
  };
  $("#adjust").oninput = () => $("#remark").setCustomValidity("");
  amount.focus();
  amount.select();
}

const dailyRequests = new Map();
function ensurePeriod() {
  if (!window.demoGet || !["plan","experiments","accuracy","clients","production"].includes(page)) return true;
  const panel = current();
  if (panel.data) return true;
  const key = future ? "future" : "past";
  const out = $("#content");
  out.innerHTML = note("Загружаем данные по дням…");
  if (!dailyRequests.has(key)) dailyRequests.set(key, get("/daily-" + key).finally(() => dailyRequests.delete(key)));
  dailyRequests.get(key).then(data => {
    panel.data = data;
    if (out.isConnected) render();
  }).catch((error) => {
    if (!out.isConnected) return;
    out.innerHTML = note("Не удалось открыть данные по дням.") + cmd("retry","Повторить");
    console.error(error);
  });
  return false;
}

function modal(title, body) {
  dialog.innerHTML =
    '<div class="j"><h2>' +
    title +
    "</h2>" +
    cmd("close", "", "close", "plain", "Закрыть") +
    "</div>" +
    body;
  if (!dialog.open) dialog.showModal();
}
function search(add = false) {
  modal(
    add ? "Избранные товары" : "Выбрать товар",
    '<input type="search" id="query" placeholder="Название или код товара"><div id="results"></div>',
  );
  const q = $("#query");
  function list() {
    const ids = add ? items.map((_, j) => j) : selectIds();
    const found = ids.filter((id) =>
      (items[id].label + " " + items[id].code)
        .toLowerCase()
        .includes(q.value.toLowerCase().trim()),
    );
    $("#results").innerHTML =
      (!add
        ? cmd("group", "Вся выборка · " + ids.length + " SKU", "grid", "plain")
        : "") +
      found
        .map((id) =>
          cmd(
            (add ? "favorite:" : "pick:") + id,
            (add ? star(fav(id)) : "") +
              items[id].label +
              "<small>" +
              items[id].code +
              "</small>",
            "",
            "plain",
          ),
        )
        .join("") +
      (!found.length ? note("Совпадений нет. Проверьте фильтры.") : "");
  }
  q.oninput = list;
  q.focus();
  list();
}
function filters() {
  const levels = (field, arr, label) => [
    ["", label],
    ...unique(arr.map((o) => o[field])).map((x) => [x, x]),
  ];
  modal(
    "Фильтры",
    '<div class="stack">' +
      select(
        "scope",
        [
          ["all", "Весь ассортимент"],
          ["top", "TOP-100"],
          ["fav", "Избранное"],
        ],
        scope,
      ) +
      select("family", levels("family", items, "Все категории"), family) +
      '<div id="sub"></div><div class="r">' +
      cmd("clear", "Сбросить") +
      cmd("apply", "Показать выборку", "", "primary") +
      "</div></div>",
  );
  function sub(k) {
    const f = $("#family").value;
    $("#sub").innerHTML = select(
      "kind",
      levels(
        "kind",
        items.filter((it) => !f || it.family === f),
        "Все подкатегории",
      ),
      k,
    );
  }
  sub(kind);
  $("#family").onchange = () => sub("");
}
function makeBins() {
  const dates = current().dates,
    by = {};
  dates.forEach((s, j) => {
    const k = grain === 0 ? j : grain === 1 ? Math.floor(j / 7) : s.slice(0, 7);
    (by[k] ??= []).push(j);
  });
  const groups = Object.values(by),
    n = [7, 8, 6][grain],
    idx = groups.findIndex((g) => g.includes(day)),
    count = Math.ceil(groups.length / n),
    // Равномерные страницы без повторов и страницы из одного декабря.
    size = Math.ceil(groups.length / count),
    start = Math.floor(idx / size) * size;
  return groups.slice(start, start + size).map((g) => {
    const s = dates[g[0]],
      e = dates[g.at(-1)],
      label =
        grain === 2 ? date(s, { month: "short", year: "2-digit" }) : date(s);
    return {
      g,
      label,
      caption:
        grain === 0
          ? date(s, { weekday: "short" }) +
            "<br>" +
            s.slice(8) +
            "." +
            s.slice(5, 7)
          : grain === 1
            ? date(s) + " – " + date(e)
            : label +
              (g.length <
              new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7), 0)).getUTCDate()
                ? "<br>" + s.slice(8) + "–" + e.slice(8)
                : ""),
      s,
      e,
    };
  });
}
function value(id, d, k, saved = false) {
  if (k !== "plan") return current().data[k][id][d];
  if (d < todayIndex()) return null;
  const local = id === sku && !saved;
  const edit =
    local && Object.hasOwn(pending, d)
      ? pending[d]
      : state.edits[id]?.[dateKey(d)];
  return (
    edit ?? ws.future.data[local ? base : state.bases[id] || "season"][id][d]
  );
}
const qty = (id, g, k) => sum(g.map((d) => value(id, d, k) ?? 0));
function series(k, range = bins) {
  return {
    k,
    name: names[k],
    color: colors[k],
    dash: models.includes(k) && k !== "previous",
    values: range.map((b) => {
      const days = b.g.filter(
        (d) =>
          !future ||
          (facts.includes(k)
            ? d < todayIndex()
            : k !== "plan" || d >= todayIndex()),
      );
      return days.length ? sum(indices.map((id) => qty(id, days, k))) : null;
    }),
  };
}
function chart() {
  const keys = visible.filter((k) => future || k !== "plan");
  sets = keys.map((k) => series(k));
  plotSets = keys.map((k) => series(k, plotBins));
  const available = plotSets.filter((s) => s.values.some((v) => v != null));
  return (
    '<div class="j flex legend"><div class="r flex">' +
    sets
      .map((s) =>
        cmd(
          "hide:" + s.k,
          line(s.name, s.color, s.dash) + i("close", 12),
          "",
          "plain series",
          "Скрыть · " + s.name,
        ),
      )
      .join("") +
    '</div><div class="r"><small>Упаковки</small>' +
    v +
    cmd("lines", "Выбрать линии", "plus", "plain link") +
    '</div></div><div class="scroll plot">' +
    (available.length
      ? graph(
          available,
          plotBins,
          plotBins.findIndex((b) => b.g.includes(day)),
        )
      : note(
          "Для этого периода нет выбранных данных. Откройте «Выбрать линии».",
        )) +
    '</div><div id="tooltip" hidden></div>' +
    weekStrip()
  );
}
function weekStrip() {
  if (plotBins.length !== 35) return "";
  return (
    '<div class="weekstrip">' +
    [0, 7, 14, 21, 28]
      .map((j) => {
        const b = plotBins[j],
          d = b.g[0];
        return cmd(
          "weekpick:" + d,
          date(b.s) +
            " – " +
            date(plotBins[j + 6].e) +
            (d === 7 ? " · сейчас" : ""),
          "",
          "plain " + (day >= d && day < d + 7 ? "on" : ""),
        );
      })
      .join("") +
    "</div>"
  );
}
function forecastPage() {
  indices = sku == null ? selectIds() : [sku];
  bins = makeBins();
  plotBins = bins;
  if (future && grain === 0) {
    if (day < anchor - 7 || day >= anchor + 28)
      anchor = Math.max(7, Math.min(343, Math.floor(day / 7) * 7));
    plotBins = current()
      .dates.slice(anchor - 7, anchor + 28)
      .map((s, j) => ({
        g: [j + anchor - 7],
        s,
        e: s,
        label: date(s),
        caption: date(s, { weekday: "short", day: "numeric", month: "long" }),
      }));
  }
  const dates = current().dates;
  const product =
    sku == null
      ? (kind ||
          family ||
          { all: "Весь ассортимент", top: "TOP-100", fav: "Избранное" }[
            scope
          ]) +
        " · " +
        indices.length +
        " SKU"
      : items[sku].label;
  $("#actions").innerHTML =
    cmd("export", "Выгрузить", "exp") +
    cmd("settings", "Настроить вид", "filter");
  $("#content").innerHTML =
    (page === "experiments"
      ? tabs("mode", ["Историческая проверка", "Прогноз на 52 недели"], +future)
      : "") +
    '<div class="j flex toolbar"><div class="r flex"><div class="r product">' +
    (sku == null
      ? ""
      : cmd("favorite:" + sku, star(fav(sku)), "", "plain", "Избранное")) +
    cmd("find", esc(product) + dd, "", "plain") +
    "</div>" +
    cmd("step:-1", "", "left", "", "Предыдущий товар") +
    cmd("step:1", "", "right", "", "Следующий товар") +
    cmd(
      "filters",
      "Фильтры" +
        (scope !== "all" || kind || family
          ? " · " +
            (kind || family || (scope === "top" ? "TOP-100" : "Избранное"))
          : ""),
      "filter",
    ) +
    '</div><div class="r flex">' +
    (future ? cmd("today", "Сегодня", "", "plain link") : "") +
    cmd("shift:-1", "", "left", "", "Назад") +
    '<label class="period r">' +
    i("cal") +
    date(plotBins[0].s) +
    (plotBins[0].s.slice(0, 4) !== plotBins.at(-1).e.slice(0, 4)
      ? " " + plotBins[0].s.slice(0, 4)
      : "") +
    " – " +
    date(plotBins.at(-1).e) +
    " " +
    plotBins.at(-1).e.slice(0, 4) +
    '<input type="date" id="day" aria-label="Дата" min="' +
    dates[0] +
    '" max="' +
    dates.at(-1) +
    '" value="' +
    dates[day] +
    '"></label>' +
    cmd("shift:1", "", "right", "", "Вперёд") +
    tabs("grain", ["День", "Неделя", "Месяц"], grain, "switch") +
    "</div></div>" +
    (!indices.length
      ? note("В выборке нет товаров. Измените фильтры.")
      : (page === "plan" ? '<div id="totals" class="totals">' + summaryLine() + '</div>' : '') +
        '<div class="analysis' + (prefs().tableFirst ? ' reversed' : '') + '"><div id="chart">' +
        chart() +
        '</div><div class="sheet"><div class="j flex panes">' +
        tabs(
          "pane",
          future
            ? ["Данные и план", "Расчёт модели", "История правок"]
            : ["Данные", "Точность моделей", "Расчёт модели"],
          pane,
        ) +
        (future && sku != null
          ? '<label class="r"><small>Основа плана</small>' +
            select(
              "base",
              models.map((k) => [k, names[k]]),
              base,
            ) +
            "</label>"
          : "") +
        '</div><div id="detail">' +
        details() +
        "</div></div></div>");
  if (!indices.length) sets = plotSets = [];
  if (innerWidth <= 620 && $(".weekstrip .on")) {
    const strip = $(".weekstrip");
    strip.scrollLeft = $(".weekstrip .on").offsetLeft - strip.clientWidth / 2;
  }
  const selected = document.querySelector('.qty[data-day="' + day + '"]');
  if (selected) {
    selected.closest("td").classList.add("current-day");
    const scroll = selected.closest(".scroll");
    scroll.scrollLeft = selected.offsetLeft - scroll.clientWidth / 2;
  }
  $('[data-do="export"]').disabled = !indices.length || !sets.length;
  $('[data-do="shift:-1"]').disabled = bins[0].g[0] === 0;
  $('[data-do="shift:1"]').disabled = bins.at(-1).g.at(-1) === dates.length - 1;
}
function planBasis() {
  const s = series(base);
  s.values = s.values.map((n, j) => (bins[j].g[0] < todayIndex() ? 0 : n));
  return s;
}
function details() {
  if (pane === 1 && !future) return accuracy();
  if (pane === 2 && future) return logTable(indices);
  if (pane) return formulas();
  const row = (s) => [
    line(s.name, s.color, s.dash),
    ...s.values.map(fm),
    "<b>" +
      fm(s.values.every((x) => x == null) ? null : sum(s.values)) +
      "</b>",
  ];
  const rows = sets.filter((s) => s.k !== "plan").map(row);
  const edit =
    future &&
    sku != null &&
    grain === 0 &&
    bins.at(-1).g[0] >= todayIndex() &&
    visible.includes("plan");
  let footer = "";
  if (future) {
    const plan = series("plan"),
      model = planBasis();
    if (edit) {
      rows.push([
        '<b class="e">Мой план</b>',
        ...bins.map(({ g: [d] }, j) =>
          d < todayIndex()
            ? "—"
            : '<input class="qty ' +
              (plan.values[j] !== model.values[j] ? "changed" : "") +
              '" aria-label="План ' +
              current().dates[d] +
              '" data-day="' +
              d +
              '" inputmode="numeric" value="' +
              plan.values[j] +
              '">' + cmd("edit:" + d, "", "edit", "plain pen", "Правка за " + date(dateKey(d))),
        ),
        '<b id="total">' + fm(sum(plan.values)) + "</b>",
      ]);
      rows.push([
        "Правка к модели",
        ...plan.values.map((n, j) =>
          n == null
            ? "—"
            : '<span class="delta">' + sign(n - model.values[j]) + "</span>",
        ),
        '<b id="diff">' + sign(sum(plan.values) - sum(model.values)) + "</b>",
      ]);
      footer =
        cmd("edit:" + Math.max(day, todayIndex()), "Изменить план", "edit", "primary editMobile") +
        '<div class="j flex bar"><span>По модели <b>' +
        fm(sum(model.values)) +
        "</b> уп. за открытые дни</span>" +
        cmd("restore", "Вернуть значения модели", "reset", "plain link") +
        "</div>";
    } else {
      if (visible.includes("plan")) rows.push(row(plan));
      footer = note(
        !visible.includes("plan")
          ? "Для ввода правок включите «Мой план»."
          : grain === 0 && bins.at(-1).g[0] < todayIndex()
            ? "Прошедшие дни закрыты для правок."
            : sku == null
              ? "Выберите товар для ручного ввода."
              : "Откройте «День», чтобы изменить план.",
      );
    }
    if (sku != null)
      footer +=
        '<div class="r flex bar"><input id="comment" maxlength="250" placeholder="Комментарий к правке" value="' +
        esc(comment) +
        '"><span class="push"></span><small id="status">' +
        statusText() +
        "</small>" +
        cmd("undo", "Отменить") +
        cmd("save", "Сохранить черновик", "save", "primary") +
        "</div>";
  } else
    footer =
      '<div class="j flex bar">' +
      note("Исторические значения доступны только для чтения.") +
      cmd("forward", "Перейти к плану", "arrow", "plain link") +
      "</div>";
  return (
    (rows.length
      ? table(["Источник, уп.", ...bins.map((b) => b.caption), "Итого"], rows)
      : "") + footer
  );
}
function statusText() {
  return changed
    ? "Есть несохранённые изменения"
    : state.bases[sku]
      ? "Черновик сохранён"
      : "Без изменений";
}
function accuracy() {
  const range =
    edition === "dev"
      ? Array.from({ length: 52 }, (_, j) => ({
          g: Array.from({ length: 7 }, (_, k) => j * 7 + k),
        }))
      : bins;
  let rows = models.map((k) => {
    let a = 0,
      err = 0,
      bias = 0,
      peak = 0,
      pe = 0;
    for (const id of indices) {
      let facts = range.map((b) => qty(id, b.g, "actual")),
        max = Math.max(...facts);
      facts.forEach((f, j) => {
        let diff = qty(id, range[j].g, k) - f;
        a += f;
        bias += diff;
        err += Math.abs(diff);
        if (f === max) {
          peak += f;
          pe += Math.abs(diff);
        }
      });
    }
    return [
      names[k],
      a ? fm(100 * Math.max(0, 1 - err / a)) + "%" : "—",
      a ? sign((100 * bias) / a) + "%" : "—",
      fm(err / (indices.length * range.length)),
      peak ? fm((100 * pe) / peak) + "%" : "—",
      fm(a + bias),
    ];
  });
  return (
    (edition === "dev"
      ? "<h3 class='yearTitle'>Проверка за 52 недели · 30.12.2024 – 28.12.2025</h3>"
      : "") +
    table(
      ["Модель", "FA", "BIAS", "MAE, уп.", "Ошибка на пике", "Прогноз, уп."],
      rows,
    ) +
    note(
      (edition === "dev"
        ? "За 52 недели, независимо от масштаба графика. "
        : "За видимый период. ") +
        "Ошибки считаются отдельно по каждому товару и интервалу. Пик — максимальный факт каждого товара.",
    )
  );
}
function formulas() {
  const total = (k) => fm(sum(series(k).values));
  return table(
    ["Модель", "Как рассчитана", "За период, уп."],
    [
      [
        names.season,
        "Два сезона с весами 65% и 35%, тренд до ±15%. Дни по последним 12 неделям.",
        total("season"),
      ],
      [
        names.promo,
        "Дни недели и акции. Без акций " + total("regular") + " уп.",
        total("promo"),
      ],
      [
        names.previous,
        "Сдвиг на 364 дня с сохранением дня недели.",
        total("previous"),
      ],
      [
        names.median,
        "Медиана восьми последних одноимённых дней.",
        total("median"),
      ],
      [
        names.average,
        "Среднее за четыре таких же дня недели.",
        total("average"),
      ],
      [
        names.smooth,
        "Среднее за 12 недель с убыванием веса на 20% за неделю.",
        total("smooth"),
      ],
      [
        names.blend,
        "Среднее сезонного профиля и регрессии с промо.",
        total("blend"),
      ],
    ],
  );
}
function save() {
  if (!changed) return toast("Нет изменений");
  const edits = { ...state.edits, [sku]: { ...state.edits[sku] } };
  for (const [d, n] of Object.entries(pending)) {
    if (n == null) delete edits[sku][dateKey(d)];
    else edits[sku][dateKey(d)] = n;
  }
  const entries = [];
  for (let d = todayIndex(); d < ws.future.dates.length; d++) {
    const from = value(sku, d, "plan", true),
      to = value(sku, d, "plan");
    if (
      from !== to ||
      (Object.hasOwn(pending, d) &&
        edits[sku][dateKey(d)] !== state.edits[sku]?.[dateKey(d)])
    )
      entries.push({ date: dateKey(d), from, to });
  }
  const entry = { id: sku, time: fmtDate(), comment, base, entries };
  if (
    commit({
      edits,
      bases: { ...state.bases, [sku]: base },
      log: [entry, ...state.log],
    })
  ) {
    reset();
    render();
    toast("Черновик сохранён в этом браузере");
    return true;
  }
}
function logTable(ids) {
  const rows = state.log
    .filter((l) => !ids || ids.includes(l.id))
    .flatMap((l) =>
      (l.entries.length ? l.entries : [null]).map((e) => [
        l.time,
        items[l.id].label,
        names[l.base],
        e ? e.date : "—",
        fm(e?.from),
        fm(e?.to),
        esc(l.comment),
      ]),
    );
  return rows.length
    ? table(
        [
          "Сохранено",
          "Товар",
          "Основа",
          "Дата плана",
          "Было",
          "Стало",
          "Комментарий",
        ],
        rows,
      )
    : note("Для этой выборки ещё нет сохранённых правок.");
}
function choose(id, fromTree = false) {
  if (!leave()) return;
  if (fromTree) {
    family = items[id].family;
    kind = items[id].kind;
    treeQuery = "";
  }
  if (id != null && !selectIds().includes(id)) {
    scope = "all";
    family = kind = "";
  }
  sku = id;
  reset();
  dialog.close();
  menu = false;
  if (prefs().remember) commit({ last: sku });
  if (
    ![
      "summary",
      "experiments",
      "lab",
      "plan",
      "accuracy",
      "clients",
      "production",
      "supply",
    ].includes(page) ||
    (sku == null && ["clients", "production", "supply"].includes(page))
  )
    go("experiments");
  else render();
}
function pref(changes) {
  if (commit({ prefs: { ...prefs(), ...changes } })) render();
}
function changeLines(next) {
  if (commit({ prefs: { ...prefs(), visible: next } })) {
    visible = next;
    forecastPage();
  }
}
function lines() {
  const sections = [
    ["Фактические данные", facts],
    ["Сравнение с прошлым годом", comparisons],
    [
      "Прогноз заказов",
      models.filter((k) => k !== "previous").concat(["regular"]),
    ],
    ...(future ? [["Правки", ["plan"]]] : []),
  ];
  modal(
    "Линии графика",
    sections
      .map(
        ([title, keys]) =>
          '<div class="lines"><b>' +
          title +
          "</b>" +
          keys
            .map(
              (k) =>
                '<label class="r"><input type="checkbox" data-line="' +
                k +
                '" ' +
                (visible.includes(k) ? "checked" : "") +
                ">" +
                line(
                  names[k],
                  colors[k],
                  models.includes(k) && k !== "previous",
                ) +
                "</label>",
            )
            .join("") +
          "</div>",
      )
      .join("") +
      '<div class="j bar">' +
      cmd("standard", "По умолчанию", "reset", "plain") +
      cmd("close", "Готово", "", "primary") +
      "</div>",
  );
}
function settings() {
  modal(
    "Вид рабочего места",
    '<div class="stack">' + viewSettings() +
      tabs(
        "quiet",
        ["Значки и текст", "Только текст"],
        +prefs().quiet,
        "switch",
      ) +
      cmd(
        "compact",
        prefs().compact ? "Обычная плотность" : "Уплотнить таблицы",
      ) +
      '<a class="link" href="#profile">Все настройки профиля →</a></div>',
  );
}
document.addEventListener("click", (e) => {
  const hit = e.target.closest("[data-tip]");
  if (hit) {
    if (hit.closest("#curves, #labStudio")) return;
    if (e.pointerType === "touch") $("#tooltip").hidden = true;
    day = plotBins[+hit.dataset.tip].g[0];
    forecastPage();
    return;
  }
  const btn = e.target.closest("[data-do]");
  if (!btn) {
    if (menu && e.target.closest("main")) { menu = false; render(); }
    return;
  }
  const [action, arg] = btn.dataset.do.split(":"),
    n = Number(arg);
  switch (action) {
    case "retry": return render();
    case "catalog":
      showTree = !!n;
      render();
      if (showTree) $("#treeQuery").focus();
      return;
    case "treepick": return choose(n, true);
    case "edit": return editPlan(n);
    case "less":
    case "more":
      if (action === "less") $("#amount").stepDown();
      else $("#amount").stepUp();
      $("#amount").oninput();
      return;
    case "menu":
      if (innerWidth <= 940) {
        menu = !menu;
        render();
      } else pref({ collapsed: !prefs().collapsed });
      return;
    case "close":
      dialog.close();
      return;
    case "find":
      search();
      return;
    case "favorites":
      search(true);
      return;
    case "favorite": {
      let favorite = fav(n)
        ? prefs().favorite.filter((x) => x !== n)
        : [...prefs().favorite, n];
      if (scope === "fav" && sku === n && !favorite.includes(n)) scope = "all";
      pref({ favorite });
      if (dialog.open && $("#query")) $("#query").oninput();
      return;
    }
    case "filters":
      filters();
      return;
    case "clear":
    case "apply": {
      const [s, f, k] =
        action === "clear"
          ? ["all", "", ""]
          : ["scope", "family", "kind"].map((id) => $("#" + id).value);
      const ids = selectIds(s, f, k);
      if (!ids.length) return toast("Нет товаров. Измените выборку.");
      if (!leave()) return;
      scope = s;
      family = f;
      kind = k;
      sku = null;
      reset();
      dialog.close();
      break;
    }
    case "group":
      choose(null);
      return;
    case "pick":
      choose(n);
      return;
    case "step": {
      const ids = selectIds();
      if (ids.length)
        choose(
          ids[
            sku == null
              ? n === 1
                ? 0
                : ids.length - 1
              : (ids.indexOf(sku) + ids.length + n) % ids.length
          ],
        );
      return;
    }
    case "forward":
      if (page === "accuracy") {
        go("plan");
        return;
      }
    case "mode":
      if (!leave()) return;
      switchTime(action === "forward" || !!n);
      pane = 0;
      if (sku != null && !selectIds().includes(sku)) sku = null;
      reset();
      break;
    case "grain":
      grain = n;
      break;
    case "weekpick":
      day = n;
      break;
    case "today":
      day = todayIndex();
      anchor = 7;
      grain = 0;
      break;
    case "shift":
      if (future && grain === 0) {
        day = Math.max(0, Math.min(370, Math.floor(day / 7) * 7 + 7 * n));
        anchor = Math.max(7, Math.min(343, Math.floor(day / 7) * 7));
        break;
      }
      day = Math.max(
        0,
        Math.min(
          current().dates.length - 1,
          n < 0 ? bins[0].g[0] - 1 : bins.at(-1).g.at(-1) + 1,
        ),
      );
      break;
    case "pane":
      pane = n;
      break;
    case "hide":
      changeLines(visible.filter((k) => k !== arg));
      return;
    case "lines":
      lines();
      return;
    case "standard":
      changeLines([...defaults.visible]);
      lines();
      return;
    case "layout": {
      const {dark, tableFirst, tree} = layouts[n];
      showTree = tree;
      pref({dark, tableFirst, tree, collapsed: false});
      if (dialog.open) dialog.close();
      return;
    }
    case "settings":
      settings();
      return;
    case "quiet":
      pref({ quiet: !!n });
      if (dialog.open) settings();
      return;
    case "compact":
      pref({ compact: !prefs().compact });
      if (dialog.open) settings();
      return;
    case "undo":
      reset();
      break;
    case "restore":
      for (let b of bins) if (b.g[0] >= todayIndex()) pending[b.g[0]] = null;
      changed = true;
      break;
    case "save":
      save();
      return;
    case "export":
      if (plotSets.length)
        csv([
          ["Выборка", "С", "По", ...sets.map((s) => s.name)],
          ...plotBins.map((b, j) => [
            sku != null ? items[sku].code : [scope, family, kind].join(" "),
            b.s,
            b.e,
            ...plotSets.map((s) => s.values[j]),
          ]),
        ]);
      return;
    default:
      operate(action, arg);
      return;
  }
  render();
});
document.addEventListener("change", (e) => {
  const el = e.target,
    k = el.dataset.line;
  if (el.dataset.pref) {
    if (el.dataset.pref === "tree") showTree = el.checked;
    option(el);
    if (dialog.open) settings();
    return;
  }
  if (el.id === "day") {
    const pos = current().dates.indexOf(el.value);
    if (pos !== -1) {
      day = pos;
      anchor = Math.min(343, Math.max(7, Math.floor(day / 7) * 7));
    }
    forecastPage();
  } else if (el.id === "base") {
    base = el.value;
    changed = true;
    forecastPage();
  } else if (k) {
    changeLines(el.checked ? [...visible, k] : visible.filter((x) => x !== k));
  } else option(el);
});
document.addEventListener("paste", (e) => {
  if (!e.target.matches(".qty")) return;
  const raw = e.clipboardData.getData("text").trim();
  if (!/[\t\n]/.test(raw)) return;
  e.preventDefault();
  const cells = raw.split(/\t|\r?\n/).map((x) => x.trim());
  const start = +e.target.dataset.day;
  if (
    cells.some((x) => !/^\d{1,7}$/.test(x)) ||
    start + cells.length > bins.at(-1).g[0] + 1
  ) {
    toast("Вставьте целые неотрицательные числа в пределах недели");
    return;
  }
  cells.forEach((x, j) => (pending[start + j] = Number(x)));
  changed = true;
  forecastPage();
});
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.id === "treeQuery") {
    treeQuery = el.value;
    catalogTree();
    return;
  }
  if (el.id === "comment") {
    comment = el.value;
    changed = true;
    $("#status").textContent = statusText();
  }
  if (el.dataset.day === undefined) return;
  const d = +el.dataset.day;
  if (!/^\d{0,7}$/.test(el.value)) {
    el.value = value(sku, d, "plan");
    toast("Введите целое число от 0 до 9 999 999");
    return;
  }
  pending[d] = el.value === "" ? null : Number(el.value);
  changed = true;
  $("#chart").innerHTML = chart();
  if ($("#totals")) $("#totals").innerHTML = summaryLine();
  const model = planBasis(),
    plan = series("plan");
  $("#total").textContent = fm(sum(plan.values));
  $("#diff").textContent = sign(sum(plan.values) - sum(model.values));
  all(".delta").forEach((span, pos) => {
    const j = pos + bins.length - all(".delta").length;
    span.textContent = sign(plan.values[j] - model.values[j]);
    all(".qty")[pos].classList.toggle(
      "changed",
      plan.values[j] !== model.values[j],
    );
  });
  $("#status").textContent = statusText();
});
document.addEventListener("focusin", (e) => {
  if (e.target.matches(".qty")) e.target.select();
});
document.addEventListener("focusout", (e) => {
  if (e.target.matches(".qty"))
    e.target.value = value(sku, +e.target.dataset.day, "plan");
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && menu) {
    menu = false;
    render();
  }
  if (
    edition !== "cv" &&
    (e.ctrlKey || e.metaKey) &&
    e.code === "KeyK" &&
    items
  ) {
    e.preventDefault();
    search();
  }
  if (e.target.matches(".qty") && e.key === "Enter") {
    const t = all(".qty");
    (t[t.indexOf(e.target) + 1] || $("#comment")).focus();
  }
});
window.addEventListener("beforeunload", (e) => {
  if (changed) {
    e.preventDefault();
    e.returnValue = true;
  }
});
document.addEventListener("pointermove", (e) => {
  const tip = $("#tooltip");
  if (!tip) return;
  const j = e.target.dataset.tip;
  tip.hidden = j == null;
  if (tip.hidden) return;
  tip.innerHTML =
    "<b>" +
    plotBins[j].caption +
    "</b>" +
    plotSets
      .filter((s) => s.values[j] != null)
      .map((s) => line(s.name + " · " + fm(s.values[j]), s.color, s.dash))
      .join("");
  const point = plotBins[j].g;
  if (page === "plan" && sku != null && point?.length === 1 && point[0] >= todayIndex()) {
    const d = point[0];
    tip.innerHTML += "<br>Правка · " + sign(value(sku,d,"plan") - value(sku,d,base)) + " уп.";
  }
  tip.style.left =
    Math.max(0, Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 15)) +
    "px";
  tip.style.top =
    Math.max(0, Math.min(innerHeight - tip.offsetHeight - 8, e.clientY + 15)) +
    "px";
});
async function start() {
  try {
    read();
    showTree = edition !== "cv" && !!prefs().tree;
    if (edition === "cv") {
      items = [];
      ws = { future: { dates: [] }, past: { dates: [] } };
      window.addEventListener("hashchange", route);
      route();
      return;
    }
    [items, ws] = await Promise.all([
      get("/catalog"),
      get("/workspace?today=" + dateNow()),
    ]);
    if (window.demoGet && (!ws.release || ws.codes?.length !== items.length ||
        items.some((item, i) => item.code !== ws.codes[i]))) {
      throw Error("Версия каталога не совпала с прогнозом. Обнови страницу.");
    }
    visible = prefs().visible;
    day = future ? todayIndex() : 354;
    if (prefs().remember && state.last != null) sku = state.last;
    window.addEventListener("hashchange", route);
    route();
  } catch (err) {
    $("#root").textContent = "Не удалось открыть рабочее место. " + err.message + " ";
    const retry = document.createElement("button");
    retry.className = "b";
    retry.textContent = "Повторить";
    retry.onclick = () => location.reload();
    $("#root").append(retry);
    console.error(err);
  }
}
let resizeFrame;
window.addEventListener("resize", () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    const plot = $(".plot");
    if (plot && plotSets?.length && plot.querySelector("svg")) {
      const label = plot.querySelector("svg").getAttribute("aria-label");
      if ($("#chart")) $("#chart").innerHTML = chart();
      else {
        plot.innerHTML = graph(plotSets, plotBins, ["clients","production"].includes(page) ? todayIndex() - Math.max(7, Math.floor(day/7)*7) : -1);
        plot.querySelector("svg").setAttribute("aria-label", label);
      }
    }
  });
});
start();
