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
test("Automatic links cross subject and folder boundaries without citations", () => {
  const titles = [
    "Hydrology of urban wetlands",
    "Recovery of urban wetlands",
    "Histoire des manuscrits médiévaux",
    "Les manuscrits médiévaux en Italie",
    "Antibiotic resistance in RNA viruses",
    "RNA viruses in wild birds",
    "城市交通规划",
    "城市交通研究",
    "Renaissance sonatas",
  ];
  const nodes = titles.map((title, i) => ({ id: String(i), title }));
  const { rows, links } = analyze({
    nodes,
    edges: [
      { source: "0", target: "folder", relation: "zmember" },
      { source: "8", target: "folder", relation: "zmember" },
    ],
  });
  for (const i of [0, 2, 4, 6]) {
    const edge = links.find((e) => e.a === i && e.b === i + 1);
    assert.ok(edge?.features.text, titles[i]);
    assert.ok(edge.terms.length);
    assert.equal(edge.features.cite, undefined);
  }
  assert.equal(rows[8].links.length, 0);
});
test("A single distinctive term links titles without a supplied topic", () => {
  const nodes = [
    "Hydrology of peatlands",
    "Restoring peatlands",
    "The new study of pottery",
    "The new study of elections",
  ].map((title, i) => ({ title, id: String(i) }));
  const { links } = analyze({ nodes });
  assert.equal(links.length, 1);
  assert.deepEqual(links[0].terms, ["peatlands"]);
});
test("RIS titles, summaries, author and keywords build a graph locally", () => {
  const nodes = CXAnalysis.parseRIS(
    "TY  - BOOK\nTI  - Urban planning\nAU  - Almeida, Rosa\nKW  - architecture\nAB  - First line\ncontinued\nER  - \nTY  - THES\nTI  - Museums\nKW  - architecture\nER  - ",
  ).map((n, i) => ({ ...n, id: String(i) }));
  assert.equal(nodes[0].summary, "First line continued");
  assert.equal(nodes[1].risType, "THES");
  assert.equal(analyze({ nodes }).links[0].features.tags, 1);
});
