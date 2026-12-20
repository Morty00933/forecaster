// Run after pages.py. A group can cross two blocks and the last block is shorter.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { gunzipSync } = require("node:zlib");
function read(key) {
  return JSON.parse(gunzipSync(fs.readFileSync((process.env.FORECAST_SITE || "_site") + "/" + key + ".bin")));
}
const ws = read("periods");
const env = vm.createContext({ ws });
vm.runInContext(fs.readFileSync("bakery/snapshot.js", "utf8"), env);
const lab = vm.runInContext(fs.readFileSync("bakery/model-lab.js","utf8")+";modelLab",env);
const card = vm.runInContext(fs.readFileSync("bakery/catalogue.js","utf8")+";modelCard",env);
const size = ws.batchSize;
const experiments = vm.runInContext(fs.readFileSync("bakery/experiments.js","utf8")+";labExperiment",env);
const last = read("catalog").length - 1;
async function test(when, target) {
  const ids = [last, size - 1, size, size + 1];
  const files = [];
  env.packed = async (key) => { files.push(key); return read(key); };
  const group = await env.demoModels(new URLSearchParams({ when, target, ids: ids.join(",") }));
  assert.equal(files.length, 3);
  assert.equal(group.count, ids.length);
  lab.check(group);
  if (target !== "needs") {
    for (const [pos, id] of ids.entries()) {
      const x = read("ex-" + when + "-" + target + "-" + id);
      assert.deepEqual([x.id,x.target,x.start], [id,target,group.dates[0]]);
      for (const [name,k] of [["CatBoost",33],["LightGBM",35]]) {
        assert.equal(x.shap[name].length,52);
        x.shap[name].forEach((row,i)=>experiments.reconcile(row,group.panel.values[k][pos][i]));
      }
      if (when === "future") {
        assert.equal(x.actual,undefined);
      } else {
        assert.deepEqual(x.actual,Array.from(group.panel.actual[pos]));
        assert.equal(experiments.localLevel(x.training,4,"mean").length,52);
        for(let q=1;q<4;q++)
          assert.deepEqual(x.training[q].slice(-13),x.actual.slice(13*(q-1),13*q));
        for (const [k,panel] of group.panel.values.entries())
          assert.deepEqual(x.folds[0][k],Array.from(panel[pos].slice(0,13)));
      }
    }
  }
  assert.equal(!!group.assignment, when==="future" && target!=="needs" && group.dates[0]>"2025-12-28");
  const blocks = new Map(files.map((file) => {
    const block = read(file);
    return [block.start, block];
  }));
  const rows = ids.map((id) => [blocks.get(id - id % size), id % size]);
  for (const [j, model] of group.models.entries()) {
    assert.ok(card(j,target,group.weight).every(Boolean));
    const result = lab.evaluate(group.panel.actual,group.panel.values[j],0,52);
    for (const [key,value] of Object.entries(model.metrics || {}))
      assert.ok(Math.abs(value-result.metrics[key])<1e-10);
    if(group.assignment) assert.deepEqual(Array.from(group.assignment),rows.map(([block,i])=>block.assignment[i]));
    let volume = 0, error = 0, delta = 0;
    for (let week = 0; week < 52; week++) {
      let total = 0;
      for (const [block, i] of rows) {
        const value = block.models[j][2][i][week];
        total += value;
        if (block.actual) {
          const fact = block.actual[i][week];
          volume += fact;
          error += Math.abs(value - fact);
          delta += value - fact;
        }
      }
      assert.equal(model.values[week], total);
    }
    if (volume) {
      assert.ok(Math.abs(model.metrics.fa - Math.max(0, 1 - error / volume)) < 1e-10);
      assert.ok(Math.abs(model.metrics.bias - delta / volume) < 1e-10);
    } else assert.equal(model.metrics, undefined);
  }
}
(async () => {
  for (const when of ["past", "future"])
    for (const target of ["orders", "sales", "needs"]) await test(when, target);
  console.log("Snapshot selection, weekly totals and metrics OK");
})();
