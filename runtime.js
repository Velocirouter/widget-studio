// This function is embedded in each standalone display.
function display(config) {
  const root = document.querySelector('main');
  function add(tag, text, parent = root) {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.appendChild(element);
    return element;
  }
  const zone = {timeZone: config.zone};
  const dateFormat = new Intl.DateTimeFormat('en-US',{...zone,weekday:'long',month:'long',day:'numeric'});
  const timeFormat = new Intl.DateTimeFormat('en-US',{...zone,hour:'numeric',minute:'2-digit',
    second:config.secondHand?'2-digit':undefined,hour12:!config.military});
  function everySecond(callback) {
    callback();
    setInterval(callback,1000);
  }
  if (config.kind === 'Weather' || config.kind === 'Time & temperature') {
    if (config.clock || config.kind === 'Time & temperature') {
      const clock = document.createElement('div');
      clock.className = 'time';
      root.prepend(clock);
      everySecond(() => {
        clock.textContent = timeFormat.format(Date.now())+'   ·   '+dateFormat.format(Date.now());
      });
    }
    return;
  }
  if (config.kind === 'News ticker') {
    const strip = add('div',config.message || 'Loading headlines…');
    strip.className = 'ticker';
    async function refresh() {
      try {
        const response = await fetch(config.feed);
        if (!response.ok) throw Error();
        const xml = new DOMParser().parseFromString(await response.text(),'application/xml');
        const headlines = Array.from(xml.querySelectorAll('item > title, entry > title')).slice(0,12).map(node=>node.textContent.trim());
        if (!headlines.length) throw Error();
        strip.textContent = headlines.join('     •     ');
        strip.style.animationDuration = Math.max(20,strip.textContent.length/12)+'s';
      } catch {
        if (!config.message && strip.textContent === 'Loading headlines…') strip.textContent='Feed unavailable';
      }
    }
    if (!config.sample) {
      refresh();
      setInterval(refresh,900000);
    }
    return;
  }
  const boardKinds=['School calendar','Scoreboard','Financial ticker','Menu board','Emergency notice','Social display','Employee recognition','Room schedule'];
  if(boardKinds.includes(config.kind)){
    const rows=config.message.split('\n').filter(line=>line.trim()).map(line=>line.split('|').map(cell=>cell.trim()));
    const accent=config.accent;
    if(!document.getElementById('boardStyle'))add('style',`
      .panel{width:88%;max-width:150vmin;text-align:left}
      .panel h1{margin:0 0 4vmin;border-left:1vmin solid ${accent};padding-left:2.5vmin}
      .entry{display:flex;align-items:center;justify-content:space-between;gap:3vmin;padding:2vmin 0;border-bottom:1px solid #ffffff40}
      .entry strong{color:${accent};min-width:16%;font-variant-numeric:tabular-nums}
      .entry span{flex:1}
      .entry small{text-align:right;font-size:.8em}
      .score{display:flex;justify-content:center;text-align:center}
      .score section{flex:1;padding:3vmin;border-top:1vmin solid ${accent};background:#879aba25}
      .score section+section{border-left:1px solid #98abc2}
      .score b{display:block;font-size:21vmin;font-variant-numeric:tabular-nums}
      .feature{background:#869abb20;padding:5vmin;border-radius:2vmin}
      .feature strong{display:block;color:${accent};font-size:6vmin}
      .feature p{margin:2vmin 0 0}
      .notice{border:1vmin solid ${accent};padding:5vmin;text-align:center}
      .notice h1{border:0;padding:0;color:${accent};font-size:8vmin}
      .market{font-variant-numeric:tabular-nums;font-size:6vmin;top:48%}
      .market strong{color:${accent}}
    `,document.head).id='boardStyle';
    const panel=add('div','');
    panel.className='panel';
    if(config.title)add('h1',config.title,panel);
    if(config.kind==='Emergency notice'){
      panel.classList.add('notice');
      add('div',config.message,panel);
      return;
    }
    if(!rows.length)return;
    if(config.kind==='Financial ticker'){
      panel.style.marginBottom='20vmin';
      const tape=add('div','');
      tape.className='ticker market';
      for(const [symbol,price,change] of rows){
        add('strong',symbol+'   ',tape);
        add('span',[price,change].filter(Boolean).join('   ')+'        ',tape);
      }
      tape.style.animationDelay='-4s';
      tape.style.animationDuration=Math.max(18,tape.textContent.length/6)+'s';
      return;
    }
    const capacity=config.kind==='Scoreboard'?2:['Social display','Employee recognition'].includes(config.kind)?1:5;
    const content=add('div','',panel);
    let offset=0;
    function page(){
      content.replaceChildren();
      for(const [first,second,third] of rows.slice(offset,offset+capacity)){
        if(capacity===2){
          content.className='score';
          const team=add('section',first,content);
          add('b',second||'0',team);
        }else if(capacity===1){
          content.className='feature';
          add('strong',first,content);
          if(second)add('p',second,content);
          if(third)add('p',third,content);
        }else{
          const line=add('div','',content);
          line.className='entry';
          if(config.kind==='Menu board'){
            add('span',first,line);
            add('strong',second||'',line);
          }else{
            add('strong',first,line);
            add('span',second||'',line);
            add('small',third||'',line);
          }
        }
      }
      offset=offset+capacity>=rows.length?0:offset+capacity;
    }
    page();
    if(rows.length>capacity){
      const rotation=setInterval(page,10000);
      return ()=>clearInterval(rotation);
    }
    return;
  }
  if (config.title) add('h1',config.title);
  if (config.kind === 'Clock') {
    const face = config.face;
    if (face === 'Digital') {
      const digits = add('div','');
      digits.className='digits';
      everySecond(()=>digits.textContent=timeFormat.format(Date.now()));
    } else {
      const dark = ['Midnight','Orbit','Deco','Marine'].includes(face);
      const ink = face==='Deco' ? '#f6d79b' : dark ? '#e5f4ff' : '#192e45';
      const accent = config.accent;
      const dial = document.createElementNS('http://www.w3.org/2000/svg','svg');
      dial.setAttribute('viewBox','-110 -110 220 220');
      root.appendChild(dial);
      function draw(tag, attrs) {
        const part = document.createElementNS(dial.namespaceURI,tag);
        for (const key in attrs) part.setAttribute(key,attrs[key]);
        dial.appendChild(part);
        return part;
      }
      draw('circle',{r:102,fill:dark?'#0c192b':face==='Roman'?'#fff6dc':'#f9fbff',stroke:face==='Roman'?'#bf914d':ink,'stroke-width':3});
      if(face==='Deco'){
        draw('circle',{r:100,fill:'#0b3936',stroke:ink});
        for(const r of [97,82,80]) draw('circle',{r,fill:'none',stroke:ink,'stroke-width':.65});
        for(let angle=0;angle<360;angle+=30){
          draw('path',{d:'M-3 -79 L0 -64 L3 -79Z',fill:ink,transform:'rotate('+angle+')'});
        }
      }
      if(face==='Solar'){
        draw('circle',{r:101,fill:'#fff3df'});
        for(let i=0;i<12;i++){
          draw('circle',{cy:-82,r:i%3===0?9:5,fill:i%3===0?accent:'#d6ad73',transform:'rotate('+i*30+')'});
        }
        draw('circle',{r:59,fill:'#f9dfb9'});
      }
      if(face==='Marine'){
        draw('circle',{r:97,fill:'#12365b',stroke:'#71d9e4','stroke-width':5});
        draw('path',{d:'M-6 -87 L6 -87 L0 -76Z',fill:accent});
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6;
          draw('text',{x:51*Math.sin(a),y:-51*Math.cos(a)+3,fill:'#87e6ed','font-size':8,'text-anchor':'middle'}).textContent=i+12;
        }
      }
      const roman = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
      for (let i=0;i<60;i++) {
        const major = i%5===0;
        if (face==='Solar' || (!major && face==='Minimal')) continue;
        draw('line',{y1:-95,y2:major?-85:-92,stroke:ink,'stroke-width':major?2.6:.8,transform:'rotate('+i*6+')'});
        if (!major || face==='Minimal' || face==='Orbit') continue;
        if(face==='Deco' && i%15!==0)continue;
        const a=i*Math.PI/30;
        const radius=face==='Deco'?55:70;
        const label=draw('text',{x:radius*Math.sin(a),y:-radius*Math.cos(a)+5,'text-anchor':'middle',fill:ink,'font-size':face==='Roman'?12:14,'font-family':['Roman','Deco'].includes(face)?'Georgia':'Manrope'});
        label.textContent=face==='Roman'?roman[i/5]:(i/5||12);
      }
      function hand(length,width,stroke) {
        return draw('line',{y1:7,y2:-length,stroke,'stroke-width':width,'stroke-linecap':'round'});
      }
      const hour=hand(48,6,ink), minute=hand(76,4,face==='Orbit'?accent:ink);
      const second=face==='Orbit'?draw('circle',{cy:-81,r:4,fill:accent}):hand(82,1.6,accent);
      draw('circle',{r:4,fill:accent});
      const parts=new Intl.DateTimeFormat('en-GB',{...zone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
      everySecond(()=>{
        const [h,m,s]=parts.format(Date.now()).split(':').map(Number);
        hour.setAttribute('transform','rotate('+(30*h+m/2)+')');
        minute.setAttribute('transform','rotate('+(6*m+s/10)+')');
        second.setAttribute('transform','rotate('+(6*s)+')');
        if (!config.secondHand) second.setAttribute('visibility','hidden');
      });
    }
    if (config.date) {
      const date=add('div','');
      everySecond(()=>date.textContent=dateFormat.format(Date.now()));
    }
    return;
  }
  if (['Countdown','Holiday & event'].includes(config.kind)) {
    const remaining=add('div','');
    remaining.className='digits';
    everySecond(()=>{
      const seconds=Math.max(0,Math.ceil((config.end-Date.now())/1000));
      const pad=n=>String(Math.floor(n)).padStart(2,'0');
      remaining.textContent=seconds?Math.floor(seconds/86400)+'d '+pad(seconds/3600%24)+':'+pad(seconds/60%60)+':'+pad(seconds%60):'Now';
    });
  }
  if (config.kind==='QR code' && config.qr) {
    const qr=add('div','');
    qr.innerHTML=config.qr;
  }
  add('div',config.kind==='Business hours'?config.schedule:config.message);
}

