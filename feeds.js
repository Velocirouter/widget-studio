// Used in both Studio and the standalone BrightSign page.
function readContent(text, key, kind) {
  text = text.replace(/^\uFEFF/, '').trim();
  if (!text || text.length > 100000 || /^</.test(text)) throw Error('Expected a small CSV or JSON file.');
  let records;
  if (/^[\[{]/.test(text)) {
    const data = JSON.parse(text);
    records = Array.isArray(data) ? data : [data];
  } else {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i=0; i<=text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i+1] === '"') {field += '"'; i++}
        else quoted = !quoted;
      } else if (!quoted && (ch === ',' || ch === '\n' || i === text.length)) {
        row.push(field.trim());
        field = '';
        if (ch !== ',') {
          rows.push(row);
          row = [];
        }
      } else if (ch !== '\r') field += ch;
    }
    if (quoted) throw Error('Unclosed CSV quotation mark.');
    const headers = rows.shift().map(cell=>cell.toLowerCase());
    if (!headers.includes('id') || !headers.includes('content')) throw Error('Include id, title and content columns.');
    records = rows.map(cells => ({
      id:cells[headers.indexOf('id')],
      enabled:cells[headers.indexOf('enabled')],
      title:cells[headers.indexOf('title')],
      content:cells[headers.indexOf('content')]
    }));
  }
  const matches = records.filter(row=>row && row.id===key);
  if (!matches.length) throw Error('No rows found for this widget ID.');
  const flag=String(matches[0].enabled??'').trim().toLowerCase();
  if(['off','false','0','paused'].includes(flag))return {paused:true};
  if(!['','on','true','1'].includes(flag))throw Error('Use on or off in the enabled column.');
  if (matches.some(row=>typeof row.content!=='string' || !row.content.trim())) throw Error('Each row needs content.');
  const message = matches.map(row=>row.content.trim()).join('\n');
  const title = matches[0].title;
  if ((title!=null && (typeof title!=='string' || title.length>90)) || message.length>5000) throw Error('Shorten this feed entry.');
  const rows = message.split(/\r?\n/);
  const columns = {'Menu board':2,Scoreboard:2,'School calendar':2,'Room schedule':2,'Social display':2,'Employee recognition':2,'Financial ticker':3};
  if (kind==='Scoreboard' && rows.length!==2) throw Error('Provide exactly two team rows.');
  if (columns[kind] && rows.some(row=>{
    const cells=row.split('|');
    return cells.length<columns[kind] || cells.slice(0,columns[kind]).some(cell=>!cell.trim());
  })) throw Error('Check the column format shown below the content field.');
  return {title:title || '',message};
}
async function getContent(url){
  const endpoint=new URL(url);
  if(endpoint.protocol!=='https:' || endpoint.username || endpoint.password)throw Error('Use a public HTTPS link.');
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch(endpoint.href,{credentials:'omit',cache:'no-cache',signal:controller.signal,referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('Feed HTTP '+response.status);
    if(Number(response.headers.get('content-length'))>100000)throw Error('Feed exceeds 100 KB.');
    const text=await response.text();
    if(new TextEncoder().encode(text).length>100000)throw Error('Feed exceeds 100 KB.');
    return text;
  }finally{clearTimeout(timeout)}
}
function connectContent(config, render){
  const root=document.querySelector('main');
  const key='studio:content:1:'+config.source+':'+config.channel+':'+config.kind;
  const interval=Number(config.frequency)*60000;
  let last='',dispose;
  function paint(entry){
    if(entry?.paused)return;
    const signature=JSON.stringify(entry);
    if(last===signature)return;
    if(dispose)dispose();
    root.replaceChildren();
    const next={...config};
    if(entry){
      next.title=entry.title || config.title;
      next.message=next.schedule=entry.message;
    }
    dispose=render(next);
    last=signature;
  }
  let saved;
  try{
    const cached=JSON.parse(localStorage.getItem(key));
    if(cached && cached.time<=Date.now() && Date.now()-cached.time<86400000){
      paint(readContent(cached.text,config.channel,config.kind));
      saved=cached;
    }
  }catch{}
  if(!saved)paint(null);
  async function poll(){
    try{
      const text=await getContent(config.source);
      const entry=readContent(text,config.channel,config.kind);
      if(entry.paused)return;
      paint(entry);
      try{localStorage.setItem(key,JSON.stringify({text,time:Date.now()}))}catch{}
    }catch(error){console.warn('Using last available display content',error.message)}
    finally{setTimeout(poll,interval)}
  }
  if(saved)setTimeout(poll,Math.max(0,interval-(Date.now()-saved.time)));
  else poll();
}
const demoKeys={
  'School calendar':'school',Scoreboard:'scores','Financial ticker':'markets','Menu board':'menu',
  'Social display':'social','Employee recognition':'recognition','Room schedule':'room',
  'Business hours':'hours',Welcome:'welcome',Announcement:'news','Emergency notice':'notice'
};
function supportsFeed(kind){return Object.hasOwn(demoKeys,kind)}
function validateSource(c){
  let url;
  try{url=new URL(c.source)}catch{}
  if(!url||url.protocol!=='https:'||url.username||url.password||!/^[-a-zA-Z0-9_]{1,48}$/.test(c.channel)||!['5','15','30','60','360'].includes(c.frequency))
    throw Error('Check the HTTPS feed URL, widget ID and interval for '+c.kind+'.');
}
let lastFeed='',testVersion=0;
function syncFeed(kind){
  const enabled=supportsFeed(kind);
  visible('sources',enabled);
  visible('connection',enabled && $('remote').checked);
  const signature=JSON.stringify([kind,value('source'),value('channel'),value('frequency'),$('remote').checked]);
  if(lastFeed!==signature){
    testVersion++;
    lastFeed=signature;
    $('feedback').textContent='';
  }
}
$('example').onclick=()=>{
  $('source').value='https://velocirouter.github.io/widget-studio/demo.csv';
  $('channel').value=demoKeys[value('kind')];
  update();
  $('testSource').click();
};
$('testSource').onclick=async()=>{
  const version=++testVersion;
  const c=config();
  $('feedback').textContent='Checking feed…';
  try{
    validateSource(c);
    const text=await getContent(c.source);
    const entry=readContent(text,c.channel,c.kind);
    if(version!==testVersion)return;
    const bytes=new TextEncoder().encode(text).length;
    const requests=43200/Number(c.frequency);
    if(entry.paused){
      $('feedback').textContent='Paused in the feed. Players retain the last good content and keep checking for resume.';
      return;
    }
    $('title').value=entry.title || c.title;
    $(c.kind==='Business hours'?'schedule':'message').value=entry.message;
    update();
    $('feedback').textContent='Loaded '+bytes+' bytes. '+requests.toLocaleString()+' checks per 30 days. About '+(bytes*requests/1e6).toFixed(2)+' MB per widget if every check downloads the full file, before compression and network overhead.';
  }catch(error){
    if(version===testVersion)$('feedback').textContent=error.message+' Check public access, CSV format and cross-origin permissions.';
  }
};
$('starter').onclick=()=>{
  const c=config();
  const quote=s=>'"'+String(s).replaceAll('"','""')+'"';
  const lines=(c.kind==='Business hours'?c.schedule:c.message).split(/\r?\n/).filter(Boolean);
  const rows=lines.map((line,i)=>[c.channel,i?'':c.title,line,'on'].map(quote).join(','));
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob(['id,title,content,enabled\r\n'+rows.join('\r\n')],{type:'text/csv'}));
  link.download='widget-content.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
};
