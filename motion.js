function drawIcon(canvas, description) {
  const label=description||'Conditions unavailable';
  canvas.setAttribute('aria-label',label);
  canvas.dataset.drawn='1';
  const ctx=canvas.getContext('2d');
  const storm=/thunder|lightning|t-storm/i.test(label);
  const snow=/snow|flurr|blizzard/i.test(label);
  const ice=/ice|sleet|freezing|hail/i.test(label);
  const rain=/rain|shower|drizzle/i.test(label);
  const fog=/fog|mist|smoke|haze|dust/i.test(label);
  const wind=/wind|breez|gust/i.test(label);
  const wet=storm||snow||rain||ice;
  const partial=/partly|mostly sunny|mostly clear|few cloud|scattered cloud/i.test(label);
  const clear=/sun|clear|fair/i.test(label);
  const moon=/night|clear/i.test(label)&&!/sun|day/i.test(label);
  const moving=ANIMATE_ICONS&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const line=(d,color='#fff',w=7)=>{
    const path=new Path2D(d);
    ctx.strokeStyle='#102745';ctx.lineWidth=w+5;ctx.stroke(path);
    ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke(path);
  };
  function frame(t){
    ctx.clearRect(0,0,144,144);
    ctx.lineCap=ctx.lineJoin='round';
    if(!wet&&!fog&&(partial||clear&&!wind)){
      ctx.save();
      if(partial){ctx.translate(48,45);ctx.scale(.65,.65)}
      else ctx.translate(72,72);
      if(moon){
        ctx.rotate(Math.sin(t)*.09);
        line('M-9 -46 A48 48 0 1 0 46 12 A44 44 0 0 1 -9 -46','#e4eeff',9);
        line('M26 -35v20M16 -25h20','#ffe399',6);
      }else{
        ctx.rotate(t*.25);
        line('M29 0a29 29 0 1 1 -58 0a29 29 0 1 1 58 0','#ffda6b',10);
        for(let i=0;i<8;i++){ctx.rotate(Math.PI/4);line('M45 0H59','#ffda6b',8)}
      }
      ctx.restore();
      if(!partial)return;
    }
    if(wind&&!wet&&!fog&&!partial){
      ctx.save();ctx.translate(7*Math.sin(t*2),0);
      line('M26 48H80a15 15 0 1 0 -15 -15 M14 72H111a15 15 0 1 0 -15 -15 M27 96H82a15 15 0 1 1 -15 15');
      ctx.restore();return;
    }
    ctx.save();ctx.translate(5*Math.sin(t),wet||fog?-13:partial?14:0);
    line('M36 102C5 102 6 58 35 58C46 15 99 17 107 57C137 55 142 102 110 102Z','#fff',9);
    ctx.restore();
    if(fog&&!wet){
      ctx.save();ctx.translate(Math.sin(t*1.5)*10,0);line('M25 106H109M46 125H121','#ceeaff');ctx.restore();
    }
    if(!wet)return;
    if(storm)line('M78 69L58 105H80L66 133',t%4<.35?'white':'#ffcf49',10);
    for(let i=0;i<4;i++){
      if(storm&&(i===1||i===2))continue;
      const f=(t*(snow?.6:1.45)+i*.37)%1;
      ctx.save();ctx.translate(33+i*27+(snow?4*Math.sin(t*3+i):-f*8),104+f*22);
      if(snow&&(!rain||i%2)){ctx.rotate(t);line('M0 -8V8M-7 -4L7 4M-7 4L7 -4','#effaff',4)}
      else if(ice)line('M0 -4L4 0L0 4L-4 0Z','#aeeaff',4);
      else line('M3 -6L-3 6','#7ddaff',6);
      ctx.restore();
    }
  }
  frame(.55);
  if(moving){
    if(!drawIcon.frames){
      drawIcon.frames=new Map();
      setInterval(()=>{
        for(const [el,paint] of drawIcon.frames){
          if(!el.isConnected)drawIcon.frames.delete(el);
          else if(!document.hidden&&el.offsetWidth)paint(performance.now()/1000);
        }
      },80);
    }
    drawIcon.frames.set(canvas,frame);
  }
}
