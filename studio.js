window.CXStudio = function (B) {
  "use strict";
  const $ = (id) => document.getElementById(id),
    root = document.createElement("div"),
    back = document.createElement("button");
  root.id = "cx";
  back.id = "cxBack";
  back.textContent = "✦ Cognexus 10.0 β";
  document.body.append(root, back);
  let en = localStorage.cxLanguage === "en",
    view = 0,
    scene,
    worker,
    generation = 0,
    papers = [],
    rows = [],
    links = [],
    clusters = [],
    visible = [],
    points = [],
    focus = -1,
    scoped = false,
    demo = false,
    filter = {},
    hits = [],
    controller,
    space = 0,
    ready = false;
  const t = (a, b) => (en ? b : a),
    esc = (x) =>
      String(x ?? "").replace(/[<>"'&]/g, (c) => "&#" + c.charCodeAt(0) + ";"),
    norm = (x) =>
      String(x || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "");
  const button = (a, s, v = "", cls = "") =>
      `<button class="${cls}" data-a="${a}" data-v="${esc(v)}">${s}</button>`,
    join = (a) => a.join(""),
    options = (arr, val) =>
      join(
        arr.map(
          (s, i) =>
            `<option value="${i}" ${i == val ? "selected" : ""}>${esc(s)}</option>`,
        ),
      );
  const palette = [
    "#58ded1",
    "#aa98ff",
    "#ffb467",
    "#77baff",
    "#fb8fae",
    "#c3df76",
    "#ed99ff",
    "#65dec0",
    "#ea795c",
  ];
  const names = () => [
    t("Galaxie", "Galaxy"),
    t("Autour d’une référence", "Connected"),
    t("Communautés", "Communities"),
    t("Chronologie", "Timeline"),
    "Citations",
    t("Auteurs", "Authors"),
    t("Matrice", "Heatmap"),
    t("Dossiers", "Collections"),
    ...CXAtlas.labels(t).map(x=>x[0]),
  ];
  const criteria = () => ({
    cite: t("Citation directe", "Direct citation"),
    refs: t("Références communes", "Shared references"),
    co: "Co-citation",
    semantic: "SPECTER",
    text: t("Vocabulaire partagé · TF-IDF", "Shared vocabulary · TF-IDF"),
    tags: t("Mots-clés", "Tags"),
    authors: t("Auteurs", "Authors"),
    methods: t("Méthodes", "Methods"),
    time: t("Années proches", "Year proximity"),
    manual: t("Lien explicite", "Explicit link"),
    archived: t("Couplage archivé", "Archived coupling"),
  });
  let relation="", pending=[], galleryPage=0;
  const match=e=>!relation||!!e.features[relation];
  let prefs = {
    dark: true,
    size: 1,
    shape: 0,
    labels: true,
    color: 0,
    metric: 0,
    weights: { ...CXAnalysis.defaults },
    resolution: 1,
    limit: 5,
  };
  try {
    Object.assign(prefs, JSON.parse(localStorage.cx31 || "{}"));
  } catch {}
  const state = () => B.state(),
    project = () => state().project,
    spaces = () =>
      project().spaces ||
      [t("Mon manuscrit", "My manuscript")].map((name) => ({
        name,
        items: [],
      }));
  const term = (k) =>
    clusters[k]?.isolated
      ? t("Isolés", "Isolates")
      : clusters[k]?.terms.join(" · ") || "#" + (k + 1);
  const color = (k) =>
    clusters[k]?.isolated ? "#8590a9" : palette[k % palette.length];
  const status = () => [
    t("À lire", "Unread"),
    t("En cours", "Reading"),
    t("Lu", "Read"),
    t("À relire", "Revisit"),
  ];
  const close = () => {
      controller?.abort();
      $("cxDialog").close();
    },
    panelOff = () => {
      $("cxPanel").hidden = true;
      scene.select(-1);
    };
  function dialog(title, body) {
    const d = $("cxDialog");
    d.innerHTML = `<div class="cxRow"><h2>${esc(title)}</h2>${button("close", "×")}</div>${body}`;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }
  function panel(html) {
    const p = $("cxPanel");
    p.hidden = false;
    p.innerHTML = button("dismiss", "×", "", "cxExit") + html;
    p.scrollTop = 0;
  }
  function shell() {
    scene?.destroy();
    document.body.classList.add("cx-active");
    document.documentElement.lang = en ? "en" : "fr";
    root.className = prefs.dark ? "" : "light";
    root.innerHTML = `<div id="cxHead">${button("menu", "☰", "", "cxMenu")}<strong><svg width="32" height="32" viewBox="0 0 32 32"><g fill="none" stroke="currentColor" stroke-width="1.7"><ellipse cx="16" cy="16" rx="15" ry="7" transform="rotate(-38 16 16)"/><ellipse cx="16" cy="16" rx="15" ry="7" transform="rotate(38 16 16)"/></g><circle cx="16" cy="16" r="3" fill="currentColor"/></svg>Cognexus <small>10.0 β</small></strong><input id="cxFind" type="search" placeholder="${t("Rechercher un titre, un mot-clé, un auteur…", "Find titles, keywords, authors…")}">${button("install", "↓ " + t("Installer", "Install"), "", "cxInstall")}${button("zot", "＋ Zotero", "", "cxHot")}${button("more", "•••")}</div>
 <div id="cxBody"><div id="cxNav">${button("start","<b>＋</b>"+t("Créer une carte","Create a map"))}${button("gallery","<b>◌</b>"+t("Comparer les cartes","Compare maps"))}${button("lab","<b>✧</b>"+t("Atelier","Workspace"))}${button("share","<b>↗</b>"+t("Partager l’outil","Share the app"))}${button("connections","<b>↔</b>"+t("Connexions","Connections"))}<small>${t("SYNTHÈSE", "SYNTHESIS")}</small>${button("research", "<b>◈</b>EvidenceFlow", 0, "cxResearch")}${button("research","<b>⊞</b>PaperDNA",1)}${button("research","<b>◇</b>DebateMap",2)}${button("research","<b>✓</b>RepliCheck",3)}${button("research","<b>⌘</b>TheoryTree",4)}
 <small>${t("EXPLORER", "EXPLORE")}</small>${join(names().map((s, i) => button("view", `<b>${["✧", "◎", "⠿", "↦", "⤷", "♧", "▦", "▱","◉","⁙","◯","◎","≋","✳"][i]}</b>${s}`, i)))}
 <small>${t("RECHERCHE", "RESEARCH")}</small>${button("discover", "✴　" + t("Découvrir", "Discover"))}${button("stats", "▥　" + t("Indicateurs", "Analytics"))}${button("spaces", "▤　" + t("Manuscrits", "Manuscripts"))}${button("settings", "☷　" + t("Réglages", "Settings"))}</div>
 <div id="cxMain"><div id="cxTitle"></div><div id="cxHost"></div><div id="cxMatrix" hidden></div><div id="cxFoot">${button("minus", "−")}${button("fit", "⊙")}${button("plus", "＋")}${button("full", "⛶")}${button("export", "↓ " + t("Exporter", "Export"))}</div><div id="cxLegend"></div><div id="cxPanel" hidden></div></div></div><dialog id="cxDialog"></dialog><input hidden type="file" id="cxVec" accept=".json">`;
    window.CXInstall?.refresh();
    for (const [a, name] of Object.entries({
      menu: "Menu",
      more: t("Projet", "Project"),
      fit: t("Recentrer", "Fit"),
      full: t("Plein écran", "Full screen"),
      minus: "Zoom −",
      plus: "Zoom +",
    }))
      root.querySelector("[data-a=" + a + "]").setAttribute("aria-label", name);
    root.querySelector(".cxMenu").setAttribute("aria-controls","cxNav");
    root.querySelector(".cxMenu").setAttribute("aria-expanded","false");
    root.onkeydown=ev=>{
      if(ev.key==="Escape"&&root.classList.contains("open")){
        root.classList.remove("open");
        const menu=root.querySelector(".cxMenu");menu.setAttribute("aria-expanded","false");menu.focus();
      }
    };
    scene = CXScene($("cxHost"), (n) => {
      if (!ready) return;
      if (!n) return panelOff();
      if (n.list) return list(n.list, n.title);
      if (n.folder) {
        return folder(n.folder);
      }
      detail(n.i);
    });
    $("cxDialog").oncancel = () => controller?.abort();
    $("cxFind").oninput = (e) => {
      const q = norm(e.target.value.trim());
      scene.search(q);
      if (!q) return panelOff();
      list(
        visible.filter((i) => search(i).includes(q)),
        t("Résultats", "Results"),
      );
    };
    $("cxVec").onchange = async (e) => {
      try {
        const data = JSON.parse(await e.target.files[0].text()),
          ids = new Set(state().nodes.map((p) => p.id));
        if (
          demo ||
          data.model !== "allenai/specter" ||
          !data.links?.length ||
          !data.links.every(
            (x) =>
              Array.isArray(x) &&
              ids.has(x[0]) &&
              ids.has(x[1]) &&
              Number.isFinite(x[2]),
          )
        )
          throw Error("SPECTER");
        await save((s) => (s.project.vectors = data.links));
        close();
        reload();
      } catch (err) {
        alert(err.message);
      }
      e.target.value = "";
    };
  }
  function search(i) {
    const n = papers[i];
    return norm(
      [n.title, n.reference, n.zAuthors, n.tags, rows[i].d, n.summary].join(
        " ",
      ),
    );
  }
  let writes=Promise.resolve();
  function save(fn) {
    const run=writes.then(async()=>{
      const next=structuredClone(state());
      fn(next);
      await B.commit(next);
    });
    writes=run.catch(()=>{});
    return run;
  }
  async function reload() {
    relation="";
    const g = ++generation;
    worker?.terminate();
    ready = false;
    panelOff();
    $("cxFind").value = "";
    $("cxTitle").textContent = t("Analyse du réseau…", "Computing network…");
    const last = papers[focus]?.id;
    if (!spaces()[space]) space = 0;
    await B.cache().catch(() => {});
    if (g !== generation) return;
    demo = !state().nodes.length;
    if (!B.scope()) scoped = false;
    papers = demo ? CXExamples : state().nodes.filter(B.isArticle);
    const nodes = papers.map((n) => {
      const doi = B.doiOf(n).replace(
        /^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i,
        "",
      );
      return {
        ...n,
        doi,
        refs: [
          ...new Set([
            ...(n.bibliography?.doi === doi ? n.bibliography.refs : []),
            ...(n.refs || []),
            ...(B.cached(doi) || []),
          ]),
        ],
      };
    });
    const payload = {
      nodes,
      edges: state().edges,
      vectors: project().vectors,
      weights: prefs.weights,
      resolution: prefs.resolution,
      limit: prefs.limit,
    };
    function done(data) {
      if (g !== generation) return;
      worker?.terminate();
      ({ rows, links, clusters } = data);
      focus = papers.findIndex((n) => n.id === last);
      ready = true;
      draw();
      window.CXConnections?.auto({state, save, demo, papers, rows, links});
    }
    function fallback() {
      if (g === generation) done(CXAnalysis.analyze(payload));
    }
    try {
      worker = new Worker("analysis.js");
      worker.onmessage = (e) => done(e.data);
      worker.onerror = fallback;
      worker.postMessage(payload);
    } catch {
      fallback();
    }
  }
  const short = (i) =>
    (papers[i].zAuthors?.[0]?.split(",")[0] || papers[i].title.slice(0, 20)) +
    (rows[i].y ? " · " + rows[i].y : "");
  function draw() {
    if (!ready) return;
    $("cxFind").value = "";
    const allowed = scoped ? B.scope() : null;
    visible = rows.flatMap((r, i) =>
      (!filter.reviewIds || filter.reviewIds.has(r.id)) &&
      (!allowed || allowed.has(r.id)) &&
      (!filter.articles || onlyArticle(papers[i])) &&
      (!filter.min || r.y >= filter.min) &&
      (!filter.max || (r.y && r.y <= filter.max)) &&
      (filter.k == null || filter.k === r.cluster) &&
      (!filter.term || r.concepts?.includes(filter.term)) &&
      (!filter.method || r.methods.includes(filter.method)) &&
      (filter.read == null || filter.read === (papers[i].review?.status || 0))
        ? [i]
        : [],
    );
    const ok = new Set(visible);
    let ids = visible.slice(),
      edges = [],
      title = "",
      legend = "",
      special = false;
    points = [];
    if (!ok.has(focus)) focus = -1;
    const degree = (i) =>
      view === 4
        ? rows[i].co.length + rows[i].out.length
        : rows[i].links.length;
    const seed =
      focus >= 0
        ? focus
        : ids.reduce((a, i) => (a < 0 || degree(i) > degree(a) ? i : a), -1);
    if ((view === 1 || view === 4) && seed >= 0) {
      focus = seed;
      title = short(seed);
      const seen = new Set([seed]);
      let layer = [seed];
      for (let k = 0; k < (view === 1 ? 1 : 3); k++) {
        layer = layer
          .flatMap((i) =>
            view === 1
              ? rows[i].links.map((l) => other(links[l], i))
              : [...rows[i].out, ...rows[i].co],
          )
          .filter((i) => ok.has(i) && !seen.has(i) && seen.add(i));
      }
      ids = [...seen];
    }
    if (view === 5 || view === 7) {
      special = true;
      const map = new Map(),
        pairs = new Set();
      function add(key, label, folder) {
        if (!map.has(key)) {
          map.set(key, points.length);
          points.push({
            title: label,
            label,
            search: norm(label),
            list: folder ? null : [],
            folder,
            r: 9,
            color: palette[map.size % palette.length],
          });
        }
        return map.get(key);
      }
      function link(a, b) {
        if (a == null || b == null || pairs.has(a + "-" + b)) return;
        pairs.add(a + "-" + b);
        edges.push({ a, b });
      }
      if (view === 5) {
        let large = false;
        for (const i of ids) {
          const aa = [...new Set(papers[i].zAuthors || [])].map((a) =>
            add(norm(a), a),
          );
          aa.forEach((a, j) => {
            points[a].list.push(i);
            if (aa.length <= 50)
              for (const b of aa.slice(j + 1))
                link(Math.min(a, b), Math.max(a, b));
            else large = true;
          });
        }
        points.forEach((n) => {
          n.r += Math.sqrt(n.list.length) * 4;
          n.label += " · " + n.list.length;
        });
        legend =
          t(
            "Coauteurs · taille par nombre de publications",
            "Coauthors · sized by publications",
          ) +
          (large
            ? t(
                " · liens omis au-delà de 50 auteurs",
                " · links omitted for teams over 50",
              )
            : "");
      } else {
        const folders = state().nodes.filter(
          (n) => n.type === "collection" && (!allowed || allowed.has(n.id)),
        );
        for (const n of folders) add(n.id, n.title, n.id);
        const selected = new Set(ids.map((i) => rows[i].id));
        for (const e of state().edges) {
          if (e.relation === "zfolder")
            link(map.get(e.source), map.get(e.target));
          if (
            e.relation === "zmember" &&
            selected.has(e.source) &&
            map.has(e.target)
          )
            points[map.get(e.target)].r += 1;
        }
        points.forEach((n) => {
          n.label += " · " + (n.r - 9);
          n.r = 10 + Math.sqrt(n.r - 9) * 3;
        });
        legend = t("Articles directement classés", "Direct memberships");
      }
      points.forEach((n, j) => spiral(n, j, 0, 0, 52));
    } else {
      const map = new Map(ids.map((i, j) => [i, j]));
      if (view === 4) {
        for (const i of ids)
          for (const b of rows[i].out)
            if (map.has(b)) edges.push({ a: map.get(i), b: map.get(b) });
      } else
        for (const e of links)
          if ((view!==0 && view<8 || match(e)) && map.has(e.a) && map.has(e.b))
            edges.push({ a: map.get(e.a), b: map.get(e.b), e });
      const groups = new Map();
      const fresh = new Set(project().zSync?.added || []);
      points = ids.map((i, j) => {
        const r = rows[i],
          k = r.cluster;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(j);
        return {
          i,
          fresh: fresh.has(r.id),
          title: papers[i].title,
          label: short(i),
          search: search(i),
          color:
            prefs.color === 1
              ? palette[(Math.floor(r.y / 10) || 0) % 9]
              : prefs.color === 2
                ? palette[papers[i].review?.status || 0]
                : color(k),
          r:
            8 +
            Math.min(
              22,
              Math.sqrt([r.links.length, r.co.length, 1][prefs.metric]) * 3,
            ),
        };
      });
      const years = [...new Set(ids.map((i) => rows[i].y))].sort(
        (a, b) => a - b,
      );
      if(view>=8){
        CXAtlas.layout(view,points,edges,rows,focus);
        legend=esc(CXAtlas.labels(t)[view-8][1]);
      }else if (view === 3 || view === 4) {
        const lines = new Map();
        points.forEach((n) => {
          const y = rows[n.i].y;
          if (!lines.has(y)) lines.set(y, []);
          lines.get(y).push(n);
        });
        years.forEach((y, k) =>
          lines.get(y).forEach((n, j, a) => {
            n.x = k * 92;
            n.y = (j - (a.length - 1) / 2) * 62;
            n.label = (y || "?") + " · " + short(n.i).split(" · ")[0];
          }),
        );
        title = [title, years[0] || "?", "→", years.at(-1) || "?"].join(" ");
        if (view === 4)
          legend = t(
            "A → B signifie « A cite B » · 3 niveaux",
            "A → B means A cites B · 3 hops",
          );
      } else if (view === 1) {
        points.forEach((n, j) => spiral(n, j, 0, 0, 66));
        if (points.length) points[0].r = 27;
      } else {
        const size =
          Math.sqrt(Math.max(1, ...[...groups.values()].map((a) => a.length))) *
          88;
        const cols = Math.ceil(
          Math.sqrt(groups.size * ($("cxHost").clientWidth > 620 ? 1.4 : 0.75)),
        );
        let k = 0;
        for (const [id, arr] of [...groups].sort(([a], [b]) => a - b)) {
          const angle = k * 2.4,
            r = Math.sqrt(k) * size * 0.66;
          const x = view === 2 ? (k % cols) * size : Math.cos(angle) * r,
            y = view === 2 ? Math.floor(k / cols) * size : Math.sin(angle) * r;
          arr
            .sort((a, b) => points[b].r - points[a].r)
            .forEach((a, j) =>
              spiral(points[a], j, x, y, view === 2 ? 35 : 39),
            );
          if (view === 2) points[arr[0]].label = term(id);
          k++;
        }
        if (view === 0 && points.length < 3500)
          for (let step = 0; step < 10; step++)
            for (const e of edges) {
              const a = points[e.a],
                b = points[e.b],
                dx = b.x - a.x,
                dy = b.y - a.y,
                len = Math.hypot(dx, dy);
              const f =
                (Math.min(0.014, 0.002 * e.e.w) * (len - 90)) / (len || 1);
              a.x += dx * f;
              a.y += dy * f;
              b.x -= dx * f;
              b.y -= dy * f;
            }
      }
      if (!legend)
        legend =
          prefs.color === 0
            ? join(
                [...groups.keys()]
                  .sort((a, b) => a - b)
                  .slice(0, 6)
                  .map((k) =>
                    button(
                      "group",
                      `<i style="background:${color(k)}"></i>${esc(term(k))}`,
                      k,
                    ),
                  ),
              )
            : prefs.color === 2
              ? join(
                  status().map(
                    (s, i) => `<span style="color:${palette[i]}">${s}</span>`,
                  ),
                )
              : join(
                  [...new Set(years.map((y) => Math.floor(y / 10)))].map(
                    (k) =>
                      `<span style="color:${palette[k % 9]}">${k ? k * 10 : "?"}</span>`,
                  ),
                );
    }
    if((view===0||view>=8)&&relation)legend=button("clearRelation",esc(criteria()[relation])+" ×")+" "+legend;
    $("cxHost").hidden = view === 6;
    $("cxMatrix").hidden = view !== 6;
    if (view === 6) matrix(ids, edges);
    else
      scene.set(
        points,
        edges,
        { ...prefs, arrows: view === 4 },
        special ? -1 : ids.indexOf(focus),
      );
    $("cxLegend").innerHTML = points.length ? legend : "";
    B.syncStatus?.();
    const filtered = scoped || Object.keys(filter).length;
    $("cxTitle").innerHTML =
      `<div><small>${demo ? t("DÉMO · SENSEATLAS", "DEMO · SENSEATLAS") : filtered ? t("SÉLECTION", "SELECTION") : t("BIBLIOTHÈQUE GLOBALE", "GLOBAL LIBRARY")}</small><h2>${names()[view]} ${esc(title)}</h2><span>${points.length} ${view === 5 ? names()[5] : view === 7 ? names()[7] : papers.some(n=>n.source==="TXT") ? t("éléments","items") : !filter.articles && papers.some((n) => !onlyArticle(n)) ? (points.length === 1 ? t("référence", "reference") : t("références", "references")) : points.length === 1 ? t("article", "paper") : t("articles", "papers")} · ${edges.length} ${edges.length === 1 ? t("lien", "link") : t("liens", "links")}</span></div><div>${button(demo?"start":"gallery",demo?t("＋ Créer","＋ Create"):t("Cartes","Maps"))}${filtered ? button("all", t("Tout voir", "Show all")) : ""}${button("filters", t("Filtres", "Filters"))}${view === 7 ? button("folders", t("Sélection", "Select")) : ""}</div>`;
    if (!points.length)
      $("cxTitle").firstChild.append(
        t(" · Aucune donnée disponible", " · No data available"),
      );
    root
      .querySelectorAll("[data-a=view]")
      .forEach((b) => b.classList.toggle("isOn", +b.dataset.v === view));
  }
  function spiral(n, j, x, y, r) {
    n.x = x + r * Math.sqrt(j) * Math.cos(j * 2.4);
    n.y = y + r * Math.sqrt(j) * Math.sin(j * 2.4);
  }
  const other = (e, i) => (e.a === i ? e.b : e.a);
  function matrix(ids, edges) {
    const top = ids
        .sort((a, b) => rows[b].links.length - rows[a].links.length)
        .slice(0, 35),
      lookup = new Map();
    for (const { e } of edges) {
      lookup.set(e.a + "," + e.b, e);
      lookup.set(e.b + "," + e.a, e);
    }
    $("cxMatrix").innerHTML =
      `<p>${t("35 articles les plus connectés au maximum · intensité du lien", "Up to 35 most connected papers · link strength")}</p>` +
      join(
        top.map(
          (i, k) =>
            `<div>${button("paper", k + 1 + " · " + esc(short(i)), i)}${join(
              top.map((j, l) => {
                const w = lookup.get(i + "," + j)?.w;
                return `<button title="${esc(l + 1 + " · " + papers[j].title)}" data-a="${w ? "pair" : "paper"}" data-v="${w ? i + "," + j : j}" style="background:rgba(85,201,195,${i === j ? 1 : w ? Math.min(0.9, 0.2 + w / 10) : 0.05})">${k === 0 ? l + 1 : ""}</button>`;
              }),
            )}</div>`,
        ),
      );
  }

  function paperBtn(i, prefix = "") {
    return button(
      "paper",
      `<small>${esc(prefix)} ${esc(short(i))}</small>${esc(papers[i].title)}`,
      i,
      "cxItem",
    );
  }
  function list(ids, title) {
    panel(
      `<h2>${esc(title)} · ${ids.length}</h2>` +
        join(ids.slice(0, 200).map((i) => paperBtn(i))),
    );
  }
  function folder(id) {
    const group = B.scope(new Set([id]), true);
    list(
      visible.filter((i) => group.has(rows[i].id)),
      state().nodes.find((n) => n.id === id).title,
    );
  }
  function reason(e) {
    return Object.keys(e.features)
      .filter((k) => prefs.weights[k === "archived" ? "refs" : k])
      .map((k) => criteria()[k])
      .join(" · ");
  }
  function detail(i) {
    focus = i;
    const r = rows[i],
      n = papers[i];
    scene.select(points.findIndex((n) => n.i === i));
    const inside = new Set(visible);
    const near = r.links
      .map((k) => links[k])
      .filter((e) => inside.has(other(e, i)) && (view!==0 && view<8 || match(e)))
      .sort((a, b) => b.w - a.w);
    panel(
      `<small>${esc(term(r.cluster))}</small><h2>${esc(n.title)}</h2><p>${esc(n.reference)}</p>${r.d ? `<a href="https://doi.org/${esc(r.d)}" target="_blank" rel="noreferrer">DOI ↗</a>` : ""}
 <p>${r.co.length} ${t("citations locales", "local citations")} · ${r.refs.length} ${t("références connues", "known references")}</p>
 ${r.refs.length ? `<details><summary>${t("Bibliographie", "References")} · ${esc(n.bibliography?.source || (demo ? "Crossref" : t("Projet", "Project")))}</summary>${join(r.refs.map((d) => (/^10\.\d+\//.test(d) ? `<p><a target="_blank" rel="noreferrer" href="https://doi.org/${esc(d)}">${esc(d)} ↗</a></p>` : esc(d))))}</details>` : ""}
 ${button("view", names()[8], 8)}${button("view", names()[1], 1)}${button("view", names()[4], 4)}${button("sheet", t("Fiche de lecture", "Reading sheet"), i, "cxHot")}${button("researchPaper","＋ PaperDNA",i)}${button("connectPaper","↗ Obsidian",i)}${button("discover", t("Rechercher", "Discover"), i)}${demo ? "" : button("addspace", "＋ " + t("Manuscrit", "Manuscript"), i) + button("editor", t("Modifier", "Edit"), i)}
 <h3>${t("Relations", "Connections")} · ${near.length}</h3>${near.length ? "" : "<p>" + t("Aucun lien dans la sélection. Un résumé, des mots-clés ou un DOI peuvent enrichir la comparaison.", "No connection in this selection. An abstract, keywords or a DOI can improve matching.") + "</p>"}` +
        join(
          near.slice(0, 100).map((e) => {
            const j = other(e, i);
            return button(
              "pair",
              `<small>${esc(reason(e))} · ${e.w.toFixed(2)}</small>${esc(papers[j].title)}`,
              i + "," + j,
              "cxItem",
            );
          }),
        ),
    );
  }
  function pair(i, j) {
    const a = rows[i],
      b = rows[j],
      e = a.links.map((k) => links[k]).find((x) => other(x, i) === j);
    dialog(
      t("Pourquoi ce lien ?", "Why this link?"),
      paperBtn(i, "A") +
        paperBtn(j, "B") +
        `<p>${t("Score pondéré", "Weighted score")} · ${e.w.toFixed(2)}</p>` +
        join(
          Object.entries(e.features).map(([k, v]) => {
            const w = prefs.weights[k === "archived" ? "refs" : k];
            const common =
              k === "text"
                ? e.terms || []
                : Array.isArray(a[k])
                  ? a[k]
                      .filter((q) => b[k].includes(q))
                      .map((q) => (k === "co" ? papers[q].title : q))
                  : [];
            return `<h3>${criteria()[k]} · ${v.toFixed(3)} × ${w}</h3>${k === "cite" ? (a.out.includes(j) ? "A → B " : "") + (b.out.includes(i) ? "B → A" : "") + esc([a.out.includes(j) && papers[i].bibliography?.source, b.out.includes(i) && papers[j].bibliography?.source].filter(Boolean).join(" / ")) : ""}${esc(common.join(" • "))}`;
          }),
        ) +
        `<p>${t("Une proximité calculée ne démontre ni une citation ni un accord entre les conclusions.", "Similarity alone establishes neither citation nor agreement.")}</p>`,
    );
  }
  const fieldNames = () => ({
    method: t("Méthode", "Method"),
    participants: "Participants",
    variables: "Variables",
    equipment: t("Matériel", "Equipment"),
    results: t("Résultats", "Results"),
    effects: t("Tailles d’effet", "Effect sizes"),
    discussion: "Discussion",
    limits: t("Limites", "Limitations"),
    notes: "Notes",
  });
  function sheet(i) {
    const n = papers[i],
      r = n.review || {},
      s = n.summary || "",
      sentences = s.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ü])/);
    const patterns = {
      method: /method|méthode|task|paradigm|experiment|tâche/i,
      participants: /subjects|patients|participants|volunteers|\bn\s*=/i,
      variables: /condition|variable|manipulat|measur|stimuli/i,
      equipment:
        /EEG|fMRI|equipment|device|electrode|olfactom|sensor|recorded/i,
      results: /found|results|showed|résultat|observ|significant/i,
      effects: /odds ratio|effect size|cohen|hedges|η|[rd]\s*=\s*[-.0-9]/i,
      discussion: /conclu|suggest|interpret|implica/i,
      limits: /limitation|caution|future research|further stud/i,
    };
    dialog(
      n.title,
      `<small>${esc(n.abstractSource || n.source || (n.zKey ? "Zotero" : demo ? "SenseAtlas" : t("Projet", "Project")))} · ${esc(rows[i].d)}</small><p>${esc(s || t("Résumé indisponible", "Abstract unavailable"))}</p>
 ${s ? button("translate", t("Traduire EN → FR", "Translate FR → EN"), i) : ""}<p id="cxTranslated"></p>
 ${demo ? "" : `<label>${t("Lecture", "Reading")}<select id="cxStatus">${options(status(), r.status || 0)}</select></label>`}
 <p>${t("Extraits repérés automatiquement dans le résumé. Vérifier le contexte dans l’article.", "Automatic abstract excerpts. Verify context in the paper.")}</p>
 ${join(
   Object.entries(fieldNames()).map(
     ([k, name]) =>
       `<h3>${name}</h3>${esc(
         patterns[k]
           ? sentences
               .filter((x) => patterns[k].test(x))
               .slice(0, 2)
               .join(" ") || "—"
           : "",
       )}${demo ? "" : `<textarea id="cx_${k}" placeholder="${t("Notes personnelles", "My notes")}">${esc(r[k] ?? (k === "notes" ? n.notes : ""))}</textarea>`}`,
   ),
 )}
 ${n.zKey ? `<h3>Zotero</h3><div id="cxNotes">${esc(r.annotations)}</div><input id="cxReadKey" type="password" autocomplete="off" placeholder="${t("Clé de lecture", "Read key")}">${button("annotations", t("Charger les notes et annotations", "Fetch notes and annotations"), i)}` : ""}
 ${demo ? "" : button("saveSheet", t("Enregistrer", "Save"), i, "cxHot")}`,
    );
  }
  async function annotations(i) {
    const n = papers[i],
      key = $("cxReadKey").value.trim();
    $("cxReadKey").value = "";
    if (!key || !/^\d+$/.test(n.zUser) || !/^[A-Z0-9]+$/.test(n.zKey))
      throw Error("Zotero");
    const out = $("cxNotes"),
      notes = [];
    async function children(id, deep) {
      for (let start = 0; ; start += 100) {
        const res = await fetch(
          `https://api.zotero.org/users/${n.zUser}/items/${encodeURIComponent(id)}/children?limit=100&start=${start}`,
          {
            headers: { "Zotero-API-Key": key },
            cache: "no-store",
            redirect: "error",
          },
        );
        if (!res.ok) throw Error("Zotero " + res.status);
        const data = await res.json();
        for (const { data: a } of data) {
          if (deep && a.itemType === "attachment") await children(a.key, false);
          if (a.note || a.annotationText || a.annotationComment)
            notes.push(
              [
                a.annotationPageLabel,
                a.annotationText,
                a.annotationComment,
                a.note?.replace(/<[^>]*>/g, " "),
              ]
                .filter(Boolean)
                .join(" · "),
            );
        }
        if (data.length < 100) break;
      }
    }
    await children(n.zKey, true);
    out.textContent = notes.join("\n\n") || "—";
  }
  const roles = () => [
    t("Contexte", "Context"),
    t("Soutien", "Support"),
    t("Contradiction", "Conflict"),
    t("Nuance", "Qualification"),
    t("Méthode", "Method"),
  ];
  function manuscript(idx = space) {
    const all = spaces();
    space = all[idx] ? idx : 0;
    const m = all[space];
    dialog(
      t("Manuscrits", "Manuscripts"),
      `<select id="cxSpace">${options(
        all.map((x) => x.name),
        space,
      )}</select><div class="cxRow"><input id="cxName" placeholder="${t("Nouvel espace", "New workspace")}">${button("newSpace", "＋")}</div>
 ${demo ? t("Importe ta bibliothèque pour commencer.", "Import your library to begin.") : button("addspace", t("Ajouter un argument", "Add argument"), focus >= 0 ? focus : 0, "cxHot")}
 ${m.items.length ? button("qmd", "Quarto") + button("bib", "CSL JSON") + button("ris", "Zotero RIS") : ""}` +
        join(
          m.items.map((x, k) => {
            const i = papers.findIndex((p) => p.id === x.id);
            return `<section><small>${k + 1} · ${esc(x.section)} · ${roles()[x.role]}</small><p>${esc(x.text)}</p>${i < 0 ? esc(project().zArchive?.find((n) => n.id === x.id)?.title || "?") + " · " + t("Archive", "Archived") : paperBtn(i)}${button("up", "↑", k)}${button("down", "↓", k)}${button("editarg", t("Modifier", "Edit"), k)}${button("remove", "×", k)}</section>`;
          }),
        ),
    );
    $("cxSpace").onchange = (e) => manuscript(+e.target.value);
  }
  function argument(i, k = -1) {
    const x = spaces()[space].items[k] || {};
    if (!papers.length || demo) return;
    dialog(
      t("Argument et référence", "Argument and reference"),
      `<select id="cxDest">${options(
        spaces().map((x) => x.name),
        space,
      )}</select><select id="cxDoc">${options(
        i < 0
          ? [
              t("Référence archivée", "Archived reference"),
              ...papers.map((n) => n.title),
            ]
          : papers.map((n) => n.title),
        Math.max(0, i),
      )}</select><input id="cxSection" placeholder="Section" value="${esc(x.section || "Introduction")}"><select id="cxRole">${options(roles(), x.role || 0)}</select><textarea id="cxArg" placeholder="Argument">${esc(x.text)}</textarea>${button("saveArg", t("Enregistrer", "Save"), k, "cxHot")}`,
    );
  }
  async function changeSpaces(fn) {
    if (demo) return;
    const m = structuredClone(spaces());
    fn(m);
    await save((s) => (s.project.spaces = m));
    manuscript();
  }
  function download(name, data, type = "text/plain") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      data instanceof Blob ? data : new Blob([data], { type }),
    );
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  const onlyArticle = (n) =>
    !n.zType ||
    [
      "journalArticle",
      "newspaperArticle",
      "magazineArticle",
      "conferencePaper",
      "preprint",
    ].includes(n.zType);
  const formats = {
    book: ["book", "BOOK"],
    bookSection: ["chapter", "CHAP"],
    thesis: ["thesis", "THES"],
    report: ["report", "RPRT"],
    manuscript: ["manuscript", "MANSCPT"],
    dataset: ["dataset", "DATA"],
    conferencePaper: ["paper-conference", "CPAPER"],
    preprint: ["article", "UNPB"],
    encyclopediaArticle: ["entry-encyclopedia", "ENCYC"],
    dictionaryEntry: ["entry-dictionary", "DICT"],
    patent: ["patent", "PAT"],
    standard: ["standard", "STAND"],
    statute: ["legislation", "STAT"],
    case: ["legal_case", "CASE"],
    map: ["map", "MAP"],
    artwork: ["graphic", "ART"],
    film: ["motion_picture", "VIDEO"],
    audioRecording: ["song", "SOUND"],
    computerProgram: ["software", "COMP"],
    presentation: ["speech", "CONF"],
    document: ["document", "GEN"],
    magazineArticle: ["article-magazine", "MGZN"],
    newspaperArticle: ["article-newspaper", "NEWS"],
  };
  const docType = (n) => formats[n.zType] || ["article-journal", "JOUR"];
  function write(kind) {
    const m = spaces()[space],
      docs = [...new Set(m.items.map((x) => x.id))]
        .map(
          (id) =>
            papers.find((n) => n.id === id) ||
            project().zArchive?.find((n) => n.id === id),
        )
        .filter(Boolean);
    if (m.items.some((x) => !docs.some((n) => n.id === x.id)))
      throw Error(
        t(
          "Référence supprimée. Corrige le manuscrit avant export.",
          "Deleted reference. Fix manuscript before exporting.",
        ),
      );
    const base = "cognexus-" + (space + 1),
      key = (n) => "ref" + (docs.indexOf(n) + 1);
    if (kind === "qmd")
      return download(
        base + ".qmd",
        `---\ntitle: ${JSON.stringify(m.name)}\nbibliography: ${base}.json\n---\n\n` +
          join(
            m.items.map(
              (x, i) =>
                `${i && m.items[i - 1].section === x.section ? "" : "## " + x.section + "\n\n"}**${roles()[x.role]}** ${x.text} [@${key(docs.find((n) => n.id === x.id))}]\n\n`,
            ),
          ),
      );
    if (kind === "bib")
      return download(
        base + ".json",
        JSON.stringify(
          docs.map((n) => ({
            id: key(n),
            type: docType(n)[0],
            publisher: n.publisher,
            title: n.title,
            DOI: B.doiOf(n),
            author: n.zAuthors?.map((a) =>
              a.includes(", ")
                ? {
                    family: a.split(", ")[0],
                    given: a.split(", ").slice(1).join(" "),
                  }
                : { literal: a },
            ),
            "container-title": n.journal,
            issued: n.zYear ? { "date-parts": [[+n.zYear]] } : undefined,
          })),
          null,
          2,
        ),
      );
    download(
      base + ".ris",
      join(
        docs.map(
          (n) =>
            [
              "TY  - " + docType(n)[1],
              "TI  - " + n.title,
              ...(n.zAuthors || []).map((a) => "AU  - " + a),
              "PY  - " + (n.zYear || ""),
              "JO  - " + (n.journal || ""),
              "DO  - " + B.doiOf(n),
              "ER  - \n",
            ].join("\n") + "\n",
        ),
      ),
    );
  }
  function stats() {
    const ids = visible,
      count = (fn) => ids.filter((i) => fn(rows[i], i)).length,
      dupes = new Map(),
      duplicates = new Set();
    for (const i of ids)
      for (const key of [
        rows[i].d,
        norm(papers[i].title).replace(/\W/g, ""),
      ].filter(Boolean)) {
        if (dupes.has(key)) {
          duplicates.add(i);
          duplicates.add(dupes.get(key));
        }
        dupes.set(key, i);
      }
    const rank = (arr, sorted = false) => {
      const a = new Map();
      for (const x of arr.filter(Boolean)) a.set(x, (a.get(x) || 0) + 1);
      const items = [...a]
        .sort(([x, i], [y, j]) => (sorted ? x - y : j - i))
        .slice(0, sorted ? 200 : 12);
      const max = Math.max(...items.map((x) => x[1]));
      return (
        join(
          items.map(
            ([x, v]) =>
              `<div class="cxBar" style="--pct:${(100 * v) / max}%">${esc(x)} <b>${v}</b></div>`,
          ),
        ) || "—"
      );
    };
    dialog(
      t("Indicateurs", "Analytics"),
      `<h3>${count((r) => r.refs.length)} / ${ids.length} ${t("avec au moins une référence connue", "with known references")}</h3>
 ${button("issues", t("Sans DOI", "Missing DOI") + " · " + count((r) => !r.d), 0)}${button("issues", t("Isolés", "Isolates") + " · " + count((r) => !r.links.length), 1)}${button("issues", t("Incomplets", "Incomplete") + " · " + count((r, i) => !r.y || !r.authors.length || !papers[i].summary), 2)}
 <details><summary>${t("Doublons possibles", "Possible duplicates")} · ${duplicates.size}</summary>${join([...duplicates].map((i) => paperBtn(i)))}</details>
 <h3>${t("Citations locales", "Local citations")}</h3>${join(
   [...ids]
     .sort((a, b) => rows[b].co.length - rows[a].co.length)
     .slice(0, 6)
     .filter((i) => rows[i].co.length)
     .map((i) => paperBtn(i, rows[i].co.length + " ×")),
 )}
 <h3>${t("Années", "Years")}</h3>${rank(
   ids.map((i) => rows[i].y),
   true,
 )}<h3>${names()[5]}</h3>${rank(ids.flatMap((i) => rows[i].authors))}<h3>${t("Revues", "Journals")}</h3>${rank(ids.map((i) => papers[i].journal))}<h3>${criteria().methods}</h3>${rank(ids.flatMap((i) => rows[i].methods))}
 <h3>${t("Évolution des thèmes", "Topic evolution")}</h3>` +
        join(
          [...new Set(ids.map((i) => rows[i].cluster))].map(
            (k) =>
              `<details><summary>${esc(term(k))}</summary>${rank(
                ids.filter((i) => rows[i].cluster === k).map((i) => rows[i].y),
                true,
              )}</details>`,
          ),
        ),
    );
  }

  function explore(i = -1) {
    const known = new Set(rows.map((r) => r.d)),
      ext = new Map();
    for (const j of visible)
      for (const d of rows[j].refs)
        if (!known.has(d) && d.startsWith("10.")) {
          if (!ext.has(d))
            ext.set(d, {
              doi: d,
              count: 0,
              groups: new Set(),
              source: papers[j].bibliography?.source || "Crossref",
            });
          const m = ext.get(d);
          m.count++;
          m.groups.add(rows[j].cluster);
        }
    hits = [...ext.values()]
      .sort((a, b) => b.count - a.count || b.groups.size - a.groups.size)
      .slice(0, 100);
    const query =
      rows[i]?.d || papers[i]?.title || clusters[0]?.terms.join(" ") || "";
    dialog(
      t("Découvrir", "Discover"),
      `<p>${t("DOI pour les citations entrantes ou mots-clés pour une recherche thématique. Crossref retrouve la notice du DOI.", "DOI for citing papers or keywords for topic search. Crossref retrieves the DOI record.")}</p>
 <details><summary>${t("Articles reliant plusieurs communautés", "Papers bridging communities")}</summary>${
   join(
     visible
       .map((i) => [
         i,
         new Set(
           rows[i].links
             .map((l) => rows[other(links[l], i)].cluster)
             .filter((k) => k !== rows[i].cluster),
         ).size,
       ])
       .filter((x) => x[1] > 0)
       .sort((a, b) => b[1] - a[1])
       .slice(0, 12)
       .map(([i, n]) => paperBtn(i, n + " ↗")),
   ) || "—"
 }</details>
 <input id="cxQ" value="${esc(query)}">${i >= 0 ? button("similar", t("Titre similaire", "Similar title"), i) : ""}${button("reviews", t("Revues et méta-analyses", "Reviews and meta-analyses"), i)}
 <select id="cxSource"><option>Auto</option><option>Crossref</option><option>PubMed</option><option>OpenAlex</option><option>Semantic Scholar</option><option>OpenCitations</option></select>
 <input type="password" id="cxToken" autocomplete="off" placeholder="${t("Clé facultative pour la source sélectionnée", "Optional key for selected source")}">
 ${button("query", t("Envoyer la requête", "Submit query"), "", "cxHot")}<p id="cxMsg">${ext.size} ${t("références hors bibliothèque · tri par fréquence puis communautés", "references outside your library · ranked by frequency then communities")}</p><div id="cxHits"></div>`,
    );
    showHits();
  }
  function showHits() {
    $("cxHits").innerHTML = join(
      hits.map(
        (m, k) =>
          `<section><small>${esc(m.source)} · ${esc(m.year || "")} ${m.count ? m.count + " × · " + m.groups.size + " " + names()[2] : ""}</small><h3>${esc(m.title || m.doi)}</h3>${esc((m.authors || []).slice(0, 5).join(" · "))}<p>${esc(m.journal)} ${esc(m.doi)}</p>${m.title ? button("importHit", t("Ajouter au projet", "Add locally"), k) + button("writeZ", "＋ Zotero", k) : button("resolve", "Crossref ↗", k)}</section>`,
      ),
    );
  }
  async function query(q, service, token) {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller,
      msg = $("cxMsg");
    msg.textContent = "…";
    const isDOI = /^10\.\d{4,9}\//.test(q),
      services =
        service === "Auto"
          ? [
              "Crossref",
              "OpenAlex",
              "Semantic Scholar",
              isDOI ? "OpenCitations" : "PubMed",
            ]
          : [service];
    const failures = [],
      seen = new Set(),
      result = await Promise.all(
        services.map(async (s) => {
          try {
            return await CXSources.search(
              s,
              q,
              signal,
              service === "Auto" ? "" : token,
            );
          } catch (e) {
            failures.push(s + " (" + e.message + ")");
            return [];
          }
        }),
      );
    if (signal.aborted || !msg.isConnected) return;
    hits = result.flat().filter((m) => {
      const key = norm(m.doi || m.title);
      return key && !seen.has(key) && seen.add(key);
    });
    msg.textContent =
      hits.length +
      " " +
      t("résultats", "results") +
      " · " +
      failures.join(" / ");
    showHits();
  }
  async function importHit(m) {
    const i = rows.findIndex(
      (r, j) =>
        (m.doi && r.d === norm(m.doi)) ||
        norm(papers[j].title) === norm(m.title),
    );
    if (
      i >= 0 &&
      !demo &&
      !confirm(
        t(
          "Compléter les champs vides de la notice locale ?",
          "Fill missing local fields?",
        ),
      )
    )
      return;
    await save((s) => {
      let n = !demo && i >= 0 ? s.nodes.find((n) => n.id === rows[i].id) : null;
      if (!n) {
        n = {
          id: "article_" + crypto.randomUUID(),
          title: m.title,
          type: "article",
          tags: [],
          notes: "",
          status: "to-check",
        };
        s.nodes.push(n);
      }
      n.doi ||= m.doi || "";
      n.zAuthors = n.zAuthors?.length ? n.zAuthors : m.authors || [];
      n.zYear ||= m.year || "";
      n.journal ||= m.journal || "";
      n.summary ||= m.abstract || "";
      n.url ||= m.url || "";
      n.reference ||= [n.zAuthors.join(", "), n.zYear, n.journal, n.doi]
        .filter(Boolean)
        .join(" · ");
      n.source = [n.source || (n.zKey ? "Zotero" : ""), m.source]
        .filter(Boolean)
        .join(" + ");
    });
    close();
    filter = {};
    scoped = false;
    view = 0;
    reload();
  }
  function importRIS() {
    const file = document.createElement("input");
    file.type = "file";
    file.accept = ".ris,.txt";
    file.onchange = async () => {
      try {
        if (!file.files[0]) return;
        const records = CXAnalysis.parseRIS(await file.files[0].text());
        const seen = new Set(),
          added = [];
        function novel(n) {
          const doi = B.doiOf(n).replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
          const key =
            norm(n.title) + "|" + (n.zYear || "") + "|" + norm(n.zAuthors?.[0]);
          if ((doi && seen.has(doi)) || seen.has(key)) return false;
          if (doi) seen.add(doi);
          seen.add(key);
          return true;
        }
        state().nodes.filter(B.isArticle).forEach(novel);
        for (const n of records) {
          if (!novel(n)) continue;
          n.id = "ris_" + crypto.randomUUID();
          n.zType =
            Object.keys(formats).find((k) => formats[k][1] === n.risType) ||
            "journalArticle";
          added.push(n);
        }
        if (!added.length)
          return alert(
            t(
              "Aucune nouvelle référence RIS avec un titre.",
              "No new titled RIS records.",
            ),
          );
        await save((next) => {
          next.nodes = next.nodes.concat(added);
        });
        view = 0;
        filter = {};
        scoped = false;
        focus = -1;
        reload();
      } catch (e) {
        alert(e.message);
      }
    };
    file.click();
  }
  function filters() {
    const counts = new Map();
    for (const row of rows)
      for (const term of row.concepts || [])
        counts.set(term, (counts.get(term) || 0) + 1);
    const concepts = [...counts]
      .filter((x) => x[1] > 1)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 200)
      .map((x) => x[0]);
    const methods = [...new Set(rows.flatMap((r) => r.methods))].sort();
    dialog(
      t("Filtres", "Filters"),
      `${button("all", t("Bibliothèque entière", "Whole library"))}${button("folders", t("Choisir les dossiers Zotero", "Select Zotero collections"))}
 <div class="cxRow"><input id="cxMin" type="number" placeholder="${t("De", "From")}" value="${filter.min || ""}"><input id="cxMax" type="number" placeholder="${t("À", "To")}" value="${filter.max || ""}"></div>
 <label><input id="cxOnlyArticles" type="checkbox" ${filter.articles ? "checked" : ""}> ${t("Articles uniquement", "Articles only")}</label>
 <select id="cxGroup">${options([names()[2], ...clusters.map((c, k) => term(k) + " (" + c.items.length + ")")], (filter.k ?? -1) + 1)}</select>
 <select id="cxConcept">${options([t("Termes du corpus", "Corpus terms"), ...concepts.map((x) => x + " (" + counts.get(x) + ")")], concepts.indexOf(filter.term) + 1)}</select>
 <select id="cxMethod">${options([criteria().methods, ...methods], methods.indexOf(filter.method) + 1)}</select>
 <select id="cxRead">${options([t("Lecture", "Reading"), ...status()], (filter.read ?? -1) + 1)}</select>${button("filter", t("Appliquer", "Apply"), "", "cxHot")}`,
    );
    $("cxConcept").dataset.list = JSON.stringify(concepts);
    $("cxMethod").dataset.list = JSON.stringify(methods);
  }
  function settings() {
    dialog(
      t("Réglages", "Settings") + " · " + scene.renderer,
      button("lang", en ? "Français" : "English") +
        button("dark", t("Clair / sombre", "Light / dark")) +
        `<label>${t("Couleurs", "Colors")}<select id="cxColor">${options([names()[2], t("Décennie", "Decade"), t("Lecture", "Reading")], prefs.color)}</select></label>
 <label>${t("Taille", "Size")}<select id="cxMetric">${options([t("Liens", "Degree"), names()[4], t("Uniforme", "Uniform")], prefs.metric)}</select></label>
 <select id="cxShape">${options([t("Cercles", "Circles"), t("Carrés", "Squares"), t("Losanges", "Diamonds")], prefs.shape)}</select>
 <label><input id="cxLabels" type="checkbox" ${prefs.labels ? "checked" : ""}> ${t("Libellés", "Labels")}</label>
 ${join(
   Object.entries({
     size: t("Échelle", "Scale"),
     resolution: "Louvain",
     limit: t("Voisins par article", "Neighbors per paper"),
     ...criteria(),
   })
     .filter(([k]) => k !== "archived")
     .map(
       ([k, s]) =>
         `<label class="cxRow">${s}<input id="cxW${k}" type="number" min="0" max="25" step=".1" value="${prefs.weights[k] ?? prefs[k]}"></label>`,
     ),
 )}
 <p>SPECTER · ${project().vectors?.length || 0} ${t("liens importés", "imported links")}</p>
 ${button("vectors", t("Importer les scores", "Import scores"))}${button("apply", t("Appliquer", "Apply"), "", "cxHot")}`,
    );
  }
  function more() {
    dialog(
      "Cognexus 10.0 β",
      button("install", t("Installer Cognexus", "Install Cognexus")) +
        button("zot", "Zotero") +
        button(
          "risImport",
          t("Importer une bibliographie RIS", "Import RIS library"),
        ) +
        button(
          "bulk",
          t(
            "Actualiser les références · Crossref",
            "Update references · Crossref",
          ),
        ) +
        button("backup", t("Sauvegarder le projet", "Back up project")) +
        button("load", t("Importer un projet", "Import project")) +
        button("editor", t("Éditeur avancé", "Advanced editor")) +
        button("settings", t("Réglages", "Settings")) +
        button("lang", en ? "Français" : "English") +
        button("reset", t("Réinitialiser", "Reset")),
    );
    window.CXInstall?.refresh();
  }
  const mapField=()=>demo?"sampleMaps10":"maps10";
  const savedMaps=()=>project()[mapField()]||[];
  function gallery(){
    const ids=visible.slice(galleryPage*600,galleryPage*600+600);
    const index=new Map(ids.map((id,i)=>[id,i]));
    const lines=links.filter(e=>match(e)&&index.has(e.a)&&index.has(e.b)).map(e=>({a:index.get(e.a),b:index.get(e.b)}));
    const cards=CXAtlas.labels(t).map(([name,hint],j)=>{
      const p=ids.map(i=>({i,label:short(i),r:9+Math.min(16,3*Math.sqrt(rows[i].links.length)),color:color(rows[i].cluster)}));
      CXAtlas.layout(j+8,p,lines,rows,focus);
      return button("view",CXAtlas.preview(p,lines)+"<strong>"+esc(name)+"</strong><small>"+esc(hint)+"</small>",8+j,"cxChoice");
    });
    const types=Object.entries(criteria()).filter(([k])=>links.some(e=>e.features[k]));
    dialog(t("Comparer les cartes","Compare maps"),`
      <label>${t("Liens du réseau à afficher","Network links to display")}
      <select id="cxRelation"><option value="">${t("Tous les liens","All links")}</option>${types.map(([k,label])=>'<option value="'+k+'" '+(relation===k?"selected":"")+'>'+esc(label)+'</option>').join("")}</select></label>
      <p>${ids.length} / ${visible.length} · ${lines.length} ${t("liens","links")} · ${t("Couleurs par communauté du réseau complet","Colours by full network community")}</p>
      ${visible.length>600?button("pageMaps","‹",Math.max(0,galleryPage-1))+t(" Aperçu par lots de 600 "," Preview by batches of 600 ")+button("pageMaps","›",Math.min(Math.ceil(visible.length/600)-1,galleryPage+1)):""}
      ${button("view","✧ "+names()[0],0,"cxHot")} ${button("start","＋ "+t("Créer","Create"))} ${button("share",t("Partager l’outil","Share app"))}
      ${button("keepView",t("Mémoriser la vue active","Save active view"))}
      ${savedMaps().map((m,k)=>'<div>'+button("recallView",esc(m.name)+" · "+m.ids.length,k)+button("forgetView","×",k)+'</div>').join("")}
      <div class="cxChoices">${cards.join("")}</div>`);
    $("cxRelation").onchange=e=>{relation=e.target.value;if(view!==0&&view<8)view=0;draw();gallery()};
  }
  function startMap(){
    pending=[];
    dialog(t("Créer une carte","Create a map"),`
    <p>${t("Collez un titre ou une idée par ligne. Ajoutez si besoin des mots-clés, un auteur et une année séparés par des barres verticales.","Paste one title or idea per line. Optionally add tags, an author and a year separated by vertical bars.")}</p>
    <p>${t("Essayer un exemple","Try an example")} · ${button("example",t("Arts","Arts"),0)}${button("example",t("Jardin","Garden"),1)}${button("example",t("Ville","City"),2)}</p>
    <textarea id="cxPaste" rows="6" aria-label="Texte / Text" placeholder="${t("Jazz | musique, improvisation&#10;Théâtre | improvisation&#10;Opéra | musique, théâtre","Jazz | music, improvisation&#10;Theatre | improvisation&#10;Opera | music, theatre")}"></textarea>
    ${button("checkPaste",t("Prévisualiser","Preview"),"","cxHot")}
    <p>TXT · CSV · TSV · BibTeX · RIS</p><input id="cxLocal" type="file" accept=".txt,.csv,.tsv,.bib,.bibtex,.ris">
    <p>${t("Ajout local à votre projet. La démo disparaît au premier ajout. Aucun compte requis.","Added to your local project. The demo disappears after the first addition. No account required.")}</p>
    <div id="cxPending" role="status"></div>`);
    $("cxPaste").oninput=()=>{pending=[];$("cxPending").replaceChildren()};
    $("cxLocal").onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      const target=$("cxPending");
      try{if(file.size>10000000)throw Error("10 MB max");
        const data=await file.text();if(target===$("cxPending"))checkPaste(data,file.name.split(".").pop().toLowerCase());
      }catch(err){target.textContent=err.message}
    };
  }
  function checkPaste(text,ext){
    const records=CXAtlas.parse(text,ext);
    const key=n=>n.doi?"doi:"+norm(n.doi):JSON.stringify([norm(n.title),n.zYear||"",n.zAuthors||[],n.tags||[],n.summary||""]);
    const seen=new Set(state().nodes.map(key));
    pending=records.filter(n=>{const k=key(n);if(seen.has(k))return false;seen.add(k);return true});
    $("cxPending").innerHTML="<p>"+pending.length+" / "+records.length+" · "+t("nouveaux éléments","new items")+"</p>"+pending.slice(0,5).map(n=>"<p>"+esc(n.title)+"</p>").join("")+(pending.length?button("appendMap",t("Ajouter au projet","Add to project"),"","cxHot"):t("Vérifiez les doublons ou la colonne titre.","Check for duplicates or a missing title column."));
  }

  async function action(a, v) {
    const i = Number(v);
    root.classList.toggle(
      "open",
      a === "menu" && !root.classList.contains("open"),
    );
    root.querySelector(".cxMenu").setAttribute("aria-expanded",String(root.classList.contains("open")));
    if (a === "menu") return;
    if (a === "install") {
      close();
      return window.CXInstall.install();
    }
    if (
      !ready &&
      !["zot", "more", "close", "backup", "reset", "load", "editor"].includes(a)
    )
      return;
    switch (a) {
      case "keepView":{
        const name=prompt(t("Nom de la vue","View name"),names()[view])?.trim();
        if(!name)return;
        const m={name,view,relation,focus:papers[focus]?.id,ids:visible.map(i=>papers[i].id)};
        await save(s=>(s.project[mapField()]??=[]).push(m));return gallery();
      }
      case "recallView":{
        const m=savedMaps()[i];
        view=names()[m.view]?m.view:0;relation=Object.hasOwn(criteria(),m.relation)?m.relation:"";
        focus=papers.findIndex(p=>p.id===m.focus);
        filter={reviewIds:new Set(m.ids)};scoped=false;close();draw();return;
      }
      case "forgetView":
        if(confirm(t("Oublier cette vue ?","Forget view?"))){await save(s=>s.project[mapField()].splice(i,1));gallery()}return;
      case "gallery":galleryPage=0;panelOff();return gallery();
      case "pageMaps":galleryPage=i;return gallery();
      case "clearRelation":relation="";return draw();
      case "start":return startMap();
      case "example":{
        const examples=[
          t("Jazz | scène, improvisation; musique/Opéra | scène, musique, voix/Théâtre | scène, improvisation/Chorale | voix, musique/Danse | scène, mouvement/Cinéma | mouvement, image/Photographie | image","Jazz | stage, improvisation, music/Opera | stage, music, voice/Theatre | stage, improvisation/Choir | voice, music/Dance | stage, motion/Cinema | motion, image/Photography | image"),
          t("Potager | compost, eau/Composteur | compost, déchets/Paillage | sol, eau/Mare | eau, biodiversité/Haie | oiseaux, biodiversité/Nichoir | oiseaux/Sol vivant | sol, compost","Vegetables | compost, water/Composter | compost, waste/Mulch | soil, water/Pond | water, biodiversity/Hedge | birds, biodiversity/Nest box | birds/Living soil | soil, compost"),
          t("Gare | train, bus/Centre | bus, vélo/Parc | vélo, marche/Université | train, vélo/Quai | marche, bateau/Port | bateau, train","Station | train, bus/Centre | bus, bicycle/Park | bicycle, walking/University | train, bicycle/Quay | walking, boat/Port | boat, train")
        ];
        $("cxPaste").value=examples[i].split("/").join("\n");return checkPaste($("cxPaste").value,"txt");
      }
      case "checkPaste":return checkPaste($("cxPaste").value,"txt");
      case "appendMap":
        if(!pending.length)return;
        await save(s=>{for(const n of pending)s.nodes.push({...n,id:"article_"+crypto.randomUUID()})});
        pending=[];close();filter={};scoped=false;relation="";view=0;return reload();
      case "share":{
        const url=location.protocol==="https:"&&location.hostname.endsWith(".github.io")
          ?new URL("./",location.href).href:"https://github.com/lucper01/Cognexus/tree/cognexus-10-beta";
        if(navigator.share)try{await navigator.share({title:"Cognexus",url});return}catch(err){if(err.name==="AbortError")return}
        dialog(t("Partager Cognexus","Share Cognexus"),'<p>'+t("Seule l’adresse de l’application est partagée. Votre projet reste local.","Only the app address is shared. Your project stays local.")+'</p><input readonly id="cxAddress" value="'+esc(url)+'">'+button("copyURL",t("Copier","Copy")));return;
      }
      case "copyURL":$("cxAddress").select();if(navigator.clipboard){await navigator.clipboard.writeText($("cxAddress").value);$("cxAddress").after(" ✓")}return;
      case "lab":
        close();panelOff();
        return CXLab.open({root,t,esc,state,save,papers,rows,visible,demo,importHit,detail,action,criteria,links,write(m){hits=[m];return action("writeZ","0")}});

      case "connections":
      case "connectPaper":
        close();
        panelOff();
        return CXConnections({
          root, t, esc, state, save, papers, visible, rows, links, demo,
          one: a === "connectPaper" ? i : null,
          zotero: B.launch, reload, backup: B.exportProject
        });
      case "research":
      case "researchPaper":
        close();
        panelOff();
        return CXResearch({
          root, t, esc, norm, papers, rows, visible, demo, state, save,
          initial: a === "researchPaper" ? 1 : i,
          add: a === "researchPaper" ? papers[i].id : null,
          galaxy(ids) {
            filter = { reviewIds: new Set(ids) };
            scoped = false;
            view = 0;
            focus = -1;
            draw();
          },
          async importRecords(records) {
            await save(next => next.nodes.push(...records));
            filter = {};
            scoped = false;
            view = 0;
            reload();
          }
        });
      case "close":
        close();
        break;
      case "dismiss":
        panelOff();
        break;
      case "view":
        close();
        panelOff();
        view = i;
        draw();
        break;
      case "all":
        relation="";
        close();
        panelOff();
        filter = {};
        scoped = false;
        view = 0;
        draw();
        break;
      case "group":
        filter.k = i;
        draw();
        break;
      case "folders":
        close();
        B.chooseFolders();
        break;
      case "filters":
        filters();
        break;
      case "filter":
        filter = {
          articles: $("cxOnlyArticles").checked,
          term: JSON.parse($("cxConcept").dataset.list)[
            +$("cxConcept").value - 1
          ],
          min: +$("cxMin").value,
          max: +$("cxMax").value,
          k: +$("cxGroup").value ? +$("cxGroup").value - 1 : null,
          method: JSON.parse($("cxMethod").dataset.list)[
            +$("cxMethod").value - 1
          ],
          read: +$("cxRead").value ? +$("cxRead").value - 1 : null,
        };
        close();
        panelOff();
        draw();
        break;
      case "plus":
        scene.zoom(1.3);
        break;
      case "minus":
        scene.zoom(0.77);
        break;
      case "fit":
        scene.fit();
        break;
      case "full":
        root.classList.toggle("wide");
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (root.classList.contains("wide"))
          await document.documentElement.requestFullscreen?.().catch(() => {});
        break;
      case "export":
        dialog(
          t("Exporter", "Export"),
          (view === 6 ? "" : button("svg", "SVG") + button("png", "PNG")) +
            button("print", "PDF") +
            button("backup", "JSON"),
        );
        break;
      case "svg":
        download("cognexus.svg", scene.svg(), "image/svg+xml");
        break;
      case "png": {
        const img = new Image();
        img.src = URL.createObjectURL(
          new Blob([scene.svg()], { type: "image/svg+xml" }),
        );
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.width * 2;
        canvas.height = img.height * 2;
        canvas
          .getContext("2d")
          .drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(img.src);
        canvas.toBlob((blob) => download("cognexus.png", blob));
        break;
      }
      case "print":
        close();
        window.print();
        break;
      case "more":
        more();
        break;
      case "settings":
        settings();
        break;
      case "lang":
        en = !en;
        localStorage.cxLanguage = en ? "en" : "fr";
        shell();
        draw();
        break;
      case "dark":
        prefs.dark = !prefs.dark;
        root.classList.toggle("light", !prefs.dark);
        localStorage.cx31 = JSON.stringify(prefs);
        draw();
        break;
      case "apply":
        for (const k of Object.keys(prefs.weights))
          prefs.weights[k] = Math.max(0, Math.min(25, +$("cxW" + k).value));
        for (const k of ["size", "resolution", "limit"])
          prefs[k] = Math.min(
            k === "limit" ? 25 : 4,
            Math.max(k === "limit" ? 1 : 0.2, +$("cxW" + k).value),
          );
        prefs.limit = Math.round(prefs.limit);
        prefs.color = +$("cxColor").value;
        prefs.metric = +$("cxMetric").value;
        prefs.shape = +$("cxShape").value;
        prefs.labels = $("cxLabels").checked;
        localStorage.cx31 = JSON.stringify(prefs);
        close();
        delete filter.k;
        reload();
        break;
      case "vectors":
        $("cxVec").click();
        break;
      case "zot":
        close();
        panelOff();
        $("cxFind").value = "";
        B.launch();
        break;
      case "risImport":
        close();
        importRIS();
        break;
      case "bulk":
        close();
        if (
          !demo &&
          confirm(t("Envoyer les DOI à Crossref ?", "Send DOIs to Crossref?"))
        ) {
          $("cxExtra").checked = false;
          $("useCrossref").checked = true;
          $("linkAll").click();
        }
        break;
      case "editor":
        close();
        document.body.classList.remove("cx-active");
        B.sync();
        B.editor(v ? papers[i]?.id : null);
        break;
      case "load":
        close();
        if (
          demo ||
          confirm(t("Remplacer le projet actif ?", "Replace current project?"))
        ) {
          filter = {};
          scoped = false;
          $("importInput").click();
        }
        break;
      case "backup":
        B.exportProject();
        break;
      case "reset":
        close();
        filter = {};
        scoped = false;
        space = 0;
        view = 0;
        $("resetMenu").click();
        break;
      case "paper":
        close();
        detail(i);
        break;
      case "pair":
        pair(...v.split(",").map(Number));
        break;
      case "stats":
        stats();
        break;
      case "issues":
        close();
        list(
          visible.filter(
            (j) =>
              [
                !rows[j].d,
                !rows[j].links.length,
                !rows[j].y || !rows[j].authors.length || !papers[j].summary,
              ][i],
          ),
          t("À vérifier", "Review"),
        );
        break;
      case "sheet":
        sheet(i);
        break;
      case "annotations":
        await annotations(i);
        break;
      case "translate": {
        if (!window.Translator)
          throw Error(
            t(
              "Traduction locale indisponible sur ce navigateur.",
              "Local translation unavailable in this browser.",
            ),
          );
        const out = $("cxTranslated"),
          tr = await Translator.create({
            sourceLanguage: en ? "fr" : "en",
            targetLanguage: en ? "en" : "fr",
          });
        out.textContent = await tr.translate(papers[i].summary);
        tr.destroy();
        break;
      }
      case "saveSheet": {
        const review = {
          status: +$("cxStatus").value,
          annotations: $("cxNotes")?.textContent,
        };
        for (const k of Object.keys(fieldNames()))
          review[k] = $("cx_" + k).value;
        await save((s) => {
          const n = s.nodes.find((n) => n.id === papers[i].id);
          n.review = review;
          n.notes = review.notes;
        });
        close();
        reload();
        break;
      }
      case "spaces":
        manuscript();
        break;
      case "addspace":
        argument(i);
        break;
      case "newSpace": {
        const name = $("cxName").value.trim();
        if (name && !demo)
          await changeSpaces((m) => {
            space = m.length;
            m.push({ name, items: [] });
          });
        break;
      }
      case "editarg":
        argument(
          papers.findIndex((n) => n.id === spaces()[space].items[i].id),
          i,
        );
        break;
      case "saveArg":
        await changeSpaces((m) => {
          const original = i >= 0 ? m[space].items[i] : null;
          const missing = original && !papers.some((n) => n.id === original.id);
          const which = +$("cxDoc").value;
          const id =
            missing && which === 0
              ? original.id
              : papers[which - (missing ? 1 : 0)].id;
          if (i >= 0) m[space].items.splice(i, 1);
          const prev = space;
          space = +$("cxDest").value;
          const items = m[space].items;
          items.splice(i >= 0 && space === prev ? i : items.length, 0, {
            id,
            section: $("cxSection").value,
            role: +$("cxRole").value,
            text: $("cxArg").value,
          });
        });
        break;
      case "remove":
      case "up":
      case "down":
        await changeSpaces((m) => {
          const arr = m[space].items,
            x = arr.splice(i, 1)[0];
          if (a !== "remove")
            arr.splice(Math.max(0, i + (a === "up" ? -1 : 1)), 0, x);
        });
        break;
      case "ris":
      case "qmd":
      case "bib":
        write(a);
        break;
      case "discover":
        explore(v === "" ? -1 : i);
        break;
      case "similar":
        $("cxQ").value = papers[i].title;
        break;
      case "reviews":
        $("cxQ").value =
          (i >= 0 ? papers[i].title : clusters[0]?.terms.join(" ") || "") +
          " systematic review meta-analysis";
        break;
      case "resolve": {
        const original = hits[i];
        const [m] = await CXSources.search(
          "Crossref",
          original.doi,
          AbortSignal.timeout(18000),
        );
        if (hits[i] === original && m?.title) {
          Object.assign(original, m);
          showHits();
        }
        break;
      }
      case "query": {
        const token = $("cxToken").value.trim();
        $("cxToken").value = "";
        if ($("cxQ").value.trim())
          await query($("cxQ").value.trim(), $("cxSource").value, token);
        break;
      }
      case "importHit":
        await importHit(hits[i]);
        break;
      case "writeZ":
        dialog(
          "Zotero",
          `<p>${esc(hits[i].title)}</p><p>${t("Créer cet article dans la bibliothèque personnelle ?", "Create this article in your personal library?")}</p><input type="password" autocomplete="off" id="cxWrite" placeholder="${t("Clé avec droit d’écriture", "Write key")}">${button("confirmZ", t("Confirmer l’ajout", "Confirm addition"), i, "cxHot")}`,
        );
        break;
      case "confirmZ": {
        const key = $("cxWrite").value.trim();
        $("cxWrite").value = "";
        if (key) {
          const id = await CXSources.zotero(key, hits[i]);
          dialog("Zotero", "✓ " + esc(id));
        }
        break;
      }
    }
  }
  root.onclick = async (e) => {
    const b = e.target.closest("button[data-a]");
    if (!b) return;
    b.disabled = true;
    try {
      await action(b.dataset.a, b.dataset.v);
    } catch (err) {
      alert(err.message);
    } finally {
      b.disabled = false;
    }
  };
  back.onclick = () => {
    document.body.classList.add("cx-active");
    reload();
  };
  shell();
  reload();
  CXLab.watch({state,save,root,t});
  return {
    reload,
    select(id) {
      const i = papers.findIndex((n) => n.id === id);
      if (!ready || i < 0) return;
      scoped = false;
      filter = {};
      view = 0;
      focus = i;
      draw();
      detail(i);
    },
    selectedFolders() {
      scoped = !!B.scope();
      view = 0;
      filter = {};
      draw();
    },
  };
};

