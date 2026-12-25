
P.c={name:'دفتر',mount(root){
 const st=(id,s=62)=>{const k=STICKERS.find(x=>x.id===id),cut=c=>k.shapes.map(({d,fill,w=0})=>`<path d="${d}" fill="${fill?c:'none'}" stroke="${c}" stroke-width="${w+6.5}" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
  return `<svg width="${s}" height="${s}" viewBox="0 0 64 64" style="overflow:visible;display:block"><g transform="translate(0 1.4)" opacity=".16">${cut('#000')}</g>${cut('#fff')}${k.shapes.map(({d,fill,stroke,w})=>`<path d="${d}" fill="${fill||'none'}" stroke="${stroke||'none'}" stroke-width="${w||0}" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}</svg>`};
 const stamp=k=>`<svg width="104" height="104" viewBox="0 0 104 104" style="display:block;overflow:visible"><g filter="url(#ink)" fill="none" stroke="currentColor"><circle cx="52" cy="52" r="47" stroke-width="3"/><circle cx="52" cy="52" r="41" stroke-width="1.2"/><g transform="translate(35 17) scale(1.4)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${IC[M[k].i]}</g><text x="52" y="75" text-anchor="middle" direction="rtl" font-family="Dawn" font-weight="900" font-size="${M[k].w.length>7?13:18}" fill="currentColor" stroke="none">${M[k].w}</text></g></svg>`;
 const pol=(p,w,h,cap,t='')=>`<div class="pol" style="width:${w}px"><i class="tape ${t}"></i><img src="${IMG[p]}" alt="" style="height:${h}px"><p>${cap}</p></div>`;
 /* A page: its words, and what is stuck on it (x, y from the page's top left, lean). */
 const pg=(ago,html,obs)=>({ago,html,obs});
 const PAGES=[
  pg(17,'سه تا کتاب دست دوم از انقلاب خریدم.<br>فعلاً برای هیچ‌کدوم وقت ندارم.',[['h',pol('books',206,186,'سه تا کتاب'),96,240,-4],['h',st('book',66),32,428,9],['s',stamp('cloud'),22,214,-14]]),
  pg(14,'با علی رفتیم توچال. بالا که رسیدیم کل شهر زیر ابر بود.',[['h',pol('ridge',262,232,'بالای ابرها','b'),46,226,2.4],['h',st('mountain',74),18,436,-8],['s',stamp('sun'),236,430,11]]),
  pg(12,'خوابم نمی‌بره.<br>فکرم پیش امتحانه.',[['h',st('moon',88),40,212,-9],['s',stamp('moon'),196,330,12]]),
  pg(6,'کیک کج شد، ولی کلی خندیدیم. مامان گفت همین‌جوری قشنگ‌تره.',[['h',pol('cake',226,206,'تولد مامان','c'),66,236,-3.2],['h',st('heart',74),26,410,-11],['h',st('star',58),268,226,12],['s',stamp('heart'),232,452,-9]]),
  pg(3,'روز شلوغی بود. نصف کارها موند برای فردا.<br>شب با بابا چای خوردیم و همون کافی بود.',[['u','<svg width="212" height="12" viewBox="0 0 212 12" fill="none" stroke="var(--stamp)" stroke-width="2" stroke-linecap="round"><path d="M3 7C40 3 80 9 120 5s60 1 88-1M24 10c50-3 100 0 150-3"/></svg>',122,256,0],['h',pol('tea',246,164,'چای با بابا'),34,294,3],['h',st('coffee',72),250,430,-7],['s',stamp('cloud-rain'),24,500,-10]]),
  pg(1,'به یه دوست قدیمی زنگ زدم. قرار بود پنج دقیقه باشه، نیم ساعت شد.',[['h',`<div style="position:relative;width:178px"><i class="tape b" style="z-index:1"></i><img src="${IMG.clip}" alt="" style="width:178px;height:178px;border-radius:50%;object-fit:cover;border:7px solid var(--frame);box-shadow:0 7px 16px #3a22103d;display:block;pointer-events:none"><span style="position:absolute;inset:0;margin:auto;width:46px;height:46px;border-radius:50%;background:#0007;color:#fff;display:grid;place-items:center">${ic('play',20,'fill:#fff')}</span></div>`,48,258,-3],['h',st('sun',60),254,300,8],['s',stamp('cloud'),220,420,-12]]),
  pg(0,'بارون که بند اومد زدم بیرون. از میدون ولیعصر تا پارک ساعی پیاده رفتم و دلم نمی‌خواست برسم.<li>کفشم خیس شد</li><li>ولی می‌ارزید</li>',[['h',pol('rain',214,226,'تا پارک ساعی'),24,316,-3.4],['h',st('rain',70),262,342,9],['s',stamp('sun'),244,452,-13]]),
 ];
 let at=PAGES.length-1, busy=false, Z=1;
 root.innerHTML=`<svg width="0" height="0" style="position:absolute"><filter id="ink" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.3" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -5 3.5" result="m"/><feComposite in="d" in2="m" operator="in"/></filter></svg>
 <div class="top"><b>روزنوشت</b><div class="hd"><button aria-label="جستجو">${ic('search',20)}</button><button aria-label="دفترها">${ic('book-open',20)}</button></div></div>
 <div class="bk"><button class="idx" data-m="دی" style="top:92px;background:#B5533F">دی</button><button class="idx" data-m="آذر" style="top:158px;background:#6E8791">آذر</button><button class="idx" data-m="آبان" style="top:224px;background:#C2954D">آبان</button><div class="edges"></div><div class="hold" style="position:absolute;inset:0"></div><div class="rib"></div></div>
 <div class="tray"><button data-t="photo">${ic('camera',19)}عکس</button><button data-t="st">${ic('smile',19)}برچسب</button><button data-t="mood">${ic('sun',19)}مُهر حال</button><button data-t="pen">${ic('edit-3',19)}نوشتن</button><div class="draw"></div></div>${TABS()}`;
 const hold=$('.hold',root),drawEl=$('.draw',root);
 const G=['25 December','24 December','','22 December','','','19 December','','','','','','13 December','','11 December','','','8 December'];
 const build=i=>{const p=PAGES[i],x=dateOf(p.ago);const e=el(`<div class="page"><div class="rule"></div><div class="marg"></div><div class="dt"><span class="wd">${WD[p.ago%7]}</span><span class="no"><span style="text-align:end">${x.m} ۱۴۰۵<br><span dir="ltr" style="font-size:14px">${G[p.ago]}</span></span><b>${fa(x.d)}</b></span></div><div class="txt" contenteditable spellcheck="false" data-ph="اینجا بنویس">${p.html}</div></div>`);
  p.obs.forEach(o=>put(e,p,o));$('.txt',e).oninput=ev=>p.html=ev.target.innerHTML;turn(e);return e};
 const put=(e,p,o)=>{const [k,h,x,y,r]=o;const b=el(`<div class="${k==='u'?'und':'ob'} ${k==='s'?'stamp':''}" style="left:${x}px;top:${y}px;--r:${r}deg">${h}</div>`);e.append(b);if(k==='u')return b;
  b.onpointerdown=ev=>{ev.stopPropagation();ev.preventDefault();b.setPointerCapture(ev.pointerId);const sx=ev.clientX/Z-o[2],sy=ev.clientY/Z-o[3];b.style.zIndex=9;
   b.onpointermove=m=>{o[2]=m.clientX/Z-sx;o[3]=m.clientY/Z-sy;b.style.left=o[2]+'px';b.style.top=o[3]+'px'};
   b.onpointerup=()=>{b.onpointermove=null;b.style.zIndex='';const w=e.clientWidth,hh=e.clientHeight,c=[o[2]+b.offsetWidth/2,o[3]+b.offsetHeight/2];if(c[0]<0||c[0]>w||c[1]<0||c[1]>hh){p.obs.splice(p.obs.indexOf(o),1);b.remove()}}};return b};
 /* The spine is on the right, as in a Persian book: pull right for a newer day, left for an older one. */
 const turn=e=>{e.onpointerdown=ev=>{if(busy||ev.target.closest('.ob'))return;drawEl.classList.remove('up');const x0=ev.clientX,y0=ev.clientY;let dir=0,under,mov;
   const mv=m=>{const dx=m.clientX-x0;if(!dir){if(Math.abs(dx)<12||Math.abs(m.clientY-y0)>Math.abs(dx))return;dir=dx>0?1:-1;const n=at+dir;if(n<0||n>=PAGES.length){dir=0;stop();return}e.setPointerCapture(ev.pointerId);getSelection().removeAllRanges();[under,mov]=lay(dir,n)}
     const w=e.clientWidth,t=Math.min(1,Math.abs(dx)/(w*.9));ang(mov,dir>0?t*115:115-t*115)};
   const stop=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up)};
   const up=u=>{stop();if(!dir)return;finish(dir,Math.abs(u.clientX-x0)>56,mov)};addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up)}};
 const ang=(m,a)=>{m.style.transform=`rotateY(${a}deg)`;m.style.boxShadow=`${-a/6}px 0 ${a/3}px #0005`;m.style.filter=`brightness(${1-Math.sin(Math.min(a,90)*Math.PI/180)*.16})`};
 const lay=(dir,n)=>{const cur=hold.lastElementChild,nx=build(n);nx.dataset.n=n;if(dir>0){hold.prepend(nx);return[nx,cur]}hold.append(nx);ang(nx,115);return[cur,nx]};
 const finish=(dir,ok,mov)=>{busy=true;const a0=+(mov.style.transform.match(/[\d.]+/)||[0])[0],a1=dir>0?(ok?115:0):(ok?0:115),t0=performance.now(),ms=SHOT?0:420;const f=t=>{const k=ms?Math.min(1,(t-t0)/ms):1,s=1-(1-k)**3;ang(mov,a0+(a1-a0)*s);if(k<1)return requestAnimationFrame(f);
   if(ok)at+=dir;hold.replaceChildren(build(at));busy=false};requestAnimationFrame(f)};
 const flip=n=>{if(busy||n===at)return;const dir=n>at?1:-1;const [,m]=lay(dir,n);const go=at;at=n-dir;finish(dir,true,m)};
 $$('.idx',root).forEach(b=>b.onclick=()=>{const l=PAGES.map((p,i)=>[p,i]).filter(([p])=>dateOf(p.ago).m===b.dataset.m).pop();if(l)flip(l[1])});
 const add=(k,h,x,y,r)=>{const o=[k,h,x,y,r];PAGES[at].obs.push(o);const b=put(hold.lastElementChild,PAGES[at],o);if(!SHOT)b.animate([{scale:1.5,opacity:0},{scale:.96,opacity:1,offset:.75},{scale:1}],{duration:260,easing:'ease-out'})};
 const rnd=(a,b)=>a+Math.random()*(b-a);
 $('.tray',root).onclick=e=>{const b=e.target.closest('button');if(!b)return;const t=b.dataset.t;
  if(b.dataset.s){add('h',st(b.dataset.s,68),rnd(60,230),rnd(230,430),rnd(-12,12));drawEl.classList.remove('up');return}
  if(b.dataset.k){PAGES[at].obs=PAGES[at].obs.filter(o=>o[0]!=='s');$('.stamp',hold)?.remove();add('s',stamp(b.dataset.k),rnd(190,240),rnd(400,450),rnd(-14,14));drawEl.classList.remove('up');return}
  if(t==='photo'){const n=['books','ridge','tea','cake'][PAGES[at].obs.length%4];add('h',pol(n,170,150,'یه عکس',['','b','c'][PAGES[at].obs.length%3]),rnd(40,140),rnd(240,330),rnd(-6,6))}
  if(t==='pen'){const x=$('.txt',hold);x.focus();getSelection().selectAllChildren(x);getSelection().collapseToEnd()}
  if(t==='st'||t==='mood'){const same=drawEl.classList.contains('up')&&drawEl.dataset.t===t;drawEl.dataset.t=t;drawEl.className='draw '+(t==='mood'?'m':'');drawEl.innerHTML=t==='st'?STICKERS.map(s=>`<button data-s="${s.id}" aria-label="${s.id}">${st(s.id,48)}</button>`).join(''):MOODS.map(k=>`<button data-k="${k}">${ic(M[k].i,24)}${M[k].w}</button>`).join('');void drawEl.offsetWidth;if(!same)drawEl.classList.add('up')}};
 /* Short screens get the whole page, drawn a little smaller. */
 const fit=()=>{Z=SHOT?1:Math.max(.68,Math.min(1,$('#phone').clientHeight/850));root.style.zoom=Z};fit();addEventListener('resize',fit);
 hold.append(build(at));
 P.c.shot=(s,x)=>{if(s==='page'){at=PAGES.findIndex(p=>p.ago==x);hold.replaceChildren(build(at))}if(s==='flip'){at=PAGES.findIndex(p=>p.ago==x);hold.replaceChildren(build(at));const [,m]=lay(1,at+1);ang(m,38)}if(s==='tray')$('[data-t=st]',root).click()};
}};
