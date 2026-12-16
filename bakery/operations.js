const events = [
  ["Маска", "08:41:06"],
  ["Шапочка", "08:41:08"],
];
const cases = {
  daily: "Прогноз на 14 дней",
  year: "Годовой профиль",
  review: "TOP-100",
  campaign: "Акции",
  rules: "Правила",
  partners: "ABC клиентов",
  dispatch: "Дни поставки",
  batches: "Выпуск и запас",
  climate: "Температура",
  safety: "Сигналы СИЗ",
};
let example = "daily",
  period = 14,
  sortError = false,
  episode = 0;
const customer = [
  "Городские пекарни",
  "Лавка у дома",
  "Утренний кофе",
  "Магазины у парка",
];
const entry = (id, n, label) =>
  "<label>" +
  label +
  '<input type="number" min="0" max="9999999" step="1" required id="' +
  id +
  '" value="' +
  n +
  '"></label>';
const section = (title, body) =>
  '<section class="block"><h2>' + title + "</h2>" + body + "</section>";
function operations() {
  const out = $("#content"),
    p = prefs();
  if (page === "profile") {
    out.innerHTML =
      '<div class="columns">' +
      section(
        "Рабочее место",
        '<div class="stack">' + viewSettings() + '<b>Меню слева</b>' +
          tabs(
            "quiet",
            ["Значки и текст", "Только текст"],
            +p.quiet,
            "switch",
          ) +
          "<label>При открытии сайта " +
          select(
            "start",
            Object.entries(pages)
              .filter(([k]) =>
                edition === "cv"
                  ? ["safety", "events"].includes(k)
                  : k !== "events",
              )
              .map(([k, a]) => [k, a[1]]),
            p.start,
          ) +
          "</label>" +
          [
            ["compact", "Компактные строки таблиц"],
            ["showFav", "Показывать избранное в меню"],
            ["remember", "Запоминать последний товар"],
          ]
            .map(
              ([k, label]) =>
                '<label class="r"><input type="checkbox" data-pref="' +
                k +
                '" ' +
                (p[k] ? "checked" : "") +
                ">" +
                label +
                "</label>",
            )
            .join("") +
          note("Настройки и черновики хранятся только в этом браузере.") +
          "</div>",
      ) +
      section(
        "Избранное · " + p.favorite.length,
        cmd("favorites", "Добавить товар", "plus") +
          p.favorite
            .map(
              (id, j) =>
                '<div class="j item"><span>' +
                items[id].label +
                '</span><div class="r">' +
                (j ? cmd("raise:" + j, "↑", "", "plain", "Выше") : "") +
                cmd("favorite:" + id, "", "close", "plain", "Убрать") +
                "</div></div>",
            )
            .join(""),
      ) +
      "</div>";
    if (edition === "cv") {
      $(".columns section:last-child").remove();
      all("[data-pref]")
        .filter((e) => e.dataset.pref !== "compact")
        .forEach((e) => e.parentNode.remove());
    }
    return;
  }
  if (page === "events") {
    const rows = events.map(([label, time], j) => [
      time,
      label,
      state.decisions[j] || "Ожидает проверки",
      cmd("review:" + j, "Открыть", "eye", "plain link"),
    ]);
    out.innerHTML = section(
      "Журнал смены",
      table(["Время", "Событие", "Решение", "Действия"], rows),
    );
    $("#actions").innerHTML = cmd("journal", "Выгрузить", "exp");
    return;
  }
  if (page === "history") {
    out.innerHTML = section("Сохранённые планы", logTable());
    return;
  }
  if (page === "safety") {
    out.innerHTML =
      '<div class="inspection">' +
      section(
        "Очередь · учебная смена",
        events
          .map(([n, t], j) =>
            cmd(
              "event:" + j,
              "<span>" +
                t +
                " · " +
                n +
                "<br><small>" +
                (state.decisions[j] || "Ожидает проверки") +
                "</small></span>",
              "cam",
              episode === j ? "on" : "",
            ),
          )
          .join("") +
          note(
            "Два учебных события на одном иллюстративном кадре. Видеоаналитика не подключена.",
          ),
      ) +
      section(
        events[episode].join(" · "),
        '<img src="./camera.png" alt="Учебный кадр производственной зоны"><div class="r flex">' +
          ["Подтверждено", "Ложный сигнал", "На проверку"]
            .map((t, j) =>
              cmd("decision:" + j, t, "", j === 0 ? "primary" : ""),
            )
            .join("") +
          "</div>",
      ) +
      "</div>";
    return;
  }
  if (["production", "clients"].includes(page)) {
    const start = Math.max(7, Math.floor(day / 7) * 7),
      dates = ws.future.dates,
      days = Array.from({ length: 7 }, (_, j) => start + j);
    const values = days.map(
        (d) => value(sku, d, "plan") ?? value(sku, d, "actual"),
      ),
      total = sum(values),
      id = sku + "-" + dates[start],
      prod = page === "production";
    const toolbar =
      '<div class="r flex toolbar">' +
      cmd("find", items[sku].label + dd, "search") +
      cmd("step:-1", "", "left", "", "Предыдущий товар") +
      cmd("step:1", "", "right", "", "Следующий товар") +
      select(
        "week",
        Array.from({ length: 52 }, (_, pos) => {
          const j = pos + 1;
          return [
            j,
            date(dates[7 * j]) +
              " – " +
              date(dates[7 * j + 6]) +
              " " +
              dates[7 * j + 6].slice(0, 4),
          ];
        }),
        start / 7,
      ) +
      '<span class="push"></span><a class="link" href="#plan">Открыть план →</a></div>';
    let body, curves, exportRows;
    if (prod) {
      const [initial, size] = state.batches[id] || [10, 12];
      let stock = initial;
      const rows = values.map((n, j) => {
        const prev = stock,
          make = Math.ceil(Math.max(0, n - stock) / size) * size;
        stock += make - n;
        return [date(dates[start + j]), prev, n, make / size, make, stock];
      });
      curves = [
        ["Потребность", values],
        ["Выпуск", rows.map((r) => r[4])],
        ["Остаток", rows.map((r) => r[5])],
      ];
      exportRows = [
        ["Дата", "На начало", "Потребность", "Партий", "Выпуск", "Остаток"],
        ...rows.map((r, j) => [dates[start + j], ...r.slice(1)]),
      ];
      body =
        '<form id="production" class="r flex">' +
        entry("inventory", initial, "Начальный остаток, уп.") +
        entry("batch", size, "В партии, уп.").replace('min="0"', 'min="1"') +
        '<button class="b primary">Рассчитать</button></form>' +
        table(
          ["День", "На начало", "План", "Партий", "Выпуск", "Остаток"],
          rows.map((r) => r.map(fm)),
        ) +
        note(
          "К выпуску за неделю " +
            fm(sum(rows.map((r) => r[4]))) +
            " уп. Производство в день потребности, без ограничений мощности. Остаток задаётся отдельно для каждой недели.",
        );
    } else {
      const weights = state.clients[id] || [40, 30, 20, 10],
        allocation = values.map((n) => {
          let prev = 0,
            w = 0;
          return weights.map((x) => {
            w += x;
            let next = Math.round((w * n) / 100),
              part = next - prev;
            prev = next;
            return part;
          });
        });
      curves = customer.map((c, j) => [c, allocation.map((r) => r[j])]);
      exportRows = [
        ["Клиент", "Доля, %", ...days.map((d) => dates[d]), "Итого"],
        ...curves.map(([name, vol], j) => [name, weights[j], ...vol, sum(vol)]),
      ];
      const rows = customer.map((c, j) => {
        const a = allocation.map((r) => r[j]);
        return [
          c,
          entry("share" + j, weights[j], "")
            .replace("9999999", "100")
            .replace("type=", 'aria-label="' + c + '" type='),
          ...a.map(fm),
          fm(sum(a)),
        ];
      });
      body =
        '<form id="clients">' +
        table(
          ["Клиент", "Доля, %", ...days.map((d) => date(dates[d])), "Итого"],
          [...rows, ["Всего", "100", ...values.map(fm), fm(total)]],
        ) +
        '<div class="j flex bar">' +
        note("Доли на неделю должны давать 100%. Дневные суммы сохраняются.") +
        '<button class="b primary">Распределить</button></div></form>';
    }
    const palette = ["var(--plan)", "var(--orange)", "var(--forecast)", "#a07dbd"];
    const legend = curves
      .map(
        ([name], j) =>
          '<label class="r"><input type="checkbox" checked data-curve="' +
          j +
          '">' +
          line(name, palette[j], j === 1) +
          "</label>",
      )
      .join("");
    $("#actions").innerHTML = cmd("weekExport", "Выгрузить", "exp") +
      (prod ? '<a class="link" href="https://morty00933.github.io/Morty00933/production-planning.html#import" target="_blank" rel="noopener">Импорт CSV в график Ганта ↗</a>' : "");
    $('[data-do="weekExport"]').onclick = () => csv(exportRows);
    out.innerHTML =
      toolbar +
      (start < todayIndex()
        ? note(
            "За закрытые дни взят факт заказов, с сегодняшнего дня — сохранённый план.",
          )
        : "") +
      '<div class="r flex legend">' +
      legend +
      '</div><div class="scroll plot" id="curves"></div><div id="tooltip" hidden></div>' +
      section("План на неделю · " + fm(total) + " уп.", body);
    plotBins = days.map((d) => ({
      label: date(dates[d]),
      caption: date(dates[d]),
    }));
    function draw() {
      plotSets = all("[data-curve]:checked").map((el) => {
        const j = +el.dataset.curve;
        return {
          name: curves[j][0],
          values: curves[j][1],
          color: palette[j],
          dash: j === 1,
        };
      });
      $("#curves").innerHTML = plotSets.length
        ? graph(plotSets, plotBins, days.indexOf(todayIndex()))
        : "";
    }
    all("[data-curve]").forEach((el) => (el.onchange = draw));
    draw();
    out.querySelector("form").oninput = () => {
      const msg = prod
        ? "Нажмите «Рассчитать», чтобы обновить график."
        : "Сумма долей " +
          fm(sum(all("#clients input").map((el) => Number(el.value)))) +
          "%. Для обновления нажмите «Распределить».";
      const hint = out.querySelector(".block .hint");
      hint.textContent = msg;
      $('[data-do="weekExport"]').disabled = true;
    };
    out.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      const values = Array.from(
        e.target.querySelectorAll("input"),
        (el) => el.valueAsNumber,
      );
      if (!prod && sum(values) !== 100)
        return toast("Сумма долей должна быть 100%");
      const k = prod ? "batches" : "clients";
      if (commit({ [k]: { ...state[k], [id]: values } })) {
        render();
        toast("Расчёт обновлён");
      }
    };
    return;
  }
  if (page === "summary") {
    out.innerHTML =
      '<div class="r flex toolbar">' +
      cmd(
        "find",
        sku == null
          ? (kind || family || scope) + " · " + selectIds().length + " SKU"
          : items[sku].label,
        "search",
      ) +
      cmd("filters", "Фильтры", "filter") +
      tabs(
        "period",
        ["14 дней", "52 недели"],
        period === 14 ? 0 : 1,
        "switch",
      ) +
      cmd("sort", sortError ? "По дате" : "По величине ошибки") +
      '</div><div id="report"></div>';
    if (sku == null && scope === "fav") {
      $("#report").innerHTML = note(
        'Для итогов по избранному откройте <a href="#experiments">эксперименты</a>.',
      );
      return;
    }
    loadReport(
      "/view?" +
        new URLSearchParams({
          period,
          scope: sku == null ? scope : "all",
          group: family,
          kind,
          code: items[sku]?.code || "",
        }),
    );
    return;
  }
  const k = page === "rules" ? "rules" : example;
  out.innerHTML =
    '<div class="r flex toolbar">' +
    (page === "rules"
      ? note(
          "Пример для P1001. Решение на более точном уровне заменяет общее правило.",
        )
      : select("case", Object.entries(cases), k)) +
    '</div><div id="report"></div>';
  loadReport("/case/" + k);
}
async function loadReport(path) {
  const box = $("#report");
  box.textContent = "Загрузка…";
  try {
    const r = await get(path);
    if (Array.isArray(r)) {
      box.innerHTML = table(
        r[0],
        r[1].map((row) => row.map(esc)),
      );
      return;
    }
    const m = r.metrics,
      rows = r.dates.map((d, j) => [
        d,
        r.actual[j],
        r.plan[j],
        r.plan[j] - r.actual[j],
        r.promos[j],
      ]);
    if (sortError && page === "summary")
      rows.sort((a, b) => Math.abs(b[3]) - Math.abs(a[3]));
    box.innerHTML =
      '<div class="metrics">' +
      [
        ["Товаров", r.count],
        ["Факт", fm(m.actual)],
        ["Прогноз", fm(m.estimate)],
        ["FA", m.fa == null ? "—" : fm(m.fa) + "%"],
        ["BIAS", m.bias == null ? "—" : sign(m.bias) + "%"],
        ["MAE", fm(m.mae)],
      ]
        .map(
          ([l, x]) => "<div><small>" + l + "</small><h2>" + x + "</h2></div>",
        )
        .join("") +
      "</div>" +
      section(
        r.dates.length === 14
          ? "Регрессия · проверка по дням"
          : "Сезонный профиль · проверка по неделям",
        table(
          [
            "Начало периода",
            "Факт",
            "Прогноз",
            "Отклонение",
            "Товаров на акции",
          ],
          rows.map(([d, a, b, c, p]) => [d, fm(a), fm(b), sign(c), fm(p)]),
        ),
      );
  } catch (e) {
    box.textContent = e.message;
  }
}
function operate(action, arg) {
  const n = +arg;
  switch (action) {
    case "raise": {
      const favorite = [...prefs().favorite];
      favorite.splice(n - 1, 0, ...favorite.splice(n, 1));
      pref({ favorite });
      return;
    }
    case "review":
      episode = n;
      go("safety");
      return;
    case "journal":
      csv([
        ["Время", "Событие", "Решение"],
        ...events.map(([label, time], j) => [
          time,
          label,
          state.decisions[j] || "Ожидает проверки",
        ]),
      ]);
      return;
    case "event":
      episode = n;
      break;
    case "decision":
      if (
        !commit({
          decisions: {
            ...state.decisions,
            [episode]: ["Подтверждено", "Ложный сигнал", null][n],
          },
        })
      )
        return;
      break;
    case "period":
      period = n ? 52 : 14;
      break;
    case "sort":
      sortError = !sortError;
      break;
    default:
      return;
  }
  render();
}
function option(el) {
  if (el.dataset.pref) pref({ [el.dataset.pref]: el.checked });
  if (el.id === "start") pref({ start: el.value });
  if (el.id === "week") {
    day = +el.value * 7;
    render();
  }
  if (el.id === "case") {
    example = el.value;
    render();
  }
}
