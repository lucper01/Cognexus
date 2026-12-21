(() => {
  "use strict";

  const STORAGE_KEY = "cognexus.project.v1";
  const THEME_KEY = "cognexus.theme";

  const TYPES = {
    collection: { label: "Collection", color: "#eb705c", shape: "round-rectangle" },
    concept:    { label: "Concept", color: "#8063ed", shape: "ellipse" },
    article:    { label: "Article", color: "#3785dc", shape: "round-rectangle" },
    hypothesis: { label: "Hypothèse", color: "#d8932d", shape: "diamond" },
    experiment: { label: "Expérience", color: "#0da999", shape: "hexagon" },
    result:     { label: "Résultat", color: "#cf519e", shape: "round-rectangle" },
    section:    { label: "Section", color: "#7880a6", shape: "rectangle" }
  };

  const STATUS_LABELS = {
    established: "Établi",
    hypothetical: "Hypothétique",
    "to-check": "À vérifier"
  };

  const $ = (id) => document.getElementById(id);
  const uid = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  let state = loadState();
  let selectedNodeId = null;
  let editingNewNode = false;
  let activeTypes = new Set(Object.keys(TYPES));
  let deferredInstallPrompt = null;
  let toastTimer = null;
  let cy = null;

  function freshState() {
    return {
      schemaVersion: 1,
      project: {
        name: "Mon projet de recherche",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      nodes: [],
      edges: []
    };
  }

  function demoState() {
    const s = freshState();
    s.project.name = "Exemple Cognexus";
    s.nodes = [
      { id: "demo_concept", title: "Concept central", type: "concept", status: "established", summary: "Phénomène théorique au cœur du projet.", tags: ["théorie"], reference: "", url: "", notes: "" },
      { id: "demo_article", title: "Article fondateur", type: "article", status: "established", summary: "Référence qui définit le cadre initial.", tags: ["bibliographie"], reference: "Auteur et al. (2024)", url: "", notes: "" },
      { id: "demo_hypothesis", title: "Hypothèse principale", type: "hypothesis", status: "hypothetical", summary: "Prédiction dérivée du cadre théorique.", tags: ["hypothèse"], reference: "", url: "", notes: "" },
      { id: "demo_experiment", title: "Expérience 1", type: "experiment", status: "established", summary: "Paradigme utilisé pour tester l’hypothèse.", tags: ["méthode"], reference: "", url: "", notes: "" },
      { id: "demo_result", title: "Résultat principal", type: "result", status: "to-check", summary: "Résultat à interpréter et à relier au cadre théorique.", tags: ["résultat"], reference: "", url: "", notes: "" },
      { id: "demo_section", title: "Discussion générale", type: "section", status: "hypothetical", summary: "Section du manuscrit dans laquelle le résultat sera discuté.", tags: ["manuscrit"], reference: "", url: "", notes: "" }
    ];
    s.edges = [
      { id: "e1", source: "demo_article", target: "demo_concept", relation: "supports", label: "soutient" },
      { id: "e2", source: "demo_concept", target: "demo_hypothesis", relation: "derived from", label: "fonde" },
      { id: "e3", source: "demo_experiment", target: "demo_hypothesis", relation: "tests", label: "teste" },
      { id: "e4", source: "demo_result", target: "demo_experiment", relation: "derived from", label: "issu de" },
      { id: "e5", source: "demo_result", target: "demo_section", relation: "discussed in", label: "discuté dans" }
    ];
    return s;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return freshState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) return freshState();
      return parsed;
    } catch {
      return freshState();
    }
  }

  function saveState(message = "Sauvegardé localement") {
    state.project.updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    $("saveState").textContent = message;
    window.setTimeout(() => $("saveState").textContent = "Sauvegardé localement", 1000);
  }

  function init() {
    populateNodeTypes();
    renderTypeFilters();
    bindUI();
    applyTheme(localStorage.getItem(THEME_KEY) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
    $("projectName").value = state.project.name || "Mon projet de recherche";

    if (typeof cytoscape !== "function") {
      $("emptyState").classList.add("visible");
      $("emptyState").querySelector("h2").textContent = "Impossible de charger le moteur du graphe";
      $("emptyState").querySelector("p").textContent = "Vérifiez la connexion réseau puis rechargez la page.";
      return;
    }

    cy = cytoscape({
      container: $("cy"),
      elements: graphElements(),
      minZoom: 0.008,
      maxZoom: 2.8,
      wheelSensitivity: 0.18,
      style: graphStyle(),
      layout: state.nodes.length>120 ? {name:"preset"} : { name: "cose", animate: false, fit: true, padding: 70, nodeRepulsion: 420000, idealEdgeLength: 125 }
    });

    cy.on("tap", "node", (evt) => openNode(evt.target.id()));
    cy.on("tap", (evt) => {
      if (evt.target === cy) closeInspector();
    });
    cy.on("dbltap", "node", (evt) => openNode(evt.target.id()));

    refreshAll(state.nodes.length>120);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  function graphElements() {
    const valid = new Set(state.nodes.map(n=>n.id));
    const nodes = state.nodes.map(n => ({
      data: {
        id: n.id,
        label: n.title?.length>80?n.title.slice(0,77)+"…":n.title || "Sans titre",
        type: n.type,
        status: n.status,
        color: TYPES[n.type]?.color || "#6a756f",
        shape: TYPES[n.type]?.shape || "ellipse"
      }
    }));
    const edges = state.edges
      .filter(e => valid.has(e.source) && valid.has(e.target))
      .map(e => ({ data: { id: e.id, source: e.source, target: e.target, label: e.label || e.relation || "lié à" } }));
    return [...nodes, ...edges];
  }

  function graphStyle() {
    return [
      {
        selector: "node",
        style: {
          "background-color": "data(color)",
          "shape": "data(shape)",
          "label": "data(label)",
          "color": getComputedStyle(document.documentElement).getPropertyValue("--text").trim(),
          "font-size": 11,
          "font-weight": 600,
          "text-wrap": "wrap",
          "text-max-width": 125,
          "text-valign": "bottom",
          "text-margin-y": 9,
          "width": 42,
          "height": 42,
          "border-width": 2,
          "border-color": "data(color)",
          "overlay-opacity": 0
        }
      },
      {
        selector: "node:selected",
        style: {
          "border-width": 5,
          "border-color": getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
          "width": 48,
          "height": 48
        }
      },
      {
        selector: "edge",
        style: {
          "width": 1.5,
          "line-color": getComputedStyle(document.documentElement).getPropertyValue("--edge").trim(),
          "target-arrow-color": getComputedStyle(document.documentElement).getPropertyValue("--muted").trim(),
          "target-arrow-shape": "triangle",
          "curve-style": "bezier",
          "label": "data(label)",
          "font-size": 8,
          "color": getComputedStyle(document.documentElement).getPropertyValue("--muted").trim(),
          "text-background-color": getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(),
          "text-background-opacity": 0.9,
          "text-background-padding": 3,
          "text-rotation": "autorotate",
          "arrow-scale": .75
        }
      },
      { selector: ".filtered", style: { "display": "none" } }
    ];
  }

  function populateNodeTypes() {
    $("nodeType").innerHTML = Object.entries(TYPES)
      .map(([value, meta]) => `<option value="${value}">${meta.label}</option>`).join("");
  }

  function renderTypeFilters() {
    const counts = Object.fromEntries(Object.keys(TYPES).map(k => [k, 0]));
    state.nodes.forEach(n => { if (counts[n.type] !== undefined) counts[n.type]++; });
    $("typeFilters").innerHTML = Object.entries(TYPES).map(([type, meta]) => `
      <button class="type-filter ${activeTypes.has(type) ? "" : "inactive"}" type="button" aria-pressed="${activeTypes.has(type)}" data-type="${type}">
        <span class="type-filter-left"><span class="type-dot" style="background:${meta.color}"></span>${meta.label}</span>
        <span class="type-count">${counts[type]}</span>
      </button>`).join("");
    $("typeFilters").querySelectorAll(".type-filter").forEach(btn => {
      btn.addEventListener("click", () => {
        const type = btn.dataset.type;
        activeTypes.has(type) ? activeTypes.delete(type) : activeTypes.add(type);
        renderTypeFilters();
        $("typeFilters").querySelector('[data-type="'+type+'"]').focus({preventScroll:true});
        applyFilters();
      });
    });
  }

  function mergeLibrary(base, user, collections, records) {
    const next = structuredClone(base);
    const prefix = 'zt_'+user+'_';
    const nodes = new Map(next.nodes.map(n=>[n.id,n]));
    const edges = new Set(next.edges.map(e=>e.source+'|'+e.target+'|'+e.relation));
    function add(id,type,title,data={}) {
      if(nodes.has(id)) return;
      const n={id,type,title,status:'to-check',tags:[],notes:'',reference:'',summary:'',url:'',...data};
      next.nodes.push(n); nodes.set(id,n);
    }
    function link(source,target,relation,label) {
      const key=source+'|'+target+'|'+relation;
      if(source===target||edges.has(key)||!nodes.has(target)||!nodes.has(source))return;
      edges.add(key);next.edges.push({id:uid('edge'),source,target,relation,label});
    }
    const root=prefix+'root', folder=k=>prefix+'c_'+k, item=k=>prefix+'i_'+k;
    add(root,'collection','Ma bibliothèque Zotero');
    for(const c of collections)add(folder(c.key),'collection',c.name);
    for(const c of collections)link(folder(c.key),nodes.has(folder(c.parentCollection))?folder(c.parentCollection):root,'zfolder','sous-collection');
    const docs=records.filter(r=>!['note','attachment','annotation'].includes(r.itemType)&&r.key);
    for(const r of docs) {
      const authors=(r.creators||[]).map(a=>a.name||a.lastName).filter(Boolean).join(', ');
      const ref=[authors,r.date,r.publicationTitle,r.DOI].filter(Boolean).join(' · ');
      const tags=(r.tags||[]).map(t=>t.tag).filter(Boolean);
      add(item(r.key),'article',r.title||r.shortTitle||r.key,{tags,reference:ref,url:'https://www.zotero.org/users/'+user+'/items/'+r.key,summary:(r.abstractNote||'').slice(0,480)});
      const groups=(r.collections||[]).map(folder).filter(id=>nodes.has(id));
      for(const id of groups.length?groups:[root])link(item(r.key),id,'zmember','appartient à');
    }
    for(const r of docs) {
      const rel=r.relations?.['dc:relation']||[];
      for(const uri of [].concat(rel)){
        const key=String(uri).split('/').pop();
        if(!String(uri).endsWith('/users/'+user+'/items/'+key))continue;
        if(!edges.has(item(key)+'|'+item(r.key)+'|zrelated'))link(item(r.key),item(key),'zrelated','associé dans Zotero');
      }
    }
    return next;
  }

  async function readLibrary(key,signal,progress) {
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    async function get(path,retries=2){
      const res=await fetch('https://api.zotero.org/'+path,{headers:{'Zotero-API-Key':key,'Zotero-API-Version':'3'},signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
      if([429,503].includes(res.status)&&retries>0) {
        progress('Zotero est occupé. Nouvelle tentative…');
        await wait(1000*(Number(res.headers.get('Retry-After'))||5));
        return get(path,retries-1);
      }
      if(!res.ok)throw new Error([401,403,404].includes(res.status)?'access':'network');
      const data=await res.json();
      const delay=Number(res.headers.get('Backoff'));
      if(delay>0)await wait(delay*1000);
      return data;
    }
    const {userID,access}=await get('keys/current');
    if(!/^\d+$/.test(userID)||!access?.user?.library)throw new Error('access');
    async function pages(path,label){
      const all=[];
      for(;;){
        const page=await get('users/'+userID+'/'+path+'?limit=100&start='+all.length+'&include=data');
        if(!Array.isArray(page))throw new Error('network');
        for(const entry of page)all.push(entry.data);
        progress(label+' · '+all.length);
        if(page.length<100)return all;
      }
    }
    return [userID,await pages('collections','Collections'),await pages('items/top','Documents')];
  }

  function setupZotero(){
    const btn=document.createElement('button');
    btn.id="zoteroBtn";
    btn.className='button primary';btn.textContent='Zotero';btn.type='button';
    $('themeBtn').before(btn);
    const dialog=document.createElement('dialog');
    dialog.className='dialog';
    dialog.innerHTML=`<form autocomplete="off">
      <div class="dialog-header"><h2>Relier ma bibliothèque</h2><button class="icon-button" type="button" aria-label="Fermer">×</button></div>
      <div>Les collections, sous-collections, références et liens « Connexe » seront ajoutés au projet local. Les fiches existantes seront conservées.</div>
      <label><span>Clé API Zotero personnelle</span><input type="password" autocomplete="off" required placeholder="Coller la clé ici" spellcheck="false"></label>
      <a style="color:var(--accent)" href="https://www.zotero.org/settings/keys/new" target="_blank" rel="noreferrer">Créer une clé en lecture seule ↗</a>
      <small>Autoriser la lecture de la bibliothèque personnelle. La clé est transmise uniquement à Zotero. Les métadonnées importées restent dans le navigateur et figurent dans les exports du projet.</small>
      <div role="status"></div><button class="button primary" type="submit">Générer le graphe</button></form>`;
    document.body.append(dialog);
    const form=dialog.querySelector('form'),input=form.querySelector('input'),submit=form.querySelector('[type=submit]');
    let controller;
    const say=t=>dialog.querySelector('[role=status]').textContent=t;
    btn.onclick=()=>{say('');dialog.showModal();input.focus()};
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.onclose=()=>{controller?.abort();input.value='';submit.disabled=false};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!cy)return say('Le moteur graphique est indisponible. Recharge la page en ligne.');
      const key=input.value.trim();input.value='';
      if(!key||submit.disabled)return;
      controller=new AbortController();
      const {signal}=controller;
      submit.disabled=true;say('Connexion à Zotero…');
      try{
        // Older offline workers cached every GET, including cross-origin requests.
        const worker=navigator.serviceWorker?.controller;
        if(worker){
          const ready=await new Promise(resolve=>{
            const channel=new MessageChannel();
            channel.port1.onmessage=e=>resolve(e.data==='bypass');
            worker.postMessage('zotero-cache-policy',[channel.port2]);
            setTimeout(()=>resolve(false),1800);
          });
          if(!ready)return say('Actualisez Cognexus pour appliquer la mise à jour du cache avant de réessayer.');
        }
        const data=await readLibrary(key,signal,t=>{if(!signal.aborted)say(t)});
        if(signal.aborted)return;
        const next=mergeLibrary(state,...data);
        const count=next.nodes.length-state.nodes.length;
        next.project.updatedAt=new Date().toISOString();
        localStorage.setItem(STORAGE_KEY,JSON.stringify(next));
        state=next;
        $('searchInput').value='';activeTypes=new Set(Object.keys(TYPES));
        closeInspector();refreshAll(true);dialog.close();toast(count+' nouveaux nœuds · Zotero');
      }catch(err){
        if(!signal.aborted)say(err.name==='QuotaExceededError'?'Stockage local insuffisant. Exportez votre projet avant de libérer de l’espace.':err.message==='access'?'Clé refusée ou lecture de la bibliothèque personnelle non autorisée.':'Import interrompu. Vérifiez la connexion à Zotero puis réessayez.');
      }finally{if(!signal.aborted)submit.disabled=false}
    };
  }

  function setupNavigation(){
    const drawer=$('drawer'), menu=$('menuBtn'), sidebar=document.querySelector('.sidebar');
    const actions=document.querySelector('.topbar-actions'), header=document.querySelector('.topbar');
    const compact=matchMedia('(max-width: 980px)');
    const files=[$('installBtn'),$('exportBtn'),document.querySelector('.file-button')];
    const trigger=id=>()=>$(id).click();
    $('centerGraph').onclick=trigger('fitBtn');
    $('tryDemo').onclick=trigger('demoBtn');
    menu.onclick=()=>{drawer.showModal();menu.setAttribute('aria-expanded','true');drawer.scrollTop=0};
    drawer.onclose=()=>menu.setAttribute('aria-expanded','false');
    $('hideMenu').onclick=()=>drawer.close();
    drawer.onclick=e=>{
      if(e.target===drawer && e.clientX>drawer.getBoundingClientRect().right)drawer.close();
    };
    drawer.addEventListener('click',e=>{
      if(e.target.closest('#newEdgeBtn,#fitBtn,#layoutBtn,#demoBtn,#clearBtn,#exportBtn,#installBtn'))drawer.close();
    },true);
    $('importInput').addEventListener('change',()=>drawer.close());
    function arrange(){
      if(drawer.open)drawer.close();
      if(compact.matches){
        drawer.append(sidebar);
        $('fileTools').append(...files);
        $('centerGraph').before($('zoteroBtn'),$('newNodeBtn'));
      }else{
        header.after(sidebar);
        actions.append(files[0],$('zoteroBtn'),$('themeBtn'),...files.slice(1),$('newNodeBtn'));
      }
      requestAnimationFrame(()=>cy?.resize());
    }
    compact.addEventListener('change',arrange);
    arrange();
  }

  function bindUI() {
    setupZotero();
    setupNavigation();
    $("newNodeBtn").addEventListener("click", newNode);
    $("emptyAddBtn").addEventListener("click", newNode);
    $("closeInspectorBtn").addEventListener("click", closeInspector);
    $("nodeForm").addEventListener("submit", saveNodeFromForm);
    $("deleteNodeBtn").addEventListener("click", deleteSelectedNode);
    $("newEdgeBtn").addEventListener("click", () => openEdgeDialog());
    $("connectFromNodeBtn").addEventListener("click", () => openEdgeDialog(selectedNodeId));
    $("closeEdgeDialogBtn").addEventListener("click", () => $("edgeDialog").close());
    $("cancelEdgeBtn").addEventListener("click", () => $("edgeDialog").close());
    $("edgeForm").addEventListener("submit", saveEdgeFromForm);
    $("layoutBtn").addEventListener("click", runLayout);
    $("fitBtn").addEventListener("click", () => cy?.fit(cy.elements(":visible"), 60));
    $("allTypesBtn").addEventListener("click", () => {
      activeTypes = new Set(Object.keys(TYPES));
      renderTypeFilters();
      applyFilters();
    });
    $("searchInput").addEventListener("input", ()=>{applyFilters(); if(state.nodes.length>120&&cy?.nodes(':visible').length)cy.fit(cy.elements(':visible'),60)});
    $("projectName").addEventListener("change", (e) => {
      state.project.name = e.target.value.trim() || "Mon projet de recherche";
      saveState();
    });
    $("exportBtn").addEventListener("click", exportProject);
    $("importInput").addEventListener("change", importProject);
    $("themeBtn").addEventListener("click", toggleTheme);
    $("demoBtn").addEventListener("click", loadDemo);
    $("clearBtn").addEventListener("click", clearProject);
    $("installBtn").addEventListener("click", installApp);

    window.addEventListener("beforeinstallprompt", e => {
      e.preventDefault();
      deferredInstallPrompt = e;
      $("installBtn").classList.remove("hidden");
    });
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      $("installBtn").classList.add("hidden");
      toast("Cognexus est installé.");
    });

    document.addEventListener("keydown", e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        $("searchInput").focus();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        newNode();
      }
      if (e.key === "Escape") {
        closeInspector();
        if ($("edgeDialog").open) $("edgeDialog").close();
      }
    });
  }

  function refreshAll(relayout = false) {
    renderTypeFilters();
    $("nodeCount").textContent = state.nodes.length;
    $("edgeCount").textContent = state.edges.length;
    $("emptyState").classList.toggle("visible", state.nodes.length === 0);

    if (cy) {
      const positions = new Map(cy.nodes().map(n => [n.id(), n.position()]));
      cy.elements().remove();
      cy.add(graphElements());
      if (!relayout) {
        cy.nodes().forEach(n => {
          const p = positions.get(n.id());
          if (p) n.position(p);
        });
      }
      cy.style(graphStyle());
      applyFilters();
      if (relayout && state.nodes.length) runLayout();
    }
    updateVisibleCount();
  }

  function applyFilters() {
    if (!cy) return;
    const q = normalize($("searchInput").value.trim());
    const byId=new Map(state.nodes.map(n=>[n.id,n]));
    cy.batch(() => {
      cy.nodes().forEach(el => {
        const n = byId.get(el.id());
        const haystack = normalize([
          n?.title, n?.summary, n?.reference, n?.notes, ...(n?.tags || [])
        ].filter(Boolean).join(" "));
        const hidden = !n || !activeTypes.has(n.type) || (q && !haystack.includes(q));
        el.toggleClass("filtered", hidden);
      });
      cy.edges().forEach(edge => {
        const hidden = edge.source().hasClass("filtered") || edge.target().hasClass("filtered");
        edge.toggleClass("filtered", hidden);
      });
    });
    updateVisibleCount();
  }

  function updateVisibleCount() {
    if (!cy) {
      $("visibleCount").textContent = "0 nœud visible";
      return;
    }
    const count = cy.nodes().filter(n => !n.hasClass("filtered")).length;
    $("visibleCount").textContent = `${count} nœud${count > 1 ? "s" : ""} visible${count > 1 ? "s" : ""}`;
  }

  function newNode() {
    editingNewNode = true;
    selectedNodeId = null;
    $("inspectorMode").textContent = "Nouveau nœud";
    $("inspectorTitle").textContent = "Créer";
    $("nodeForm").reset();
    $("nodeType").value = "concept";
    $("nodeStatus").value = "established";
    $("deleteNodeBtn").classList.add("hidden");
    $("connectionsPanel").classList.add("hidden");
    $("inspector").scrollTop=0;
    $("inspector").classList.add("open");
    setTimeout(() => $("nodeTitle").focus(), 60);
  }

  function openNode(id) {
    const n = state.nodes.find(item => item.id === id);
    if (!n) return;
    editingNewNode = false;
    selectedNodeId = id;
    $("inspectorMode").textContent = TYPES[n.type]?.label || "Nœud";
    $("inspectorTitle").textContent = n.title || "Sans titre";
    $("nodeTitle").value = n.title || "";
    $("nodeType").value = n.type || "concept";
    $("nodeStatus").value = n.status || "established";
    $("nodeSummary").value = n.summary || "";
    $("nodeTags").value = (n.tags || []).join(", ");
    $("nodeReference").value = n.reference || "";
    $("nodeUrl").value = n.url || "";
    $("nodeNotes").value = n.notes || "";
    $("deleteNodeBtn").classList.remove("hidden");
    $("connectionsPanel").classList.remove("hidden");
    renderConnections(n.id);
    $("inspector").scrollTop=0;
    $("inspector").classList.add("open");
  }

  function closeInspector() {
    $("inspector").classList.remove("open");
    if (cy) cy.$(":selected").unselect();
  }

  function saveNodeFromForm(e) {
    e.preventDefault();
    const title = $("nodeTitle").value.trim();
    if (!title) return;
    const data = {
      title,
      type: $("nodeType").value,
      status: $("nodeStatus").value,
      summary: $("nodeSummary").value.trim(),
      tags: $("nodeTags").value.split(",").map(x => x.trim()).filter(Boolean),
      reference: $("nodeReference").value.trim(),
      url: $("nodeUrl").value.trim(),
      notes: $("nodeNotes").value.trim()
    };

    if (editingNewNode) {
      const id = uid("node");
      state.nodes.push({ id, ...data });
      selectedNodeId = id;
      editingNewNode = false;
      saveState("Nœud créé");
      refreshAll(true);
      openNode(id);
      toast("Nœud créé.");
    } else {
      const index = state.nodes.findIndex(n => n.id === selectedNodeId);
      if (index < 0) return;
      state.nodes[index] = { ...state.nodes[index], ...data };
      saveState("Modifications enregistrées");
      refreshAll(false);
      openNode(selectedNodeId);
      toast("Modifications enregistrées.");
    }
  }

  function deleteSelectedNode() {
    if (!selectedNodeId) return;
    const n = state.nodes.find(item => item.id === selectedNodeId);
    if (!n || !confirm(`Supprimer « ${n.title} » et toutes ses relations ?`)) return;
    state.nodes = state.nodes.filter(item => item.id !== selectedNodeId);
    state.edges = state.edges.filter(e => e.source !== selectedNodeId && e.target !== selectedNodeId);
    selectedNodeId = null;
    saveState("Nœud supprimé");
    closeInspector();
    refreshAll(false);
    toast("Nœud supprimé.");
  }

  function renderConnections(id) {
    const related = state.edges.filter(e => e.source === id || e.target === id);
    if (!related.length) {
      $("connectionsList").innerHTML = '<p class="save-state">Aucune relation pour ce nœud.</p>';
      return;
    }
    $("connectionsList").innerHTML = related.map(e => {
      const outgoing = e.source === id;
      const otherId = outgoing ? e.target : e.source;
      const other = state.nodes.find(n => n.id === otherId);
      return `<div class="connection-item"><strong>${escapeHtml(other?.title || "Nœud inconnu")}</strong><span>${outgoing ? "→" : "←"} ${escapeHtml(e.label || e.relation || "lié à")}</span></div>`;
    }).join("");
  }

  function openEdgeDialog(sourceId = null) {
    if (state.nodes.length < 2) {
      toast("Ajoutez au moins deux nœuds.");
      return;
    }
    const options = state.nodes.map(n => `<option value="${n.id}">${escapeHtml(n.title)}</option>`).join("");
    $("edgeSource").innerHTML = options;
    $("edgeTarget").innerHTML = options;
    $("edgeLabel").value = "";
    $("edgeRelation").value = "related to";
    if (sourceId && state.nodes.some(n => n.id === sourceId)) $("edgeSource").value = sourceId;
    const firstTarget = state.nodes.find(n => n.id !== $("edgeSource").value);
    if (firstTarget) $("edgeTarget").value = firstTarget.id;
    $("edgeDialog").showModal();
  }

  function saveEdgeFromForm(e) {
    e.preventDefault();
    const source = $("edgeSource").value;
    const target = $("edgeTarget").value;
    if (source === target) {
      toast("La source et la cible doivent être différentes.");
      return;
    }
    const relation = $("edgeRelation").value;
    const label = $("edgeLabel").value.trim() || $("edgeRelation").selectedOptions[0].textContent;
    state.edges.push({ id: uid("edge"), source, target, relation, label });
    saveState("Relation créée");
    $("edgeDialog").close();
    refreshAll(false);
    if (selectedNodeId) renderConnections(selectedNodeId);
    toast("Relation créée.");
  }

  function runLayout() {
    if (!cy || !cy.nodes(":visible").length) return;
    if(state.nodes.length>120){
      // Arrange papers around their first collection, keeping all memberships as edges.
      const parents=new Map();
      for(const e of state.edges)if(e.relation==='zmember'&&!parents.has(e.source))parents.set(e.source,e.target);
      const groups=new Map();
      cy.nodes().forEach(n=>{
        const k=parents.get(n.id()) || (n.data('type')==='collection'?n.id():'manual');
        if(!groups.has(k))groups.set(k,[]);
        groups.get(k).push(n);
      });
      const limit=Math.sqrt(state.nodes.length)*235;
      let x=0,y=0,height=0;
      cy.batch(()=>{
        for(const group of groups.values()){
          group.sort((a,b)=>Number(b.data('type')==='collection')-Number(a.data('type')==='collection'));
          const cols=Math.ceil(Math.sqrt(group.length)),width=cols*165+100;
          if(x && x+width>limit){x=0;y+=height;height=0}
          group.forEach((n,j)=>n.position({x:x+j%cols*165,y:y+Math.floor(j/cols)*155}));
          x+=width;height=Math.max(height,Math.ceil(group.length/cols)*155+90);
        }
      });
      cy.fit(cy.elements(':visible'),35);return;
    }
    cy.layout({
      name: "cose",
      animate: true,
      animationDuration: 480,
      fit: true,
      padding: 70,
      nodeRepulsion: 450000,
      idealEdgeLength: 130,
      randomize: true
    }).run();
  }

  function exportProject() {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${slugify(state.project.name || "cognexus")}.cognexus.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Projet exporté.");
  }

  async function importProject(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) throw new Error("Format non reconnu");
      state = {
        schemaVersion: parsed.schemaVersion || 1,
        project: parsed.project || { name: file.name.replace(/\.json$/i, "") },
        nodes: parsed.nodes,
        edges: parsed.edges
      };
      $("projectName").value = state.project.name || "Projet importé";
      saveState("Projet importé");
      closeInspector();
      refreshAll(true);
      toast("Projet importé.");
    } catch (err) {
      alert(`Import impossible : ${err.message}`);
    }
  }

  function loadDemo() {
    if (state.nodes.length && !confirm("Remplacer le projet actuel par l’exemple Cognexus ?")) return;
    state = demoState();
    $("projectName").value = state.project.name;
    saveState();
    closeInspector();
    refreshAll(true);
    toast("Exemple chargé.");
  }

  function clearProject() {
    if (!state.nodes.length) return;
    if (!confirm("Vider tous les nœuds et relations de ce projet ?")) return;
    const name = state.project.name;
    state = freshState();
    state.project.name = name;
    saveState();
    closeInspector();
    refreshAll(false);
    toast("Projet vidé.");
  }

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]').content=theme==='dark'?'#171629':'#f6f5fc';
    if (cy) cy.style(graphStyle());
  }

  async function installApp() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    $("installBtn").classList.add("hidden");
  }

  function normalize(value) {
    return (value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  function slugify(value) {
    return normalize(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cognexus";
  }

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;" }[c]));
  }

  function toast(message) {
    clearTimeout(toastTimer);
    $("toast").textContent = message;
    $("toast").classList.add("show");
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 1900);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

