// Матрицы сохраняют оси товар × неделя вплоть до вычисления ошибок.
const modelLab = (() => {
  function check(data) {
    const { panel, count, dates, models } = data;
    const valid = (m) =>
      m?.length === count &&
      m.every(
        (r) => r.length === 52 && r.every((x) => Number.isFinite(x) && x >= 0)
      );
    if (
      !count ||
      dates.length !== 52 ||
      !panel ||
      panel.values.length !== models.length ||
      models.length !== (data.cycle ? 33 : 39) ||
      !panel.values.every(valid) ||
      (panel.actual !== null && !valid(panel.actual)) ||
      !valid(data.previous) ||
      (!data.cycle && !valid(data.baseline)) ||
      data.diagnostics?.ms.length !== models.length
    )
      throw Error("Несовместимый или неполный набор прогнозов");
  }
  function evaluate(actual, matrix, start, end) {
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      start >= end ||
      end > 52
    )
      throw RangeError("Некорректный диапазон");
    let volume = 0,
      error = 0,
      signed = 0,
      peak = 0,
      peakError = 0;
    const values = Array(end - start).fill(0);
    const bins = [0, 0, 0, 0, 0, 0, 0];
    const byWeek = Array(end - start).fill(0);
    const totals = Array(end - start).fill(0);
    matrix.forEach((row, i) => {
      const fact = actual?.[i];
      const max = fact && Math.max(...fact.slice(start, end));
      for (let j = start; j < end; j++) {
        values[j - start] += row[j];
        if (!fact) continue;
        const y = fact[j],
          diff = row[j] - y;
        volume += y;
        totals[j - start] += y;
        signed += diff;
        error += Math.abs(diff);
        byWeek[j - start] += Math.abs(diff);
        if (y === max) {
          peak += y;
          peakError += Math.abs(diff);
        }
        const rate = y ? diff / y : null;
        bins[
          rate == null
            ? row[j] > 0
              ? 5
              : 6
            : rate < -0.2
            ? 0
            : rate < -0.05
            ? 1
            : rate <= 0.05
            ? 2
            : rate <= 0.2
            ? 3
            : 4
        ]++;
      }
    });
    if (!actual) return { values };
    const fa = (d, n) => (n ? Math.max(0, 1 - d / n) : null);
    return {
      values,
      bins,
      byWeek,
      totals,
      metrics: {
        fa: fa(error, volume),
        bias: volume ? signed / volume : null,
        wape: volume ? error / volume : null,
        mae: error / (matrix.length * (end - start)),
        coverage: 1,
        peak_error: peak ? peakError / peak : null,
      },
    };
  }
  function mix(a, b, w) {
    if (!Number.isFinite(w) || w < 0 || w > 1 || a.length !== b.length)
      throw RangeError("Некорректные веса");
    return a.map((row, i) => row.map((v, j) => w * v + (1 - w) * b[i][j]));
  }
  function fit(actual, matrices, end) {
    if (!actual?.length || !Number.isInteger(end) || end < 1 || end > 52)
      throw Error("Нет истории для выбора");
    return actual.map((row, i) => {
      let best = Infinity,
        chosen = -1;
      matrices.forEach((m, k) => {
        let loss = 0;
        for (let j = 0; j < end; j++) loss += Math.abs(row[j] - m[i][j]);
        if (loss < best) {
          best = loss;
          chosen = k;
        }
      });
      return chosen;
    });
  }
  return { check, evaluate, mix, fit };
})();
