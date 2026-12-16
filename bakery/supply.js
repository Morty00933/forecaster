async function loadModels(query, signal) {
  if (window.demoModels) return window.demoModels(query, signal);
  const response = await fetch("/lab-panel?" + query, { signal });
  if (!response.ok) throw Error(response.status);
  return response.json();
}
function impact(data) {
  const name =
    labTarget === "orders" ? "События · дни недели" : "Дни недели · план акций";
  const model = data.models.find((row) => row.name === name);
  const target = $("#impact");
  target.innerHTML = section(
    "Из чего сложился прогноз",
    '<div class="r flex">' +
      select(
        "impactWeek",
        data.dates.map((s, i) => [i, "Неделя с " + s]),
        0,
      ) +
      "<strong>" +
      name +
      '</strong></div><div id="impactRows"></div>' +
      note(
        "Разбор одной календарной модели. Для группы множитель показывает отношение сумм. У других моделей состав факторов отличается.",
      ),
  );
  $("#impactWeek").ariaLabel = "Неделя расчёта";
  function draw() {
    const n = +$("#impactWeek").value;
    const values = ["base", "weekday", "season", "event"].map(
      (k) => data.steps[k][n],
    );
    const max = Math.max(1, ...values);
    const final = model.values[n];
    if (Math.abs(final - values[3]) > 1e-6 * Math.max(1, final))
      throw Error("Несовпадение компонентов");
    $("#impactRows").innerHTML =
      table(
        ["Шаг", "Множитель", "Изменение", "Объём, уп.", "Динамика"],
        values.map((v, i) => {
          const a = values[i - 1],
            left = i ? Math.min(a, v) : 0;
          return [
            ["База за 7 дней", "Дни недели", "Сезонность", "Акция"][i],
            a ? "× " + (v / a).toFixed(3) : "—",
            i ? sign(v - a) : "—",
            fm(v),
            '<div style="width:160px;background:#eef2f1;height:10px"><div style="height:100%;margin-left:' +
              (100 * left) / max +
              "%;width:" +
              (100 * Math.abs(v - (a || 0))) / max +
              "%;background:" +
              (v < a ? "#b05a32" : "#187766") +
              '"></div></div>',
          ];
        }),
      ) +
      note(
        "Итого за неделю · " +
          fm(final) +
          " уп." +
          (data.cycle ? " после переноса на производственный цикл" : ""),
      );
  }
  $("#impactWeek").onchange = draw;
  draw();
}

// Приходы учитываются до спроса. Неудовлетворённый спрос не переносится.
function replenish(sales, { stock, safety, cycle, batch, capacity, receipts }) {
  const valid = (x) => Number.isSafeInteger(x) && x >= 0 && x <= 10000000;
  if (
    ![stock, safety, cycle, batch, capacity].every(valid) ||
    cycle < 1 ||
    cycle >= sales.length ||
    batch < 1 ||
    sales.length !== receipts.length ||
    !receipts.every(valid) ||
    !sales.every(valid)
  )
    throw Error("Проверьте объёмы, срок и кратность партии.");
  const arrivals = sales.map(() => 0);
  const rows = [];
  for (let i = 0; i < sales.length; i++) {
    const opening = stock;
    stock += receipts[i] + arrivals[i];
    const shortage = Math.max(0, sales[i] - stock);
    stock = Math.max(0, stock - sales[i]);
    const due = i + cycle;
    let order = null,
      need = null;
    if (due < sales.length) {
      let balance = stock;
      for (let j = i + 1; j < due; j++)
        balance = Math.max(0, balance + receipts[j] + arrivals[j] - sales[j]);
      need = Math.max(
        0,
        safety + sales[due] - balance - receipts[due] - arrivals[due],
      );
      order =
        Math.min(Math.floor(capacity / batch), Math.ceil(need / batch)) * batch;
      arrivals[due] += order;
    }
    rows.push({
      opening,
      receipt: receipts[i],
      arrival: arrivals[i],
      demand: sales[i],
      shortage,
      stock,
      need,
      order,
      due,
    });
  }
  return rows;
}
async function supplyPage() {
  const id = sku,
    box = $("#content");
  box.innerHTML =
    '<div class="r flex">' +
    cmd("find", esc(items[id].label), "search", "plain") +
    cmd("step:-1", "", "left", "", "Назад") +
    cmd("step:1", "", "right", "", "Вперёд") +
    '</div><div id="supplyData">' +
    note("Готовим прогноз продаж…") +
    "</div>";
  const out = $("#supplyData");
  try {
    const data = await loadModels(
      new URLSearchParams({
        today: ws.today,
        when: "future",
        target: "sales",
        ids: String(id),
      }),
    );
    if (!out.isConnected) return;
    const fields = [
      ["stock", "Остаток", 100, 0],
      ["safety", "Страховой запас", 30, 0],
      ["cycle", "Цикл, дней", 1 + (id % 5), 1],
      ["batch", "Партия", 10, 1],
      ["capacity", "Лимит выпуска в день", 200, 0],
    ];
    out.innerHTML =
      section(
        "Параметры пополнения",
        '<form id="autoForm"><label>Продажи ' +
          select(
            "salesBase",
            data.models.map((r, j) => [j, r.name]),
            data.models.findIndex((r) => r.name === "Дни недели · план акций"),
          ) +
          '</label><div class="r flex">' +
          fields
            .map(
              ([key, label, val, min]) =>
                "<label>" +
                label +
                '<br><input style="width:116px" type="number" required id="auto' +
                key +
                '" value="' +
                val +
                '" min="' +
                min +
                '" max="' +
                (key === "cycle" ? 90 : 10000000) +
                '"></label>',
            )
            .join("") +
          '</div><p><label>Ожидаемые поставки, по одной на строку<br><textarea id="incoming" placeholder="' +
          ws.today +
          ' 50" rows="2"></textarea></label></p><button class="b primary">Рассчитать</button></form>' +
          note(
            "Учебный сценарий в упаковках. Укажите дату ГГГГ-ММ-ДД и количество через пробел. Пустое поле означает отсутствие поставок. Параметры не сохраняются и не отправляются поставщику.",
          ),
      ) + '<div id="proposal"></div>';
    const result = $("#proposal"),
      form = $("#autoForm");
    form.oninput = () =>
      (result.innerHTML = note("Параметры изменены. Пересчитайте заказ."));
    form.onsubmit = (e) => {
      e.preventDefault();
      try {
        const dates = ws.future.dates.slice(todayIndex());
        const days = data.models[+$("#salesBase").value].values
          .flatMap((v) =>
            Array.from(
              { length: 7 },
              (_, i) => Math.round((v * (i + 1)) / 7) - Math.round((v * i) / 7),
            ),
          )
          .slice(todayIndex() - 7);
        const receipts = dates.map(() => 0);
        for (const line of $("#incoming").value.trim().split(/\n/)) {
          if (!line.trim()) continue;
          const entry = line.trim().split(/\s+/),
            i = dates.indexOf(entry[0]);
          if (entry.length !== 2 || i < 0 || !/^\d+$/.test(entry[1]))
            throw Error("Укажите дату в пределах прогноза и целое количество.");
          receipts[i] += Number(entry[1]);
        }
        const opts = Object.fromEntries(
          fields.map(([k]) => [k, +$("#auto" + k).value]),
        );
        const rows = replenish(days, { ...opts, receipts });
        const header = [
          "Разместить",
          "Заказ",
          "К поступлению",
          "Потребность",
          "На начало",
          "Поставка",
          "Из заказов",
          "Спрос",
          "Дефицит",
          "Остаток",
        ];
        const body = rows.map((r, j) => [
          dates[j],
          r.order ?? "—",
          dates[r.due] ?? "—",
          r.need ?? "—",
          r.opening,
          r.receipt,
          r.arrival,
          r.demand,
          r.shortage,
          r.stock,
        ]);
        result.innerHTML = section(
          "Сегодня заказать · " +
            fm(rows[0].order) +
            " уп. к " +
            dates[opts.cycle],
          note(
            "Потери за период · " +
              fm(sum(rows.map((r) => r.shortage))) +
              " уп. Недельные продажи распределены равномерно с сохранением округлённой суммы. Прочерк означает, что дата поставки за горизонтом.",
          ) +
            '<button class="b" id="supplyCsv">Выгрузить CSV</button><div style="max-height:520px;overflow:auto">' +
            table(header, body) +
            "</div>",
        );
        $("#supplyCsv").onclick = () => csv([header, ...body]);
      } catch (err) {
        result.textContent = err.message;
      }
    };
    form.requestSubmit();
  } catch (err) {
    out.textContent = "Не удалось рассчитать пополнение. " + err.message;
  }
}
