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
