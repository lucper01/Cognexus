window.CXAtlas=(()=>{
  const tau=Math.PI*2;
  const labels=t=>[
    [t("Orbites","Orbits"),t("Anneaux par distance à la sélection. Les éléments inaccessibles restent à part.","Rings by distance to selection. Disconnected items sit apart.")],
    [t("Archipels","Islands"),t("Îles par communauté et composante, isolés à droite.","Islands by community and component, isolates on the right.")],
    [t("Couronne","Crown"),t("Communautés en secteurs, passerelles au centre des regards.","Communities in sectors. Chords reveal bridges.")],
    [t("Spirale du temps","Time spiral"),t("Du plus ancien au plus récent, par rang. Dates inconnues à droite.","Oldest to newest by rank. Unknown dates on the right.")],
    [t("Métro","Metro"),t("Une ligne par communauté, une colonne par année. ? = date inconnue.","One lane per community, one column per year. ? = unknown date.")],
    [t("Constellation","Constellation"),t("Les éléments les plus connectés au centre, selon les liens affichés.","Most connected items at the centre, based on displayed links.")]
  ];
  function layout(mode,p,edges,rows,focus){
    if(!p.length)return;
    const ids=p.map((_,i)=>i), adj=p.map(()=>new Set());
    for(const {a,b} of edges){adj[a].add(b);adj[b].add(a)}
    const row=i=>rows[p[i].i], rank=(a,b)=>adj[b].size-adj[a].size||a-b;
    const put=(i,x,y)=>Object.assign(p[i],{x,y});
    const polar=(i,a,r,x=0,y=0)=>put(i,x+r*Math.cos(a),y+r*Math.sin(a));
    const side=(list,x)=>{const cols=Math.ceil(Math.sqrt(list.length));list.forEach((i,j)=>put(i,x+74*(j%cols),74*Math.floor(j/cols)))};
    function traverse(start,seen){
      const layers=[[start]];seen.add(start);
      for(const layer of layers){
        const next=[];
        for(const i of layer)for(const j of adj[i])if(!seen.has(j)){seen.add(j);next.push(j)}
        if(next.length)layers.push(next);
      }
      return layers;
    }
    const seen=new Set(), sorted=ids.slice().sort(rank);
    if(mode===8){
      const seed=p.findIndex(n=>n.i===focus);
      let r=0;
      traverse(seed<0?sorted[0]:seed,seen).forEach((layer,d)=>{
        if(d)r=Math.max(r+100,layer.length*75/tau);
        layer.forEach((i,j)=>polar(i,tau*j/layer.length-Math.PI/2,r));
      });
      side(ids.filter(i=>!seen.has(i)),r+155);
    }else if(mode===9){
      const parts=[];
      for(const i of sorted)if(adj[i].size&&!seen.has(i)){
        const islands=new Map();
        for(const v of traverse(i,seen).flat()){
          const k=row(v).cluster;
          if(!islands.has(k))islands.set(k,[]);
          islands.get(k).push(v);
        }
        for(const island of islands.values())parts.push(island.sort(rank));
      }
      const width=210*Math.sqrt(p.length);
      let x=0,y=0,h=0,right=0;
      for(const list of parts.sort((a,b)=>b.length-a.length)){
        const r=53*Math.sqrt(list.length)+42;
        if(x&&x+2*r>width){y+=h;x=h=0}
        list.forEach((i,j)=>polar(i,j*2.39996,50*Math.sqrt(j),x+r,y+r));
        x+=2*r;h=Math.max(h,2*r);right=Math.max(right,x);
      }
      side(ids.filter(i=>!seen.has(i)),right+55);
    }else if(mode===10){
      const order=ids.sort((a,b)=>row(a).cluster-row(b).cluster||rank(a,b));
      let offset=0;
      const slots=order.map((i,j)=>{if(j&&row(order[j-1]).cluster!==row(i).cluster)offset++;return j+offset});
      const total=slots.at(-1)+2;
      order.forEach((i,j)=>polar(i,tau*slots[j]/total-Math.PI/2,Math.max(125,total*76/tau)));
    }else if(mode===11){
      const known=ids.filter(i=>row(i).y).sort((a,b)=>row(a).y-row(b).y);
      let a=0;
      for(const i of known){
        const r=62+17*a;polar(i,a,r);a+=82/r;
        p[i].label=row(i).y+" · "+p[i].label.split(" · ")[0];
      }
      side(ids.filter(i=>!row(i).y),210+17*a);
    }else if(mode===12){
      const years=[...new Set(ids.map(i=>row(i).y||0))].sort((a,b)=>(a||Infinity)-(b||Infinity));
      const columns=new Map(years.map((v,i)=>[v,i])), lanes=new Map();
      for(const i of ids){const k=row(i).cluster;if(!lanes.has(k))lanes.set(k,[]);lanes.get(k).push(i)}
      let y=0;
      for(const lane of lanes.values()){
        const stack=new Map();let h=0;
        for(const i of lane){
          const year=row(i).y||0,j=stack.get(year)||0;
          put(i,columns.get(year)*114,y+70*j);stack.set(year,j+1);h=Math.max(h,j);
          p[i].label=(year||"?")+" · "+p[i].label.split(" · ")[0];
        }
        y+=135+70*h;
      }
    }else sorted.forEach((i,j)=>polar(i,j*2.39996,51*Math.sqrt(j)));
  }
  function preview(p,edges){
    if(!p.length)return "";
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const {x,y} of p){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
    const scale=Math.min(300/(right-left||1),174/(bottom-top||1));
    const xy=p.map(n=>[160+(n.x-(right+left)/2)*scale,97+(n.y-(bottom+top)/2)*scale].map(Math.round));
    return '<svg viewBox="0 0 320 194" aria-hidden="true"><path stroke="#879bd4" stroke-opacity=".44" stroke-width=".8" fill="none" d="'+edges.slice(0,3000).map(e=>"M"+xy[e.a]+"L"+xy[e.b]).join("")+'"/>'+p.map((n,i)=>'<circle cx="'+xy[i][0]+'" cy="'+xy[i][1]+'" r="'+Math.max(1.6,Math.min(6,n.r*scale*.9))+'" fill="'+n.color+'"/>').join("")+'</svg>';
  }
  function parse(text,format){
    if(format!=="txt")return CXExchange.parse(text,format);
    return text.split(/\r?\n/).filter(s=>s.trim()).map(line=>{
      const [title,tags="",author="",date=""]=line.split(/\s*\|\s*|\t/);
      return {type:"article",title:title.trim(),tags:tags.split(/[,;]/).map(v=>v.trim()).filter(Boolean),zAuthors:author.split(";").map(v=>v.trim()).filter(Boolean),zYear:date.match(/\d{4}/)?.[0]||"",source:"TXT",notes:"",status:"to-check"};
    }).filter(n=>n.title);
  }
  return {labels,layout,preview,parse};
})();
