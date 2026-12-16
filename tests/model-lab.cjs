const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const lab = vm.runInNewContext(
  fs.readFileSync("bakery/model-lab.js", "utf8") + ";modelLab"
);
const a = [
    [10, 20, 0],
    [10, 10, 0],
  ],
  b = [
    [0, 21, 3],
    [20, 12, 0],
  ];
const r = lab.evaluate(a, b, 0, 1);
assert.equal(r.metrics.fa, 0);
assert.equal(r.metrics.bias, 0);
assert.equal(r.metrics.mae, 10);
assert.equal(r.metrics.peak_error, 1);
assert.equal(lab.evaluate(a, b, 1, 2).metrics.wape, 0.1);
const z = lab.evaluate(a, b, 2, 3);
assert.equal(z.metrics.fa, null);
assert.equal(z.metrics.bias, null);
assert.equal(z.metrics.mae, 1.5);
assert.deepEqual(Array.from(z.bins), [0, 0, 0, 0, 0, 1, 1]);
assert.throws(() => lab.evaluate(a, b, 0, 0));
assert.throws(() => lab.mix(a, b, -0.2));
assert.equal(lab.mix(a, b, 0.8)[1][0], 12);
assert.equal(lab.evaluate(null, b, 0, 2).metrics, undefined);
const other = [
  [8, 80, 0],
  [40, 100, 0],
];
const route = () => Array.from(lab.fit(a, [b, other], 1));
assert.deepEqual(route(), [1, 0]);
a[1][1] = 100;
assert.deepEqual(route(), [1, 0]);
assert.deepEqual(Array.from(lab.fit(a, [b, other], 2)), [0, 1]);
assert.throws(() => lab.check({ count: 0, dates: [], models: [] }));
console.log(
  "Ranges, zero actuals, SKU errors, blends and temporal separation OK"
);
