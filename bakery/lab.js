let labFuture = false,
  labTarget = "orders",
  labRequest;
const labSelection = new Map();
const labTargets = [
  ["orders", "Ожидаемые заказы"],
  ["sales", "Продажи"],
  ["needs", "Потребность к дате выпуска"],
];
const labPct = (x) =>
  x == null ? "—" : (100 * x).toFixed(1).replace(".", ",") + "%";
const labNumber = (n) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 1 });

async function labPage() {
  labRequest?.abort();
  const request = (labRequest = new AbortController());
  const ids = sku == null ? selectIds() : [sku];
  const group = [
    scope === "top"
      ? "TOP-100"
      : scope === "fav"
      ? "Избранное"
      : "Весь ассортимент",
    family,
    kind,
  ]
    .filter(Boolean)
    .join(" / ");
  const title = sku == null ? group : items[sku].label;
  $("#actions").innerHTML =
    select("labTarget", labTargets, labTarget) +
    select(
      "labWhen",
      [
        ["past", "Проверка на истории"],
        ["future", "Прогноз на год"],
      ],
      labFuture ? "future" : "past"
    );
  $("#labTarget").ariaLabel = "Показатель";
  $("#labWhen").ariaLabel = "Период";
  $("#labWhen").onchange = (e) => {
    labFuture = e.target.value === "future";
    switchTime(labFuture);
    if (sku != null && !selectIds().includes(sku)) sku = null;
    render();
  };
  $("#labTarget").onchange = (e) => {
    labTarget = e.target.value;
    render();
  };
  $("#content").innerHTML =
    '<div class="r flex">' +
    cmd("find", esc(title), "search", "plain") +
    cmd("step:-1", "", "left", "", "Предыдущий товар") +
    cmd("step:1", "", "right", "", "Следующий товар") +
    cmd("filters", "Фильтры", "filter") +
    '</div><div id="labResult" aria-live="polite"></div>';
  const out = $("#labResult");
  if (!ids.length) {
    out.innerHTML = note("В выборке нет товаров. Измените фильтры.");
    return;
  }
  out.innerHTML = note(
    window.demoGet
      ? "Загружаем прогноз для выбранных товаров…"
      : "Рассчитываем модели по 104 неделям истории…"
  );
  try {
    const query = new URLSearchParams({
      today: ws.today,
      when: labFuture ? "future" : "past",
      target: labTarget,
      ids: ids.join(","),
    });
    const data = await loadModels(query, request.signal);
    if (!out.isConnected || request !== labRequest) return;
    showLab(out, data, title);
  } catch (e) {
    if (e.name !== "AbortError" && out.isConnected) {
      out.innerHTML =
        note("Расчёт недоступен. Проверьте соединение и повторите попытку.") +
        '<button id="retryLab">Повторить</button>';
      $("#retryLab").onclick = labPage;
      console.error(e);
    }
  }
}
const labMemory = new Map();
function showLab(out, data, title) {
  modelLab.check(data);
  const target = labTargets.find(([key]) => key === labTarget)[1];
  const rows = data.models,
    ids = sku == null ? selectIds() : [sku];
  const fact = data.panel.actual;
  const order = labTarget === "orders";
  const core = 23;
  const key = labTarget + Number(labFuture);
  if (!labMemory.has(key))
    labMemory.set(key, {
      first: 0,
      end: 52,
      chosen: order ? 36 : 30,
      a: core,
      b: data.cycle ? 30 : 35,
      weight: 50,
      mode: "compare",
      family: "all",
      blend: false,
      baseline: false,
    });
  const st = labMemory.get(key);
  if (!labSelection.has(key)) labSelection.set(key, new Set([core, st.chosen]));
  const checked = labSelection.get(key);
  const menus = [
    ["compare", "Сравнение"],
    ["catalog", "Как считают модели"],
    ["blend", "Свой ансамбль"],
    ...(data.cycle ? [] : [["route", "Автоподбор по SKU"]]),
    ["impact", "Факторы"],
    ...(data.cycle ? [] : [["studio", "Эксперименты"]]),
  ];
  const names = rows.map((r, i) => [i, r.name]);
  const weeks = data.dates.map((s, i) => [
    i,
    date(s, { day: "numeric", month: "short", year: "2-digit" }),
  ]);
  const modelOptions = (id, value) => select(id, names, value);
  const label = (name, input) => "<label>" + name + " " + input + "</label>";
  const buttons = menus
    .map(([k, t]) => '<button data-mode="' + k + '">' + t + "</button>")
    .join("");
  const message = data.cycle
    ? "Потребность к дате выпуска. Продажи перенесены на цикл " +
      unique(data.cycle).join("–") +
      " дн. Остатки и поставки ещё не вычтены."
    : !fact
    ? "Будущий факт неизвестен. Для оценки качества выбери проверку на истории."
    : "Ошибки считаю по каждому товару и неделе до суммирования.";
  out.innerHTML =
    '<div class="lab-tabs" role="group" aria-label="Инструменты Model Lab">' +
    buttons +
    "</div>" +
    '<div id="labStudio" hidden></div><div id="labStandard"><div class="r flex lab-range">' +
    "<strong>" +
    target +
    " · " +
    data.count +
    " SKU</strong><small>Недели с</small>" +
    select("labStart", weeks, st.first) +
    "<small>по</small>" +
    select("labEnd", weeks, st.end - 1) +
    '<button class="b" id="labYear">Весь год</button><span class="push"></span><button class="b" id="labCsv">Выгрузить CSV</button></div>' +
    '<div id="labTools"></div><div id="labKPIs"></div><div class="r flex" id="labLegend"></div>' +
    '<div id="curves" class="scroll plot"></div>' +
    note(message + (data.release ? " Снимок " + esc(data.release) + "." : "")) +
    '<details><summary>По неделям, уп.</summary><div id="labWeekly"></div></details>' +
    '<div id="labDistribution"></div><div id="labRank"></div></div><div id="tooltip" hidden></div>';
  const range = (i, j) =>
    data.dates
      .slice(i, j)
      .map((s) => ({ label: date(s), caption: "Неделя с " + s }));
  const keys = [
    "FA",
    "BIAS",
    "WAPE",
    "MAE, уп.",
    "Покрытие",
    "Ошибка на пиках",
  ];
  const fmt = (n) =>
    n == null ? "—" : (n * 100).toFixed(2).replace(".", ",") + "%";
  const metrics = (m) =>
    m
      ? [
          fmt(m.fa),
          fmt(m.bias),
          fmt(m.wape),
          m.mae.toFixed(2).replace(".", ","),
          fmt(m.coverage),
          fmt(m.peak_error),
        ]
      : keys.map(() => "");
  const opts = (list) =>
    list.forEach(([id, text]) => ($("#" + id).ariaLabel = text));
  opts([
    ["labStart", "Первая неделя"],
    ["labEnd", "Последняя неделя"],
  ]);
  let results, extra, auto, chosenIds;
  function refresh() {
    const { first, end } = st;
    const run = (m) => modelLab.evaluate(fact, m, first, end);
    results = rows.map((r, i) => ({
      name: r.name,
      family: r.family,
      index: i,
      ...run(data.panel.values[i]),
    }));
    extra = [];
    if (!data.cycle && st.baseline)
      extra.push({
        name: "Повтор прошлого года",
        family: "База",
        ...run(data.baseline),
      });
    if (st.blend) {
      const w = st.weight;
      extra.push({
        name:
          "Смесь · " +
          w +
          "% " +
          rows[st.a].name +
          " + " +
          (100 - w) +
          "% " +
          rows[st.b].name,
        family: "Ансамбль",
        ...run(
          modelLab.mix(
            data.panel.values[st.a],
            data.panel.values[st.b],
            w / 100
          )
        ),
      });
    }
    if (auto && st.mode === "route")
      extra.push({ name: "Автоподбор по SKU", family: "Выбор", ...run(auto) });
    const visible = results.filter((r) => checked.has(r.index)).concat(extra);
    const focus =
      extra.at(-1) &&
      ((st.mode === "route" && auto) || (st.mode === "blend" && st.blend))
        ? extra.at(-1)
        : visible.find((r) => r.index === st.chosen) || visible[0];
    const actual = data.actual?.slice(first, end);
    plotBins = range(first, end);
    plotSets = visible.map((r, j) => ({
      ...r,
      color:
        ["var(--plan)", "var(--forecast)", "var(--orange)", "#ad74b4"][j] ||
        "hsl(" + ((j * 137) % 360) + " 53% 44%)",
      dash: r.family === "ML",
    }));
    if (actual)
      plotSets.unshift({ name: "Факт", values: actual, color: "var(--fact)" });
    $("#labLegend").innerHTML = plotSets
      .map((r) => line(esc(r.name), r.color, r.dash))
      .join("");
    $("#curves").innerHTML = plotSets.length
      ? graph(plotSets, plotBins, -1)
      : note("Отметь модели в таблице ниже.");
    $("#curves svg")?.setAttribute("aria-label", target + " по неделям");
    $("#labWeekly").innerHTML = table(
      ["Неделя с", ...plotSets.map((r) => esc(r.name))],
      data.dates
        .slice(first, end)
        .map((s, i) => [s, ...plotSets.map((r) => labNumber(r.values[i]))])
    );
    $("#labCsv").disabled = !plotSets.length;
    const full = fact && first === 0 && end === 52;
    $("#labCsv").onclick = () =>
      csv([
        [
          "Версия расчёта",
          "Выборка",
          "Показатель",
          "Период",
          "Метод",
          "Модель",
          ...(fact ? keys : []),
          "Этап, мс",
          ...(full ? ["FA 1–13", "FA 14–26", "FA 27–39", "FA 40–52"] : []),
          ...data.dates.slice(first, end),
        ],
        ...plotSets.map((r) => [
          data.release || "Локальный расчёт " + ws.today,
          title,
          target,
          labFuture ? "Прогноз на " + ws.today : "История",
          r.family ?? "",
          r.name,
          ...(fact ? metrics(r.metrics) : []),
          data.diagnostics.ms[r.index] ?? "",
          ...(full ? rows[r.index]?.quarters.map(fmt) ?? ["", "", "", ""] : []),
          ...r.values,
        ]),
      ]);
    const stat = (name, value) =>
      "<div><small>" + name + "</small><strong>" + value + "</strong></div>";
    const m = focus?.metrics;
    $("#labKPIs").innerHTML = focus
      ? '<div class="lab-kpis"><div><small>В фокусе · ' +
        (end - first) +
        " нед.</small><b>" +
        esc(focus.name) +
        "</b></div>" +
        stat("Прогноз, уп.", labNumber(sum(focus.values))) +
        (m
          ? stat("Точность FA", fmt(m.fa)) +
            stat("Смещение", fmt(m.bias)) +
            stat("Ошибка на пиках", fmt(m.peak_error))
          : stat(
              "Среднее за неделю",
              labNumber(sum(focus.values) / (end - first))
            )) +
        "</div>"
      : note("Выбери прогноз в таблице.");
    const dist = $("#labDistribution");
    dist.replaceChildren();
    if (m) {
      const total = data.count * (end - first);
      const labels = [
        "Ниже −20%",
        "−20…−5%",
        "В пределах ±5%",
        "+5…+20%",
        "Выше +20%",
        "Лишний прогноз",
        "Оба нули",
      ];
      const worst = focus.byWeek.indexOf(Math.max(...focus.byWeek));
      dist.innerHTML =
        "<details><summary>Распределение ошибок · " +
        esc(focus.name) +
        "</summary>" +
        note(
          "Самая большая сумма абсолютных ошибок за неделю с " +
            data.dates[first + worst] +
            " — " +
            labNumber(focus.byWeek[worst]) +
            " уп. Всего " +
            total +
            " наблюдений."
        ) +
        bars(
          labels.map((label, j) => [
            label,
            focus.bins[j] / total,
            focus.bins[j] + " · " + fmt(focus.bins[j] / total),
          ])
        ) +
        note(
          "Отрицательная ошибка означает недопрогноз. Если факт равен нулю, отдельно считаю лишний прогноз и совпадение нулей."
        ) +
        "</details>";
    }
    ranking();
  }
  function bars(list) {
    return (
      '<div class="lab-bars">' +
      list
        .map(
          ([name, value, text]) =>
            "<div><span>" +
            esc(name) +
            '</span><i><em style="width:' +
            value * 100 +
            '%"></em></i><b>' +
            text +
            "</b></div>"
        )
        .join("") +
      "</div>"
    );
  }
  function ranking() {
    const selected = results
      .filter((r) => st.family === "all" || r.family === st.family)
      .sort((a, b) => (b.metrics?.fa ?? -1) - (a.metrics?.fa ?? -1));
    const top = selected[0];
    const same = !data.cycle && data.panel.values[38].every((r,i) =>
      r.slice(st.first, st.end).every((v,j) => v === data.panel.values[36][i][j+st.first]));
    const qualified = selected.find(r => r.metrics?.fa >= 0.9 &&
      r.metrics.coverage === 1 && Math.abs(r.metrics.bias) <= 0.05);
    const choice = fact ? " Для плана нужны FA от 90%, смещение в пределах ±5% и полное покрытие. " +
      (qualified ? "Первый подходящий вариант — «" + esc(qualified.name) +
        "». Ошибка на пиках " + fmt(qualified.metrics.peak_error) + "." :
        "Подходящего варианта в выборке нет.") : "";
    const compare =
      fact && top.metrics.fa != null
        ? "Лидер по FA на выбранных неделях — " +
          esc(top.name) +
          ". Повтор прошлого года даёт FA " +
          fmt(
            modelLab.evaluate(fact, data.baseline, st.first, st.end).metrics.fa
          ) +
          "."
        : "";
    const ci = data.reference?.comparison;
    const interval =
      ci && st.first === 0 && st.end === 52 && st.family === "all"
        ? " Разница FA с базой для модели «" + esc(data.reference.name) + "», п. п. — " +
          labNumber(100 * ci.delta) +
          " (95% интервал от " +
          labNumber(100 * ci.low) +
          " до " +
          labNumber(100 * ci.high) +
          ")."
        : "";
    const control =
      '<div class="r flex">' +
      select(
        "labFamily",
        [
          ["all", "Все модели"],
          ["Математика", "Математика · 33"],
          ...(data.cycle ? [] : [["ML", "ML · 6"]]),
        ],
        st.family
      ) +
      '<button class="b" id="labAll">Выбрать все</button><button class="b" id="labClear">Снять выбор</button>' +
      (data.cycle
        ? ""
        : '<label><input id="labNaive" type="checkbox" ' +
          (st.baseline ? "checked" : "") +
          "> Прошлый год</label>") +
      "</div>";
    $("#labRank").innerHTML = section(
      "Модели · " + selected.length + " из " + rows.length,
      control +
        (compare
          ? note(
              compare +
                interval +
                choice + " Выбор по тому же периоду описывает прошлое."
            )
          : "") +
        table(
          [
            "На графике · открыть формулу",
            "Метод",
            "Объём, уп.",
            ...(fact ? keys : []),
            "Этап, мс",
            ...(fact ? ["FA 1–13", "FA 14–26", "FA 27–39", "FA 40–52"] : []),
          ],
          [...extra, ...selected].map((r) => {
            const i = r.index;
            return [
              i == null
                ? esc(r.name)
                : '<input type="checkbox" aria-label="На графике · ' +
                  esc(r.name) +
                  '" data-lab="' +
                  i +
                  '" ' +
                  (checked.has(i) ? "checked" : "") +
                  ">" +
                  ' <button class="link" data-info="' +
                  i +
                  '">' +
                  esc(r.name) +
                  "</button>",
              i === 38 && same ? "ML · совпадает с ансамблем" : r.family,
              labNumber(sum(r.values)),
              ...(fact ? metrics(r.metrics) : []),
              i == null
                ? "—"
                : data.diagnostics.ms[i].toFixed(2).replace(".", ","),
              ...(fact
                ? i == null || st.first !== 0 || st.end !== 52
                  ? ["—", "—", "—", "—"]
                  : rows[i].quarters.map(fmt)
                : []),
            ];
          })
        ) +
        note(
          "Время этапа на всём каталоге при расчёте снимка. Первая математическая модель включает подготовку сезонности. Для прямого ML измерены обучение и прогноз после подготовки признаков. Ансамбль и маршрутизация используют готовые прогнозы. Время зависит от оборудования."
        )
    );
    $("#labFamily").ariaLabel = "Семейство моделей";
    $("#labFamily").onchange = (e) => {
      st.family = e.target.value;
      ranking();
    };
    if ($("#labNaive"))
      $("#labNaive").onchange = (e) => {
        st.baseline = e.target.checked;
        refresh();
      };
    $("#labAll").onclick = () => {
      selected.forEach((r) => checked.add(r.index));
      refresh();
    };
    $("#labClear").onclick = () => {
      checked.clear();
      st.blend = st.baseline = false;
      st.mode = "compare";
      draw();
    };
    all("[data-lab]").forEach(
      (el) =>
        (el.onchange = () => {
          const i = +el.dataset.lab;
          if (el.checked) {
            checked.add(i);
            st.chosen = i;
          } else checked.delete(i);
          refresh();
        })
    );
    all("[data-info]").forEach(
      (el) =>
        (el.onclick = () => {
          if (auto) {
            st.first = 0;
            st.end = 52;
          }
          st.chosen = +el.dataset.info;
          checked.add(st.chosen);
          st.mode = "catalog";
          draw();
          out.scrollIntoView({ block: "start" });
        })
    );
  }
  function explain(tools) {
    const i = st.chosen,
      model = rows[i];
    checked.add(i);
    const card = modelCard(i, labTarget, data.weight);
    const kind = model.name.split(" · ")[0],
      importance = data.diagnostics[kind];
    const total = importance && sum(importance);
    const method = {
      CatBoost: "PredictionValuesChange",
      LightGBM: "суммарный выигрыш от разделений",
      Ridge: "модуль коэффициента × стандартное отклонение признака",
    };
    tools.innerHTML =
      '<div class="lab-explain"><div>' +
      modelOptions("labModel", i) +
      "<h3>" +
      esc(card[0]) +
      "</h3>" +
      "<p>" +
      esc(card[1]) +
      "</p>" +
      note(
        model.family === "ML"
          ? "Обучение на 104 неделях. Горизонт 52 недели."
          : "В истории заменяю акционные дни медианой того же дня недели. Сезон оцениваю по двум годам."
      ) +
      (data.cycle
        ? note("После расчёта продаж сдвигаю спрос на цикл каждого товара.")
        : "") +
      "</div>" +
      (importance
        ? "<div><b>Важность признаков · " +
          kind +
          "</b>" +
          (total
            ? bars(
                importance
                  .map((v, j) => [featureNames[j], v / total, fmt(v / total)])
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 6)
              ) +
              note(
                "Шесть из 15 признаков. Метод — " +
                  method[kind] +
                  ". Доли нормированы по всем признакам модели на всём ассортименте. Это не вклад в конкретную неделю."
              )
            : note("У модели нет ненулевых важностей.")) +
          "</div>"
        : "") +
      "</div>";
    $("#labModel").ariaLabel = "Модель для разбора";
    $("#labModel").onchange = (e) => {
      st.chosen = +e.target.value;
      checked.add(st.chosen);
      draw();
    };
  }
  function blender(tools) {
    tools.innerHTML =
      '<div class="lab-mix">' +
      label("Первая модель", modelOptions("mixA", st.a)) +
      label("Вторая модель", modelOptions("mixB", st.b)) +
      '<label>Вес первой модели <output id="mixWeights"></output><input type="range" min="0" max="100" step="1" value="' +
      st.weight +
      '" id="mixWeight"></label>' +
      '<button class="b" id="mixApply">' +
      (st.blend ? "Убрать смесь" : "Добавить на график") +
      "</button></div>" +
      note(
        "Смешиваю прогнозы каждого товара до расчёта ошибок. Веса, подобранные по показанному факту, требуют проверки на новом периоде."
      );
    const updateWeight = () => {
      $("#mixWeights").textContent =
        st.weight + "% · вторая " + (100 - st.weight) + "%";
    };
    updateWeight();
    for (const k of ["a", "b"])
      $("#mix" + k.toUpperCase()).onchange = (e) => {
        const other = k === "a" ? "b" : "a";
        if (st[other] === +e.target.value) st[other] = st[k];
        st[k] = +e.target.value;
        draw();
      };
    $("#mixWeight").oninput = (e) => {
      st.weight = +e.target.value;
      updateWeight();
      if (st.blend) refresh();
    };
    $("#mixApply").onclick = () => {
      st.blend = !st.blend;
      draw();
    };
  }
  function routing(tools) {
    if (!fact && !data.assignment) {
      tools.innerHTML = note(
        "Для выбора модели ещё нет полного закрытого года. Проверь правило на истории."
      );
      return;
    }
    const split = fact ? st.split ?? 26 : 0;
    chosenIds = fact
      ? modelLab.fit(fact, data.panel.values, split)
      : data.assignment;
    auto = chosenIds.map((index, i) => data.panel.values[index][i]);
    st.first = split;
    st.end = 52;
    const counts = new Map();
    for (const i of chosenIds) counts.set(i, (counts.get(i) || 0) + 1);
    const lines = ids.map((id, i) => [
      items[id].code,
      items[id].label,
      rows[chosenIds[i]].name,
      fact
        ? fmt(modelLab.evaluate([fact[i]], [auto[i]], split, 52).metrics.fa)
        : labNumber(sum(auto[i])),
    ]);
    const columns = [
      "Код",
      "Товар",
      "Модель",
      fact ? "FA на проверке" : "Прогноз, уп.",
    ];
    tools.innerHTML =
      '<div class="r flex">' +
      (fact
        ? label(
            "Выбор по первым",
            select(
              "routeSplit",
              [
                [13, "13 неделям"],
                [26, "26 неделям"],
                [39, "39 неделям"],
              ],
              split
            )
          ) +
          "<strong>Проверка · недели " +
          (split + 1) +
          "–52</strong>"
        : "<strong>Выбор по закрытому году · прогноз на 52 недели</strong>") +
      '<button class="b" id="routeDownload">Выбор по SKU · CSV</button></div>' +
      note(
        "Для каждого SKU выбираю одну из " +
          rows.length +
          " моделей с наименьшей суммой абсолютных ошибок. При равенстве беру первую по каталогу. " +
          (fact
            ? "График и метрики ниже показывают только оставшиеся недели. Обучение фиксировано на исходном срезе."
            : "Оценка за 30.12.2024–28.12.2025. Для прогноза беру результаты тех же методов на новом срезе.")
      ) +
      "<details><summary>Назначения · моделей " +
      counts.size +
      " · SKU " +
      ids.length +
      "</summary>" +
      table(
        columns,
        lines.map((row) => row.map(esc))
      ) +
      "</details>";
    if (fact)
      $("#routeSplit").onchange = (e) => {
        st.split = +e.target.value;
        draw();
      };
    $("#routeDownload").onclick = () =>
      csv([
        [...columns, "С", "По", ...data.dates.slice(split)],
        ...lines.map((r, i) => [
          ...r,
          data.dates[split],
          data.end,
          ...auto[i].slice(split),
        ]),
      ]);
  }
  function draw() {
    const tools = $("#labTools");
    auto = null;
    all("[data-mode]").forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.mode === st.mode)
    );
    const studio = $("#labStudio");
    studio.hidden = st.mode !== "studio";
    $("#labStandard").hidden = !studio.hidden;
    studio.replaceChildren();
    if (!studio.hidden) {
      plotSets = [];
      openStudio(studio, data, ids, labTarget, labFuture, labRequest.signal);
      return;
    }
    tools.replaceChildren();
    tools.hidden = st.mode === "compare";
    if (st.mode === "catalog") explain(tools);
    if (st.mode === "blend") blender(tools);
    if (st.mode === "route") routing(tools);
    if (st.mode === "impact") {
      const trend = rows[order ? 16 : 14];
      const prev = data.previous.reduce(
        (s, row) => row.map((v, i) => s[i] + v),
        Array(52).fill(0)
      );
      tools.innerHTML = '<div id="impact"></div><div id="labTrend"></div>';
      impact(data);
      const week = $("#impactWeek");
      const prevChange = week.onchange;
      const change = () => {
        prevChange();
        const i = +week.value;
        $("#labTrend").innerHTML = note(
          "Отдельная модель «Прошлый год · тренд» за эту неделю. Без акций год назад — " +
            labNumber(prev[i]) +
            " уп. После поправки за 13 недель — " +
            labNumber(trend.values[i]) +
            " уп. Изменение " +
            sign(trend.values[i] - prev[i]) +
            " уп. К календарному прогнозу эта разница не прибавляется."
        );
      };
      week.onchange = change;
      for (const option of week.options)
        option.disabled = +option.value < st.first || +option.value >= st.end;
      week.value = st.first;
      change();
    }
    $("#labStart").value = st.first;
    $("#labEnd").value = st.end - 1;
    for (const id of ["labStart", "labEnd", "labYear"])
      $("#" + id).disabled = !!auto;
    refresh();
  }
  all("[data-mode]").forEach(
    (btn) =>
      (btn.onclick = () => {
        if (st.mode === "route" && auto) {
          st.first = 0;
          st.end = 52;
        }
        st.mode = btn.dataset.mode;
        draw();
      })
  );
  $("#labStart").onchange = (e) => {
    st.first = +e.target.value;
    st.end = Math.max(st.end, st.first + 1);
    draw();
  };
  $("#labEnd").onchange = (e) => {
    st.end = +e.target.value + 1;
    st.first = Math.min(st.first, st.end - 1);
    draw();
  };
  $("#labYear").onclick = () => {
    st.first = 0;
    st.end = 52;
    draw();
  };
  draw();
}
