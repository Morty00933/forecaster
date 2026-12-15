let labFuture = false,
  labTarget = "orders",
  labRequest;
const labSelection = new Map();
const labTargets = [
  ["orders", "Заказы"],
  ["sales", "Продажи"],
  ["needs", "Валовая потребность"],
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
      labFuture ? "future" : "past",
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
  out.innerHTML = note(window.demoGet ? "Загружаем прогноз для выбранных товаров…" : "Рассчитываем модели по 104 неделям истории…");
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
function showLab(out, data, title) {
  const rows = data.models;
  const target = labTargets.find(([key]) => key === labTarget)[1];
  const sorted = [...rows].sort(
    (a, b) => (b.metrics?.fa ?? -1) - (a.metrics?.fa ?? -1),
  );
  if (!labSelection.has(labTarget))
    labSelection.set(
      labTarget,
      new Set(
        [
          sorted.find((r) => r.name === (labTarget === "orders" ? "События · дни недели" : "Дни недели · план акций")),
          sorted.find((r) => r.family === "ML") ?? sorted[1],
        ].map((r) => r.name),
      ),
    );
  const checked = labSelection.get(labTarget);
  const ref = data.reference,
    ci = ref?.comparison;
  const message = data.cycle
    ? "Спрос перенесён на срок изготовления (" +
      unique(data.cycle).join("–") +
      " дн.). Запасы и поставки не вычтены. С фактом заказов не сравнивается."
    : labFuture
      ? "Будущего факта нет. Оценки доступны в проверке на истории."
      : "Ошибки считаются по товарам и неделям до суммирования. В таблице модели упорядочены по FA.";
  const fields = [
    "FA",
    "BIAS",
    "WAPE",
    "MAE, уп.",
    "Покрытие",
    "Ошибка на пиках",
    "FA 1–13",
    "FA 14–26",
    "FA 27–39",
    "FA 40–52",
  ];
  const summary = ci
    ? note(
        "FA прошлого года как прогноза — " +
          labPct(ref.metrics.fa) +
          ". Лидер на этой выборке — " +
          esc(ref.name) +
          ". Разница FA, п. п. — " +
          labNumber(100 * ci.delta) +
          " (95% интервал от " +
          labNumber(100 * ci.low) +
          " до " +
          labNumber(100 * ci.high) +
          "). Сравнение описательное, лидер выбран по этим же данным.",
      )
    : "";
  out.innerHTML =
    section(
      target +
        " · " +
        data.count +
        " SKU · " +
        data.dates[0] +
        " — " +
        data.end,
      '<div class="j flex"><div id="labLegend" class="r flex"></div><button class="b" id="labCsv">Выгрузить CSV</button></div><div id="curves" class="scroll plot"></div><div id="tooltip" hidden></div>' +
        note(message) +
        '<details><summary>По неделям, уп.</summary><div id="labWeekly"></div></details>',
    ) +
    '<div id="impact"></div>' +
    section(
      "Сравнение · " + rows.length + " вариантов",
      summary +
        '<div class="r flex"><button class="b" id="labAll">Выбрать все</button><button class="b" id="labClear">Снять выбор</button>' +
        (data.weight == null
          ? ""
          : "<small>Вес LightGBM в ансамбле — " +
            labPct(data.weight) +
            "</small>") +
        "</div>" +
        table(
          ["На графике", "Метод", "За 52 недели, уп.", ...(ref ? fields : [])],
          sorted.map((r) => {
            const m = r.metrics;
            return [
              '<label><input type="checkbox" data-lab="' +
                rows.indexOf(r) +
                '" ' +
                (checked.has(r.name) ? "checked" : "") +
                "> " +
                esc(r.name) +
                "</label>",
              r.family,
              labNumber(sum(r.values)),
              ...(m
                ? [
                    labPct(m.fa),
                    labPct(m.bias),
                    labPct(m.wape),
                    labNumber(m.mae),
                    labPct(m.coverage),
                    labPct(m.peak_error),
                    ...r.quarters.map(labPct),
                  ]
                : []),
            ];
          }),
        ),
    );
  impact(data);
  plotBins = data.dates.map((s) => ({
    label: date(s),
    caption: "Неделя с " + s,
  }));
  const boxes = all("[data-lab]");
  function update() {
    plotSets = rows
      .filter((r) => checked.has(r.name))
      .map((r, j) => ({
        ...r,
        color:
          ["var(--plan)", "var(--forecast)", "var(--orange)", "#ad74b4"][j] ??
          "hsl(" + ((j * 137) % 360) + " 53% 39%)",
        dash: r.family === "ML",
      }));
    if (data.actual)
      plotSets.unshift({ name: "Факт", values: data.actual, color: "var(--fact)" });
    $("#labLegend").innerHTML = plotSets
      .map((r) => line(esc(r.name), r.color, r.dash))
      .join("");
    $("#curves").innerHTML = plotSets.length
      ? graph(plotSets, plotBins, -1)
      : note("Выберите линии в таблице ниже.");
    $("#curves svg")?.setAttribute("aria-label", target + " по неделям");
    $("#labWeekly").innerHTML = table(
      ["Неделя с", ...plotSets.map((r) => esc(r.name))],
      data.dates.map((s, i) => [
        s,
        ...plotSets.map((r) => labNumber(r.values[i])),
      ]),
    );
    $("#labCsv").disabled = !plotSets.length;
  }
  function sync() {
    checked.clear();
    for (const el of boxes)
      if (el.checked) checked.add(rows[+el.dataset.lab].name);
    update();
  }
  boxes.forEach((el) => (el.onchange = sync));
  for (const id of ["labAll", "labClear"])
    $("#" + id).onclick = () => {
      boxes.forEach((el) => (el.checked = id === "labAll"));
      sync();
    };
  $("#labCsv").onclick = () =>
    csv([
      [
        "Выборка",
        "Показатель",
        "Период",
        "Метод",
        "Модель",
        ...(ref ? fields : []),
        ...data.dates,
      ],
      ...plotSets.map((r) => {
        const m = r.metrics;
        return [
          title,
          target,
          labFuture ? "Прогноз" : "История",
          r.family ?? "",
          r.name,
          ...(m
            ? [
                labPct(m.fa),
                labPct(m.bias),
                labPct(m.wape),
                m.mae,
                labPct(m.coverage),
                labPct(m.peak_error),
                ...r.quarters.map(labPct),
              ]
            : ref
              ? fields.map(() => "")
              : []),
          ...r.values,
        ];
      }),
    ]);
  update();
}
