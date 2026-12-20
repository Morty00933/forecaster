const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const { webcrypto } = require("node:crypto");
const { gunzipSync } = require("node:zlib");

const site = process.env.FORECAST_SITE || "_site";
const read = file => fs.readFileSync(path.join(site, file));
const ws = JSON.parse(gunzipSync(read("periods.bin")));
const checks = JSON.parse(read("checks.json"));
const ref = JSON.parse(read("results.json"));
const env = vm.createContext({
  ws, Blob, Response, DecompressionStream, crypto: webcrypto,
  fetch: async name => new Response(read(name))
});
for (const file of ["snapshot", "model-lab"])
  vm.runInContext(fs.readFileSync("bakery/" + file + ".js", "utf8"), env);
const lab = vm.runInContext("modelLab", env);
const near = (x, y, limit=1e-8) => {
  if (y === null) return assert.equal(x, null);
  assert.ok(Number.isFinite(x) && Math.abs(x-y) <= limit, x + " vs " + y);
};
const query = (target, ids) => new URLSearchParams({ when:"past", target, ids:ids.join(",") });

(async () => {
  assert.equal(ws.release,ref.release);
  for (const target of ["orders","sales"]) {
    for (const [scope, n] of [["one",1],["top",100],["all",762]]) {
      const expected = checks[target][scope];
      assert.equal(expected.ids.length,n);
      const group = await env.demoModels(query(target,expected.ids));
      assert.equal(group.release,ref.release);
      assert.equal(group.models.length,39);
      near(group.actual.reduce((s,v)=>s+v,0),expected.fact);
      group.models.forEach((m,k) => {
        const r = expected.models[k];
        assert.equal(m.name,r.name);
        assert.equal(m.family,k < 33 ? "Математика" : "ML");
        const screen = lab.evaluate(group.panel.actual,group.panel.values[k],0,52);
        for (const key of ["fa","wape","bias","mae","peak_error","coverage"]) {
          near(m.metrics[key],r[key]);
          near(screen.metrics[key],r[key]);
          if (scope === "all") near(screen.metrics[key],ref.scores[target].models[k][key]);
        }
        // Only the aggregate volume in the JSON file is rounded to 0.0001 packs.
        near(screen.values.reduce((s,v)=>s+v,0),r.volume,0.000051);
        m.quarters.forEach((v,j) => near(v,r.quarters[j]));
      });
      console.log(target,scope,n*52,"pairs x39, Python/JS OK");
    }
  }
  await assert.rejects(env.demoModels(query("sales",[0,0])));
  await assert.rejects(env.demoModels(query("orders",[762])));
  const key = "pastorders-0";
  const digest = ws.blocks[key];
  ws.blocks[key] = "0".repeat(64);
  await assert.rejects(env.demoModels(query("orders",[0])),/изменился/);
  ws.blocks[key] = digest;
  assert.equal((await env.demoModels(query("orders",[0]))).models.length,39);
  const original = env.packed;
  for (const mutate of [
    p => p.release = "other", p => p.codes.reverse(), p => p.start++,
    p => p.models.pop(), p => p.models[0][2][0].pop(), p => p.actual[0][0] = -1,
    p => p.actual[0][0] = null, p => p.models[0][2][0][0] = NaN
  ]) {
    env.packed = async key => {
      const part = structuredClone(await original(key));
      mutate(part);
      return part;
    };
    await assert.rejects(env.demoModels(query("orders",[0])));
  }
  console.log("Rejected mixed snapshots, invalid panels and duplicates. Rollback OK");
})();
