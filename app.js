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
  let zSync,dbProject, studio, booted=false;
  async function projectDB(){
    if(dbProject)return dbProject;
    return new Promise((ok,fail)=>{
      const req=indexedDB.open('cognexus-projects',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('projects');
      req.onerror=()=>fail(req.error);
      req.onsuccess=()=>{dbProject=req.result;ok(dbProject)};
    });
  }
  async function persist(value){
    const text=JSON.stringify(value);
    if(!dbProject&&text.length<1900000){
      try{localStorage.setItem(STORAGE_KEY,text);return}catch{}
    }
    const db=await projectDB();
    await new Promise((ok,fail)=>{
      const tx=db.transaction('projects','readwrite');
      tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);
      tx.objectStore('projects').put(value,'main');
    });
    localStorage.setItem(STORAGE_KEY,JSON.stringify({indexed:true}));
  }
  async function start(){
    try{
      if(JSON.parse(localStorage.getItem(STORAGE_KEY)||'null')?.indexed){
        const db=await projectDB();
        state=await new Promise((ok,fail)=>{
          const r=db.transaction('projects').objectStore('projects').get('main');
          r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);
        });
        if(!state?.nodes)throw Error('Missing local project');
        mode=state.nodes.some(isArticle)?'global':'all';
      }
    }catch{alert("Projet local inaccessible. Rechargez la page sans effacer les données du navigateur.");return}
    if(window.CXStudio&&window.CXScene&&window.CXAnalysis)document.body.classList.add('cx-active');
    init();booted=true;
    if(window.CXStudio&&window.CXScene&&window.CXAnalysis){
      studio=window.CXStudio({
        state:()=>state, scope, isArticle, doiOf, exportProject, chooseFolders, setView,
        editor(id){if(id)openNode(id);requestAnimationFrame(()=>{cy?.resize();runLayout()})},
        async commit(next){
          next.project.updatedAt=new Date().toISOString();
          await persist(next);state=next;
        },
        sync(){refreshAll(true)},
        async cache(){
          const db=await refDB();
          if(!db)return;
          try{
            const tx=db.transaction('refs');
            await new Promise((ok,fail)=>{
              const r=tx.objectStore('refs').openCursor();
              r.onsuccess=()=>{const c=r.result;if(!c)return ok();if(!refMemory.has(c.key))refMemory.set(c.key,c.value);c.continue()};
              r.onerror=()=>fail(r.error);
            });
          }finally{db.close()}
        },
        cached:d=>refMemory.get(d)?.refs,
        syncStatus:()=>zSync?.render(),launch:()=>zSync?zSync.open():$('zoteroBtn').click()
      });
    }
  }
  let selectedNodeId = null;
  let editingNewNode = false;
  let activeTypes = new Set(Object.keys(TYPES));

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
    persist(state).catch(()=>alert("Échec du stockage. Exportez le projet en JSON avant de quitter."));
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
      navigator.serviceWorker?.register("./sw.js").catch(()=>{});
      $("emptyState").classList.add("visible");
      $("emptyState").querySelector("h2").textContent = "Impossible de charger le moteur du graphe";
      $("emptyState").querySelector("p").textContent = "Vérifiez la connexion réseau puis rechargez la page.";
      return;
    }

    cy = cytoscape({
      container: $("cy"),
      elements: document.body.classList.contains("cx-active")?[]:graphElements(),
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

    refreshAll(state.nodes.length>120||mode!=="all");

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  function graphElements() {
    const valid = new Set(state.nodes.map(n=>n.id));
    const yearOf=n=>Number(n.zYear||n.reference?.replace(/10\.\d{4,9}\/\S+/g,'').match(/\b(?:18|19|20)\d\d\b/)?.[0])||0;
    const years=state.nodes.filter(isArticle).map(yearOf).filter(Boolean);
    const low=Math.min(...years),high=Math.max(...years);
    const citations=new Map();
    for(const e of state.edges)if(['crossref','cites'].includes(e.relation)){
      if(!citations.has(e.target))citations.set(e.target,new Set());
      citations.get(e.target).add(e.source);
    }
    const palette=['#4a75d9','#6561db','#8855cc','#b54eac','#cf467a','#dc5742'];
    const nodes = state.nodes.map(n => ({
      data: {
        id: n.id,
        label: n.title?.length>80?n.title.slice(0,77)+"…":n.title || "Sans titre",
        type: n.type,
        paper:isArticle(n)?1:0,
        yearColor:yearOf(n)?palette[Math.round((yearOf(n)-low)*5/(high-low||1))]:'#8893a8',
        diameter:32+Math.min(50,9*Math.sqrt(citations.get(n.id)?.size||0)),
        status: n.status,
        color: TYPES[n.type]?.color || "#6a756f",
        shape: TYPES[n.type]?.shape || "ellipse"
      }
    }));
    const edges = state.edges
      .filter(e => valid.has(e.source) && valid.has(e.target))
      .map(e => ({ data: { id: e.id, source: e.source, target: e.target, kind:e.relation, label: e.label || e.relation || "lié à" } }));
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
      {selector:'node.globalPaper',style:{shape:'ellipse',width:'data(diameter)',height:'data(diameter)','background-color':'data(yearColor)','border-color':'data(yearColor)'}},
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
      {selector:'edge[kind = "coupling"]',style:{'line-color':'#7359dd','width':2.5,'target-arrow-shape':'none'}},
      {selector:'edge[kind = "similar"]',style:{'line-style':'dashed','line-color':'#9287c8','target-arrow-shape':'none'}},
      {selector:'edge[kind = "zrelated"]',style:{'target-arrow-shape':'none','line-color':'#0da999'}},
      {selector:'edge[kind = "crossref"]',style:{'line-color':'#eb705c','target-arrow-color':'#eb705c','width':3}},
      {selector:'node.mapMatch',style:{'border-width':6,'border-color':'#ee922e','underlay-color':'#ffb045','underlay-opacity':.3,'underlay-padding':8,'underlay-shape':'ellipse'}},
      {selector:'node.mapDim',style:{opacity:.35}},
      { selector: ".filtered" , style: { "display": "none" } }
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

  // Only bibliographic metadata is used for automatic similarities.
  function connectPapers(project){
    const papers=project.nodes.filter(isArticle);
    const ignore=new Set('with from that into this study effects effect using between during human humans perception evidence role analysis review dans pour avec chez entre effets effet etude humaine humain'.split(' '));
    const buckets=new Map(), candidates=new Map();
    for(const n of papers){
      const features=[...(n.zAuthors||[]).map(s=>'Auteur · '+s),...(n.tags||[]).map(s=>'Tag · '+s),
        ...(normalize(n.title).match(/[\p{L}]{4,}/gu)||[]).filter(s=>!ignore.has(s)).map(s=>'Titre · '+s)];
      for(const token of new Set(features.map(normalize))){
        if(!buckets.has(token))buckets.set(token,[]);
        buckets.get(token).push(n.id);
      }
    }
    const blocked=new Set(project.edges.filter(e=>e.relation!=='similar').map(e=>[e.source,e.target].sort().join('|')));
    project.edges=project.edges.filter(e=>e.relation!=='similar');
    for(const [token,values] of buckets){
      const ids=[...new Set(values)];
      if(ids.length<2||ids.length>45)continue;
      for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
        const [source,target]=[ids[i],ids[j]].sort(),key=source+'|'+target;
        if(blocked.has(key))continue;
        if(!candidates.has(key))candidates.set(key,{source,target,score:0,why:[]});
        const entry=candidates.get(key);
        entry.score+=token.startsWith('auteur')?4:token.startsWith('tag')?3:1;
        entry.why.push(token);
      }
    }
    const degree=new Map();
    for(const pair of [...candidates.values()].filter(p=>p.score>=2).sort((a,b)=>b.score-a.score)){
      const {source,target,why}=pair;
      if([source,target].some(id=>degree.get(id)>=3))continue;
      for(const id of [source,target])degree.set(id,(degree.get(id)||0)+1);
      project.edges.push({id:uid('sim'),source,target,relation:'similar',label:'Proximité',why:why.slice(0,5).join(' / ')});
    }
  }

  
  const isArticle=n=>n.type==='article'&&(!n.zType||['journalArticle','magazineArticle','newspaperArticle','preprint','conferencePaper','book','bookSection','thesis','report','manuscript','dataset','encyclopediaArticle','dictionaryEntry','patent','standard','statute','case','map','artwork','film','audioRecording','computerProgram','presentation','document'].includes(n.zType));
  let mode=state.nodes.some(isArticle)?'global':'all',folders=new Set(),recursive=true;
  const folderNodes=()=>state.nodes.filter(n=>n.type==='collection');
  function scope(chosen=folders,deep=recursive){
    if(!chosen.size)return null;
    const ids=new Set(chosen);
    const children=new Map();
    for(const e of state.edges)if(e.relation==='zfolder'){
      if(!children.has(e.target))children.set(e.target,[]);
      children.get(e.target).push(e.source);
    }
    if(deep)for(const id of ids)for(const child of children.get(id)||[])ids.add(child);
    for(const e of state.edges)if(e.relation==='zmember'&&ids.has(e.target))ids.add(e.source);
    return ids;
  }
  function resetView(next='all'){
    mode=next;folders.clear();recursive=true;activeTypes=new Set(Object.keys(TYPES));$('searchInput').value='';
    closeInspector();
  }
  function setView(next){
    mode=next;activeTypes=new Set(Object.keys(TYPES));$('searchInput').value='';
    closeInspector();renderTypeFilters();applyFilters();runLayout();
  }
  function chooseFolders(){
    const d=$('folderPicker'),list=$('folderList'),nodes=folderNodes(),pending=new Set(folders);
    const titles=new Map(nodes.map(n=>[n.id,n.title]));
    const parents=new Map(state.edges.filter(e=>e.relation==='zfolder').map(e=>[e.source,e.target]));
    function path(n){
      let id=n.id,seen=new Set(),parts=[];
      while(titles.has(id)&&!seen.has(id)){seen.add(id);parts.unshift(titles.get(id));id=parents.get(id)}
      return parts.join(' / ');
    }
    const sorted=nodes.map(n=>({id:n.id,path:path(n)})).sort((a,b)=>a.path.localeCompare(b.path,'fr'));
    $('folderSearch').value='';$('deep').checked=recursive;
    function count(){
      const allowed=scope(pending,$('deep').checked);
      const n=state.nodes.filter(n=>isArticle(n)&&(!allowed||allowed.has(n.id))).length;
      $('folderSummary').textContent=(pending.size?pending.size+' dossier(s)':'Tous les dossiers')+' · '+n+' publication(s)';
    }
    function render(){
      const q=normalize($('folderSearch').value);
      list.replaceChildren();
      for(const n of sorted.filter(n=>normalize(n.path).includes(q))){
        const row=document.createElement('label'),check=document.createElement('input');
        check.type='checkbox';check.checked=pending.has(n.id);
        check.onchange=()=>{check.checked?pending.add(n.id):pending.delete(n.id);count()};
        row.append(check,document.createTextNode(n.path));list.append(row);
      }
      if(!list.children.length)list.textContent=nodes.length?'Aucun dossier correspondant.':'Importez votre bibliothèque avec Zotero pour sélectionner ses dossiers.';
      count();
    }
    $('folderSearch').oninput=render;$('deep').onchange=count;
    $('noFolders').onclick=()=>{pending.clear();$('folderSearch').value='';render()};
    $('useFolders').onclick=()=>{folders=pending;recursive=$('deep').checked;d.close();setView(mode==='collection'?'collection':'article');studio?.selectedFolders()};
    render();d.showModal();
  }
  function initViews(){
    document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
    $('folders').onclick=chooseFolders;
    $('sidebarFolders').onclick=()=>{$('drawer').close();chooseFolders()};
    $('restore').onclick=()=>{if(mode==='global')setView('global');else{resetView();refreshAll(true)}};
    $('checkRefs').onclick=lookupReferences;
    $('resetBackup').onclick=exportProject;
    $('erase').onclick=async()=>{
      await zSync?.forget();
      refMemory.clear();
      try{indexedDB.deleteDatabase('cognexus-public-bibliographies')}catch{}
      state=freshState();resetView();$('projectName').value=state.project.name;
      saveState();$('resetDialog').close();refreshAll(false);cy?.reset();toast('Projet réinitialisé');
    };
    $('resetMenu').onclick=()=>{$('drawer').close();clearProject()};
    $('focusPaper').onclick=()=>{
      const id=selectedNodeId;
      if(!id)return;
      folders.clear();setView('article');
      const group=cy.getElementById(id).closedNeighborhood().not('.filtered');
      cy.elements().difference(group).addClass('filtered');updateVisibleCount();runLayout();
    };
  }
  const doiOf=n=>(n.doi||n.reference?.match(/10\.\d{4,9}\/[^\s]+/i)?.[0]||'').trim().toLowerCase();
  async function lookupReferences(){
    const node=state.nodes.find(n=>n.id===selectedNodeId);
    if(!node||!doiOf(node))return;
    const doi=doiOf(node),button=$('checkRefs');
    if(!confirm('Rechercher les références de cet article sur Crossref ? Seul ce DOI sera transmis à Crossref.\n'+doi))return;
    button.disabled=true;
    try{
      const response=await fetch('https://api.crossref.org/works/'+encodeURIComponent(doi),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(18000)});
      if(!response.ok)throw Error();
      const {message}=await response.json();
      if(!state.nodes.includes(node))return;
      if(message.DOI?.toLowerCase()!==doi)throw Error();
      const cited=new Set((message.reference||[]).map(r=>r.DOI?.toLowerCase()).filter(Boolean));
      if(!cited.size)return toast('Aucun DOI de référence disponible pour cet article.');
      const matches=state.nodes.filter(n=>n.type==='article'&&n!==node&&cited.has(doiOf(n)));
      const next=structuredClone(state);
      for(const n of matches){
        if(next.edges.some(e=>e.source===node.id&&e.target===n.id&&e.relation==='crossref'))continue;
        next.edges.push({id:uid('cite'),source:node.id,target:n.id,relation:'crossref',label:'Cite · Crossref',why:doi+' → '+doiOf(n)});
      }
      next.nodes.find(n=>n.id===node.id).bibliography={doi,refs:[...cited]};
    connectPapers(next);await persist(next);state=next;
      refreshAll(true);if(selectedNodeId)renderConnections(selectedNodeId);
      toast(matches.length+' référence(s) dans le projet sur '+cited.size+' DOI cités');
    }catch{toast('Vérification indisponible. Réessayez plus tard.')}
    finally{button.disabled=false}
  }

  function mergeLibrary(base, user, collections, records) {
    const next = structuredClone(base);
    delete next.project.globalReport;
    const prefix = 'zt_'+user+'_';
    const current=new Set(records.filter(r=>!['note','annotation','attachment'].includes(r.itemType)).map(r=>prefix+'i_'+r.key));
    const valid=new Set([...current,prefix+'root',...collections.map(c=>prefix+'c_'+c.key)]);
    const removed=new Set(next.nodes.filter(n=>n.id.startsWith(prefix)&&!valid.has(n.id)).map(n=>n.id));
    const archive=next.project.zArchive||[];
    next.nodes.push(...archive.filter(n=>valid.has(n.id)));
    next.project.zArchive=[...archive.filter(n=>!valid.has(n.id)),...next.nodes.filter(n=>removed.has(n.id)&&n.type==='article')];
    next.nodes=next.nodes.filter(n=>!removed.has(n.id));
    next.edges=next.edges.filter(e=>!removed.has(e.source)&&!removed.has(e.target));
    const nodes = new Map(next.nodes.map(n=>[n.id,n]));
    const added=[],invalid=new Set(removed),changedDOI=new Set();
    let changed=0;
    const initial=!base.nodes.some(n=>n.id.startsWith(prefix+'i_'))&&base.project.zSync?.user!==user;
    const membership=new Map();
    for(const e of next.edges)if(e.relation==='zmember'){
      if(!membership.has(e.source))membership.set(e.source,[]);
      membership.get(e.source).push(e.target)
    }
    next.edges=next.edges.filter(e=>!(e.source.startsWith(prefix)&&((current.has(e.source)&&['zmember','zrelated'].includes(e.relation))||e.relation==='zfolder')));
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
    for(const c of collections){add(folder(c.key),'collection',c.name);nodes.get(folder(c.key)).title=c.name}
    for(const c of collections)link(folder(c.key),nodes.has(folder(c.parentCollection))?folder(c.parentCollection):root,'zfolder','sous-collection');
    const docs=records.filter(r=>!['note','attachment','annotation'].includes(r.itemType)&&r.key);
    for(const r of docs) {
      const authors=(r.creators||[]).map(a=>a.name||a.lastName).filter(Boolean).join(', ');
      const ref=[authors,r.date,r.publicationTitle,r.DOI].filter(Boolean).join(' · ');
      const tags=(r.tags||[]).map(t=>t.tag).filter(Boolean);
      const old=nodes.get(item(r.key)),title=r.title||r.shortTitle||r.key;
      const before=old&&JSON.stringify([old.title,old.reference,old.tags,old.summary,old.zAuthors,old.zType,old.zVersion]);
      const oldDoi=old&&cleanDOI(doiOf(old));
      add(item(r.key),'article',r.title||r.shortTitle||r.key,{tags,reference:ref,url:'https://www.zotero.org/users/'+user+'/items/'+r.key,summary:r.abstractNote||''});
      const paper=nodes.get(item(r.key));
      paper.title=title;paper.reference=ref;paper.tags=tags;paper.zVersion=r.version;
      if(r.abstractNote||oldDoi!==cleanDOI(r.DOI)||paper.abstractSource==='Zotero'){
        paper.summary=r.abstractNote||'';paper.abstractSource='Zotero'
      }
      paper.journal=r.publicationTitle||r.proceedingsTitle||r.bookTitle||r.encyclopediaTitle||'';paper.publisher=r.publisher||r.institution||r.university||'';
      paper.zKey=r.key;paper.zUser=user;
      paper.zAuthors=(r.creators||[]).filter(a=>['author','inventor','artist','cartographer','programmer','director','presenter','composer'].includes(a.creatorType)).map(a=>a.name||[a.lastName,a.firstName].filter(Boolean).join(', ')).filter(Boolean);
      paper.zYear=String(r.date||'').match(/\b(?:18|19|20)\d\d\b/)?.[0]||'';
      paper.doi=r.DOI||'';paper.zType=r.itemType;
      const groups=(r.collections||[]).map(folder).filter(id=>nodes.has(id));
      const doi=cleanDOI(paper.doi);
      if(oldDoi!==doi){delete paper.bibliography;invalid.add(paper.id);changedDOI.add(paper.id)}
      if(validDOI(doi)&&!paper.bibliography)paper.zPending=true;else delete paper.zPending;
      if((!old||archive.some(x=>x.id===paper.id))&&isArticle(paper))added.push(paper.id);
      if(old){
        const moved=JSON.stringify((membership.get(paper.id)||[]).sort())!==JSON.stringify((groups.length?groups:[root]).sort());
        const modified=before!==JSON.stringify([paper.title,paper.reference,paper.tags,paper.summary,paper.zAuthors,paper.zType,paper.zVersion]);
        if(isArticle(paper)&&(modified||moved)&&!added.includes(paper.id))changed++;
        if(modified)invalid.add(paper.id);
      }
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
    next.edges=next.edges.filter(e=>!(['crossref','coupling'].includes(e.relation)&&(changedDOI.has(e.source)||changedDOI.has(e.target))));
    if(next.project.vectors)next.project.vectors=next.project.vectors.filter(([a,b])=>!invalid.has(a)&&!invalid.has(b));
    const deleted=base.nodes.filter(n=>removed.has(n.id)&&isArticle(n)).length;
    next.project.zSync={added:initial?[]:added,initial:initial?added.length:0,changed,deleted};
    connectPapers(next);
    return next;
  }

  async function enrichPending(targets,settings,signal,progress){
    const data=new Map(),blocked=new Set(),db=await refDB();
    let failed=0,errors=0;
    const unique=[...new Set(targets.map(n=>cleanDOI(doiOf(n))).filter(validDOI))];
    try{
      for(const doi of unique){
        signal.throwIfAborted();
        progress('DOI · '+(data.size+failed)+' / '+unique.length);
        try{
          let r=refMemory.get(doi)||await cacheOp(db,doi);
          if(!r||Date.now()-r.at>86400000*(r.refs.length?30:1)){
            r=await fetchBib(doi,signal);
            await new Promise(resolve=>setTimeout(resolve,350))
          }
          if(settings.extra&&!r.refs.length){
            const more=await CXSources.enrich(doi,signal,blocked);
            if(more)r={...r,...more}
          }
          signal.throwIfAborted();data.set(doi,r);refMemory.set(doi,r);await cacheOp(db,doi,r);errors=0;
        }catch(e){signal.throwIfAborted();failed++;if(e.message==='limit'||++errors>=4)break}
      }
    }finally{db?.close()}
    return {data,failed}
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
      <div>Les publications de toute la bibliothèque seront importées. Filtrez ensuite par dossier. La carte distingue les citations identifiées des ressemblances calculées.</div>
      <label><span>Clé API Zotero personnelle</span><input type="password" autocomplete="off" required placeholder="Coller la clé ici" spellcheck="false"></label>
      <a style="color:var(--accent)" href="https://www.zotero.org/settings/keys/new" target="_blank" rel="noreferrer">Créer une clé en lecture seule ↗</a>
      <small>Autoriser la lecture de la bibliothèque personnelle. La clé est transmise uniquement à Zotero. Les métadonnées importées restent dans le navigateur et figurent dans les exports du projet.</small>
      <label style="display:flex;align-items:center"><input style="width:auto" type="checkbox" id="cxAuto" checked> Vérifier les bibliographies avec Crossref après import (envoi des DOI)</label>
      <label style="display:flex;align-items:center"><input style="width:auto" type="checkbox" id="cxExtra"> Si Crossref ne fournit aucune référence, envoyer aussi le DOI à Semantic Scholar et OpenCitations</label>
      <label style="display:flex;align-items:center"><input style="width:auto" type="checkbox" id="zRemember"><span id="zRememberText"></span></label>
      <div role="status"></div><button class="button primary" type="submit">Générer mon univers scientifique</button></form>`;
    document.body.append(dialog);
    const form=dialog.querySelector('form'),input=form.querySelector('input'),submit=form.querySelector('[type=submit]');
    let controller;
    const say=t=>dialog.querySelector('[role=status]').textContent=t;
    
    const enLabels=['Connect my library','Import publications from your whole library. You can filter by collection afterwards.','Personal Zotero API key','Paste key here','Create a read-only key ↗','Enable personal library read access. Only Zotero receives your key. Metadata is saved locally and included in project exports.','Check references with Crossref after import (sends DOIs)','If no references are returned, also send the DOI to Semantic Scholar and OpenCitations','Generate my scientific universe'];
    const targets=[form.querySelector('h2'),form.children[1],form.querySelector('label span'),input,form.querySelector('a'),form.querySelector('small'),$('cxAuto').parentNode.lastChild,$('cxExtra').parentNode.lastChild,submit];
    const frLabels=targets.map(el=>el===input?el.placeholder:el.textContent);
    let completed=false;
    if(!window.CXSync){btn.onclick=()=>alert('Rechargez la page pour terminer la mise à jour.');return}
    zSync=window.CXSync({
      select:id=>studio?.select(id),state:()=>state,merge:mergeLibrary,enrich:enrichPending,isArticle,doi:n=>cleanDOI(doiOf(n)),
      async commit(next,redraw){
        next.project.updatedAt=new Date().toISOString();
        await persist(next);state=next;localStorage.setItem('cognexus.revision32',String(Date.now()));
        if(redraw){
          for(const id of folders)if(!state.nodes.some(n=>n.id===id))folders.delete(id);
          refreshAll(true)
        }
      },
      form:()=>btn.click()
    });
    btn.onclick=()=>{
      completed=false;
      $('zRemember').checked=zSync.active();
      $('cxAuto').checked=state.project.zSync?.net??true;
      $('cxExtra').checked=!!state.project.zSync?.extra;
      $('zRememberText').textContent=document.documentElement.lang==='en'?'Remember the key on this device. Sync on startup and every 15 minutes while open. Use only on a trusted device.':'Mémoriser la clé sur cet appareil et synchroniser à l’ouverture puis toutes les 15 minutes. À réserver à un appareil de confiance.';
      const labels=document.documentElement.lang==='en'?enLabels:frLabels;
      targets.forEach((el,i)=>{if(el===input)el.placeholder=labels[i];else el.textContent=labels[i]});
      say('');dialog.showModal();input.focus()
    };
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.onclose=()=>{if(!completed&&submit.disabled)zSync.cancel();controller?.abort();input.value='';submit.disabled=false};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!cy&&!studio)return say('Le moteur graphique est indisponible. Recharge la page en ligne.');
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
        if(signal.aborted)return;
        await zSync.run({key,net:$('cxAuto').checked,extra:$('cxExtra').checked,remember:$('zRemember').checked,progress:say,
          done(){completed=true;dialog.close();toast(document.documentElement.lang==='en'?'Zotero synchronized':'Bibliothèque synchronisée')}
        });
      }catch(err){
        if(!signal.aborted&&!dialog.querySelector('[role=status]').textContent)say('Synchronisation interrompue.');
      }finally{if(!signal.aborted)submit.disabled=false}
    };
  }

  // An article's bibliography may contain DOIs outside the current project.
  // Bibliographies are cached independently of the limited localStorage project.
  const refMemory=new Map();
  function refDB(){
    return new Promise(resolve=>{
      try{
        const r=indexedDB.open('cognexus-public-bibliographies',1);
        r.onupgradeneeded=()=>r.result.createObjectStore('refs');
        r.onerror=r.onblocked=()=>resolve(null);
        r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result)};
      }catch{resolve(null)}
    });
  }
  function cacheOp(db,key,value){
    return new Promise(resolve=>{
      if(!db)return resolve();
      try{
        const store=db.transaction('refs',value?'readwrite':'readonly').objectStore('refs');
        const req=value?store.put(value,key):store.get(key);
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>resolve();
      }catch{resolve()}
    });
  }
  const cleanDOI=x=>String(x||'').trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,'').toLowerCase();
  const validDOI=x=>/^10\.\d{4,9}\/\S+$/.test(x);
  async function fetchBib(doi,signal){
    const res=await fetch('https://api.crossref.org/works/'+encodeURIComponent(doi),{
      signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
    if(res.status===429||res.status===503||res.status===403)throw Error('limit');
    if(res.status===404)return {refs:[],at:Date.now()};
    if(!res.ok)throw Error('network');
    const {message}=await res.json();
    if(cleanDOI(message.DOI)!==doi)throw Error('mismatch');
    const refs=[...new Set((message.reference||[]).map(r=>cleanDOI(r.DOI)).filter(validDOI))];
    return {refs,at:Date.now(),source:'Crossref',meta:window.CXSources?.cross(message)};
  }

  // Inverted indices avoid comparing pairs with no shared evidence.
  async function bulkLinks(papers,base,progress,signal){
    const next=structuredClone(base);
    const ids=new Map(papers.map((p,i)=>[p.n.id,i]));
    const targets=new Map(papers.map((p,i)=>[p.doi,i]).filter(([k])=>k));
    const existing=new Set(),directed=new Set(),links=[];
    next.edges=next.edges.filter(e=>!(e.relation==='similar'||e.relation==='coupling')||!ids.has(e.source)||!ids.has(e.target));
    const code=(i,j)=>Math.min(i,j)*papers.length+Math.max(i,j);
    for(const e of next.edges){
      const i=ids.get(e.source),j=ids.get(e.target);
      if(i===undefined||j===undefined)continue;
      existing.add(code(i,j));
      if(['cites','crossref'].includes(e.relation))directed.add(i+':'+j);
    }
    for(const [i,p] of papers.entries())for(const doi of p.refs){
      const j=targets.get(doi);
      if(j===undefined||i===j||directed.has(i+':'+j))continue;
      const b=papers[j];
      if(p.doi===b.doi||!p.doi)continue;
      links.push({id:uid('cite'),source:p.n.id,target:b.n.id,relation:'crossref',label:'Cite · '+(refMemory.get(p.doi)?.source||'Crossref'),why:p.doi+' → '+doi});
      directed.add(i+':'+j);existing.add(code(i,j));b.incoming.add(p.n.id);
    }
    const buckets=new Map(),keys=[];
    for(const [i,p] of papers.entries()){
      const list=[];
      for(const field of ['refs','incoming','tags','authors','words'])for(const x of p[field]){
        const token=field+':'+x;
        if(!buckets.has(token))buckets.set(token,[]);
        buckets.get(token).push(i);list.push(token);
      }
      keys.push(list);
    }
    const best=papers.map(()=>[]);
    function retain(i,pair){
      const row=best[i];
      if(row.length===5&&row[4].score>=pair.score)return;
      row.push(pair);row.sort((a,b)=>b.score-a.score);if(row.length>5)row.pop();
    }
    for(let i=0;i<papers.length;i++){
      if(i%20===0){
        progress(i,papers.length);
        await new Promise(r=>setTimeout(r,0));
        if(signal.aborted)throw Error('cancel');
      }
      const hits=new Map();
      for(const token of keys[i]){
        const bucket=buckets.get(token);
        if(/^(words|tags):/.test(token)&&bucket.length>Math.max(45,papers.length*.15))continue;
        for(const j of bucket)if(j>i)hits.set(j,(hits.get(j)||0)+(token.startsWith('words:')?1:2));
      }
      for(const [j,count] of hits){
        if(count<2||existing.has(code(i,j)))continue;
        const a=papers[i],b=papers[j];
        if(a.doi&&a.doi===b.doi)continue;
        const match=comparePapers(a,b);
        if(!match.score)continue;
        const pair={i,j,score:match.score,bib:match.kind==='bib',why:match.why.join(' • ').slice(0,200)};
        retain(i,pair);retain(j,pair);
      }
    }
    for(const row of best)for(const p of row){
      if(existing.has(code(p.i,p.j)))continue;
      existing.add(code(p.i,p.j));
      links.push({id:uid('auto'),source:papers[p.i].n.id,target:papers[p.j].n.id,
        relation:p.bib?'coupling':'similar',label:p.bib?'Bibliographies liées':'Proximité',why:p.why});
    }
    next.edges.push(...links);
    return next;
  }

  function setupBulk(){
    const bar=document.createElement('div');bar.id='bulkBar';
    bar.innerHTML='<button id="linkAll" class="button primary">Relier toute la bibliothèque</button><label><input id="useCrossref" type="checkbox" checked> Envoyer les DOI à Crossref</label>';
    document.querySelector('.workspace').append(bar);
    const summary=document.createElement('button');summary.className='text-button';summary.textContent='Bilan';summary.hidden=true;bar.append(summary);
    const dialog=document.createElement('dialog');dialog.className='dialog';dialog.id='bulkDialog';
    dialog.innerHTML=`<div class="picker"><div class="dialog-header"><h2>Carte de la bibliothèque</h2></div>
      <div id="bulkPhase" role="status"></div>
      <progress id="bulkMeter" max="1" value="0"></progress>
      <div id="bulkStats"></div>
      <div id="bulkResult"></div>
      <div class="dialog-actions"><button class="button" id="bulkStop">Arrêter et afficher</button><button class="button primary" id="bulkDone" hidden>Voir la carte</button></div></div>`;
    document.body.append(dialog);
    let task;summary.onclick=()=>dialog.showModal();
    $('bulkDone').onclick=()=>dialog.close();
    $('bulkStop').onclick=()=>task?.abort();
    dialog.oncancel=e=>{if(task){e.preventDefault();task.abort()}};
    $('linkAll').onclick=async()=>{
      if(task)return;
      task=new AbortController();
      const net=$('useCrossref').checked,extra=$('cxExtra').checked,blocked=new Set();
      const signal=task.signal;
      $('bulkStop').hidden=false;$('bulkDone').hidden=true;
      $('bulkResult').textContent='';$('bulkStats').textContent='';
      $('bulkPhase').textContent='Préparation de tous les articles…';
      $('bulkMeter').value=0;dialog.showModal();
      let db;
      try{
        const papers=[...literatureIndex(true).values()];
        const groups=new Map();
        for(const p of papers)if(validDOI(p.doi)){
          if(!groups.has(p.doi))groups.set(p.doi,[]);
          groups.get(p.doi).push(p);
        }
        let missing=papers.filter(p=>!validDOI(p.doi)).length,usable=0,empty=0,failed=0,cached=0,done=0,stop='',errors=0;
        function report(){
          $('bulkPhase').textContent=(net?'Bibliographies':'Données locales')+' · '+done+' / '+groups.size+' DOI distincts';
          $('bulkMeter').value=done/(groups.size||1);
          $('bulkStats').textContent=papers.length+' articles · '+missing+' sans DOI exploitable\n'+usable+' avec références DOI · '+empty+' sans référence DOI disponible\n'+cached+' DOI déjà en mémoire · '+failed+' article(s) en erreur · '+(papers.length-missing-empty-usable-failed)+' non vérifié(s)';
        }
        report();db=await refDB();
        const queue=[];
        function apply(doi,record,fromCache){
          const group=groups.get(doi);
          if(fromCache)cached++;
          if(record.refs.length)usable+=group.length;else empty+=group.length;
          for(const p of group)for(const ref of record.refs)p.refs.add(ref);
          refMemory.set(doi,record);done++;report();
        }
        for(const [doi,group] of groups){
          if(signal.aborted)break;
          const local=group.find(p=>p.n.bibliography?.doi===doi)?.n.bibliography;
          const record=local||refMemory.get(doi)||await cacheOp(db,doi);
          if(record&&!(extra&&!record.refs.length)&&(!record.at||Date.now()-record.at<(record.refs.length?30:1)*86400000))apply(doi,record,true);
          else queue.push(doi);
        }
        if(net)for(const doi of queue){
          if(signal.aborted)break;
          try{
            let record=await fetchBib(doi,signal);
            if(extra&&!record.refs.length&&window.CXSources){
              const additional=await CXSources.enrich(doi,signal,blocked);
              if(additional)record={...record,...additional};
            }
            apply(doi,record,false);await cacheOp(db,doi,record);errors=0;
          }catch(err){
            if(signal.aborted)break;
            if(err.message==='limit'){stop='Limite Crossref atteinte. ';break}
            failed+=groups.get(doi).length;done++;report();
            if(++errors>=4){stop='Crossref indisponible. ';break}
          }
          if(done<groups.size)await new Promise(r=>setTimeout(r,350));
        }
        if(signal.aborted)stop='Lecture interrompue. ';
        task=new AbortController();
        const next=await bulkLinks(papers,state,(i,n)=>{
          $('bulkPhase').textContent='Comparaison des articles · '+i+' / '+n;
          $('bulkMeter').value=i/n;$('bulkStop').textContent='Annuler le calcul';
        },task.signal);
        const ids=new Set(papers.map(p=>p.n.id)),connected=new Set();
        let citations=0,coupling=0,similar=0;
        for(const e of next.edges)if(ids.has(e.source)&&ids.has(e.target)){
          connected.add(e.source);connected.add(e.target);
          if(['cites','crossref'].includes(e.relation))citations++;
          if(e.relation==='coupling')coupling++;
          if(e.relation==='similar')similar++;
        }
        next.project.updatedAt=new Date().toISOString();
        for(const n of next.nodes){
          if(!isArticle(n))continue;
          const doi=cleanDOI(doiOf(n)),data=refMemory.get(doi);
          if(!data)continue;
          n.bibliography={doi,refs:data.refs,source:data.source||'Crossref',at:data.at};
          const m=data.meta;
          if(m){
            if(!n.summary&&m.abstract){n.summary=m.abstract;n.abstractSource=m.source}
            n.journal||=m.journal||'';n.zYear||=m.year||'';
            if(!n.zAuthors?.length)n.zAuthors=m.authors||[];
          }
        }
        next.project.globalMap=true;
        const plural=(n,unit)=>n+' '+unit+(n===1?'':'s');
        const phase=stop+connected.size+' articles reliés sur '+papers.length;
        const result=plural(citations,'citation')+' · '+coupling+(coupling===1?' lien bibliographique':' liens bibliographiques')+' · '+plural(similar,'proximité')+' de métadonnées. Les articles isolés restent visibles.';
        next.project.globalReport={phase,stats:$('bulkStats').textContent,result};
        await persist(next);state=next;
        mode='global';activeTypes=new Set(Object.keys(TYPES));$('searchInput').value='';closeInspector();refreshAll(true);
        dialog.close();toast(phase+' · Voir le bilan');
      }catch(err){
        $('bulkPhase').textContent=err.message==='cancel'?'Calcul annulé.':err.name==='QuotaExceededError'?'Stockage local insuffisant. Le projet précédent est conservé.':'Impossible de terminer la carte.';
        console.error(err.name);
      }finally{
        db?.close();task=null;$('bulkStop').hidden=true;$('bulkDone').hidden=false;$('bulkStop').textContent='Arrêter et afficher';
      }
    };
  }

  function literatureIndex(entire=false){
    const allowed=(entire||mode==='global')?null:scope();
    const nodes=new Map();
    const stop=new Set('with from that into this study effects effect using between during human humans evidence role analysis review dans pour avec chez entre effets effet etude humaine humain'.split(' '));
    for(const n of state.nodes){
      if(!isArticle(n)||(allowed&&!allowed.has(n.id)))continue;
      const doi=cleanDOI(doiOf(n));
      const year=Number(n.zYear||n.reference?.replace(/10\.\d{4,9}\/\S+/g,'').match(/\b(?:18|19|20)\d\d\b/)?.[0])||0;
      const words=new Set((normalize(n.title).match(/[\p{L}]{4,}/gu)||[]).filter(w=>!stop.has(w)));
      nodes.set(n.id,{n,year,doi,words,tags:new Set((n.tags||[]).map(normalize).filter(Boolean)),
        authors:new Set((n.zAuthors||[]).map(normalize).filter(Boolean)),related:new Map(),
        refs:new Set(doi&&n.bibliography?.doi===doi?n.bibliography.refs:(refMemory.get(doi)?.refs||[])),incoming:new Set()});
    }
    const byDOI=new Map([...nodes.values()].filter(p=>p.doi).map(p=>[p.doi,p]));
    for(const p of nodes.values())for(const doi of p.refs){
      const target=byDOI.get(doi);
      if(target&&target!==p)target.incoming.add(p.n.id);
    }
    for(const e of state.edges){
      const a=nodes.get(e.source),b=nodes.get(e.target);
      if(!a||!b||a===b||['similar','coupling'].includes(e.relation))continue;
      if(['cites','crossref'].includes(e.relation)){
        a.refs.add(b.doi||'local:'+b.n.id);b.incoming.add(a.n.id);
      }else{
        const label=e.relation==='zrelated'?'Relation Zotero':'Lien du projet · '+(e.label||e.relation);
        a.related.set(b.n.id,label);b.related.set(a.n.id,label);
      }
    }
    return nodes;
  }

  function comparePapers(a,b){
    const shared=(x,y)=>[...x].filter(k=>y.has(k));
    const refs=shared(a.refs,b.refs),co=shared(a.incoming,b.incoming);
    const why=[];
    let score=0;
    for(const [items,x,y,label] of [[refs,a.refs,b.refs,'Références communes'],[co,a.incoming,b.incoming,'Articles citant les deux']]){
      if(!items.length)continue;
      score+=3+5*items.length/Math.sqrt(x.size*y.size);
      why.push(label+' · '+items.length);
    }
    if(a.incoming.has(b.n.id)){why.push('Cite l’article central');score+=4}
    if(b.incoming.has(a.n.id)){why.push('Cité par l’article central');score+=4}
    const evidence=score>0;
    if(a.related.has(b.n.id)){why.push(a.related.get(b.n.id));score+=3}
    const explicit=score>0;
    for(const [key,label,weight] of [['authors','Auteurs',2],['tags','Tags',1.5],['words','Titre',1]]){
      const same=shared(a[key],b[key]);
      if(!same.length||(key==='words'&&same.length<2))continue;
      score+=weight*same.length/Math.sqrt(a[key].size*b[key].size);
      why.push(label+' · '+same.slice(0,4).join(', '));
    }
    return {score,why,refs,co,kind:evidence?'bib':explicit?'explicit':'metadata'};
  }

  function setupMap(){
    const dialog=document.createElement('dialog');
    dialog.id='paperMap';dialog.setAttribute('aria-label','Carte des articles');
    dialog.innerHTML=`
      <header><button class="icon-button" id="mapBack" aria-label="Centre précédent">←</button>
        <strong>Carte des articles</strong><button class="icon-button" id="mapExit" aria-label="Fermer la carte">×</button></header>
      <div class="mapControls"><input id="mapQuery" type="search" autocomplete="off" placeholder="Titre, auteur, DOI…" aria-label="Rechercher un article">
        <select id="mapSource" aria-label="Article central"></select>
        <select id="mapKind" aria-label="Types de liens"><option value="all">Tous les liens</option><option value="bib">Citations et bibliographies</option><option value="known">Sans proximités calculées sur les métadonnées</option></select>
      </div>
      <div class="mapBody">
        <section class="mapArea">
          <div id="mapCanvas" aria-label="Réseau des articles proches"></div>
          <div class="mapTools"><button aria-label="Zoom avant">+</button><button aria-label="Zoom arrière">−</button><button aria-label="Ajuster la carte">⊙</button></div>
          <div id="mapHint"></div>
          <div class="mapLegend"><span id="mapYears"></span><span> Taille · citations locales</span><span>━ Bibliographie　┄ Métadonnées　··· Relation enregistrée</span></div>
        </section>
        <section class="mapInfo">
          <div id="mapDetails"></div>
          <div class="mapActions"><button class="button primary" id="mapMove">Recentrer ici</button><button class="button" id="mapOpen">Ouvrir la fiche</button></div>
          <details><summary>Comment lire la carte ?</summary>Le double cercle marque le centre. La couleur indique l’année, le gris une année inconnue. La taille dépend du nombre d’articles de la sélection qui citent ce travail. Chaque trait représente un rapprochement sans indiquer le sens de citation. Les détails précisent ce sens. Le classement privilégie citations, références partagées et co-citations, puis relations enregistrées et similitudes de métadonnées. Le placement est indicatif. Utilisez la vérification Crossref dans les fiches pour compléter les bibliographies.</details>
          <h3 id="mapCount"></h3><div id="mapList"></div>
        </section>
      </div>`;
    document.body.append(dialog);
    const launch=document.createElement('button');launch.className='button primary';launch.textContent='Carte des articles';launch.id='mapLaunch';
    document.querySelector('.graph-toolbar').append(launch);
    const inspect=document.createElement('button');inspect.className='button primary';inspect.id='mapInspect';inspect.textContent='Carte autour de cet article';
    $('focusPaper').before(inspect);
    let graph,index,center,selected,history=[],ranked=[],points=[];
    const title=p=>p.n.title||'Sans titre';
    const short=p=>(p.n.zAuthors?.[0]?.split(',')[0]||title(p).slice(0,18))+(p.year?' · '+p.year:'');
    function fits(match){return match.score>0&&($('mapKind').value==='all'||match.kind==='bib'||($('mapKind').value==='known'&&match.kind==='explicit'))}
    function choices(){
      const q=normalize($('mapQuery').value.trim());
      const matches=[...index.values()].filter(p=>normalize([title(p),p.n.reference,p.doi,...p.authors].join(' ')).includes(q));
      const select=$('mapSource');
      select.replaceChildren(new Option(matches.length?'Choisir parmi '+matches.length+' articles':'Aucun article trouvé',''));
      for(const p of matches)select.add(new Option(title(p)+(p.year?' ('+p.year+')':''),p.n.id));
      if(!q&&center)select.value=center.n.id;
    }
    function choose(p,remember=true){
      if(!p)return;
      if(remember&&center&&p!==center)history.push(center);
      center=p;$('mapBack').disabled=!history.length;$('mapQuery').value='';choices();draw();
    }
    function start(id){
      index=literatureIndex();history=[];center=null;
      if(!index.size)return toast('Aucun article dans cette sélection. Vérifiez les dossiers ou importez Zotero.');
      $('mapKind').value='all';$('mapQuery').value='';
      dialog.showModal();
      const seed=index.get(id)||[...index.values()].sort((a,b)=>(b.incoming.size+b.related.size+b.refs.size)-(a.incoming.size+a.related.size+a.refs.size))[0];
      choose(seed);
    }
    function display(p){
      selected=p;
      $('mapDetails').parentNode.scrollTop=0;
      const m=ranked.find(r=>r.p===p)?.m;
      const info=$('mapDetails');info.replaceChildren();
      function line(tag,txt){let e=document.createElement(tag);e.textContent=txt;info.append(e)}
      line('small',p===center?'ARTICLE CENTRAL':'LIEN AVEC '+short(center));
      line('h2',title(p));
      line('p',(p.n.reference||p.doi||'Référence à compléter')+' · '+p.incoming.size+' citation(s) locale(s)');
      if(m){
        line('p',m.why.join(' • '));
        if(m.refs.length||m.co.length){
          const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Voir les sources communes';details.append(summary);
          for(const s of [...m.refs.map(k=>k.startsWith('local:')?title(index.get(k.slice(6))):k),...m.co.map(k=>title(index.get(k)))]){
            let row=document.createElement('div');row.textContent=s;details.append(row);
          }
          info.append(details);
        }
      }
      $('mapMove').disabled=p===center;
      graph.elements().removeClass('soft active');
      const el=graph.getElementById(p.n.id);
      if(p!==center)graph.elements().difference(el.closedNeighborhood()).addClass('soft');
      el.addClass('active');
      for(const [i,b] of [...$('mapList').children].entries())b.setAttribute('aria-pressed',String(points[i]===p));
    }
    function draw(){
      if(!center)return;
      graph?.destroy();
      ranked=[];
      for(const p of index.values())if(p!==center){
        const m=comparePapers(center,p);if(fits(m))ranked.push({p,m});
      }
      ranked.sort((a,b)=>b.m.score-a.m.score||b.p.year-a.p.year);
      points=[center,...ranked.slice(0,20).map(r=>r.p)];
      $('mapCount').textContent=(points.length-1)+' sur '+ranked.length+' voisins · '+index.size+' articles explorés';
      $('mapHint').textContent=ranked.length?'':'Aucun lien pour cette sélection. Essayez un autre article ou élargissez les filtres.';
      const years=points.map(p=>p.year).filter(Boolean),lo=Math.min(...years),hi=Math.max(...years);
      $('mapYears').textContent=years.length?(lo===hi?String(lo):lo+' → '+hi):'Année inconnue';
      const links=ranked.slice(0,20).map(({m},i)=>({i:0,j:i+1,m}));
      const extras=[];
      for(let i=1;i<points.length;i++)for(let j=i+1;j<points.length;j++){
        const m=comparePapers(points[i],points[j]);if(fits(m))extras.push({i,j,m});
      }
      const degrees=points.map(()=>0);
      for(const e of extras.sort((a,b)=>b.m.score-a.m.score)){
        if(degrees[e.i]>=3||degrees[e.j]>=3)continue;
        links.push(e);degrees[e.i]++;degrees[e.j]++;
      }
      const colors=['#4a75d9','#6561db','#8855cc','#b54eac','#cf467a','#dc5742'];
      const pos=points.map((p,i)=>{
        if(!i)return {x:0,y:0};
        const angle=points.length<=7?2*Math.PI*(i-1)/(points.length-1)-Math.PI/2:2.4*i;
        const radius=points.length<=7?185:110*Math.sqrt(i);
        return {x:radius*Math.cos(angle),y:radius*Math.sin(angle)};
      });
      // Repulsion keeps labels apart. Stronger links have shorter resting lengths.
      for(let step=0;step<180;step++){
        const f=points.map(()=>({x:0,y:0}));
        function force(i,j,attract,score=0){
          const dx=pos[i].x-pos[j].x,dy=pos[i].y-pos[j].y,d=Math.hypot(dx,dy)||1;
          const k=(attract?(110+125/(1+score)-d)*.044:Math.max(0,133-d)*.21+15000/(d*d+10))/d;
          f[i].x+=k*dx;f[i].y+=k*dy;f[j].x-=k*dx;f[j].y-=k*dy;
        }
        for(let i=0;i<pos.length;i++)for(let j=i+1;j<pos.length;j++)force(i,j,false);
        for(const e of links)force(e.i,e.j,true,e.m.score);
        for(let i=1;i<pos.length;i++){pos[i].x+=f[i].x;pos[i].y+=f[i].y}
      }
      const css=getComputedStyle(document.documentElement),ink=css.getPropertyValue('--text').trim(),bg=css.getPropertyValue('--bg').trim();
      const elements=points.map((p,i)=>({position:pos[i],data:{id:p.n.id,label:short(p),seed:i===0?1:0,
        size:28+Math.min(40,8*Math.sqrt(p.incoming.size)),color:p.year?colors[Math.round(5*(p.year-lo)/(hi-lo||1))]:'#8893a8'}}));
      for(const {i,j,m} of links)elements.push({data:{source:points[i].n.id,target:points[j].n.id,weight:1+Math.min(m.score,6)*.6,style:{bib:'solid',explicit:'dotted',metadata:'dashed'}[m.kind]}});
      graph=cytoscape({container:$('mapCanvas'),elements,layout:{name:'preset',fit:false},minZoom:.06,maxZoom:3,style:[
        {selector:'node',style:{width:'data(size)',height:'data(size)','background-color':'data(color)',label:'data(label)',color:ink,'text-valign':'bottom','text-margin-y':8,'font-size':12,'font-weight':600,'text-wrap':'wrap','text-max-width':122,'text-background-color':bg,'text-background-opacity':.88,'text-background-padding':2}},
        {selector:'node[seed=1]',style:{'border-width':6,'border-style':'double','border-color':ink}},
        {selector:'edge',style:{width:'data(weight)','line-style':'data(style)','line-color':'#928bb9','opacity':.78}},
        {selector:'.active',style:{'underlay-shape':'ellipse','underlay-color':'#9181fa','underlay-opacity':.24,'underlay-padding':9}},
        {selector:'.soft',style:{opacity:.18}}
      ]});
      graph.on('tap','node',evt=>display(index.get(evt.target.id())));
      graph.on('tap',evt=>{if(evt.target===graph)display(center)});
      $('mapList').replaceChildren(...points.map(p=>{
        const b=document.createElement('button');b.textContent=(p===center?'◎ ':'')+title(p);b.onclick=()=>{display(p);$('mapDetails').parentNode.scrollTop=0};return b;
      }));
      display(center);$('mapDetails').parentNode.scrollTop=0;fit();
    }
    function fit(){if(graph){graph.resize();graph.fit(graph.elements(),36);if(graph.zoom()>1.55){graph.zoom(1.55);graph.center()}}}
    launch.onclick=()=>start();inspect.onclick=()=>start(selectedNodeId);
    $('mapExit').onclick=()=>dialog.close();
    dialog.onclose=()=>{graph?.destroy();graph=null;index=null;history=[];points=[];ranked=[];selected=center=null};
    $('mapSource').onchange=e=>choose(index.get(e.target.value));
    $('mapQuery').oninput=choices;
    $('mapQuery').onkeydown=e=>{if(e.key==='Enter')choose(index.get($('mapSource').options[1]?.value))};
    $('mapKind').onchange=draw;
    $('mapMove').onclick=()=>choose(selected);
    $('mapBack').onclick=()=>choose(history.pop(),false);
    $('mapOpen').onclick=()=>{const id=selected.n.id;dialog.close();openNode(id)};
    const [plus,minus,reset]=dialog.querySelectorAll('.mapTools button');
    for(const [btn,scale] of [[plus,1.3],[minus,1/1.3]])btn.onclick=()=>graph.zoom({level:graph.zoom()*scale,renderedPosition:{x:graph.width()/2,y:graph.height()/2}});
    reset.onclick=fit;
    new ResizeObserver(()=>{if(dialog.open)fit()}).observe($('mapCanvas'));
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
    $('connectionsList').onclick=e=>{const b=e.target.closest('[data-open]');if(b)openNode(b.dataset.open)};
    setupZotero();
    setupNavigation();initViews();setupMap();setupBulk();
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
    const layoutChoice=document.createElement('select');
    layoutChoice.id='cxLayoutChoice';layoutChoice.setAttribute('aria-label','Disposition de la carte');
    layoutChoice.style.cssText='max-width:100%;min-height:36px;background:var(--panel,#172033);color:inherit;border:1px solid #778399;border-radius:8px;padding:5px';
    for(const [value,label] of [['galaxy','Galaxie'],['radial','Radiale'],['timeline','Chronologique'],['hierarchy','Hiérarchique'],['themes','Thématique'],['constellation','Constellations par degré'],['grid','Grille']]){
      const option=document.createElement('option');option.value=value;option.textContent=label;layoutChoice.append(option);
    }
    document.querySelector('.graph-toolbar').append(layoutChoice);
    layoutChoice.addEventListener('change',runLayout);
    $("fitBtn").addEventListener("click", () => cy?.fit(cy.elements().not('.filtered'), 60));
    $("allTypesBtn").addEventListener("click", () => {
      activeTypes = new Set(Object.keys(TYPES));
      renderTypeFilters();
      applyFilters();
    });
    $('searchInput').addEventListener('input',()=>{
      applyFilters();
      if(cy?.nodes().not('.filtered').length)cy.fit(cy.elements().not('.filtered'),48);
    });
    $("projectName").addEventListener("change", (e) => {
      state.project.name = e.target.value.trim() || "Mon projet de recherche";
      saveState();
    });
    $("exportBtn").addEventListener("click", exportProject);
    $("importInput").addEventListener("change", importProject);
    $("themeBtn").addEventListener("click", toggleTheme);
    $("demoBtn").addEventListener("click", loadDemo);
    $("clearBtn").addEventListener("click", clearProject);
    $("installBtn").addEventListener("click", () => window.CXInstall?.install());
    window.CXInstall?.refresh();

    document.addEventListener("keydown", e => {
      if(document.body.classList.contains('cx-active'))return;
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
    if(booted&&studio&&document.body.classList.contains('cx-active'))studio.reload();
    for(const id of folders)if(!state.nodes.some(n=>n.id===id))folders.delete(id);
    $('mapLaunch').hidden=!state.nodes.some(isArticle);
    const globalTab=document.querySelector('[data-view=global]');
    if(globalTab)globalTab.hidden=$('mapLaunch').hidden;
    if(mode==='global'&&$('mapLaunch').hidden)mode='all';
    $('bulkBar').hidden=$('mapLaunch').hidden;
    $('bulkBar').querySelector('.text-button').hidden=!state.project.globalReport;
    if(state.project.globalReport){
      const {phase,stats,result}=state.project.globalReport;
      $('bulkPhase').textContent=phase;$('bulkStats').textContent=stats;$('bulkResult').textContent=result;
      $('bulkMeter').value=1;$('bulkStop').hidden=true;$('bulkDone').hidden=false;
    }
    $('views').hidden=!state.nodes.length;
    if(!state.nodes.length)mode='all';
    document.querySelector('.workspace').classList.toggle('has-data',!!state.nodes.length);
    renderTypeFilters();
    $("nodeCount").textContent = state.nodes.length;
    $("edgeCount").textContent = state.edges.length;
    $("emptyState").classList.toggle("visible", state.nodes.length === 0);

    if (cy && !document.body.classList.contains('cx-active')) {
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
    const globalView=mode==='global';
    const allowed=globalView?null:scope();
    const label=globalView?'Filtrer par dossier':folders.size?folders.size+' dossier(s)':'Choisir les dossiers';
    const folderLabel=$('folderLabel')||$('folders');
    folderLabel.textContent=label;
    $('folders').title=label;
    $('folders').classList.toggle('scoped',!globalView&&folders.size>0);
    $('typeFilters').parentElement.hidden=globalView;
    $('searchInput').placeholder=globalView?'Repérer un article sur la carte…':'Rechercher un nœud, un tag, une note…';
    document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));
    const byId=new Map(state.nodes.map(n=>[n.id,n]));
    cy.batch(() => {
      cy.nodes().forEach(el => {
        const n = byId.get(el.id());
        const haystack = normalize([
          n?.title, n?.summary, n?.reference, n?.notes, ...(n?.tags || [])
        ].filter(Boolean).join(" "));
        const hidden = globalView ? !n||!isArticle(n) : !n || (mode==="article"&&!isArticle(n)) || (mode!=="all"&&n.type!==mode) || (allowed&&!allowed.has(n.id)) || !activeTypes.has(n.type) || (q && !haystack.includes(q));
        el.toggleClass("globalPaper",Boolean((globalView||(mode==='article'&&state.project.globalMap))&&n&&isArticle(n)));
        el.toggleClass("mapMatch",Boolean(globalView&&!hidden&&q&&haystack.includes(q)));
        el.toggleClass("mapDim",Boolean(globalView&&!hidden&&q&&!haystack.includes(q)));
        el.toggleClass("filtered", Boolean(hidden));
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
    if(mode==='global'){
      const matches=$('searchInput').value.trim()?cy.nodes('.mapMatch').length+' / ':'';
      $('visibleCount').textContent=matches+count+' article'+(count===1?'':'s')+' · '+cy.edges().not('.filtered').length+' liens';
      return;
    }
    $("visibleCount").textContent=count?count+" nœud(s) · "+cy.edges().not('.filtered').length+" lien(s)":"Aucun résultat · ↺ réinitialise la vue";
  }

  function newNode() {
    editingNewNode = true;
    selectedNodeId = null;
    $("inspectorMode").textContent = "Nouveau nœud";
    $("inspectorTitle").textContent = "Créer";
    $("nodeForm").reset();
    $("nodeType").value = mode==="all"?"concept":mode==="global"?"article":mode;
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
      if(mode==='global' ? data.type!=='article' : folders.size||!activeTypes.has(data.type)||(mode!=='all'&&mode!==data.type))resetView();
      $('searchInput').value='';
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
      if(state.nodes[index].review)state.nodes[index].review.notes=data.notes;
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
    const node=state.nodes.find(n=>n.id===id);
    $('checkRefs').hidden=node?.type!=='article'||!doiOf(node);
    $('mapInspect').hidden=!node||!isArticle(node);
    $('focusPaper').hidden=node?.type!=='article';
    const related = state.edges.filter(e => e.source === id || e.target === id)
      .sort((a,b)=>Number(b.relation==='crossref')-Number(a.relation==='crossref'));
    if (!related.length) {
      $("connectionsList").innerHTML = '<p class="save-state">Aucune relation pour ce nœud.</p>';
      return;
    }
    $("connectionsList").innerHTML = related.map(e => {
      const outgoing = e.source === id;
      const otherId = outgoing ? e.target : e.source;
      const other = state.nodes.find(n => n.id === otherId);
      return `<button type="button" class="connection-item" data-open="${escapeHtml(otherId)}"><strong>${escapeHtml(other?.title || "Nœud inconnu")}</strong><span>${["zrelated","similar","coupling"].includes(e.relation)?"↔":outgoing ? "→" : "←"} ${escapeHtml(e.label || e.relation || "lié à")}</span>${e.why?"<span>"+escapeHtml(e.why)+"</span>":""}</button>`;
    }).join("");
  }

  function openEdgeDialog(sourceId = null) {
    if (state.nodes.length < 2) {
      toast("Ajoutez au moins deux nœuds.");
      return;
    }
    const options = state.nodes.map(n => `<option value="${escapeHtml(String(n.id))}">${escapeHtml(n.title)}</option>`).join("");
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
    if (!cy || !cy.nodes().not('.filtered').length) return;
    cy.resize();
    const visible=cy.elements().not('.filtered');
    const choice=document.getElementById('cxLayoutChoice')?.value || 'galaxy';
    if(choice!=='galaxy'){
      const nodes=visible.nodes(), records=new Map(state.nodes.map(n=>[n.id,n]));
      if(choice==='timeline'||choice==='themes'||choice==='constellation'){
        const groups=new Map();
        nodes.forEach(n=>{
          const record=records.get(n.id())||{};
          const key=choice==='timeline'?String(yearOf(record)||'Sans date'):choice==='themes'?(record.tags?.[0]||'Sans thème'):String(n.degree());
          if(!groups.has(key))groups.set(key,[]);
          groups.get(key).push(n);
        });
        const ordered=[...groups].sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true}));
        cy.batch(()=>{
          let offset=0;
          ordered.forEach(([key,group],i)=>{
            group.sort((a,b)=>a.id().localeCompare(b.id()));
            const radius=110*Math.sqrt(group.length);
            group.forEach((n,j)=>{
              const angle=j*2.399963, r=100*Math.sqrt(j);
              n.position(choice==='timeline'?{x:i*260,y:j*130}:choice==='themes'?{x:offset+radius+r*Math.cos(angle),y:radius+r*Math.sin(angle)}:{x:offset+radius+r*Math.cos(angle),y:radius+r*Math.sin(angle)});
            });
            offset+=radius*2+180;
          });
        });
      }else{
        visible.layout({name:choice==='radial'?'concentric':choice==='hierarchy'?'breadthfirst':'grid',animate:false,fit:false,padding:45,avoidOverlap:true,concentric:n=>n.degree(),levelWidth:()=>2}).run();
      }
      cy.fit(visible,48);return;
    }
    if(mode==='collection'){
      visible.layout({name:'breadthfirst',directed:false,roots:visible.nodes().filter(n=>!n.outgoers('edge').not('.filtered').length),padding:35,spacingFactor:1.15,fit:false}).run();
      cy.fit(visible,48);return;
    }
    if(visible.nodes().length>120){
      // For large networks, group by weighted neighbourhood, independent of folders.
      if(mode==='article'||mode==='global'){
        const adj=new Map(visible.nodes().map(n=>[n.id(),[]]));
        visible.edges().forEach(e=>{
          const a=e.source().id(),b=e.target().id(),w=({crossref:6,cites:6,coupling:4,similar:1})[e.data('kind')]||2;
          adj.get(a)?.push([b,w]);adj.get(b)?.push([a,w]);
        });
        const labels=new Map([...adj.keys()].map(id=>[id,id]));
        for(let t=0;t<6;t++)for(const [id,peers] of adj){
          const votes=new Map();
          for(const [neighbour,w] of peers){
            const label=labels.get(neighbour);votes.set(label,(votes.get(label)||0)+w);
          }
          let max=votes.get(labels.get(id))||0;
          for(const [label,v] of votes)if(v>max){labels.set(id,label);max=v}
        }
        const groups=new Map();
        for(const [id,label] of labels){
          const key=adj.get(id).length?label:'isolated';
          if(!groups.has(key))groups.set(key,[]);
          groups.get(key).push(id);
        }
        const ordered=[...groups.values()].sort((a,b)=>b.length-a.length);
        const limit=Math.sqrt(labels.size)*240;
        let x=0,y=0,height=0;
        cy.batch(()=>{
          for(const group of ordered){
            group.sort((a,b)=>adj.get(b).length-adj.get(a).length);
            const radius=95*Math.sqrt(group.length),size=radius*2+125;
            if(x&&x+size>limit){x=0;y+=height;height=0}
            group.forEach((id,j)=>{
              const r=92*Math.sqrt(j),a=j*2.39996;
              cy.getElementById(id).position({x:x+radius+r*Math.cos(a),y:y+radius+r*Math.sin(a)});
            });
            x+=size;height=Math.max(height,size);
          }
        });
        cy.fit(visible,28);return;
      }
      const parents=new Map();
      for(const e of state.edges)if(e.relation==='zmember'&&!parents.has(e.source))parents.set(e.source,e.target);
      const groups=new Map();
      visible.nodes().forEach(n=>{
        const k=parents.get(n.id()) || (n.data('type')==='collection'?n.id():'manual');
        if(!groups.has(k))groups.set(k,[]);
        groups.get(k).push(n);
      });
      const limit=Math.sqrt(visible.nodes().length)*235;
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
      cy.fit(cy.elements().not('.filtered'),35);return;
    }
    visible.layout({
      name: "cose",
      animate: false,
      animationDuration: 480,
      fit: false,
      padding: 35,
      nodeRepulsion: 450000,
      idealEdgeLength: 130,
      randomize: true
    }).run();
    cy.fit(visible,48);
  }

  function exportProject() {
    const payload = JSON.stringify(state,(key,value)=>key==='binding'?undefined:value,2);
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
      if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)||parsed.nodes.some(n=>typeof n?.id!=='string'||typeof n.title!=='string'||(n.tags&&!Array.isArray(n.tags)))||new Set(parsed.nodes.map(n=>n.id)).size!==parsed.nodes.length||parsed.edges.some(e=>typeof e?.source!=='string'||typeof e?.target!=='string')) throw new Error("Format non reconnu");
      await zSync?.forget();
      if(parsed.project?.zSync)delete parsed.project.zSync.binding;
      state = {
        schemaVersion: parsed.schemaVersion || 1,
        project: parsed.project || { name: file.name.replace(/\.json$/i, "") },
        nodes: parsed.nodes,
        edges: parsed.edges
      };
      resetView(state.nodes.some(isArticle)?'global':'all');
      $("projectName").value = state.project.name || "Projet importé";
      saveState("Projet importé");
      closeInspector();
      refreshAll(true);
      toast("Projet importé.");
    } catch (err) {
      alert(`Import impossible : ${err.message}`);
    }
  }

  async function loadDemo() {
    if (state.nodes.length && !confirm("Remplacer le projet actuel par l’exemple Cognexus ?")) return;
    await zSync?.forget();resetView();state = demoState();
    $("projectName").value = state.project.name;
    saveState();
    closeInspector();
    refreshAll(true);
    toast("Exemple chargé.");
  }

  function clearProject() {
    $('resetDialog').showModal();
  }

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]').content=theme==='dark'?'#171629':'#f6f5fc';
    if (cy) {cy.style(graphStyle());applyFilters()}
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
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();




