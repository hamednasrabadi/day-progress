
P.a={name:'مجله',mount(root){
 const soft=(k)=>({heart:'#FBC3DC',sun:'#FFE27A',cloud:'#BBD9FC','cloud-rain':'#CDD6E0',moon:'#CFC1FB'}[k]);
 const moodTag=k=>`<span class="mood"><i style="background:${M[k].c}"></i>${M[k].w}</span>`;
 const axis=d=>{const x=dateOf(d.ago);return `<span class="axis"><span class="mk">${fa(x.d)}</span><small>${d.ago===1?'دیروز':WD[d.ago%7]}</small></span>`};
 const cover=(d,sky)=>`<button class="cover ${sky?'sky':''}" data-open="${d.ago}"><img src="${IMG[d.photo]}" alt="" style="object-position:${sky?'50% 100%':'50% 60%'}"><div><p><span>${d.ago?label(d.ago):'امروز، '+label(0)}</span><span>${ic(d.wx[0],16)}${d.wx[1]}</span></p><h2>${d.title}</h2></div></button><button class="under" data-open="${d.ago}"><p class="body">${d.text}</p></button>`;
 const html=d=>{
  if(d.photo&&d.title) return cover(d,d.photo==='ridge');
  if(!d.text&&!d.quote) return `<div class="row only">${axis(d)}<div class="col">${moodTag(d.mood)}</div></div>`;
  if(!d.text) return `<button class="quote big" data-open="${d.ago}"><p><span>${label(d.ago)}</span><span>${d.time}</span></p>${d.quote}</button>`;
  return `<div class="row">${axis(d)}<button class="col" data-open="${d.ago}">${d.photo?`<img src="${IMG[d.photo]}" alt="">`:''}<p class="body">${d.text}</p>${d.quote?`<span class="quote" style="background:${soft(d.mood)}">${d.quote}</span>`:''}${d.clip?`<span class="clip"><img src="${IMG[d.clip]}" alt=""><span><i>${ic('play',18,'fill:#fff')}</i></span></span>`:''}${moodTag(d.mood)}</button></div>`;
 };
 const N=30, x=a=>(N-1-a)/(N-1)*100;
 root.innerHTML=`<div class="scroll"><header class="mast"><h1>دی<small>۱۴۰۵</small></h1><div class="hd"><button aria-label="جستجو">${ic('search',21)}</button><button aria-label="دفترها">${ic('book-open',21)}</button></div></header>
 <div class="heat" role="slider" tabindex="0" aria-label="۳۰ روز گذشته">${Array.from({length:N},(_,a)=>`<b class="${HEAT[a]?'':'no'} ${a?'':'now'}" style="right:${x(a)}%;${HEAT[a]?`background:${M[HEAT[a]].c}`:''}"></b>`).join('')}<em style="right:${x(28)}%">آذر</em><em style="right:${x(3)}%">دی</em><div class="tip"></div></div>
 <main style="padding:14px 0 120px"></main></div><button class="fab" aria-label="بنویس">${ic('edit-3',21)}</button>${TABS()}`;
 const main=$('main',root), heat=$('.heat',root), tip=$('.tip',root), sc=$('.scroll',root);
 let days=[...DAYS];
 const draw=()=>{main.innerHTML=days.map((d,i)=>`<section class="day" style="${i?'':'margin-top:0'}" data-day="${d.ago}">${html(d)}</section>`).join('')};draw();
 /* Drag along the dots to leaf through the days. */
 let last=null;
 const scrub=e=>{const r=heat.getBoundingClientRect(),a=Math.max(0,Math.min(N-1,N-1-Math.round((r.right-e.clientX)/r.width*(N-1))));if(a===last)return;last=a;
  const d=days.find(d=>d.ago===a);tip.textContent=label(a)+(d?.title?'، '+d.title:HEAT[a]?'، '+M[HEAT[a]].w:'');tip.classList.add('on');
  const half=tip.offsetWidth/2,pos=(N-1-a)/(N-1)*r.width;tip.style.right=Math.max(0,Math.min(r.width-2*half,pos-half))+'px';};
 heat.onpointerdown=e=>{heat.setPointerCapture(e.pointerId);last=null;scrub(e)};heat.onpointermove=e=>{if(e.buttons||e.pointerType==='touch')scrub(e)};
 heat.onpointerup=()=>{const near=days.map(d=>d.ago).sort((p,q)=>Math.abs(p-last)-Math.abs(q-last))[0];const t=$(`[data-day="${near}"]`,root);sc.scrollTo({top:t.offsetTop-20,behavior:'smooth'});setTimeout(()=>tip.classList.remove('on'),700)};
 heat.onkeydown=e=>{if(e.key==='Enter')sc.scrollTo({top:0,behavior:'smooth'})};
 const read=ago=>{const d=days.find(d=>d.ago==ago);const s=el(`<div class="sheet"><button class="rd" aria-label="بستن">${ic('x',20)}</button><div class="scroll">${d.photo?`<div class="hero"><img src="${IMG[d.photo]}" alt=""></div>`:'<div style="height:96px"></div>'}<div class="art"><div class="fact"><span>${label(d.ago)}</span>${d.wx?`<span>${ic(d.wx[0],15)}${d.wx[1]}</span>`:''}<span>${d.time||''}</span></div><h2>${d.title||''}</h2><p class="body" contenteditable data-ph="ادامه بده…">${d.text||d.quote}</p>${d.quote&&d.text?`<div class="quote" style="background:${soft(d.mood)};margin-top:22px">${d.quote}</div>`:''}<div style="margin-top:22px">${moodTag(d.mood)}</div></div></div></div>`);
  $('.rd',s).onclick=()=>closeSheet(s);root.append(s);openSheet(s);return s};
 const write=()=>{let mood=null,ph=-1;const pics=['books','tea','ridge'];
  const s=el(`<div class="sheet"><button class="rd" aria-label="بستن">${ic('x',20)}</button><button class="save">ثبت</button><div class="scroll"><button class="hero" aria-label="عکس"><span class="addph">${ic('camera',30)}یه عکس از امروز</span></button><div class="art"><div class="fact"><span>${label(0)}</span><span>${ic('cloud-drizzle',15)}بارونی، ۹ درجه</span></div><h2 contenteditable data-ph="تیتر امروز"></h2><p class="body" contenteditable data-ph="امروز چی شد؟"></p><div class="pick"></div></div></div></div>`);
  const pick=$('.pick',s),dp=()=>{pick.innerHTML=MOODS.map(k=>`<button data-k="${k}" class="${k===mood?'on':''}" style="${k===mood?`background:${soft(k)}`:`color:${M[k].c}`}" aria-label="${M[k].w}">${ic(M[k].i,17)}${k===mood?M[k].w:''}</button>`).join('')};dp();
  pick.onclick=e=>{const b=e.target.closest('button');if(b){mood=mood===b.dataset.k?null:b.dataset.k;dp()}};
  const setPh=()=>{ph=(ph+1)%pics.length;$('.hero',s).innerHTML=`<img src="${IMG[pics[ph]]}" alt="">`};$('.hero',s).onclick=setPh;
  $('.rd',s).onclick=()=>closeSheet(s);
  $('.save',s).onclick=()=>{const t=$('h2',s).textContent.trim(),b=$('.body',s).textContent.trim();if(t||b||ph>=0){days=days.filter(d=>!d.fresh);days.unshift({ago:0,fresh:1,mood:mood||'cloud',time:'۲۱:۴۰',wx:['cloud-drizzle','بارونی، ۹ درجه'],title:ph>=0?(t||'امروز'):t,text:b||t,photo:ph>=0?pics[ph]:null});draw();sc.scrollTop=0}closeSheet(s)};
  root.append(s);openSheet(s);return {s,setPh,dp,set:k=>{mood=k;dp()}}};
 main.onclick=e=>{const b=e.target.closest('[data-open]');if(b)read(b.dataset.open)};$('.fab',root).onclick=write;
 P.a.shot=s=>{if(s==='scroll')sc.scrollTop=630;if(s==='scroll2')sc.scrollTop=1500;if(s==='scroll3')sc.scrollTop=+Q.get('v');if(s==='read')read(0);if(s==='write'){const w=write();w.setPh();w.set('cloud');$('h2',w.s).textContent='سه تا کتاب';$('.body',w.s).textContent='از انقلاب خریدم. فعلاً برای هیچ‌کدوم وقت ندارم.'}};
}};
