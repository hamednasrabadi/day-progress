const Q=new URLSearchParams(location.search),SHOT=Q.has('shot');
const fa=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const ic=(n,s=20)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const $=(q,r=document)=>r.querySelector(q),$$=(q,r=document)=>[...r.querySelectorAll(q)];
/* The app's five moods, same ids and names as MOOD_OPTIONS. */
const M={heart:'دلگرم',sun:'سرحال',cloud:'آرام','cloud-rain':'به‌هم‌ریخته',moon:'گرفته'},MOODS=Object.keys(M);
/* Asked one at a time; the next one is a tap away. */
const ASK=['یه چیز کوچیک که امروز توجهت رو جلب کرد؟','امروز چی خندوندت؟','اگه امروز یه تیتر داشت، چی بود؟','کجای امروز یه نفس راحت کشیدی؟','نمونه‌کار رو فرستادی. الان چه حسی داری؟'];
/* Sample day. The app already knows all of FOOT: finished tasks (completedAt), today's habits, Deep Work sessions. */
const FOOT={tasks:['فرستادن نمونه‌کار','خرید بلیت اتوبوس','مرتب کردن میز'],habits:['مدیتیشن','مطالعه','پیاده‌روی'],deep:'۱\u00a0ساعت و ۴۰\u00a0دقیقه'};
const TODAY='کف پیاده‌رو پر از برگ خیس بود و نور ماشین‌ها افتاده بود روش. چند دقیقه همون‌جا وایسادم.',TODAY2='بعد تا پارک ساعی پیاده رفتم. اصلاً عجله نداشتم.';
const PAST=[
 {day:'پنجشنبه',date:'۳ دی',mood:'cloud',text:'به یه دوست قدیمی زنگ زدم. قرار بود پنج دقیقه باشه، نیم ساعت شد.',foot:'۲ کار، ۴ عادت'},
 {day:'سه‌شنبه',date:'۱ دی',mood:'cloud-rain',text:'روز شلوغی بود و نصف کارها موند برای فردا. شب با بابا چای خوردیم و همون کافی بود.',foot:'۱ کار، ۲ عادت',photo:'tea'},
 {day:'شنبه',date:'۲۸ آذر',mood:'heart',text:'تولد مامان. کیک کج شد، ولی کلی خندیدیم.',foot:'۵ کار، ۳ عادت',photo:'cake'},
 {day:'پنجشنبه',date:'۲۶ آذر',mood:'moon',text:'خوابم نمی‌برد. فکرم پیش امتحان بود.',foot:'۲ عادت'}];
const YEAR='برف اومد و کلاس‌ها تعطیل شد. تا ظهر خوابیدم.';
const TABS=()=>`<nav class="tabs"><span>${ic('repeat',22)}</span><span>${ic('check-square',22)}</span><span>${ic('award',22)}</span><span class="on">${ic('file-text',22)}یادداشت‌ها</span></nav>`;
const P={},st={p:Q.get('p')||'a',s:Q.get('s')||'open',dark:Q.get('dark')==='1',mood:Q.has('m')?Q.get('m'):'cloud',energy:+Q.get('e')||3,ask:+Q.get('q')||0};
const caret=el=>{el.focus();const r=document.createRange();r.selectNodeContents(el);r.collapse(false);const g=getSelection();g.removeAllRanges();g.addRange(r)};
