const assert = require("node:assert/strict");
const test = require("node:test");
require("./analysis.js");
const { analyze, defaults, louvain } = globalThis.CXAnalysis;
const paper = (id, refs = []) => ({
  id,
  title: id,
  doi: "10.1234/" + id,
  refs,
});

test("Citations, shared references and co-citations remain distinct", () => {
  const { rows, links } = analyze({
    nodes: [
      paper("a", ["10.1234/b", "10.1234/c"]),
      paper("b", ["10.9999/x"]),
      paper("c", ["10.9999/x"]),
      paper("d"),
    ],
    edges: [],
  });
  assert.deepEqual(rows[0].out, [1, 2]);
  assert.deepEqual(rows[1].co, [0]);
  const pair = links.find((e) => e.a === 1 && e.b === 2);
  assert.equal(pair.features.co, 1);
  assert.equal(pair.features.refs, 1);
  assert.equal(pair.features.cite, undefined);
  assert.equal(rows[3].links.length, 0);
});
test("SPECTER and manual relationships preserve provenance", () => {
  const data = {
    nodes: [paper("a"), paper("b"), paper("c")],
    edges: [{ source: "a", target: "b", relation: "related" }],
    vectors: [["b", "c", 0.9]],
  };
  assert.equal(analyze(data).links.length, 2);
  const x = analyze({ ...data, weights: { ...defaults, manual: 0 } });
  assert.equal(x.links.length, 1);
  assert.equal(x.links[0].w, 4.5);
  assert.equal(x.rows[1].co.length, 0);
});
test("Louvain separates strongly connected pairs", () => {
  const c = louvain(4, [
    { a: 0, b: 1, w: 9 },
    { a: 1, b: 2, w: 0.1 },
    { a: 2, b: 3, w: 9 },
  ]);
  assert.equal(c[0], c[1]);
  assert.equal(c[2], c[3]);
  assert.notEqual(c[0], c[2]);
});
test("Global analysis retains unclassified papers and a chain of 1432 citations", () => {
  const nodes = Array.from({ length: 1433 }, (_, i) => ({
    ...paper(String(i), ["10.1234/" + (i + 1), "10.3456/" + (i % 145)]),
    tags: ["group" + (i % 33)],
  }));
  const result = analyze({ nodes, edges: [] });
  assert.equal(result.rows.length, nodes.length);
  assert.equal(result.rows.filter((r) => r.out.length).length, 1432);
});
