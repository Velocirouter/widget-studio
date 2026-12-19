const boardTypes={
  'School calendar':['This week','MON 08 | Science fair | Gym\nWED 10 | Parent night | 6 PM\nFRI 12 | Field day | 9 AM','Date | Event | Time or location'],
  'Scoreboard':['Final • Basketball','Eagles | 74\nFalcons | 68','Team | Score. Enter two lines.'],
  'Financial ticker':['Market snapshot','ABC | 124.30 | +1.4%\nXYZ | 86.70 | −0.6%\nQRS | 42.10 | +0.8%','Symbol | Price | Change. Sample figures are illustrative.'],
  'Menu board':['The morning menu','Espresso | $3.00\nVanilla latte | $5.50\nCold brew | $4.25\nAlmond croissant | $4.50','Item | Price'],
  'Emergency notice':['Safety notice','DRILL • Sample announcement\nFollow staff instructions.','Enter the approved notice. Use a manually verified notice.'],
  'Social display':['Community updates','@ourteam | See you at Friday’s open house!\n@ourteam | Thank you to all our volunteers.','Account | Post. Rotates every 10 seconds.'],
  'Employee recognition':['In the spotlight','Jordan Lee | Community outreach | Thank you for making everyone feel welcome.','Name | Role | Recognition. Rotates every 10 seconds.'],
  'Room schedule':['Conference room A','09:00 | Team huddle | Operations\n11:30 | Planning | Marketing\n14:00 | Workshop | All staff','Time | Meeting | Organizer']
};
const kinds = {
  Weather: [], Clock: ['title','face','date','secondHand','military'],
  'Time & temperature':['secondHand','military'],
  Countdown:['title','target','message'], 'Business hours':['title','schedule'],
  'News ticker':['feed','message'], Announcement:['title','message'],
  Welcome:['title','message'], 'QR code':['title','url','message'],
  'Holiday & event':['title','message','target']
};
const defaults={
  Clock:['',''],Countdown:['Opening in','See you soon'],
  'Business hours':['Opening hours',''], 'News ticker':['','Welcome • Visit our website for the latest updates'],
  Announcement:['Team update','Staff meeting · Friday at 10 AM'],
  Welcome:['Welcome','Please check in at the front desk'],
  'QR code':['Scan to learn more',''], 'Holiday & event':['Community day','Join us for music and food']
};
for(const [key,[title,message]] of Object.entries(boardTypes)){
  kinds[key]=['title','message'];
  defaults[key]=[title,message];
}
for (const name in kinds) $('kind').add(new Option(name,name));
const value=id=>$(id).value;
const weather=()=>['Weather','Time & temperature'].includes(value('kind'));
const controls=[...form.querySelectorAll('input,select,textarea')].filter(el=>el.type!=='file' && !['nearby','search','sampleSky'].includes(el.id));
let live=false;
let lightness=.5;
let previousKind='';
function defaultDate(){
  const date=new Date(Date.now()+7*86400000);
  $('target').value=date.toISOString().slice(0,10)+'T12:00';
}
defaultDate();
const initial=config();
function visible(id,show){
  const el=$(id);
  const box=el.closest('label') || el;
  box.hidden=!show;
  for(const field of box.querySelectorAll('input,select,textarea')) field.disabled=!show;
}
function syncControls(){
  const kind=value('kind'), isWeather=weather(), photo=isWeather && templates[value('template')].includes('landscape.jpg');
  const branded=isWeather && value('template')==='Branded';
  if(previousKind!==kind){
    if(defaults[kind]) [$('title').value,$('message').value]=defaults[kind];
    previousKind=kind;
    if(!isWeather) cancelSearch();
  }
  const boardInfo=boardTypes[kind];
  syncFeed(kind); $('sampleSky').parentElement.hidden=!isWeather||live;
  $('messageLabel').textContent=boardInfo?'Display content':'Message';
  $('formatHelp').textContent=boardInfo?boardInfo[2]+' One entry per line.':'';
  $('message').rows=boardInfo?7:4;
  $('message').required=!!boardInfo;
  visible('template',isWeather);
  visible('weather',isWeather);
  visible('play',isWeather);
  visible('logoField',branded);
  visible('photoField',photo || !isWeather);
  visible('shade',isWeather && value('template')==='Photo + glass');
  visible('transparent',!isWeather);
  visible('accent',!!boardInfo || (kind==='Clock' && value('face')!=='Digital'));
  $('removePhoto').hidden=!uploads.photo || $('photoField').hidden;
  visible('radius',isWeather && !['Transparent','Clear photo','Depth blur'].includes(value('template')));
  for(const id of ['opacity','crop','vertical','blur','contrast']) visible(id,photo || !isWeather);
  for(const input of $('content').querySelectorAll('input,select,textarea')) visible(input.id,kinds[kind].includes(input.id));
  visible('dimensions',value('size')==='Custom');
  $('palette').hidden=!branded;
  $('live').hidden=!isWeather;
  $('live').textContent=live?'Use sample weather':'Use live weather';
  $('toggle').hidden=live || kind!=='Weather' || !$('forecast').checked;
  $('mode').textContent=isWeather?(live?'Live NWS':'Sample weather'):'Preview';
  const mb=30*(1440/Number(value('obs'))*1096+24/Number(value('hours'))*4995+999)/1e6;
  $('usage').textContent=Number.isFinite(mb)?'≈ '+mb.toFixed(1)+' MB / 30 days of compressed weather data, based on KHOP samples. Network overhead varies.':'';
  resize();
}
function resize(){
  const [w,h]=value('size')==='Custom'?[+value('width')||1920,+value('height')||1080]:value('size').split(' × ').map(Number);
  const stage=$('stage');
  const ratio=w/h;
  stage.style.width='min(100%, '+Math.round(60*ratio)+'vh)';
  stage.style.aspectRatio=w+'/'+h;
  const scale=Math.min(stage.clientWidth/w,stage.clientHeight/h);
  Object.assign($('screen').style,{width:w+'px',height:h+'px',transform:'translate(-50%,-50%) scale('+scale+')'});
}
new ResizeObserver(resize).observe($('stage'));
$('full').onclick=()=> $('stage').requestFullscreen();
$('removePhoto').onclick=()=>{
  $('photo').value='';
  $('photo').dispatchEvent(new Event('change'));
};
$('logo').addEventListener('change',()=> $('palette').replaceChildren());
$('center').onclick=()=>{ $('x').value=$('y').value=0; update(); };
$('live').onclick=()=>{live=!live;update()};
let drag;
$('stage').onpointerdown=e=>{
  if(layers.length || !e.isPrimary || e.button!==0)return;
  e.preventDefault();
  $('stage').setPointerCapture(e.pointerId);
  drag=[e.clientX,e.clientY,+value('x'),+value('y'),e.pointerId];
};
$('stage').onpointermove=e=>{
  if(!drag||drag[4]!==e.pointerId)return;
  $('x').value=drag[2]+100*(e.clientX-drag[0])/$('stage').clientWidth;
  $('y').value=drag[3]+100*(e.clientY-drag[1])/$('stage').clientHeight;
  update();
};
$('stage').onpointerup=$('stage').onpointercancel=$('stage').onlostpointercapture=e=>{if(drag&&drag[4]===e.pointerId)drag=null};window.addEventListener('blur',()=>{drag=null});
function config(){
  return Object.fromEntries(controls.map(el=>[el.id,el.type==='checkbox'?el.checked:el.value]));
}
function eventTime(target,zone){
  if(!target)return 0;
  const targetUTC=Date.parse(target+'Z');
  const formatter=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  let time=targetUTC;
  for(let i=0;i<3;i++){
    const local=formatter.format(time).replace(' ','T');
    if(local===target)return time;
    time+=targetUTC-Date.parse(local+'Z');
  }
  return null;
}
function build(preview){
  const c=projectSettings();
  const isWeather=weather();
  if(boardTypes[c.kind] && !preview && !c.message.trim())throw Error('Enter display content for '+c.kind);
  const result=isWeather?weatherBuild(preview):{'Manrope.ttf':files['Manrope.ttf'],'Manrope-LICENSE.txt':files['Manrope-LICENSE.txt']};
  let html=isWeather?(preview?result:fflate.strFromU8(result['index.html'])):'';
  let css='';
  const photo=uploads.photo;
  if(!isWeather){
    const fontPath=preview?'data:font/ttf;base64,'+assets['Manrope.ttf']:'./Manrope.ttf';
    let background='';
    if(photo && !c.transparent){
      background='<div class="photo"></div>';
      css+='.photo{position:fixed;inset:0;background:url("'+(preview?photo.url:photo.name)+'") center/cover no-repeat}';
      result[photo.name]=photo.bytes;
    }
    html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeText(c.kind)}</title><style>
    @font-face{font-family:Manrope;src:url('${fontPath}');font-weight:200 800}
    body{margin:0;background:${c.transparent?'transparent':c.back};color:${c.color};font:600 4.5vmin/1.35 Manrope,sans-serif}
    main{position:relative;box-sizing:border-box;padding:3vmin;min-height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:2vmin;text-align:center;white-space:pre-line;overflow-wrap:anywhere}
    main>*{max-width:100%} h1{margin:0;font-size:7vmin;line-height:1.15}
    svg{display:block;width:62vmin;height:62vmin}
    .digits{font-size:11vmin;font-variant-numeric:tabular-nums}
    .ticker{position:absolute;white-space:pre;max-width:none;left:100%;animation:scroll 24s linear infinite}
    @keyframes scroll{to{transform:translateX(calc(-100% - 100vw))}}
    </style></head><body>${background}<main></main></body></html>`;
  }
  if(c.kind==='QR code'){
    try {
      const code=qrcode(0,'M');
      code.addData(new URL(c.url).href);
      code.make();
      c.qr=code.createSvgTag(5,20);
    } catch {if(!preview)throw Error('Enter a valid website URL.');}
  }
  c.end=eventTime(c.target,c.zone);
  if(c.end===null && !preview && kinds[c.kind].includes('target')) throw Error('Choose a valid local time for this date.');
  c.sample=preview;
  if(isWeather){
    if(c.unit==='°C'){
      html=html.replace('function format(value, suffix) {',`function format(value, suffix) {
        if (suffix==='°F' && Number.isFinite(value)) return Math.round((value-32)/1.8)+'°C';`)
        .replace("'72°F'","'22°C'").replace("'73°F'","'23°C'").replace("'58°F / 76°F'","'14°C / 24°C'");
    }
    const hidden=['showFeels','showHumidity','showRain'].map((key,i)=>c[key]?'':'dl>div:nth-child('+(i+2)+'){display:none}').filter(Boolean);
    css+=hidden.join('')+'dl{grid-template-columns:repeat('+(4-hidden.length)+',minmax(0,1fr))}';
    if(!c.forecast)css+='#week,#outlook{display:none}main.expanded::before{height:35vmin}';
    if(c.transition==='Fade')css+='#week,#outlook{transform:none}';
    if(c.transition==='Instant')css+='#week,#outlook,main::before{transition:none}';
    if(c.kind==='Time & temperature')css+='dl,#week,#outlook,#condition{display:none} main.expanded::before{height:35vmin}';
    if(c.clock||c.kind==='Time & temperature')css+='.time{font-size:3.6vmin;font-weight:700;margin-bottom:1vmin} main::before{height:41vmin} main.expanded::before{height:66vmin}';
    if(c.template==='Branded')css+='.clinic{color:'+c.color+'}';
  }
  const darkness=c.contrast?Math.min(.65,.16+(photo?lightness:.5)*.48):0;
  css+=`
    body{overflow:hidden;font-family:${c.font},sans-serif}
    main{transform:translate(${Number(c.x)}vw,${Number(c.y)}vh) scale(${Number(c.scale)/100});transform-origin:center}
    main::before,header,dl,#outlook,.clinic{border-radius:${Number(c.radius)}vmin}
    ${c.template==='Photo + glass' && isWeather && c.kind==='Weather' && c.forecast?'main.expanded::before{height:'+(c.clock?71:65)+'vmin}':''}
    ${c.weight?'main,main *{font-weight:'+Number(c.weight)+'!important}':''}
    html,.photo,.photo::before,.photo::after{background-position:${Number(c.crop)}% ${Number(c.vertical)}%!important}
    .photo{opacity:${Number(c.opacity)/100};filter:blur(${Number(c.blur)}px)}
    @media(max-aspect-ratio:1/1){dd{font-size:3vmin}#week{font-size:2.7vmin}#place{font-size:5vmin}}
  `;
  if(isWeather && c.template==='Photo + glass'){
    html=html.replace("html { min-height: 100%; background: #18344c url(", ".photo { position:fixed; inset:0; background: #18344c url(")
      .replace('<body>','<body><div class="photo"></div>');
    css+='body{background:'+c.back+'}';
  }
  if(isWeather && ['Clear photo','Depth blur'].includes(c.template))css+='body{background:'+c.back+'}';
  if(c.contrast && (html.includes('class="photo"'))){
    css+='body::after{content:"";position:fixed;inset:0;background:rgba(0,10,24,'+darkness+')}main{position:relative;z-index:1;text-shadow:0 .2vmin .65vmin #031323}';
  }
  const literal=JSON.stringify(c).replaceAll('<','\\u003c');
  let script='('+display.toString()+')('+literal+');';
  if(c.remote && !preview){
    validateSource(c);
    script=[readContent,getContent,connectContent,display].map(fn=>fn.toString()).join('\n')+'\nconnectContent('+literal+',display);';
  }
  html=html.replace('</style>',()=>css+'</style>').replace('</body>',()=>'<script>'+script+'</script></body>');
  html=decorate(html,c,preview,result);
  if(preview)return html;
  result['index.html']=fflate.strToU8(html);
  return result;
}
function projectSettings(){
  const c=config();
  if(!supportsFeed(c.kind) || !c.remote){
    c.remote=false;
    c.source='';
    c.channel='welcome';
  }
  for(const id of ['feed','message','title','schedule','url','target']){
    if(!kinds[c.kind].includes(id))c[id]=initial[id];
  }
  if(!weather()){
    for(const id of ['lat','lon','station','place'])c[id]=initial[id];
  }
  if(!weather() || c.template!=='Branded')c.organization='';
  return c;
}
function singlePackage(){
  const bundle=build(false);
  const settings=projectSettings();
  const images={};
  for(const id of ['photo','logo']){
    if(uploads[id] && bundle[uploads[id].name]) images[id]=uploads[id].name;
  }
  bundle['widget.json']=fflate.strToU8(JSON.stringify({version:1,settings,images}));
  return bundle;
}
// Read known Weather Studio constants as data. Never execute imported HTML.
function legacyProject(parts){
  const html=fflate.strFromU8(parts['index.html'] || new Uint8Array());
  if(!html.includes('function refreshObservation()') || !html.includes('function renderForecast()'))
    throw Error('Choose a Weather Studio or Widget Studio ZIP.');
  const settings={...initial};
  for(const [key,id] of Object.entries({place:'place',station:'station',coordinates:'coords',timeZone:'zone'})){
    const raw=html.match(new RegExp('const '+key+' = (.+?);\\r?\\n'))?.[1];
    if(!raw)throw Error('Missing '+key);
    settings[id]=raw.startsWith('"')?JSON.parse(raw):raw.slice(1,-1);
  }
  [settings.lat,settings.lon]=settings.coords.split(',');
  delete settings.coords;
  if(html.includes('class="clinic"'))settings.template='Branded';
  else if(html.includes('main.expanded::before'))settings.template='Photo + glass';
  else if(html.includes('class="photo"'))settings.template=html.includes('mask-image')?'Depth blur':'Clear photo';
  else settings.template=html.includes('id="outlook"')?'Slate blue':'Transparent';
  settings.color=html.match(/#temp \{ color: (#[a-fA-F0-9]{6});/)?.[1] || (settings.template==='Branded'?'#0059b8':'#ffffff');
  settings.opacity=['Depth blur','Clear photo'].includes(settings.template)?'62':'100';
  const label=html.match(/<div class="clinic">.*?<span>(.*?)<\/span>/)?.[1];
  if(label)settings.organization=label.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
  for(const [key,id,unit] of [['observationInterval','obs',60000],['forecastInterval','hours',3600000]]){
    const ms=html.match(new RegExp('const '+key+' = ([0-9]+);'))?.[1];
    if(ms)settings[id]=String(Number(ms)/unit);
  }
  const seconds=html.match(/\}, (\d+)\);\s*<\/script>/)?.[1];
  if(seconds)settings.seconds=String(Number(seconds)/1000);
  const opacity=html.match(/background: rgba\(16, 30, 49, ([\d.]+)\)/)?.[1];
  if(opacity)settings.shade=String(Math.round(Number(opacity)*100));
  const images={};
  for(const name of Object.keys(parts)){
    if(/^(logo|photo)\./.test(name))images[name.split('.')[0]]=name;
  }
  return {settings,images,version:1};
}
async function decodeWidget(bytes){
  let total=0;
  const parts=fflate.unzipSync(bytes,{filter:entry=>{
    if(!/^(index\.html|widget\.json|(logo|photo)\.(png|jpg))$/.test(entry.name))return false;
    total+=entry.originalSize;
    if(total>25000000 || entry.originalSize>12000000)throw Error('Oversized file');
    return true;
  }});
  const {settings,images,version}=parts['widget.json']?JSON.parse(fflate.strFromU8(parts['widget.json'])):legacyProject(parts);
  if(version!==1 || !settings || !images)throw Error('Unsupported project.');
  const next={};
  for(const id of ['remote','source','frequency','channel'])if(settings[id]===undefined)settings[id]=initial[id];
  if(settings.animated===undefined)settings.animated=false;
  for(const el of controls){
    const raw=settings[el.id];
    const check=el.cloneNode(true);
    check.disabled=false;
    if(el.type==='checkbox'){
      if(typeof raw!=='boolean')throw Error('Invalid switch.');
    } else {
      check.value=raw;
      if(typeof raw!=='string'||check.value!==raw||raw.length>5000)throw Error('Invalid '+el.id);
    }
  }
  for(const id of ['photo','logo']){
    const name=images[id];
    if(!name)continue;
    if(![id+'.jpg',id+'.png'].includes(name)||!parts[name])throw Error('Missing image.');
    const blob=new Blob([parts[name]],{type:name.endsWith('.png')?'image/png':'image/jpeg'});
    const url=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=reject;
      reader.readAsDataURL(blob);
    });
    const image=new Image();
    image.src=url;
    await image.decode();
    next[id]={url,bytes:parts[name],name};
  }
  return {fields:settings,...next,lightness:.5};
}
$('import').onclick=()=>$('archive').click();
$('archive').onchange=async()=>{
  const file=$('archive').files[0];
  if(!file)return;
  try{
    if(file.size>96000000)throw Error('ZIP exceeds 96 MB.');
    await restore(new Uint8Array(await file.arrayBuffer()));
    $('status').textContent='Design loaded.';
  }catch(e){$('status').textContent=e.message}
  $('archive').value='';
};
function storage(method,...args){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('widget-studio',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('designs');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction('designs','readwrite');
      const store=tx.objectStore('designs');
      const operation=store[method](...args);
      tx.oncomplete=()=>{db.close();resolve(operation.result)};
      tx.onabort=()=>reject(tx.error);
    };
  });
}
$('save').onclick=async()=>{
  if($('download').disabled || !form.reportValidity())return;
  const name=prompt('Save on this browser as',value('place')+' · '+value('kind'));
  if(!name?.trim())return;
  try{
    if(await storage('count',name) && !confirm('Replace the saved design?'))return;
    await storage('put',fflate.zipSync(packageDesign(),{level:0}),name);
    $('status').textContent='Saved on this browser.';
  }catch(e){$('status').textContent='Could not save. '+e.message}
};
function modal(title){
  $('heading').textContent=title;
  $('cards').replaceChildren();
  $('dialog').showModal();
}
$('close').onclick=()=>$('dialog').close();
$('dialog').onclose=()=>$('cards').replaceChildren();
$('library').onclick=async()=>{
  modal('Saved designs');
  try{
    const names=await storage('getAllKeys');
    if(!names.length)$('cards').textContent='Use Save design to keep a widget and its site settings in this browser.';
    for(const name of names){
      const button=document.createElement('button');
      button.textContent=name;
      button.onclick=async()=>{
        try{await restore(await storage('get',name));$('dialog').close()}
        catch(e){button.textContent=e.message}
      };
      $('cards').append(button);
    }
  }catch{$('cards').textContent='Browser storage unavailable. Use ZIP import instead.'}
};
function selectDesign(kind,template,face){
  $('kind').value=kind;
  $('template').value=template || 'Photo + glass';
  $('face').value=face || 'Station';
  $('face').dispatchEvent(new Event('input'));
  $('opacity').value=['Clear photo','Depth blur'].includes(template)?62:100;
  $('transparent').checked=false;
  configure();
  update();
}
$('gallery').onclick=()=>{
  modal('Template gallery');
  const saved=config(), oldLive=live;
  live=false;
  const choices=[
    ...Object.keys(templates).map(name=>['Weather',name]),
    ...Array.from($('face').options,o=>['Clock',null,o.value]),
    ...Object.keys(kinds).slice(2).map(name=>[name])
  ];
  for(const [kind,template,face] of choices){
    $('kind').value=kind;
    $('template').value=template||'Photo + glass';
    $('face').value=face||'Station';
    $('face').dispatchEvent(new Event('input'));
    $('color').value=template==='Branded'?'#0059b8':'#ffffff';
    if(defaults[kind])[$('title').value,$('message').value]=defaults[kind];
    const button=document.createElement('button');
    const frame=document.createElement('iframe');
    frame.sandbox='allow-scripts';
    frame.tabIndex=-1;
    button.dataset.group=kind; frame.title=template||face||kind;
    frame.srcdoc=build(true);
    button.append(frame,face?face+' clock':template||kind);
    button.onclick=()=>{$('dialog').close();selectDesign(kind,template,face)};
    $('cards').append(button);
  }
  for(const el of controls)if(el.type!=='checkbox')el.value=saved[el.id];
  live=oldLive;
};
async function analyze(id){
  const source=uploads[id];
  if(!source)return;
  const img=new Image();
  img.src=source.url;
  await img.decode();
  if(uploads[id]!==source)return;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(img,0,0,64,64);
  const pixels=ctx.getImageData(0,0,64,64).data;
  const colors=new Map();
  let sum=0;
  for(let i=0;i<pixels.length;i+=4){
    const [r,g,b,a]=pixels.slice(i,i+4);
    sum+=.2126*r+.7152*g+.0722*b;
    if(a<200||Math.min(r,g,b)>230)continue;
    const key=[r,g,b].map(n=>n>>5).join('');
    if(!colors.has(key))colors.set(key,{count:0,hex:'#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('')});
    colors.get(key).count++;
  }
  if(id==='photo'){lightness=sum/(4096*255);update();return}
  $('palette').replaceChildren();
  const picks=[...colors.values()].sort((a,b)=>b.count-a.count).slice(0,5);
  for(const {hex} of picks){
    const button=document.createElement('button');
    button.type='button';
    button.title='Apply '+hex;
    button.style.background=hex;
    button.onclick=()=>{$('color').value=hex;update()};
    $('palette').append(button);
  }
}
$('health').onclick=async()=>{
  const version=lookupVersion;
  $('report').textContent='Checking recent observations…';
  try{
    const point=await request('https://api.weather.gov/points/'+coordinates());
    const stations=await request(point.properties.observationStations);
    const nearby=new Map();
    for(const feature of stations.features){
      if(!feature.geometry?.coordinates)continue;
      const [lon,lat]=feature.geometry.coordinates;
      const miles=69*Math.hypot(lat-Number(value('lat')),(lon-Number(value('lon')))*Math.cos(lat*Math.PI/180));
      nearby.set(feature.properties.stationIdentifier,miles);
    }
    const closest=[...nearby.keys()].sort((a,b)=>nearby.get(a)-nearby.get(b)).slice(0,5);
    const ids=[...new Set([value('station').toUpperCase(),...closest])];
    const rows=await Promise.all(ids.map(async id=>{
      try{
        const data=(await request('https://api.weather.gov/stations/'+id+'/observations/latest')).properties;
        const minutes=Math.round((Date.now()-Date.parse(data.timestamp))/60000);
        if(Number.isFinite(data.temperature.value)&&minutes>=-5)return {id,minutes:Math.max(0,minutes)};
      }catch{}
      return {id,minutes:Infinity};
    }));
    if(version!==lookupVersion)return;
    $('report').replaceChildren();
    for(const r of rows){
      const line=document.createElement('div');
      const distance=nearby.has(r.id)?' · '+Math.round(nearby.get(r.id))+' mi':'';
      line.textContent=r.id+distance+' · '+(isFinite(r.minutes)?r.minutes+' min ago':'unavailable');
      $('report').append(line);
    }
    const best=rows.find(r=>nearby.get(r.id)<=35 && r.minutes<90);
    if(rows[0].minutes>=90 && best){
      const button=document.createElement('button');
      button.type='button';
      button.textContent='Use fresher station '+best.id;
      button.onclick=()=>{$('station').value=best.id;$('station').dispatchEvent(new Event('input',{bubbles:true}))};
      $('report').append(button);
    }
  }catch{if(version===lookupVersion)$('report').textContent='Station check unavailable.'}
};
form.addEventListener('reset',()=>{
  live=false;
  previousKind='';
  $('palette').replaceChildren();
  $('report').textContent='';
  setTimeout(defaultDate,0);
});

