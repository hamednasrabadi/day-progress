
const Q=new URLSearchParams(location.search),SHOT=Q.has('shot');
const fa=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const ic=(n,s=20)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const $=(q,r=document)=>r.querySelector(q),$$=(q,r=document)=>[...r.querySelectorAll(q)];
const MN=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'],ML=[31,31,31,31,31,31,30,30,30,30,30,29];
const WD=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'],WI=['ش','ی','د','س','چ','پ','ج'];
const M={moon:'گرفته','cloud-rain':'به‌هم‌ریخته',cloud:'آرام',sun:'سرحال',heart:'دلگرم'},MOODS=Object.keys(M);
/* the sun is the mood: [radius, centre y] in a 40-unit tile whose horizon is at 26. Heavy = sinking, calm = the Dawn icon, loved = risen and glowing */
const SUN={moon:[9,28.2],'cloud-rain':[9.5,27.2],cloud:[10,26],sun:[10.5,23.9],heart:[11,21.7]};
const MC={heart:'#D58BB0',sun:'#E8B24A',cloud:'#5B93EA','cloud-rain':'#6B62BF',moon:'#7A8798'};
const SKY={heart:['#A9628A','#E7B5CB'],sun:['#D79A2B','#F5D38A'],cloud:['#2F6FDE','#9CC4FF'],'cloud-rain':['#35397F','#7E73C8'],moon:['#465467','#97A4B5'],none:['#A8B6C6','#DCE4EC']};
const ASK=['نمونه‌کار رو فرستادی. چی کمک کرد که بالاخره شد؟','کجای امروز یه نفس راحت کشیدی؟','اگه امروز یه تیتر داشت، چی بود؟','یه چیز کوچیک که امروز توجهت رو جلب کرد؟','چی رو دلت می‌خواد فردا هم داشته باشی؟'];
const LINES=['کف پیاده‌رو پر از برگ خیس بود و نور ماشین‌ها افتاده بود روش.','به یه دوست قدیمی زنگ زدم. قرار بود پنج دقیقه باشه، نیم ساعت شد.','روز شلوغی بود. شب با بابا چای خوردیم و همون کافی بود.','تولد مامان. کیک کج شد، ولی کلی خندیدیم.','خوابم نمی‌برد. فکرم پیش امتحان بود.','کلاس نیم‌ساعت زودتر تموم شد و تا غروب قدم زدم.','برف اومد و کلاس‌ها تعطیل شد.','بالاخره فصل سه رو تموم کردم.'];
/* ---- sample year: 1 Farvardin 1405 to today (6 Dey), written backwards so weekdays are right ---- */
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const R=rng(1405),days=[];
(()=>{let m=9,d=6,w=1;const out=[];while(m>=0){out.push({m,d,w});d--;w=(w+6)%7;if(d<1){m--;if(m>=0)d=ML[m]}}
 out.reverse();const pick=()=>{const x=R()*100;return x<12?'heart':x<38?'sun':x<66?'cloud':x<82?'cloud-rain':'moon'};
 let mi=2;const walk=()=>{const x=R();mi=x<.5?mi:x<.72?Math.min(4,mi+1):x<.94?Math.max(0,mi-1):Math.floor(R()*5);return MOODS[mi]};
 out.forEach((o,i)=>{const k=out.length-1-i,kept=R()<.74;o.k=-k;o.p=.25+R()*.75;o.mood=kept?walk():null;o.has=kept||R()<.5;o.text=kept&&R()<.38?LINES[Math.floor(R()*LINES.length)]:'';o.tasks=Math.round(R()*5);o.habits=Math.round(R()*5);o.deep=Math.round(R()*140);days.push(o)})})();
const N=days.length,DAY=k=>days[N-1+k];
const NN=()=>st.user==='new'?Math.max(2,Math.min(st.ud,N)):N,at=k=>k>0||k<=-NN()?null:days[N-1+k];
Object.assign(DAY(0),{mood:null,has:true,p:.8,tasks:3,habits:4,deep:100,text:''});
Object.assign(DAY(-1),{mood:'cloud',has:true,p:.7,text:'به یه دوست قدیمی زنگ زدم. قرار بود پنج دقیقه باشه، نیم ساعت شد.',tasks:2,habits:4,deep:70});
Object.assign(DAY(-2),{mood:'cloud-rain',has:true,p:.45,text:'روز شلوغی بود. شب با بابا چای خوردیم و همون کافی بود.',tasks:1,habits:2,deep:0});
Object.assign(DAY(-3),{mood:'sun',has:true,p:.9,text:'بالاخره فصل سه رو تموم کردم.',tasks:4,habits:5,deep:150});
Object.assign(DAY(-30),{mood:'heart',has:true,p:.85,text:'کلاس نیم‌ساعت زودتر تموم شد و تا غروب قدم زدم.',tasks:3,habits:4,deep:60});
days.forEach((o,i)=>{if(o.k<0&&!o.mood&&o.has&&i%3===0&&!o.text)o.text=LINES[i%LINES.length];if(o.text&&o.k<0){const h=(i*7)%10;o.media=h<2?['photo']:h===2?['voice']:h===3?['photo','voice']:h===4?['video']:h===5?['photo','photo']:[]}});
Object.assign(DAY(-1),{media:['photo','voice']});Object.assign(DAY(-3),{media:['photo']});Object.assign(DAY(-30),{media:['voice']});
days.forEach((o,i)=>{const t=new Date(Date.UTC(2026,2,21+i));o.g={y:t.getUTCFullYear(),m:t.getUTCMonth(),d:t.getUTCDate()}});
const keptN=()=>days.slice(N-NN()).filter(x=>x.mood).length;
const MG=['ژانویه','فوریه','مارس','آوریل','مه','ژوئن','ژوئیه','اوت','سپتامبر','اکتبر','نوامبر','دسامبر'],MGS=['ژان','فور','مار','آور','مه','ژون','ژوی','اوت','سپت','اکت','نوا','دسا'],MLG=[31,28,31,30,31,30,31,31,30,31,30,31];
const cg=()=>st.cal==='g',mo=x=>cg()?MG[x.g.m]:MN[x.m],dd=x=>cg()?x.g.d:x.d,yr=()=>fa(cg()?2026:1405),mkey=x=>cg()?x.g.m:x.m;
const dlabel=x=>`${WD[x.w]} ${fa(dd(x))} ${mo(x)}`,foot=x=>[x.tasks?`${fa(x.tasks)} کار`:'',x.habits?`${fa(x.habits)} عادت`:'',x.deep?`${fa(Math.floor(x.deep/60))}:${fa(String(x.deep%60).padStart(2,'0'))} تمرکز`:''].filter(Boolean).map(t=>`<span style="margin-inline-end:12px;display:inline-block">${t}</span>`).join('')+(x.media&&x.media.length?`<span class="mi">${x.media.map(m=>ic(m==='photo'?'image':m==='voice'?'mic':'video',13)).join('')}</span>`:'');
/* ---- the sky of a day: the app's own icon, made small. sky = mood, sun = how much got done, sea = navy ---- */
const wdot=t=>(t.text||(t.k===0&&(st.line||st.media.length)))?'<circle class="wd" cx="33.5" cy="6.5" r="3"/>':'';
function sky(x,cls=''){const t=x&&x.k===0&&!x.mood&&st.time!=='morning'&&st.mood?{...x,mood:st.mood}:x;
 if(!t)return`<i class="tile future ${cls}"></i>`;
 if(t.mood==='neutral')return`<i class="tile ${cls}"><svg viewBox="0 0 40 40"><rect width="40" height="40" fill="#A5B1BF"/><circle cx="20" cy="26" r="10" fill="#fff"/><rect y="26" width="40" height="14" fill="#6F7D8E"/></svg></i>`;
 if(!t.mood)return`<i class="tile empty ${cls}"><svg viewBox="0 0 40 40"><rect class="es" width="40" height="40"/><circle class="eu" cx="20" cy="26" r="10"/><rect class="ee" y="26" width="40" height="14"/>${wdot(t)}</svg></i>`;
 const m=t.mood,s=specOf(m),[r,cy]=SUN[m];let a='',z='';
 if(s.glow)a+=`<circle cx="20" cy="${cy}" r="${(r*s.glow[0]).toFixed(1)}" fill="url(#r-${m})"/>`;
 for(const[k,al]of(s.bands||[]))a+=`<circle cx="20" cy="${cy}" r="${(r*k).toFixed(1)}" fill="rgb(${s.bandc||'255,255,255'})" fill-opacity="${al}"/>`;
 if(s.star)a+=`<path d="M7 5.2Q7 8 9.8 8Q7 8 7 10.8Q7 8 4.2 8Q7 8 7 5.2Z" fill="#fff" fill-opacity=".95"/>`;
 for(const[k,al]of(s.rings||[]))a+=`<circle cx="20" cy="${cy}" r="${(r*k).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity="${al}" stroke-width=".6"/>`;
 if(s.rays)for(let i=0;i<11;i++){const an=Math.PI*(1+i/10),c=Math.cos(an),sn=Math.sin(an);a+=`<line x1="${(20+c*r*1.28).toFixed(2)}" y1="${(cy+sn*r*1.28).toFixed(2)}" x2="${(20+c*r*1.58).toFixed(2)}" y2="${(cy+sn*r*1.58).toFixed(2)}" stroke="#fff" stroke-opacity="${s.rays}" stroke-width="1" stroke-linecap="round"/>`}
 if(s.refl){const f=s.refl;z=f[0]==='road'?`<polygon points="${(20-r*.35).toFixed(1)},26 ${(20+r*.35).toFixed(1)},26 ${(20+r*1.1).toFixed(1)},40 ${(20-r*1.1).toFixed(1)},40" fill="url(#f-${m})"/>`:f[0]==='glit'?[[27.4,1.5,1],[30.3,1.1,.8],[33,.75,.6],[35.4,.4,.45]].map(([y,w,o])=>`<rect x="${(20-r*w/2).toFixed(1)}" y="${y}" width="${(r*w).toFixed(1)}" height="1.1" rx=".55" fill="rgb(${f[1]})" fill-opacity="${(f[2]*o).toFixed(2)}"/>`).join(''):f[0]==='col'?`<ellipse cx="20" cy="26" rx="${(r*.8).toFixed(1)}" ry="12" fill="url(#f-${m})" clip-path="url(#cs)"/>`:`<circle cx="20" cy="${(52-cy).toFixed(1)}" r="${r}" fill="rgb(${f[1]})" fill-opacity="${f[2]}" clip-path="url(#cm)"/>`}
 return`<i class="tile ${cls}"><svg viewBox="0 0 40 40"><rect width="40" height="40" fill="url(#k-${m})"/>${a}<circle cx="20" cy="${cy}" r="${r}" fill="url(#u-${m})"/><rect y="26" width="40" height="14" fill="#0B1A2B"/>${z}${wdot(t)}</svg></i>`}
const legend=()=>`<div class="legend">${MOODS.map(k=>`<i><span class="lt">${sky({mood:k,has:true,k:-5})}</span>${M[k]}</i>`).join('')}<i><span class="lt">${sky({mood:null,k:-5})}</span>بدون ثبت</i><i><span class="lt">${sky({mood:'cloud',has:true,k:-5,text:'x'})}</span>نوشته دارد</i></div>`;
const LAB=Q.has('lab')||!!window.LABBUILD;
const VAR={sun:Q.get('vs')||'b',heart:Q.get('vh')||'i'};
const mix=(a,b,t=.5)=>{const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),x=p(a),y=p(b);return'#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')};
const BASE={moon:{sky:['#465467','#97A4B5']},'cloud-rain':{sky:['#35397F','#7E73C8']},cloud:{sky:['#2F6FDE','#9CC4FF']},sun:{sky:['#D79A2B','#F5D38A']},heart:{sky:['#A9628A','#E7B5CB']}};
/* the two bright moods have room to play: light, warmth, a reflection. sky 2 or 3 stops, sunc = sun gradient, glow [size,rgb,alpha], bands [[size,alpha]] outer to inner, rays alpha, rings, refl [type,rgb,alpha] */
const VSPEC={sun:{
  a:{sky:['#E4A23A','#F6C971','#FCEBBE'],sunc:['#FFFFFF','#FFEFC9'],glow:[2.3,'255,238,196',.6],refl:['glit','255,238,185',.9]},
  b:{sky:['#E8A838','#F6CC78'],sunc:['#FFFFFF','#FFF1D2'],bands:[[1.95,.12],[1.6,.17],[1.28,.26]]},
  c:{sky:['#DF9A26','#F7D07C'],sunc:['#FFFFFF','#FFEBC0'],rays:.7}},
 heart:{
  a:{sky:['#A9558A','#D88AA6','#F7CBCF'],sunc:['#FFFFFF','#FFE4E8'],glow:[2.3,'255,214,224',.6],refl:['glit','255,214,226',.9]},
  b:{sky:['#B0608D','#F0B9C8'],sunc:['#FFFFFF','#FFE8EC'],refl:['mir','255,174,200',.5]},
  c:{sky:['#A9628A','#E7B5CB'],sunc:['#FFFFFF','#FFE6EA'],rings:[[1.5,.55],[1.95,.34],[2.45,.2]]},
  d:{sky:['#A9558A','#D88AA6','#F7CBCF'],sunc:['#FFFFFF','#FFE4E8'],bands:[[1.95,.1],[1.6,.15],[1.28,.22]],refl:['mir','255,184,206',.5]},
  e:{sky:['#9E4F8E','#E391A6','#FFD6B8'],sunc:['#FFFFFF','#FFEBDD']},
  f:{sky:['#8F4A8E','#DB7A92','#F8BC7E'],sunc:['#FFFFFF','#FFEEDC'],glow:[2.2,'255,226,176',.55],refl:['glit','255,226,176',.9]},
  g:{sky:['#A9558A','#D88AA6','#F7CBCF'],sunc:['#FFFFFF','#FFEAD9'],bands:[[1.95,.16],[1.6,.2],[1.28,.3]],bandc:'255,216,176'},
  h:{sky:['#A9558A','#D88AA6','#F7CBCF'],sunc:['#FFFFFF','#FFE4E8'],glow:[2.3,'255,214,224',.55],refl:['road','255,226,234',.55]},
  i:{sky:['#A9558A','#D88AA6','#F7CBCF'],sunc:['#FFFFFF','#FFE4E8'],glow:[2.3,'255,214,224',.55],star:1},
  j:{sky:['#7B3A80','#C5628F','#F3A6B2'],sunc:['#FFFFFF','#FFE2E6'],glow:[2.4,'255,190,208',.6],refl:['glit','255,196,214',.9]}}};
const VNAME={sun:{x:'فعلی',a:'ساعت طلایی',b:'نوارهای نور',c:'پرتوها'},heart:{x:'فعلی',a:'سپیدهٔ رز',b:'بازتاب',c:'موج‌ها',d:'نور و آب',e:'نخستین نور',f:'رز و طلا',g:'نوارهای گرم',h:'جادهٔ نور',i:'ستارهٔ صبح',j:'رز عمیق'}};
const specOf=m=>{const v=VAR[m]&&VAR[m]!=='x'?(VSPEC[m]||{})[VAR[m]]:null,s={sky:BASE[m].sky,sunc:['#FFFFFF','#E4EDFB'],...(v||{})};if(s.sky.length===2)s.sky=[s.sky[0],mix(s.sky[0],s.sky[1]),s.sky[1]];return s};
function specVars(m){const s=specOf(m),o={'--sk1':s.sky[0],'--skm':s.sky[1],'--sk2':s.sky[2],'--su1':s.sunc[0],'--su2':s.sunc[1]},g=s.glow;
 o['--gk']=g?g[0]:1;o['--gc']=g?g[1]:'255,255,255';o['--go']=g?g[2]:0;
 const b=[...(s.bands||[])].reverse();for(let i=0;i<3;i++){o['--bs'+(i+1)]=b[i]?(b[i][0]-1).toFixed(2):0;o['--ba'+(i+1)]=b[i]?b[i][1]:0}
 o['--yo']=s.rays||0;o['--bc']=s.bandc||'255,255,255';o['--so']=s.star?.95:0;const rg=s.rings||[],rk=rg.length?rg[rg.length-1][0]+.15:2.5;o['--rk']=rk;
 for(let i=0;i<3;i++){o['--p'+(i+1)]=rg[i]?(rg[i][0]/rk*100).toFixed(2)+'%':'0%';o['--q'+(i+1)]=rg[i]?rg[i][1]:0}
 const f=s.refl;o['--rc']=f?f[1]:'255,255,255';o['--ro']=f?f[2]:0;return o}
const specStyle=m=>Object.entries(specVars(m)).map(([k,v])=>k+':'+v).join(';');
const rfClass=m=>{const f=specOf(m).refl;return f?'rf-'+f[0]:''};
const stops=a=>a.map((c,i)=>`<stop offset="${(i/(a.length-1)).toFixed(2)}" stop-color="${c}"/>`).join('');
const defs=()=>`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><clipPath id="cs"><rect y="26" width="40" height="14"/></clipPath><clipPath id="cm"><rect y="26" width="40" height="3.4"/><rect y="30.6" width="40" height="2.8"/><rect y="34.6" width="40" height="2"/></clipPath>${MOODS.map(m=>{const s=specOf(m),f=s.refl,g=s.glow;return`<linearGradient id="k-${m}" x1="0" y1="0" x2="0" y2="1">${stops(s.sky)}</linearGradient><linearGradient id="u-${m}" x1="0" y1="0" x2="0" y2="1">${stops(s.sunc)}</linearGradient>`+(g?`<radialGradient id="r-${m}"><stop offset="0" stop-color="rgb(${g[1]})" stop-opacity="${g[2]}"/><stop offset="1" stop-color="rgb(${g[1]})" stop-opacity="0"/></radialGradient>`:'')+(f&&f[0]==='road'?`<linearGradient id="f-${m}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${f[1]})" stop-opacity="${f[2]}"/><stop offset="1" stop-color="rgb(${f[1]})" stop-opacity="0"/></linearGradient>`:f?`<radialGradient id="f-${m}"><stop offset="0" stop-color="rgb(${f[1]})" stop-opacity="${f[2]}"/><stop offset="1" stop-color="rgb(${f[1]})" stop-opacity="0"/></radialGradient>`:'')}).join('')}</defs></svg>`;
const labbar=()=>`<div class="lab">${[['sun','سرحال'],['heart','دلگرم']].map(([m,n])=>`<div><b>${n}</b>${(m==='heart'?['x','a','e','f','g','h','i','j']:['x','a','b','c']).map(v=>`<button data-lv="${m}:${v}" class="${VAR[m]===v?'on':''}">${v==='x'?'فعلی':v.toUpperCase()}</button>`).join('')}<span>${VNAME[m][VAR[m]]}</span></div>`).join('')}</div>`;
const TABS=()=>`<nav class="tabs"><span>${ic('repeat',22)}</span><span>${ic('check-square',22)}</span><span>${ic('award',22)}</span><span class="on">${ic('file-text',22)}یادداشت‌ها</span></nav>`;
const DOC='به یه دوست قدیمی زنگ زدم. قرار بود پنج دقیقه باشه، نیم ساعت شد.\nاز وقتی رفته بود شهر دیگه، این اولین باره که این‌طور بی‌هدف حرف می‌زنیم. چیزهایی یادم اومد که فکر می‌کردم یادم رفته.\nشب با چای نشستم و یه ویس برای خودم گذاشتم که یادم بمونه.';
const STK={sun:'<svg viewBox="0 0 24 24" width="26" height="26"><circle cx="12" cy="12" r="6" fill="#E8B24A"/></svg>',star:'<svg viewBox="0 0 24 24" width="26" height="26"><path d="M12 2Q12 12 22 12Q12 12 12 22Q12 12 2 12Q12 12 12 2Z" fill="#5B93EA"/></svg>',heart:'<svg viewBox="0 0 24 24" width="26" height="26"><path d="M12 21S3 14.5 3 8.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 9 2.5C21 14.5 12 21 12 21Z" fill="#D58BB0"/></svg>',cloud:'<svg viewBox="0 0 24 24" width="26" height="26"><path d="M7 18a4.5 4.5 0 1 1 1-8.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18Z" fill="#9CC4FF"/></svg>',moon:'<svg viewBox="0 0 24 24" width="26" height="26"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" fill="#7A8798"/></svg>'};
const st={s:(Q.get('s')==='closed'?'tonight':Q.get('s'))||'tonight',time:Q.get('t')||'evening',intent:Q.get('i')||'open',itext:'',edit:Q.has('e'),seal:Q.get('seal')==='1'?'on':'off',unl:false,pl:Q.get('pl')==='1',pw:Q.get('pw')==='1',cal:Q.get('cal')||'j',ni:+Q.get('ni')||1,nt:+Q.get('nt')||1260,user:Q.get('u')||'old',ud:+Q.get('ud')||4,dk:Q.has('k')?+Q.get('k'):-1,dedit:Q.has('de'),wk:0,hist:[],rec:0,y:{view:Q.get('yv')||'grid',f:Q.get('yf')||'all',q:Q.get('q')||'',search:Q.has('q')},media:Q.get('d')==='1'?[{t:'photo'},{t:'voice',d:'۰:۴۲'}]:[],doc:Q.get('d')==='1'?DOC:'',lock:Q.get('lk')==='1',tray:Q.get('tray')==='1',ymood:Q.get('y')||null,dark:Q.get('dark')==='1',mood:Q.has('m')?(Q.get('m')||null):(LAB?'sun':null),q:0,line:Q.get('line')||'',closed:false,sel:Q.has('sheet')?+Q.get('sheet'):null};
const T0=at(0);if(st.mood)at(0).mood=st.mood;
const SKYH=128,U=SKYH/26;
const sunAt=t=>{const i=Math.max(0,Math.min(3,Math.floor(t))),f=t-i,a=SUN[MOODS[i]],b=SUN[MOODS[i+1]];return{sr:(a[0]+(b[0]-a[0])*f),sh:(26-(a[1]+(b[1]-a[1])*f)),hl:0}};
const sunVars=t=>{const s=sunAt(t);return`--sr:calc(${s.sr.toFixed(2)} * var(--U));--sh:calc(${s.sh.toFixed(2)} * var(--U));--hl:${s.hl.toFixed(2)};--t:${t.toFixed(2)}`};

/* ---- navigation: a stack, so Back returns to where you came from; stepping between days replaces instead of pushes ---- */
const nav=(s,o={})=>{st.hist.push({s:st.s,dk:st.dk,wk:st.wk,sel:st.sel,y:{...st.y}});Object.assign(st,{s},o);draw()};
const navBack=()=>{const h=st.hist.pop();if(h){st.s=h.s;st.dk=h.dk;st.wk=h.wk;st.sel=h.sel;st.y=h.y}else st.s='tonight';draw()};
const openDay=k=>{if(k>=0)nav('tonight');else nav('day',{dk:k,dedit:false})};
function wireNav(r){$$('[data-open]',r).forEach(b=>b.onclick=e=>{e.stopPropagation();openDay(+b.dataset.open)});$$('[data-nb]',r).forEach(b=>b.onclick=navBack)}
const LAYERS=`<div class="glow"></div><svg class="star" viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0-9Q0 0 9 0Q0 0 0 9Q0 0-9 0Q0 0 0-9Z" fill="#fff"/></svg><div class="rings"></div><svg class="rays" viewBox="-100 -100 200 200" aria-hidden="true">${Array.from({length:11},(_,i)=>{const a=Math.PI*(1+i/10),c=Math.cos(a),s=Math.sin(a);return`<line x1="${(c*79).toFixed(1)}" y1="${(s*79).toFixed(1)}" x2="${(c*97).toFixed(1)}" y2="${(s*97).toFixed(1)}" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>`}).join('')}</svg><div class="sun" id="sun"></div>`;
const mkDial=(label,mood,done)=>{const i=MOODS.indexOf(mood),t=i<0?2:i;return`<div class="dialw ${done?'done':''}" id="dialw"><div class="dialtop"><span class="lbl">${label}</span><span class="rt"><span class="v" id="mv">${mood?M[mood]+`<small class="ok">${ic('check',13)}ثبت شد</small>`:'خورشید را جابه‌جا کن'}</span><button class="chg" id="chg">تغییر</button></span></div><div class="dialbody">
  <div class="sl ${mood?'':'idle'}" id="dial" role="slider" tabindex="0" aria-label="حال" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${t}" aria-valuetext="${mood?M[mood]:''}" style="${sunVars(t)};--kc:${mood?MC[mood]:'#B6C2D0'}"><div class="rail"></div><div class="fill"></div>${MOODS.map((k,j)=>`<i class="dt2 ${j<=i?'on':''}" style="right:${10+20*j}%"></i>`).join('')}<div class="knob" id="knob"><b></b></div></div>
  <div class="dnames" id="dn">${MOODS.map((k,j)=>`<button data-i="${j}" class="${j===i?'on':''}">${M[k]}</button>`).join('')}</div></div></div>`};
const autoOf=x=>`<i title="کار">${ic('check-square',15)}${fa(x.tasks)}</i><i title="عادت">${ic('repeat',15)}${fa(x.habits)}/${fa(5)}</i><i title="تمرکز">${ic('clock',15)}${fa(Math.floor(x.deep/60))}:${fa(String(x.deep%60).padStart(2,'0'))}</i>`;
const relDay=k=>k===0?'امروز':k===-1?'دیروز':`${fa(-k)} روز پیش`;
function dayScr(){const k=st.dk,x=at(k);if(!x){st.s='tonight';return tonight()}
 const mood=x.mood,done=!!mood&&!st.dedit,t=mood?MOODS.indexOf(mood):2,wk0=k-x.w;
 const first=at(Math.max(wk0,1-NN())),last=at(Math.min(wk0+6,0)),wlab=mkey(first)===mkey(last)?`${fa(dd(first))} تا ${fa(dd(last))} ${mo(last)}`:`${fa(dd(first))} ${mo(first)} تا ${fa(dd(last))} ${mo(last)}`;
 let logged=0,cnt=0;const strip=[0,1,2,3,4,5,6].map(j=>{const kk=wk0+j,y=kk>0||kk<1-NN()?null:at(kk);if(y){cnt++;if(y.mood)logged++}return`<button class="wcell ${kk===k?'cur':''}" ${y?`data-day="${kk}"`:'disabled'} aria-label="${y?dlabel(y):''}"><span>${WI[j]}</span><div class="wt">${sky(y?(kk===0?{...y,k:0}:y):null)}</div><em>${y?fa(y.d):''}</em></button>`}).join('');
 const card=`<div class="card ${mood?'m-'+mood+' '+rfClass(mood):'unset'} ${done?'done':''}" id="card" style="${sunVars(t)};${specStyle(mood||'cloud')}"><div class="sky">${LAYERS}</div><div class="sea"><div class="rf"><i></i><i></i><i></i><i></i></div><div class="dt"><b>${fa(dd(x))} ${mo(x)}</b><span>${WD[x.w]}</span></div><div class="auto">${autoOf(x)}</div></div></div>`;
 const dial=mkDial(mood?'آن روز چه‌جوری بود؟':'این روز را چه‌جوری یادت می‌آید؟',mood,done);
 const med=(x.media||[]).map(m=>`<span class="chip ro">${ic(m==='photo'?'image':m==='voice'?'mic':'video',15)}<em>${m==='photo'?'عکس':m==='voice'?'ویس':'ویدیو'}</em></span>`).join('');
 const body=`<div class="dbody">${x.text?`<p class="dtx">${x.text}</p>`:`<p class="dtx ghost">${mood||x.has?'برای این روز چیزی ننوشتی.':'این روز خالی مانده.'}</p>`}<div class="dfoot">${med?`<div class="chips">${med}</div>`:'<span></span>'}<button class="swap2" data-edit="${k}">${ic('edit-3',15)}${x.text?'ویرایش':'بنویس'}</button></div></div>`;
 const prevOk=k>1-NN(),anim=st.anim||'';st.anim='';
 return`<div class="scr"><div class="dhd"><button class="ib" data-nb aria-label="برگشت">${ic('x',22)}</button><div class="dnavw"><button class="ib sm" data-step="-1" ${prevOk?'':'disabled'} aria-label="روز قبل">${ic('chevron-right',20)}</button><div class="dtitle"><b>${dlabel(x)}</b><span>${relDay(k)}</span></div><button class="ib sm" data-step="1" aria-label="روز بعد">${ic('chevron-left',20)}</button></div><button class="pill2" data-open="0">امروز</button></div>
 <div class="wkh"><button class="ib sm" data-wkstep="-7" ${wk0>1-NN()?'':'disabled'} aria-label="هفتهٔ قبل">${ic('chevron-right',18)}</button><div><b>هفتهٔ ${wlab}</b><span>${fa(logged)} از ${fa(cnt)} آسمان</span></div><button class="ib sm" data-wkstep="7" ${wk0+7<=0?'':'disabled'} aria-label="هفتهٔ بعد">${ic('chevron-left',18)}</button></div><div class="wstrip">${strip}</div>
 <div class="scroll" id="dsc"><div class="dayc ${anim}">${card}${dial}${body}</div></div></div>`}
function wireDay(r){const k=st.dk;
 const go=(nk,anim)=>{if(nk>0||nk<1-NN())return;if(nk===0){st.s='tonight';draw();return}st.dk=nk;st.dedit=false;st.anim=anim;draw()};
 $$('[data-step]',r).forEach(b=>b.onclick=()=>go(k+ +b.dataset.step,+b.dataset.step<0?'fr':'fl'));
 $$('[data-day]',r).forEach(b=>b.onclick=()=>{const nk=+b.dataset.day;go(nk,nk<k?'fr':'fl')});
 $$('[data-wkstep]',r).forEach(b=>b.onclick=()=>{const d=+b.dataset.wkstep;go(Math.min(0,Math.max(1-NN(),k+d)),d<0?'fr':'fl')});
 $$('[data-edit]',r).forEach(b=>b.onclick=()=>nav('write',{wk:+b.dataset.edit}));
 const sc=$('#dsc',r);if(sc){let sx=null,sy=0;sc.onpointerdown=e=>{if(e.target.closest('.sl,button,.wstrip'))return;sx=e.clientX;sy=e.clientY};sc.onpointerup=e=>{if(sx===null)return;const dx=e.clientX-sx,dy=e.clientY-sy;sx=null;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.6)go(k+(dx<0?-1:1),dx<0?'fr':'fl')}}
 wireDial(r,{get:()=>at(k).mood,set:m=>{at(k).mood=m},key:'dedit',after:()=>{const c=$('.wcell.cur .wt',r);if(c)c.innerHTML=sky(at(k))}})}
if(!window.__dayKeys){window.__dayKeys=1;document.addEventListener('keydown',e=>{if(st.s!=='day'||e.target.closest('input,[contenteditable],.sl'))return;const d=e.key==='ArrowRight'?-1:e.key==='ArrowLeft'?1:0;if(!d)return;const nk=st.dk+d;if(nk>0||nk<1-NN())return;if(nk===0){st.s='tonight';draw();return}st.dk=nk;st.dedit=false;st.anim=d<0?'fr':'fl';draw()})}
/* ---- 1. tonight ---- */
function wkgrid(){let h=WI.map(x=>`<div class="h">${x}</div>`).join('');const nu=st.user==='new';let k0=-29;if(nu){k0=Math.max(-29,-(NN()-1)-DAY(-(NN()-1)).w)}
 for(let k=k0;k<=5;k++){const x=at(k);h+=x?`<button class="wkb" data-open="${k}" aria-label="${dlabel(x)}">${sky(x,k===0?'today':'')}</button>`:(k<0?'<i class="tile before"></i>':sky(null,''))}return`<div class="wk">${h}</div>`}
const INTENT='فرستادن نمونه‌کار',Y0=DAY(-1).mood;
const TIMES={morning:{n:'صبح',h:'۸:۳۰'},day:{n:'ظهر',h:'۱۴:۰۰'},evening:{n:'شب',h:'۲۱:۴۰'}};
const ASKG=['اگه امروز یه تیتر داشت، چی بود؟','کجای امروز یه نفس راحت کشیدی؟','یه چیز کوچیک که امروز توجهت رو جلب کرد؟','چی رو دلت می‌خواد فردا هم داشته باشی؟'];
const AUTO={morning:`<i title="کار">${ic('check-square',15)}${fa(3)}</i><i title="عادت">${ic('repeat',15)}${fa(5)}</i>`,day:`<i title="کار">${ic('check-square',15)}${fa(1)}/${fa(3)}</i><i title="عادت">${ic('repeat',15)}${fa(2)}/${fa(5)}</i><i title="تمرکز">${ic('clock',15)}۰:${fa(40)}</i>`,evening:`<i title="کار">${ic('check-square',15)}${fa(3)}/${fa(3)}</i><i title="عادت">${ic('repeat',15)}${fa(4)}/${fa(5)}</i><i title="تمرکز">${ic('clock',15)}${fa(1)}:${fa(40)}</i>`};
const proto=()=>`<span>فقط در این نمونه</span><div><b>تقویم</b>${[['j','شمسی'],['g','میلادی']].map(([k,n])=>`<button data-cal="${k}" class="${st.cal===k?'on':''}">${n}</button>`).join('')}</div><div><b>کاربر</b>${[['old',0,'قدیمی'],['new',4,'روز ۴'],['new',18,'روز ۱۸'],['new',60,'روز ۶۰']].map(([u,n,l])=>`<button data-us="${u}:${n}" class="${st.user===u&&(u==='old'||st.ud===n)?'on':''}">${l}</button>`).join('')}</div><div><b>قفل دفتر</b>${[['off','باز'],['on','قفل']].map(([k,n])=>`<button data-seal="${k}" class="${st.seal===k?'on':''}">${n}</button>`).join('')}</div>${st.s==='tonight'?`<div><b>ساعت</b>${Object.keys(TIMES).map(k=>`<button data-tm="${k}" class="${st.time===k?'on':''}">${TIMES[k].n} ${TIMES[k].h}</button>`).join('')}</div><div><b>برنامه</b>${[['open','علامت نخورده'],['done','انجام شد'],['skipped','نشد'],['none','ندارم']].map(([k,n])=>`<button data-it="${k}" class="${st.intent===k?'on':''}">${n}</button>`).join('')}</div><div><b>تعداد</b>${[1,3].map(n=>`<button data-ni="${n}" class="${st.ni===n?'on':''}">${fa(n)} مورد</button>`).join('')}</div>`:''}`;
function tonight(){const lkd=st.seal==='on'&&!st.unl;const c=false,tm=st.time,mood=tm==='morning'?null:st.mood,i=MOODS.indexOf(mood),t=i<0?2:i;if(at(-1))at(-1).mood=tm==='morning'?st.ymood:Y0;
 const done=!!mood&&!st.edit&&tm!=='morning';const dial=`<div class="dialw ${done?'done':''}" id="dialw"><div class="dialtop"><span class="lbl">${tm==='day'?'الان حالت چطوره؟':'امروز چه‌جوری بود؟'}</span><span class="rt"><span class="v" id="mv">${mood?M[mood]+`<small class="ok">${ic('check',13)}ثبت شد</small>`:'خورشید را جابه‌جا کن'}</span><button class="chg" id="chg">تغییر</button></span></div><div class="dialbody">
  <div class="sl ${mood?'':'idle'}" id="dial" role="slider" tabindex="0" aria-label="حال امشب" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${t}" aria-valuetext="${mood?M[mood]:''}" style="${sunVars(t)};--kc:${mood?MC[mood]:'#B6C2D0'}"><div class="rail"></div><div class="fill"></div>${MOODS.map((k,j)=>`<i class="dt2 ${j<=i?'on':''}" style="right:${10+20*j}%"></i>`).join('')}<div class="knob" id="knob"><b></b></div></div>
  <div class="dnames" id="dn">${MOODS.map((k,j)=>`<button data-i="${j}" class="${j===i?'on':''}">${M[k]}</button>`).join('')}</div></div></div>`;
 const cm=mood||'cloud',card=`<div class="card ${mood?'m-'+mood+' '+rfClass(mood):''} ${mood||c?'':'unset'} ${done?'done':''}" id="card" style="${sunVars(t)};${specStyle(cm)}"><div class="sky"><button class="cnav" data-open="-1">${ic('chevron-right',14)}دیروز</button><div class="glow"></div><svg class="star" viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0-9Q0 0 9 0Q0 0 0 9Q0 0-9 0Q0 0 0-9Z" fill="#fff"/></svg><div class="rings"></div><svg class="rays" viewBox="-100 -100 200 200" aria-hidden="true">${Array.from({length:11},(_,i)=>{const a=Math.PI*(1+i/10),c=Math.cos(a),s=Math.sin(a);return`<line x1="${(c*79).toFixed(1)}" y1="${(s*79).toFixed(1)}" x2="${(c*97).toFixed(1)}" y2="${(s*97).toFixed(1)}" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>`}).join('')}</svg><div class="sun" id="sun"></div>${c?`<div class="closedtag">${ic('check',14)}بسته شد</div>`:''}</div>
  <div class="sea"><div class="rf"><i></i><i></i><i></i><i></i></div><div class="dt"><b>${fa(dd(at(0)))} ${mo(at(0))}</b><span>${WD[at(0).w]}</span></div><div class="auto">${AUTO[tm]}</div></div></div>`;
 const IT=st.itext||INTENT,it=st.intent;
 const ichip=(tick)=>it==='none'?'':tick?`<button class="intent tick ${it==='done'?'on':''}" id="tick" aria-pressed="${it==='done'}"><span class="tk ${it==='done'?'on':''}">${ic('check',15)}</span><span class="itx"><small>${it==='done'?'برنامهٔ روز، انجام شد':'برنامهٔ روز'}${st.ni>1?'، '+fa(it==='done'?1:0)+' از '+fa(st.ni):''}</small><b>${IT}</b></span></button>`:`<div class="intent ev"><span class="tk ${it==='done'?'on':''}">${it==='done'?ic('check',14):''}</span><span>نیت امروز: <b>${IT}</b>${it==='open'?'':`<em class="res">${it==='done'?'، انجام شد':'، نشد'}</em>`}</span>${it==='open'?`<span class="mk"><button data-mk="done">انجام شد</button><button data-mk="skipped">نشد</button></span>`:`<button class="undo" data-mk="open">تغییر</button>`}</div>`;
 const iin=`<div class="say intentin"><div class="in" contenteditable="true" id="intl" data-ph="${tm==='morning'?'امروز چی مهمه؟ یه خط':'هنوز برنامه‌ای برای امروز نگذاشتی. اگه خواستی بنویس'}"></div></div>`;
 const saved=`<div class="fine4">روز ساعت ۴ صبح خودش بسته می‌شود.</div>`;
 const recChip=st.rec?`<span class="chip rec"><i class="rd"></i><em id="rt">۰:۰۰</em><button data-stop aria-label="توقف">${ic('pause',13)}</button></span>`:'';
 const chips=()=>st.media.length||st.rec?`<div class="chips">${recChip}${st.media.map((m,j)=>`<span class="chip ${m.t}">${m.t==='photo'?`<i class="ph p${j%3}"></i>`:m.t==='voice'?`${ic('play',13)}<em>${m.d||'۰:۱۲'}</em>`:m.t==='video'?`${ic('video',13)}<em>۰:۱۸</em>`:`<b class="stk">${STK[m.k]}</b>`}<button data-rm="${j}" aria-label="حذف">${ic('x',12)}</button></span>`).join('')}</div>`:'';
 const say=`<div class="sayw"><div class="say"><button class="ib" id="cam" aria-label="عکس">${ic('camera',22)}</button><div class="in" contenteditable="true" id="line" data-ph="${tm==='day'?'یه خط از الان…':'یه خط برای امشب…'}">${st.line}</div><button class="ib mic ${st.rec?'on':''}" id="mic" aria-label="${st.rec?'توقف ضبط':'ضبط صدا'}">${ic(st.rec?'pause':'mic',22)}</button><button class="ib" id="more" aria-label="بنویس بیشتر" title="بنویس بیشتر">${ic('maximize-2',20)}</button></div>${chips()}</div>`;
 const q0=it==='done'?`«${IT}» انجام شد. چی کمک کرد؟`:it==='skipped'?`«${IT}» امروز پیش نرفت، و اشکالی نداره. چی سر راهش بود؟`:it==='open'?`برنامه‌ات امروز «${IT}» بود. چطور شد؟`:ASKG[0];
 const qtext=st.q===0?q0:ASKG[st.q%ASKG.length];
 const ia=it==='open'?`<div class="ia"><button data-mk="done" class="pri">${ic('check',14)}انجام شد</button><button data-mk="skipped">نشد</button></div>`:'';
 const ask=`<div class="ask"><p id="qt">${qtext}</p><span class="tools">${it==='done'||it==='skipped'?`<button class="swap" data-mk="open" aria-label="برگرداندن" title="برگرداندن">${ic('rotate-ccw',15)}</button>`:''}<button class="swap" id="swap" aria-label="سؤال دیگر" title="سؤال دیگر">${ic('refresh-cw',15)}</button></span></div>`;
 const yest=st.ymood?`<div class="echo yd"><div style="width:44px;flex:none">${sky({k:-1,mood:st.ymood})}</div><div><span class="lbl">دیروز${at(-1)?'، '+fa(dd(at(-1)))+' '+mo(at(-1)):''}</span><p>${M[st.ymood]}. ثبت شد.</p></div></div>`
  :`<div class="yest"><span class="lbl">دیروز${at(-1)?'، '+fa(dd(at(-1)))+' '+mo(at(-1)):''}</span><p>دیروز چه‌جوری بود؟</p><div class="ytiles">${MOODS.map(k=>`<button data-y="${k}"><div class="yt">${sky({k:-5,mood:k})}</div>${M[k]}</button>`).join('')}</div></div>`;
 let intent='',mid='';
 if(tm==='morning'){mid=`${it==='none'?iin:ichip(true)}${yest}<div class="fine" style="text-align:start;margin-top:14px">هر وقت خواستی، حال امروز را ثبت کن.</div>`}
 else if(tm==='day'){mid=`${ichip(true)||iin}${dial}${say}${saved}`}
 else{mid=`${dial}<div class="wcard">${ask}${ia}${say}</div>${saved}`}
 const capsule=`<div class="echo lock"><span class="lk">${ic('lock',22)}</span><div style="flex:1"><span class="lbl">نامه به خودت</span><p style="font-size:15px;margin:0">${st.user==='new'?'یک نامه بنویس که ۳۰ روز دیگر باز شود.':'نامه‌ای که ۱ آذر به خودت نوشتی. باز می‌شود ۱۵ دی، '+fa(9)+' روز دیگر.'}</p></div>${st.user==='new'?`<button class="swap2">بنویس</button>`:''}</div>`;
 const nuN=NN(),firstw=`<div class="sec"><h2>تا روز ${fa(21)}</h2></div><div class="first"><div class="fh"><b>روز ${fa(nuN)} از ${fa(21)}</b><span>${fa(keptN())} آسمان نگه داشتی</span></div><div class="fstrip">${Array.from({length:21},(_,j)=>{const kk=-(nuN-1)+j,x=kk<=0?at(kk):null;return x?sky(x,kk===0?'today':''):'<i class="tile future"></i>'}).join('')}</div><p>بعد از سه هفته، اینجا یک روز از گذشته‌ات برمی‌گردد.</p></div>`;
 const back=st.user==='new'&&nuN<30?(nuN<=21?firstw:'')+capsule:`<div class="sec"><h2>برمی‌گردد به تو</h2></div>
 <div class="echo" data-open="-30">${sky(at(-30))}<div><span class="lbl">۳۰ روز پیش، ${fa(dd(at(-30)))} ${mo(at(-30))}</span><p>${at(-30).text}</p></div></div>
 ${capsule}`;
 const rows=[-1,-2,-3,-4,-5].filter(k=>at(k)).map(k=>{const x=at(k);return`<div class="row" data-open="${k}">${sky(x)}<div class="t"><div class="d">${dlabel(x)}، ${M[x.mood]||''}</div><p>${x.text||'<span style="color:var(--faint)">بی‌کلام</span>'}</p><div class="f">${foot(x)}</div></div></div>`}).join('');
 return`<div class="scr"><div class="scroll"><div class="hd"><h1>روزنوشت</h1><button class="ib" data-ys="1" aria-label="جستجو">${ic('search',22)}</button><button class="ib" data-go="year" aria-label="آسمان‌های سال">${ic('grid',22)}</button></div>
 ${LAB?labbar():''}${card}${intent}${mid}
 ${lkd?`<div class="sealbar">${ic('lock',18)}<span>دفتر قفل است</span><button id="unl">باز کردن</button></div>`:''}<div class="${lkd?'priv':''}">
 <div class="sec"><h2>${st.user==='new'?(NN()<=21?'سه هفتهٔ اول':'از روز اول'):'پنج هفتهٔ اخیر'}</h2><button data-go="year">سال${ic('chevron-left',16)}</button></div>${wkgrid()}
 ${legend()}
 ${back}
 <div class="sec"><h2>روزهای قبل</h2></div>${rows}<div style="height:36px"></div></div></div>${TABS()}</div>`}
function wireDial(r,o){const dial=$('#dial',r),card=$('#card',r),dw=$('#dialw',r);
 if(dial){let ct=null;const collapse=()=>{clearTimeout(ct);ct=setTimeout(()=>{st[o.key]=false;card.classList.add('done');dw.classList.add('done')},850)},expand=()=>{clearTimeout(ct);st[o.key]=true;card.classList.remove('done');dw.classList.remove('done')};
  const chg=$('#chg',r);if(chg)chg.onclick=expand;const skyEl=$('.sky',card);if(skyEl)skyEl.onclick=()=>{if(card.classList.contains('done'))expand()};let t=o.get()?MOODS.indexOf(o.get()):2,down=false;
  const vars=v=>{const s=sunVars(v);[dial,card].forEach(e=>s.split(';').forEach(p=>{const[k,val]=p.split(':');e.style.setProperty(k,val)}))};
  const show=v=>{const i=Math.round(v),k=MOODS[i];vars(v);card.className='card m-'+k+' '+rfClass(k)+(card.classList.contains('drag')?' drag':'')+(card.classList.contains('done')?' done':'');Object.entries(specVars(k)).forEach(([p,q])=>card.style.setProperty(p,q));dial.classList.remove('idle');card.classList.remove('unset');dial.style.setProperty('--kc',MC[k]);$('#mv',r).textContent=M[k];dial.setAttribute('aria-valuenow',i);dial.setAttribute('aria-valuetext',M[k]);$$('.dt2',dial).forEach((d,j)=>d.classList.toggle('on',j<=i));$$('#dn button',r).forEach((d,j)=>d.classList.toggle('on',j===i))};
  const commit=v=>{const i=Math.round(v);o.set(MOODS[i]);show(i);collapse();const mv=$('#mv',r);if(mv){mv.innerHTML=M[MOODS[i]]+`<small class="ok">${ic('check',13)}ثبت شد</small>`}o.after&&o.after()};
  const at_=cl=>{const b=dial.getBoundingClientRect(),rel=(b.right-cl)/b.width;return Math.max(0,Math.min(4,(rel-.1)/.2))};
  dial.onpointerdown=e=>{clearTimeout(ct);down=true;dial.setPointerCapture(e.pointerId);card.classList.add('drag');t=at_(e.clientX);show(t)};
  dial.onpointermove=e=>{if(down){t=at_(e.clientX);show(t)}};
  const up=()=>{if(!down)return;down=false;card.classList.remove('drag');t=Math.round(t);commit(t)};
  dial.onpointerup=up;dial.onpointercancel=up;
  dial.onkeydown=e=>{const d=e.key==='ArrowLeft'||e.key==='ArrowUp'?1:e.key==='ArrowRight'||e.key==='ArrowDown'?-1:0;if(d){e.preventDefault();t=Math.max(0,Math.min(4,Math.round(t)+d));commit(t)}};
  $$('#dn button',r).forEach(b=>b.onclick=()=>{t=+b.dataset.i;commit(t)})}
}
function wireTonight(r){
 $$('[data-go]',r).forEach(b=>b.onclick=()=>nav(b.dataset.go));
 $$('[data-ys]',r).forEach(b=>b.onclick=()=>nav('year',{sel:null,y:{...st.y,view:'list',search:true}}));
 const cam=$('#cam',r);if(cam)cam.onclick=()=>{st.media.push({t:'photo'});draw();$('.sayw').scrollIntoView({block:'end'})};
 const mic=$('#mic',r);if(mic)mic.onclick=()=>{recToggle(st.media);draw();$('.sayw').scrollIntoView({block:'end'})};
 const rt=$('#rt',r);if(st.rec&&rt){clearInterval(window.__rt);window.__rt=setInterval(()=>{const e=Math.floor((Date.now()-st.rec)/1000);rt.textContent=fa(Math.floor(e/60))+':'+fa(String(e%60).padStart(2,'0'))},500)}else clearInterval(window.__rt);
 $$('[data-stop]',r).forEach(b=>b.onclick=()=>{recToggle(st.media);draw()});
 const mo=$('#more',r);if(mo)mo.onclick=()=>{st.s='write';draw()};
 $$('[data-rm]',r).forEach(b=>b.onclick=()=>{st.media.splice(+b.dataset.rm,1);draw()});
 $$('[data-mk]',r).forEach(b=>b.onclick=()=>{st.intent=b.dataset.mk;st.q=0;draw()});
 $$('[data-y]',r).forEach(b=>b.onclick=()=>{st.ymood=b.dataset.y;draw()});
 const tk=$('#tick',r);if(tk)tk.onclick=()=>{st.intent=st.intent==='done'?'open':'done';draw()};
 const il=$('#intl',r);if(il)il.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const v=il.textContent.trim();if(v){st.itext=v;st.intent='open';draw()}}};
 $$('[data-lv]',r).forEach(b=>b.onclick=()=>{const[m,v]=b.dataset.lv.split(':');VAR[m]=v;st.mood=m;at(0).mood=m;draw()});
 wireDial(r,{get:()=>st.mood,set:m=>{st.mood=m;at(0).mood=m},key:'edit',after:()=>{const tl=$('.wk .tile.today',r);if(tl){const n=document.createElement('div');n.innerHTML=sky(at(0),'today');tl.replaceWith(n.firstChild)}}});
 const un=$('#unl',r);if(un)un.onclick=()=>{st.unl=true;draw()};
 const sw=$('#swap',r);if(sw)sw.onclick=()=>{st.q=(st.q+1)%(ASKG.length+1);draw()};
 const ln=$('#line',r);if(ln)ln.oninput=()=>st.line=ln.textContent.trim();
}

/* ---- writing: the full editor behind «بنویس بیشتر» ---- */
const VDUR=['۰:۱۲','۰:۴۲','۱:۰۵'];
const recToggle=arr=>{if(st.rec){const e=Math.max(3,Math.floor((Date.now()-st.rec)/1000));arr.push({t:'voice',d:fa(Math.floor(e/60))+':'+fa(String(e%60).padStart(2,'0'))});st.rec=0}else st.rec=Date.now()};
function write(){const K=st.wk||0,X=at(K),m=K?X.mood:st.mood,media=K?(X.media||(X.media=[])):st.media,text=K?(X.text||''):(st.doc||st.line||''),paras=text?text.split('\n').map(p=>`<p>${p}</p>`).join(''):'',wc=text.trim()?text.trim().split(/\s+/).length:0;
 const wave=Array.from({length:30},(_,i)=>`<s style="height:${(6+Math.abs(Math.sin(i*1.7)*13+Math.sin(i*.6)*6)).toFixed(0)}px"></s>`).join('');
 const items=media.map((x,j)=>{const rm=`<button class="rm" data-rm="${j}" aria-label="حذف">${ic('x',13)}</button>`;
  return x.t==='photo'?`<div class="att photo"><i class="ph p${j%3}"></i>${rm}</div>`:x.t==='video'?`<div class="att video"><i class="ph p${(j+1)%3}"></i><span class="pl">${ic('play',20)}</span><em>۰:۱۸</em>${rm}</div>`:x.t==='voice'?`<div class="att voice"><button class="pp">${ic('play',16)}</button><div class="wv">${wave}</div><em>${x.d||'۰:۱۲'}</em>${rm}</div>`:`<div class="att stk">${STK[x.k]}${rm}</div>`}).join('');
 const recRow=st.rec?`<div class="att voice rec"><i class="rd"></i><em id="rt2">۰:۰۰</em><span class="rl">در حال ضبط، برای توقف بزن</span></div>`:'';
 const tray=st.tray?`<div class="tray">${Object.keys(STK).map(k=>`<button data-sk="${k}" aria-label="استیکر">${STK[k]}</button>`).join('')}</div>`:'';
 const tb=[['image','ph','عکس از گالری'],['camera','cm','دوربین'],['mic','mc','صدا'],['video','vd','ویدیو'],['lock','lk','قفل این روز']];
 return`<div class="scr wr"><div class="wtop"><button class="ib" data-back aria-label="بستن">${ic('x',22)}</button><div class="wd2"><div style="width:30px;height:30px">${sky({k:-5,mood:m})}</div><span><b>${dlabel(X)}</b>${m?M[m]:'بدون حال'}</span></div><button class="pill" data-back>تمام</button></div>
 <div class="wbody"><div class="wtext" contenteditable="true" id="wtxt" data-ph="امروز چی گذشت؟">${paras}</div>${items||recRow?`<div class="atts">${items}${recRow}</div>`:''}</div>
 ${st.lock?`<div class="lockn">${ic('lock',14)}این روز قفل است. فقط با اثر انگشت باز می‌شود.</div>`:''}
 <div class="wbar">${tb.map(([i,k,l])=>`<button data-t="${k}" class="${(k==='sk'&&st.tray)||(k==='lk'&&st.lock)?'on':''}" aria-label="${l}" title="${l}">${ic(i,22)}</button>`).join('')}<span class="wc">${fa(wc)} کلمه</span></div></div>`}
function wireWrite(r){const rt2=$('#rt2',r);if(st.rec&&rt2){clearInterval(window.__rt);window.__rt=setInterval(()=>{const e=Math.floor((Date.now()-st.rec)/1000);rt2.textContent=fa(Math.floor(e/60))+':'+fa(String(e%60).padStart(2,'0'))},500)}else if(!st.rec)clearInterval(window.__rt);const K=st.wk||0,X=at(K),media=K?(X.media||(X.media=[])):st.media,wt=$('#wtxt',r),keep=()=>{if(wt){const d=[...wt.querySelectorAll('p')].map(p=>p.textContent).join('\n')||wt.textContent;if(K)X.text=d;else{st.doc=d;st.line=d.split('\n')[0]||''}}};
 if(wt)wt.oninput=()=>{keep()};
 $$('[data-back]',r).forEach(b=>b.onclick=()=>{keep();st.wk=0;navBack()});
 $$('[data-rm]',r).forEach(b=>b.onclick=()=>{keep();media.splice(+b.dataset.rm,1);draw()});
 $$('[data-sk]',r).forEach(b=>b.onclick=()=>{keep();media.push({t:'sticker',k:b.dataset.sk});draw()});
 $$('[data-t]',r).forEach(b=>b.onclick=()=>{keep();const k=b.dataset.t;if(k==='ph'||k==='cm')media.push({t:'photo'});else if(k==='mc')recToggle(media);else if(k==='vd')media.push({t:'video'});else if(k==='sk')st.tray=!st.tray;else if(k==='lk')st.lock=!st.lock;draw()})}
/* ---- 2. a year of skies ---- */
const FIL=[['all','همه'],...MOODS.map(k=>[k,M[k]]),['words','نوشته دارد'],['media','عکس و صدا'],['empty','بدون ثبت']];
const ymatch=x=>{const y=st.y;let ok=true;if(y.f==='words')ok=!!x.text;else if(y.f==='media')ok=!!(x.media&&x.media.length);else if(y.f==='empty')ok=!x.mood;else if(y.f!=='all')ok=x.mood===y.f;if(ok&&y.q)ok=(x.text||'').includes(y.q);return ok};
const yfilt=()=>st.y.f!=='all'||!!st.y.q;
const ycount=()=>{if(!yfilt())return`${fa(keptN())} آسمان نگه داشتی، از ${fa(NN())} روزی که گذشته.`;const n=days.slice(N-NN()).filter(ymatch).length;return n?`${fa(n)} روز پیدا شد.`:'چیزی پیدا نشد.'};
const hl=t=>{const q=st.y.q;return q&&t?t.split(q).join(`<mark>${q}</mark>`):t};
function gridHtml(){const f=yfilt(),pool=days.slice(N-NN());
 if(st.user==='new'&&NN()<=90){const w0=pool[0].w,rows=Math.ceil((w0+NN())/7);let g=`<div class="ygrid wks"><div></div>${WI.map(x=>`<div class="mh">${x}</div>`).join('')}`;
  for(let r=0;r<rows;r++){const first=pool[Math.max(0,r*7-w0)],lab=pool.slice(Math.max(0,r*7-w0),Math.max(0,r*7-w0)+7).find(x=>dd(x)===1)||(r===0?first:null);g+=`<div class="dn wl">${lab?(cg()?MGS[lab.g.m]:MN[lab.m].slice(0,3)):''}</div>`;
   for(let j=0;j<7;j++){const idx=r*7+j-w0,x=idx>=0&&idx<NN()?pool[idx]:null;g+=x?`<span data-k="${x.k}" class="yc ${f&&!ymatch(x)?'dim':''}">${sky(x,st.sel===x.k?'sel':'')}<em>${fa(dd(x))}</em></span>`:`<i class="tile ${idx<0?'before':'future'}"></i>`}}
  return g+`</div><p class="yfoot">سال تو از روز اول تو شروع می‌شود، نه از اول ${cg()?'ژانویه':'فروردین'}.</p>`}
 const m0=mkey(pool[0]),cols=[];for(let m=m0;m<12;m++)cols.push(m);
 let g=`<div class="ygrid" style="grid-template-columns:22px repeat(${cols.length},1fr)"><div></div>`+cols.map(m=>`<div class="mh">${cg()?MGS[m]:MN[m].slice(0,2)}</div>`).join('');
 for(let d=1;d<=31;d++){g+=`<div class="dn">${fa(d)}</div>`;for(const m of cols){const len=cg()?MLG[m]:ML[m];if(d>len){g+='<i></i>';continue}const x=pool.find(y=>mkey(y)===m&&dd(y)===d);g+=x?`<span data-k="${x.k}" class="yc ${f&&!ymatch(x)?'dim':''}">${sky(x,st.sel===x.k?'sel':'')}</span>`:`<i class="tile ${x===undefined&&(cg()?new Date(Date.UTC(2026,m,d))<new Date(Date.UTC(2026,2,21)):false)?'before':'future'}"></i>`}}
 return g+'</div>'}
function listHtml(){let out='',cur=-1,n=0;for(let i=N-1;i>=N-NN();i--){const x=days[i];if(!ymatch(x))continue;n++;if(mkey(x)!==cur){cur=mkey(x);out+=`<div class="mon">${mo(x)} ${yr()}</div>`}
  out+=`<div class="row" data-open="${x.k}">${sky(x)}<div class="t"><div class="d">${dlabel(x)}، ${M[x.mood]||'بدون حال'}</div><p>${x.text?hl(x.text):'<span style="color:var(--faint)">بی‌کلام</span>'}</p><div class="f">${foot(x)}</div></div></div>`}
 return n?out:`<div class="none">چیزی پیدا نشد.<br><span>فیلتر یا کلمه را عوض کن.</span></div>`}
const yearBody=()=>st.y.view==='list'?listHtml():gridHtml();
function year(){const list=st.y.view==='list',sel=!list&&st.sel!==null?at(st.sel):null;
 return`<div class="scr"><div class="scroll" id="ysc"><div class="yh2"><h1>${yr()}</h1><button class="ib" id="ysb" aria-label="جستجو">${ic('search',22)}</button><button class="ib" data-nb aria-label="بستن">${ic('x',22)}</button></div>
 <div class="seg"><button data-yv="grid" class="${list?'':'on'}">آسمان‌ها</button><button data-yv="list" class="${list?'on':''}">فهرست</button></div>
 ${st.y.search?`<div class="sbar">${ic('search',18)}<input id="yq" value="${st.y.q}" placeholder="جستجو در نوشته‌ها" autocomplete="off"><button id="yqx" aria-label="پاک کردن">${ic('x',16)}</button></div>`:''}
 <div class="fchips">${FIL.map(([k,n])=>`<button data-yf="${k}" class="${st.y.f===k?'on':''}">${MOODS.includes(k)?`<span class="ft">${sky({mood:k,has:true,k:-5})}</span>`:''}${n}</button>`).join('')}</div>
 <div class="ysub" id="ycnt">${ycount()}</div>
 <div id="ybody">${yearBody()}</div><div id="ysp" style="height:${sel?290:60}px"></div></div>
 <div class="sheet ${sel?'':'hid'}" id="sheet">${sel?sheetHtml(sel):''}</div></div>`}
function sheetHtml(x){return`<div class="gr"></div><div class="top">${sky(x)}<div style="flex:1;min-width:0"><h3>${dlabel(x)}</h3><div class="m">${M[x.mood]||'بدون حال'}</div></div><button class="pill2" data-open="${x.k}">باز کن</button></div>
 ${x.text?`<p>${x.text}</p>`:`<p class="ghost">${x.has?'این روز را فقط خودِ برنامه نوشته.':'برای این روز چیزی ثبت نشده.'}</p>`}<div class="f">${foot(x)||'چیزی ثبت نشده'}</div>`}
function wireYear(r){
 const body=()=>{$('#ybody',r).innerHTML=yearBody();$('#ycnt',r).textContent=ycount();wireBody()};
 const preview=k=>{st.sel=k;$$('#ybody .yc .tile',r).forEach(t=>t.classList.remove('sel'));const c=$(`#ybody .yc[data-k="${k}"] .tile`,r);if(c)c.classList.add('sel');const sh=$('#sheet',r);sh.innerHTML=sheetHtml(at(k));sh.classList.remove('hid');$('#ysp',r).style.height='290px'};
 function wireBody(){
  $$('#ybody [data-open]',r).forEach(b=>b.onclick=()=>openDay(+b.dataset.open));
  const grid=$('.ygrid',r);if(!grid)return;let sc=false,timer=null,sx=0,sy=0,moved=false,downK=null;
  const pick=e=>{const el=document.elementFromPoint(e.clientX,e.clientY),b=el&&el.closest('[data-k]');return b?+b.dataset.k:null};
  grid.onpointerdown=e=>{sx=e.clientX;sy=e.clientY;moved=false;downK=st.sel;const go=()=>{sc=true;try{grid.setPointerCapture(e.pointerId)}catch(_){}const k=pick(e);if(k!==null&&k!==st.sel)preview(k)};if(e.pointerType==='touch')timer=setTimeout(go,260);else go()};
  grid.onpointermove=e=>{if(Math.hypot(e.clientX-sx,e.clientY-sy)>6)moved=true;if(timer&&moved){clearTimeout(timer);timer=null}if(!sc)return;const k=pick(e);if(k!==null&&k!==st.sel)preview(k)};
  grid.onpointerup=e=>{const wasTap=!!timer;clearTimeout(timer);timer=null;const k=pick(e);if(wasTap&&k!==null&&k!==st.sel)preview(k);else if(!moved&&k!==null&&k===downK)openDay(k);sc=false};
  grid.onpointercancel=()=>{clearTimeout(timer);timer=null;sc=false}};
 $$('[data-yv]',r).forEach(b=>b.onclick=()=>{st.y.view=b.dataset.yv;draw()});
 $$('[data-yf]',r).forEach(b=>b.onclick=()=>{st.y.f=st.y.f===b.dataset.yf?'all':b.dataset.yf;draw()});
 const sb=$('#ysb',r);if(sb)sb.onclick=()=>{st.y.search=!st.y.search;if(!st.y.search)st.y.q='';draw();const i=$('#yq');if(i)i.focus()};
 const yq=$('#yq',r);if(yq){yq.oninput=()=>{st.y.q=yq.value.trim();body()};if(Q.has('q')===false&&!yq.value)setTimeout(()=>yq.focus(),0)}
 const yx=$('#yqx',r);if(yx)yx.onclick=()=>{st.y.q='';draw()};
 const sh=$('#sheet',r);if(sh)sh.onclick=e=>{const b=e.target.closest('[data-open]');if(b)openDay(+b.dataset.open)};
 wireBody()}
/* ---- 3. what brings you back ---- */
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
function touch(){const rate=st.rate||'';
 return`<div class="scr"><div class="scroll"><div class="hd" style="padding-bottom:0"><h1>چه چیزی برمی‌گرداند</h1></div>
 <div class="pvc"><h4>چه چیزی بیرون از برنامه دیده شود</h4>
  <div class="pr"><span>متن روی قفل صفحه<small>${st.pl?'شمار کار و عادت هم نوشته می‌شود.':'فقط «چه‌جوری بود؟»'}</small></span><button class="tg ${st.pl?'on':''}" data-pv="pl" role="switch" aria-checked="${st.pl}" aria-label="متن روی قفل صفحه"><i></i></button></div>
  <div class="pr"><span>حال امروز روی ویجت<small>${st.pw?'رنگ آسمان امروز دیده می‌شود.':'ویجت بی‌رنگ می‌ماند.'}</small></span><button class="tg ${st.pw?'on':''}" data-pv="pw" role="switch" aria-checked="${st.pw}" aria-label="حال امروز روی ویجت"><i></i></button></div></div>
 <div class="pvc"><h4>یادآوری شب</h4><div class="pr"><span>ساعت<small>فقط اگه آن شب هنوز حالت را ثبت نکرده باشی.</small></span><span class="tstep"><button data-nt="-30" aria-label="نیم ساعت زودتر" ${st.nt<=1080?'disabled':''}>−</button><b>${fa(hm(st.nt))}</b><button data-nt="30" aria-label="نیم ساعت دیرتر" ${st.nt>=1410?'disabled':''}>+</button></span></div></div>
 <div class="cap">۱ · شب، روی قفل صفحه. بی‌آنکه برنامه را باز کنی</div>
 <div class="lock"><div class="clock">${fa(hm(st.nt))}</div><div class="dd">یکشنبه ۶ دی</div><div class="notif"><div class="ap"><i><svg viewBox="0 0 40 40" width="18" height="18"><rect width="40" height="40" fill="#3B82F6"/><path d="M12 26A8 8 0 0 1 28 26Z" fill="#fff"/><rect y="26" width="40" height="14" fill="#0B1A2B"/></svg></i>Dawn، الان</div>
  <b id="nt">${rate?(st.pl?'ثبت شد، '+M[rate]:'ثبت شد'):'امروز'}</b><p id="np">${rate?'برای دیدنش یا نوشتن یک خط، برنامه را باز کن.':(st.pl?`${fa(3)} کار و ${fa(4)} عادت انجام شد. چه‌جوری بود؟`:'چه‌جوری بود؟')}</p>
  <div class="acts">${[['cloud-rain','سخت'],['cloud','معمولی'],['sun','خوب']].map(([k,l])=>`<button data-r="${k}" class="${rate===k?'on':''}">${l}</button>`).join('')}</div></div></div>
 <div class="cap">۲ · روی صفحهٔ اصلی گوشی</div>
 <div class="wall"><div class="w1">${sky(st.wm?{...T0,mood:st.pw?st.wm:'neutral',has:true}:{...T0,mood:null,has:true,text:''})}<span>${st.wm?(st.pw?M[st.wm]:'ثبت شد'):'امشب؟'}</span></div>
  <div class="w2"><div class="q">امشب چه‌جوری بود؟</div><div class="r">${MOODS.map(k=>`<button data-w="${k}" class="${st.pw&&st.wm===k?'on':''}">${sky({...T0,mood:k,has:true,p:.7})}${M[k]}</button>`).join('')}</div></div></div>
 <div class="cap">۳ · صبح، بالای صفحهٔ عادت‌ها</div>
 <div class="morn" id="morn"><div class="top">${sky(at(-1))}<div><h4>دیروز را ببند</h4><div class="s">${fa(2)} کار و ${fa(4)} عادت. دیروز را خودِ برنامه نوشته.</div></div></div>
  <div class="pick">${MOODS.map(k=>`<button data-p="${k}" class="${st.pm===k?'on':''}">${sky({...at(-1),mood:k})}${M[k]}</button>`).join('')}</div><button class="later">بعداً</button></div>
 <div class="cap">۴ · روز اول هر ماه، خودش</div>
 <div class="lock slim"><div class="notif" data-go="chapter" role="button" tabindex="0"><div class="ap"><i><svg viewBox="0 0 40 40" width="18" height="18"><rect width="40" height="40" fill="#3B82F6"/><path d="M12 26A8 8 0 0 1 28 26Z" fill="#fff"/><rect y="26" width="40" height="14" fill="#0B1A2B"/></svg></i>Dawn، الان</div><b>فصل آذر ساخته شد</b><p>${st.pl?fa(24)+' آسمان نگه داشتی. برای دیدنش بزن.':'برای دیدنش، برنامه را باز کن.'}</p></div></div>
 <div style="height:40px"></div></div></div>`}
function wireTouch(r){
 $$('[data-go]',r).forEach(b=>b.onclick=()=>nav(b.dataset.go));
 $$('[data-nt]',r).forEach(b=>b.onclick=()=>{st.nt=Math.max(1080,Math.min(1410,st.nt+ +b.dataset.nt));const s=$('.scroll',r).scrollTop;draw();$('.scroll',$('#phone')).scrollTop=s});
 $$('[data-pv]',r).forEach(b=>b.onclick=()=>{const k=b.dataset.pv;st[k]=!st[k];const s=$('.scroll',r).scrollTop;draw();$('.scroll',$('#phone')).scrollTop=s});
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
 <p class="autoc">این فصل روز اول آذر خودش ساخته شد. هر ماه همین‌طور می‌شود، و عنوانش را می‌توانی عوض کنی.</p>
 <div class="sec"><h2>الگوی ماه</h2></div>
 <p class="pat">روزهایی که <b>پیاده‌روی</b> کردی، ${fa(6)} بار از ${fa(8)} بار «آرام» یا «سرحال» بودی.</p>
 <p class="pat">«گرفته»ترین روزهایت <b>چهارشنبه‌ها</b> بود.</p>
 <div class="note3">الگوها از ۲۱ روز نوشتن به بعد پیدا می‌شوند و فقط روی گوشی حساب می‌شوند.</div><div style="height:40px"></div></div>${TABS()}</div>`}
const S={tonight:{n:'امروز',r:tonight,w:wireTonight},day:{n:'روز',r:dayScr,w:wireDay},write:{n:'نوشتن',r:write,w:wireWrite},year:{n:'آسمان‌های سال',r:year,w:wireYear},touch:{n:'برگرداننده‌ها',r:touch,w:wireTouch},away:{n:'بعد از غیبت',r:away,w:wireAway},chapter:{n:'فصلِ ماه',r:chapter,w:wireTouch}};
function drawProto(){const b=$('#protoBox');if(!b)return;b.innerHTML=proto();b.hidden=false;$$('[data-tm]',b).forEach(x=>x.onclick=()=>{st.time=x.dataset.tm;st.q=0;draw()});$$('[data-ni]',b).forEach(x=>x.onclick=()=>{st.ni=+x.dataset.ni;draw()});$$('[data-it]',b).forEach(x=>x.onclick=()=>{st.intent=x.dataset.it;st.q=0;draw()});$$('[data-seal]',b).forEach(x=>x.onclick=()=>{st.seal=x.dataset.seal;st.unl=false;draw()});$$('[data-cal]',b).forEach(x=>x.onclick=()=>{st.cal=x.dataset.cal;draw()});$$('[data-us]',b).forEach(x=>x.onclick=()=>{const[u,n]=x.dataset.us.split(':');st.user=u;if(u==='new')st.ud=+n;st.sel=null;st.dk=Math.max(st.dk,1-NN());st.hist=[];if(st.s==='day'&&!at(st.dk))st.s='tonight';draw()})}
const lockScr=()=>`<div class="scr"><div class="lockscr"><div class="lk2">${ic('lock',34)}</div><h2>دفتر قفل است</h2><p>آسمان‌ها و نوشته‌هایت پنهان‌اند. با اثر انگشت یا رمز باز می‌شود.</p><button class="cta2" id="unl">باز کردن</button><button class="swap2" data-nb>برگشت</button></div></div>`;
function wireLock(r){const u=$('#unl',r);if(u)u.onclick=()=>{st.unl=true;draw()}}
function draw(){document.documentElement.classList.toggle('dark',st.dark);if(SHOT)document.documentElement.classList.add('shot');
 if(st.s==='tonight'&&Q.get('s')==='closed'&&false)st.closed=false;
 const r=$('#phone'),s=S[st.s],lk=st.seal==='on'&&!st.unl&&['year','day','write'].includes(st.s);r.innerHTML=defs()+(lk?lockScr():s.r());if(lk)wireLock(r);else s.w(r);wireNav(r);drawProto();
 $('#sw').innerHTML=Object.keys(S).map(k=>`<button data-s="${k}" class="${k===st.s?'on':''}">${S[k].n}</button>`).join('')+`<button id="dk" aria-label="تیره یا روشن">${ic(st.dark?'sun':'moon',18)}</button>`}
$('#sw').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.s){st.s=b.dataset.s;}if(b.id==='dk')st.dark=!st.dark;draw()};
draw();document.fonts.ready.then(()=>document.documentElement.dataset.ready=1);
