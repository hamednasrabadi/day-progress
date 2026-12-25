
if(SHOT)document.body.classList.add('shot');
const sw=$('#sw'),setDark=v=>{isDark=v;document.body.classList.toggle('dark',v);P.b.theme?.();const n=$('#now img');if(n)n.src=IMG[v?'now-dark':'now'];$('#dk').innerHTML=ic(v?'sun':'moon',18)};
const go=k=>{$$('.scr').forEach(s=>s.classList.toggle('on',s.id===k));$$('#sw [data-p]').forEach(b=>b.classList.toggle('on',b.dataset.p===k))};
Object.keys(P).forEach((k,i)=>{const s=el(`<section class="scr" id="${k}"></section>`);$('#phone').append(s);P[k].mount(s);sw.insertBefore(el(`<button data-p="${k}">${fa(i+1)}. ${P[k].name}</button>`),$('#sp'))});
$('#phone').append(el(`<section class="scr" id="now" style="background:#F4EEE1"><img src="${IMG.now}" alt="روزنوشت فعلی" style="width:100%;height:100%;object-fit:cover;object-position:top"></section>`));
sw.onclick=e=>{const b=e.target.closest('button');if(b?.dataset.p)go(b.dataset.p);else if(b?.id==='dk')setDark(!isDark)};
setDark(isDark);go(Q.get('p')||'a');
document.fonts.ready.then(()=>{if(SHOT&&Q.get('s'))P[Q.get('p')].shot(Q.get('s'),Q.get('v'));document.body.dataset.ready=1});
