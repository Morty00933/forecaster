const assert = require("node:assert/strict");
const fs = require("node:fs"),
  vm = require("node:vm");
const ex = vm.runInNewContext(
  fs.readFileSync("bakery/experiments.js", "utf8") + ";labExperiment"
);
const cfg = {
  first: 0,
  end: 3,
  price: 100,
  elasticity: 1,
  shops: 100,
  season: 100,
  uplift: 100,
  shift: 0,
};
const apply = (o) =>
  ex.scenario([10, 20, 20, 30], [15, 20, 20, 40], { ...cfg, ...o });
assert.deepEqual(apply({}), [15, 20, 20, 40]);
assert.deepEqual(ex.scenario([0, 2, 3], [2, 2.1, 3.8], cfg), [2, 2.1, 3.8]);
assert.equal(ex.signed(-1e-10, String), "0");
assert.equal(ex.signed(0.01, String), "0");
const history = Array.from({ length: 4 }, (_, i) => [
  ...Array(22).fill(0),
  1,
  2,
  4,
  9 + i * 4,
]);
assert.deepEqual(
  [...ex.localLevel(history, 4, "mean")],
  [4, 5, 6, 7].flatMap((v) => Array(13).fill(v))
);
assert.equal(ex.localLevel(history, 4, "median")[13], 3);
assert.equal(ex.localLevel(history, 13, "median")[51], 0);
assert.throws(() => ex.localLevel(history.slice(1), 4, "mean"));
assert.deepEqual(apply({ shift: 1 }), [10, 30, 20, 40]);
assert.deepEqual(
  apply({ price: 200, shops: 200, season: 50 }),
  [7.5, 10, 10, 40]
);
assert.deepEqual(apply({ uplift: 0 }), [10, 20, 20, 40]);
assert.throws(() => apply({ price: 0 }));
assert.throws(() => apply({ first: 3 }));
assert.deepEqual(
  [
    ...ex.losses([10, 1], [4, 6], {
      margin: 5,
      cost: 10,
      storage: 2,
      waste: 50,
    }),
  ],
  [2, 3, 0, 46]
);
assert.equal(ex.band([], 100), null);
assert.deepEqual([...ex.band([-5, 1], 2)], [0, 7]);
assert.throws(() => ex.reconcile(Array(16).fill(1), 15));
ex.reconcile(Array(16).fill(1), 16);
console.log(
  "Scenario identity, promo move, prices, writeoffs, uncertainty, SHAP OK"
);
