const assert=require("node:assert/strict");
global.window=global;
require("./analysis.js");
require("./exchange.js");
require("./research.js");
const papers=[
  CXExchange.parse('title,author,year,abstract\n"Test, A",John,2020,"line 1\nline 2"','csv')[0],
  CXExchange.parse('@article{b,title={A {nested} title},author="B",year={2021}}','bib')[0],
  CXExchange.parse('TY  - JOUR\nTI  - Test, A\nER  -','ris')[0]
];
assert.equal(papers[0].summary,"line 1\nline 2");
assert.equal(papers[1].title,"A nested title");
assert.equal(papers[2].title,papers[0].title);
papers.forEach((p,i)=>p.id="id"+i);
const state={project:{}},inputs={},downloads=[];
let dialog,selected;
global.document={createElement:()=>({
  setAttribute(){},showModal(){},close(){},querySelector(s){return s.startsWith("#")?(inputs[s]||={value:""}):null},
  click(){downloads.push([this.download,this.href])}
})};
global.alert=msg=>{throw Error(msg)};
global.prompt=()=>"New";
global.confirm=()=>true;
URL.createObjectURL=x=>x;
const act=(r,value="")=>dialog.onclick({target:{closest:()=>({dataset:{r,value},setAttribute(){},removeAttribute(){}})}});
const open=()=>CXResearch({root:{append:x=>dialog=x},t:a=>a,esc:x=>x??"",norm:x=>x.toLowerCase(),papers,
  rows:papers.map((p,i)=>({d:p.id,y:p.zYear,refs:i?["id0"]:[]})),visible:[0,1,2],demo:false,state:()=>state,
  save:async f=>f(state),initial:0,galaxy:ids=>selected=ids});
(async()=>{
  open();await act("visible");
  assert.match(dialog.innerHTML,/Doublons possibles · 1/);
  for(let i=1;i<=3;i++)await act("decide",i);
  await act("tab",1);
  dialog.oninput({target:{dataset:{bind:"f1"},value:"Hyp test"}});
  await act("compare");assert.match(dialog.innerHTML,/Hyp test/);
  await act("tab",2);
  for(const [k,v] of Object.entries({Target:"id1",Type:"2",Topic:"Test",Evidence:"Page 1"}))inputs["#rs"+k]={value:v};
  await act("link");assert.match(dialog.innerHTML,/Page 1/);
  await act("tab",3);await dialog.onchange({target:{id:"rsc0",value:"1"}});
  await act("tab",4);for(let i=0;i<5;i++)await act("mode",i);
  await act("tab",5);
  for(const ext of ["xlsx","docx","csv"])await act("export",ext);
  await act("included");assert.deepEqual(selected,["id0"]);
  open();await act("new");await act("visible");await act("close");
  const [a,b]=state.project.reviewsV5.list;
  assert.equal(a.notes["@id0"].step,3);assert.equal(b.notes["@id0"].step,0);
  assert.equal(a.log.length,3);assert.equal(a.notes["@id0"].c0,1);
  for(const [name,blob] of downloads){
    const bytes=Buffer.from(await blob.arrayBuffer());
    assert(bytes.includes("Hyp test"));
    if(process.env.CX_TEST_EXPORTS)require("fs").writeFileSync(process.env.CX_TEST_EXPORTS+"/"+name,bytes);
  }
  console.log("Review tests passed");process.exit(0);
})();
