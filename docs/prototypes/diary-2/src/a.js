P.a={name:'صفحهٔ کتاب',render(){
 const foot=(up)=>`<div class="ft ${up?'up':''}"><button data-foot>${fa(3)} کار، ${fa(3)} عادت، ${FOOT.deep} کار عمیق${ic('chevron-down',16)}</button><ol><li><sup>۱</sup><span>کارها: ${FOOT.tasks.join('، ')}</span></li><li><sup>۲</sup><span>عادت‌ها: ${FOOT.habits.join('، ')}</span></li><li><sup>۳</sup><span>کار عمیق: ${FOOT.deep}</span></li></ol></div>`;
 const head=`<div class="bar"><b>روزنوشت</b><button aria-label="جستجو">${ic('search',19)}</button><button aria-label="تقویم">${ic('calendar',19)}</button></div><div class="dt"><h1>جمعه</h1><span>۴ دی ۱۴۰۵</span></div>
 <div class="md" role="radiogroup" aria-label="حال امروز">${MOODS.map(m=>`<button role="radio" aria-checked="${m===st.mood}" class="${m===st.mood?'on':''}" data-mood="${m}">${M[m]}</button>`).join('')}</div>`;
 const open=`<div class="ask"><p>${ASK[st.ask]}</p><button data-ask>یه سؤال دیگه</button></div><div class="wr" contenteditable="true" role="textbox" aria-label="نوشتهٔ امروز" data-ph="از هر چی توی ذهنته شروع کن…"></div>${foot()}<div class="tl"><button aria-label="عکس">${ic('camera',20)}</button><button aria-label="صدا">${ic('mic',20)}</button></div>`;
 const read=`<p class="q">${ASK[0]}</p><p class="tx">${TODAY}</p><figure><img src="${IMG.rain}" alt=""><figcaption>۱۸:۴۰</figcaption></figure><p class="tx">${TODAY2}</p><div style="flex:1;min-height:26px"></div>${foot(true)}`;
 const past=PAST.map(d=>`<article class="d a" data-m="${d.mood}"><header><h2>${d.day}</h2><span>${d.date}</span><i>${M[d.mood]}</i></header>${d.photo?`<img src="${IMG[d.photo]}" alt="">`:''}<p>${d.text}</p><small>${d.foot}</small></article>`);
 past.splice(1,0,`<article class="yr"><h3>پارسال، همین روز</h3><p>${YEAR}</p></article>`);
 return `<div class="scr a" data-m="${st.mood}" style="--base:${st.dark?'#191816':'#EDEBE6'}"><div class="scroll"><section class="pg">${head}${st.s==='open'?open:read}</section><section class="past">${past.join('')}</section></div>${TABS()}</div>`},
 wire(r){
  r.onclick=e=>{const m=e.target.closest('[data-mood]');
   if(m){st.mood=st.mood===m.dataset.mood?'':m.dataset.mood;$('.scr',r).dataset.m=st.mood;$$('[data-mood]',r).forEach(b=>{const on=b.dataset.mood===st.mood;b.classList.toggle('on',on);b.setAttribute('aria-checked',on)})}
   if(e.target.closest('[data-ask]')){st.ask=(st.ask+1)%ASK.length;$('.ask p',r).textContent=ASK[st.ask]}
   const f=e.target.closest('.ft');if(f)f.classList.toggle('up')}}};
