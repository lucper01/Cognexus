// Shared by the PWA and the installable CommonJS plugin.
(function(){
  "use strict";
  const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,"0")).join("");
  const heading="## Notes personnelles\n\n";
  const marker=/\n<!-- cx62 ([a-f0-9]{64}) ([a-f0-9]{64}) -->\n\n## Notes personnelles\n\n/;
  function split(raw){
    const text=raw.replace(/\r\n/g,"\n"),m=marker.exec(text);
    if(!m)return null;
    return {head:text.slice(0,m.index),hash:m[1],base:m[2],notes:text.slice(m.index+m[0].length)};
  }
  async function compose(head,notes,base){
    return head+"\n<!-- cx62 "+await digest(head)+" "+(base||await digest(notes))+" -->\n\n"+heading+notes;
  }
  function validate(pack){
    if(pack?.format!=="cognexus/6.2"||!Array.isArray(pack.files)||!/^[a-z0-9-]{8,64}$/i.test(pack.project))throw Error("Paquet Cognexus invalide");
    const seen=new Set(),ids=new Set();
    for(const f of pack.files){
      if(typeof f.path!=="string"||!/^Cognexus\/(?:[A-Za-z0-9][A-Za-z0-9 _-]{0,100}\/)?[A-Za-z0-9][A-Za-z0-9 _-]{0,140}\.(md|canvas|base)$/.test(f.path)||
        seen.has(f.path.toLowerCase())||typeof f.head!=="string"||marker.test(f.head)||typeof f.notes!=="string"||
        (f.id!=null&&(typeof f.id!=="string"||!f.id||ids.has(f.id)||!f.path.startsWith("Cognexus/01 Publications/")||!f.path.endsWith(".md"))))throw Error("Chemin ou contenu invalide");
      seen.add(f.path.toLowerCase());if(f.id)ids.add(f.id);
    }
  }
  async function plan(pack,read,hashes={}){
    validate(pack);
    const changes=[];
    for(const f of pack.files){
      const old=await read(f.path),md=f.path.endsWith(".md");
      let next=f.head,kind="create",back=null;
      if(old!==null&&!md){
        kind=old===next?"same":hashes[f.path]===await digest(old)?"update":"protected";
      }else if(md){
        const prev=old===null?null:split(old);
        if(old!==null&&(!prev||prev.hash!==await digest(prev.head)||!prev.head.startsWith("<!-- project:"+pack.project+" -->")&&!prev.head.includes("\ncx_project: "+JSON.stringify(pack.project)+"\n"))){
          kind="protected";
        }else{
          let notes=f.notes,base=await digest(notes);
          if(prev){
            const local=await digest(prev.notes);
            if(!f.id){notes=prev.notes}
            else if(local!==prev.base&&local!==base){
              back={id:f.id,notes:prev.notes,base:prev.base};
              if(base!==prev.base)kind="conflict";
              notes=prev.notes;
              base=prev.base;
            }
          }
          next=await compose(f.head,notes,base);
          if(prev&&kind!=="conflict")kind=next===old.replace(/\r\n/g,"\n")?"same":"update";
        }
      }
      changes.push({f,old,next,kind,back});
    }
    return changes;
  }
  async function apply(changes,write,hashes){
    for(const c of changes){
      if(c.kind==="create"||c.kind==="update")await write(c.f.path,c.next,c.old);
      if(!["protected","conflict"].includes(c.kind)&&!c.f.path.endsWith(".md"))hashes[c.f.path]=await digest(c.next);
    }
  }
  const bridge={digest,split,compose,plan,apply,validate};
  if(typeof module==="undefined"){window.CXBridge=bridge;return}
  const {Plugin,Modal,Notice}=require("obsidian");
  class Preview extends Modal{
    constructor(app,items,run){super(app);this.items=items;this.run=run}
    onOpen(){
      const el=this.contentEl;
      el.createEl("h2",{text:"Cognexus Bridge"});
      el.createEl("p",{text:"Importer uniquement un paquet de confiance. Les conflits non cochés et fichiers protégés seront ignorés."});
      const box=el.createDiv();box.style.maxHeight="45vh";box.style.overflow="auto";
      for(const c of this.items)if(c.kind!=="same"||c.back)box.createEl("p",{text:c.kind+" · "+c.f.path+(c.back?" · notes modifiées":"")});
      for(const c of this.items.filter(x=>x.kind==="conflict")){
        const label=el.createEl("label");
        const box=label.createEl("input",{type:"checkbox"});
        label.createSpan({text:" Remplacer les notes locales par celles du paquet · "+c.f.path});
        box.onchange=()=>{c.replace=box.checked};
        el.createEl("pre",{text:"Obsidian · "+c.back.notes+"\nCognexus · "+c.f.notes});
      }
      const ok=el.createEl("button",{text:"Appliquer les changements",cls:"mod-cta"});
      ok.onclick=async()=>{ok.disabled=true;try{await this.run();this.close()}catch(err){new Notice(err.message);this.close()}};
    }
    onClose(){this.contentEl.empty()}
  }
  module.exports=class extends Plugin{
    async onload(){
      this.data=await this.loadData()||{hashes:{},history:[],paths:[]};
      this.addCommand({id:"import",name:"Importer un paquet et prévisualiser",callback:()=>this.pick()});
      this.addCommand({id:"return",name:"Exporter les notes vers Cognexus",callback:()=>this.send().catch(e=>new Notice(e.message))});
      this.addCommand({id:"log",name:"Historique des échanges",callback:()=>new Notice(this.data.history.join("\n")||"Aucun échange",10000)});
    }
    async log(msg){this.data.history=[new Date().toISOString()+" · "+msg,...this.data.history].slice(0,20);await this.saveData(this.data)}
    pick(){
      const input=document.createElement("input");input.type="file";input.accept=".json";
      input.onchange=async()=>{
        try{
          const pack=JSON.parse(await input.files[0].text());
          validate(pack);
          if(this.data.project&&this.data.project!==pack.project)throw Error("Ce coffre est déjà lié à un autre projet.");
          const vault=this.app.vault;
          const items=await plan(pack,async path=>{
            const file=vault.getAbstractFileByPath(path);
            return file?vault.read(file):null;
          },this.data.hashes);
          new Preview(this.app,items,async()=>{
            for(const c of items)if(c.replace){
              c.next=await compose(c.f.head,c.f.notes);
              c.kind="update";
            }
            await apply(items,async(path,text,old)=>{
              const file=vault.getAbstractFileByPath(path);
              if(old!==null){
                if(!file)throw Error(path);
                await vault.process(file,current=>{if(current!==old)throw Error("Modification concurrente · "+path);return text});
              }else{
                let folder="";
                for(const part of path.split("/").slice(0,-1)){
                  folder+=(folder?"/":"")+part;
                  if(!vault.getAbstractFileByPath(folder))await vault.createFolder(folder);
                }
                await vault.create(path,text);
              }
            },this.data.hashes);
            this.data.project=pack.project;
            const paths=new Map(this.data.paths);
            for(const {f,kind} of items)if(f.id&&kind!=="protected")paths.set(f.id,f.path);
            this.data.paths=[...paths];
            await this.log("Import · "+items.length);new Notice("Échange terminé. Utiliser la commande Exporter pour renvoyer les notes.");
          }).open();
        }catch(e){new Notice(e.message)}
      };
      input.click();
    }
    async send(){
      if(!this.data.project)throw Error("Importer un paquet Cognexus au préalable.");
      const vault=this.app.vault,notes=[];
      for(const [id,path] of this.data.paths){
        const file=vault.getAbstractFileByPath(path);
        if(!file)continue;
        const p=split(await vault.read(file));
        if(p&&await digest(p.head)===p.hash&&p.head.includes("\ncx_project: "+JSON.stringify(this.data.project)+"\n")&&await digest(p.notes)!==p.base)
          notes.push({id,notes:p.notes,base:p.base});
      }
      if(!notes.length){new Notice("Aucune note modifiée.");return}
      const path="Cognexus/Retour-"+Date.now()+".json";
      await vault.create(path,JSON.stringify({format:"notes/6.2",project:this.data.project,notes}));
      await this.log("Export · "+notes.length);new Notice(path,10000);
    }
  };
})();
