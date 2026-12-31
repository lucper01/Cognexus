// Controller-level tests with a DOM adapter. Browser tests run separately.
const assert=require("node:assert/strict"),fs=require("node:fs");
global.window=global;
for(const f of ["analysis","atlas","sample","exchange","lab","sources","studio"])require("../"+f+".js");
const els=new Map(),get=k=>{if(!els.has(k))els.set(k,new Element());return els.get(k)};
let root,lab,points,edges,errors=[];
class Element{
 constructor(){this.value="";this.classList={add(){},contains(){return false},toggle(){}}}
 append(...list){for(const x of list)if(x.id==="cx")root=x;else if(x.id==="cxLab")lab=x}
 setAttribute(){} querySelector(s){return get(s.replace(/^#/,""))}
 querySelectorAll(){return []} showModal(){this.open=true} close(){this.open=false}
 remove(){} replaceChildren(){} click(){}
}
global.document={createElement:()=>new Element(),body:new Element(),documentElement:{},getElementById:get};
global.localStorage={};global.confirm=()=>true;global.alert=x=>{errors.push(x)};
global.CXScene=()=>({select(){},set(p,l){points=p;edges=l}});
CXLab.watch=()=>{};
let state={nodes:[],edges:[],project:{name:"Test"}};
const B={state:()=>state,scope:()=>null,cache:async()=>{},commit:async s=>{state=s},isArticle:n=>n.type==="article",doiOf:p=>p.doi||"",cached:()=>[]};
const click=async(el,dataset)=>{await el.onclick({target:{closest:q=>q==="[data-pick]"?null:{dataset}}});assert.deepEqual(errors,[]);assert.ok(!get("labStatus").textContent,get("labStatus").textContent)};
const go=(a,v="")=>click(root,{a,v:String(v)}),act=(l,id="")=>click(lab,{l,id:String(id)});
const wait=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 const studio=CXStudio(B);await wait();
 assert.equal(points.length,72);assert.equal(edges.length,266);
 await go("gallery");assert.equal(get("cxDialog").innerHTML.match(/class="cxChoice"/g).length,6);
 for(let i=8;i<=13;i++){await go("view",i);assert.equal(points.length,72)}
 global.prompt=()=>"Test";
 await go("keepView");await go("view",0);await go("recallView",0);
 assert.match(get("cxTitle").innerHTML,/Constellation/);
 await go("forgetView",0);await go("all");await go("start");await go("example",2);
 assert.match(get("cxPending").innerHTML,/6 \/ 6/);
 await go("lab");assert.match(lab.innerHTML,/Crossref/);await act("close");
 await go("start");get("cxPaste").value="Jazz | musique\nOpéra | musique\nOpéra | musique";await go("checkPaste");await go("appendMap");await wait();
 assert.equal(state.nodes.length,2);assert.equal(points.length,2);
 const id=state.nodes[0].id;
 state.project.reviewsV5={index:0,list:[{name:"Test",ids:[id],notes:{["@"+id]:{step:3,f9:"Observation",s9:"p. 7"}},debates:[],log:[]}]};
 await go("lab");
 for(const tab of [1,2,3,4,5,3])await act("tab",tab);
 for(const [k,v] of Object.entries({Paper:id,Loc:"p. 7",Study:"A",Outcome:"X",Metric:"g",Est:"-0,4",Se:"0,1",Section:"2"}))get("lab"+k).value=v;
 await act("effect");assert.equal(state.project.reviewsV5.list[0].effects10[0].est,-.4);
 await act("tab",4);await act("fill");await act("claim");
 assert.equal(state.project.reviewsV5.list[0].claims10[0].text,"Observation");
 const files=[];URL.createObjectURL=x=>{files.push(x);return "blob:test"};global.setTimeout=()=>{};
 await act("word");await act("bundle");
 assert.equal(files.length,2);
 for(const [i,f] of files.entries()){const buf=Buffer.from(await f.arrayBuffer());assert.equal(buf.toString("utf8",0,2),"PK");if(process.env.CX_OUTPUT)fs.writeFileSync(process.env.CX_OUTPUT+"/test"+i+".zip",buf)}
 await act("tab",5);get("labQuery").value="arts";await act("rule");assert.equal(state.project.watch10[0].query,"arts");
 console.log("Studio session, deduplication, effects, manuscript exports and watch creation OK");
})().catch(err=>{console.error(err);process.exitCode=1});
