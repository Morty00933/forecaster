// Сценарий работает на одном SKU и не изменяет опубликованный план.
const labExperiment = (() => {
  function scenario(regular, promo, cfg) {
    const { first, end, price, elasticity, shops, season, uplift, shift } = cfg;
    if (
      ![first, end, shift].every(Number.isInteger) ||
      first < 0 ||
      first >= end ||
      end > regular.length ||
      promo.length !== regular.length ||
      Math.abs(shift) > 12 ||
      ![price, elasticity, shops, season, uplift].every(Number.isFinite) ||
      price <= 0 ||
      shops < 0 ||
      season < 0 ||
      uplift < 0
    )
      throw RangeError("Проверь параметры сценария");
    const scale =
      ((((price / 100) ** -elasticity * shops) / 100) * season) / 100;
    return regular.map((value, i) => {
      if (
        i < first ||
        i >= end ||
        (shift === 0 && scale === 1 && uplift === 100)
      )
        return promo[i];
      const j = i - shift;
      const ratio =
        j >= first && j < end && regular[j] > 0 ? promo[j] / regular[j] : 1;
      return Math.max(0, value * scale * (1 + ((ratio - 1) * uplift) / 100));
    });
  }
  function losses(plan, observed, { margin, storage, cost, waste }) {
    let missed = 0,
      stock = 0,
      written = 0,
      carry = 0;
    plan.forEach((v, i) => {
      const balance = carry + v - observed[i];
      missed += Math.max(0, -balance);
      written += (Math.max(0, balance) * waste) / 100;
      carry = Math.max(0, balance) * (1 - waste / 100);
      stock += carry;
    });
    return [
      missed,
      written,
      carry,
      missed * margin + stock * storage + written * cost,
    ];
  }
  function band(errors, predicted) {
    if (!errors.length) return null;
    const sorted = errors.map(Math.abs).sort((a, b) => a - b);
    const width = sorted[Math.ceil(0.9 * sorted.length) - 1];
    return [Math.max(0, predicted - width), predicted + width];
  }
  function reconcile(vector, expected) {
    if (
      !Array.isArray(vector) ||
      vector.length !== 16 ||
      !vector.every(Number.isFinite) ||
      !Number.isFinite(expected) ||
      Math.abs(
        Math.max(
          0,
          vector.reduce((a, b) => a + b, 0)
        ) - expected
      ) > 1e-6
    )
      throw Error("Расчёт и объяснение относятся к разным прогнозам");
  }
  function localLevel(training, windowSize, strategy) {
    if (
      ![4, 8, 13, 26].includes(windowSize) ||
      !["mean", "median"].includes(strategy) ||
      training.length !== 4
    )
      throw Error("Проверь окно расчёта");
    return training.flatMap((values) => {
      if (
        values.length !== 26 ||
        !values.every((v) => Number.isFinite(v) && v >= 0)
      )
        throw Error("Неполная история");
      const sample = values.slice(-windowSize).sort((a, b) => a - b);
      const level =
        strategy === "mean"
          ? sample.reduce((a, b) => a + b, 0) / windowSize
          : (sample[Math.floor((windowSize - 1) / 2)] +
              sample[Math.floor(windowSize / 2)]) /
            2;
      return Array(13).fill(level);
    });
  }
  const signed = (v, format) =>
    Math.abs(v) < 0.05 ? "0" : (v > 0 ? "+" : "") + format(v);
  return { scenario, losses, band, reconcile, localLevel, signed };
})();

function openStudio(root, data, ids, target, future, signal) {
  const area = document.createElement("section");
  root.replaceChildren(area);
  const title = future ? "Годовой прогноз" : "Проверка на истории";
  const controls = (id, text, options, value) =>
    "<label>" +
    text +
    select(id, options, value).replace(
      'aria-label="' + id + '"',
      'aria-label="' + text + '"'
    ) +
    "</label>";
  const list = data.models.map((r, i) => [i, r.name]);
  const weeks = data.dates.map((s, i) => [
    i,
    date(s, { day: "numeric", month: "short", year: "2-digit" }),
  ]);
  const mode = [
    ["what", "Сценарий и затраты"],
    ["shap", "Вклад признаков · SHAP"],
  ];
  if (!future) mode.push(["rolling", "Пересчёт и мониторинг"]);
  area.innerHTML =
    '<div class="ex-head">' +
    controls("exMode", "Исследование", mode, "what") +
    controls(
      "exItem",
      ids.length > 1 ? "Один товар из выборки" : "Товар",
      ids.map((id) => [id, items[id].label]),
      ids[0]
    ) +
    "<span>" +
    title +
    '</span></div><div id="exBody"></div>';
  const body = $("#exBody");
  const sign = (v) => labExperiment.signed(v, labNumber);
  const stats = (pairs) =>
    '<div class="ex-stats">' +
    pairs
      .map(
        ([label, value]) =>
          "<div><small>" +
          label +
          "</small><strong>" +
          value +
          "</strong></div>"
      )
      .join("") +
    "</div>";
  const plot = (s, first = 0) => {
    plotSets = s;
    plotBins = weeks
      .slice(first, first + s[0].values.length)
      .map(([, label]) => ({ label, caption: label }));
    return (
      '<div class="r flex">' +
      s.map((v) => line(v.name, v.color)).join("") +
      "</div>" +
      '<div class="plot">' +
      graph(s, plotBins, -1).replace("График заказов", "Прогноз и сценарии") +
      "</div>"
    );
  };
  const field = (name, text, value, min, max, step = 1) =>
    "<label>" +
    text +
    '<input required type="number" name="' +
    name +
    '" value="' +
    value +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '"></label>';
  const download = (rows) => {
    $("#exCSV").onclick = () => csv(rows);
  };
  const dl =
    '<button class="b" id="exCSV" type="button">Скачать расчёт</button>';
  const read = (form) =>
    Object.fromEntries(
      Array.from(form.querySelectorAll("input")).map((el) => [
        el.name,
        el.valueAsNumber,
      ])
    );
  const valid = (form) => {
    if (!form.reportValidity()) return false;
    if (+$("#exEnd").value < +$("#exFirst").value) {
      $("#exError").textContent = "Последняя неделя раньше первой.";
      return false;
    }
    $("#exError").textContent = "";
    return true;
  };
  let index,
    id,
    revision = 0,
    detail;
  function what() {
    const base = data.panel.values[23][index];
    const regular = data.panel.values[target === "orders" ? 15 : 7][index];
    const current = data.panel.actual?.[index];
    const storageKey =
      "crumb.sandbox.v1." + target + "." + id + "." + data.dates[0];
    const saved = () => {
      try {
        const rows = JSON.parse(localStorage.getItem(storageKey) || "[]");
        return Array.isArray(rows) ? rows.slice(0, 8) : [];
      } catch {
        return [];
      }
    };
    body.innerHTML =
      '<form id="exForm"><div class="ex-fields">' +
      controls("exFirst", "С недели", weeks, 0) +
      controls("exEnd", "По неделю", weeks, 12) +
      field("price", "Цена, % от текущей", 100, 25, 300) +
      field("elasticity", "Эластичность", 1, 0, 4, 0.1) +
      field("shops", "Число точек, %", 100, 0, 300) +
      field("season", "Сезон, % от базы", 100, 0, 300) +
      field("uplift", "Эффект акций, %", 100, 0, 300) +
      field("shift", "Сдвиг акций, нед.", 0, -12, 12) +
      "</div>" +
      note(
        "100% сохраняет исходный уровень. Цена 110% означает рост на 10%. При эластичности 1 объём делится на 1,1. Сдвиг переносит относительный эффект только внутри периода, без зацикливания."
      ) +
      '<details><summary>Экономика одной упаковки · ₽</summary><div class="ex-fields">' +
      field("margin", "Потеря при нехватке", 45, 0, 100000, 0.01) +
      field("cost", "Цена списания", 60, 0, 100000, 0.01) +
      field("storage", "Хранение за неделю", 2, 0, 100000, 0.01) +
      field("waste", "Списание излишка, %", 30, 0, 100) +
      "</div>" +
      note(
        "План поступает в начале недели, начальный запас нулевой. После покрытия потребности списываем долю излишка. На остаток начисляем хранение и переносим его вперёд. Тарифы заданы вручную и не меняются с ценой."
      ) +
      "</details>" +
      '<div class="r flex"><button class="b" type="submit">Рассчитать</button><button type="button" class="b" id="exSave">Сохранить</button><button class="b" type="reset">Сбросить</button><span id="exError" role="status"></span></div></form>' +
      '<div id="exSaved"></div><div id="exReport"></div>';
    const form = $("#exForm");
    const report = $("#exReport");
    function run() {
      if (!valid(form)) return;
      const cfg = {
        ...read(form),
        first: +$("#exFirst").value,
        end: +$("#exEnd").value + 1,
      };
      const { first, end } = cfg;
      const result = labExperiment.scenario(regular, base, cfg);
      const slice = (arr) => arr.slice(first, end),
        primary = slice(base),
        changed = slice(result);
      const demand = current ? slice(current) : changed;
      const plans = [
        primary,
        changed,
        changed.map((v) => v * 0.9),
        changed.map((v) => v * 1.1),
      ];
      const money = plans.map((p) => labExperiment.losses(p, demand, cfg));
      const rows = money.map((r, i) => [
        ["Исходный план", "Сценарий", "Объём −10%", "Объём +10%"][i],
        ...r.map(labNumber),
      ]);
      const hdr = [
        "Вариант",
        "Нехватка, уп.",
        "Списано, уп.",
        "Конечный запас, уп.",
        "Потери, ₽",
      ];
      const lines = [
        {
          name: "Календарная модель",
          values: primary,
          color: "var(--forecast)",
        },
        { name: "Сценарий", values: changed, color: "var(--orange)" },
      ];
      if (current)
        lines.unshift({ name: "Факт", values: demand, color: "var(--fact)" });
      const detailRows = changed.map((v, i) => [
        data.dates[i + first],
        primary[i],
        v,
        demand[i],
        plans[2][i],
        plans[3][i],
      ]);
      const columns = [
        "Неделя",
        "Исходный",
        "Сценарий",
        current ? "Факт" : "Условная потребность",
        "−10%",
        "+10%",
      ];
      report.innerHTML =
        stats([
          ["Исходный объём", labNumber(sum(primary))],
          ["Сценарий, уп.", labNumber(sum(changed))],
          ["Разница, уп.", sign(sum(changed) - sum(primary))],
          ["Изменение потерь, ₽", sign(money[1][3] - money[0][3])],
        ]) +
        plot(lines, first) +
        table(hdr, rows) +
        note(
          current
            ? "Проверка плана на том же факте. Сценарные коэффициенты не доказывают влияние цены или промо."
            : "Условный расчёт. Потребность принята равной сценарию. Реальные потери неизвестны."
        ) +
        note(
          "Основа — " +
            esc(data.models[23].name) +
            ". Единицы — упаковки. Это симуляция обеспечения объёма без ограничений поставок. Текущий план не меняется."
        ) +
        "<details><summary>Объёмы по неделям</summary>" +
        table(
          columns,
          detailRows.map(([d, ...r]) => [d, ...r.map(labNumber)])
        ) +
        "</details>" +
        dl;
      download([
        ["Товар", items[id].code, target],
        Object.keys(cfg),
        Object.values(cfg),
        hdr,
        ...money.map((r, i) => [rows[i][0], ...r]),
        columns,
        ...detailRows,
      ]);
      return cfg;
    }
    function history() {
      const arr = saved();
      const host = $("#exSaved");
      host.innerHTML = arr.length
        ? "<details><summary>Сохранённые варианты · " +
          arr.length +
          "</summary>" +
          arr
            .map(
              (r, i) =>
                '<div class="r flex"><button class="b" type="button" data-load="' +
                i +
                '">' +
                esc(String(r.caption)) +
                '</button><button class="b" type="button" data-remove="' +
                i +
                '">Удалить</button></div>'
            )
            .join("") +
          "</details>"
        : "";
      host.onclick = (e) => {
        const { load, remove } = e.target.dataset;
        if (remove != null) {
          arr.splice(+remove, 1);
          persist(arr);
          return;
        }
        if (load == null) return;
        const cfg = arr[+load].cfg;
        for (const el of form.querySelectorAll("input"))
          el.value = cfg[el.name];
        $("#exFirst").value = cfg.first;
        $("#exEnd").value = cfg.end - 1;
        run();
      };
    }
    function persist(arr) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(arr.slice(0, 8)));
        history();
        $("#exError").textContent = "Список обновлён на этом устройстве.";
      } catch {
        $("#exError").textContent = "Хранилище браузера недоступно.";
      }
    }
    form.oninput = () => {
      report.replaceChildren();
      $("#exError").textContent = "Параметры изменены. Пересчитай сценарий.";
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      run();
    };
    form.onreset = () => queueMicrotask(run);
    $("#exSave").onclick = () => {
      const cfg = run();
      if (cfg)
        persist([
          {
            caption:
              fmtDate() +
              " · цена " +
              cfg.price +
              "% · " +
              (cfg.first + 1) +
              "–" +
              cfg.end +
              " нед.",
            cfg,
          },
          ...saved(),
        ]);
    };
    history();
    run();
  }
  function explain(x) {
    body.innerHTML =
      '<div class="ex-head">' +
      controls(
        "exTree",
        "Деревья",
        [
          [35, "LightGBM"],
          [33, "CatBoost"],
        ],
        35
      ) +
      controls("exWeek", "Неделя", weeks, 0) +
      dl +
      '</div><div id="exParts"></div>';
    function show() {
      const i = +$("#exTree").value,
        j = +$("#exWeek").value;
      const vector = x.shap[i === 35 ? "LightGBM" : "CatBoost"][j];
      const v = data.panel.values[i][index][j];
      labExperiment.reconcile(vector, v);
      const entries = featureNames
        .map((name, k) => [name, vector[k]])
        .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      const max = Math.max(1, ...entries.map((r) => Math.abs(r[1])));
      const correction = Math.max(0, -sum(vector));
      $("#exParts").innerHTML =
        stats([
          ["База модели", labNumber(vector[15])],
          ["Вклад признаков", sign(sum(vector.slice(0, 15)))],
          ["Ограничение снизу", sign(correction)],
          ["Прогноз, уп.", labNumber(v)],
        ]) +
        '<div class="ex-shap">' +
        entries
          .map(
            ([key, n]) =>
              "<div><span>" +
              key +
              '</span><i><em style="width:' +
              (Math.abs(n) * 50) / max +
              "%;" +
              (n < 0 ? "right:50%;background:var(--orange)" : "left:50%") +
              '"></em></i><b>' +
              sign(n) +
              "</b></div>"
          )
          .join("") +
        "</div>" +
        note(
          "Вклад в упаковках относительно базового уровня модели. Сумма до округления совпадает с прогнозом. Отдельный вклад не означает причинной связи."
        );
      download([
        [items[id].code, data.dates[j], data.models[i].name],
        ["Базовый прогноз", vector[15]],
        ...entries,
        ["Ограничение", correction],
        ["Прогноз", v],
      ]);
    }
    $("#exTree").onchange = $("#exWeek").onchange = show;
    show();
  }
  function rolling(x) {
    body.innerHTML =
      '<div class="ex-head">' +
      controls(
        "exModel",
        "Модель",
        [[40, "Своя модель · окно истории"], ...list],
        35
      ) +
      controls(
        "exCut",
        "Срезы",
        [
          [0, "Все четыре"],
          [1, "Со второго"],
          [2, "С третьего"],
          [3, "Только последний"],
        ],
        0
      ) +
      dl +
      '</div><div id="exCustom" hidden><div class="ex-head">' +
      controls(
        "exWindow",
        "Недель до среза",
        [4, 8, 13, 26].map((n) => [n, String(n)]),
        13
      ) +
      controls(
        "exStrategy",
        "Базовый уровень",
        [
          ["mean", "Среднее"],
          ["median", "Медиана"],
        ],
        "mean"
      ) +
      '</div></div><div id="exRuns"></div>';
    function run() {
      const k = +$("#exModel").value,
        from = +$("#exCut").value;
      const custom = k === 40,
        windowSize = +$("#exWindow").value,
        strategy = $("#exStrategy").value;
      $("#exCustom").hidden = !custom;
      const predicted = custom
          ? labExperiment.localLevel(x.training, windowSize, strategy)
          : x.folds.flatMap((m) => m[k]),
        prior = x.folds.flatMap((m) => m[39]),
        frozen = custom
          ? Array(52).fill(predicted[0])
          : data.panel.values[k][index];
      if (
        ![x.actual, predicted, prior, frozen].every(
          (series) => series.length === 52 && series.every(Number.isFinite)
        )
      )
        throw Error("Неполный срез");
      const score = (m, a, b) =>
        modelLab.evaluate([x.actual], [m], a, b).metrics;
      const hdr = [
        "С недели",
        "FA заново",
        "FA без обновления",
        "FA год назад",
        "BIAS",
        "Сдвиг объёма",
        "Этап, мс",
        "Контроль",
      ];
      const rows = [],
        history = [];
      const errors = [];
      for (let q = 0; q < 4; q++) {
        const a = q * 13,
          b = a + 13,
          m = score(predicted, a, b),
          [old, now] = x.volume[q];
        const drift = old ? now / old - 1 : null;
        const flags = [];
        if (m.fa == null) flags.push("Нет объёма");
        else if (m.fa < 0.9) flags.push("FA < 90%");
        if (Math.abs(m.bias) > 0.05) flags.push("Смещение");
        if (drift != null && Math.abs(drift) > 0.2) flags.push("Сдвиг > 20%");
        if (q >= from)
          rows.push([
            data.dates[a],
            labPct(m.fa),
            labPct(score(frozen, a, b).fa),
            labPct(score(prior, a, b).fa),
            labPct(m.bias),
            labPct(drift),
            custom ? "—" : labNumber(x.ms[q][k]),
            flags.join(" · ") || "В норме",
          ]);
        for (let i = a; i < b; i++) {
          const band = labExperiment.band(errors, predicted[i]);
          if (q >= from)
            history.push([
              data.dates[i],
              x.actual[i],
              predicted[i],
              frozen[i],
              prior[i],
              ...(band || [null, null]),
            ]);
        }
        errors.push(
          ...predicted.slice(a, b).map((v, j) => v - x.actual[a + j])
        );
      }
      const start = from * 13;
      const cols = [
        "Неделя",
        "Факт",
        "Заново",
        "Без обновления",
        "Год назад",
        "Низ",
        "Верх",
      ];
      $("#exRuns").innerHTML =
        stats([
          ["FA с обновлением", labPct(score(predicted, start, 52).fa)],
          ["FA на год", labPct(score(frozen, start, 52).fa)],
          ["BIAS с обновлением", labPct(score(predicted, start, 52).bias)],
          ["Недель", 52 - start],
        ]) +
        table(hdr, rows) +
        note(
          (custom
            ? "Каждые 13 недель базовый уровень пересчитывается по выбранному окну. Без обновления на весь год остаётся уровень первого среза. Время браузерного расчёта по одному товару не сравнивается с серверным."
            : "Каждые 13 недель модель заново получает предыдущие 104 недели.") +
            " Для сравнения сохранены исходный прогноз и повтор прошлого года. Сдвиг объёма — изменение суммы между двумя последними 13-недельными окнами обучения. Он может отражать сезонность."
        ) +
        plot(
          [
            {
              name: "Факт",
              values: x.actual.slice(start),
              color: "var(--fact)",
            },
            {
              name: "С обновлением",
              values: predicted.slice(start),
              color: "var(--forecast)",
            },
            {
              name: "Без обновления",
              values: frozen.slice(start),
              color: "var(--orange)",
            },
          ],
          start
        ) +
        "<details><summary>Недельный прогноз и диапазон ошибки</summary>" +
        note(
          "Радиус равен 90-му процентилю абсолютной ошибки прошлых завершённых срезов. Для первого среза истории нет. Вероятность попадания не гарантирована."
        ) +
        table(
          cols,
          history.map((r) =>
            r.map((v, i) => (i === 0 ? v : v == null ? "—" : labNumber(v)))
          )
        ) +
        "</details>" +
        note(
          "Замеры этапа по всему каталогу при подготовке данных. Матрица прогнозов одного среза занимает " +
            labNumber(x.matrixBytes / 1048576) +
            " МиБ без учёта памяти обучения."
        );
      download([
        [
          items[id].code,
          custom
            ? strategy + " · " + windowSize + " нед."
            : data.models[k].name,
        ],
        hdr,
        ...rows,
        cols,
        ...history,
      ]);
    }
    $("#exModel").onchange =
      $("#exCut").onchange =
      $("#exWindow").onchange =
      $("#exStrategy").onchange =
        run;
    run();
  }
  async function load() {
    const token = ++revision;
    plotSets = [];
    id = +$("#exItem").value;
    index = ids.indexOf(id);
    const action = $("#exMode").value;
    if (action === "what") {
      what();
      return;
    }
    body.innerHTML = note("Загружаем расчёт…");
    try {
      const when = future ? "future" : "past";
      const x =
        detail?.id === id
          ? detail
          : window.demoGet
          ? await packed("ex-" + when + "-" + target + "-" + id, signal)
          : await get(
              "/experiment?" +
                new URLSearchParams({ when, target, id, today: ws.today })
            );
      if (!area.isConnected || token !== revision) return;
      if (x.id !== id || x.target !== target || x.start !== data.dates[0] ||
          (window.demoGet && x.release !== data.release))
        throw Error("Срезы не совпадают");
      detail = x;
      if (action === "rolling") rolling(x);
      else explain(x);
    } catch (err) {
      if (area.isConnected && token === revision) {
        body.innerHTML =
          note("Нет согласованных данных для расчёта.") +
          '<button class="b" id="exRetry">Повторить</button>';
        detail = null;
        $("#exRetry").onclick = load;
      }
    }
  }
  $("#exMode").onchange = $("#exItem").onchange = load;
  load();
}
