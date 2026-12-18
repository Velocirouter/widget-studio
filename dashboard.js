const sidebar=document.createElement('aside');
sidebar.innerHTML='<div id="tools"></div><div id="categories"></div>';
document.querySelector('main').prepend(sidebar);
const toolbar=document.createElement('div');
toolbar.id='history';
toolbar.innerHTML='<button id="undo" aria-label="Undo" title="Undo (Ctrl+Z)">↶</button><button id="redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)">↷</button>';
const bar=document.querySelector('.bar');
bar.lastElementChild.prepend(toolbar);
bar.lastElementChild.append($('save'),$('download'));
$('tools').append($('gallery'),$('library'),$('import'));
$('kind').parentElement.classList.add('kindField');
document.querySelector('#preview h2').id='currentName';
const categoryButtons=new Map();
const symbols=['☁','◷','◴','◔','▦','≋','◁','✳','▩','✦'];
for(const [index,name] of Object.keys(kinds).entries()){
  const button=document.createElement('button');
  const mark=document.createElement('span');
  mark.textContent=symbols[index];
  mark.setAttribute('aria-hidden','true');
  button.append(mark,name);
  button.onclick=()=>{
    if(value('kind')===name)return;
    $('kind').value=name;
    $('kind').dispatchEvent(new Event('input',{bubbles:true}));
  };
  categoryButtons.set(name,button);
  $('categories').append(button);
}
const presets={Deco:'#edbd6c',Marine:'#ff794e',Solar:'#d85a32'};
$('face').addEventListener('input',()=>{
  $('accent').value=presets[value('face')] || (value('face')==='Orbit'?'#52ebc2':'#ed6744');
});
const galleryHandler=$('gallery').onclick;
$('gallery').onclick=()=>{
  galleryHandler();
  const filters=document.createElement('div');
  filters.id='filters';
  const search=document.createElement('input');
  search.type='search';
  search.placeholder='Search templates';
  search.setAttribute('aria-label','Search templates');
  const empty=document.createElement('p');
  empty.textContent='No matching templates.';
  let group='All';
  const cards=Array.from($('cards').children);
  function filter(){
    for(const card of cards){
      const category=['Weather','Clock'].includes(card.dataset.group)?card.dataset.group:'Other';
      const text=card.textContent+' '+card.dataset.group;
      card.hidden=(group!=='All' && category!==group)||!text.toLowerCase().includes(search.value.trim().toLowerCase());
    }
    empty.hidden=cards.some(card=>!card.hidden);
    for(const button of filters.querySelectorAll('button'))button.setAttribute('aria-pressed',button.textContent===group);
  }
  for(const label of ['All','Weather','Clock','Other']){
    const button=document.createElement('button');
    button.textContent=label;
    button.onclick=()=>{group=label;filter()};
    filters.append(button);
  }
  search.oninput=filter;
  filters.append(search);
  $('cards').before(filters,empty);
  $('dialog').addEventListener('close',()=>{filters.remove();empty.remove()},{once:true});
  filter();
};
let stack=[],cursor=-1,applying=false,lastKey='',lastTime=0;
function snapshot(){
  return {fields:config(),photo:uploads.photo,logo:uploads.logo,lightness};
}
function toolbarState(){
  $('undo').disabled=cursor<1;
  $('redo').disabled=cursor>=stack.length-1;
  $('currentName').textContent=value('kind')==='Clock'?value('face')+' clock':value('kind');
  for(const [name,button] of categoryButtons)button.setAttribute('aria-pressed',name===value('kind'));
}
function remember(){
  if(applying)return;
  const state=snapshot(),old=stack[cursor];
  if(old && old.photo===state.photo && old.logo===state.logo && JSON.stringify(old.fields)===JSON.stringify(state.fields))return;
  const focus=document.activeElement;
  const key=drag?'drag':focus.matches('textarea,input[type=text],input:not([type]),input[type=range],input[type=number],input[type=color]')?focus.id:'';
  const now=Date.now();
  stack.splice(cursor+1);
  if(key && key===lastKey && now-lastTime<650 && cursor>0)stack[cursor]=state;
  else stack.push(state);
  if(stack.length>45)stack.shift();
  cursor=stack.length-1;
  lastKey=key;
  lastTime=now;
}
function step(delta){
  const state=stack[cursor+delta];
  if(!state)return;
  applying=true;
  cursor+=delta;
  lastKey='';
  cancelSearch();
  lookupVersion++;
  $('search').value='';
  $('result').textContent=$('report').textContent='';
  $('nearbyField').hidden=true;
  for(const el of controls){
    if(el.type==='checkbox')el.checked=state.fields[el.id];
    else el.value=state.fields[el.id];
  }
  previousKind=state.fields.kind;
  lightness=state.lightness;
  $('palette').replaceChildren();
  for(const id of ['photo','logo']){
    $(id).value='';
    $(id).setCustomValidity('');
    uploads[id]=state[id];
    if(uploads[id])analyze(id);
  }
  update();
  applying=false;
}
const renderStudio=update;
update=function(){
  renderStudio();
  remember();
  toolbarState();
};
$('undo').onclick=()=>step(-1);
$('redo').onclick=()=>step(1);
document.addEventListener('keydown',event=>{
  if($('dialog').open||event.target.matches('input,textarea')||!(event.ctrlKey||event.metaKey))return;
  const key=event.key.toLowerCase();
  if(key==='z'||key==='y'){
    event.preventDefault();
    step(key==='y'||event.shiftKey?1:-1);
  }
});
update();
if(location.hash==='#gallery')$('gallery').click();
