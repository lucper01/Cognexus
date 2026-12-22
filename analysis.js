/* Cognexus 3.3 — deterministic local network analysis, also usable in a worker. */
(function (root) {
  "use strict";
  const defaults = {
    cite: 8,
    refs: 6,
    co: 5,
    semantic: 5,
    text: 3,
    authors: 2,
    tags: 3,
    methods: 0,
    time: 0,
    manual: 6,
  };
  const norm = (x) =>
    String(x || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  const stop = new Set(
    "this that what using have been from with more were during different their which also only about other into between study research results participants participant effects effect examine examined showed show found data suggests studies used first these than they through both based however there mean present findings within possible such response responses across analyses analysis chez pour dans cette entre plus avec nous sont effet resultats donnees sous etude deux montre faire lors ainsi selon notre".split(
      " ",
    ),
  );
  // Learn the vocabulary from each library without a subject taxonomy.
  for (const w of "the and for are its our how why can was not but has had all may new les des sur une par aux est dans pas ses son ces ont qui que ou comme leur plus avec sans chez ainsi del los las una con por para como que der die das und von aus mit ist ein eine nach zur den des dem del della delle degli sul nel con em uma dos das com nao methods method review systematic reviews article papers paper case cases approche methodes methode revue analyse impact evidence experimental based comparing comparison role towards introduction conclusion discussion".split(
    " ",
  ))
    stop.add(w);
  const eastern =
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Hangul}]/u;
  const segmenter =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(undefined, { granularity: "word" })
      : null;
  function words(value) {
    const raw = String(value || "").replace(/https?:\/\/\S+|<[^>]*>/gi, " ");
    const parts =
      segmenter && eastern.test(raw)
        ? Array.from(segmenter.segment(raw), (x) => x.segment)
        : raw.match(/[\p{L}\p{M}\d]+/gu) || [];
    const result = [];
    for (const part of parts) {
      if (!/\p{L}/u.test(part)) continue;
      const word = norm(part);
      if (stop.has(word) || word.length > 60) continue;
      if (
        word.length >= 3 ||
        (word.length === 2 && (eastern.test(word) || /^[A-Z]{2}$/.test(part)))
      )
        result.push(word);
    }
    return result;
  }
  function pairsOf(terms) {
    return terms.slice(1).map((w, i) => terms[i] + " " + w);
  }
  // Optional method filters never determine which fields can be mapped.
  const techniques = [
    "EEG",
    "ERP",
    "MEG",
    "fMRI",
    "IRMf",
    "fNIRS",
    "EDA",
    "ECG",
    "EMG",
    "ANOVA",
    "GLMM",
    "Bayesian",
    "psychometric",
    "oddball",
    "flanker",
    "Stroop",
    "TOJ",
    "2AFC",
    "3AFC",
    "eye tracking",
    "olfactometer",
    "questionnaire",
    "meta-analysis",
    "systematic review",
    "bootstrap",
  ];
  const doi = (x) =>
    String(x || "")
      .toLowerCase()
      .replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, "")
      .trim();
  const year = (n) =>
    Number(
      n.zYear ||
        String(n.reference || "")
          .replace(/10\.\d{4,9}\/\S+/g, "")
          .match(/\b(18|19|20)\d\d\b/)?.[0],
    ) || 0;
  const tokens = (a) => [...new Set((a || []).map(norm).filter(Boolean))];
  const common = (a, b) => a.filter((x) => b.includes(x));
  function louvain(size, edges, resolution = 1) {
    // Symmetric adjacency. After contraction, loops carry twice their original weight.
    let adj = Array.from({ length: size }, () => new Map()),
      membership = Array.from({ length: size }, (_, i) => i);
    function put(g, i, j, w) {
      g[i].set(j, (g[i].get(j) || 0) + w);
    }
    for (const { a, b, w } of edges) {
      put(adj, a, b, w);
      put(adj, b, a, w);
    }
    for (let level = 0; level < 15; level++) {
      const deg = adj.map((m) => [...m.values()].reduce((s, w) => s + w, 0)),
        total = deg.reduce((s, x) => s + x, 0);
      if (!total) break;
      const c = adj.map((_, i) => i),
        vol = deg.slice();
      for (let pass = 0; pass < 40; pass++) {
        let moves = 0;
        for (let i = 0; i < adj.length; i++) {
          const weights = new Map(),
            old = c[i];
          for (const [j, w] of adj[i])
            if (i !== j) weights.set(c[j], (weights.get(c[j]) || 0) + w);
          vol[old] -= deg[i];
          const gain = (k) =>
            (weights.get(k) || 0) - (resolution * deg[i] * vol[k]) / total;
          let best = old,
            value = gain(old);
          for (const k of weights.keys())
            if (gain(k) > value + 1e-10) {
              best = k;
              value = gain(k);
            }
          vol[best] += deg[i];
          c[i] = best;
          if (best !== old) moves++;
        }
        if (!moves) break;
      }
      const ids = new Map();
      for (const k of c) if (!ids.has(k)) ids.set(k, ids.size);
      if (ids.size === adj.length) break;
      const reduced = Array.from(ids, () => new Map()),
        mapping = c.map((k) => ids.get(k));
      membership = membership.map((k) => mapping[k]);
      adj.forEach((m, i) => {
        for (const [j, w] of m) put(reduced, mapping[i], mapping[j], w);
      });
      adj = reduced;
    }
    return membership;
  }
  function analyze({
    nodes,
    edges = [],
    vectors = [],
    weights = defaults,
    resolution = 1,
    limit = 5,
  }) {
    const count = nodes.length,
      idx = new Map(nodes.map((n, i) => [n.id, i])),
      byDOI = new Map();
    const buckets = new Map(),
      base = nodes.map(() => new Map()),
      pairs = nodes.map(() => new Set());
    const rows = nodes.map((n, i) => {
      const d = doi(n.doi || n.reference?.match(/10\.\d{4,9}\/[^\s]+/i)?.[0]);
      if (d) byDOI.set(d, i);
      const text = [n.title, n.summary, n.review?.method, n.review?.results]
        .filter(Boolean)
        .join(" ");
      const title = words(n.title),
        body = words(
          [n.summary, n.review?.method, n.review?.results]
            .filter(Boolean)
            .join(" "),
        );
      const keywords = (n.tags || []).flatMap(words);
      const tf = new Map();
      for (const token of [
        ...title,
        ...title,
        ...title,
        ...keywords,
        ...keywords,
        ...body,
      ])
        tf.set(token, (tf.get(token) || 0) + 1);
      const anchors = new Set([...title, ...keywords]);
      const phrases = new Set([...pairsOf(title), ...pairsOf(body)]);
      return {
        id: n.id,
        d,
        y: year(n),
        tf,
        anchors,
        phrases: [...phrases],
        words: [...tf.keys()],
        authors: tokens(n.zAuthors),
        tags: tokens(n.tags),
        methods: techniques.filter((t) =>
          new RegExp("\\b" + t + "\\b", "i").test(text),
        ),
        refs: [...new Set((n.refs || []).map(doi).filter(Boolean))],
        co: [],
        links: [],
        out: [],
      };
    });
    function evidence(i, j, key, val) {
      if (i === undefined || j === undefined || i === j) return;
      const a = Math.min(i, j),
        b = Math.max(i, j);
      if (!base[a].has(b)) base[a].set(b, {});
      const p = base[a].get(b);
      p[key] = val;
      pairs[a].add(b);
    }
    function cite(i, j) {
      if (i === undefined || j === undefined || i === j) return;
      if (!rows[j].co.includes(i)) {
        rows[j].co.push(i);
        rows[i].out.push(j);
      }
      const key = rows[j].d || "local:" + rows[j].id;
      if (!rows[i].refs.includes(key)) rows[i].refs.push(key);
      evidence(i, j, "cite", 1);
    }
    rows.forEach((r, i) => {
      for (const d of r.refs) if (byDOI.has(d)) cite(i, byDOI.get(d));
    });
    for (const e of edges) {
      const i = idx.get(e.source),
        j = idx.get(e.target);
      if (["crossref", "cites"].includes(e.relation)) cite(i, j);
      else if (
        !["similar", "coupling", "zfolder", "zmember"].includes(e.relation)
      )
        evidence(i, j, "manual", 1);
      else if (
        e.relation === "coupling" &&
        i !== undefined &&
        j !== undefined &&
        (!rows[i].refs.length || !rows[j].refs.length)
      )
        evidence(i, j, "archived", 1);
    }
    for (const [u, v, s] of vectors)
      if (Number.isFinite(s) && s > 0)
        evidence(idx.get(u), idx.get(v), "semantic", Math.min(1, s));
    rows.forEach((r, i) => {
      for (const field of [
        "refs",
        "co",
        "authors",
        "tags",
        "methods",
        "words",
        "phrases",
      ])
        for (const x of r[field]) {
          const key = field + "|" + x;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(i);
        }
    });
    const freq = (w) => buckets.get("words|" + w).length;
    const useful = (w) => freq(w) <= Math.max(3, count * 0.32);
    for (const r of rows) {
      r.phraseSet = new Set(r.phrases);
      let norm2 = 0;
      for (const [w, t] of r.tf) {
        const val =
          (1 + Math.log(t)) *
          (1 + Math.log((count + 1) / (1 + buckets.get("words|" + w).length)));
        const weight = useful(w) ? val : val * 0.18;
        r.tf.set(w, weight);
        norm2 += weight * weight;
      }
      for (const [w, v] of r.tf) r.tf.set(w, v / Math.sqrt(norm2));
    }
    const links = [],
      best = rows.map(() => []),
      keep = (i, e) => {
        const q = best[i];
        if (q.length >= limit && q.at(-1).w >= e.w) return;
        q.push(e);
        q.sort((a, b) => b.w - a.w);
        if (q.length > limit) q.pop();
      };
    for (let i = 0; i < count; i++) {
      const a = rows[i],
        candidates = pairs[i];
      for (const field of [
        "refs",
        "co",
        "authors",
        "tags",
        "methods",
        "words",
        "phrases",
      ])
        for (const x of a[field]) {
          const bucket = buckets.get(field + "|" + x);
          if (field === "methods" && !weights.methods) continue;
          if (
            bucket.length > Math.max(45, Math.min(250, count * 0.15)) &&
            ["words", "methods", "tags", "phrases"].includes(field)
          ) {
            // Common terms alone are uninformative. Retain a bounded sample for exact keywords and phrases.
            if (field === "words" || field === "methods") continue;
            let lo = 0,
              hi = bucket.length;
            while (lo < hi) {
              const mid = (lo + hi) >> 1;
              if (bucket[mid] <= i) lo = mid + 1;
              else hi = mid;
            }
            for (let k = lo; k < Math.min(bucket.length, lo + limit); k++)
              candidates.add(bucket[k]);
            continue;
          }
          for (const j of bucket) if (j > i) candidates.add(j);
        }
      for (const j of candidates) {
        const b = rows[j],
          features = { ...base[i].get(j) };
        for (const k of ["refs", "co", "tags", "authors", "methods"]) {
          const m = common(a[k], b[k]).length;
          if (m) features[k] = m / Math.sqrt(a[k].length * b[k].length);
        }
        let dot = 0;
        const shared = [];
        for (const [w, v] of a.tf)
          if (b.tf.has(w)) {
            const contribution = v * b.tf.get(w);
            dot += contribution;
            if (useful(w)) shared.push([w, contribution]);
          }
        const phrase = a.phrases.find(
          (p) =>
            b.phraseSet.has(p) &&
            (a.anchors.has(p.split(" ")[0]) ||
              b.anchors.has(p.split(" ")[0]) ||
              buckets.get("phrases|" + p).length <= Math.max(2, count * 0.05)),
        );
        const distinctive = shared.some(
          ([word]) =>
            a.anchors.has(word) &&
            b.anchors.has(word) &&
            word.length >= 2 &&
            freq(word) <= Math.max(2, count * 0.08),
        );
        if (
          (shared.length >= 2 && dot > 0.07) ||
          (distinctive && dot > 0.115) ||
          phrase
        )
          features.text = Math.min(1, dot + (phrase ? 0.12 : 0));
        let w = 0;
        for (const [k, v] of Object.entries(features))
          w += v * (weights[k === "archived" ? "refs" : k] || 0);
        if (!w) continue;
        if (a.y && b.y && weights.time > 0) {
          features.time = 1 / (1 + Math.abs(a.y - b.y));
          w += weights.time * features.time;
        }
        const e = { a: i, b: j, w, features };
        if (features.text) {
          e.terms = shared
            .sort((x, y) => y[1] - x[1])
            .slice(0, 5)
            .map((x) => x[0]);
          if (phrase) e.terms.unshift(phrase);
        }
        if (
          (features.cite && weights.cite) ||
          (features.manual && weights.manual)
        ) {
          links.push(e);
          continue;
        }
        keep(i, e);
        keep(j, e);
      }
      candidates.clear();
    }
    const retained = new Set(best.flat());
    for (const e of retained) links.push(e);
    links.forEach((e, i) => {
      rows[e.a].links.push(i);
      rows[e.b].links.push(i);
    });
    const membership = louvain(count, links, resolution),
      groups = new Map();
    rows.forEach((r, i) => {
      r.cluster = r.links.length ? membership[i] : -1;
      if (!groups.has(r.cluster)) groups.set(r.cluster, []);
      groups.get(r.cluster).push(i);
    });
    const clusters = [...groups]
      .sort(([a, x], [b, y]) =>
        a === -1 ? 1 : b === -1 ? -1 : y.length - x.length,
      )
      .map(([id, items], k) => {
        const scores = new Map();
        items.forEach((i) => {
          rows[i].cluster = k;
          for (const [w, v] of rows[i].tf)
            scores.set(w, (scores.get(w) || 0) + v);
        });
        const terms = [...scores]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map((x) => x[0]);
        return { items, terms, isolated: id === -1 };
      });
    for (const r of rows) {
      r.concepts = r.words
        .filter((w) => freq(w) > 1 && useful(w))
        .sort((a, b) => r.tf.get(b) - r.tf.get(a))
        .slice(0, 24);
      delete r.tf;
      delete r.words;
      delete r.anchors;
      delete r.phrases;
      delete r.phraseSet;
    }
    return { rows, links, clusters };
  }
  // Local RIS import for users without a Zotero account.
  function parseRIS(text) {
    const records = [];
    let fields, last;
    function finish() {
      if (!fields) return;
      const first = (...keys) =>
        keys.map((k) => fields[k]?.[0]).find(Boolean) || "";
      const title = first("TI", "T1", "CT", "BT");
      if (title) {
        const zAuthors = fields.AU || fields.A1 || [],
          journal = first("JO", "JF", "T2", "JA");
        const zYear = first("PY", "Y1", "DA").match(/\b\d{4}\b/)?.[0] || "";
        const id = doi(first("DO"));
        records.push({
          type: "article",
          title,
          zAuthors,
          zYear,
          journal,
          doi: id,
          risType: first("TY"),
          source: "RIS",
          summary: first("AB", "N2"),
          tags: fields.KW || [],
          notes: "",
          status: "to-check",
          publisher: first("PB"),
          url: "",
          reference: [zAuthors.join(", "), zYear, journal, id]
            .filter(Boolean)
            .join(" · "),
        });
      }
      fields = null;
    }
    for (const line of String(text)
      .replace(/^\uFEFF/, "")
      .split(/\r?\n|\r/)) {
      const match = line.match(/^([A-Z][A-Z0-9])\s+-\s?(.*)$/);
      if (match) {
        const [, key, value] = match;
        if (key === "TY") {
          finish();
          fields = Object.create(null);
        }
        if (!fields) continue;
        if (key === "ER") {
          finish();
          continue;
        }
        (fields[key] ??= []).push(value.trim());
        last = key;
      } else if (fields && last && line.trim()) {
        const arr = fields[last];
        arr[arr.length - 1] += " " + line.trim();
      }
    }
    finish();
    return records;
  }
  root.CXAnalysis = { analyze, defaults, louvain, parseRIS };
  if (
    typeof WorkerGlobalScope !== "undefined" &&
    root instanceof WorkerGlobalScope
  )
    root.onmessage = (e) => root.postMessage(analyze(e.data));
})(globalThis);
