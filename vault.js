window.CXVault=(()=>{
  const clean=x=>String(x??"").replace(/[\r\n\t]+/g," ").replace(/[<>[\]|`]/g," ").replace(/!\(/g,"(").trim();
  const personal=n=>String(n.review?.notes??n.notes??"").replace(/\r\n/g,"\n");
  const wiki=(path,title)=>"[["+path.replace(/\.md$/,"")+"|"+clean(title)+"]]";
  function key(s){
    let a=2166136261,b=3490578157;
    for(const c of String(s)){a=Math.imul(a^c.codePointAt(0),16777619);b=Math.imul(b^c.codePointAt(0),2246822519)}
    return (a>>>0).toString(16).padStart(8,"0")+(b>>>0).toString(16).padStart(8,"0");
  }
  const path=n=>"Cognexus/01 Publications/CX-"+key(n.id)+".md";
  const dna="Objectifs|Hypothèses|Population|Effectif|Variables indépendantes|Variables dépendantes|Paradigme|Matériel et stimuli|Analyses|Résultats|Tailles d’effet|Limites|Perspectives".split("|");
  const checks="Préenregistrement|Données|Code|Matériel|Effectif|Exclusions|Tailles d’effet|Intervalles de confiance|Conflits d’intérêts|Réplications".split("|");
  const ratings=["Indéterminé","Présent","Absent","Non applicable"];
  const steps="Titre|Résumé|Texte intégral|Inclus|Doublon|Titre exclu|Résumé exclu|Texte exclu|Non obtenu".split("|");
  const relations=["Indéterminée","Convergence","Contradiction","Partielle","Réplication directe","Réplication conceptuelle"];
  const theories=["Prolongement","Révision","Modèle concurrent","Rupture","Changement de terme"];
  function build({papers,rows,links,project,demo},scope,uid){
    const files=[],graph={nodes:[],edges:[]},groups=new Map(),index=[],set=new Set(scope);
    const chosen=scope.map(i=>papers[i]),byId=new Map(chosen.map(n=>[n.id,n]));
    const ref=n=>wiki(path(n),n.title);
    const reviews=project[demo?"sampleReviews":"reviewsV5"]?.list||[];
    const notes=new Map(),relationsById=new Map();
    function extra(folder,label,body){
      const route="Cognexus/"+folder+"/"+key(label)+".md";
      files.push({path:route,head:"<!-- project:"+uid+" -->\n# "+clean(label)+"\n\n"+body+"\n",notes:""});
      index.push(wiki(route,label));return wiki(route,label);
    }
    function group(folder,label,n){
      label=clean(label);if(!label)return "";
      const k=folder+"/"+key(label);
      if(!groups.has(k))groups.set(k,{folder,label,refs:new Set()});
      groups.get(k).refs.add(ref(n));return wiki("Cognexus/"+k,label);
    }
    const add=(map,id,value)=>{if(!map.has(id))map.set(id,[]);map.get(id).push(value)};
    reviews.forEach((r,j)=>{
      const members=r.ids.filter(id=>byId.has(id));
      if(!members.length)return;
      const title=(j+1)+" · "+r.name;
      const reviewLink=extra("07 Revues",title,["Inclusion · "+clean(r.inc),"Exclusion · "+clean(r.exc),...members.map(id=>"- "+ref(byId.get(id))+" · "+steps[r.notes["@"+id]?.step||0])].join("\n\n"));
      const selected=new Set(members);
      for(const id of members)add(notes,id,{link:reviewLink,data:r.notes["@"+id]||{}});
      for(const [list,labels,folder] of [[r.debates,relations,"06 Controverses"],[r.trees,theories,"03 Theories"]]){
        for(const l of list||[])if(selected.has(l.a)&&selected.has(l.b)){
          const label=title+" · "+l.topic+" · "+l.uid;
          const line=ref(byId.get(l.a))+" → "+ref(byId.get(l.b))+" · "+labels[l.type]+" · "+clean(l.source);
          const link=extra(folder,label,line);
          for(const id of [l.a,l.b])add(relationsById,id,link+" · "+line);
        }
      }
    });
    const adjacent=new Map(),columns=Math.max(1,Math.ceil(Math.sqrt(scope.length)));
    for(const l of links)if(set.has(l.a)&&set.has(l.b)){
      const a=papers[l.a],b=papers[l.b];
      add(adjacent,l.a,ref(b));add(adjacent,l.b,ref(a));
      const ab=rows[l.a].out.includes(l.b),ba=rows[l.b].out.includes(l.a);
      graph.edges.push({id:key(a.id+"|"+b.id),fromNode:key(a.id),toNode:key(b.id),fromEnd:ba?"arrow":"none",toEnd:ab?"arrow":"none",label:ab||ba?"Citation":"Proximité"});
    }
    scope.forEach((i,j)=>{
      const n=papers[i],r=rows[i],metadata={cx_project:uid,cognexus_id:n.id,type:"publication",title:clean(n.title),authors:(n.zAuthors||[]).map(clean),year:r.y||null,doi:r.d||"",zotero_key:n.zKey||"",keywords:(n.tags||[]).map(clean),status:["À lire","En cours","Lu","À relire"][n.review?.status||0]};
      const text=["---",...Object.entries(metadata).map(([k,v])=>k+": "+JSON.stringify(v)),"---","# "+clean(n.title),clean(n.reference)];
      if(r.d)text.push("[DOI](https://doi.org/"+encodeURIComponent(r.d).replaceAll(")","%29")+")");
      if(n.zKey)text.push("[Zotero](zotero://select/library/items/"+encodeURIComponent(n.zKey)+")");
      if(n.summary)text.push("## Résumé",clean(n.summary));
      for(const [k,v] of Object.entries(n.review||{}))if(v&&!["notes","status"].includes(k))text.push("**"+clean(k)+"** · "+clean(v));
      const groupsForPaper=[
        ...(n.zAuthors||[]).map(x=>group("04 Auteurs",x,n)),
        ...new Set([...(n.tags||[]),...(r.concepts||[]).slice(0,6)].filter(Boolean).map(x=>group("02 Concepts",x,n))),
        ...(r.methods||[]).map(x=>group("05 Methodes",x,n))];
      for(const {link,data:d} of notes.get(n.id)||[]){
        text.push("## "+link+" · "+steps[d.step||0],clean(d.reason));
        for(const c of (d.concepts||"").split(","))groupsForPaper.push(group("02 Concepts",c,n));
        for(const x of [d.model,d.school])groupsForPaper.push(group("03 Theories",x,n));
        if(d.f1)groupsForPaper.push(group("08 Hypotheses",d.f1,n));
        if(d.f6)groupsForPaper.push(group("05 Methodes",d.f6,n));
        text.push("### PaperDNA");
        dna.forEach((label,k)=>{if(d["f"+k]||d["s"+k])text.push("- "+label+" · "+clean(d["f"+k])+" · "+clean(d["s"+k]))});
        text.push("### RepliCheck");
        checks.forEach((label,k)=>text.push("- "+label+" · "+ratings[d["c"+k]||0]+" · "+clean(d["j"+k])));
      }
      text.push("## Index",...new Set(groupsForPaper.filter(Boolean)),...(relationsById.get(n.id)||[]),
        "## Citations du corpus",...r.out.filter(k=>set.has(k)).map(k=>ref(papers[k])),
        "## Réseau Cognexus",...(adjacent.get(i)||[]));
      files.push({path:path(n),id:n.id,head:text.join("\n")+"\n",notes:personal(n)});
      graph.nodes.push({id:key(n.id),type:"file",file:path(n),x:j%columns*450,y:Math.floor(j/columns)*340,width:380,height:265});
    });
    for(const {folder,label,refs} of groups.values())extra(folder,label,[...refs].map(x=>"- "+x).join("\n"));
    for(const [j,m] of (project.spaces||[]).entries()){
      const items=m.items.filter(x=>byId.has(x.id));
      if(items.length)extra("10 Manuscrits",(j+1)+" · "+m.name,items.map(x=>"## "+clean(x.section)+"\n"+ref(byId.get(x.id))+"\n"+clean(x.text)).join("\n\n"));
    }
    extra("09 Syntheses","Synthèse du corpus",chosen.map(n=>ref(n)+"\n"+(notes.get(n.id)||[]).map(x=>clean(x.data.f9)).join("\n")).join("\n\n"));
    extra("Templates","Fiche de lecture","## Objectifs\n\n## Méthodes\n\n## Résultats\n\n## Limites");
    files.push({path:"Cognexus/00 Accueil.md",head:"<!-- project:"+uid+" -->\n# "+clean(project.name||"Cognexus")+"\n\n[[Cognexus/Galaxie.canvas]] · [[Cognexus/Publications.base]]\n\n## Publications\n"+chosen.map(n=>"- "+ref(n)).join("\n")+"\n\n## Index\n"+index.map(x=>"- "+x).join("\n"),notes:""});
    files.push({path:"Cognexus/Galaxie.canvas",head:JSON.stringify(graph),notes:""},
      {path:"Cognexus/Publications.base",head:'filters:\n  and:\n    - \'file.inFolder("Cognexus/01 Publications")\'\n    - \'type == "publication"\'\nviews:\n  - type: table\n    name: Publications\n    order:\n      - file.name\n      - title\n      - authors\n      - year\n      - doi\n      - status\n',notes:""});
    const pack={format:"cognexus/6.2",project:uid,files};CXBridge.validate(pack);return pack;
  }
  async function archive(pack){
    const files={};
    for(const f of pack.files)files[f.path]=f.path.endsWith(".md")?await CXBridge.compose(f.head,f.notes):f.head;
    return CXExchange.zip(files);
  }
  return {build,archive,personal,path,key,clean};
})();
