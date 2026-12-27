
const Q=new URLSearchParams(location.search),SHOT=Q.has('shot');
const fa=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const ic=(n,s=20)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const $=(q,r=document)=>r.querySelector(q),$$=(q,r=document)=>[...r.querySelectorAll(q)];
const MN=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'],ML=[31,31,31,31,31,31,30,30,30,30,30,29];
const WD=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'],WI=['ش','ی','د','س','چ','پ','ج'];
const M={moon:'گرفته','cloud-rain':'به‌هم‌ریخته',cloud:'آرام',sun:'سرحال',heart:'دلگرم'},MOODS=Object.keys(M);
/* the sun is the mood: [radius, centre y] in a 40-unit tile whose horizon is at 26. Heavy = sinking, calm = the Dawn icon, loved = risen and glowing */
const SUN={moon:[7,30],'cloud-rain':[8.5,28],cloud:[10,26],sun:[11.5,21],heart:[12,13]};
const MC={heart:'#D58BB0',sun:'#E8B24A',cloud:'#5B93EA','cloud-rain':'#7C8CA0',moon:'#6B62BF'};
const SKY={heart:['#A9628A','#E7B5CB'],sun:['#D79A2B','#F5D38A'],cloud:['#2F6FDE','#9CC4FF'],'cloud-rain':['#566579','#A5B2C2'],moon:['#35397F','#7E73C8'],none:['#A8B6C6','#DCE4EC']};
const ASK=['نمونه‌کار رو فرستادی. چی کمک کرد که بالاخره شد؟','کجای امروز یه نفس راحت کشیدی؟','اگه امروز یه تیتر داشت، چی بود؟','یه چیز کوچیک که امروز توجهت رو جلب کرد؟','چی رو دلت می‌خواد فردا هم داشته باشی؟'];
const LINES=['کف پیاده‌رو پر از برگ خیس بود و نور ماشین‌ها افتاده بود روش.','به یه دوست قدیمی زنگ زدم. قرار بود پنج دقیقه باشه، نیم ساعت شد.','روز شلوغی بود. شب با بابا چای خوردیم و همون کافی بود.','تولد مامان. کیک کج شد، ولی کلی خندیدیم.','خوابم نمی‌برد. فکرم پیش امتحان بود.','کلاس نیم‌ساعت زودتر تموم شد و تا غروب قدم زدم.','برف اومد و کلاس‌ها تعطیل شد.','بالاخره فصل سه رو تموم کردم.'];
/* ---- sample year: 1 Farvardin 1405 to today (6 Dey), written backwards so weekdays are right ---- */
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const R=rng(1405),days=[];
(()=>{let m=9,d=6,w=1;const out=[];while(m>=0){out.push({m,d,w});d--;w=(w+6)%7;if(d<1){m--;if(m>=0)d=ML[m]}}
 out.reverse();const pick=()=>{const x=R()*100;return x<12?'heart':x<38?'sun':x<66?'cloud':x<82?'cloud-rain':'moon'};
 let mi=2;const walk=()=>{const x=R();mi=x<.5?mi:x<.72?Math.min(4,mi+1):x<.94?Math.max(0,mi-1):Math.floor(R()*5);return MOODS[mi]};
 out.forEach((o,i)=>{const k=out.length-1-i,kept=R()<.74;o.k=-k;o.p=.25+R()*.75;o.mood=kept?walk():null;o.has=kept||R()<.5;o.text=kept&&R()<.38?LINES[Math.floor(R()*LINES.length)]:'';o.tasks=Math.round(R()*5);o.habits=Math.round(R()*5);o.deep=Math.round(R()*140);days.push(o)})})();
const N=days.length,at=k=>k>0?null:days[N-1+k];
Object.assign(at(0),{mood:null,has:true,p:.8,tasks:3,habits:4,deep:100,text:''});
Object.assign(at(-1),{mood:'cloud',has:true,p:.7,text:'به یه دوست قدیمی زنگ زدم. قرار بود پنج دقیقه باشه، نیم ساعت شد.',tasks:2,habits:4,deep:70});
Object.assign(at(-2),{mood:'cloud-rain',has:true,p:.45,text:'روز شلوغی بود. شب با بابا چای خوردیم و همون کافی بود.',tasks:1,habits:2,deep:0});
Object.assign(at(-3),{mood:'sun',has:true,p:.9,text:'بالاخره فصل سه رو تموم کردم.',tasks:4,habits:5,deep:150});
Object.assign(at(-30),{mood:'heart',has:true,p:.85,text:'کلاس نیم‌ساعت زودتر تموم شد و تا غروب قدم زدم.',tasks:3,habits:4,deep:60});
const kept=days.filter(x=>x.mood).length;
const dlabel=x=>`${WD[x.w]} ${fa(x.d)} ${MN[x.m]}`,foot=x=>[x.tasks?`${fa(x.tasks)} کار`:'',x.habits?`${fa(x.habits)} عادت`:'',x.deep?`${fa(Math.floor(x.deep/60))}:${fa(String(x.deep%60).padStart(2,'0'))} تمرکز`:''].filter(Boolean).map(t=>`<span style="margin-inline-end:12px;display:inline-block">${t}</span>`).join('');
/* ---- the sky of a day: the app's own icon, made small. sky = mood, sun = how much got done, sea = navy ---- */
function sky(x,cls=''){const t=x&&x.k===0&&!x.mood&&!st.closed&&st.mood?{...x,mood:st.mood}:x;
 if(!t)return`<i class="tile future ${cls}"></i>`;
 if(!t.has&&!t.mood)return`<i class="tile empty ${cls}"></i>`;
 const g=t.mood||'none';let sun;
 if(g==='none')sun='<circle cx="20" cy="26" r="9.5" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.3" stroke-dasharray="2.4 2.4"/>';
 else{const[r,cy]=SUN[g];sun=(g==='heart'?`<circle cx="20" cy="${cy}" r="${r+4.5}" fill="#fff" fill-opacity=".2"/>`:'')+`<circle cx="20" cy="${cy}" r="${r}" fill="url(#sunf)"/>`}
 return`<i class="tile ${cls}"><svg viewBox="0 0 40 40"><rect width="40" height="40" fill="url(#g-${g})"/>${sun}<rect y="26" width="40" height="14" fill="#0B1A2B"/></svg></i>`}
const legend=()=>`<div class="legend">${MOODS.map(k=>`<i><span class="lt">${sky({mood:k,has:true,k:-5})}</span>${M[k]}</i>`).join('')}</div>`;
const DEFS=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(SKY).map(([k,v])=>`<linearGradient id="g-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${v[0]}"/><stop offset="1" stop-color="${v[1]}"/></linearGradient>`).join('')}<linearGradient id="sunf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#E4EDFB"/></linearGradient></defs></svg>`;
const TABS=()=>`<nav class="tabs"><span>${ic('repeat',22)}</span><span>${ic('check-square',22)}</span><span>${ic('award',22)}</span><span class="on">${ic('file-text',22)}یادداشت‌ها</span></nav>`;
const st={s:Q.get('s')||'tonight',dark:Q.get('dark')==='1',mood:Q.has('m')?(Q.get('m')||null):null,q:0,line:Q.get('line')||'',closed:Q.get('s')==='closed',sel:Q.has('sheet')?+Q.get('sheet'):null};
const T0=at(0);
const SKYH=172,U=SKYH/26;
const sunAt=t=>{const i=Math.max(0,Math.min(3,Math.floor(t))),f=t-i,a=SUN[MOODS[i]],b=SUN[MOODS[i+1]];return{sr:(a[0]+(b[0]-a[0])*f)*U,sh:(26-(a[1]+(b[1]-a[1])*f))*U,hl:Math.max(0,Math.min(1,t-3))}};
const sunVars=t=>{const s=sunAt(t);return`--sr:${s.sr.toFixed(1)}px;--sh:${s.sh.toFixed(1)}px;--hl:${s.hl.toFixed(2)};--t:${t.toFixed(2)}`};
/* ---- 1. tonight ---- */
function wkgrid(){let h=WI.map(x=>`<div class="h">${x}</div>`).join('');for(let k=-29;k<=5;k++){const x=at(k);h+=sky(x,k===0?'today':'')}return`<div class="wk">${h}</div>`}
function tonight(){const c=st.closed,mood=st.mood,i=MOODS.indexOf(mood),t=i<0?2:i;
 const dial=`<div class="dialw"><div class="dialtop"><span class="lbl">امشب چه‌جوری بود؟</span><span class="v" id="mv">${mood?M[mood]:'خورشید را جابه‌جا کن'}</span></div>
  <div class="sl ${mood?'':'idle'}" id="dial" role="slider" tabindex="0" aria-label="حال امشب" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${t}" aria-valuetext="${mood?M[mood]:''}" style="${sunVars(t)};--kc:${mood?MC[mood]:'#B6C2D0'}"><div class="rail"></div><div class="fill"></div>${MOODS.map((k,j)=>`<i class="dt2 ${j<=i?'on':''}" style="right:${10+20*j}%"></i>`).join('')}<div class="knob" id="knob"><b></b></div></div>
  <div class="dnames" id="dn">${MOODS.map((k,j)=>`<button data-i="${j}" class="${j===i?'on':''}">${M[k]}</button>`).join('')}</div></div>`;
 const card=`<div class="card ${mood?'m-'+mood:''} ${mood||c?'':'unset'}" id="card" style="${sunVars(t)}"><div class="sky"><div class="sun" id="sun"></div>${c?`<div class="closedtag">${ic('check',14)}بسته شد</div>`:''}</div>
  <div class="sea"><div class="dt"><b>${fa(6)} دی</b><span>یکشنبه</span></div><div class="auto"><i>${ic('check-square',15)}${fa(3)} کار</i><i>${ic('repeat',15)}${fa(4)} از ${fa(5)} عادت</i><i>${ic('clock',15)}${fa(1)}:${fa(40)} تمرکز</i></div></div></div>`;
 const intent=`<div class="intent">${ic('check-circle',18)}<span>نیت صبح: <b>فرستادن نمونه‌کار</b></span></div>`;
 let mid;
 if(!c) mid=`${dial}<div class="ask"><div class="hr"><span class="lbl" id="fr">${st.q===0?'پرسش امشب، از نیت امروزت':'پرسش امشب'}</span><button class="swap" id="swap">${ic('refresh-cw',15)}یکی دیگر</button></div><p id="qt">${ASK[st.q]}</p></div>
  <div class="say"><button class="ib" aria-label="عکس">${ic('camera',22)}</button><div class="in" contenteditable="true" id="line" data-ph="یه خط برای امشب…">${st.line}</div><button class="ib mic" aria-label="صدا">${ic('mic',22)}</button></div>
  <button class="cta" id="close">بستن روز</button><div class="fine">آسمان امشب به سال اضافه می‌شود.</div>`;
 else mid=`<div class="dialw"><div class="dialtop"><span class="lbl">امشب</span><span class="v">${M[mood||'cloud']}</span></div></div>${st.line?`<p class="kept">${st.line}</p>`:'<p class="kept" style="color:var(--faint)">بی‌کلام. فقط آسمانش.</p>'}
  <div class="echo" style="margin-top:22px"><span class="lk" style="width:44px;height:44px;border-radius:12px;background:var(--soft);color:var(--acc);display:grid;place-items:center;flex:none">${ic('sun',22)}</span><div><span class="lbl">فردا صبح</span><p style="font-size:15px;line-height:1.8">یک خط از امشب کنار نیت فردا می‌آید.</p></div></div>
  <button class="swap" id="reopen" style="margin:6px 22px 0">${ic('edit-3',15)}دوباره باز کن</button>`;
 const rows=[-1,-2,-3,-4,-5].map(k=>{const x=at(k);return`<div class="row">${sky(x)}<div class="t"><div class="d">${dlabel(x)}، ${M[x.mood]||''}</div><p>${x.text||'<span style="color:var(--faint)">بی‌کلام</span>'}</p><div class="f">${foot(x)}</div></div></div>`}).join('');
 return`<div class="scr"><div class="scroll"><div class="hd"><h1>روزنوشت</h1><button class="ib" aria-label="جستجو">${ic('search',22)}</button><button class="ib" data-go="year" aria-label="آسمان‌های سال">${ic('grid',22)}</button></div>
 ${card}${intent}${mid}
 <div class="sec"><h2>پنج هفتهٔ اخیر</h2><button data-go="year">سال${ic('chevron-left',16)}</button></div>${wkgrid()}
 ${legend()}
 <div class="sec"><h2>برمی‌گردد به تو</h2></div>
 <div class="echo">${sky(at(-30))}<div><span class="lbl">۳۰ روز پیش، ${fa(6)} آذر</span><p>${at(-30).text}</p></div></div>
 <div class="echo lock"><span class="lk">${ic('lock',22)}</span><div><span class="lbl">نامه‌ای که ۱ آذر به خودت نوشتی</span><p style="font-size:15px;margin:0">باز می‌شود ۱۵ دی، ${fa(9)} روز دیگر.</p></div></div>
 <div class="sec"><h2>روزهای قبل</h2></div>${rows}<div style="height:36px"></div></div>${TABS()}</div>`}
function wireTonight(r){
 $$('[data-go]',r).forEach(b=>b.onclick=()=>{st.s=b.dataset.go;draw()});
 const dial=$('#dial',r),card=$('#card',r);
 if(dial){let t=st.mood?MOODS.indexOf(st.mood):2,down=false;
  const vars=v=>{const s=sunVars(v);[dial,card].forEach(e=>s.split(';').forEach(p=>{const[k,val]=p.split(':');e.style.setProperty(k,val)}))};
  const show=v=>{const i=Math.round(v),k=MOODS[i];vars(v);card.className='card m-'+k+(card.classList.contains('drag')?' drag':'');dial.classList.remove('idle');card.classList.remove('unset');dial.style.setProperty('--kc',MC[k]);$('#mv',r).textContent=M[k];dial.setAttribute('aria-valuenow',i);dial.setAttribute('aria-valuetext',M[k]);$$('.dt2',dial).forEach((d,j)=>d.classList.toggle('on',j<=i));$$('#dn button',r).forEach((d,j)=>d.classList.toggle('on',j===i))};
  const commit=v=>{const i=Math.round(v);st.mood=MOODS[i];at(0).mood=st.mood;show(i);const tl=$$('.wk .tile',r)[29];if(tl){const n=document.createElement('div');n.innerHTML=sky(at(0),'today');tl.replaceWith(n.firstChild)}};
  const at_=cl=>{const b=dial.getBoundingClientRect(),rel=(b.right-cl)/b.width;return Math.max(0,Math.min(4,(rel-.1)/.2))};
  dial.onpointerdown=e=>{down=true;dial.setPointerCapture(e.pointerId);card.classList.add('drag');t=at_(e.clientX);show(t)};
  dial.onpointermove=e=>{if(down){t=at_(e.clientX);show(t)}};
  const up=()=>{if(!down)return;down=false;card.classList.remove('drag');t=Math.round(t);commit(t)};
  dial.onpointerup=up;dial.onpointercancel=up;
  dial.onkeydown=e=>{const d=e.key==='ArrowLeft'||e.key==='ArrowUp'?1:e.key==='ArrowRight'||e.key==='ArrowDown'?-1:0;if(d){e.preventDefault();t=Math.max(0,Math.min(4,Math.round(t)+d));commit(t)}};
  $$('#dn button',r).forEach(b=>b.onclick=()=>{t=+b.dataset.i;commit(t)})}
 const sw=$('#swap',r);if(sw)sw.onclick=()=>{st.q=(st.q+1)%ASK.length;$('#qt',r).textContent=ASK[st.q];$('#fr',r).textContent=st.q===0?'پرسش امشب، از نیت امروزت':'پرسش امشب'};
 const ln=$('#line',r);if(ln)ln.oninput=()=>st.line=ln.textContent.trim();
 const cl=$('#close',r);if(cl)cl.onclick=()=>{if(!st.mood)st.mood='cloud';const c=$('#card',r);c.style.transition='transform .18s';c.style.transform='scale(.985)';setTimeout(()=>{st.closed=true;at(0).mood=st.mood;at(0).text=st.line;draw()},140)};
 const ro=$('#reopen',r);if(ro)ro.onclick=()=>{st.closed=false;draw()}}
/* ---- 2. a year of skies ---- */
function year(){const sel=st.sel!==null?at(st.sel):null;let g=`<div class="ygrid"><div></div>`+MN.map(n=>`<div class="mh">${n.slice(0,2)}</div>`).join('');
 for(let d=1;d<=31;d++){g+=`<div class="dn">${fa(d)}</div>`;for(let m=0;m<12;m++){const x=days.find(y=>y.m===m&&y.d===d);g+=(m<12&&d>ML[m])?'<i></i>':x?`<span data-k="${x.k}">${sky(x,st.sel===x.k?'sel':'')}</span>`:`<i class="tile future"></i>`}}
 g+='</div>';
 return`<div class="scr"><div class="scroll"><div class="yh"><h1>${fa(1405)}</h1><button class="ib" data-go="tonight" aria-label="بستن">${ic('x',22)}</button></div>
 <div class="ysub">${fa(kept)} آسمان نگه داشتی، از ${fa(N)} روزی که گذشته.<br>هر روز، یک آفتاب کوچک.</div>
 ${legend()}${g}<div style="height:${sel?280:60}px"></div></div>
 <div class="sheet ${sel?'':'hid'}" id="sheet">${sel?sheetHtml(sel):''}</div></div>`}
function sheetHtml(x){return`<div class="gr"></div><div class="top">${sky(x)}<div><h3>${dlabel(x)}</h3><div class="m">${M[x.mood]||'بی‌حال‌نوشته'}</div></div></div>
 ${x.text?`<p>${x.text}</p>`:`<p class="ghost">این روز را فقط خودِ برنامه نوشته.</p>`}<div class="f">${foot(x)||'چیزی ثبت نشده'}</div>`}
function wireYear(r){$$('[data-go]',r).forEach(b=>b.onclick=()=>{st.s=b.dataset.go;draw()});
 $$('[data-k]',r).forEach(b=>b.onclick=()=>{const k=+b.dataset.k;st.sel=st.sel===k?null:k;const sc=$('.scroll',r).scrollTop;draw();$('.scroll',$('#phone')).scrollTop=sc})}
/* ---- 3. what brings you back ---- */
function touch(){const rate=st.rate||'';
 return`<div class="scr"><div class="scroll"><div class="hd" style="padding-bottom:0"><h1>چه چیزی برمی‌گرداند</h1></div>
 <div class="cap">۱ · شب، روی قفل صفحه. بی‌آنکه برنامه را باز کنی</div>
 <div class="lock"><div class="clock">${fa('21:00')}</div><div class="dd">یکشنبه ۶ دی</div><div class="notif"><div class="ap"><i><svg viewBox="0 0 40 40" width="18" height="18"><rect width="40" height="40" fill="#3B82F6"/><path d="M12 26A8 8 0 0 1 28 26Z" fill="#fff"/><rect y="26" width="40" height="14" fill="#0B1A2B"/></svg></i>Dawn، الان</div>
  <b id="nt">${rate?'ثبت شد، '+M[rate]:'امروز'}</b><p id="np">${rate?'آسمان امشب ساخته شد. اگه خواستی، خورشید را جابه‌جا کن یا یه خط بنویس.':`${fa(3)} کار و ${fa(4)} عادت انجام شد. چه‌جوری بود؟`}</p>
  <div class="acts">${[['cloud-rain','سخت'],['cloud','معمولی'],['sun','خوب']].map(([k,l])=>`<button data-r="${k}" class="${rate===k?'on':''}">${l}</button>`).join('')}</div></div></div>
 <div class="cap">۲ · روی صفحهٔ اصلی گوشی</div>
 <div class="wall"><div class="w1">${sky({...T0,mood:st.wm||'cloud',has:true})}<span>امشب؟</span></div>
  <div class="w2"><div class="q">امشب چه‌جوری بود؟</div><div class="r">${MOODS.map(k=>`<button data-w="${k}" class="${st.wm===k?'on':''}">${sky({...T0,mood:k,has:true,p:.7})}${M[k]}</button>`).join('')}</div></div></div>
 <div class="cap">۳ · صبح، بالای صفحهٔ عادت‌ها</div>
 <div class="morn" id="morn"><div class="top">${sky(at(-1))}<div><h4>دیروز را ببند</h4><div class="s">${fa(2)} کار و ${fa(4)} عادت. دیروز را خودِ برنامه نوشته.</div></div></div>
  <div class="pick">${MOODS.map(k=>`<button data-p="${k}" class="${st.pm===k?'on':''}">${sky({...at(-1),mood:k})}${M[k]}</button>`).join('')}</div><button class="later">بعداً</button></div>
 <div style="height:40px"></div></div></div>`}
function wireTouch(r){
 $$('[data-r]',r).forEach(b=>b.onclick=()=>{st.rate=b.dataset.r;draw()});
 $$('[data-w]',r).forEach(b=>b.onclick=()=>{st.wm=b.dataset.w;const s=$('.scroll',r).scrollTop;draw();$('.scroll',$('#phone')).scrollTop=s});
 $$('[data-p]',r).forEach(b=>b.onclick=()=>{st.pm=b.dataset.p;const s=$('.scroll',r).scrollTop;draw();$('.scroll',$('#phone')).scrollTop=s})}
/* ---- 4. coming back after days away ---- */
const AW=[{k:-3,mood:null},{k:-2,mood:null},{k:-1,mood:null}];
function away(){const rows=AW.map((a,i)=>{const x={...at(a.k),mood:a.mood};return`<div class="gap ${a.mood?'done':''}"><div class="top">${sky(x)}<div><h4>${dlabel(x)}</h4><div class="s">${foot(x)}</div></div></div>
  <div class="pick">${MOODS.map(k=>`<button data-a="${i}:${k}">${sky({...x,mood:k})}${M[k]}</button>`).join('')}</div></div>`}).join('');
 const left=AW.filter(a=>!a.mood).length;
 return`<div class="scr away"><div class="scroll"><h1>${left?'سه روز گذشت.<br>روزها بی تو هم ثبت شده‌اند.':'همهٔ روزها رنگ گرفتند.'}</h1>
 <div class="lead">${left?'برنامه آنچه را که انجام شد نگه داشته. اگه خواستی، برای هر روز یک حال بچین. اگه نه، همان‌طور می‌ماند.':'آسمان‌هایشان به سال اضافه شد.'}</div>${rows}
 <button class="leave" data-go="tonight">${left?'همین‌طور بماند، برو سراغ امشب':'برو سراغ امشب'}</button>
 <div class="note3">هیچ رشته‌ای نیست که بشکند. روز نوشته‌نشده، فقط آسمانِ کم‌رنگ‌تری است.</div><div style="height:40px"></div></div>${TABS()}</div>`}
function wireAway(r){$$('[data-go]',r).forEach(b=>b.onclick=()=>{st.s=b.dataset.go;draw()});$$('[data-a]',r).forEach(b=>b.onclick=()=>{const[i,k]=b.dataset.a.split(':');AW[+i].mood=k;const s=$('.scroll',r).scrollTop;draw();$('.scroll',$('#phone')).scrollTop=s})}
/* ---- 5. the month as a chapter, and what it shows ---- */
function chapter(){const az=days.filter(x=>x.m===8),cnt={};MOODS.forEach(k=>cnt[k]=az.filter(x=>x.mood===k).length);const kp=az.filter(x=>x.mood).length,tot=az.reduce((a,x)=>[a[0]+x.tasks,a[1]+x.habits,a[2]+x.deep],[0,0,0]);
 return`<div class="scr"><div class="scroll"><div class="hd"><h1>فصلِ ماه</h1><button class="ib" data-go="tonight" aria-label="بستن">${ic('x',22)}</button></div>
 <div class="poster" id="poster"><div class="mo">${MN[8]} ${fa(1405)}</div><h2 contenteditable="true" spellcheck="false">آذرِ نمونه‌کار</h2>
  <div class="pg">${az.map(x=>sky(x)).join('')}</div>
  <div class="bar">${MOODS.filter(k=>cnt[k]).map(k=>`<i style="flex:${cnt[k]};background:${MC[k]}"></i>`).join('')}</div>
  <div class="st"><div><b>${fa(kp)}</b><span>آسمان نگه داشتی</span></div><div><b>${fa(tot[0])}</b><span>کار تمام شد</span></div><div><b>${fa(Math.round(tot[2]/60))}</b><span>ساعت تمرکز</span></div></div>
  <div class="q">«بالاخره فصل سه رو تموم کردم.»<small>خطی که برای نگه‌داشتن علامت زدی، ${fa(24)} آذر</small></div>
  <div class="mk"><svg viewBox="0 0 40 40"><rect width="40" height="40" fill="#3B82F6"/><path d="M12 26A8 8 0 0 1 28 26Z" fill="#fff"/><rect y="26" width="40" height="14" fill="#0B1A2B"/></svg>Dawn</div></div>
 <div class="two"><button class="p">${ic('image',18)}ذخیره به‌صورت تصویر</button><button>${ic('share',18)}اشتراک</button></div>
 <div class="sec"><h2>الگوی ماه</h2></div>
 <p class="pat">روزهایی که <b>پیاده‌روی</b> کردی، ${fa(6)} بار از ${fa(8)} بار «آرام» یا «سرحال» بودی.</p>
 <p class="pat">«گرفته»ترین روزهایت <b>چهارشنبه‌ها</b> بود.</p>
 <div class="note3">الگوها از ۲۱ روز نوشتن به بعد پیدا می‌شوند و فقط روی گوشی حساب می‌شوند.</div><div style="height:40px"></div></div>${TABS()}</div>`}
const S={tonight:{n:'امشب',r:tonight,w:wireTonight},closed:{n:'بسته‌شده',r:tonight,w:wireTonight},year:{n:'آسمان‌های سال',r:year,w:wireYear},touch:{n:'برگرداننده‌ها',r:touch,w:wireTouch},away:{n:'بعد از غیبت',r:away,w:wireAway},chapter:{n:'فصلِ ماه',r:chapter,w:wireTouch}};
function draw(){document.documentElement.classList.toggle('dark',st.dark);if(SHOT)document.documentElement.classList.add('shot');
 if(st.s==='closed'&&!st.closed){st.closed=true;at(0).mood=st.mood||'cloud';st.mood=at(0).mood}
 if(st.s==='tonight'&&Q.get('s')==='closed'&&false)st.closed=false;
 const r=$('#phone'),s=S[st.s];r.innerHTML=DEFS+s.r();s.w(r);
 $('#sw').innerHTML=Object.keys(S).map(k=>`<button data-s="${k}" class="${k===st.s?'on':''}">${S[k].n}</button>`).join('')+`<button id="dk" aria-label="تیره یا روشن">${ic(st.dark?'sun':'moon',18)}</button>`}
$('#sw').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.s){st.s=b.dataset.s;if(st.s==='tonight')st.closed=false;if(st.s==='closed')st.closed=true}if(b.id==='dk')st.dark=!st.dark;draw()};
draw();document.fonts.ready.then(()=>document.documentElement.dataset.ready=1);
