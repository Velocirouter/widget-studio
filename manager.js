(()=>{
const panel=document.createElement('dialog');
panel.id='manager';
panel.innerHTML=`
<style>
#manager{width:min(940px,96vw);background:#f5f8fc;padding:22px}
#manager header,#manager footer{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
#manager header h2{margin-right:auto}
#manager .workspace{display:grid;grid-template-columns:30% 1fr;gap:16px;margin:16px 0}
#manager section{margin:0;padding:18px;min-width:0}
#manager aside button{width:100%;margin-bottom:7px;text-align:left;overflow-wrap:anywhere}
#manager aside button[aria-current=true]{background:#e7f1ff;border-color:#2468cb;color:#174892}
#manager aside small{display:block}
#manager details{padding:12px;margin:12px 0}
#manager label{margin-top:10px}
#manager footer{margin-top:14px}
#manager [role=status]{font-weight:700;color:#124a76}
#manager [hidden]{display:none}
#manager .access{display:flex;align-items:end;gap:10px;flex-wrap:wrap}
#manager .access label{flex:1;min-width:160px}
#manager #listing{max-height:48vh;overflow:auto}
.bar{flex-wrap:wrap;height:auto;min-height:68px;gap:6px;padding:8px 0}
.bar .row{flex-wrap:wrap}
@media(max-width:680px){#manager .workspace{display:block}#manager #listing{max-height:145px}#manager{padding:12px}}
</style>
<header><h2>Live widgets</h2><button id="disconnect">Disconnect</button><button id="exitLive">Close</button></header>
<p id="account">Local drafts · Connect to publish to your displays.</p>
<details id="setup"><summary>Connect GitHub</summary>
<p>Create a separate <a href="https://github.com/new" target="_blank" rel="noopener">public repository</a> with a README and main as its default branch. Create a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">fine-grained token</a> restricted to that repository with Contents read and write. Use a short expiration. Keep your token private.</p>
<div class="access"><label>Repository<input id="repoName" placeholder="owner/sign-content" autocomplete="off"></label><label>GitHub token<input id="secret" type="password" autocomplete="off"></label><button id="connectLive">Connect</button></div>
<p>Only the repository name is remembered. Disconnect when finished. Published content and revision history are public. Never include patient or confidential information.</p></details>
<div class="workspace"><aside><button id="newLive" class="primary">+ New widget</button><button id="fromLive">+ From selected widget</button><input type="search" id="findLive" placeholder="Search widgets" aria-label="Search widgets"><p id="total"></p><div id="listing"></div></aside>
<section><header><h2 id="recordName">New widget</h2><button id="refreshLive">Refresh list</button></header>
<label>Widget type<select id="liveKind"></select></label>
<label>Widget ID<input id="liveID" maxlength="48" placeholder="lobby-menu"></label>
<label>Title<input id="liveTitle" maxlength="90"></label>
<label>Display content<textarea id="liveBody" rows="6" maxlength="5000"></textarea></label><p id="liveHelp"></p>
<label><input type="checkbox" id="livePause"> Pause changes on displays</label>
<p>Pausing keeps the last display on screen. Players keep checking for updates.</p>
<footer><button id="publishLive" class="primary">Publish updates</button><button id="draftLive">Save draft</button><button id="attachLive">Use in editor</button></footer>
<p id="liveNote" role="status"></p></section></div>`;
document.body.append(panel);
const el=id=>panel.querySelector('#'+id);
const note=s=>el('liveNote').textContent=s;
let session=null,items=[],current=null,busy=false,dirty=false;
const valid=id=>/^[a-zA-Z0-9_-]{1,48}$/.test(id);
const drafts=()=>{try{return JSON.parse(localStorage.getItem('studioLiveDrafts')||'[]')}catch{return []}};
const discard=()=>!dirty||confirm('Discard unsaved edits?');
const base='studio-live/';
const raw=id=>'https://raw.githubusercontent.com/'+session.repo+'/main/'+base+id+'.json';
for(const kind of Object.keys(demoKeys))el('liveKind').add(new Option(kind,kind));
function list(){
  const box=el('listing');box.replaceChildren();
  const q=el('findLive').value.toLowerCase();
  const rows=[...items,...drafts().map(d=>({...d,draft:true}))];
  el('total').textContent=items.length+' published · '+(rows.length-items.length)+' local drafts';
  for(const row of rows){
    if(!(row.id+' '+(row.title||'')).toLowerCase().includes(q))continue;
    const b=document.createElement('button'),sub=document.createElement('small');
    b.textContent=row.title||row.id;
    sub.textContent=(row.draft?'Draft':row.enabled===false?'Paused':'Published')+(row.title?' · '+row.id:'');
    b.setAttribute('aria-current',String(row.id===current?.id&&!!row.draft===!!current.draft));
    b.append(sub);box.append(b);
    b.onclick=()=>run(async()=>{
      if(!discard())return;
      if(row.draft){load(row);return}
      const file=await api('/contents/'+base+row.id+'.json?ref=main');
      const data=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(file.content),c=>c.charCodeAt(0))));
      if(data.id!==row.id||!supportsFeed(data.kind))throw Error('Unsupported widget file.');
      readContent(JSON.stringify({...data,enabled:true}),row.id,data.kind);
      Object.assign(row,{...data,sha:file.sha});load(row);
    });
  }
}
function load(row){
  current=row;dirty=false;note('');
  const locked=!!row.sha;
  el('recordName').textContent=locked?'Published widget':row.draft?'Local draft':'New widget';
  el('liveKind').value=row.kind;el('liveID').value=row.id;
  el('liveKind').disabled=el('liveID').disabled=locked;
  el('liveTitle').value=row.title;el('liveBody').value=row.content;
  el('livePause').checked=row.enabled===false;
  el('liveHelp').textContent=(boardTypes[row.kind]?.[2]||'Enter the text to display.')+' Use one line per entry.';
  el('attachLive').disabled=!locked||row.enabled===false;
  el('publishLive').disabled=!session;
  list();
}
function fresh(from){
  const c=config(),kind=from?c.kind:el('liveKind').value||'Welcome';
  const values=defaults[kind];
  load({kind,id:demoKeys[kind]+'-'+Date.now().toString(36),title:from?c.title:values[0],content:from?(kind==='Business hours'?c.schedule:c.message):values[1]||'Mon – Fri 8 AM – 5 PM',enabled:true});
}
function read(){
  const data={id:el('liveID').value.trim(),kind:el('liveKind').value,title:el('liveTitle').value.trim(),content:el('liveBody').value.trim(),enabled:!el('livePause').checked};
  if(!valid(data.id))throw Error('Use letters, numbers, hyphens or underscores for the ID.');
  readContent(JSON.stringify({...data,enabled:true}),data.id,data.kind);
  return data;
}
async function run(fn){
  if(busy)return;
  busy=true;panel.inert=true;note('Working…');
  try{await fn()}catch(e){note(e.message)}
  finally{busy=false;panel.inert=false}
}
async function api(path,body,auth=session){
  const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),18000);
  try{
    const res=await fetch('https://api.github.com/repos/'+auth.repo+path,{method:body?'PUT':'GET',headers:{Authorization:'Bearer '+auth.token,Accept:'application/vnd.github+json',...(body?{'Content-Type':'application/json'}:{})},cache:'no-store',redirect:'error',signal:ctl.signal,body:body?JSON.stringify(body):undefined});
    if(res.status===404&&path==='/contents/studio-live?ref=main')return [];
    if(!res.ok)throw Error(({409:'Another editor changed this widget. Reopen it before publishing.',422:'Check the widget ID for duplicates and verify the repository branch.',401:'Check your token and expiration.',403:'Check repository write access and GitHub rate limits.'})[res.status]||'GitHub returned '+res.status+'. Check your repository and token.');
    return res.json();
  }finally{clearTimeout(timeout)}
}
async function refresh(auth){
  const files=await api('/contents/studio-live?ref=main',null,auth);
  items=files.filter(f=>f.type==='file'&&f.name.endsWith('.json')&&valid(f.name.slice(0,-5))).map(f=>({id:f.name.slice(0,-5),sha:f.sha}));
}
function status(){
  el('account').textContent=session?'Connected · '+session.repo+' · Public content':'Local drafts · Connect to publish to your displays.';
  el('disconnect').hidden=el('refreshLive').hidden=!session;
  el('publishLive').disabled=!session;
  el('setup').open=!session;el('setup').hidden=!!session;list();
}
el('connectLive').onclick=()=>run(async()=>{
  if(session&&dirty&&!discard())return note('Connection unchanged.');
  const auth={repo:el('repoName').value.trim(),token:el('secret').value.trim()};
  el('secret').value='';
  if(!/^[\w-]+\/[\w.-]+$/.test(auth.repo)||!auth.token||auth.repo.toLowerCase()==='velocirouter/widget-studio')throw Error('Enter a separate content repository and token.');
  const info=await api('',null,auth);
  if(info.private||info.default_branch!=='main'||!info.permissions?.push)throw Error('Use a writable public repository with main as its default branch.');
  await refresh(auth);session=auth;
  if(current.sha)fresh(false);
  try{localStorage.setItem('studioLiveRepo',session.repo)}catch{}
  status();note('Connected. Select a widget or publish a new one.');
});
el('refreshLive').onclick=()=>run(async()=>{await refresh(session);list();note('List refreshed. Reopen a widget to load changes.')});
el('disconnect').onclick=()=>{if(!discard())return;session=null;items=[];el('secret').value='';fresh(false);status()};
el('publishLive').onclick=()=>run(async()=>{
  const data=read();
  const revision=current.sha||(current.draft&&current.repository===session.repo&&current.id===data.id?current.revision:undefined);
  if(!revision&&items.some(x=>x.id===data.id))throw Error('ID already exists. Open the published widget to edit it.');
  if(!revision&&!data.enabled)throw Error('Publish the first version before pausing.');
  if(!confirm('Publish '+data.id+' to the public repository '+session.repo+'? All linked displays will check this revision.'))return note('Publication cancelled.');
  const result=await api('/contents/'+base+data.id+'.json',{message:'Update display '+data.id,branch:'main',sha:revision,content:btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))))});
  const row={...data,sha:result.content.sha};
  items=[row,...items.filter(x=>x.id!==data.id)];
  try{localStorage.setItem('studioLiveDrafts',JSON.stringify(drafts().filter(x=>x.id!==data.id)))}catch{}
  load(row);note('Published. Allow for GitHub caching and the player check interval.');
});
el('draftLive').onclick=()=>run(async()=>{
  const data=read();
  if(current.sha){data.repository=session.repo;data.revision=current.sha}
  else if(current.draft&&current.id===data.id){data.repository=current.repository;data.revision=current.revision}
  localStorage.setItem('studioLiveDrafts',JSON.stringify([data,...drafts().filter(x=>x.id!==data.id)]));
  if(!current.sha)load({...data,draft:true});
  dirty=false;list();note('Saved on this browser only.');
});
el('attachLive').onclick=()=>{
  if(dirty)return note('Publish your changes before linking.');
  if(current.kind!==value('kind'))return note('Select '+current.kind+' in the editor before linking this widget.');
  $('remote').checked=true;$('source').value=raw(current.id);$('channel').value=current.id;
  $('title').value=current.title;$(current.kind==='Business hours'?'schedule':'message').value=current.content;
  $('sources').open=true;update();panel.close();$('feedback').textContent='Linked. Install the ZIP once, then publish edits from Live widgets.';
};
el('findLive').oninput=list;
el('liveKind').onchange=()=>fresh(false);
panel.querySelector('section').oninput=()=>{dirty=true;el('attachLive').disabled=true};
el('newLive').onclick=()=>{if(discard())fresh(false)};
el('fromLive').onclick=()=>{if(discard())fresh(true)};
el('exitLive').onclick=()=>{if(discard())panel.close()};
panel.oncancel=e=>{if(busy||!discard())e.preventDefault()};
panel.onclose=()=>{el('secret').value=''};
function open(from){
  try{el('repoName').value=session?.repo||localStorage.getItem('studioLiveRepo')||''}catch{}
  el('fromLive').disabled=!supportsFeed(value('kind'));
  el('findLive').value='';fresh(from);status();panel.showModal();
}
$('manage').onclick=()=>open(false);
$('createLive').onclick=()=>open(true);
})();
