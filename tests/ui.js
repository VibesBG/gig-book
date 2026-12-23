// Tiny UI test helper: loads ../index.html in an iframe with prepared localStorage.
let n=0; const fails=[]; const frame=document.createElement('iframe'); frame.style.cssText='width:500px;height:900px'; document.body.appendChild(frame);
function ok(name,cond,info){ if(cond) n++; else fails.push('FAIL: '+name+(info!==undefined?' got '+JSON.stringify(info):'')); }
function open(hash,ls){ return new Promise(res=>{ localStorage.clear(); Object.entries(ls||{}).forEach(([k,v])=>localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v)));
  frame.onload=()=>setTimeout(()=>res(frame.contentDocument),300); frame.src='../index.html?'+Math.random()+(hash||''); }); }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// waits until sheets, screens and menus have stopped moving
const still=async d=>{ await sleep(120); await Promise.all(d.getAnimations().filter(a=>a.effect.getTiming().iterations<9).map(a=>a.finished.catch(()=>{}))); };
// ?shard=1/6 runs every sixth test, so six pages can share the work (each needs its own browser profile: they use localStorage)
async function run(tests){ const sh=(location.search.match(/shard=(\d+)\/(\d+)/)||[]).slice(1).map(Number); if(sh.length) tests=tests.filter((_,i)=>i%sh[1]===sh[0]-1);
  for(const [name,fn] of tests){ try{ await fn(); }catch(e){ fails.push('ERROR: '+name+' '+e.message); } }
  const out=document.createElement('pre'); out.id='out'; out.textContent=fails.length?fails.join('\n'):'PASS '+n; document.body.appendChild(out); fetch('/result',{method:'POST',body:out.textContent}).catch(()=>{}); }
