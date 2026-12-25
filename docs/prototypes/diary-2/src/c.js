P.c={name:'زمزمه',render(){
 const bar=`<div class="bar"><span>جمعه، ۴ دی</span><button aria-label="تقویم">${ic('calendar',19)}</button></div>`;
 const drops=`<div class="dr" role="radiogroup" aria-label="حال امروز">${MOODS.map(m=>`<button role="radio" aria-label="${M[m]}" aria-checked="${m===st.mood}" data-mood="${m}" data-m="${m}" class="${m===st.mood?'on':''}"><i></i><em>${M[m]}</em></button>`).join('')}<button class="mc" aria-label="ضبط صدا">${ic('mic',20)}</button></div>`;
 const line='M0 17'+Array.from({length:60},(_,i)=>{const a=(2+11*Math.abs(Math.sin(i*.9)*Math.cos(i*.23+1)))*(i%2?1:-1);return `Q${i*5+2.5} ${17+a} ${i*5+5} 17`}).join('');
 if(st.s==='open')return `<div class="scr c" data-m="${st.mood}"><div class="dy"></div><div class="scroll"><section class="pg">${bar}<button class="ak" data-ask>${ASK[st.ask]}</button><div class="wr" contenteditable="true" role="textbox" aria-label="نوشتهٔ امروز" data-ph="بنویس…"></div><p class="wh">امروز سه تا کار تموم شد، سه تا عادت ثبت شد و ${FOOT.deep} کار عمیق داشتی.</p>${drops}</section></div>${TABS()}</div>`;
 if(st.s==='read')return `<div class="scr c" data-m="${st.mood}"><div class="dy" style="--y:22%"></div><div class="scroll"><section class="st">${bar}
  <div class="f">مدیتیشن، مطالعه، پیاده‌روی</div><div class="f">فرستادن نمونه‌کار</div>
  <div class="m"><time class="tn">۱۲:۰۵</time><p>بالاخره فرستادمش.</p></div>
  <div class="f">${FOOT.deep} کار عمیق</div><div class="f">خرید بلیت اتوبوس، مرتب کردن میز</div>
  <div class="m"><time class="tn">۱۸:۴۰</time><img src="${IMG.rain}" alt=""><p>${TODAY}</p></div>
  <div class="m"><time class="tn">۲۱:۱۰</time><svg class="w" viewBox="0 0 300 34" preserveAspectRatio="none"><path d="${line}"/></svg></div></section></div>${TABS()}</div>`;
 const rows=[{day:'جمعه',date:'امروز',mood:'cloud',text:TODAY,foot:'۳ کار، ۳ عادت'},PAST[1],PAST[2],{yr:1,mood:''},PAST[3],PAST[0]];
 return `<div class="scr c pa"><div class="scroll"><div class="strip">${rows.map(d=>d.yr?`<article class="d yr" data-m=""><header>پارسال، همین روز</header><p>${YEAR}</p></article>`:`<article class="d" data-m="${d.mood}"><header><h2>${d.day}</h2>${d.date}</header><p>${d.text}</p><small>${d.foot}</small></article>`).join('')}</div></div>${TABS()}</div>`},
 wire(r){r.onclick=e=>{const m=e.target.closest('[data-mood]');
  if(m){const s=$('.scr',r),nx=st.mood===m.dataset.mood?'':m.dataset.mood;st.mood=nx;s.dataset.m=nx;$$('[data-mood]',r).forEach(b=>{const on=b.dataset.mood===nx;b.classList.toggle('on',on);b.setAttribute('aria-checked',on)})}
  if(e.target.closest('[data-ask]')){st.ask=(st.ask+1)%ASK.length;$('.ak',r).textContent=ASK[st.ask]}}}};
