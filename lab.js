window.CXLab=(()=>{
  "use strict";
  const doi=x=>String(x||"").trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//,"");
  const valid=d=>/^10\.\d{4,9}\/\S+$/.test(d);
  function candidates(rows,visible,spread){
    const known=new Set(rows.map(r=>doi(r.d))), found=new Map();
    for(const i of visible)for(const d of new Set(rows[i].refs.map(doi))){
      if(!valid(d)||known.has(d))continue;
      if(!found.has(d))found.set(d,{d,from:[],groups:new Set()});
      const hit=found.get(d);hit.from.push(i);hit.groups.add(rows[i].cluster);
    }
    const score=h=>(1-spread)*h.from.length+spread*h.groups.size;
    return [...found.values()].sort((a,b)=>score(b)-score(a)||b.groups.size-a.groups.size||a.d.localeCompare(b.d));
  }
  function counts(review){
    const c=Array(9).fill(0);
    for(const id of review.ids){
      const step=review.notes["@"+id]?.step;
      c[Number.isInteger(step)&&step>=0&&step<9?step:0]++;
    }
    return c;
  }
  function flow(review,t,e){
    const c=counts(review),n=review.ids.length,s=n-c[4],r=s-c[0]-c[1]-c[5]-c[6];
    const steps=[
      [t("Notices identifiées","Records identified"),n,t("Doublons","Duplicates"),c[4]],
      [t("Tri des notices","Screening"),s,t("Exclues / en attente","Excluded / pending"),(c[5]+c[6])+" / "+(c[0]+c[1])],
      [t("Textes recherchés","Reports sought"),r,t("Non obtenus","Not retrieved"),c[8]],
      [t("Textes évalués ou en attente","Eligibility or pending"),r-c[8],t("Exclus / en attente","Excluded / pending"),c[7]+" / "+c[2]],
      [t("Rapports inclus","Included reports"),c[3]]
    ];
    return '<svg viewBox="0 0 680 400" xmlns="http://www.w3.org/2000/svg" font-family="sans-serif" font-size="15" role="img" aria-label="Flow"><rect width="680" height="400" fill="#10172d"/>'+steps.map(([a,b,x,y],i)=>
      '<g transform="translate(15 '+(12+i*80)+')"><rect width="310" height="54" rx="10" fill="#acece3"/><text x="15" y="33">'+e(a)+' · '+b+'</text>'+(x?'<path d="M155 54v22m-5 -6l5 6 5 -6M310 27h39m-6 -5l6 5 -6 5" stroke="#aabada" fill="none"/><rect x="355" width="290" height="54" rx="10" fill="#293558"/><text x="370" y="33" fill="white">'+e(x)+' · '+y+'</text>':'')+'</g>').join("")+'</svg>';
  }
  // Scheduled requests only for searches explicitly enabled in this browser.
  let running=false;
  async function poll({state,save},id){
    if(running)return;
    running=true;
    try{
      const project=state().project;
      for(const rule of project.watch10||[]){
        if(id?rule.id!==id:(!rule.auto||localStorage.getItem("cxConsent."+rule.id)!==rule.query||Date.now()-(rule.attempt||0)<86400000))continue;
        if(!navigator.onLine)break;
        const now=Date.now();
        let results,error;
        try{
          const url=new URL("https://api.crossref.org/works");
          url.search=new URLSearchParams({"query.bibliographic":rule.query,sort:"published",order:"desc",rows:"40"});
          const res=await fetch(url,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(16000)});
          if(!res.ok)throw Error("HTTP "+res.status);
          results=(await res.json()).message.items.map(CXSources.cross).filter(x=>x.title&&valid(doi(x.doi)));
        }catch(err){error=err.message}
        await save(next=>{
          const dest=next.project.watch10?.find(x=>x.id===rule.id&&x.query===rule.query);
          if(!dest)return;
          dest.attempt=now;dest.error=error||"";
          if(!results)return;
          const local=new Set(next.nodes.map(n=>doi(n.doi))),seen=new Set(dest.seen||[]);
          const fresh=results.filter(m=>{const d=doi(m.doi);if(local.has(d)||seen.has(d))return false;seen.add(d);return true});
          dest.seen=[...seen].slice(-3000);
          dest.items=[...fresh,...dest.items].slice(0,120);dest.last=now;dest.count=fresh.length;
        });
      }
    }finally{running=false}
  }
  function watch(ctx){
    const run=()=>{if(!document.hidden&&navigator.onLine&&!document.querySelector("dialog[open]"))poll(ctx).catch(console.warn)};
    setInterval(run,3600000);window.addEventListener("online",run);
    document.addEventListener("visibilitychange",run);setTimeout(run,5000);
  }
  function open(ctx){
    const {root,t,esc:e,state,save,papers,rows,visible,demo,action,detail,importHit}=ctx;
    const d=document.createElement("dialog");d.id="cxLab";root.append(d);
    const tabs=[t("Découverte","Discovery"),t("Comparaison","Comparison"),t("Sélection","Screening"),t("Effets","Effects"),t("Rédaction","Writing"),t("Veille","Watch")];
    const key=demo?"sampleReviews":"reviewsV5",project=()=>state().project;
    const book=()=>project()[key],review=()=>book()?.list[book().index];
    const byId=new Map(papers.map((p,i)=>[p.id,i]));
    const title=id=>papers[byId.get(id)]?.title||review()?.notes["@"+id]?.title||id;
    const source=id=>rows[byId.get(id)]?.d||papers[byId.get(id)]?.reference||id;
    const included=()=>review()?.ids.filter(id=>review().notes["@"+id]?.step===3)||[];
    const note=id=>review()?.notes["@"+id]||{};
    const get=id=>d.querySelector("#lab"+id);
    const btn=(a,label,v="",hot=false)=>'<button data-l="'+a+'" data-id="'+e(v)+'" class="'+(hot?'cxHot':'')+'">'+e(label)+'</button>';
    const link=x=>valid(doi(x))?'<a target="_blank" rel="noreferrer" href="https://doi.org/'+e(doi(x))+'">'+e(x)+' ↗</a>':e(x);
    const field=(id,label,v="")=>'<label>'+e(label)+'<input id="lab'+id+'" value="'+e(v)+'"></label>';
    const val=id=>get(id).value.trim();
    const select=(id,list)=>'<select aria-label="'+e(t("Source","Source"))+'" id="lab'+id+'">'+list.map(x=>'<option value="'+e(x)+'">'+e(title(x))+'</option>').join("")+'</select>';
    const research=()=>btn("review",t("Ouvrir EvidenceFlow","Open EvidenceFlow"),0,true)+" "+btn("review","PaperDNA",1)+" "+btn("review","DebateMap",2);
    let tab=0,spread=40,page=0,items=[],selected=0,hits=[],watchId="",dirty=false;
    const cache=new Map();
    const leave=()=>!dirty||confirm(t("Abandonner la saisie non enregistrée ?","Discard unsaved input?"));
    d.oncancel=ev=>{if(!leave())ev.preventDefault()};
    d.onclose=()=>d.remove();
    function discovery(){
      items=candidates(rows,visible,spread/100);
      const slice=items.slice(page*12,page*12+12);
      const h=items[selected];
      if(!h)return '<p>'+t("Aucun DOI externe dans les références connues. Ajoutez une recherche thématique dans Veille ou utilisez Découvrir.","No external DOI in known references. Use Watch or Discover.")+'</p>'+btn("tab",tabs[5],5)+" "+btn("discover",t("Découvrir","Discover"));
      const m=cache.get(h.d);
      const path=(x,y,j)=>'<path d="M160 '+y+' Q300 '+y+' 450 '+(40+28*j)+'" stroke="'+(j+page*12===selected?'#72f1cf':'#64769e')+'" opacity=".65" fill="none"/>';
      const index=new Map();
      for(const x of [h,...slice])for(const i of x.from)if(index.size<12&&!index.has(i))index.set(i,index.size);
      const graph='<svg viewBox="0 0 660 390" xmlns="http://www.w3.org/2000/svg" font-size="13"><rect width="660" height="390" rx="16" fill="#10172d"/>'+slice.map((x,j)=>x.from.filter(i=>index.has(i)).map(i=>path(x,40+index.get(i)*28,j)).join("")).join("")+[...index].map(([i,k])=>'<circle cx="160" cy="'+(40+k*28)+'" r="6" fill="#79b8ff"/><text fill="white" x="10" y="'+(44+k*28)+'">'+e(papers[i].title.slice(0,17))+'…</text>').join("")+slice.map((x,j)=>'<g data-pick="'+(page*12+j)+'" style="cursor:pointer"><circle cx="450" cy="'+(40+j*28)+'" r="10" fill="#73ead7" fill-opacity="'+(x===h?1:.22)+'" stroke="#73ead7"/><text x="468" y="'+(44+j*28)+'" fill="white">'+e(x.d.slice(0,23))+'</text></g>').join("")+'</svg>';
      return '<label>'+t("Fréquence locale ↔ diversité des communautés","Local frequency ↔ community breadth")+' · '+spread+'%<input id="labSpread" type="range" min="0" max="100" value="'+spread+'"></label><p>'+items.length+' DOI · '+t("Aperçu de 12 sources et 12 suggestions au maximum. Classement fondé sur les bibliographies connues.","Preview of up to 12 sources and 12 suggestions. Ranked from known references.")+'</p><div class="labGrid"><div>'+graph+'<div>'+btn("prev","‹")+" "+(page+1)+" / "+Math.ceil(items.length/12)+" "+btn("next","›")+'</div><select aria-label="DOI" id="labPick">'+slice.map((x,i)=>'<option value="'+(page*12+i)+'" '+(x===h?'selected':'')+'>'+e(x.d)+'</option>').join("")+'</select></div><article>'+link(h.d)+'<h3>'+e(m?.title||t("Référence absente","Missing reference"))+'</h3>'+ (m?e([m.authors?.join(", "),m.year,m.journal].filter(Boolean).join(" · "))+"<p>"+btn("import",t("Ajouter au projet","Add to project"),"",true)+btn("zotero","＋ Zotero")+"</p>":btn("resolve",t("Rechercher sur Crossref","Look up on Crossref")))+'<p>'+h.from.length+' '+t("sources locales","local sources")+' · '+h.groups.size+' '+t("groupes","groups")+'</p>'+h.from.map(i=>btn("paper",papers[i].title,i)).join("")+'</article></div>';
    }
    const fields=t("Objectifs|Hypothèses|Population|Effectif|VI|VD|Paradigme|Matériel|Analyses|Résultats|Effets|Limites|Perspectives","Aims|Hypotheses|Population|Sample|IV|DV|Paradigm|Materials|Analyses|Results|Effects|Limits|Perspectives").split("|");
    function compare(){
      const r=review(),ids=included();
      const relations=r.debates.filter(x=>ids.includes(x.a)&&ids.includes(x.b));
      const topics=new Map();
      for(const x of relations){
        const k=x.topic.trim().toLowerCase();
        if(!topics.has(k))topics.set(k,[]);
        topics.get(k).push(x);
      }
      return research()+'<p>'+ids.length+" "+t("rapports inclus. Les lacunes ci-dessous concernent la saisie dans ce corpus.","included reports. Gaps below refer to missing data in this corpus.")+'</p>'+
      '<div class="labTable"><table><thead><tr><th>'+t("Critère","Field")+'</th>'+ids.map(id=>'<th>'+e(title(id))+'<br>'+link(source(id))+'</th>').join("")+'</tr></thead><tbody>'+
      fields.map((f,i)=>'<tr><th>'+f+'<br>'+ids.filter(id=>note(id)["f"+i]&&note(id)["s"+i]).length+'/'+ids.length+'</th>'+ids.map(id=>'<td>'+e(note(id)["f"+i]||"·")+'<small>'+e(note(id)["s"+i]||(note(id)["f"+i]?t("Source manquante","Missing source"):""))+'</small></td>').join("")+'</tr>').join("")+'</tbody></table></div>'+
      [...topics].map(([topic,list])=>'<article><h3>'+e(topic)+'</h3>'+list.map(x=>'<p>'+e(title(x.a))+" ↔ "+e(title(x.b))+" · "+e(["?",t("Accord","Agreement"),t("Contradiction","Conflict"),t("Partiel","Partial"),t("Réplication directe","Direct replication"),t("Réplication conceptuelle","Conceptual replication")][x.type])+" · "+e(x.source)+'</p>').join("")+'</article>').join("");
    }
    function selection(){
      const r=review(),reasons=new Map();
      for(const id of r.ids)if(note(id).step===7){
        const reason=note(id).reason||"?";reasons.set(reason,(reasons.get(reason)||0)+1);
      }
      return research()+'<h3>PRISMA · '+t("Flux simplifié des notices","Simplified record flow")+'</h3>'+flow(r,t,e)+
        '<p>'+t("Une notice compte pour un rapport. Plusieurs rapports peuvent décrire une même étude.","One record counts as one report. A study may have multiple reports.")+'</p>'+
        [...reasons].map(([why,n])=>'<p>'+e(why)+' × '+n+'</p>').join("")+
        btn("svg","SVG")+btn("audit",t("Journal CSV","Audit CSV"));
    }
    const effects=()=> (review()?.effects10||[]).filter(x=>included().includes(x.id));
    const effectRows=()=>[["Study ID","Source","Reference","Locator","Outcome","Metric","Estimate","SE","Variance","Group"],...effects().map(x=>[x.study,title(x.id),source(x.id),x.loc,x.outcome,x.metric,x.est,x.se,x.se*x.se,x.group])];
    function effectForm(){
      const ids=included();
      if(!ids.length)return research()+'<p>'+t("Inclure au moins une notice.","Include at least one record.")+'</p>';
      return '<p>'+t("Préparation pour méta-analyse. Saisir une estimation et son erreur standard sur la même échelle. Réutiliser le code étude pour les effets dépendants.","Meta-analysis preparation. Enter estimates and SE on the same scale. Reuse study ID for dependent effects.")+'</p>'+
        select("Paper",ids)+'<div class="labGrid">'+field("Study",t("Code étude","Study ID"))+field("Loc",t("Page, tableau ou extrait","Page, table or excerpt"))+field("Outcome",t("Critère","Outcome"))+field("Metric",t("Mesure (g, log OR…)","Metric (g, log OR…)"))+field("Est",t("Estimation","Estimate"))+field("Se",t("Erreur standard","Standard error"))+field("Group",t("Sous-groupe facultatif","Optional subgroup"))+'</div>'+btn("effect",t("Enregistrer","Save"),"",true)+btn("effectsCSV","CSV")+
        effects().map(x=>'<article>'+e([x.study,title(x.id),x.outcome,x.metric,x.est,"SE "+x.se,x.loc].join(" · "))+btn("removeEffect","×",x.uid)+'</article>').join("");
    }
    const claims=()=>review()?.claims10||[];
    const ready=x=>included().includes(x.id)&&byId.has(x.id)&&x.loc&&x.text;
    const sections=t("Introduction|Méthode|Résultats|Discussion","Introduction|Methods|Results|Discussion").split("|");
    function writing(){
      const ids=included().filter(id=>byId.has(id));
      return research()+'<p>'+t("Chaque paragraphe doit renvoyer à une notice incluse et à un emplacement précis. Vérifiez le contenu dans l’original.","Each paragraph needs an included record and a precise locator. Check against the original.")+'</p>'+
      (ids.length?select("Paper",ids)+'<select id="labSection" aria-label="Section">'+sections.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join("")+'</select>'+field("Loc",t("Page, tableau ou extrait","Page, table or excerpt"))+'<textarea id="labClaim" rows="4" aria-label="Texte / Text"></textarea>'+btn("fill",t("Reprendre le résultat PaperDNA","Use PaperDNA result"))+btn("claim",t("Enregistrer","Save"),"",true):"")+
      '<p>'+btn("word","Word")+btn("bundle","Quarto · LaTeX · BibTeX")+'</p>'+
      claims().map((x,i)=>'<article><strong>'+sections[x.section]+" · "+e(title(x.id))+'</strong><p>'+e(x.text)+'</p>'+link(source(x.id))+" · "+e(x.loc)+(ready(x)?"":" ⚠ "+t("Source indisponible","Source unavailable"))+'<br>'+btn("up","↑",i)+btn("down","↓",i)+btn("removeClaim","×",x.uid)+'</article>').join("");
    }
    function manuscript(format){
      const list=claims();
      if(!list.length||!list.every(ready))throw Error(t("Ajoutez un paragraphe ou rétablissez les sources absentes.","Add a paragraph or restore missing sources."));
      const ids=[...new Set(list.map(x=>x.id))],name=review().name;
      const tex=x=>String(x).replace(/[\\{}%$&#_^~]/g,c=>({"\\":"\\textbackslash{}","^":"\\textasciicircum{}","~":"\\textasciitilde{}"}[c]||"\\"+c));
      const md=x=>String(x).replace(/[^\p{L}\p{M}\p{N}\s]/gu,c=>"&#"+c.codePointAt(0)+";").replace(/\s+/g," ");
      const data=[["Section","Texte / Text","Source"],[name,"",""]];
      let q='---\nbibliography: references.bib\nformat: docx\n---\n\n# '+md(name)+'\n';
      let l='\\documentclass{article}\n\\usepackage{fontspec}\n\\begin{document}\n\\section*{'+tex(name)+'}\n';
      sections.forEach((s,j)=>{
        const part=list.filter(x=>x.section===j);if(!part.length)return;
        q+='\n## '+s+'\n';l+='\\section{'+s+'}\n';
        for(const x of part){
          const k="ref"+(ids.indexOf(x.id)+1);
          data.push([s,x.text,[title(x.id),source(x.id),x.loc].join(" · ")]);
          q+='\n'+md(x.text)+' [@'+k+', '+md(x.loc)+']\n';
          l+=tex(x.text)+' \\cite{'+k+'} ('+tex(x.loc)+')\n\n';
        }
      });
      const bib=ids.map((id,i)=>{
        const p=papers[byId.get(id)],r=rows[byId.get(id)];
        const fields={title:p.title,author:p.zAuthors?.join(" and "),year:r.y||"",journal:p.journal,doi:r.d};
        return '@'+(p.journal?"article":"misc")+'{ref'+(i+1)+',\n'+Object.entries(fields).filter(([,v])=>v).map(([k,v])=>k+'={'+tex(v)+'}').join(",\n")+'\n}';
      }).join("\n\n");
      l+='\\bibliographystyle{plain}\n\\bibliography{references}\n\\end{document}\n';
      if(format==="word")CXExchange.output(data,"docx");
      else CXExchange.download("Cognexus.zip",CXExchange.zip({"manuscript.qmd":q,"manuscript.tex":l,"references.bib":bib,"sources.json":JSON.stringify(data,null,2)}),"application/zip");
    }
    function alerts(){
      const rules=project().watch10||[];
      const current=rules.find(x=>x.id===watchId)||rules[0];
      watchId=current?.id;
      hits=(current?.items||[]).filter(m=>!rows.some(r=>r.d===doi(m.doi)));
      return '<p>'+t("Crossref reçoit uniquement la requête saisie. Les 40 notices les plus récentes de la recherche sont examinées. Veille quotidienne facultative dans cette session ou à la réouverture sur cet appareil.","Only the typed query goes to Crossref. The 40 latest search records are checked. Optional daily checks while open or on reopening on this device.")+'</p>'+
      field("Query",t("Nouvelle requête","New query"))+btn("rule",t("Enregistrer localement","Save locally"),"",true)+
      '<p>'+rules.map(x=>btn("pickRule",x.query,x.id,x===current)).join("")+'</p>'+
      (current?btn("poll",t("Actualiser","Refresh"))+btn("auto",current.auto&&localStorage.getItem("cxConsent."+watchId)===current.query?t("Désactiver la veille","Disable watch"):t("Autoriser la veille","Enable watch"))+btn("deleteRule",t("Supprimer","Delete"))+
      '<p>'+e(current.error||"")+" "+(current.last?new Date(current.last).toLocaleString()+" · +"+current.count:"")+'</p>'+
      hits.map((x,i)=>'<article><strong>'+e(x.title)+'</strong><p>'+e(x.year)+" · "+link(x.doi)+'</p>'+btn("addHit",t("Ajouter au projet","Add to project"),i)+btn("dismissHit","×",i)+'</article>').join(""):"");
    }
    function render(){
      const r=review();
      d.innerHTML='<header><strong>Cognexus / '+e(demo?t("Démo","Demo"):project().name)+'</strong>'+btn("close","×")+'</header><nav>'+tabs.map((x,i)=>btn("tab",x,i,i===tab)).join("")+'</nav><div role="status" id="labStatus"></div><section>'+
      (tab>0&&tab<5?'<h2>'+e(r?.name||t("Créez une revue dans EvidenceFlow","Create a review in EvidenceFlow"))+'</h2>':"")+
      (tab>0&&tab<5&&!r?research():[discovery,compare,selection,effectForm,writing,alerts][tab]())+'</section>';
      dirty=false;d.scrollTop=0;
    }
    const change=async fn=>{
      const idx=book().index,old=JSON.stringify(review());
      await save(s=>{
        if(old!==JSON.stringify(review()))throw Error(t("Rouvrez la revue.","Reopen the review."));
        fn(s.project[key].list[idx]);
      });
    };
    d.oninput=ev=>{if(["labClaim","labLoc","labStudy","labEst","labSe","labOutcome","labMetric","labGroup","labQuery"].includes(ev.target.id))dirty=true};
    d.onchange=ev=>{
      if(ev.target.id==="labSpread"){spread=+ev.target.value;page=selected=0;render()}
      if(ev.target.id==="labPick"){selected=+ev.target.value;render()}
    };
    let busy=false;
    d.onclick=async ev=>{
      if(busy)return;
      const dot=ev.target.closest("[data-pick]");
      if(dot){selected=+dot.dataset.pick;render();return}
      const b=ev.target.closest("[data-l]");if(!b)return;
      const a=b.dataset.l,v=b.dataset.id;
      if(!["claim","effect","rule","word","bundle","effectsCSV","fill"].includes(a)&&!leave())return;
      busy=true;b.disabled=true;
      try{
        const h=items[selected];
        switch(a){
          case "close":return d.close();
          case "tab":tab=+v;break;
          case "review":d.close();return await action("research",v);
          case "discover":d.close();return await action("discover","-1");
          case "prev":page=Math.max(0,page-1);selected=page*12;break;
          case "next":page=Math.min(Math.ceil(items.length/12)-1,page+1);selected=page*12;break;
          case "paper":d.close();return detail(+v);
          case "resolve":{
            const [m]=await CXSources.search("Crossref",h.d,AbortSignal.timeout(18000));
            if(!m?.title||doi(m.doi)!==h.d)throw Error("DOI ?");cache.set(h.d,m);break;
          }
          case "zotero":d.close();return ctx.write(cache.get(h.d));
          case "import":case "addHit":{
            const hit=a==="import"?cache.get(h.d):hits[+v];
            if(demo&&!confirm(t("Créer un projet avec cette référence et quitter la démo ?","Create a project with this record and leave demo mode?")))return;
            await importHit(hit);d.close();return;
          }
          case "svg":return CXExchange.download("flow.svg",flow(review(),t,e),"image/svg+xml");
          case "audit":return CXExchange.output([["ID","Title","From","To","Reason","Time"],...review().log.map(x=>[x.id,title(x.id),x.from,x.to,x.reason,x.time])],"csv");
          case "effectsCSV":return CXExchange.output(effectRows(),"csv");
          case "effect":{
            const x={uid:crypto.randomUUID(),id:val("Paper"),study:val("Study"),loc:val("Loc"),outcome:val("Outcome"),metric:val("Metric"),group:val("Group"),est:Number(val("Est").replace(",",".")),se:Number(val("Se").replace(",","."))};
            if(!x.study||!x.loc||!x.outcome||!x.metric||!val("Est")||!Number.isFinite(x.est)||!(x.se>0&&Number.isFinite(x.se*x.se)))throw Error(t("Complétez les champs et indiquez une erreur standard positive.","Complete the fields and enter a positive SE."));
            await change(r=>(r.effects10??=[]).push(x));break;
          }
          case "fill":{
            const n=note(val("Paper"));if(!n.f9)throw Error(t("Aucun résultat saisi.","No result recorded."));
            if(dirty&&!leave())return;
            get("Claim").value=n.f9;get("Loc").value=n.s9||"";dirty=true;return;
          }
          case "claim":{
            const x={id:val("Paper"),uid:crypto.randomUUID(),text:val("Claim"),loc:val("Loc"),section:+val("Section")};
            if(!x.text||!x.loc)throw Error(t("Texte et emplacement requis.","Text and locator required."));
            await change(r=>(r.claims10??=[]).push(x));break;
          }
          case "up":case "down":{
            const j=+v+(a==="up"?-1:1);
            if(j>=0&&j<claims().length)await change(r=>{const list=r.claims10;[list[j],list[v]]=[list[v],list[j]]});break;
          }
          case "removeEffect":case "removeClaim":{
            if(!confirm(t("Supprimer cette entrée ?","Delete entry?")))return;
            const k=a==="removeClaim"?"claims10":"effects10";
            await change(r=>r[k]=r[k].filter(x=>x.uid!==v));break;
          }
          case "word":case "bundle":return manuscript(a);
          case "rule":{
            const query=val("Query");if(!query)return;
            watchId=crypto.randomUUID();await save(s=>(s.project.watch10??=[]).push({query,id:watchId,items:[]}));break;
          }
          case "pickRule":watchId=v;break;
          case "poll":await poll(ctx,watchId);break;
          case "auto":{
            const k="cxConsent."+watchId;
            await save(s=>{const x=s.project.watch10.find(x=>x.id===watchId);
              x.auto=!(x.auto&&localStorage.getItem(k)===x.query);
              if(x.auto)localStorage.setItem(k,x.query);else localStorage.removeItem(k);
            });break;
          }
          case "deleteRule":
            if(!confirm(t("Supprimer cette recherche ?","Delete search?")))return;
            localStorage.removeItem("cxConsent."+watchId);
            await save(s=>s.project.watch10=s.project.watch10.filter(x=>x.id!==watchId));break;
          case "dismissHit":await save(s=>{const x=s.project.watch10.find(x=>x.id===watchId);x.items=x.items.filter(m=>m.doi!==hits[+v].doi)});break;
        }
        render();
      }catch(err){get("Status").textContent=err.message;d.scrollTop=0}
      finally{busy=false;b.disabled=false}
    };
    render();d.showModal();
  }
  return {watch,open,candidates,flow,counts,poll};
})();
