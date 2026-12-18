'use strict';
const $=id=>document.getElementById(id);
let generation=0, selected, pdfURL, previewURL;
function state(mode,message=''){
  for(const id of ['start','busy','ready']) $(id).hidden=id!==mode;
  $('skip').disabled=mode==='busy';
  $('error').textContent=message;
  $('live').textContent=message || (mode==='ready'?'PDF ready. '+$('details').textContent:'');
}
function reset(){
  generation++; selected=null;
  URL.revokeObjectURL(pdfURL); URL.revokeObjectURL(previewURL);
  $('download').removeAttribute('href'); $('cover').removeAttribute('src');
  state('start');
}
$('help').onclick=()=>$('guide').showModal();
$('close').onclick=()=>$('guide').close();
$('reset').onclick=$('cancel').onclick=reset;
$('browse').onclick=()=>$('file').click();
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)convert(f)};
$('skip').onchange=()=>{if(selected)convert(selected)};
document.ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
document.ondragleave=e=>{if(!e.relatedTarget)$('drop').classList.remove('over')};
document.ondrop=e=>{
  e.preventDefault();$('drop').classList.remove('over');
  if(e.dataTransfer.files.length)convert(e.dataTransfer.files[0]);
};

const xml=new XMLSerializer(), parser=new DOMParser();
function parse(s){
  const doc=parser.parseFromString(s.replace(/&nbsp;/g,'&#160;'),'application/xml');
  if(doc.querySelector('parsererror'))throw Error('A chapter or the EPUB package contains invalid XML.');
  return doc;
}
function path(base,href){
  const url=new URL(href,'https://archive.invalid/'+base);
  if(url.origin!=='https://archive.invalid')return '';
  return decodeURIComponent(url.pathname.slice(1));
}
function unpack(bytes){
  let size=0;
  const files=fflate.unzipSync(bytes,{filter:entry=>{
    if((size+=entry.originalSize)>300*1024*1024)throw Error('This book expands beyond 300 MB.');
    return !entry.name.endsWith('/');
  }});
  function read(name){
    if(!Object.hasOwn(files,name))throw Error('Missing EPUB content. Try an unprotected EPUB with all images included.');
    return fflate.strFromU8(files[name]);
  }
  const opf=parse(read('META-INF/container.xml')).querySelector('rootfile').getAttribute('full-path');
  const book=parse(read(opf)), items=new Map();
  for(const el of book.querySelectorAll('manifest > item'))
    items.set(el.id,path(opf,el.getAttribute('href')));
  const spine=book.querySelector('spine');
  const chapters=Array.from(spine.querySelectorAll('itemref'),el=>items.get(el.getAttribute('idref')));
  const data=new Map();
  async function asset(base,src){
    if(/^data:(image|font)\//i.test(src))return src;
    if(src.startsWith('#'))return src;
    const key=path(base,src);
    if(!key||!files[key])return '';
    if(!data.has(key)){
      const type=({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',svg:'image/svg+xml',webp:'image/webp',ttf:'font/ttf',woff:'font/woff',woff2:'font/woff2',otf:'font/otf',avif:'image/avif'})[key.split('.').pop().toLowerCase()];
      if(!type)return '';
      data.set(key,new Promise((resolve,reject)=>{
        const r=new FileReader(); r.onload=()=>resolve(r.result); r.onerror=reject;
        r.readAsDataURL(new Blob([files[key]],{type}));
      }));
    }
    return data.get(key);
  }
  async function css(base,s){
    const urls=[...s.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)];
    for(const [full,,src] of urls)if(!src.startsWith('data:'))s=s.replaceAll(full,'url("'+await asset(base,src)+'")');
    return s.replace(/@import[^;]*;/gi,'');
  }
  return {chapters,read,asset,css,rtl:spine.getAttribute('page-progression-direction')==='rtl'};
}

// Keep authored layouts inside inert SVG images. Never mount EPUB markup in the app.
async function fixed(book,key,doc,body,index){
  const styles=[];
  for(const el of doc.querySelectorAll('head style,head link[rel="stylesheet"]')){
    const name=el.localName==='link'?path(key,el.getAttribute('href')):key;
    styles.push(await book.css(name,el.localName==='link'?book.read(name):el.textContent));
  }
  body.querySelectorAll('script,iframe,object,embed,video,audio,form,link,.panelPicker').forEach(e=>e.remove());
  for(const panel of body.querySelectorAll('[data-bookcreator-shape="comicpanel"]')){
    if(!panel.querySelector('image,img'))panel.remove();
  }
  for(const el of [body,...body.querySelectorAll('*')]){
    for(const attr of [...el.attributes]){
      if(/^on|^srcset$/i.test(attr.localName))el.removeAttributeNode(attr);
      else if(['href','src'].includes(attr.localName))attr.value=await book.asset(key,attr.value);
      else if(attr.localName==='style')attr.value=await book.css(key,attr.value);
    }
  }
  const main=body.querySelector('#wrapper > #main');
  if(main){
    const viewport=doc.querySelector('meta[name=viewport]').getAttribute('content');
    const pageWidth=Number(viewport.match(/width\s*=\s*(\d+)/i)[1]);
    const pageHeight=Number(viewport.match(/height\s*=\s*(\d+)/i)[1]);
    // Book Creator repeats each facing spread, clipping one half on each page.
    for(const frame of main.children){
      const x=parseFloat(frame.style.left),y=parseFloat(frame.style.top);
      const t=frame.querySelector('.shapeText');
      const bubble=frame.querySelector('svg.item');
      if(t && bubble && index && t.textContent.length<16){
        const mid=x+parseFloat(bubble.style.width)/2;
        const clearance=Math.min(parseFloat(bubble.style.width)*.27,parseFloat(t.style.fontSize)*t.textContent.length*.32+10);
        if(Math.abs(mid-pageWidth)<clearance)
          t.style.marginLeft=(Math.sign(mid-pageWidth||-1)*clearance-(mid-pageWidth))+'px';
      }
      const box=frame.querySelector('div.item');
      if(!box)continue;
      const padding=parseFloat(box.style.padding)||0;
      const boxWidth=parseFloat(box.style.width);
      const fontSize=parseFloat(box.style.fontSize);
      if(!index && box.textContent.length*fontSize*.54+x+padding<pageWidth)
        box.style.whiteSpace='nowrap';
      if(index && boxWidth>pageWidth*1.6 && box.textContent.length>100)
        box.style.cssText+=';column-count:2;column-gap:44px;height:auto;column-fill:balance';
      const bottom=y+padding+parseFloat(box.style.height);
      if(y>pageHeight*.86){
        if(bottom>pageHeight)frame.style.marginTop=(pageHeight-bottom-4)+'px';
        if(index && box.textContent.length>20){
          box.style.cssText+=';font-size:19px;line-height:22px';
          frame.style.marginTop=Math.min(0,pageHeight-y-padding-51)+'px';
        }
      }
    }
  }
  styles.push('html,body{margin:0;padding:0;overflow:hidden}');
  const style=doc.createElementNS('http://www.w3.org/1999/xhtml','style');
  style.textContent=styles.join('\n');
  return '<html xmlns="http://www.w3.org/1999/xhtml"><head>'+xml.serializeToString(style)+'</head>'+xml.serializeToString(body)+'</html>';
}

// Reflow ordinary books in columns using only freshly created, safe elements.
async function flow(book,key,body){
  const col=document.createElement('div');
  col.style.cssText='width:410px;height:610px;column-width:410px;column-gap:60px;column-fill:auto;font:17px/1.45 Georgia,serif;overflow-wrap:anywhere;color:black';
  const allowed='p div section article h1 h2 h3 h4 h5 h6 blockquote aside ol ul li em b strong i br hr pre code sub sup span figure figcaption table tr td th tbody'.split(' ');
  async function copy(parent,source){
    for(const node of source.childNodes){
      if(node.nodeType===3){parent.append(node.nodeValue);continue}
      const tag=node.localName;
      if(!tag||['script','style','iframe','object','form','audio','video'].includes(tag))continue;
      if(tag==='img'||tag==='image'){
        const src=await book.asset(key,node.getAttribute('src')||node.getAttribute('href')||node.getAttribute('xlink:href')||'');
        if(src){const img=new Image();img.src=src;img.style.cssText='max-width:100%;max-height:580px;display:block;margin:auto;break-inside:avoid';await img.decode();parent.append(img)}
      }else{
        const el=allowed.includes(tag)?document.createElement(tag):parent;
        if(el!==parent){
          parent.append(el);
          if(tag==='pre')el.style.whiteSpace='pre-wrap';
          if(/^h\d$/.test(tag))el.style.breakAfter='avoid';
        }
        await copy(el,node);
      }
    }
  }
  await copy(col,body);
  if(!col.textContent.trim()&&!col.querySelector('img'))return [];
  const measure=document.createElement('div');
  measure.style.cssText='position:fixed;left:-10000px;top:0;visibility:hidden;width:410px';
  measure.append(col);document.body.append(measure);
  const count=Math.ceil((col.scrollWidth+60)/470);measure.remove();
  if(count>1500)throw Error('Too many pages.');
  const html=xml.serializeToString(col);
  return Array.from({length:count},(_,i)=>()=>'<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;overflow:hidden;width:410px;height:610px;margin:32px 20px"><div style="margin-left:-'+(470*i)+'px">'+html+'</div></div>');
}

async function render(html,w,h,canvas){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+canvas.width+'" height="'+canvas.height+'" viewBox="0 0 '+w+' '+h+'"><foreignObject width="'+w+'" height="'+h+'">'+html+'</foreignObject></svg>';
  const img=new Image();
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  await img.decode();
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0);
  return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('Page rendering failed.')),'image/jpeg',.955));
}
async function writePDF(pictures,w,h,rtl){
  const {instance:{exports:pdf}}=await WebAssembly.instantiate(Uint8Array.from(atob(pdfWasm),c=>c.charCodeAt(0)));
  const parts=[],n=pictures.length;
  function chunk(len){parts.push(new Uint8Array(pdf.memory.buffer,pdf.buffer(),len).slice())}
  chunk(pdf.init(n,Math.round(w*72000/25.4),Math.round(h*72000/25.4),Number(rtl)));
  for(const [i,p] of pictures.entries()){
    chunk(pdf.image(i,p.width,p.height,p.blob.size));parts.push(p.blob);chunk(pdf.closeImage());
  }
  for(let i=0;i<2*Math.ceil(n/4);i++)chunk(pdf.spread(i));
  chunk(pdf.finish());
  return new Blob(parts,{type:'application/pdf'});
}
async function convert(file){
  reset();const token=generation;
  state('busy');$('progress').removeAttribute('value');$('task').textContent='Reading book…';
  try{
    if(!/\.epub$/i.test(file.name))throw Error('Choose a file ending in .epub.');
    if(file.size>120*1024*1024)throw Error('Choose an EPUB smaller than 120 MB.');
    const book=unpack(new Uint8Array(await file.arrayBuffer()));
    const images=[],canvas=document.createElement('canvas');
    let width,height,skipped=0,bytes=0;
    for(const [i,key] of book.chapters.entries()){
      if(token!==generation)return;
      $('progress').value=i/book.chapters.length;
      $('task').textContent='Preparing section '+(i+1)+' of '+book.chapters.length;
      const raw=book.read(key);
      const doc=parse(raw),body=doc.querySelector('body');
      if(!body)throw Error('This book uses an unsupported chapter format.');
      const viewport=doc.querySelector('meta[name=viewport]')?.getAttribute('content')||'';
      const w=Number(viewport.match(/width\s*=\s*(\d+)/i)?.[1]),h=Number(viewport.match(/height\s*=\s*(\d+)/i)?.[1]);
      const layout=w>0&&h>0;
      const main=body.querySelector('#wrapper > #main');
      if($('skip').checked && main && !main.childElementCount&&!main.textContent.trim()){skipped++;continue}
      const ratio=layout?w/h:2/3;
      if(!width){
        width=Math.min(140,198*ratio); height=width/ratio;
        canvas.width=Math.round(width*10);canvas.height=Math.round(height*10);
      }
      const pages=layout?[()=>fixed(book,key,doc,body,i)]:await flow(book,key,body);
      for(const page of pages){
        if(token!==generation)return;
        if(images.length>=1500 || bytes>450*1024*1024)throw Error('This book is too large to convert on this device.');
        const blob=await render(await page(),layout?w:450,layout?h:675,canvas);
        bytes+=blob.size;
        images.push({blob,width:canvas.width,height:canvas.height});
      }
    }
    if(!images.length)throw Error('No printable pages found. Try keeping background-only pages.');
    if(token!==generation)return;
    const pdf=await writePDF(images,width,height,book.rtl);
    if(token!==generation)return;
    selected=file;
    const name=file.name.replace(/\.epub$/i,''),sheets=Math.ceil(images.length/4),blank=4*sheets-images.length;
    $('download').download=name+' - A4 booklet.pdf';
    $('download').href=pdfURL=URL.createObjectURL(pdf);
    $('cover').src=previewURL=URL.createObjectURL(images[0].blob);
    $('name').textContent=name;
    $('details').textContent=[images.length+' pages',sheets+' A4 sheet'+(sheets===1?'':'s'),blank+' blank'+(blank===1?'':'s')+' added',skipped?skipped+' removed':''].filter(Boolean).join(' · ');
    state('ready');
  }catch(err){
    if(token!==generation)return;
    console.error(err);
    state('start',err.constructor===Error && !err.code?err.message:'Could not read this file. Try a valid, DRM-free EPUB in Chromium.');
  }
}
