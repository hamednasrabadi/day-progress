const STATES={open:'شروع',read:'نوشته‌شده',past:'روزهای قبل'};
function draw(){document.documentElement.classList.toggle('dark',st.dark);if(SHOT)document.documentElement.classList.add('shot');
 const r=$('#phone'),p=P[st.p];r.innerHTML=p.render();p.wire(r);
 if(st.s==='past'&&st.p!=='c'){const s=$('.scroll',r),t=$('.past',r);s.scrollTop=t.offsetTop-(st.p==='a'?(SHOT?196:0):18)}
 $('#sw').innerHTML=`<div>${Object.keys(P).map(k=>`<button data-p="${k}" class="${k===st.p?'on':''}">${k.toUpperCase()}. ${P[k].name}</button>`).join('')}</div><div>${Object.keys(STATES).map(k=>`<button data-s="${k}" class="${k===st.s?'on':''}">${STATES[k]}</button>`).join('')}<button id="dk" aria-label="تیره یا روشن">${ic(st.dark?'sun':'moon',18)}</button></div>`}
$('#sw').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.p)st.p=b.dataset.p;if(b.dataset.s)st.s=b.dataset.s;if(b.id==='dk')st.dark=!st.dark;if(!st.mood&&st.s!=='open')st.mood='cloud';draw()};
draw();document.fonts.ready.then(()=>document.documentElement.dataset.ready=1);
