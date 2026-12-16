// Статическая сборка. Суммы на графике и ошибки по SKU вычисляются раздельно.
let lastSnapshot;
async function packed(key, signal) {
  if (lastSnapshot?.key === key) return lastSnapshot.value;
  const r = await fetch("./" + key + ".bin", { signal });
  if (!r.ok) throw Error("Не удалось загрузить данные");
  const value = await new Response(
    r.body.pipeThrough(new DecompressionStream("gzip")),
  ).json();
  lastSnapshot = {key, value};
  return value;
}
async function demoGet(path) {
  const u = new URL(path, location.origin),
    q = u.searchParams;
  if (u.pathname === "/view")
    return (await packed("view" + q.get("period")))[
      q.get("code") || q.get("scope") + (q.get("kind") || q.get("group") || "")
    ];
  if (path.startsWith("/case/")) return (await packed("cases"))[path.slice(6)];
  return packed(u.pathname === "/workspace" ? "periods" : u.pathname.slice(1));
}
async function demoModels(query, signal) {
  const source = query.get("when") + query.get("target");
  const requested = query.get("ids").split(",").map(Number);
  const size = ws.batchSize;
  const starts = [...new Set(requested.map((id) => Math.floor(id / size) * size))];
  const blocks = new Map();
  // Ограничиваем число одновременных запросов при выборе всего каталога.
  for (let i = 0; i < starts.length; i += 4) {
    await Promise.all(starts.slice(i, i + 4).map(async (start) => {
      const part = await packed(source + "-" + start, signal);
      if (part.start !== start) throw Error("Несовместимый блок прогноза");
      blocks.set(start, part);
    }));
  }
  const first = blocks.get(starts[0]);
  const join = (rows) => requested.map((id) => {
    const part = blocks.get(id - id % size);
    if (part.dates[0] !== first.dates[0]) throw Error("Разные периоды прогноза");
    return rows(part)[id % size];
  });
  const data = {
    ...first,
    actual: first.actual && join((p) => p.actual),
    previous: join((p) => p.previous),
    baseline: first.baseline && join((p) => p.baseline),
    assignment: first.assignment && join((p) => p.assignment),
    cycle: first.cycle && join((p) => p.cycle),
    steps: Object.fromEntries(Object.keys(first.steps).map((k) =>
      [k, join((p) => p.steps[k])])),
    models: first.models.map(([family, name], i) =>
      [family, name, join((p) => {
        if (p.models[i][1] !== name) throw Error("Разные версии моделей");
        return p.models[i][2];
      })]),
  };
  const ids = requested.map((_, i) => i);
  const aggregate = (a) =>
    Array.from({ length: 52 }, (_, j) =>
      ids.reduce((s, i) => s + a[i][j % a[i].length], 0),
    );
  function metrics(p) {
    let total = 0,
      error = 0,
      delta = 0,
      peak = 0,
      peakError = 0;
    const sums = [0, 0, 0, 0],
      errors = [0, 0, 0, 0];
    for (const i of ids) {
      const y = data.actual[i],
        max = Math.max(...y);
      for (let j = 0; j < 52; j++) {
        const a = y[j],
          d = p[i][j] - a,
          q = Math.floor(j / 13);
        total += a;
        error += Math.abs(d);
        delta += d;
        sums[q] += a;
        errors[q] += Math.abs(d);
        if (a === max) {
          peak += a;
          peakError += Math.abs(d);
        }
      }
    }
    return {
      metrics: {
        fa: total ? Math.max(0, 1 - error / total) : null,
        bias: total ? delta / total : null,
        wape: total ? error / total : null,
        mae: error / (52 * ids.length),
        coverage: 1,
        peak_error: peak ? peakError / peak : null,
      },
      quarters: sums.map((s, i) => (s ? Math.max(0, 1 - errors[i] / s) : null)),
    };
  }
  const cycles = ids.map((i) => data.cycle?.[i]);
  return {
    ...data,
    count: ids.length,
    panel: { actual: data.actual, values: data.models.map((m) => m[2]) },
    cycle: data.cycle ? [Math.min(...cycles), Math.max(...cycles)] : null,
    actual: data.actual ? aggregate(data.actual) : null,
    reference: data.actual ? {} : null,
    steps: Object.fromEntries(
      Object.entries(data.steps).map(([k, v]) => [k, aggregate(v)]),
    ),
    models: data.models.map(([family, name, p]) => ({
      family,
      name,
      values: aggregate(p),
      ...(data.actual ? metrics(p) : {}),
    })),
  };
}
