const bars=(n,k=1)=>Array.from({length:n},(_,i)=>`<u style="height:${Math.round(14+82*Math.abs(Math.sin(i*1.31*k+k)*Math.cos(i*.47+k)))}%"></u>`).join('');
P.b={name:'خط روز',render(){
 const tubes=MOODS.map(m=>`<button data-tube="${m}" data-c="${m}" role="slider" aria-label="${M[m]}" aria-valuemin="1" aria-valuemax="5" aria-valuenow="${st.energy}" class="${m===st.mood?'on':''}"><i></i>${ic(m,18)}</button>`).join('');
 const top=`<div class="hd"><h1>امروز<span>جمعه ۴ دی</span></h1><button aria-label="جستجو">${ic('search',20)}</button><button aria-label="تقویم">${ic('calendar',20)}</button></div>
 <div class="cd mx"><div><h2></h2><p></p></div><div class="tb">${tubes}</div></div>
`;
 const chk=`<span class="nd">${ic('check',12)}</span>`;
 const auto=`<div class="ev">${chk}<b>خرید بلیت اتوبوس، مرتب کردن میز</b><time class="tn">۱۶:۱۵</time></div>
 <div class="ev dp"><span class="nd">${ic('clock',13)}</span><b>کار عمیق<small>${FOOT.deep}</small></b><time class="tn">۱۲:۰۰</time></div>
 <div class="ev">${chk}<b>فرستادن نمونه‌کار</b><time class="tn">۱۰:۳۰</time></div>
 <div class="ev">${chk}<b>${FOOT.habits.join('، ')}</b><em>صبح</em></div>`;
 const now=`<div class="nw"><span class="nd"></span>${st.s==='open'?`<div class="qs"><p>${ASK[st.ask]}</p><button data-ask aria-label="یه سؤال دیگه">${ic('refresh-cw',18)}</button></div>`:''}<div class="cd cp"></div></div>`;
 const mine=`<div class="en" data-c="cloud"><span class="nd">${ic('mic',12)}</span><div class="cd vo"><button aria-label="پخش">${ic('play',16)}</button><div class="wv">${bars(26,1.7)}</div><time class="tn">۰:۲۳</time></div></div>
 <div class="en" data-c="cloud"><span class="nd">${ic('edit-3',12)}</span><div class="cd"><img src="${IMG.rain}" alt=""><p>${TODAY} ${TODAY2}</p><div class="r"><time class="tn">۱۸:۴۰</time></div></div></div>`;
 const t=d=>`<article class="cd t" data-c="${d.mood}">${d.photo?`<img src="${IMG[d.photo]}" alt="">`:''}<header>${d.day}<span>${d.date}</span><i>${ic(d.mood,15)}</i></header><p>${d.text}</p><small>${d.foot}</small></article>`;
 const past=`<h3>روزهای قبل</h3><div class="gr"><div>${t(PAST[0])}${t(PAST[2])}</div><div><article class="cd t y"><header>پارسال، همین روز</header><p>${YEAR}</p></article>${t(PAST[1])}${t(PAST[3])}</div></div>`;
 return `<div class="scr b"><div class="scroll"><div class="in">${top}<div class="ln">${now}${st.s==='open'?'':mine}${auto}</div><section class="past">${past}</section></div></div>${TABS()}</div>`},
 wire(r){
  const paint=()=>{$('.mx h2',r).textContent=st.mood?M[st.mood]:'امروز چطوری؟';$('.mx p',r).textContent=st.mood?`انرژی ${fa(st.energy)} از ۵`:'یکی رو بکش بالا';
   $$('[data-tube]',r).forEach(b=>{b.classList.toggle('on',b.dataset.tube===st.mood);b.style.setProperty('--e',30+st.energy*14+'%');b.setAttribute('aria-valuenow',st.energy)})};paint();
  const tb=$('.tb',r);let on=null;
  const at=(e,b)=>{const k=b.getBoundingClientRect();return Math.max(1,Math.min(5,Math.ceil((k.bottom-e.clientY)/k.height*5)))};
  tb.onpointerdown=e=>{const b=e.target.closest('[data-tube]');if(!b)return;on=b;tb.setPointerCapture(e.pointerId);st.mood=b.dataset.tube;st.energy=at(e,b);paint()};
  tb.onpointermove=e=>{if(on){st.energy=at(e,on);paint()}};tb.onpointerup=tb.onpointercancel=()=>{on=null};
  tb.onkeydown=e=>{const b=e.target.closest('[data-tube]');if(!b)return;const k={ArrowUp:1,ArrowDown:-1}[e.key];if(k||e.key==='Enter'||e.key===' '){e.preventDefault();st.mood=b.dataset.tube;st.energy=Math.max(1,Math.min(5,st.energy+(k||0)));paint()}};
  const cp=$('.cp',r),idle=`<div class="wr" contenteditable="true" role="textbox" aria-label="نوشته" data-ph="${st.s==='open'?'یه خط هم کافیه…':'بنویس یا بگو…'}"></div><button aria-label="عکس">${ic('camera',20)}</button><button class="mic" data-rec aria-label="ضبط صدا">${ic('mic',20)}</button>`;cp.innerHTML=idle;
  let rec=st.s==='read'&&SHOT&&Q.has('rec'),sec=0,tm;const recOn=()=>{cp.innerHTML=`<time class="tn">۰:${fa(String(sec).padStart(2,'0'))}</time><div class="wv">${bars(30,1.2)}</div><button class="mic" data-rec aria-label="پایان ضبط">${ic('check',20)}</button>`};if(rec){sec=8;recOn()}
  r.onclick=e=>{if(e.target.closest('[data-ask]')){st.ask=(st.ask+1)%ASK.length;$('.qs p',r).textContent=ASK[st.ask]}
   if(e.target.closest('[data-rec]')){rec=!rec;clearInterval(tm);if(rec){sec=0;recOn();tm=setInterval(()=>{if(!cp.isConnected)return clearInterval(tm);sec++;$('time',cp).textContent='۰:'+fa(String(sec%60).padStart(2,'0'))},1000)}else cp.innerHTML=idle}}}};
