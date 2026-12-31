const vm=require("node:vm"),fs=require("node:fs"),assert=require("node:assert/strict");
const routes={},cache=new Map(),scope="https://example.org/Cognexus/";
let offline=false;
const self={registration:{scope},location:new URL(scope),addEventListener:(name,f)=>routes[name]=f,clients:{claim:async()=>{}},skipWaiting:async()=>{}};
const caches={open:async()=>({put:async(k,v)=>cache.set(k,v),match:async k=>cache.get(k)}),keys:async()=>[]};
async function fetch(url){
 if(offline||!String(url).startsWith(scope))throw Error("No network");
 const key=new URL(url).pathname.split("/Cognexus/")[1]||"index.html";
 return new Response(key);
}
vm.runInNewContext(fs.readFileSync("sw.js","utf8"),{self,caches,fetch,AbortSignal,URL});
(async()=>{
 for(const r of ["install","activate"])await new Promise((ok,fail)=>routes[r]({waitUntil:p=>p.then(ok,fail)}));
 offline=true;
 const read=(file,init)=>{let response;routes.fetch({request:new Request(scope+file,init),respondWith:p=>response=p});return response};
 for(const file of ["","atlas.js","lab.js","studio.js?v=1000","atlas.css","analysis.js","sample.js"]){
   assert.equal(await (await read(file)).text(),file.split("?")[0]||"index.html");
 }
 assert.equal(read("index.html",{headers:{"Zotero-API-Key":"test"}}),undefined);
 assert.equal(read("index.html",{cache:"no-store"}),undefined);
 console.log("Simulated worker cache and credential bypass OK");
})().catch(err=>{console.error(err);process.exitCode=1});
