global.window=global;
require("../analysis.js");require("../sample.js");require("../atlas.js");
const {rows,links,clusters}=CXAnalysis.analyze({nodes:CXExamples});
const palette=["#58ded1","#aa98ff","#ffb467","#77baff","#fb8fae","#c3df76","#ed99ff","#65dec0","#ea795c"];
let out='<svg xmlns="http://www.w3.org/2000/svg" width="1152" height="1170" viewBox="0 0 1152 1170" font-family="DejaVu Sans, sans-serif"><rect width="1152" height="1170" fill="#080d1e"/>';
function label(x,y,size,text,color="#f3f5ff"){return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'">'+text+'</text>'}
out+=label(45,53,24,"COGNEXUS    /    ATLAS","#69e3d2")+label(45,109,42,"Six lectures du même réseau")+label(45,155,22,rows.length+" références   ·   "+links.length+" liens   ·   Une couleur par communauté","#adbfdf");
const captions=["Distance en nombre de liens","Îles par communauté et composante","Liens entre communautés","Du plus ancien au plus récent","Années en colonnes, groupes en lignes","Les plus connectés au centre"];
CXAtlas.labels(x=>x).forEach(([name],j)=>{
 const p=rows.map((r,i)=>({i,label:"",r:9+Math.min(16,3*Math.sqrt(r.links.length)),color:clusters[r.cluster].isolated?"#8590a9":palette[r.cluster%9]}));
 CXAtlas.layout(8+j,p,links,rows,-1);
 out+='<g transform="translate('+(40+545*(j%2))+' '+(190+320*Math.floor(j/2))+')"><rect width="526" height="303" rx="20" fill="#131d37"/>'+label(24,38,25,name)+label(24,67,18,captions[j],"#b8c5e0")+'<g transform="translate(79 75) scale(1.15)">'+CXAtlas.preview(p,links).replace(/<svg[^>]*>|<\/svg>/g,"")+'</g></g>';
});
require("node:fs").writeFileSync("atlas-preview.svg",out+"</svg>");
