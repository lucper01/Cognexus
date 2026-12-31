window.CXConnections=(()=>{
  let handle,owner,automatic=false,running=false;
  async function auto(context){
    if(!handle||!automatic||running||context.demo||document.querySelector("dialog[open]"))return;
    const project=context.state().project;
    if(owner!==project.bridge62?.uid)return;
    const folder=handle,cfg=structuredClone(project.bridge62);
    running=true;
    try{
      const data={...context,project};
      const pack=CXVault.build(data,context.papers.map((_,i)=>i),cfg.uid);
      const changes=await CXBridge.plan(pack,p=>read(folder,p),cfg.hashes);
      const safe=changes.filter(c=>!c.back&&["create","update"].includes(c.kind));
      if(!safe.length)return;
      const check=()=>{
        if(folder!==handle||!automatic||project!==context.state().project||document.querySelector("dialog[open]"))
          throw Error("Session changed");
      };
      await CXBridge.apply(safe,async(...args)=>{check();await write(folder,...args)},cfg.hashes);
      check();
      cfg.history=[{msg:"Auto · "+safe.length,action:"auto",at:Date.now()},...cfg.history].slice(0,40);
      await context.save(next=>next.project.bridge62=cfg);
    }catch(error){
      automatic=false;
      if(error.message!=="Session changed")alert("Cognexus · Auto OFF · "+error.message);
    }finally{running=false}
  }
  const {path,key,personal,clean}=CXVault;
  async function fileAt(root,path,create=false){
    try{
      const names=path.split("/"),name=names.pop();
      for(const folder of names)root=await root.getDirectoryHandle(folder,{create});
      return await root.getFileHandle(name,{create});
    }catch(e){if(!create&&e.name==="NotFoundError")return null;throw e}
  }
  async function read(root,path){
    const file=await fileAt(root,path);
    return file?(await file.getFile()).text():null;
  }
  async function write(root,path,text,old){
    if(await read(root,path)!==old)throw Error("Modification concurrente · "+path);
    const file=await fileAt(root,path,true),out=await file.createWritable();
    try{
      if(await (await file.getFile()).text()!==(old??""))throw Error("Modification concurrente · "+path);
      await out.write(text);await out.close();
    }catch(e){await out.abort().catch(()=>{});throw e}
  }
  function bibliography(list){
    const tex=x=>String(x||"").replace(/[\r\n]+/g," ").replace(/[\\{}]/g,"").replace(/[%&#_$]/g,"\\$&");
    return list.map(n=>"@"+(n.zType==="book"?"book":"article")+"{cx"+key(n.id)+",\n"+
      Object.entries({title:n.title,author:n.zAuthors?.join(" and "),year:n.zYear,journal:n.journal,doi:n.doi})
        .filter(([,v])=>v).map(([k,v])=>"  "+k+" = {"+tex(v)+"}").join(",\n")+"\n}").join("\n\n");
  }
  async function open({root,t,esc:e,state,save,papers,visible,rows,links,demo,one,zotero,reload,backup}){
    const project=state().project,field=demo?"demoBridge":"bridge62";
    const cfg=structuredClone(project[field]||{uid:crypto.randomUUID(),vault:"",hashes:{},history:[]});
    if(owner!==cfg.uid){automatic=false;handle=null;owner=cfg.uid}
    const all=papers.map((_,i)=>i),byId=new Map(papers.map((p,i)=>[p.id,i]));
    const d=document.createElement("dialog");d.id="cxConnect";root.append(d);
    const $=id=>d.querySelector("#cn"+id);
    const btn=(name,label,hot=false)=>`<button data-conn="${name}" class="${hot?"cxHot":""}">${label}</button>`;
    const when=x=>x?new Date(x).toLocaleString():t("Jamais","Never");
    const reviews=project[demo?"sampleReviews":"reviewsV5"]?.list||[];
    const scopes=[{name:t("Bibliothèque","Library"),ids:all},{name:t("Vue active","Active view"),ids:visible},
      ...reviews.map(r=>({name:r.name,ids:r.ids.filter(k=>byId.has(k)).map(k=>byId.get(k))}))];
    if(one!=null)scopes.push({name:papers[one].title,ids:[one]});
    const card=(title,body)=>`<article><h3>${title}</h3>${body}</article>`;
    const menu=[
      ["notion","Notion","CSV"],["drive","Google Drive","JSON"],["overleaf","Overleaf","BibTeX"],
      ["quarto","Quarto","QMD + BibTeX"],["logseq","Logseq","Markdown"]];
    const data={project,papers,rows,links,demo};
    let plan=[],pending=[],busy=false,dirty=false;
    const names={create:t("Création","Create"),update:t("Mise à jour","Update"),same:t("Identique","Same"),protected:t("Protégé","Protected"),conflict:t("Conflit","Conflict")};
    const settings=async(msg,action)=>{
      cfg.vault=$("Vault").value.trim();
      if(msg)cfg.history=[{msg,action,at:Date.now()},...cfg.history].slice(0,40);
      await save(s=>s.project[field]=structuredClone(cfg));
      status();
    };
    function status(){
      $("History").innerHTML=cfg.history.map(h=>`<p>${when(h.at)} · ${e(h.msg)}</p>`).join("")||"…";
      $("Folder").textContent=handle?"● "+handle.name:t("Dossier non connecté","Folder disconnected");
      for(const [id] of menu)$(id).textContent=when(cfg.history.find(h=>h.action===id)?.at);
    }
    function scope(){return scopes[+$("Scope").value].ids}
    function pack(ids=scope()){
      if(!ids.length)throw Error(t("Sélection vide","Empty selection"));
      return CXVault.build(data,ids,cfg.uid);
    }
    d.innerHTML=`<header><div><small>COGNEXUS 10.0 β · ${demo?"DÉMO":e(project.name)}</small><h2>${t("Connexions","Connections")}</h2></div>${btn("close",t("Fermer","Close"))}</header>
      <div id="cnStatus" role="status"></div><section>
      <div class="cnGrid"><div>
      ${card("Obsidian",`<label>${t("Périmètre des exports","Export scope")}<select id="cnScope">${scopes.map((s,i)=>`<option value="${i}" ${i===(one==null?1:scopes.length-1)?"selected":""}>${e(s.name)} · ${s.ids.length}</option>`).join("")}</select></label>
       ${btn("zip",t("↓ Coffre ZIP","↓ Vault ZIP"),true)}${btn("canvas","↓ Canvas")}${btn("base","↓ Bases")}
       <p>${t("Extraire le ZIP à la racine d’un coffre vide. Canvas et Bases utilisent les chemins du ZIP.","Extract into an empty vault root. Canvas and Bases use ZIP paths.")}</p>
       <label>${t("Nom du coffre Obsidian","Obsidian vault name")}<input id="cnVault" value="${e(cfg.vault)}" placeholder="STOLF"></label>
       <label>${t("Fiche individuelle","Individual note")}<select id="cnPaper">${papers.map((n,i)=>`<option value="${i}" ${i===one?"selected":""}>${e(n.title)}</option>`).join("")}</select></label>
       ${btn("md","↓ Markdown")}${btn("open",t("Ouvrir dans Obsidian ↗","Open in Obsidian ↗"))}`)}
      ${card(t("Dossier local","Local folder"),`<small id="cnFolder"></small>
       <p>${t("Sélectionner la racine du coffre. La synchronisation concerne toute la bibliothèque et uniquement le dossier Cognexus. Les notes personnelles peuvent revenir dans les fiches de lecture.","Choose the vault root. Sync covers the full library and only the Cognexus folder. Personal notes can be brought back into reading sheets.")}</p>
       ${demo?t("La démo permet les exports uniquement.","Demo supports exports only."):window.showDirectoryPicker?btn("folder",t("Choisir un coffre","Choose vault"))+btn("preview",t("Prévisualiser","Preview"),true)+btn("disconnect",t("Déconnecter","Disconnect"))+`<label><input id="cnAuto" type="checkbox" ${automatic?"checked":""}> ${t("Actualiser automatiquement le coffre après recalcul de la galaxie pendant cette session. Retours et conflits à valider manuellement.","Refresh the vault on galaxy recomputation this session. Review incoming notes and conflicts manually.")}</label>`:t("Navigateur incompatible avec l’accès direct. Utiliser Bridge ou le ZIP.","No direct folder access here. Use Bridge or ZIP.")}`)}
      </div><div>
      ${card("Cognexus Bridge",`<p>${t("Extension Obsidian · échange par fichiers, sans serveur. Installer le dossier décompressé dans .obsidian/plugins puis activer l’extension.","Obsidian plugin · serverless file exchange. Extract the plugin folder under .obsidian/plugins and enable it.")}</p>
       ${btn("plugin",t("↓ Extension 6.2","↓ Plugin 6.2"))}
       ${demo?"":`<p>${t("Importer le paquet complet depuis la palette de commandes d’Obsidian. Après édition, exporter les notes puis charger le fichier Retour ici.","Import the full package from the Obsidian command palette. After editing, export notes and load the return file here.")}</p>
       ${btn("package",t("↓ Paquet complet","↓ Full package"))}${btn("return",t("Lire le retour","Read return file"))}<input hidden type="file" id="cnReturn" accept=".json">`}
       <p><a target="_blank" rel="noreferrer" href="https://github.com/lucper01/Cognexus#cognexus-bridge">${t("Guide et limites","Instructions and limits")} ↗</a></p>`)}
      ${card("Zotero",`<small>${t("Dernière vérification","Last checked")} · ${when(project.zSync?.checked)}</small>${btn("zotero",t("Configurer et synchroniser","Configure and sync"))}`)}
      </div></div>
      <article id="cnReview" hidden></article>
      <h3>${t("Passerelles par fichiers","File exports")}</h3>
      <p>${t("Import manuel dans l’outil cible. Les dates indiquent les exports demandés. Drive reçoit une sauvegarde complète à déposer manuellement.","Import manually in the destination app. Dates track requested exports. Upload the full backup to Drive manually.")}</p>
      <div class="cnCards">${menu.map(([id,name,fmt])=>card(name,btn(id,"↓ "+fmt)+`<small id="cn${id}"></small>`)).join("")}</div>
      <details><summary>${t("Historique local","Local history")}</summary><div id="cnHistory"></div></details>
      </section>`;
    d.showModal();status();
    function report(s){$("Status").textContent=s}
    function clear(){plan=[];pending=[];$("Review").hidden=true;$("Review").innerHTML=""}
    async function preview(returned){
      clear();
      const incoming=[];
      if(returned){
        if(returned.format!=="notes/6.2"||returned.project!==cfg.uid||!Array.isArray(returned.notes))throw Error(t("Projet ou format incompatible.","Project or format mismatch."));
        incoming.push(...returned.notes);
      }else{
        if(!handle)throw Error(t("Choisir un coffre.","Choose vault."));
        plan=await CXBridge.plan(pack(all),p=>read(handle,p),cfg.hashes);
        for(const c of plan)if(c.back)incoming.push(c.back);
      }
      const seen=new Set();
      for(const n of incoming){
        if(typeof n.notes!=="string"||!byId.has(n.id)||seen.has(n.id)||!/^[a-f0-9]{64}$/.test(n.base))throw Error(t("Retour invalide ou article absent.","Invalid return or missing paper."));
        seen.add(n.id);
        const p=papers[byId.get(n.id)],current=personal(p);
        if(n.notes!==current)pending.push({...n,current,title:p.title,conflict:await CXBridge.digest(current)!==n.base});
      }
      const counts=Object.entries(names).map(([k,label])=>label+" · "+plan.filter(c=>c.kind===k).length).join(" / ");
      $("Review").hidden=false;
      $("Review").innerHTML=`<h3>${t("Vérifier avant écriture","Review before writing")}</h3>
        <p>${returned?"":counts} · ${pending.length} ${t("notes reçues","incoming notes")}</p>
        <p>${t("Aucune suppression. Les fichiers protégés restent intacts. Choisir la version de chaque note modifiée. Après un échange par Bridge, renvoyer le paquet pour actualiser les fiches.","No deletions. Protected files stay unchanged. Choose a version for each changed note. After Bridge exchange, resend the package to refresh notes.")}</p>
        <details><summary>${t("Fichiers concernés","Affected files")}</summary>${plan.filter(c=>c.kind!=="same").map(c=>`<p>${names[c.kind]} · ${e(c.f.path)}</p>`).join("")}</details>
        ${pending.map((n,i)=>`<h4>${n.conflict?"⚠ "+names.conflict+" · ":""}${e(n.title)}</h4><div class="cnGrid"><pre>Cognexus\n${e(n.current)}</pre><pre>Obsidian\n${e(n.notes)}</pre></div>
        <select id="cnChoice${i}" aria-label="${e(n.title)}"><option value="">${t("Ignorer","Skip")}</option><option value="in" ${n.conflict?"":"selected"}>Obsidian → Cognexus</option>
        ${returned?"":'<option value="out">Cognexus → Obsidian</option>'}<option value="both">${t("Conserver les deux textes","Keep both texts")}</option></select>`).join("")}
        ${btn("apply",t("Appliquer la sélection","Apply selection"),true)}${btn("cancel",t("Annuler","Cancel"))}`;
      $("Review").scrollIntoView({block:"start"});
      report(returned?"Bridge · "+pending.length:counts);
    }
    async function apply(){
      const updates=new Map(),changes=plan.map(c=>({...c})),byPaper=new Map(changes.map(c=>[c.f.id,c]));
      for(const [i,n] of pending.entries()){
        const choice=$("Choice"+i).value,c=byPaper.get(n.id);
        if(!choice)continue;
        const value=choice==="in"?n.notes:choice==="out"?n.current:n.current+"\n\n---\n\n"+n.notes;
        if(choice!=="out")updates.set(n.id,{value,was:n.current});
        if(c){
          c.kind="update";c.next=await CXBridge.compose(c.f.head,value);
        }
      }
      if(updates.size){
        await save(next=>{
          const map=new Map(next.nodes.map(n=>[n.id,n]));
          for(const [id,{was,value}] of updates){
            const n=map.get(id);
            if(!n||personal(n)!==was)throw Error(t("Fiche modifiée. Relancer la comparaison.","Paper changed. Preview again."));
            n.notes=value;n.review={...n.review,notes:value};
          }
        });
        dirty=true;
        for(const [id,{value}] of updates){
          const i=byId.get(id);papers[i]={...papers[i],notes:value,review:{...papers[i].review,notes:value}};
        }
      }
      await CXBridge.apply(changes,(...args)=>write(handle,...args),cfg.hashes);
      const msg=t("Fichiers écrits","Written files")+" · "+changes.filter(c=>["create","update"].includes(c.kind)).length+" / "+t("Notes importées","Imported notes")+" · "+updates.size;
      await settings(msg,"sync");clear();report(msg);
    }
    const download=CXExchange.download;
    async function action(a){
      if(a==="close"){await settings();d.close();return}
      if(a==="zotero"){await settings();d.close();zotero();return}
      if(a==="cancel"){clear();report("");return}
      if(a==="folder"){
        const folder=await window.showDirectoryPicker({mode:"readwrite",id:"cognexus"});
        automatic=false;$("Auto").checked=false;clear();handle=folder;
        if(!cfg.vault)$("Vault").value=folder.name;
        await settings();return preview();
      }
      if(a==="disconnect"){automatic=false;$("Auto").checked=false;handle=null;clear();status();report("");return}
      if(a==="preview")return preview();
      if(a==="apply")return apply();
      if(a==="return"){$("Return").value="";$("Return").click();return}
      if(a==="open"){
        const v=$("Vault").value.trim();
        if(!v||!papers.length)throw Error(t("Renseigner le coffre et choisir un article.","Enter vault and choose a paper."));
        location.href="obsidian://open?vault="+encodeURIComponent(v)+"&file="+encodeURIComponent(path(papers[+$("Paper").value]));
        return settings();
      }
      const list=scope().map(i=>papers[i]);
      const file="Cognexus";
      if(!list.length&&!["plugin","drive","md","package"].includes(a))throw Error(t("Sélection vide","Empty selection"));
      if(a==="plugin"){
        const entries={};
        for(const name of ["main.js","manifest.json"]){
          const p="cognexus-bridge/"+name,res=await fetch("./"+p);
          if(!res.ok)throw Error(p);
          entries[p]=await res.text();
        }
        download("cognexus-bridge.zip",CXExchange.zip(entries),"application/zip");
      }else if(a==="package"){
        await settings();
        download("Cognexus-Bridge.json",JSON.stringify(pack(all)),"application/json");
      }else if(a==="zip"){
        await settings();
        download(file+".zip",await CXVault.archive(pack()),"application/zip");
      }else if(a==="canvas"||a==="base"){
        const f=pack().files.find(f=>f.path.endsWith("."+a));
        download(f.path.split("/").pop(),f.head,"text/plain");
      }else if(a==="md"){
        const n=papers[+$("Paper").value];if(!n)throw Error("∅");
        const f=pack(all).files.find(f=>f.id===n.id);
        download(f.path.split("/").pop(),await CXBridge.compose(f.head,f.notes),"text/markdown");
      }else if(a==="drive"){await settings();backup()}
      else if(a==="notion"){
        const csv=[["Name","Authors","Year","DOI","Abstract","Notes"],...list.map(n=>[n.title,n.zAuthors?.join(", "),n.zYear,n.doi,n.summary,personal(n)])];
        download(file+"-Notion.csv","\ufeff"+csv.map(r=>r.map(s=>'"'+String(s??"").replace(/^\s*[=+\-@]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n"),"text/csv");
      }else if(a==="overleaf")download("references.bib",bibliography(list),"text/plain");
      else if(a==="quarto")download(file+"-Quarto.zip",CXExchange.zip({
        "references.bib":bibliography(list),
        "synthese.qmd":'---\ntitle: "Cognexus"\nbibliography: references.bib\n---\n\n'+list.map(n=>"## "+clean(n.title)+"\n\n[@cx"+key(n.id)+"]\n\n"+personal(n).split("\n").map(x=>"> "+x).join("\n")).join("\n\n")
      }),"application/zip");
      else if(a==="logseq")download(file+"-Logseq.zip",CXExchange.zip(Object.fromEntries(list.map(n=>["pages/CX-"+key(n.id)+".md","title:: "+clean(n.title)+"\ndoi:: "+clean(n.doi)+"\n- "+clean(n.reference)+"\n- "+clean(n.summary)+"\n- "+personal(n).replaceAll("\n","\n  ")]))),"application/zip");
      const msg=t("Export demandé","Export requested")+" · "+(menu.find(x=>x[0]===a)?.[1]||a);
      await settings(msg,a);report(msg);
    }
    async function run(fn){
      if(busy)return;busy=true;report("…");
      try{await fn();if($("Status").textContent==="…")report("")}
      catch(err){
        clear();report(err.name==="AbortError"?t("Annulé","Cancelled"):err.message);
        if(err.name!=="AbortError")await settings("⚠ "+err.message,"error").catch(()=>{});
      }finally{busy=false}
    }
    if($("Auto"))$("Auto").onchange=()=>{
      if(!handle){$("Auto").checked=false;report(t("Choisir un coffre.","Choose vault."));return}
      automatic=$("Auto").checked;
      report(automatic?"Auto ON":"Auto OFF");
    };
    if($("Return"))$("Return").onchange=()=>run(async()=>{if($("Return").files[0])await preview(JSON.parse(await $("Return").files[0].text()))});
    d.onclick=ev=>{const b=ev.target.closest("[data-conn]");if(b)return run(()=>action(b.dataset.conn))};
    d.oncancel=ev=>{ev.preventDefault();run(()=>action("close"))};
    d.onclose=()=>{d.remove();if(dirty)reload()};
  }
  open.auto=auto;
  return open;
})();
