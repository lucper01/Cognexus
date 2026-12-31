window.CXExchange = (() => {
  function parse(text, ext) {
    if (ext === "ris") return CXAnalysis.parseRIS(text);
    const records = [];
    function add(row) {
      const title = row.title || row.titre;
      if (!title?.trim()) return;
      const zAuthors = (row.author || row.authors || row.auteurs || "").split(/ and |;/i).map(x=>x.trim()).filter(Boolean);
      const zYear = (row.year || row.date || row.année || "").match(/\d{4}/)?.[0] || "";
      const journal = row.journal || row["publication title"] || row.booktitle || "";
      const doi = (row.doi || "").replace(/^https?:\/\/(dx\.)?doi\.org\//i,"");
      records.push({type:"article",title:title.trim(),zAuthors,zYear,journal,doi,
        summary:row.abstract || row["abstract note"] || row.résumé || "",
        reference:[zAuthors.join(", "),zYear,journal,doi].filter(Boolean).join(" · "),
        notes:"",tags:(row.tags||row.keywords||row["mots-clés"]||"").split(/[;,]/).map(s=>s.trim()).filter(Boolean),status:"to-check",source:ext.toUpperCase()});
    }
    if (ext.startsWith("bib")) {
      for (const entry of text.split(/^\s*@\w+\s*[{(]/m).slice(1)) {
        const row = {}, field = /(\w+)\s*=\s*/g;
        let m;
        while ((m=field.exec(entry))) {
          let start=field.lastIndex, end=start, depth=0, quote=false;
          for (;end<entry.length;end++) {
            const c=entry[end];
            if(c==="\\"){end++;continue}
            if(!depth && c==='"') quote=!quote;
            if(!quote && !depth && /[,})]/.test(c)) break;
            if(c==="{") depth++;
            if(c==="}") depth--;
          }
          row[m[1].toLowerCase()]=entry.slice(start,end).trim().replace(/^"|"$/g,"").replace(/[{}]/g,"");
          field.lastIndex=end;
        }
        add(row);
      }
    } else {
      const sep = [",",";","\t"].sort((a,b)=>text.split("\n")[0].split(b).length-text.split("\n")[0].split(a).length)[0];
      let header, row=[], cell="", quoted=false;
      text=text.replace(/\r\n?/g,"\n")+"\n";
      for(let i=0;i<text.length;i++){
        const c=text[i];
        if(c==='"'){
          if(quoted && text[i+1]==='"'){cell+='"';i++}
          else quoted=!quoted;
        } else if(!quoted && (c===sep || c==="\n")){
          row.push(cell.trim()); cell="";
          if(c==="\n"){
            if(!header) header=row.map(x=>x.toLowerCase());
            else add(Object.fromEntries(header.map((k,j)=>[k,row[j]])));
            row=[];
          }
        } else cell+=c;
      }
    }
    return records;
  }
  function download(name,content,type){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([content],{type}));
    a.download=name; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  // ZIP with stored entries for small Open XML packages.
  function zip(files){
    if(Object.keys(files).length>65535)throw Error("ZIP · 65 535 fichiers maximum");
    const enc=new TextEncoder(), chunks=[], directory=[];
    const int=(n,len=4)=>Array.from({length:len},(_,i)=>(n>>>(8*i))&255);
    let offset=0,size=0;
    for(const [path,value] of Object.entries(files)){
      const name=enc.encode(path), bytes=enc.encode(value);
      let crc=-1;
      for(const b of bytes){
        crc^=b;
        for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
      }
      const meta=[20,0,0,8,0,0,0,0,33,0,...int(~crc),...int(bytes.length),...int(bytes.length),...int(name.length,2),0,0];
      const local=new Uint8Array([80,75,3,4,...meta,...name]);
      const central=new Uint8Array([80,75,1,2,20,0,...meta,...Array(10).fill(0),...int(offset),...name]);
      chunks.push(local,bytes); directory.push(central);
      offset+=local.length+bytes.length;size+=central.length;
    }
    const count=int(directory.length,2);
    return new Blob([...chunks,...directory,new Uint8Array([80,75,5,6,0,0,0,0,...count,...count,...int(size),...int(offset),0,0])]);
  }
  function output(data,format){
    const file="Cognexus."+format;
    if(format==="csv")return download(file,"\ufeff"+data.map(r=>r.map(v=>'"'+String(v??"").replace(/^\s*[=+\-@]/,"'$&").replaceAll('"','""')+'"').join(";")).join("\r\n"),"text/csv");
    const xml=v=>String(v??"").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    const ns="http://schemas.openxmlformats.org/",office=ns+"officeDocument/2006/relationships",
      mime="application/vnd.openxmlformats-officedocument.", word=format==="docx",
      main=word?"word/document.xml":"xl/workbook.xml",kind=word?"wordprocessingml.document":"spreadsheetml.sheet";
    const rel=(target,type)=>`<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${office}/${type}" Target="${target}"/></Relationships>`;
    const files={
      "_rels/.rels":rel(main,"officeDocument"),
      "[Content_Types].xml":`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/${main}" ContentType="${mime+kind}.main+xml"/>${word?"":`<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}spreadsheetml.worksheet+xml"/>`}</Types>`
    };
    if(word){
      files[main]=`<w:document xmlns:w="${ns}wordprocessingml/2006/main"><w:body>${data.slice(1).map(row=>row.map((v,j)=>v?`<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${xml(data[0][j])} · </w:t></w:r><w:r><w:t>${xml(v)}</w:t></w:r></w:p>`:"").join("")+"<w:p/>").join("")}</w:body></w:document>`;
    }else{
      const schema=ns+"spreadsheetml/2006/main";
      files[main]=`<workbook xmlns="${schema}" xmlns:r="${office}"><sheets><sheet name="Cognexus" sheetId="1" r:id="rId1"/></sheets></workbook>`;
      files["xl/_rels/workbook.xml.rels"]=rel("worksheets/sheet1.xml","worksheet");
      files["xl/worksheets/sheet1.xml"]=`<worksheet xmlns="${schema}"><cols><col min="1" max="${data[0].length}" width="32" customWidth="1"/></cols><sheetData>${data.map(row=>"<row>"+row.map(v=>`<c t="inlineStr"><is><t>${xml(v)}</t></is></c>`).join("")+"</row>").join("")}</sheetData></worksheet>`;
    }
    download(file,zip(files),mime+kind);
  }
  return {parse,output,download,zip};
})();
