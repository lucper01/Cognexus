// node bridge.test.cjs · only in-memory vaults and synthetic records
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
global.window=global;
const source=fs.readFileSync("cognexus-bridge/main.js","utf8");
vm.runInThisContext(source);
require("./vault.js");require("./exchange.js");require("./analysis.js");require("./connections.js");
const papers=[{id:"a",title:"A / Test: *?",doi:"10.1234/abc",zAuthors:["M. Test"],zYear:"2022",notes:"One",refs:["10.1234/d"]},
  {id:"b",title:"B",doi:"10.1234/d",notes:"Two"}];
const uid="test-123456",scope=[0,1],data={papers,...CXAnalysis.analyze({nodes:papers}),project:{reviewsV5:{list:[{name:"Corpus",ids:["a"],notes:{"@a":{step:3,f0:"goal",c1:1}}}]}}};
const build=()=>CXVault.build(data,scope,uid);
const vault=new Map(),hashes={},read=async p=>vault.get(p)??null;
const write=async(p,text,old)=>{assert.equal(await read(p),old);vault.set(p,text)};
const path=CXVault.path(papers[0]);
(async()=>{
  const pack=build();
  const bad=structuredClone(pack);bad.files[0].path="Cognexus/../test.md";
  assert.throws(()=>CXBridge.validate(bad));
  await CXBridge.apply(await CXBridge.plan(pack,read),write,hashes);
  assert.match(vault.get(path),/goal/);
  assert.match(vault.get(path),/Données · Présent/);
  assert.equal(JSON.parse(vault.get("Cognexus/Galaxie.canvas")).nodes.length,2);
  assert((await CXBridge.plan(pack,read,hashes)).every(c=>c.kind==="same"));
  vault.set(path,vault.get(path)+" new");
  papers[0].title="Updated";
  const delta=async()=>(await CXBridge.plan(build(),read,hashes)).find(c=>c.f.id==="a");
  let change=await delta();
  assert.equal(change.back.notes,"One new");
  assert.match(change.next,/Updated/);
  assert.equal(change.kind,"update");
  papers[0].notes="Edited elsewhere";
  change=await delta();assert.equal(change.kind,"conflict");
  await CXBridge.apply([change],write,hashes);
  assert.equal(CXBridge.split(vault.get(path)).notes,"One new");
  papers[0].notes="One new";
  await CXBridge.apply([await delta()],write,hashes);assert.equal((await delta()).kind,"same");
  vault.set(path,vault.get(path).replace("Updated","local change"));
  assert.equal((await delta()).kind,"protected");
  vault.set(path,"My unrelated note");assert.equal((await delta()).kind,"protected");
  // Exercise the CommonJS plugin with a minimal Obsidian API.
  let preview,input;
  class Plugin{async loadData(){} async saveData(x){this.saved=x} addCommand(){}}
  class Modal{open(){preview=this}}
  const env={module:{exports:{}},require:()=>({Plugin,Modal,Notice:class{}}),document:{createElement:()=>input={click(){}}},crypto,TextEncoder};
  vm.runInNewContext(source,env);
  const instance=new env.module.exports(),files=new Map();
  instance.app={vault:{
    getAbstractFileByPath:p=>files.has(p)?p:null,read:p=>files.get(p),
    createFolder:p=>files.set(p,null),create:(p,v)=>files.set(p,v),
    process:(p,fn)=>files.set(p,fn(files.get(p)))}};
  await instance.onload();instance.pick();input.files=[{text:async()=>JSON.stringify(build())}];
  await input.onchange();await preview.run();assert(files.has(path));
  files.set(path,files.get(path)+" Obsidian");await instance.send();
  const returned=JSON.parse([...files].find(([p])=>p.endsWith(".json"))[1]);
  assert.equal(returned.notes[0].notes,"One new Obsidian");
  assert.equal(returned.notes[0].base,await CXBridge.digest(papers[0].notes));
  // Drive the PWA import preview and explicit approval.
  const fields={},el=k=>fields[k]||=( {value:"",scrollIntoView(){}} );
  const dialog={querySelector:s=>el(s),showModal(){},close(){}};
  global.document={createElement:()=>dialog};
  const state={project:{...data.project,bridge62:{uid,vault:"Test",hashes:{},history:[]}},nodes:structuredClone(papers)};
  await CXConnections({...data,root:{append(){}},t:x=>x,esc:x=>x,state:()=>state,save:async f=>f(state),visible:scope});
  el("#cnReturn").files=[{text:async()=>JSON.stringify(returned)}];
  await el("#cnReturn").onchange();assert.match(el("#cnReview").innerHTML,/One new Obsidian/);
  el("#cnChoice0").value="in";
  await dialog.onclick({target:{closest:()=>({dataset:{conn:"apply"}})}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state.nodes[0].review.notes,"One new Obsidian");
  assert.equal(state.nodes[1].notes,"Two");
  console.log("Vault, plugin roundtrip, conflicts, path safety and note import passed");
  // File System Access API test double, including a second sync and auto refresh.
  const store=new Map();
  function dir(prefix){
    return {name:"Test",getDirectoryHandle:async name=>dir(prefix+name+"/"),
      getFileHandle:async(name,{create})=>{
        const file=prefix+name;
        if(!store.has(file)){
          if(!create)throw Object.assign(Error("absent"),{name:"NotFoundError"});
          store.set(file,"");
        }
        return {getFile:async()=>({text:async()=>store.get(file)}),
          createWritable:async()=>({write:async v=>store.set(file,v),close(){},abort(){}})};
      }};
  }
  global.showDirectoryPicker=async()=>dir("");
  global.document.querySelector=()=>null;
  const ctx={...data,papers:state.nodes,root:{append(){}},t:x=>x,esc:x=>x,state:()=>state,save:async f=>f(state),visible:scope};
  await CXConnections(ctx);
  const click=async conn=>dialog.onclick({target:{closest:()=>({dataset:{conn}})}});
  await click("folder");await click("apply");
  assert.match(store.get(path),/One new Obsidian/);
  store.set(path,store.get(path)+" from folder");
  await click("preview");el("#cnChoice0").value="in";await click("apply");
  assert.equal(state.nodes[0].notes,"One new Obsidian from folder");
  el("#cnAuto").checked=true;el("#cnAuto").onchange();
  state.nodes[0].title="Auto update";await CXConnections.auto(ctx);
  assert.match(store.get(path),/Auto update/);
  await click("disconnect");
  state.nodes[0].title="After disconnect";await CXConnections.auto(ctx);
  assert.doesNotMatch(store.get(path),/After disconnect/);
  dialog.querySelector=s=>["#cnReturn","#cnAuto"].includes(s)?null:el(s);
  await CXConnections({...ctx,demo:true});
  assert.match(dialog.innerHTML,/Coffre ZIP/);
  console.log("Folder preview, updates, auto and disconnect passed");
})().catch(err=>{console.error(err);process.exitCode=1});
