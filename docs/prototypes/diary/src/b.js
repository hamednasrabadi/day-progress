
P.b={name:'گفت‌وگو',mount(root){
 const ORD=['moon','cloud-rain','cloud','sun','heart'];
 /* sky top, sky bottom, three hills back to front, sun, ink, [wave height, speed, sun height] */
 const L=[['#2B2553','#5B4B8E','#4C3F7E','#372C62','#241C47','#D8CEFA','#FFFFFF',[9,.35,.03]],['#5F6E80','#A3B0BD','#8494A5','#64768A','#46586B','#F1F4F7','#FFFFFF',[30,1.5,.2]],['#B9DDFA','#EAF5FE','#93C7F3','#5FA6E6','#3180CB','#FFFFFF','#0F3456',[8,.5,.45]],['#FFDC7C','#FFF4D2','#FFCB52','#F29A33','#C75F16','#FF7A3C','#4B2A06',[13,.8,.74]],['#F8A9CB','#FFE6EF','#F38DB5','#E0628F','#BC3D72','#FFF6E9','#541335',[18,.9,.9]]];
 const D=[['#0F0B22','#2C2350','#2A2150','#1E173C','#120D27','#CFC4F7','#F1ECFF',[9,.35,.03]],['#1A2027','#3A4652','#36424F','#28323D','#1A222B','#CBD5DF','#EDF2F6',[30,1.5,.2]],['#0C1C2E','#1E4468','#1D4670','#153555','#0D243C','#DCEEFF','#E5F2FF',[8,.5,.45]],['#2B1A08','#74450F','#7E4C14','#5E3710','#3D230A','#FFB45C','#FFEBCB',[13,.8,.74]],['#2C0E1F','#70254A','#752A50','#561D3B','#381225','#FFD9E6','#FFE3EE',[18,.9,.9]]];
 const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mixc=(a,b,t)=>{a=hex(a);b=hex(b);return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('')};
 const pal=v=>{const T=dark()?D:L,i=Math.min(3,Math.floor(v)),t=v-i,a=T[i],b=T[i+1];return a.map((c,k)=>k===7?c.map((n,j)=>n+(b[7][j]-n)*t):k===6?(t<.5?c:b[6]):mixc(c,b[k],t))};
 root.innerHTML='<canvas></canvas><div class="lay"></div>';
 const cv=$('canvas',root),cx=cv.getContext('2d'),lay=$('.lay',root);
 let v=2,to=2,h=1,hTo=1,step='mood',phase=0,raf,sunX=0,answers=[],lt=0;
 const full=()=>step==='mood';
 function scene(){const w=cv.clientWidth,H=cv.clientHeight,k=devicePixelRatio||1;if(cv.width!==Math.round(w*k)){cv.width=Math.round(w*k);cv.height=Math.round(H*k)}cx.setTransform(k,0,0,k,0,0);
  const p=pal(v),[amp,,sh]=p[7];root.style.setProperty('--ink',p[6]);root.style.setProperty('--inv',dark()?'#141416':(v>1.5?'#fff':'#2B2553'));
  const base=H*(.62*h+.2*(1-h)), ground=H*h+ (1-h)*H;
  let g=cx.createLinearGradient(0,0,0,base+60);g.addColorStop(0,p[0]);g.addColorStop(1,p[1]);cx.fillStyle=g;cx.fillRect(0,0,w,H);
  const x=w-64-(w-128)*(v/4), room=base-H*(.3*h+.07*(1-h)), r=(30+4*v)*(.62+.38*h), y=base+18-sh*room; sunX=x;P.b.sun=[x,y,r];
  cx.fillStyle=p[5];cx.globalAlpha=.16;cx.beginPath();cx.arc(x,y,r*1.6,0,7);cx.fill();cx.globalAlpha=1;cx.beginPath();cx.arc(x,y,r,0,7);cx.fill();
  if(v<.5){cx.globalAlpha=1-v*2;cx.fillStyle=p[1];cx.beginPath();cx.arc(x+r*.42,y-r*.22,r*.86,0,7);cx.fill();cx.globalAlpha=1}
  if(v>.45&&v<1.55){cx.globalAlpha=.34*(1-Math.abs(v-1)*1.8);cx.strokeStyle=p[5];cx.lineWidth=1.6;cx.beginPath();for(let i=0;i<34;i++){const rx=(i*79.3)%w,ry=((i*137.7+phase*150)%(base+30))*1;cx.moveTo(rx,ry);cx.lineTo(rx-5,ry+17)}cx.stroke();cx.globalAlpha=1}
  for(let i=0;i<3;i++){const y0=base+i*(46*h+20*(1-h)),a=amp*(1+i*.18)*(.45+.55*h);cx.fillStyle=p[2+i];cx.beginPath();cx.moveTo(0,H);for(let q=0;q<=w+8;q+=8)cx.lineTo(q,y0+Math.sin(q/(74+i*26)+phase*(1+i*.3)+i*1.9)*a+Math.sin(q/(37+i*9)-phase*.7+i)*a*.3);cx.lineTo(w,H);cx.fill()}
  if(h<1){cx.globalAlpha=1-h;const gg=cx.createLinearGradient(0,base+70,0,H);gg.addColorStop(0,p[4]);gg.addColorStop(1,p[4]);cx.globalAlpha=1}
 }
 const tick=t=>{const dt=Math.min(.05,(t-lt)/1000||0);lt=t;v+=(to-v)*Math.min(1,dt*9);h+=(hTo-h)*Math.min(1,dt*6);phase+=dt*pal(v)[7][1];if(root.classList.contains('on')){scene();word()}raf=requestAnimationFrame(tick)};
 const word=()=>{const w=$('.ask h1',root);if(w){const t=M[ORD[Math.round(v)]].w;if(w.textContent!==t)w.textContent=t}};
 const top=n=>`<header><span>${label(0)}</span><span class="seg">${[0,1,2].map(i=>`<i class="${i<n?'on':''}"></i>`).join('')}</span></header>`;
 const drag=e=>{const r=cv.getBoundingClientRect();to=Math.max(0,Math.min(4,(r.right-64-e.clientX)/(r.width-128)*4))};
 cv.onpointerdown=e=>{if(!full())return;cv.setPointerCapture(e.pointerId);drag(e)};cv.onpointermove=e=>{if(full()&&(e.buttons||e.pointerType==='touch'))drag(e)};cv.onpointerup=()=>{if(full())to=Math.round(to)};
 addEventListener('keydown',e=>{if(!root.classList.contains('on')||!full())return;if(e.key==='ArrowLeft')to=Math.min(4,Math.round(to)+1);if(e.key==='ArrowRight')to=Math.max(0,Math.round(to)-1)});
 const mood=()=>{step='mood';hTo=1;answers=[];lay.innerHTML=top(1)+`<div class="ask"><h2>امروز در کل چطور بود؟</h2><h1></h1></div><button class="go">همینه</button>${TABS()}`;word();$('.go',lay).onclick=()=>{to=Math.round(to);answers=[{k:'mood',m:ORD[to]}];media()}};
 const bars=(n,s,on)=>`<span class="wv">${wave(n,s).map((x,i)=>`<i class="${i<on?'p':''}" style="height:${x}%"></i>`).join('')}</span>`;
 const bub=(a,pop='')=>a.k==='mood'?`<div class="me m ${pop}">${ic(M[a.m].i,19)}${M[a.m].w}</div>`:a.k==='photo'?`<div class="me ph ${pop}"><img src="${IMG[a.p]}" alt=""></div>`:a.k==='voice'?`<div class="me v ${pop}"><button aria-label="پخش">${ic('play',17,'fill:currentColor')}</button>${bars(26,1.3,9)}<small style="font-weight:700">${a.t}</small></div>`:a.k==='video'?`<div class="vid ${pop}"><img src="${IMG.clip}" alt=""><i>${ic('play',18,'fill:#fff')}</i></div>`:`<div class="me ${pop}"></div>`;
 const chatBox=n=>{hTo=0;lay.innerHTML=top(n)+`<div class="scroll" style="margin-top:112px;-webkit-mask:linear-gradient(#0000,#000 18px);mask:linear-gradient(#0000,#000 18px)"><div class="chat" style="min-height:100%;justify-content:flex-end"></div></div>`;return $('.chat',lay)};
 const say=(c,h)=>{const e=el(h);c.append(e);return e};
 const show=(c,a,p)=>{const e=say(c,bub(a,p));if(a.k==='text')e.textContent=a.x;return e};
 const media=()=>{step='media';const c=chatBox(2);say(c,'<p class="q">امروز در کل چطور بود؟</p>');answers.forEach(a=>show(c,a,'pop'));say(c,'<p class="q pop">یه چیز از امروز نگه دار.</p>');
  const o=say(c,`<div class="opts pop"><button data-o="photo">${ic('camera',24)}عکس</button><button data-o="voice">${ic('mic',24)}صدا</button><button data-o="video">${ic('video',24)}ویدیو</button></div>`);const s=say(c,'<button class="skip">رد شو</button>');s.onclick=text;
  o.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.o==='photo'){answers.push({k:'photo',p:'rain'});text()}else if(b.dataset.o==='video'){answers.push({k:'video'});text()}else record()};
  lay.insertAdjacentHTML('beforeend',TABS())};
 const record=(fix)=>{step='rec';const c=$('.chat',lay);$('.opts',c)?.remove();$('.skip',c)?.remove();let n=fix||0;const b=el(`<div class="bar"><div class="rec" style="display:flex"><b></b><span></span><span class="wv" style="flex:1"></span></div><button class="send" aria-label="تموم">${ic('check',20)}</button></div>`);$('.tabs',lay).before(b);
  const dr=()=>{$('.rec span',b).textContent='۰:'+fa(String(Math.floor(n/8)).padStart(2,'0'));$('.wv',b).innerHTML=wave(Math.min(n+4,38),1.3).map(x=>`<i class="p" style="height:${x}%"></i>`).join('')};dr();const iv=fix?0:setInterval(()=>{n++;dr()},125);
  $('.send',b).onclick=()=>{clearInterval(iv);answers.push({k:'voice',t:$('.rec span',b).textContent});text()}};
 const bar=(ph,onSend)=>{const b=el(`<div class="bar"><button aria-label="عکس">${ic('camera',21)}</button><button aria-label="صدا">${ic('mic',21)}</button><div contenteditable role="textbox" aria-label="${ph}" data-ph="${ph}"></div><button class="send" aria-label="بفرست">${ic('arrow-up',21)}</button></div>`);const t=$('div',b),go=()=>{const x=t.innerText.trim();if(x)onSend({k:'text',x})};
  $('.send',b).onclick=go;t.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();go()}};const [ca,mi]=$$('button',b);ca.onclick=()=>onSend({k:'photo',p:'books'});mi.onclick=()=>onSend({k:'voice',t:'۰:۱۲'});return b};
 const text=()=>{step='text';const c=chatBox(3);say(c,'<p class="q">یه چیز از امروز نگه دار.</p>');answers.slice(1).forEach(a=>show(c,a,'pop'));say(c,'<p class="q pop">چی از امروز یادت می‌مونه؟</p>');
  const st=say(c,`<div class="starts pop">${['یه آدم','یه صدا یا بو','یه چیز خنده‌دار'].map(x=>`<button>${x}</button>`).join('')}</div>`);const b=bar('بنویس…',a=>{answers.push(a);done()});
  st.onclick=e=>{const k=e.target.closest('button');if(k){const t=$('div',b);t.textContent=k.textContent+': ';t.focus();getSelection().selectAllChildren(t);getSelection().collapseToEnd()}};lay.append(b);lay.insertAdjacentHTML('beforeend',TABS());P.b.ta=$('div',b)};
 const past=d=>{const p=pal(ORD.indexOf(d.mood));return `<section class="past" style="--pb:${p[3]};--pi:${dark()||ORD.indexOf(d.mood)<2?'#fff':'#0d1a26'}"><svg class="w" viewBox="0 0 412 34" preserveAspectRatio="none"><path d="M0 18C60 2 110 4 170 16S290 34 412 12V34H0Z" fill="${p[3]}"/></svg><h3>${ic(M[d.mood].i,16)}${label(d.ago)}</h3><div class="in">${d.photo?bub({k:'photo',p:d.photo}):''}${d.clip?bub({k:'video'}):''}${d.text?`<div class="me">${d.text}</div>`:''}${d.quote?`<div class="me">${d.quote}</div>`:''}${d.voice?bub({k:'voice',t:d.voice}):''}</div></section>`};
 const done=()=>{step='done';hTo=0;lay.innerHTML=`<header><span>${label(0)}</span><span style="flex:1"></span><button class="again" style="pointer-events:auto;font-size:13.5px;font-weight:700;opacity:.8;padding:8px">از اول</button></header><div class="scroll" style="margin-top:112px;-webkit-mask:linear-gradient(#0000,#000 18px);mask:linear-gradient(#0000,#000 18px)"><div class="chat"></div></div>`;
  const c=$('.chat',lay);answers.forEach((a,i)=>show(c,a,i===answers.length-1?'pop':''));say(c,'<span class="tm">۲۱:۴۷</span>');DAYS.filter(d=>d.ago&&(d.text||d.quote)).forEach(d=>c.insertAdjacentHTML('beforeend',past(d)));
  $('.again',lay).onclick=mood;lay.append(bar('یه چیز دیگه…',a=>{answers.push(a);done()}));lay.insertAdjacentHTML('beforeend',TABS())};
 mood();
 P.b.theme=()=>{scene();if(step==='done')done()};
 P.b.shot=(s,x)=>{cancelAnimationFrame(raf);phase=1.1;const all=[{k:'mood',m:'cloud'},{k:'photo',p:'rain'},{k:'voice',t:'۰:۱۴'},{k:'text',x:DAYS[0].text}];
  if(s==='mood'){v=to=+x;h=1;scene();word()}else{v=to=+(x||2);h=0;hTo=0;answers=[{k:'mood',m:ORD[v]}];if(s==='media')media();if(s==='rec'){media();record(70)}if(s==='text'){answers=[answers[0],...all.slice(2,3)];text();P.b.ta.textContent='بارون که بند اومد زدم بیرون'}if(s==='done'){answers=[answers[0],...all.slice(1)];done();const n=+(new URLSearchParams(location.search).get('y')||0);$('.scroll',lay).scrollTop=n}scene()}};
 raf=requestAnimationFrame(tick);
}};
