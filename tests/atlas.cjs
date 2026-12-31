const assert=require("node:assert/strict");
global.window=global;
for(const f of ["analysis","atlas","sample","exchange","lab","sources"])require("../"+f+".js");
function network(nodes){
 const {rows,links}=CXAnalysis.analyze({nodes:nodes.map((n,i)=>({...n,id:String(i)})),edges:[]});
 for(let mode=8;mode<=13;mode++){
   const p=rows.map((r,i)=>({i,r:12,label:"Item",color:"#123456"}));
   CXAtlas.layout(mode,p,links,rows,-1);
   assert.ok(p.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)));
   assert.equal(new Set(p.map(n=>n.x+","+n.y)).size,p.length);
   assert.doesNotMatch(CXAtlas.preview(p.slice(0,600),links.filter(e=>e.a<600&&e.b<600)),/NaN|Infinity|undefined/);
 }
 console.log(nodes.length,"nodes",links.length,"links · 6 layouts OK");
 return {rows,links};
}
network([]);network([{title:"X"}]);network(CXExamples);
const text="Jazz | musique, improvisation\nThéâtre | improvisation\nOpéra | musique, théâtre\n東京の庭 | 植物\n植物園 | 植物";
const mixed=network(CXAtlas.parse(text,"txt"));
assert.equal(mixed.links.length,4);assert.ok(mixed.links.every(x=>!x.features.cite));
network(CXAtlas.parse("titre;année;tags\nPont;2001;acier\nTour;2010;acier","csv"));
network(Array.from({length:1200},(_,i)=>({title:"Item "+i,tags:["Class"+(i%90)],zYear:1900+i%100})));
const rows=[{refs:["10.1234/AA","10.1234/bb","10.1234/cc"],cluster:0,d:"10.1234/aa"},{refs:["10.1234/CC"],cluster:1,d:""}];
const hits=CXLab.candidates(rows,[0,1],1);
assert.deepEqual(hits.map(x=>x.d),["10.1234/cc","10.1234/bb"]);assert.equal(hits[0].groups.size,2);
const review={ids:[1,2,3],notes:{"@1":{step:3},"@2":{step:4},"@3":{step:7}}};
assert.deepEqual(CXLab.counts(review),[0,0,0,1,1,0,0,1,0]);assert.match(CXLab.flow(review,a=>a,a=>a),/Rapports inclus · 1/);
(async()=>{
 const rule={id:"test",query:"art",items:[],auto:true};
 const state=()=>({project:{watch10:[rule]},nodes:[{doi:"10.1234/aa"}]});
 const ctx={state,save:async f=>f(state())};
 Object.defineProperty(global,"navigator",{value:{onLine:true},configurable:true});
 global.localStorage={getItem:()=>null};
 let calls=0;
 global.fetch=async()=>{calls++;return {ok:true,json:async()=>({message:{items:["aa","bb","BB"].map(x=>({DOI:"10.1234/"+x,title:[x]}))}})}};
 await CXLab.poll(ctx);assert.equal(calls,0);
 await CXLab.poll(ctx,"test");assert.equal(rule.items.length,1);assert.equal(rule.count,1);
 await CXLab.poll(ctx,"test");assert.equal(rule.count,0);
 console.log("Discovery, screening, consent and duplicate tests OK");
})().catch(err=>{console.error(err);process.exitCode=1});
