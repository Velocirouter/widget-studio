let layers=[], active=0, customFont=null;
const sizeKeys=['size','width','height'];
const blankRect=()=>({x:0,y:0,w:100,h:100});
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
// Keep a small grab area visible while allowing the rest of a layer to bleed offscreen.
function constrain(r){
  r.w=clamp(r.w,8,200);
  r.h=clamp(r.h,8,200);
  r.x=clamp(r.x,3-r.w,97);
  r.y=clamp(r.y,3-r.h,97);
  return r;
}
function layerState(){
  return {fields:config(),photo:uploads.photo,logo:uploads.logo,lightness,font:customFont};
}
function projectSnapshot(){
  return {...layerState(),layers:layers.slice(),active};
}
function sameLayer(a,b){
  return a.photo===b.photo && a.logo===b.logo && a.font===b.font &&
    JSON.stringify(a.fields)===JSON.stringify(b.fields) && JSON.stringify(a.rect)===JSON.stringify(b.rect);
}
function sameProject(a,b){
  return a.active===b.active && sameLayer(a,b) && a.layers.length===b.layers.length && a.layers.every((l,i)=>sameLayer(l,b.layers[i]));
}
function restoreBoard(state){
  active=state.active;
  layers=state.layers.slice();
  customFont=state.font;
  $('fontUpload').value='';
}
function setFields(layer){
  for(const el of controls){
    if(el.type==='checkbox')el.checked=layer.fields[el.id];
    else el.value=layer.fields[el.id];
  }
  uploads.photo=layer.photo;
  uploads.logo=layer.logo;
  customFont=layer.font;
  lightness=layer.lightness;
}
function withLayer(layer,callback){
  const saved=layerState();
  try{setFields(layer);return callback()}
  finally{setFields(saved)}
}
function selectLayer(index,record=true){
  const layer=layers[index];
  active=index;
  loadFields(layer,record);
}
function loadFields(layer,record=true){
  cancelSearch();
  lookupVersion++;
  for(const id of ['search','photo','logo','fontUpload']){
    $(id).value='';
    $(id).setCustomValidity('');
  }
  $('nearbyField').hidden=true;
  $('palette').replaceChildren();
  $('result').textContent=$('report').textContent='';
  previousKind=layer.fields.kind;
  setFields(layer);
  if(layer.logo)analyze('logo');
  applying=!record;
  update();
  applying=false;
}
function projectName(){
  return layers.length?'Widget-Studio-Canvas.zip':filename();
}
function layerName(layer){
  const c=layer.fields;
  return c.kind==='Clock'?c.face+' clock':c.kind==='Weather'?c.place+' weather':c.kind;
}
function syncBoard(){
  const enabled=layers.length>0;
  $('screen').hidden=enabled;
  $('board').hidden=$('layers').hidden=!enabled;
  $('compose').hidden=enabled;
  $('clearFont').hidden=!customFont;
  $('clearFont').textContent='Remove custom font';
  $('filename').textContent=projectName();
  if(!enabled){$('board').replaceChildren();return}
  if($('screen').hasAttribute('srcdoc'))$('screen').removeAttribute('srcdoc');
  const current=layerState();
  layers=layers.map((layer,i)=>{
    if(i===active)return {...current,rect:layer.rect};
    const fields={...layer.fields};
    for(const key of sizeKeys)fields[key]=current.fields[key];
    return {...layer,fields};
  });
  $('layerList').replaceChildren();
  for(const key of ['x','y','w','h'])$('rect-'+key).value=Number(layers[active].rect[key].toFixed(2));
  layers.forEach((l,i)=>{
    const button=document.createElement('button');
    button.textContent=(i+1)+' · '+layerName(l);
    button.setAttribute('aria-pressed',i===active);
    button.onclick=()=>selectLayer(i,false);
    $('layerList').append(button);
  });
  $('backward').disabled=active===0;
  $('forward').disabled=active===layers.length-1;
  $('removeLayer').disabled=layers.length===1;
  $('duplicate').disabled=$('addLayer').disabled=layers.length>=10;
}
function startCanvas(){
  if(!layers.length){
    active=0;
    layers=[{...layerState(),rect:blankRect()}];
  }
}
$('compose').onclick=()=>{startCanvas();update()};
function addWidget(kind,x=76,y=82){
  if(layers.length>=10 || !Object.hasOwn(kinds,kind))return;
  startCanvas();
  const fields={...initial,kind,zone:value('zone'),transparent:true,template:'Transparent'};
  for(const id of [...sizeKeys,'station','place','lat','lon'])fields[id]=value(id);
  if(defaults[kind])[fields.title,fields.message]=defaults[kind];
  if(boardTypes[kind])fields.transparent=false;
  const w=kind==='Clock'?28:55,h=kind==='Clock'?33:38;
  const rect=constrain({w,h,x:x-w/2,y:y-h/2});
  layers.push({fields,rect,lightness:.5});
  selectLayer(layers.length-1);
}
$('addLayer').onclick=()=>{
  modal('Add a widget');
  for(const name in kinds){
    const button=document.createElement('button');
    button.textContent=name;
    button.onclick=()=>{$('dialog').close();addWidget(name)};
    $('cards').append(button);
  }
};
$('duplicate').onclick=()=>{
  const copy=layers[active],r=copy.rect;
  layers.push({...copy,rect:constrain({...r,x:r.x+3,y:r.y+4})});
  selectLayer(layers.length-1);
};
$('removeLayer').onclick=()=>{
  layers.splice(active,1);
  selectLayer(Math.min(active,layers.length-1));
};
$('bringInside').onclick=()=>{
  const r={...layers[active].rect};
  const factor=Math.min(1,100/r.w,100/r.h);
  r.w*=factor;
  r.h*=factor;
  r.x=clamp(r.x,0,100-r.w);
  r.y=clamp(r.y,0,100-r.h);
  layers[active]={...layers[active],rect:r};
  update();
};
$('fillStage').onclick=()=>{
  layers[active]={...layers[active],rect:blankRect()};
  update();
};
$('solo').onclick=()=>{layers=[];active=0;update()};
function reorder(delta){
  const target=active+delta;
  [layers[active],layers[target]]=[layers[target],layers[active]];
  active=target;
  update();
}
$('forward').onclick=()=>reorder(1);
$('backward').onclick=()=>reorder(-1);
for(const [name,button] of categoryButtons){
  button.draggable=true;
  button.ondragstart=e=>e.dataTransfer.setData('application/x-widget',name);
}
const stage=$('stage'),board=$('board');
const rectangle=document.createElement('div');
rectangle.id='rectangle';
$('layerList').after(rectangle);
for(const [key,label] of Object.entries({x:'Left %',y:'Top %',w:'Width %',h:'Height %'})){
  const field=document.createElement('label');
  field.textContent=label;
  const input=document.createElement('input');
  input.type='number';
  input.step='any';
  input.id='rect-'+key;
  input.onchange=()=>{
    const r={...layers[active].rect};
    const amount=Number(input.value);
    r[key]=amount;
    layers[active]={...layers[active],rect:constrain(r)};
    update();
  };
  field.append(input);
  rectangle.append(field);
}
stage.ondragover=e=>e.preventDefault();
stage.ondrop=e=>{
  e.preventDefault();
  const bounds=stage.getBoundingClientRect();
  addWidget(e.dataTransfer.getData('application/x-widget'),100*(e.clientX-bounds.left)/bounds.width,100*(e.clientY-bounds.top)/bounds.height);
};
function position(el,r){
  Object.assign(el.style,{left:r.x+'%',top:r.y+'%',width:r.w+'%',height:r.h+'%'});
  el.lastChild.style.right=Math.max(0,100*(r.x+r.w-100)/r.w)+'%';
  el.lastChild.style.bottom=Math.max(0,100*(r.y+r.h-100)/r.h)+'%';
}
function renderPreview(){
  if(!layers.length){$('screen').srcdoc=build(true);return}
  while(board.children.length>layers.length)board.lastChild.remove();
  layers.forEach((layer,i)=>{
    let box=board.children[i];
    if(!box){
      box=document.createElement('div');
      box.innerHTML='<iframe sandbox="allow-scripts"></iframe><span></span>';
      board.append(box);
    }
    position(box,layer.rect);
    box.classList.toggle('selected',i===active);
    box.firstChild.title=layerName(layer);
    if(!box.previousLayer || !sameLayer({...box.previousLayer,rect:layer.rect},layer) || box.mode!==live+':'+expanded){
      box.firstChild.srcdoc=withLayer(layer,()=>build(true));
      box.previousLayer=layer;
      box.mode=live+':'+expanded;
    }
  });
}
let gesture;
board.onpointerdown=e=>{
  e.stopPropagation();
  if(e.target===board || !e.isPrimary || e.button!==0)return;
  e.preventDefault();
  const box=e.target.closest('#board > div');
  const i=[...board.children].indexOf(box);
  if(i<0||i>=layers.length)return;
  if(i!==active)selectLayer(i,false);
  for(const child of board.children)child.classList.toggle('selected',child===box);
  board.setPointerCapture(e.pointerId);
  gesture={id:e.pointerId,index:i,box,start:layers[i].rect,x:e.clientX,y:e.clientY,resize:e.target.tagName==='SPAN'};
};
board.onpointermove=e=>{
  e.stopPropagation();
  if(!gesture || gesture.id!==e.pointerId || active!==gesture.index)return;
  if(!(e.buttons&1))return finishGesture(e);
  const r={...gesture.start};
  const dx=100*(e.clientX-gesture.x)/board.clientWidth;
  const dy=100*(e.clientY-gesture.y)/board.clientHeight;
  if(gesture.resize){
    r.w+=dx;
    r.h+=dy;
  }else{
    r.x+=dx;
    r.y+=dy;
  }
  layers[active]={...layers[active],rect:constrain(r)};
  position(gesture.box,r);
};
function finishGesture(e){
  if(!gesture || (e.pointerId!==undefined && gesture.id!==e.pointerId))return;
  const id=gesture.id;
  gesture=null;
  if(board.hasPointerCapture(id))board.releasePointerCapture(id);
  lastKey='';
  update();
}
board.onpointerup=board.onpointercancel=board.onlostpointercapture=finishGesture;
window.addEventListener('blur',finishGesture);
board.ondragstart=e=>e.preventDefault();
form.addEventListener('reset',()=>{layers=[];active=0;customFont=null});
function decorate(html,c,preview,bundle){
  let styles='';
  if(weather()){
    const start=html.indexOf('function drawIcon('),end=html.indexOf('function measure(',start);
    if(start>=0&&end>start)html=html.slice(0,start)+drawIcon.toString().replace('ANIMATE_ICONS',String(!!c.animated))+'\n  '+html.slice(end);
  }
  if(!customFont && Object.hasOwn(typefaces,c.font)){
    const [data,license]=typefaces[c.font];
    const path=preview?'data:font/woff2;base64,'+data:'studio.woff2';
    styles+="@font-face{font-family:StudioFace;src:url('"+path+"');font-weight:100 900}body,main,main *{font-family:StudioFace,Manrope,sans-serif!important}";
    if(!preview){
      bundle['studio.woff2']=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      bundle['studio-LICENSE.txt']=fflate.strToU8(license);
    }
  }
  if(customFont){
    const path=preview?customFont.url:customFont.name;
    styles+="@font-face{font-family:StudioCustom;src:url('"+path+"')}body,main,main *{font-family:StudioCustom,Manrope,sans-serif!important}";
    if(!preview)bundle[customFont.name]=customFont.bytes;
  }
  return html.replace('</style>',()=>styles+'</style>');
}
async function validatedFont(bytes,name){
  if(!/^custom\.(woff2?|otf|ttf)$/.test(name)||bytes.length>5000000)throw Error('Use a TTF, OTF, WOFF or WOFF2 font up to 5 MB.');
  await new FontFace('Check',bytes).load();
  const url=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=reject;
    reader.readAsDataURL(new Blob([bytes]));
  });
  return {bytes,name,url};
}
$('fontUpload').onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  try{
    const font=await validatedFont(new Uint8Array(await file.arrayBuffer()),'custom.'+file.name.split('.').pop().toLowerCase());
    if(file===e.target.files[0]){customFont=font;update()}
  }catch(error){e.target.value='';$('status').textContent=error.message}
};
$('clearFont').onclick=()=>{customFont=null;$('fontUpload').value='';update()};
function packageDesign(){
  const bundle={};
  let total=0;
  const screens=layers.length?layers:[{...layerState(),rect:blankRect()}];
  const frames=[];
  const info=[];
  for(const [i,layer] of screens.entries()){
    const c=layer.fields;
    const required=weatherFields(c);
    for(const el of controls){
      if(!required.includes(el.id))continue;
      const test=el.cloneNode(true);
      test.disabled=false;
      if(el.id==='message')test.required=!!boardTypes[c.kind];
      test.value=c[el.id];
      if(!test.checkValidity())throw Error('Layer '+(i+1)+' needs a valid '+el.id+'.');
    }
    const data=withLayer(layer,singlePackage);
    const prefix=layers.length?'layer-'+(i+1)+'/':'';
    for(const [key,bytes] of Object.entries(data)){
      total+=bytes.length;
      if(total>90000000)throw Error('Reduce image or font sizes to keep this project under 90 MB.');
      bundle[prefix+key]=bytes;
    }
    const r=layer.rect;
    info.push({rect:r});
    frames.push('<iframe title="Widget '+(i+1)+'" src="'+prefix+'index.html" style="left:'+r.x+'%;top:'+r.y+'%;width:'+r.w+'%;height:'+r.h+'%"></iframe>');
  }
  if(layers.length){
    bundle['canvas.json']=fflate.strToU8(JSON.stringify({version:1,layers:info,active}));
    bundle['index.html']=fflate.strToU8('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Widget Studio canvas</title><style>body{margin:0;overflow:hidden}iframe{position:absolute;border:0;background:transparent}</style></head><body>'+frames.join('')+'</body></html>');
  }
  return bundle;
}
function weatherFields(c){
  const ids=['width','height'];
  const keys=['Weather','Time & temperature'].includes(c.kind)?['station','place','lat','lon','hours','obs','seconds']:kinds[c.kind];
  return c.size==='Custom'?[...keys,...ids]:keys;
}
async function restore(bytes){
  const meta=fflate.unzipSync(bytes,{filter:item=>item.name==='canvas.json' && item.originalSize<16000});
  const manifest=meta['canvas.json']?JSON.parse(fflate.strFromU8(meta['canvas.json'])):null;
  const list=manifest?manifest.layers:[{rect:blankRect()}];
  if(!Array.isArray(list)||!list.length||list.length>10)throw Error('Invalid layer count.');
  let total=0;
  const parts=fflate.unzipSync(bytes,{filter:item=>{
    if(!/^(layer-\d+\/)?(widget\.json|index\.html|custom\.(woff2?|ttf|otf)|(logo|photo)\.(jpg|png))$/.test(item.name))return false;
    total+=item.originalSize;
    if(total>96000000||item.originalSize>12000000)throw Error('Project exceeds import limit.');
    return true;
  }});
  const loaded=[];
  for(const [i,{rect}] of list.entries()){
    if(!rect||![rect.x,rect.y,rect.w,rect.h].every(Number.isFinite)||rect.w<8||rect.h<8||rect.w>200||rect.h>200||rect.x>97||rect.y>97||rect.x+rect.w<2.999||rect.y+rect.h<2.999)throw Error('Invalid layer position.');
    const prefix=manifest?'layer-'+(i+1)+'/':'';
    const data={};
    for(const [key,part] of Object.entries(parts))if(key.startsWith(prefix))data[key.slice(prefix.length)]=part;
    const layer=await decodeWidget(fflate.zipSync(data,{level:0}));
    const font=Object.keys(data).find(key=>key.startsWith('custom.'));
    if(font)layer.font=await validatedFont(data[font],font);
    layer.rect=rect;
    loaded.push(layer);
  }
  live=false;
  layers=manifest?loaded:[];
  active=Number.isInteger(manifest?.active)&&manifest.active>=0&&manifest.active<loaded.length?manifest.active:0;
  loadFields(loaded[active]);
  if(uploads.photo)analyze('photo');
}
$('check').onclick=()=>{
  modal('BrightSign compatibility');
  const results=$('cards');
  const report=text=>{
    const line=document.createElement('p');
    line.textContent=text;
    results.append(line);
  };
  try{
    if($('download').disabled)throw Error('Finish the location lookup first.');
    const data=packageDesign();
    const pages=Object.keys(data).filter(k=>k.endsWith('index.html'));
    for(const path of pages){
      const source=fflate.strFromU8(data[path]);
      const prefix=path.slice(0,-10);
      for(const match of source.matchAll(/(?:src="|url\(')([^"')]+)/g)){
        const ref=match[1].replace(/^\.\//,'');
        if(!data[prefix+ref])throw Error('Missing asset '+ref);
      }
    }
    const all=layers.length?layers:[layerState()];
    const feeds=all.filter(l=>supportsFeed(l.fields.kind)&&l.fields.remote);
    if(feeds.length)report('Live content · '+feeds.length+' widget(s), '+feeds.reduce((sum,l)=>sum+43200/Number(l.fields.frequency),0).toLocaleString()+' scheduled checks per 30 days. Test feed access on the player.');
    report('✓ Root index.html and local assets found. '+all.length+' widget(s), '+(Object.values(data).reduce((n,b)=>n+b.length,0)/1e6).toFixed(2)+' MB before ZIP overhead.');
    if(all.some(l=>['Weather','Time & temperature'].includes(l.fields.kind)))report('Internet required for api.weather.gov.');
    if(all.some(l=>l.fields.kind==='News ticker'))report('Verify feed access and cross-origin support on the player.');
    if(all.some(l=>['Clock','Countdown','Holiday & event'].includes(l.fields.kind)))report('Verify the player clock and time zone.');
    if(layers.length)report('Check local iframe playback on your player. Each layer uses a separate HTML document.');
    if(all.some(l=>l.fields.blur>0||l.fields.template==='Depth blur'||l.fields.animated))report('Test blur and animation performance on the target device.');
    report('Static package check only. Confirm playback and zone dimensions on the intended BrightSign model.');
  }catch(e){report('Review required · '+e.message)}
};
const brandKeys=['organization','color','accent','back','font','weight'];
function brandStore(method,...args){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('widget-studio-brands',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('profiles');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction('profiles','readwrite');
      const store=tx.objectStore('profiles');
      const op=store[method](...args);
      tx.oncomplete=()=>{db.close();resolve(op.result)};
      tx.onabort=()=>reject(tx.error);
    };
  });
}
$('profiles').onclick=async()=>{
  modal('Brand profiles');
  const cards=$('cards');
  const save=document.createElement('button');
  save.textContent='Save current colors, logo and font';
  save.onclick=async()=>{
    const name=prompt('Profile name',value('organization')||'My brand')?.trim();
    if(!name)return;
    try{
      if(await brandStore('count',name)&&!confirm('Replace this profile?'))return;
      const fields=Object.fromEntries(brandKeys.map(key=>[key,value(key)]));
      await brandStore('put',{fields,logo:uploads.logo,font:customFont},name);
      $('dialog').close();
      $('status').textContent='Profile saved in this browser.';
    }catch{save.textContent='Storage unavailable. Try a smaller image.'}
  };
  cards.append(save);
  for(const name of await brandStore('getAllKeys')){
    const profile=await brandStore('get',name);
    const card=document.createElement('div');
    const button=document.createElement('button');
    button.textContent='Apply '+name;
    button.onclick=()=>{
      for(const key of brandKeys)$(key).value=profile.fields[key];
      uploads.logo=profile.logo;
      customFont=profile.font;
      $('logo').value=$('fontUpload').value='';
      $('palette').replaceChildren();
      if(uploads.logo)analyze('logo');
      $('dialog').close();
      update();
    };
    card.append(button);
    const portable=document.createElement('button');
    portable.textContent='Export profile';
    portable.onclick=()=>{
      const fields={...initial,...profile.fields,kind:'Weather',template:'Branded'};
      const data=withLayer({...profile,fields,lightness:.5},singlePackage);
      const blob=new Blob([fflate.zipSync(data,{level:0})],{type:'application/zip'});
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download=name.replace(/[^a-z0-9_-]+/gi,'-')+'-Brand.zip';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    };
    card.append(portable);
    for(const key of ['color','accent','back']){
      const chip=document.createElement('button');
      chip.style.background=profile.fields[key];
      chip.title='Use '+profile.fields[key]+' as primary';
      chip.onclick=()=>{$('color').value=profile.fields[key];$('dialog').close();update()};
      card.append(chip);
    }
    cards.append(card);
  }
};
configure();
update();
if(location.hash==='#clocks')selectDesign('Clock',null,'Orbit');
if(location.hash==='#gallery')$('gallery').click();
if(location.hash==='#canvas'){
  startCanvas();
  addWidget('Clock',81,82);
}

