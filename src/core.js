/* Pure logic shared by the app and the tests. No DOM access here. */
const CHORD=/^[A-G](#|b)?(maj13|maj11|maj9|maj7|maj|M7|min|m7b5|m11|m9|m7|m6|m|dim7|dim|°7|°|ø7|ø|aug|\+|sus2|sus4|sus|add2|add4|add9|add11|6\/9|b5|#5|b9|#9|#11|b13|2|4|5|6|7|9|11|13|\((maj7|\+oct|add\d+|[#b]?\d+)\))*(\/[A-G](#|b)?)?$/;
const isChordWord=w=>{const p=w.split(/-|→|\.\.\./).filter(Boolean);return p.length>0&&p.every(x=>CHORD.test(x))};
function tokens(line){
  const out=[];
  line.split('│').forEach(seg=>{
    seg=seg.trim(); if(!seg) return;
    // a /note/ starts and ends at a space or the edge, so "Gm/Eb Gm/D" stays two slash chords
    seg.split(/(?<!\S)(\/[^\/]+\/)(?!\S)/).forEach(part=>{
      part=part.trim(); if(!part) return;
      let m=part.match(/^\/x(\d+)\/$/);
      if(m){out.push({k:'rep',v:'×'+m[1]});return}
      if(/^\/.+\/$/.test(part)){out.push({k:'loud',v:part.slice(1,-1).trim()});return}
      m=part.match(/^×\s*(\d+)$/);
      if(m){out.push({k:'rep',v:'×'+m[1]});return}
      const w=part.split(/\s+/); let i=0;
      while(i<w.length&&isChordWord(w[i])) i++;
      if(i>0) out.push({k:'ch',v:w.slice(0,i).join(' ')});
      if(i<w.length) out.push({k:'note',v:w.slice(i).join(' ')});
    });
  });
  return out;
}

/* ---------- typed chart <-> sections ---------- */
// A chord line has a bar (| or │) or starts with a chord. Anything else is a section label.
const PART_WORD=/^(part|section|част|частта|секция|дял)$/i;
const isChordLine=l=>{ if(/[|│]/.test(l)) return true; const w=l.split(/\s+/); return isChordWord(w[0])&&!(w.length===2&&PART_WORD.test(w[1])); };
function parseChart(text){
  const out=[]; let cur=null, blank=false;
  String(text||'').replace(/\r/g,'').split('\n').forEach(raw=>{
    const l=raw.trim();
    if(!l){ blank=true; return; }
    if(isChordLine(l)){
      // a bar before the repeat mark keeps "Am/G  /x2/" from reading as a /…/ note
      let line=l.replace(/\|/g,'│').replace(/\s*\(?\s*(?:[x×х]\s*(\d+)|(\d+)\s*[x×х])\s*\)?\s*$/i,(m,a,b)=>' │  /x'+(a||b)+'/').replace(/│\s*│(  \/x\d+\/)$/,'│$1');
      if(!cur||(blank&&cur.c.length)){ cur={l:'',c:[]}; out.push(cur); }
      cur.c.push(line);
    } else {
      cur={l:l.replace(/^\[\s*|\s*\]$/g,'').replace(/\s*:$/,'').trim(),c:[]}; out.push(cur);
    }
    blank=false;
  });
  return out;
}
function chartLine(line){
  const m=line.match(/^(.*?)\s*\/x(\d+)\/\s*$/);
  let body=(m?m[1]:line).replace(/│/g,'|').trim().replace(/^\|\s*/,'').replace(/\s*\|$/,'').trim();
  if(!/\|/.test(body)&&!isChordWord(body.split(/\s+/)[0]||'')) body='| '+body; // keep it a chord line on the way back
  return body+(m?'  x'+m[2]:'');
}
function serializeChart(sections){
  return (sections||[]).map(s=>[s.l?(isChordLine(s.l)?'['+s.l+']':s.l):null].concat(s.c.map(chartLine)).filter(x=>x!==null).join('\n')).join('\n\n');
}

/* ---------- gigs and files ---------- */
const newId=now=>'u'+now.toString(36);
const clone=o=>JSON.parse(JSON.stringify(o));
// Files come from other people: keep only the fields the app knows, with the right types.
const str=v=>typeof v==='string'?v:(typeof v==='number'?String(v):'');
function sanitizeSong(x){
  if(!x||typeof x!=='object') return null;
  if(typeof x.break==='string') return {break:x.break};
  const title=str(x.title).trim(); if(!title) return null;
  const capo=str(x.capo).trim();
  const hasChords=Array.isArray(x.sections)&&x.sections.some(s=>s&&typeof s==='object');
  const y={title,key:str(x.key).trim()||(hasChords?'C':''),capo:/^[0-9]$/.test(capo)&&capo!=='0'?capo:'',
    sections:(Array.isArray(x.sections)?x.sections:[]).filter(s=>s&&typeof s==='object').map(s=>({l:str(s.l),c:(Array.isArray(s.c)?s.c:[]).filter(l=>typeof l==='string')}))};
  if(str(x.artist)) y.artist=str(x.artist);
  if('bpm' in x){ const b=parseInt(x.bpm,10); y.bpm=(String(b)===str(x.bpm).trim()&&b>=30&&b<=300)?b:null; }
  if('beats' in x){ const b=parseInt(x.beats,10); if(String(b)===str(x.beats).trim()&&b>=2&&b<=12) y.beats=b; }
  if(x.web===true) y.web=true;
  if(Array.isArray(x.sources)) y.sources=x.sources.filter(u=>typeof u==='string'&&/^https?:\/\//i.test(u));
  if(str(x.webNote)) y.webNote=str(x.webNote);
  { const d=parseInt(x.dur,10); if(d>=10&&d<=3600) y.dur=d; }
  { const v=Math.round(+x.spd); if(v>=1&&v<=30) y.spd=v; }   // its own scroll speed, shared with the band
  if(x.tip&&typeof x.tip==='object') y.tip={en:str(x.tip.en),bg:str(x.tip.bg)};
  if(typeof x.lyrics==='string'&&x.lyrics.trim()) y.lyrics=x.lyrics.replace(/\r/g,'').slice(0,30000);
  if(typeof x.sheet==='string'&&x.sheet.trim()) y.sheet=x.sheet.replace(/\r/g,'').slice(0,40000);
  if(Array.isArray(x.tabs)){ const t=x.tabs.map(sanitizeTab).filter(Boolean).slice(0,20); if(t.length) y.tabs=t; }
  return y;
}
// Rhythm in a tab (v2): d[i] is the length of beat i ('1' whole … '16' sixteenth, '.' for a dot), null for a bar line
const TAB_TS=['4/4','2/4','3/4','5/4','6/8','12/8'];
const tabLen=code=>{ const m=/^(1|2|4|8|16)(\.?)$/.exec(String(code||'')); return m?(4/+m[1])*(m[2]?1.5:1):0; };
const tsBeats=ts=>{ if(!TAB_TS.includes(ts)) return 4; const [n,q]=ts.split('/').map(Number); return n*4/q; };
// the bars of a tab: columns between bar lines, with how long they are against the time signature
function tabFill(cols,d,ts){
  const full=tsBeats(ts), out=[]; let start=0, len=0, beats=0;
  const close=end=>{ if(beats) out.push({start,end,len,state:Math.abs(len-full)<1e-9?'ok':len>full?'long':'short'}); };
  cols.forEach((c,i)=>{ if(c==='|'){ close(i); start=i+1; len=0; beats=0; } else { len+=tabLen(d&&d[i]); beats++; } });
  close(cols.length); return out;
}
// place the bar lines again from the lengths, from column `from` on (earlier bars stay)
function tabRebar(cols,d,ts,from=0){
  const full=tsBeats(ts); let start=0;
  for(let i=Math.min(from,cols.length)-1;i>=0;i--) if(cols[i]==='|'){ start=i+1; break; }
  const oc=[], od=[];
  cols.forEach((c,i)=>{ if(c==='|'&&i>=from) return; oc.push(c); od.push(d?d[i]:null); });
  const nc=oc.slice(0,start), nd=od.slice(0,start); let len=0;
  for(let i=start;i<oc.length;i++){ nc.push(oc[i]); nd.push(od[i]);
    if(oc[i]==='|'){ len=0; continue; }
    len+=tabLen(od[i]); if(len>=full-1e-9){ nc.push('|'); nd.push(null); len=0; } }
  return {cols:nc,d:nd};
}
// after Text mode: keep the lengths if the beats are still the same number
function tabKeepD(oldCols,oldD,newCols){
  if(!oldD) return null;
  const lens=oldCols.map((c,i)=>c==='|'?null:oldD[i]).filter(x=>x!==null);
  if(newCols.filter(c=>c!=='|').length!==lens.length) return null;
  let k=0; return newCols.map(c=>c==='|'?null:lens[k++]);
}
// The tab editor's model: a state and actions, so every edit can be tested without a screen.
// st = {s, cols, d (null in an old tab without rhythm), ts, c, r, len, dot, pend, clip, err}
// The cursor is on column c (a beat or a bar line) and string r; c === cols.length is the place after the end to type into.
function tabEditNew(tab,strings){
  const t=tab||{}, s=(t.s||strings||TAB_STD).slice();
  const cols=(t.cols||[]).map(c=>c==='|'?'|':s.map((_,i)=>String(c[i]||'')));
  const d=tab?(Array.isArray(t.d)&&t.d.length===cols.length?t.d.slice():null):[];
  return {s,cols,d,ts:TAB_TS.includes(t.ts)?t.ts:'4/4',c:cols.length,r:0,len:'8',dot:false,pend:null,clip:null,err:null};
}
function tabEdit(st,a){
  const cols=st.cols.map(c=>c==='|'?'|':c.slice()), d=st.d?st.d.slice():null, N=st.s.length;
  let {c,r,len,dot,ts,clip}=st, pend=null, err=null;
  const code=()=>len+(dot?'.':''), beat=i=>i<cols.length&&cols[i]!=='|';
  const empty=()=>Array(N).fill(''), clamp=()=>{ c=Math.max(0,Math.min(c,cols.length)); r=Math.max(0,Math.min(r,N-1)); };
  const put=(i,col,dd)=>{ cols.splice(i,0,col); if(d) d.splice(i,0,dd===undefined?(col==='|'?null:code()):dd); };
  const del=(i,n=1)=>{ cols.splice(i,n); if(d) d.splice(i,n); };
  const show=()=>{ if(d&&beat(c)&&d[c]){ len=d[c].replace('.',''); dot=d[c].endsWith('.'); } };
  // the bar around column i: [start, end) of its beats; a bar line belongs to the bar before it
  const barAt=i=>{ let e=Math.min(i,cols.length-1); if(cols[e]==='|') e--; let start=0, end=cols.length;
    for(let j=e;j>=0;j--) if(cols[j]==='|'){ start=j+1; break; }
    for(let j=Math.max(e,0);j<cols.length;j++) if(cols[j]==='|'){ end=j; break; }
    return {start,end}; };
  // a beat just written at the very end: close the bar when it is full
  const autoBar=()=>{ if(!d||cols[cols.length-1]==='|') return; const f=tabFill(cols,d,ts), last=f[f.length-1];
    if(last&&last.end===cols.length&&last.state!=='short') put(cols.length,'|'); };   // full, or over (the bar shows red)
  // a place to write: a new beat at the end, or after a bar line the cursor is on
  const closeFull=()=>{ if(!d||!cols.length||cols[cols.length-1]==='|') return; const f=tabFill(cols,d,ts), last=f[f.length-1];
    if(last&&last.end===cols.length&&last.state!=='short') put(cols.length,'|'); };
  const slot=()=>{ let fresh=false; if(c>=cols.length){ closeFull(); put(cols.length,empty()); c=cols.length-1; fresh=true; } else if(cols[c]==='|'){ put(c+1,empty()); c++; } return fresh; };
  const paste=(i,bar)=>{ // put a copied bar in after the bar that ends at i
    let at=i; if(cols[at]==='|') at++; else if(at>0){ put(at,'|'); at++; }
    bar.cols.forEach((x,j)=>put(at+j,x==='|'?'|':x.slice(),d?(bar.d?bar.d[j]:code()):undefined));
    if(at+bar.cols.length<cols.length&&cols[at+bar.cols.length]!=='|') put(at+bar.cols.length,'|');
    else if(at+bar.cols.length===cols.length&&d) put(cols.length,'|');
    return at; };
  switch(a.k){
    case 'tap': c=a.c; r=a.r; clamp(); show(); break;
    case 'move': { r+=a.dr||0; let step=a.dc||0;
      while(step){ const dir=Math.sign(step); c+=dir; while(c>0&&c<cols.length&&cols[c]==='|') c+=dir; step-=dir; }
      clamp(); show(); break; }
    case 'digit': case 'x': {
      const p=st.pend, fresh=slot();
      let v=a.k==='x'?'x':String(a.v);
      if(a.k==='digit'&&p&&p.c===c&&p.r===r&&a.t-p.t<=1000&&/^\d$/.test(cols[c][r])&&+(cols[c][r]+v)<=24) v=cols[c][r]+v;
      else if(a.k==='digit') pend={c,r,t:a.t};
      if(v.length>1) pend=null;
      cols[c][r]=v; if(fresh) autoBar(); break; }
    case 'set': {   // the fretboard: fret v on string a.r at the cursor beat; the same fret again takes it off
      r=Math.max(0,Math.min(a.r,N-1)); const v=String(a.v).slice(0,8);
      if(beat(c)&&cols[c][r]===v){ cols[c][r]=''; break; }
      const fresh=slot(); cols[c][r]=v; if(fresh) autoBar(); break; }
    case 'tech': {
      let at=c; if(!beat(at)||!cols[at][r]){ at=c-1; while(at>=0&&cols[at]==='|') at--; }   // at the end place: the note before it
      if(at<0||!beat(at)||!cols[at][r]){ err='note'; break; }
      cols[at][r]=(cols[at][r]+a.v).slice(0,8);
      if(d&&at===c&&/^[hp\/\\]$/.test(a.v)){ let j=c+1; if(cols[j]==='|') j++;   // the next note, after a bar line if there is one
        if(j>=cols.length) c=cols.length; else if(beat(j)&&!cols[j][r]) c=j; else { put(j,empty()); c=j; } }
      break; }
    case 'len': len=a.v; if(d&&beat(c)) d[c]=code(); break;
    case 'dot': dot=!dot; if(d&&beat(c)) d[c]=code(); break;
    case 'next':
      if(c>=cols.length){ closeFull(); put(cols.length,empty()); autoBar(); c=cols.length; }
      else { c++; while(c<cols.length&&cols[c]==='|') c++; show(); }
      break;
    case 'rest':   // this beat becomes a rest (or a rest at the end), then on to the next beat
      if(beat(c)){ cols[c]=empty(); c++; while(c<cols.length&&cols[c]==='|') c++; show(); }
      else { if(c<cols.length) c=cols.length; closeFull(); put(cols.length,empty()); autoBar(); c=cols.length; }
      break;
    case 'insert': put(c,empty()); break;
    case 'delbeat': if(c<cols.length) del(c); clamp(); break;
    case 'back':
      if(c>=cols.length){ if(!cols.length) break; c=cols.length-1; if(cols[c]==='|'){ del(c); c=cols.length; break; } }
      if(cols[c]==='|') del(c);
      else if(cols[c][r]) cols[c][r]='';
      else if(cols[c].some(Boolean)){ c--; while(c>0&&cols[c]==='|') c--; }
      else { del(c); if(c>0) c--; }
      clamp(); break;
    case 'bar': if(cols[c]==='|') del(c); else { put(c,'|'); c++; } break;
    case 'barCopy': { const b=barAt(c); clip={cols:cols.slice(b.start,b.end).map(x=>x.slice()),d:d?d.slice(b.start,b.end):null}; break; }
    case 'barPaste': case 'barDup': {
      const b=barAt(c), src=a.k==='barDup'?{cols:cols.slice(b.start,b.end).map(x=>x.slice()),d:d?d.slice(b.start,b.end):null}:clip;
      if(!src||!src.cols.length){ err='clip'; break; }
      c=paste(b.end,src); break; }
    case 'barDel': { const b=barAt(c); if(b.end<cols.length) del(b.start,b.end-b.start+1); else if(b.start>0) del(b.start-1,b.end-b.start+1); else del(b.start,b.end-b.start); c=b.start; clamp(); break; }
    case 'barClear': { const b=barAt(c); for(let j=b.start;j<b.end;j++) cols[j]=empty(); break; }
    case 'rebar': if(d){ const b=barAt(c), x=tabRebar(cols,d,ts,b.start); cols.splice(0,cols.length,...x.cols); d.splice(0,d.length,...x.d); clamp(); } break;
    case 'ts': ts=TAB_TS.includes(a.v)?a.v:'4/4'; if(d){ const x=tabRebar(cols,d,ts,0); cols.splice(0,cols.length,...x.cols); d.splice(0,d.length,...x.d); clamp(); } break;
    case 'rhythm': if(!d) return Object.assign({},st,{d:cols.map(x=>x==='|'?null:'8'),len:'8',dot:false,err:null,pend:null});
  }
  return {s:st.s,cols,d,ts,c,r,len,dot,pend,clip,err};
}
// what gets saved: an old tab is cleaned as before (no empty beats or bar lines at the ends); a rhythm tab keeps its rests
function tabEditOut(st){
  const cols=st.cols.map(c=>c==='|'?'|':c.slice()), d=st.d?st.d.slice():null, has=c=>Array.isArray(c)&&c.some(Boolean);
  if(d){ while(cols.length&&cols[cols.length-1]==='|'){ cols.pop(); d.pop(); } }
  else { while(cols.length&&(cols[cols.length-1]==='|'||!has(cols[cols.length-1]))) cols.pop(); while(cols.length&&cols[0]==='|') cols.shift(); }
  const o={s:st.s.slice(),cols}; if(d) o.d=d; if(d&&st.ts!=='4/4') o.ts=st.ts; return o;
}
// Text mode drops rests (all-dash columns aren't read back). Put them back between the same notes,
// keep the bar lines from the text and every length. null when the number of notes changed.
function tabMergeText(oldCols,oldD,newCols){
  if(!oldD) return null;
  const has=c=>Array.isArray(c)&&c.some(Boolean), oldNotes=[], restsAfter=[[]];
  oldCols.forEach((c,i)=>{ if(c==='|') return; if(has(c)){ oldNotes.push(oldD[i]); restsAfter.push([]); } else restsAfter[restsAfter.length-1].push({c,d:oldD[i]}); });
  const newNotes=newCols.filter(has).length; if(newNotes!==oldNotes.length) return null;
  const cols=[], d=[]; let k=0;
  restsAfter[0].forEach(x=>{ cols.push(x.c.slice()); d.push(x.d); });
  newCols.forEach(c=>{ if(c==='|'){ cols.push('|'); d.push(null); return; } if(!has(c)) return;
    cols.push(c.slice()); d.push(oldNotes[k]); k++; restsAfter[k].forEach(x=>{ cols.push(x.c.slice()); d.push(x.d); }); });
  return {cols,d};
}
function sanitizeTab(t){
  if(!t||typeof t!=='object'||!Array.isArray(t.s)||!Array.isArray(t.cols)) return null;
  const s=t.s.slice(0,8).map(v=>str(v).trim().slice(0,3)||'?'); if(s.length<4) return null;
  const cols=t.cols.slice(0,4000).map(c=>c==='|'?'|':Array.isArray(c)?s.map((_,i)=>str(c[i]).replace(/[\s|\-]/g,'').slice(0,8)):null).filter(Boolean);
  if(!cols.length) return null;
  const y={l:str(t.l).trim().slice(0,40),at:str(t.at).trim().slice(0,40),n:Math.max(1,Math.min(50,parseInt(t.n,10)||1)),s,cols};
  if(str(t.after).trim()){ y.after=str(t.after).trim().slice(0,40); y.an=Math.max(1,Math.min(50,parseInt(t.an,10)||1)); }
  else if(t.after==='') y.after='';
  if(Array.isArray(t.d)&&t.d.length===cols.length&&cols.every((c,i)=>c==='|'?t.d[i]==null:tabLen(t.d[i])>0)) y.d=cols.map((c,i)=>c==='|'?null:String(t.d[i]));
  if(TAB_TS.includes(t.ts)&&t.ts!=='4/4') y.ts=t.ts;
  return y;
}
function sanitizeGig(g){
  if(!g||typeof g.id!=='string'||!/^[a-z0-9]+$/.test(g.id)||typeof g.name!=='string'||!Array.isArray(g.sets)) return null;
  const out={id:g.id,name:g.name}; if(typeof g.start==='string'&&/^([01]?\d|2[0-3]):[0-5]\d$/.test(g.start)) out.start=g.start;
  return Object.assign(out,{sets:g.sets.filter(s=>s&&typeof s==='object').map(s=>({name:str(s.name),songs:(Array.isArray(s.songs)?s.songs:[]).map(sanitizeSong).filter(Boolean)}))});
}
const sanitizeGigs=a=>Array.isArray(a)?a.map(sanitizeGig).filter(Boolean):[];
function validateGigFile(o){
  if(!o||o.kind!=='setlists-gigs'||!Array.isArray(o.gigs)) return {ok:false,error:'not a setlist file'};
  const gigs=sanitizeGigs(o.gigs);
  return gigs.length===o.gigs.length?{ok:true,gigs}:{ok:false,error:'broken gig in file'};
}
const makeGigFile=(gigs,today)=>({kind:'setlists-gigs',v:1,made:today,gigs:clone(gigs)});
// A gig from a file with another id but the same name as one gig here is that gig: it takes the id here,
// so loading it updates the gig (and, when the gig is shared, the band gets it) instead of adding a second one.
function matchImport(existing,incoming){
  const key=n=>String(n||'').trim().toLowerCase(), taken=new Set();
  return clone(incoming).map(g=>{
    if(existing.some(e=>e.id===g.id)){ taken.add(g.id); return g; }
    const same=existing.filter(e=>key(e.name)&&key(e.name)===key(g.name));
    if(same.length===1&&!taken.has(same[0].id)&&!incoming.some(x=>x.id===same[0].id)){ taken.add(same[0].id); g.id=same[0].id; }
    return g; });
}
const importConflicts=(existing,incoming)=>incoming.filter(g=>existing.some(e=>e.id===g.id)).map(g=>g.id);
// Updating a gig from a file someone sent: their songs come in, and songs you have that
// weren't in the file stay (added at the end), so a partial send never deletes anything.
function keepMissing(local,incoming,tk){
  const out=clone(incoming); if(!local) return out;
  const have=new Set(); out.sets.forEach(s=>s.songs.forEach(x=>{ if(x[tk]!==undefined) have.add(x[tk]); }));
  const extra=[]; local.sets.forEach(s=>s.songs.forEach(x=>{ if(x[tk]!==undefined&&!have.has(x[tk])){ have.add(x[tk]); extra.push(clone(x)); } }));
  if(extra.length){ if(!out.sets.length) out.sets.push({name:'',songs:[]}); out.sets[out.sets.length-1].songs.push(...extra); }
  return out;
}
function applyImport(existing,incoming,mode){
  const out=clone(existing);
  clone(incoming).forEach(g=>{
    const i=out.findIndex(e=>e.id===g.id);
    if(i<0){ out.push(g); return; }
    if(mode==='replace'){ out[i]=g; return; }
    let n=2; while(out.some(e=>e.id===g.id+n)) n++;
    g.id=g.id+n; g.name=g.name+' ('+n+')'; out.push(g);
  });
  return out;
}

/* ---------- gig editor list ---------- */
function flattenGig(gig){
  const items=[];
  gig.sets.forEach((s,i)=>{
    if(s.name||i>0) items.push({k:'set',name:s.name});
    s.songs.forEach(x=>items.push(x.break!==undefined?{k:'break',text:x.break}:{k:'song',song:x}));
  });
  return items;
}
function unflattenGig(items){
  const sets=[];
  items.forEach(it=>{
    if(it.k==='set'){ sets.push({name:it.name,songs:[]}); return; }
    if(!sets.length) sets.push({name:'',songs:[]});
    sets[sets.length-1].songs.push(it.k==='break'?{break:it.text}:it.song);
  });
  return sets;
}

/* ---------- auto-scroll timing ---------- */
// One chord box between bar lines = one bar. A ×N repeat plays the bars since the previous
// repeat (or the start of the line) N times: "│ C │ G │ /x3/ │ D │" = C G C G C G D.
const BARLIKE=/^(N\.?C\.?|%|[A-H][#b]?[^\s\/]*(\/[A-H][#b]?)?)$/;
function lineBeats(line,beatsPerBar){
  let bars=0, group=0; const barred=/│/.test(line);
  String(line).split('│').forEach(seg=>{
    seg=seg.trim(); if(!seg) return;
    const r=seg.match(/\/x(\d+)\/\s*$/)||seg.match(/^×\s*(\d+)$/);
    const body=seg.replace(/\/x\d+\/\s*$/,'').replace(/^×\s*\d+$/,'').trim();
    // a box is a bar when it holds a chord, even one the app doesn't know, or N.C. or %; words like "riff" don't count
    const words=body.split(/\s+/).filter(w=>isChordWord(w)||BARLIKE.test(w));
    if(words.length) group+=barred?1:words.length;   // without bar lines ("G D Am C") each chord is a bar
    if(r){ bars+=group*(parseInt(r[1],10)||1); group=0; }
  });
  return Math.max(1,bars+group)*(beatsPerBar||4);
}
// Every chord line of the song in screen order, with its start and length in beats.
function songTimeline(sections,beatsPerBar){
  const out=[]; let at=0;
  (sections||[]).forEach(s=>s.c.forEach(line=>{ const b=lineBeats(line,beatsPerBar); out.push({start:at,beats:b}); at+=b; }));
  return out;
}

/* ---------- how long a gig runs ---------- */
const SONG_GUESS=210;   // a song with no length counts as 3:30
const breakMins=t=>{ const m=String(t||'').match(/(\d{1,3})\s*(?:min|мин|m\b|')/i)||String(t||'').match(/^\D*(\d{1,3})\D*$/); return m?Math.min(180,+m[1]):15; };
// "3:45", "3.45", "3,45" or "4" (minutes) -> seconds
function parseDur(t){ t=String(t||'').trim(); let m=t.match(/^(\d{1,2})[:.,](\d{2})$/); if(m&&+m[2]<60) return +m[1]*60+(+m[2]); m=t.match(/^(\d{1,2})$/); return m&&+m[1]>0?+m[1]*60:0; }
const fmtDur=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
// Every song and break in order with when it starts (seconds from the start of the gig). Sets called Bonus aren't played.
function gigTimeline(gig){
  let t=0; const sets=[];
  gig.sets.forEach(s=>{ const bonus=/^bonus$/i.test(String(s.name||'').trim()), S={bonus,start:t,len:0,guessed:0,songs:0,last:t,items:[]};
    s.songs.forEach(x=>{ const song=x.title!==undefined, d=song?(x.dur||SONG_GUESS):breakMins(x.break)*60;
      S.items.push({at:bonus?null:t,d,guess:song&&!x.dur});
      if(song){ S.songs++; S.len+=d; if(!x.dur) S.guessed++; }
      if(!bonus){ t+=d; if(song) S.last=t; } });
    S.end=t; sets.push(S); });
  return {sets,total:sets.filter(S=>!S.bonus).length?sets.filter(S=>!S.bonus&&S.songs).reduce((a,S)=>Math.max(a,S.last),0):0,guessed:sets.filter(S=>!S.bonus).reduce((a,S)=>a+S.guessed,0)};
}
// "21:00" + 3900 s -> "22:05"
function clockAt(start,sec){ const m=String(start||'').match(/^(\d{1,2}):(\d{2})$/); if(!m) return ''; const t=(+m[1]*60+(+m[2])+Math.round(sec/60))%1440; return Math.floor(t/60)+':'+String(t%60).padStart(2,'0'); }

/* ---------- share links ---------- */
// A share link is <app address>#get=<code>. Everything after # stays on the phones: GitHub never sees it.
// code = "z" + base64url(deflate(JSON)), or "j" + base64url(JSON) where the browser can't compress.
function b64uEnc(bytes){ let s=''; for(let i=0;i<bytes.length;i+=0x8000) s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function b64uDec(s){ const b=atob(String(s).replace(/-/g,'+').replace(/_/g,'/').replace(/\s+/g,'')); const out=new Uint8Array(b.length); for(let i=0;i<b.length;i++) out[i]=b.charCodeAt(i); return out; }
const pipeBytes=(bytes,stream)=>new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(b=>new Uint8Array(b));
async function packShare(obj,noZip){
  const raw=new TextEncoder().encode(JSON.stringify(obj));
  if(!noZip&&typeof CompressionStream==='function'){ try{ return 'z'+b64uEnc(await pipeBytes(raw,new CompressionStream('deflate-raw'))); }catch(e){} }
  return 'j'+b64uEnc(raw);
}
async function unpackShare(code){
  code=String(code||''); const kind=code[0]; let bytes=b64uDec(code.slice(1));
  if(kind==='z'){ if(typeof DecompressionStream!=='function') throw new Error('old browser'); bytes=await pipeBytes(bytes,new DecompressionStream('deflate-raw')); }
  else if(kind!=='j') throw new Error('not a share code');
  return JSON.parse(new TextDecoder().decode(bytes));
}
// The part of a link after #get= (the link may have been pasted with text around it).
const shareCodeOf=text=>{ const m=String(text||'').match(/#get=([A-Za-z0-9_-]+)/); return m?m[1]:null; };
const senderName=v=>typeof v==='string'?v.replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,40):'';
// Keep only the chosen songs (by position in the gig); sets left empty are dropped.
function pickSongs(gig,keep){
  let i=0;
  return {id:gig.id,name:gig.name,sets:gig.sets.map(s=>({name:s.name,songs:s.songs.filter(x=>(x.title===undefined&&x.t===undefined)?true:keep.has(i++))}))
    .map(s=>({name:s.name,songs:s.songs.filter((x,k,a)=>!(x.break!==undefined&&(k===0||k===a.length-1||a[k-1].break!==undefined)))}))
    .filter(s=>s.songs.some(x=>x.title!==undefined||x.t!==undefined))};
}

/* ---------- lyrics ---------- */
// Titles match across chords and lyrics whatever the case, spacing or punctuation.
const norm=t=>String(t).toLowerCase().replace(/[’`]/g,"'").replace(/[^\p{L}\p{N}]/gu,'');
// Looser match for the same song written two ways: "Wanna" = "want to", "Knockin'" = "knocking".
const songKey2=t=>norm(String(t).toLowerCase().replace(/\bwanna\b/g,'want to').replace(/\bgonna\b/g,'going to').replace(/\bgotta\b/g,'got to').replace(/(\w)in['’](?=\s|$)/g,'$1ing'));
const stKey=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const LABEL_WORDS='chorus|verse|bridge|pre-?chorus|intro|outro|refrain|hook|interlude|coda|tag|solo|припев|куплет|бридж|мост|интро|финал|рефрен|соло';
// a label may carry a repeat: "Chorus x2", "Припев (2х)", "Chorus ×2"
const LABEL=new RegExp('^\\[?\\s*(('+LABEL_WORDS+')(\\s*\\d+)?(\\s*\\(?\\s*(?:[xх×]\\s*\\d+|\\d+\\s*[xх×])\\s*\\)?)?)\\s*\\]?\\s*:?$','i');
const CHORUSY=/^(chorus|refrain|hook|припев|рефрен)/i;
function labelOf(line){
  const l=line.trim(); let m=l.match(LABEL); if(m) return m[1].replace(/\s+/g,' ');
  m=l.match(/^\[\s*([^\]]{1,30}?)\s*\]$/); return m?m[1]:null;
}
// Lyrics text -> stanzas; the chorus (marked, or repeated word for word) is shaded.
function parseLyrics(text){
  const stanzas=String(text||'').replace(/\r/g,'').split(/\n\s*\n/).map(s=>s.replace(/^\n+|\s+$/g,'')).filter(Boolean).map(s=>{
    const lines=s.split('\n'); const label=labelOf(lines[0]);
    return {label,lines:label?lines.slice(1):lines};
  });
  const count={}; stanzas.forEach(s=>{ if(s.lines.length){ const k=stKey(s.lines.join('\n')); count[k]=(count[k]||0)+1; } });
  stanzas.forEach(s=>{ s.rep=!!(s.label&&CHORUSY.test(s.label))||(s.lines.length>0&&count[stKey(s.lines.join('\n'))]>1); });
  return stanzas;
}
// Search: ignore case, accents (й→и, ѝ→и, é→e), apostrophes (don’t = dont) and extra spaces.
// Returns the folded text and, for each folded character, where it came from in the original.
function foldMap(s){ let f='', map=[]; s=String(s);
  for(let i=0;i<s.length;i++){ const c=s[i]; if(/['’‘`´]/.test(c)) continue;
    const d=c.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase(); if(/\s/.test(d)&&/\s$/.test(f)) continue;
    for(const ch of d){ f+=/\s/.test(ch)?' ':ch; map.push(i); } }
  return {f,map}; }
const fold=s=>foldMap(s).f.trim();

// Files from the old Gig Lyrics app: {kind:'lyrics-pack', gigs:[{id,name,sets:[{name,songs:[{t,a,x}]}]}], texts:{x:text}}
function sanitizeLyricsPack(o){
  if(!o||o.kind!=='lyrics-pack'||!Array.isArray(o.gigs)) return null;
  const texts=Object.create(null); Object.entries(o.texts&&typeof o.texts==='object'?o.texts:{}).forEach(([k,v])=>{ if(typeof v==='string') texts[k]=v; });
  const gigs=o.gigs.filter(g=>g&&typeof g.id==='string'&&/^[a-z0-9]+$/.test(g.id)&&typeof g.name==='string'&&Array.isArray(g.sets))
    .map(g=>({id:g.id,name:g.name,sets:g.sets.filter(s=>s&&typeof s==='object').map(s=>({name:str(s.name),songs:(Array.isArray(s.songs)?s.songs:[])
      .filter(x=>x&&typeof x==='object'&&str(x.t).trim()).map(x=>({t:str(x.t).trim(),a:str(x.a),x:str(x.x)}))}))}));
  return {gigs,texts};
}
// Put lyrics into chord gigs. Songs get their lyrics by title (from any lyrics gig); lyrics gigs
// that aren't here yet come in as new gigs; songs a lyrics gig has that its chord gig lacks are added.
// editOf(title) may return your own fixed lyrics for a title, which win.
function mergeLyricsPack(gigs,pack,editOf,replace){
  const out=clone(gigs), own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const textOf=x=>{ const e=editOf&&editOf(x.t); if(typeof e==='string'&&e.trim()) return e; return x.x&&own(pack.texts,x.x)?pack.texts[x.x]:''; };
  const byTitle=Object.create(null);
  pack.gigs.forEach(g=>g.sets.forEach(s=>s.songs.forEach(x=>{ const k=songKey2(x.t), t=textOf(x); if(t&&!(k in byTitle)) byTitle[k]=t; })));
  const lyr=t=>byTitle[songKey2(t)]||'';
  out.forEach(g=>g.sets.forEach(s=>s.songs.forEach(x=>{ if(x.title&&(replace||!x.lyrics)&&lyr(x.title)) x.lyrics=lyr(x.title); })));
  const toSong=x=>{ const y={title:x.t,key:'',capo:'',sections:[]}; if(x.a) y.artist=x.a; const t=textOf(x)||lyr(x.t); if(t) y.lyrics=t; return y; };
  pack.gigs.forEach(lg=>{
    const g=out.find(e=>e.id===lg.id);
    if(!g){ out.push({id:lg.id,name:lg.name,sets:lg.sets.map(s=>({name:s.name,songs:s.songs.map(toSong)}))}); return; }
    const have=new Set(); g.sets.forEach(s=>s.songs.forEach(x=>{ if(x.title) have.add(songKey2(x.title)); }));
    const extra=[]; lg.sets.forEach(s=>s.songs.forEach(x=>{ const k=songKey2(x.t); if(!have.has(k)){ have.add(k); extra.push(toSong(x)); } }));
    if(extra.length){ if(!g.sets.length) g.sets.push({name:'',songs:[]}); g.sets[g.sets.length-1].songs.push(...extra); }
  });
  return out;
}

// Signing in on a device: the cloud copy of a gig replaces this device's copy. Whatever this device had that
// the cloud copy lacks comes back on top of it: chords, lyrics, artist, whole songs and whole gigs. Nothing is overwritten.
function fillGaps(cur,old){
  const out=clone(cur);
  old.forEach(o=>{ const g=out.find(x=>x.id===o.id); if(!g){ out.push(clone(o)); return; }
    const all=[]; g.sets.forEach(s=>s.songs.forEach(x=>{ if(x.title!==undefined) all.push(x); }));
    o.sets.forEach(os=>os.songs.forEach(y=>{ if(y.title===undefined) return;
      const x=all.find(z=>songKey2(z.title)===songKey2(y.title));
      if(!x){ if(!g.sets.length) g.sets.push({name:os.name,songs:[]});
        const set=g.sets.find(s=>s.name===os.name)||g.sets[g.sets.length-1], c=clone(y); set.songs.push(c); all.push(c); return; }
      if(!(x.sections||[]).length&&(y.sections||[]).length){ x.sections=clone(y.sections); ['key','capo','beats'].forEach(k=>{ if(y[k]!==undefined&&y[k]!=='') x[k]=y[k]; }); if(!x.bpm&&y.bpm) x.bpm=y.bpm; }
      if(!x.lyrics&&y.lyrics) x.lyrics=y.lyrics;
      if(!x.artist&&y.artist) x.artist=y.artist; if(!x.dur&&y.dur) x.dur=y.dur; })); });
  return out;
}

/* ---------- reading chord sheets: PDF pages or pasted text ---------- */
// Repeat marks as people write them: x2, 2x, х2, ×2, *2, (x2), (2x), [x2], |x2|, /x2/
const REP_RX=[/\(\s*[xх×*]\s*(\d+)\s*\)/gi,/\(\s*(\d+)\s*[xх×]\s*\)/gi,/\[\s*[xх×]\s*(\d+)\s*\]/gi,/\|\s*[xх×]\s*(\d+)\s*\|/gi,/\/\s*[xх×]\s*(\d+)\s*\//gi,/(^|\s)[xх×*]\s?(\d+)(?=\s|$)/gi,/(^|\s)(\d+)\s?[xх×](?=\s|$)/gi];
function markReps(t){ REP_RX.forEach((r,i)=>{ t=t.replace(r,(...m)=>(i<5?'':m[1])+' /x'+(i<5?m[1]:m[2])+'/ '); }); return t; }
const SEP=/^([-–—~>,.;:|│\/\\%]+|->|=>)$/;
const CYR_L={'А':'A','В':'B','С':'C','Е':'E','Н':'H','а':'a','м':'m'};   // chords typed on a Cyrillic keyboard
// One written chord -> the app's chord, or null. German/Central European names: H = B (and then B = Bb).
function chordOf(w,german){
  let t=String(w).replace(/♯/g,'#').replace(/♭/g,'b').replace(/[,;:]+$/,'');
  if(/^\[[^\]]+\]$/.test(t)||(/^\([^)]+\)$/.test(t)&&!/^\((maj7|\+oct|[#b]?\d+)\)$/.test(t))) t=t.slice(1,-1).trim();
  t=t.replace(/->|=>/g,'→');
  if(/[АВСЕНам]/.test(t)) t=t.replace(/[АВСЕНам]/g,c=>CYR_L[c]);
  if(german) t=t.replace(/(^|\/)B(?!b)/g,'$1Bb');
  t=t.replace(/(^|\/)H/g,'$1B');
  return t.length<=16&&isChordWord(t)?t:null;
}
const sheetWords=t=>String(t).match(/\([^)]*\)|\[[^\]]*\]|\S+/g)||[];
// Is this a line of chords? Words in brackets are notes; a few words after the chords are a note too.
// Chords written the German way (H for B, B for Bb)?
const isGerman=lines=>lines.some(l=>/(^|[\s\[(|])[HН](?=$|[\s\])|\/,]|m|maj|sus|dim|add|aug|\d)/.test(l)&&(chordLineKind(l)||!!sheetLabel(l)));
function chordLineKind(t,german){
  let chords=0, words=0, first=null;
  sheetWords(markReps(t)).forEach(w=>{ if(SEP.test(w)||/^\/x\d+\/$/.test(w)||/^N\.?C\.?$/i.test(w)||/^\*\S/.test(w)) return;
    const c=chordOf(w,german); if(first===null) first=!!c||/^[(\[]/.test(w);
    if(c) chords++; else if(!/^[(\[]/.test(w)) words++; });
  return chords>=1&&words===0||(chords>=2&&first&&chords/(chords+words)>=0.7);
}
const isChordOnly=t=>chordLineKind(t,false);
// "G - D - Em C x2 (slow)" -> "│ G │ D │ Em │ C │  /x2/ │ (slow) │". With bars, the chords of one bar stay together.
function sheetChordLine(text,german){
  text=markReps(String(text).trim()); if(!text) return '';
  const bars=/[|│]/.test(text)?text.split(/[|│]/):null, segs=[];
  (bars||[text]).forEach(part=>{ let chs=[], note=[];
    const flushC=()=>{ if(chs.length){ if(chs.some(c=>c.includes('/'))) segs.push(...chs); else segs.push(chs.join(' ')); chs=[]; } }, flushN=()=>{ if(note.length){ segs.push(note.join(' ')); note=[]; } };
    sheetWords(part).forEach(w=>{
      if(SEP.test(w)) return;
      if(/^\/x\d+\/$/.test(w)){ flushC(); flushN(); segs.push(' '+w); return; }
      const c=note.length&&/\($/.test(note.join(' '))?null:chordOf(w,german);
      if(c){ flushN(); if(bars) chs.push(c); else segs.push(c); return; }
      flushC(); note.push(w); });
    flushC(); flushN(); });
  return segs.length?'│ '+segs.join(' │ ')+' │':'';
}
const MORE_LABELS='riff|instrumental|post[- ]?chorus|pre[- ]chorus|ending|пре-?припев|предприпев|кода|инструментал';
// "[Verse 1] Am G" / "Chorus:" / "(Chorus)" / "Intro G D Em" / "Припев x2" -> {l, rest}
function sheetLabel(t){
  let m=t.match(/^\[([^\]]{1,40})\]\s*(.*)$/); if(m) return chordOf('['+m[1]+']')?null:{l:m[1].trim(),rest:m[2]};
  m=t.match(/^\(([^)]{1,30})\)\s*:?$/); if(m&&labelOf(m[1])) return {l:labelOf(m[1]),rest:''};
  const l=labelOf(t)||(new RegExp('^('+MORE_LABELS+')(\\s*\\d+)?\\s*:?$','i').test(t)?t.replace(/\s*:$/,''):null); if(l) return {l:l.replace(/\s*:$/,''),rest:''};
  m=t.match(new RegExp('^((?:'+LABEL_WORDS+'|'+MORE_LABELS+')(?:\\s*\\d+)?(?:\\s*\\(?\\s*(?:[xх×]\\s*\\d+|\\d+\\s*[xх×])\\s*\\)?)?)\\s*[:\\-–.)]?\\s+(.+)$','i'));
  if(m&&chordLineKind(m[2])) return {l:m[1].trim(),rest:m[2]};
  m=t.match(new RegExp('^((?:'+LABEL_WORDS+'|'+MORE_LABELS+')(?:\\s*\\d+)?)\\s*:\\s*(.+)$','i'));   // "Chorus: words on the same line"
  if(m) return {l:m[1].trim(),rest:m[2]};
  return null;
}
const isTabLine=t=>/^[A-Ga-g][#b]?\s*[|:]/.test(t)&&(t.match(/-/g)||[]).length>=4&&/^[A-Ga-g][#b]?\s*[|:][-–\d|:hpbrsxvt\/\\~()\s.^*]+$/i.test(t);
// Lines of one song (no title) -> {sections, lyrics, key, bpm}. A label starts a part; chord lines are its chords; the rest are the words.
function sheetBody(lines){
  lines=lines.map(x=>String(x).replace(/\s+/g,' ').trim());
  const german=isGerman(lines);
  const sections=[], stanzas=[]; let sec=null, st=null, blank=false, keyHint='', bpm=0;
  const verse=l=>{ st={l,lines:[]}; stanzas.push(st); };
  const lyricAt=j=>{ const n=lines[j]; return !!n&&!sheetLabel(n)&&!chordLineKind(n,german)&&!isTabLine(n)&&!/^(?:key|тоналност|bpm|tempo|темпо|tuning|строй|strumming|difficulty|author|chords?)\s*[:\-]/i.test(n); };
  lines.forEach((t,j)=>{
    if(!t){ blank=true; if(st&&st.lines.length) st=null; return; }
    let m=t.match(/^(?:key|тоналност)\s*[:\-]\s*(\S+)/i); if(m){ const c=chordOf(m[1],german); if(c) keyHint=c.match(/^[A-G][#b]?m?(?!aj)/)[0]; return; }
    m=t.match(/^(?:bpm|tempo|темпо)\s*[:\-]?\s*(\d{2,3})\b/i); if(m){ bpm=+m[1]; return; }
    if(/^(?:tuning|строй|strumming|difficulty|author|chords?)\s*[:\-]/i.test(t)||isTabLine(t)){ blank=false; return; }
    const lab=sheetLabel(t);
    if(lab){ sec={l:lab.l,c:[]}; sections.push(sec); verse(lab.l); if(lab.rest&&/[|│]/.test(lab.rest)) sec.hand=true;
      if(lab.rest){ const ws=sheetWords(markReps(lab.rest)); if(ws.length<=2||ws.some(w=>chordOf(w,german)||/^\/x\d+\/$/.test(w)||/^\[/.test(w))) sec.c.push(sheetChordLine(lab.rest,german)); else st.lines.push(lab.rest); } }
    else if(chordLineKind(t,german)){ if(!sec||(blank&&sec.c.length)){ sec={l:'',c:[]}; sections.push(sec); } if(/[|│]/.test(t)) sec.hand=true; const c=sheetChordLine(t,german); if(c){ sec.c.push(c); if(lyricAt(j+1)) sec.over=(sec.over||0)+1; else sec.only=(sec.only||0)+1; } }
    else { if(!st) verse(''); st.lines.push(t); }
    blank=false;
  });
  // Chords that stood over words follow the words' lines (2 here, 1 there, 4 after): the Chords view gets even rows of four,
  // a row that repeats is written once with ×N. Bar lines written by hand, notes and repeats stay as they were.
  // Lines of chords alone are kept as the author wrote them; the same line twice in a row becomes one with ×2.
  const once=rows=>{ const out=[]; rows.forEach(r=>{ const k=r.join('│'), last=out[out.length-1]; if(last&&last.k===k) last.n++; else out.push({k,r,n:1}); });
    return out.map(o=>'│ '+o.r.join(' │ ')+' │'+(o.n>1?'  /x'+o.n+'/':'')); };
  const reflow=s=>{ if(s.hand||s.c.some(l=>tokens(l).some(x=>x.k!=='ch'))) return s.c;
    const rows=s.c.map(l=>tokens(l).map(x=>x.v));
    if((s.over||0)<(s.only||0)) return once(rows);
    const bars=rows.flat(), r4=[]; for(let i=0;i<bars.length;i+=4) r4.push(bars.slice(i,i+4)); return once(r4); };
  const secs=sections.filter(s=>s.c.length).map(s=>({l:s.l,c:reflow(s)}));
  const first=(secs.flatMap(x=>x.c.flatMap(l=>tokens(l))).find(x=>x.k==='ch')||{v:''}).v.split(/[\s\-→]+/)[0];
  const km=first.match(/^([A-G][#b]?)(m(?!aj))?/);
  return {sections:secs,lyrics:stanzas.filter(s=>s.lines.length).map(s=>(s.l?'['+s.l+']\n':'')+s.lines.join('\n')).join('\n\n'),key:keyHint||(km?km[1]+(km[2]?'m':''):''),bpm};
}
const capoIn=t=>/[cс][aа][pр][oо]|капо/i.test(t)&&t.length<30&&(t.match(/\d/)||[''])[0];
// PDF text, column by column in reading order: [{page,lines:[{t,size}]}] -> [{break}|{title,artist,capo,lines}]
// Titles are the big lines; the line under a title that's bigger than the words is the artist; a huge "Break" page is a break.
// If nothing is bigger than the words, each page is one song and its first line is the title.
function sheetItems(cols){
  // drop page numbers and lines repeated on most pages (a running header or footer)
  const pages=new Set(cols.map(c=>c.page)), seen={};
  if(pages.size>=3) cols.forEach(c=>new Set(c.lines.map(l=>String(l.t).trim())).forEach(t=>{ (seen[t]=seen[t]||new Set()).add(c.page); }));
  const junk=t=>(/^(page|стр\.?|страница)?\s*\d{1,3}(\s*(of|\/|от)\s*\d{1,3})?$/i.test(t))
    ||(pages.size>=3&&seen[t]&&seen[t].size>=Math.max(3,pages.size*.6)&&!chordLineKind(t)&&!sheetLabel(t));
  cols=cols.map(c=>{ const top=Math.max(...c.lines.map(x=>x.size)); return Object.assign({},c,{lines:c.lines.filter(l=>!(l.size<top&&junk(String(l.t).trim())))}); });
  for(const f of [1.4,1.2]){ const r=sheetItemsAt(cols,f); if(r.some(x=>x.title)) return r; }
  const byPage=[]; cols.forEach(c=>{ const p=byPage.find(x=>x.page===c.page&&c.page!==undefined); if(p) p.lines.push(...c.lines); else byPage.push({page:c.page,lines:c.lines.slice()}); });
  return byPage.map(p=>{ const L=p.lines.map(l=>String(l.t).trim()).filter(Boolean); let capo='';
    const rest=L.slice(1).filter(t=>{ const c=capoIn(t); if(c){ capo=c; return false; } return true; });
    return L.length?{title:L[0],artist:'',capo,lines:rest}:null; }).filter(Boolean);
}
function sheetItemsAt(cols,f){
  const sizes=[]; cols.forEach(c=>c.lines.forEach(l=>sizes.push(l.size))); sizes.sort((a,b)=>a-b);
  const body=sizes[Math.floor(sizes.length/2)]||12, big=body*f, huge=body*3.2;
  const out=[]; let cur=null;
  cols.forEach(col=>{
    const L=col.lines.filter(l=>String(l.t).trim()), h=L.findIndex(l=>l.size>=huge);
    if(h>=0){ if(/break|почивка|пауза/i.test(L[h].t)){ const sub=L[h+1]&&L[h+1].size<huge?' '+L[h+1].t.trim():''; out.push({break:(L[h].t.trim()+sub).slice(0,60)}); } cur=null; return; }
    L.forEach((l,i)=>{ const t=String(l.t).trim(), capo=capoIn(t);
      if(capo){ if(cur) cur.capo=capo; return; }
      if(l.size>=big&&/^(extra|the end|bonus|\d+\s*min\.?\s*break|break)$/i.test(t)){ cur=null; return; }
      if(cur&&!cur.lines.length&&!cur.artist&&l.size>=big&&/^\(/.test(t)){ cur.title+=' '+t; return; }
      if(l.size>=big&&!chordLineKind(t)&&!(cur&&!cur.lines.length&&!cur.artist&&l.size<cur.size)){ cur={title:t,artist:'',capo:'',size:l.size,lines:[]}; out.push(cur); return; }
      if(!cur) return;
      if(!cur.lines.length&&!cur.artist&&!t.startsWith('[')&&!isChordOnly(t)&&!sheetLabel(t)){
        const next=L.slice(i+1).find(x=>!capoIn(String(x.t).trim()));
        if(!next||l.size>next.size+0.5){ cur.artist=t; return; } }
      cur.lines.push(t);
    });
  });
  return out;
}
function sheetSong(it){
  let title=String(it.title).replace(/^\d{1,3}\s*[.)]\s+/,'').trim(), artist=it.artist||'';
  const da=!artist&&title.match(/^(.+?)\s+[-–—]\s+(.+)$/); if(da){ title=da[1]; artist=da[2]; }
  it=Object.assign({},it,{title,artist});
  const b=sheetBody(it.lines), y={title:it.title.slice(0,80),key:b.key,capo:/^[1-9]$/.test(it.capo||'')?it.capo:'',sections:b.sections};
  if(it.artist) y.artist=it.artist.slice(0,80); if(b.lyrics) y.lyrics=b.lyrics; if(b.bpm>=30&&b.bpm<=300) y.bpm=b.bpm; return y;
}
// Songs and breaks -> sets: a break closes a set (it stays at its end, like in the app)
function sheetSets(items){
  const sets=[{name:'',songs:[]}];
  items.forEach(it=>{ if(it.break!==undefined){ if(!sets[sets.length-1].songs.length) return; sets[sets.length-1].songs.push({break:it.break}); sets.push({name:'',songs:[]}); } else sets[sets.length-1].songs.push(it.song||sheetSong(it)); });
  if(!sets[sets.length-1].songs.length) sets.pop();
  if(sets.length>1) sets.forEach((s,i)=>s.name='Set '+(i+1));
  return sets;
}
// One pasted song (Ultimate Guitar style, chords over words, [Verse] labels, or ChordPro) -> {title, artist, capo, sections, lyrics, key}
const UG_JUNK=/^(difficulty|tuning|author|last update|strumming|tonality|transpose|autoscroll|font|print|report|rating|views?|added to|created|contributors?|ultimate[- ]guitar)\b|^\d[\d.,]*\s*[kKmM]?\s*(views|ratings?)$|^chords$|^(x\s*)?\d+(\.\d+)?\s*\/\s*5$|^capo\b\D*$/i;
const UG_JUNK_LATE=/^(difficulty|tuning|author|last update|strumming|tonality|transpose|autoscroll|font|report|rating|views?|added to|created|contributors?)\s*:|^\d[\d.,]*\s*[kKmM]?\s*(views|ratings?)$|^(x\s*)?\d+(\.\d+)?\s*\/\s*5$|^(print|report|font|autoscroll|transpose|chords)$/i;
function pasteSheet(text){
  const out={title:'',artist:'',capo:''}, lines=[], raws=[];   // raws keep the spacing, for chords over words
  // tabs are kept apart, each with the part it was under (and the part before, in case that part has no chords)
  const tabG=[], cnt={}, lab={cur:'',prev:''}, lk=x=>x.trim().toLowerCase(); let seen=false, begun=false, inTab=false;
  // the site's own markup ([ch]G[/ch], [tab]) if the text came from its source
  text=String(text||'').replace(/\r/g,'').replace(/\[ch\]([^\[]*)\[\/ch\]/gi,'$1').replace(/\[\/?tab\]/gi,'');
  text.split('\n').forEach(raw=>{
    const head=raw.trim().match(/^(.+?)\s+(?:chords|tabs?|ukulele(?: chords)?|bass(?: tabs?)?|official|акорди)\s+(?:by|от)\s+(.+?)(?:\s*[|@–-]\s*ultimate[- ]guitar.*)?$/i);
    if(head&&!out.title){ out.title=head[1].trim(); out.artist=out.artist||head[2].trim(); return; }
    if(!begun&&raw.trim()&&(sheetLabel(raw.trim())||chordLineKind(raw.trim()))) begun=true;   // the page's own lines end where the song starts
    if((begun?UG_JUNK_LATE:UG_JUNK).test(raw.trim())&&!sheetLabel(raw.trim())) return;
    const tt=raw.trim();
    if(isTabLine(tt)){ const k=lab.cur+'#'+(cnt[lk(lab.cur)]||0); let g=tabG[tabG.length-1];
      if(!g||g.k!==k){ g={k,l:lab.cur||'Tab',at:lab.cur||(seen?'':'^'),n:cnt[lk(lab.cur)]||1,after:lab.prev,an:lab.prev?cnt[lk(lab.prev)]||1:0,lines:[]}; tabG.push(g);
        // the chord names a site writes over a tab belong to the tab, not to the song's chords
        const pl=lines[lines.length-1], pr=raws[raws.length-1];
        if(pl!==undefined&&pl===pr&&pl.trim()&&isChordOnly(pl)){ lines.pop(); raws.pop(); } }
      g.lines.push(raw); inTab=true; return; }
    // a tab too wide for the site wraps: the ends of its lines ("---|", "---| x2") come on lines of their own
    if(inTab&&/^[-–]+\|[-–|\s]*(?:x\s*\d+)?$/i.test(tt)) return;
    if(tt) inTab=false;
    if(tt){ const sl=sheetLabel(tt); if(sl){ lab.prev=lab.cur; lab.cur=sl.l; cnt[lk(sl.l)]=(cnt[lk(sl.l)]||0)+1; } else seen=true; }
    const d=raw.trim().match(/^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i);
    if(d){ const k=d[1].toLowerCase(), v=(d[2]||'').trim();
      if(k==='title'||k==='t') out.title=v; else if(k==='artist'||k==='subtitle'||k==='st') out.artist=out.artist||v; else if(k==='capo') out.capo=(v.match(/\d/)||[''])[0];
      else if(k==='soc'||k==='start_of_chorus'){ lines.push('[Chorus]'); raws.push('[Chorus]'); } else if(k==='sov'||k==='start_of_verse'){ lines.push('[Verse]'); raws.push('[Verse]'); }
      else if(k==='c'||k==='comment'){ lines.push(sheetLabel(v)?v:''); raws.push(sheetLabel(v)?v:''); }
      else if(/^eo/.test(k)){ lines.push(''); raws.push(''); } return; }
    const cp=capoIn(raw.trim()); if(cp&&!isChordOnly(raw)){ out.capo=cp; return; }
    if(/^(?:key|тоналност|bpm|tempo|темпо)\s*[:\-]/i.test(tt)){ lines.push(raw); return; }   // read for the key, never shown in the words
    // ChordPro words with [C]hords inside: chords go on their own line above the words
    const inl=[...raw.matchAll(/\[([^\]]+)\]/g)].map(m=>m[1].trim());
    if(inl.length&&inl.every(isChordWord)&&raw.replace(/\[[^\]]+\]/g,'').trim()){ lines.push(inl.join(' ')); lines.push(raw.replace(/\[[^\]]+\]/g,'')); raws.push(raw); return; }
    raws.push(raw);
    lines.push(raw);
  });
  Object.assign(out,sheetBody(lines));
  const tabs=tabG.map(g=>{ const p=tabParse(g.lines); return p&&p.cols.length?{l:g.l,at:g.at,n:g.n,after:g.after,an:g.an,s:p.s,cols:p.cols}:null; }).filter(Boolean);
  if(tabs.length) out.tabs=tabs;
  const sh=sheetFromLines(raws); if(sheetLines(sh).some(l=>l.k==='line'&&l.segs.some(x=>x.c))) out.sheet=sh;
  return out;
}

/* ---------- chords over words ("Together" view) ---------- */
// Kept as text: [Verse 1] alone on a line is a part, [Am] inside the words is a chord over the next letter, [*x2] is a note.
const TAB_W=4, untab=t=>String(t).replace(/\r/g,'').replace(/\t/g,' '.repeat(TAB_W)).replace(/\s+$/,'');
// A chord line's chords (and notes like x2) with the column each starts at
function chordCols(line,german){
  const out=[]; let m; const rx=/\S+/g;
  while((m=rx.exec(line))){ const w=m[0]; if(SEP.test(w)) continue;
    const c=chordOf(w,german), last=out[out.length-1];
    if(!c&&last&&last.note&&m.index-last.end<=3){ last.c=line.slice(last.at,m.index+w.length); last.end=m.index+w.length; continue; }   // "(slow down)" is one note
    out.push({at:m.index,end:m.index+w.length,c:c||w,note:!c}); }
  return out.map(x=>({at:x.at,c:x.note?x.c.replace(/^\*/,'').replace(/^\[(.*)\]$/,'$1').replace(/[\[\]]/g,''):x.c,note:x.note}));
}
// UG-style lines (a chord line over each line of words) -> the kept text
function sheetFromLines(lines){
  lines=lines.map(untab);
  const german=isGerman(lines.map(x=>x.replace(/\s+/g,' ').trim())), out=[];
  const chordsOnly=cs=>cs.map(x=>'['+(x.note?'*':'')+x.c+']').join(' ');
  for(let i=0;i<lines.length;i++){
    const raw=lines[i], t=raw.trim();
    if(!t){ out.push(''); continue; }
    if(/\[[^\]]+\]/.test(t)&&[...t.matchAll(/\[([^\]]+)\]/g)].every(m=>isChordWord(m[1].trim())||m[1].startsWith('*'))&&t.replace(/\[[^\]]+\]/g,'').trim()){ out.push(t); continue; }   // ChordPro already
    const lab=sheetLabel(t);
    if(lab){ out.push('['+lab.l+']'); if(lab.rest){ if(chordLineKind(lab.rest,german)) out.push(chordsOnly(chordCols(lab.rest,german))); else out.push(lab.rest.trim()); } continue; }
    if(chordLineKind(t,german)){
      const cs=chordCols(raw,german), next=lines[i+1]!==undefined?lines[i+1]:'', nt=next.trim();
      if(nt&&!chordLineKind(nt,german)&&!sheetLabel(nt)&&!isTabLine(nt)){
        const ind=Math.min(raw.search(/\S/),next.search(/\S/));
        let w=next.slice(ind); const at=cs.map(x=>({...x,at:x.at-ind}));
        const end=Math.max(0,...at.map(x=>x.at)); if(w.length<end) w=w.padEnd(end);
        for(let j=at.length-1;j>=0;j--){ const x=at[j], p=Math.max(0,x.at); w=w.slice(0,p)+'['+(x.note?'*':'')+x.c+']'+w.slice(p); }
        out.push(w.replace(/\s+$/,'')); i++; continue;
      }
      out.push(chordsOnly(cs)); continue;
    }
    out.push(t);
  }
  return out.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
// The kept text -> what to draw: parts, lines of {c (chord), t (the words under it)}, chord-only lines, gaps
// Songs pasted before the Chords view got even rows kept one row per sung line (2 chords, then 1, then 4…).
// If a song's chords are still exactly that (nobody changed them by hand), give back the even rows; otherwise null.
function tidySections(song){
  if(!song||!song.sheet||!Array.isArray(song.sections)||!song.sections.length) return null;
  const rowsOf=secs=>secs.flatMap(x=>(x.c||[]).map(l=>tokens(l).map(t=>t.k==='ch'?t.v:'?'+t.v)));
  const old=sheetLines(song.sheet).filter(L=>L.k!=='blank'&&L.k!=='label'&&L.segs.some(x=>x.c&&!x.note)).map(L=>L.segs.filter(x=>x.c&&!x.note).map(x=>x.c));
  const have=rowsOf(song.sections);
  if(JSON.stringify(have)!==JSON.stringify(old)) return null;
  const fresh=sheetBody(sheetToTwoLines(song.sheet).split('\n')).sections;
  const flat=r=>r.flat().filter(v=>!/^[?×]/.test(v)).join(' ');
  if(JSON.stringify(fresh)===JSON.stringify(song.sections)) return null;
  // the same chords in the same order (×N repeats spelled out), only in other rows
  const spell=secs=>secs.flatMap(x=>(x.c||[]).flatMap(l=>{ const ts=tokens(l), r=ts.filter(t=>t.k==='ch').map(t=>t.v), n=ts.find(t=>t.k==='rep'); return Array(n?+n.v.slice(1):1).fill(r).flat(); })).join(' ');
  return spell(fresh)===flat(have)?fresh:null;
}
function sheetLines(sheet){
  return String(sheet||'').replace(/\r/g,'').split('\n').map(line=>{
    const t=line.replace(/\s+$/,'');
    if(!t.trim()) return {k:'blank'};
    const lm=t.trim().match(/^\[([^\]]+)\]$/); if(lm&&!isChordWord(lm[1].trim())&&!lm[1].startsWith('*')) return {k:'label',l:lm[1].trim()};
    const segs=[]; let last=0, m; const rx=/\[([^\]]+)\]/g;
    while((m=rx.exec(t))){ const inner=m[1].trim(), isNote=inner.startsWith('*');
      if(!isNote&&!isChordWord(inner)) continue;
      const before=t.slice(last,m.index); if(segs.length) segs[segs.length-1].t+=before; else if(before) segs.push({c:'',t:before});
      segs.push(isNote?{c:inner.slice(1).trim(),note:true,t:''}:{c:inner,t:''}); last=m.index+m[0].length; }
    const tail=t.slice(last); if(segs.length) segs[segs.length-1].t+=tail; else segs.push({c:'',t:tail});
    return {k:segs.some(x=>x.c)&&segs.every(x=>!x.t.trim())?'chords':'line',segs};
  });
}
// A part that comes back (a chorus, a pre-chorus, a verse …) is written out once (for Together; the kept text stays whole): its label gets again:'its first line', its lines go.
// Up to 15% of the words may differ ("but hey, that's me", "oh no") and up to a fifth of the chords; with no chords the second time, as pages often have it, 6% of the words.
// Chords added at the very end lead to the next part: they come as tail, to be shown. Really other chords (a key change): written out.
// It is compared with the parts of its own kind; verses are often nearly alike, so only 6% of their words may differ. When it goes on after the known lines,
// these are looked at again (a chorus sung twice: a second label, more:true), and only new ones stay under it. Chords alone, or one line that is no chorus, stay as they are.
const CHO_RX=/^((final|last|финален|последен)\s+)?(chorus|refrain|hook|припев|рефрен)/i;
function wordDiff(a,b){ let p=b.map((_,i)=>i); p.push(b.length);
  a.forEach((x,i)=>{ const q=[i+1]; b.forEach((y,j)=>q.push(Math.min(p[j]+(x===y?0:1),p[j+1]+1,q[j]+1))); p=q; }); return p[b.length]; }
function foldChoruses(lines){
  const LAT='aeopcxykmtbh', CYR='аеорсхукмтвн';   // a Latin m typed in a Bulgarian word looks the same, so it counts as the same
  const words=L=>(L.segs||[]).map(x=>x.t).join(''), flat=s=>s.toLowerCase().replace(/[aeopcxykmtbh]/g,x=>CYR[LAT.indexOf(x)]).replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(' ').filter(Boolean);
  const chords=b=>b.flatMap(L=>L.segs||[]).filter(x=>x.c).map(x=>(x.note?'*':'')+x.c);
  const same=(a,K)=>{ if(a.length>K.length&&a.length<=K.length+4&&K.length&&K.every((x,i)=>x===a[i])) return {d:0,tail:a.slice(K.length)}; const d=wordDiff(a,K); return d<=Math.floor(K.length*.2)?{d}:null; };
  const parts=[], out=[], known=[]; lines.forEach(L=>{ if(L.k==='label') parts.push({L,b:[]}); else (parts.length?parts[parts.length-1].b:out).push(L); });
  const kind=l=>CHO_RX.test(l)?'chorus':l.toLowerCase().replace(/[x×]\s*\d+/g,'').replace(/[^\p{L}]+/gu,' ').trim();
  const fold=(L,b,more)=>{ const w=b.map(x=>flat(words(x))), all=w.flat(), kd=kind(L.l), close=/^(verse|куплет|строфа)/.test(kd)?.06:.15;
    if(!all.length||kd!=='chorus'&&w.filter(x=>x.length).length<2){ if(!more) out.push(L); out.push(...b); return; }
    const bare=!chords(b).length; let best=null;
    known.forEach(K=>{ if(K.kd!==kd) return; const slack=Math.floor(K.w.length*(bare?.06:close)); let now=[]; b.forEach((x,i)=>{ now=now.concat(w[i]); if(x.k==='blank'||Math.abs(now.length-K.w.length)>slack) return;
      const d=wordDiff(now,K.w); if(d>slack) return; const c=bare?{d:0}:same(chords(b.slice(0,i+1)),K.c); if(c&&(!best||d<best.d||d===best.d&&c.d<=best.c)) best={d,i,c:c.d,tail:c.tail}; }); });
    if(!best){ if(!more){ known.push({kd,w:all,c:chords(b)}); out.push(L); } out.push(...b); return; }
    const rest=b.slice(best.i+1); while(rest.length&&rest[0].k==='blank') rest.shift();
    out.push(Object.assign({},L,{again:words(b[w.findIndex(x=>x.length)]).replace(/\s+/g,' ').trim()},best.tail?{tail:best.tail}:{},more?{more}:{})); if(rest.length) fold(L,rest,true); };
  parts.forEach(p=>fold(p.L,p.b));
  return out;
}
// The kept text -> a chord line over each line of words, for editing
function sheetToTwoLines(sheet){
  return sheetLines(sheet).map(L=>{
    if(L.k==='blank') return ''; if(L.k==='label') return '['+L.l+']';
    if(L.k==='chords') return L.segs.map(x=>(x.note?'*':'')+x.c).join(' ');
    if(!L.segs.some(x=>x.c)) return L.segs.map(x=>x.t).join('');
    let ch='', w='';
    L.segs.forEach(x=>{ if(x.c){ const at=Math.max(w.length,ch.length?ch.length+1:0); ch=ch.padEnd(at)+(x.note?'*':'')+x.c; } w+=x.t; });
    return ch+'\n'+w.replace(/\s+$/,'');
  }).join('\n');
}
// The words alone (parts kept) — for the Lyrics view when only the sheet was given
function sheetPlain(sheet){
  return sheetLines(sheet).filter(L=>L.k!=='chords').map(L=>L.k==='blank'?'':L.k==='label'?'['+L.l+']':L.segs.map(x=>x.t).join('').replace(/\s+$/,'')).join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
// What kind of part a name is: verse, chorus, pre-chorus, bridge, intro, outro, solo
function partKind(l){ l=String(l||'').toLowerCase();
  return /pre-?\s*chorus|пре-?\s*припев/.test(l)?'p':/chorus|refrain|hook|припев|рефрен/.test(l)?'c':/verse|куплет|строф/.test(l)?'v':/bridge|бридж|мост/.test(l)?'b':
    /intro|интро/.test(l)?'i':/outro|coda|финал|край|аутро|end/.test(l)?'o':/solo|соло|interlude|inst/.test(l)?'s':''; }
// The bars of the chords and the stanzas of the lyrics -> a first draft of chords over the words (a chord line over each line),
// spread evenly. Only a draft: the bars don't say on which word a chord comes, so you move them into place after.
function mergeDraft(sections,lyrics){
  const secs=[]; (sections||[]).forEach(s=>{ if(!s.l&&secs.length) secs[secs.length-1].c=secs[secs.length-1].c.concat(s.c); else secs.push({l:s.l||'',c:s.c.slice()}); });
  const sts=parseLyrics(lyrics).filter(s=>s.lines.length);
  if(!secs.length||!sts.length) return '';
  const bars=sec=>{ const out=[]; sec.c.forEach(line=>{ let b=[];
      tokens(line).forEach(t=>{ if(t.k==='ch') b.push(t.v.split(/\s+/)); else if(t.k==='rep'){ const n=+t.v.slice(1)||1; for(let i=0;i<n;i++) out.push(...b); b=[]; } });
      out.push(...b); }); return out; };
  const kinds=secs.map(s=>partKind(s.l)), find=k=>kinds.indexOf(k);
  const pick=st=>{
    if(st.label){ const ex=secs.findIndex(s=>s.l.trim().toLowerCase()===st.label.trim().toLowerCase()); if(ex>=0) return ex;
      const k=partKind(st.label); if(k&&find(k)>=0) return find(k); }
    if(st.rep&&find('c')>=0) return find('c');
    if(find('v')>=0) return find('v');
    const i=kinds.findIndex(k=>!'isoc'.includes(k)||k===''); return i>=0?i:0; };
  const at=sts.map(pick), used=new Set(at), out=[];
  const chips=i=>{ out.push('['+(secs[i].l||'Intro')+']'); out.push(bars(secs[i]).map(b=>b.join(' ')).join(' ')); out.push(''); };
  let last=-1;
  sts.forEach((st,j)=>{ const i=at[j];
    if(i>last) for(let u=last+1;u<i;u++) if(!used.has(u)){ chips(u); used.add(u); }
    last=Math.max(last,i);
    const B=bars(secs[i]), N=st.lines.length;
    out.push('['+(st.label||secs[i].l||'Verse')+']');
    st.lines.forEach((line,r)=>{
      let lb; if(!B.length) lb=[]; else if(B.length>=N) lb=B.slice(Math.floor(r*B.length/N),Math.floor((r+1)*B.length/N)); else lb=[B[r%B.length]];
      let ch=[].concat(...lb).filter((c,k,a)=>k===0||c!==a[k-1]);
      for(let p=2;p+2<=ch.length;p++) if(ch.every((c,k)=>c===ch[k%p])){ ch=ch.slice(0,p); break; }   // a cycle played twice: written once
      if(ch.length){ const starts=[...line.matchAll(/\S+/g)].map(m=>m.index); let cl='';
        ch.forEach((c,k)=>{ let col=starts.length?starts[Math.floor(k*starts.length/ch.length)]:0; if(cl.length) col=Math.max(col,cl.length+1); cl=cl.padEnd(col)+c; });
        out.push(cl); }
      out.push(line.replace(/\s+$/,'')); });
    out.push(''); });
  for(let u=0;u<secs.length;u++) if(!used.has(u)&&u>last){ chips(u); used.add(u); }
  return out.join('\n').trim();
}

/* ---------- tablature: a song's solos and riffs ----------
   A tab is {l, at, n, after, an, s, cols}: s = string names (top line first), cols = columns in time,
   each a cell per string ('5', '7h9', '' = nothing) or '|' for a bar line. Shown as ASCII tab. */
const TAB_STD=['e','B','G','D','A','E'];
const TAB_RX=/^\s*([A-Ga-g][#b]?)\s*[|:](.*)$/;
// ASCII tab lines (one or more systems, blank lines between them allowed) -> {s, cols}; null if there's no tab
// A tab moved with the key: every fret by n semitones (bends and slides too, "x4" repeat notes stay).
// If a note would fall below the nut, or above fret 24, the whole tab moves an octave, so the melody keeps its shape.
function tabShift(t,n){
  n=Math.round(+n||0); if(!n||!t||!Array.isArray(t.cols)) return t;
  const rx=/(^|[^x\d])(\d+)/gi, frets=[];
  t.cols.forEach(c=>{ if(Array.isArray(c)) c.forEach(v=>{ String(v||'').replace(rx,(m,a,d)=>{ frets.push(+d); return m; }); }); });
  if(!frets.length) return t;
  let k=n; const lo=Math.min(...frets), hi=Math.max(...frets);
  while(lo+k<0) k+=12; while(hi+k>24&&lo+k-12>=0) k-=12;
  if(!k) return t;
  return Object.assign({},t,{cols:t.cols.map(c=>Array.isArray(c)?c.map(v=>String(v||'').replace(rx,(m,a,d)=>a+(+d+k))):c)});
}
function tabParse(lines){
  const systems=[]; let cur=[];
  const flush=()=>{ if(cur.length>=4) systems.push(cur); cur=[]; };
  lines.forEach(raw=>{ const t=String(raw).replace(/\t/g,'    ').replace(/\s+$/,''), m=t.match(TAB_RX);
    if(!m||!/-/.test(m[2])||!/^[-–\d|hpbrsxvt\/\\~()\s.^*:]+$/i.test(m[2])){ flush(); return; }
    if(cur.length>=4&&m[1]===cur[0][1]&&!(cur.length===5&&/^e$/i.test(m[1]))) flush();   // the next system starts without a gap (but E…E is one guitar)
    cur.push(m); });
  flush();
  if(!systems.length) return null;
  const s=systems[0].map(m=>m[1]), n=s.length, cols=[];
  systems.forEach(sys=>{ if(sys.length!==n) return;
    const b=sys.map(m=>m[2]), W=Math.max(...b.map(x=>x.length)), at=(x,q)=>x[q]===undefined?'-':x[q];
    const isNote=c=>c!=='-'&&c!=='|'&&c!==':'&&c!==' ';
    if(cols.length) cols.push('|');
    let p=0;
    while(p<W){
      const ch=b.map(x=>at(x,p));
      if(ch.every(c=>c==='-'||c===' ')){ p++; continue; }
      if(ch.every(c=>c==='|'||c===':')){ cols.push('|'); p++; continue; }
      if(!ch.some(isNote)){ p++; continue; }
      // the notes that start here (or within the widest one): one column
      let w=1; const read=(x,q)=>{ let t=''; while(q<x.length&&isNote(x[q])){ t+=x[q]; q++; } return t; };
      b.forEach(x=>{ if(isNote(at(x,p))) w=Math.max(w,read(x,p).length); });
      const cells=b.map(x=>{ for(let q=p;q<p+w;q++) if(isNote(at(x,q))&&(q===p||!isNote(at(x,q-1)))){ const t=read(x,q); w=Math.max(w,q-p+t.length); return t; } return ''; });
      cols.push(cells); p+=w;
    }
  });
  while(cols[0]==='|') cols.shift(); while(cols[cols.length-1]==='|') cols.pop();
  for(let i=cols.length-1;i>0;i--) if(cols[i]==='|'&&cols[i-1]==='|') cols.splice(i,1);
  return {s,cols};
}
const tabColW=c=>c==='|'?2:Math.max(1,...c.map(x=>(x||'').length))+1;
// {s, cols} -> ASCII lines
function tabRender(t,cols){ cols=cols||t.cols; const nw=Math.max(...t.s.map(x=>x.length));
  return t.s.map((name,i)=>name.padEnd(nw)+'|-'+cols.map(c=>c==='|'?'|-':(c[i]||'').padEnd(tabColW(c)-1,'-')+'-').join('')+'|'); }
// Split the columns into lines that fit maxChars, breaking at a bar line when one is in reach
function tabSystems(t,maxChars){
  const nw=Math.max(...t.s.map(x=>x.length)), room=Math.max(8,maxChars-nw-3), out=[];
  let cur=[], w=0;
  t.cols.forEach(c=>{
    const cw=tabColW(c);
    if(w+cw>room&&cur.some(x=>x!=='|')){
      const b=cur.lastIndexOf('|');
      if(c==='|'){ out.push(cur); cur=[]; w=0; return; }
      if(b>0){ out.push(cur.slice(0,b)); cur=cur.slice(b+1); } else { out.push(cur); cur=[]; }
      w=cur.reduce((a,x)=>a+tabColW(x),0);
    }
    if(c==='|'&&!cur.length) return;
    cur.push(c); w+=cw;
  });
  if(cur.some(x=>x!=='|')) out.push(cur.filter((x,i,a)=>!(x==='|'&&i===a.length-1)));
  return out;
}
// Where each tab goes among the parts shown (part names in order): {start:[i], end:[i], at:{partIndex:[i]}}
function placeTabs(tabs,parts){
  const key=x=>String(x||'').trim().toLowerCase(), out={start:[],end:[],at:{}};
  const nth=(name,n)=>{ let k=0; for(let i=0;i<parts.length;i++) if(key(parts[i])===key(name)&&++k===(n||1)) return i; return -1; };
  (tabs||[]).forEach((t,i)=>{
    if(t.at==='^'){ out.start.push(i); return; }
    let p=t.at?nth(t.at,t.n):-1;
    if(p<0&&t.after) p=nth(t.after,t.an);
    if(p<0&&t.after===''&&t.at&&parts.length) { out.start.push(i); return; }
    if(p<0){ out.end.push(i); return; }
    (out.at[p]=out.at[p]||[]).push(i);
  });
  return out;
}

/* ---------- chord voicings: found on the neck, not looked up ---------- */
// "Am7b5" -> the notes it needs. pcs are 0..11 from C. null if it isn't a chord name.
const NPC={C:0,'B#':0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,Fb:4,'E#':5,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11,Cb:11};
function chordTones(name){
  const m=String(name).trim().match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/); if(!m) return null;
  const root=NPC[m[1]]; let q=m[2].replace(/[()\s]/g,'').replace(/^min(?!or)/,'m').replace(/^-/,'m').replace(/Δ|M7|ma7/,'maj7').replace(/ø7?/,'m7b5').replace(/°7/,'dim7').replace(/°/,'dim');
  // 3rd, 5th and the 7th / 6th
  let third=4, fifth=7, seventh=null, sixth=false, rest=q;
  const take=re=>{ const r=rest.match(re); if(r){ rest=rest.slice(0,r.index)+rest.slice(r.index+r[0].length); return r; } return null; };
  if(take(/^m7b5/)){ third=3; fifth=6; seventh=10; }
  else if(take(/^dim7/)){ third=3; fifth=6; seventh=9; }
  else if(take(/^dim/)){ third=3; fifth=6; }
  else if(take(/^(aug|\+)/)){ fifth=8; }
  else if(take(/^m(?!aj)/)){ third=3; }
  if(take(/^maj(7|9|11|13)?/)) seventh=11;
  if(take(/^(maj|M)/)) seventh=11;
  const ext=take(/^(13|11|9|7)/); let top=null;
  if(ext){ if(seventh===null) seventh=10; top=+ext[1]; }
  else if(take(/^6\/?9/)){ sixth=true; top=69; }
  else if(take(/^6/)){ sixth=true; }
  if(q.match(/^m?maj(9|11|13)/)) top=+q.match(/maj(9|11|13)/)[1];
  if(take(/^5/)&&!rest&&third!==3) third=null;               // power chord
  const req=new Set(), opt=new Set();
  if(take(/sus2/)) third=2; else if(take(/sus4?/)) third=5;
  if(take(/^2$/)) req.add(2); else if(take(/^4$/)) third=5;   // C2 = C with the 9th, C4 = Csus4
  if(take(/add9|add2/)) req.add(2);
  if(take(/add11|add4/)) req.add(5);
  const alt=[]; let r; while((r=take(/[b#](5|9|11|13)/))){ alt.push(r[0]); }
  if(rest&&!/^(\d|[b#])*$/.test(rest)) return null;             // something we can't read
  req.add(0);
  if(third!==null) (top===11?opt:req).add(third);
  if(seventh!==null) req.add(seventh);
  if(sixth) req.add(9);
  if(top===69) req.add(2);
  if(top===9) req.add(2);
  if(top===11){ req.add(5); opt.add(2); }
  if(top===13){ req.add(9); opt.add(2); }
  let fifthAlt=false;
  alt.forEach(a=>{ const n={b5:6,'#5':8,b9:1,'#9':3,'#11':6,b13:8}[a]; req.add(n); if(a==='b5'||a==='#5'){ fifthAlt=true; } });
  if(fifth!==7) req.add(fifth); else if(!fifthAlt) opt.add(7);
  const all=[...new Set([...req,...opt])].map(i=>(root+i)%12);
  const bass=m[3]?NPC[m[3]]:root;
  if(!all.includes(bass)) all.push(bass);
  return {root, bass, req:[...req].map(i=>(root+i)%12), all};
}
// Every playable way to hold it in standard tuning, easiest first.
// v.f = frets low E -> high e (null = muted), v.barre = {fret,from,to} or null, v.fingers = fingers needed.
const OPEN_PC=[4,9,2,7,11,4], vCache=new Map();
function voicings(name,max){
  max=max||8; const key=name+'|'+max; if(vCache.has(key)) return vCache.get(key);
  const t=chordTones(name); if(!t){ vCache.set(key,[]); return []; }
  const ok=new Set(t.all), out=[], seen=new Set();
  for(let lo=1;lo<=12;lo++){
    const opts=OPEN_PC.map((p,s)=>{ const o=[null]; if(lo<=3&&ok.has(p)) o.push(0); for(let f=lo;f<lo+4;f++) if(ok.has((p+f)%12)) o.push(f); return o; });
    const cur=[null,null,null,null,null,null];
    (function walk(s){
      if(s<6){ for(const f of opts[s]){ cur[s]=f; walk(s+1); } return; }
      const f=cur, played=[]; for(let i=0;i<6;i++) if(f[i]!==null) played.push(i);
      if(played.length<3) return;
      const fr=played.filter(i=>f[i]>0).map(i=>f[i]);
      if(fr.length&&Math.min(...fr)!==lo) return;                 // each shape is counted at its own lowest fret
      if(!fr.length&&lo>1) return;
      const low=played[0]; if((OPEN_PC[low]+f[low])%12!==t.bass) return;
      const has=new Set(played.map(i=>(OPEN_PC[i]+f[i])%12)); if(!t.req.every(p=>has.has(p))) return;
      const sig=f.join(','); if(seen.has(sig)) return;
      // fingers: a barre at the lowest fret if it is used on 2+ strings and nothing in between is lower
      let barre=null, fingers=fr.length;
      const atLo=played.filter(i=>f[i]===lo&&lo>0);
      if(atLo.length>=2){ const a=atLo[0], b=atLo[atLo.length-1];
        if(played.filter(i=>i>=a&&i<=b).every(i=>f[i]>=lo)){ barre={fret:lo,from:a,to:b}; fingers=1+fr.filter(x=>x>lo).length; } }
      if(fingers>4) return;
      const inner=played[played.length-1]-played[0]+1-played.length;
      if(inner>1) return;
      seen.add(sig);
      const score=lo*1.2+fingers*0.9+inner*2.5+(6-played.length)*0.8+(played.length<4?3:0)+(barre?1.2:0)
        +(has.has((t.root+7)%12)||!t.all.includes((t.root+7)%12)?0:0.6)+(fr.length?Math.max(...fr)-lo:0)*0.4
        +played.filter(i=>f[i]===0&&i!==played[0]).length*(!fr.length||Math.max(...fr)<=3?-0.3:1.5)   // open strings help in first position, are odd higher up (an open bass is fine)
        -(barre&&barre.from===played[0]&&barre.to===5?1.5:0);    // a full barre (F, Bm shapes) is a standard grip
      out.push({f:f.slice(),barre,fingers,score});
    })(0);
  }
  out.sort((a,b)=>a.score-b.score);
  // drop a shape that is just a fuller shape with strings left out
  const keep=out.filter((v,i)=>!out.some((w,j)=>j!==i&&w.score<=v.score+1.5&&v.f.every((x,k)=>x===null||x===w.f[k])&&w.f.some((x,k)=>x!==null&&v.f[k]===null)));
  // spread over the neck: at most two shapes starting on the same fret
  const per={}, res=[];
  for(const v of keep){ const fr=v.f.filter(x=>x>0), at=fr.length?Math.min(...fr):0; per[at]=(per[at]||0)+1; if(per[at]>2) continue; res.push(v); if(res.length>=max) break; }
  vCache.set(key,res); return res;
}
