
const Q=new URLSearchParams(location.search||location.hash.replace('#','?')), SHOT=Q.has('shot');let isDark=Q.get('dark')==='1';const dark=()=>isDark;
