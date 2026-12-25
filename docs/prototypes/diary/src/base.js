
const FA='۰۱۲۳۴۵۶۷۸۹', fa=n=>String(n).replace(/\d/g,d=>FA[d]);
const ic=(n,s=20,st='')=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" style="${st}" aria-hidden="true">${IC[n]}</svg>`;
const el=h=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstElementChild};
const $=(q,r=document)=>r.querySelector(q), $$=(q,r=document)=>[...r.querySelectorAll(q)];
/* The app's five moods, same ids, names, icons and colors as MOOD_OPTIONS. */
const M={heart:{w:'دلگرم',c:'#F472B6',i:'heart'},sun:{w:'سرحال',c:'#FACC15',i:'sun'},cloud:{w:'آرام',c:'#60A5FA',i:'cloud'},'cloud-rain':{w:'به‌هم‌ریخته',c:'#94A3B8',i:'cloud-rain'},moon:{w:'گرفته',c:'#A78BFA',i:'moon'}};
const MOODS=Object.keys(M);
const WD=['جمعه','پنجشنبه','چهارشنبه','سه‌شنبه','دوشنبه','یکشنبه','شنبه'];
const dateOf=ago=>ago<4?{d:4-ago,m:'دی'}:ago<34?{d:34-ago,m:'آذر'}:{d:64-ago,m:'آبان'};
const label=ago=>{const {d,m}=dateOf(ago);return `${WD[ago%7]} ${fa(d)} ${m}`};
/* Sample days. The words and pictures are made up. */
const DAYS=[
 {ago:0,mood:'sun',time:'۱۸:۴۰',wx:['cloud-drizzle','بارونی، ۹ درجه'],title:'پیاده تا پارک ساعی',text:'بارون که بند اومد زدم بیرون. از میدون ولیعصر تا پارک ساعی پیاده رفتم و دلم نمی‌خواست برسم. کفشم خیس شد، ولی می‌ارزید.',photo:'rain'},
 {ago:1,mood:'cloud',time:'۲۱:۱۷',wx:['cloud','ابری، ۷ درجه'],text:'به یه دوست قدیمی زنگ زدم. قرار بود پنج دقیقه باشه، نیم ساعت شد.',clip:'clip',voice:'۰:۲۳'},
 {ago:3,mood:'cloud-rain',time:'۲۳:۰۵',wx:['cloud-rain','بارونی، ۶ درجه'],text:'روز شلوغی بود. نصف کارها موند برای فردا.',quote:'شب با بابا چای خوردیم و همون کافی بود.',photo:'tea'},
 {ago:6,mood:'heart',time:'۲۱:۳۱',wx:['sun','آفتابی، ۱۱ درجه'],title:'تولد مامان',text:'کیک کج شد، ولی کلی خندیدیم. مامان گفت همین‌جوری قشنگ‌تره.',photo:'cake'},
 {ago:8,mood:'cloud'},
 {ago:12,mood:'moon',time:'۰۲:۴۰',quote:'خوابم نمی‌بره. فکرم پیش امتحانه.'},
 {ago:14,mood:'sun',time:'۱۹:۱۲',wx:['cloud-snow','برفی، ۳- درجه'],title:'بالای ابرها',text:'با علی رفتیم توچال. بالا که رسیدیم کل شهر زیر ابر بود.',photo:'ridge'},
 {ago:17,mood:'cloud',time:'۱۷:۵۵',text:'سه تا کتاب دست دوم از انقلاب خریدم. فعلاً برای هیچ‌کدوم وقت ندارم.',photo:'books'},
];
DAYS[6].wx[1]='برفی، زیر صفر';
const HEAT={0:'sun',1:'cloud',3:'cloud-rain',6:'heart',8:'cloud',12:'moon',14:'sun',17:'cloud',18:'heart',21:'cloud-rain',24:'cloud',26:'cloud',29:'sun',31:'heart',33:'cloud'};
const TABS=()=>`<div class="tabs"><span>${ic('repeat',23)}</span><span>${ic('check-square',23)}</span><span>${ic('award',23)}</span><span class="on">${ic('file-text',23)}یادداشت‌ها</span></div>`;
const wave=(n,seed=1)=>Array.from({length:n},(_,i)=>Math.round(20+70*Math.abs(Math.sin(i*1.7*seed)*Math.cos(i*.6+seed))));
const P={};
/* A sheet that comes up inside the phone; Escape closes it. */
const openSheet=s=>{requestAnimationFrame(()=>s.classList.add('up'));};
const closeSheet=s=>{s.classList.remove('up');setTimeout(()=>s.remove(),SHOT?0:300)};
addEventListener('keydown',e=>{if(e.key==='Escape'){const s=$$('.sheet.up').pop();if(s)closeSheet(s)}});
