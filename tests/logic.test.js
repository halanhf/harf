// runs the page's pure helpers and data checks under node, no browser needed: node --test tests/logic.test.js
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const {webcrypto}=require("node:crypto");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const block=id=>{const m=html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`));assert.ok(m,`script ${id} missing`);return m[1];};
const ctx={module:{exports:{}},TextEncoder,TextDecoder,atob,btoa};
vm.createContext(ctx);
vm.runInContext(block("logic"),ctx);
vm.runInContext(block("data")+";this.D={LETTERS,VOWELS,SHIFTS,PAIRS,COURSE,STAGE_LEVELS,MSA,READINGS,GRAMMAR,NUMBERS};",ctx);
const L=ctx.module.exports, D=ctx.D;
const DAY=86400000, now=1e12;
const easyEnv={S:{settings:{}}};
vm.createContext(easyEnv);
vm.runInContext(html.slice(html.indexOf('const EASY_EXCEPTIONS='),html.indexOf('// ===== navigation',html.indexOf('const EASY_EXCEPTIONS='))),easyEnv);
const easy=s=>easyEnv.easyTr(s), display=(s,id,field)=>easyEnv.displayTr(s,id,field);
test("easy spelling maps every symbol, capitals, and learner examples",()=>{
  for(const [a,b] of Object.entries({ā:"aa",ī:"ee",ū:"oo",ē:"ay",ō:"oh",ʿ:"'",ʼ:"'",ʾ:"'",ḥ:"h",ṣ:"s",ḍ:"d",ṭ:"t",ẓ:"dh",Ā:"Aa",Ī:"Ee",Ū:"Oo",Ē:"Ay",Ō:"Oh",Ḥ:"H",Ṣ:"S",Ḍ:"D",Ṭ:"T",Ẓ:"Dh"})) assert.equal(easy(a),b,a);
  for(const [a,b] of [["ṣabāḥ il-khēr","sabaah il-khayr"],["maʿlēsh","ma'laysh"],["shlōnak","shlohnak"],["ḥayyāk allāh","hayyaak allaah"],["ʿindich","'indich"],["gāʿid","gaa'id"],["ṭilaʿ","tila'"],["miskīn","miskeen"],["mā shāʼ allāh","maa shaa' allaah"],["il-muḥāẓra","il-muhaadhra"],["Ḥiṣṣa","Hissa"]]) assert.equal(easy(a),b,a);
  assert.equal(easy("kh gh sh th dh ch q ss -"),"kh gh sh th dh ch q ss -");
  assert.equal(easy("H\u0323is\u0323s\u0323a A\u0304 D\u0323 T\u0323 Z\u0323"),"Hissa Aa D T Dh");
  assert.equal(easy("Café قُرْآن"),"Café قُرْآن");
});
const exactFields=["s1u027.tip","s3u004.tip","s5u060.culture","s5u062.culture","s5u069.goal"];
test("easy is the read-time default; detailed and explicit exceptions preserve stored spelling",()=>{
  assert.equal(display("shlōnak"),"shlohnak"); easyEnv.S.settings.trStyle="detailed"; assert.equal(display("shlōnak"),"shlōnak");
  delete easyEnv.S.settings.trStyle;
  const exceptions=vm.runInContext("Object.entries(EASY_EXCEPTIONS).flatMap(([id,fields])=>fields.map(field=>id+'.'+field))",easyEnv);
  assert.deepEqual([...exceptions].sort(),[...exactFields].sort());
  for(const key of exactFields){ const [id,field]=key.split("."); const unit=D.COURSE.find(u=>u.id===id); assert.ok(unit?.[field]); assert.equal(display(unit[field],id,field),unit[field]); }
});
function spellingCollisions(value){
  const seen=new Map(), collisions=[];
  for(const raw of (value||"").match(/[\p{L}\p{M}'’-]+/gu)||[]){
    const token=raw.replace(/^['’-]+|['’-]+$/g,"").normalize("NFC").toLowerCase();
    if(!token) continue;
    const key=easy(token), old=seen.get(key);
    if(old&&old!==token) collisions.push([old,token]);
    else seen.set(key,token);
  }
  return collisions;
}
function courseFields(units,check){
  for(const u of units){
    for(const f of ["title","goal","tip","grammar","culture","task"]) check(u.id+"."+f,u[f]);
    for(const [i,row] of u.items.entries()) for(const [f,j] of [["tr",1],["en",2],["note",4]]) check(`${u.id}.items.${i}.${f}`,row[j]);
    for(const [i,row] of u.dialogue.entries()) for(const [f,j] of [["tr",2],["en",3]]) check(`${u.id}.dialogue.${i}.${f}`,row[j]);
  }
}
function readingFields(readings,check){
  for(const r of readings){
    check(r.id+".title",r.title); r.lines.forEach((l,i)=>check(`${r.id}.lines.${i}`,l[1]));
    r.questions.forEach(([q,options,a],i)=>{
      const key=`${r.id}.questions.${i}`;
      check(key+".question",q); check(key+".answer",a); options.forEach((v,j)=>check(key+".options."+j,v));
      assert.equal(new Set(options.map(easy)).size,options.length,key+" has duplicate Easy answers");
    });
  }
}
function rowFields(group,rows,columns,check){
  rows.forEach((row,i)=>columns.forEach(j=>check(`${group}.${i}.${j}`,row[j])));
}
function otherFields(check){
  readingFields(D.READINGS,check);
  rowFields("msa",D.MSA,[1,2,3],check);
  rowFields("numbers",D.NUMBERS,[2,3],check);
  rowFields("letters",D.LETTERS,[2,3,4],check);
  rowFields("vowels",D.VOWELS,[1,2,4,5],check);
  rowFields("shifts",D.SHIFTS,[1,2,4,5,6],check);
  rowFields("ear",D.PAIRS.flat(),[1,2],check);
  D.GRAMMAR.forEach((g,i)=>{
    check(`grammar.${i}.title`,g.title); check(`grammar.${i}.note`,g.note);
    rowFields(`grammar.${i}.rows`,g.rows,[1,2],check);
  });
}
test("collision scanner catches the two throat marks at the ends of tokens",()=>{
  assert.deepEqual(spellingCollisions("ʿabad ʼabad ʾabad"),[["ʿabad","ʼabad"],["ʿabad","ʾabad"]]);
  assert.deepEqual(spellingCollisions("samāʿ samāʼ"),[["samāʿ","samāʼ"]]);
});
test("all authored pronunciation and explanation fields have only reviewed token collisions",()=>{
  const allowed=new Set([...exactFields,
    // greeting and ordinary suffix in one line, with both original words available on tap
    "s3u085.dialogue.0.tr","s4u013.dialogue.0.tr",
    // stage 0 supplies plain descriptions and uses glyphs for the sun-letter list
    "vowels.9.2","vowels.9.4","vowels.14.2","shifts.3.2"]);
  const found=new Set(), unexpected=[];
  const check=(key,value)=>{ for(const pair of spellingCollisions(value)){ found.add(key); if(!allowed.has(key)) unexpected.push(key+": "+pair.join(" / ")); } };
  courseFields(D.COURSE,check); otherFields(check);
  const dir=path.join(__dirname,"..","content");
  for(const file of fs.readdirSync(dir,{recursive:true}).filter(f=>f.endsWith(".json"))){
    const data=JSON.parse(fs.readFileSync(path.join(dir,file),"utf8"));
    if(/^stage[1-5](?:[\\/]|\.json$)/.test(file)) courseFields(data,check);
    else if(/^readings(?:[\\/]|\.json$)/.test(file)) readingFields(data,check);
    else if(/^msa(?:[\\/]|\.json$)/.test(file)) rowFields(file,data,[1,2,3],check);
  }
  assert.deepEqual(unexpected,[]); assert.deepEqual([...found].sort(),[...allowed].sort());
});
test("sound-teaching wording is flagged for human review",t=>{
  const flagged=[]; const check=(key,value)=>{
    if(/\b(?:sun[- ]letters?|heavy|deep|emphatic|long vowels?|hamza|ain)\b/i.test(value||"")) flagged.push(key);
  };
  courseFields(D.COURSE,check); otherFields(check);
  for(const key of ["s1u027.tip","s1u027.items.1.note","vowels.14.2","shifts.3.2","letters.0.4"]) assert.ok(flagged.includes(key),key);
  t.diagnostic("sound wording review: "+flagged.join(", "));
});
test("older settings boot and merge without a new style or timestamp bump",async()=>{
  const old={updatedAt:1234,settings:{translit:"tap",harakat:"never"},cards:{}};
  const raw=JSON.stringify(old), t=loadUi({boot:true,saved:{[KEY]:raw}});
  await tick(); assert.equal(t.S().updatedAt,1234); assert.equal(t.S().settings.trStyle,undefined); assert.equal(t.store.get(KEY),raw);
  const m=L.mergeProgress(t.serialize(),{updatedAt:1233,settings:{translit:"always"},cards:{}});
  assert.equal(m.updatedAt,1234); assert.equal(m.settings.translit,"tap"); assert.equal(m.settings.trStyle,undefined); assert.equal(m.settings.trStyleAt,undefined);
});
test("a newer copy from the old app preserves an explicit style, and a reset or newer explicit choice wins",()=>{
  const detailed={updatedAt:10,settings:{trStyle:"detailed",translit:"always"}};
  const olderApp={updatedAt:20,settings:{translit:"tap"}};
  for(const [a,b] of [[detailed,olderApp],[olderApp,detailed]]){
    const m=L.mergeProgress(a,b); assert.equal(m.settings.translit,"tap"); assert.equal(m.settings.trStyle,"detailed"); assert.equal(m.updatedAt,20);
  }
  const easyChoice={...olderApp,settings:{trStyle:"easy",translit:"tap"}};
  assert.equal(L.mergeProgress(detailed,easyChoice).settings.trStyle,"easy");
  assert.equal(L.mergeProgress(detailed,{...olderApp,resetAt:20,resetDay:"2026-11-25"}).settings.trStyle,undefined);
  assert.equal(loadUi({saved:{[KEY]:JSON.stringify({...detailed,settings:{trStyle:"unknown"}})}}).S().settings.trStyle,undefined);
});
test("the latest explicit spelling choice wins across merge orders and later saves",()=>{
  const detailed={updatedAt:10,settings:{trStyle:"detailed",trStyleAt:10}};
  const easy={updatedAt:20,settings:{trStyle:"easy",trStyleAt:20}};
  const oldApp={updatedAt:30,settings:{translit:"tap"}};
  assert.equal(L.mergeProgress(L.mergeProgress(detailed,oldApp),easy).settings.trStyle,"easy");
  for(const [a,b,c] of [[detailed,easy,oldApp],[detailed,oldApp,easy],[easy,detailed,oldApp],[easy,oldApp,detailed],[oldApp,detailed,easy],[oldApp,easy,detailed]]){
    for(const m of [L.mergeProgress(L.mergeProgress(a,b),c),L.mergeProgress(a,L.mergeProgress(b,c))]){
      assert.equal(m.settings.trStyle,"easy"); assert.equal(m.settings.trStyleAt,20);
      assert.equal(m.settings.translit,"tap"); assert.equal(m.updatedAt,30);
    }
  }
  const tied={...detailed,settings:{trStyle:"easy",trStyleAt:10}};
  assert.equal(L.mergeProgress(detailed,tied).settings.trStyle,L.mergeProgress(tied,detailed).settings.trStyle);
  const legacy={...detailed,settings:{trStyle:"detailed"}};
  const t=loadUi({saved:{[KEY]:JSON.stringify(legacy)}}); t.save();
  assert.ok(t.S().updatedAt>easy.updatedAt); assert.equal(t.serialize().settings.trStyleAt,10);
  assert.equal(L.mergeProgress(t.serialize(),easy).settings.trStyle,"easy");
});
test("an invalid spelling timestamp loses to a valid choice despite a later save",()=>{
  const at=Date.UTC(2026,4,2,12,5), saved=at+5*60000;
  for(const trStyleAt of [saved+DAY+1,-1,Number.MAX_SAFE_INTEGER+1,null,undefined]){
    const easy={updatedAt:saved,settings:{trStyle:"easy",trStyleAt}};
    const cleaned=L.cleanSaved(easy,saved);
    for(const time of [at,0]){
      const detailed={updatedAt:at,settings:{trStyle:"detailed",trStyleAt:time}};
      for(const other of [easy,cleaned]) for(const [a,b] of [[detailed,other],[other,detailed]]){
        const m=L.mergeProgress(a,b,saved);
        assert.equal(m.settings.trStyle,"detailed"); assert.equal(m.settings.trStyleAt,time);
      }
    }
  }
});
test("a style-only sync redraws without feeding waiting sentence cards or restamping progress",async()=>{
  const unitsDone=Object.fromEntries(D.COURSE.slice(0,5).map(u=>[u.id,"2026-11-25"]));
  const old={updatedAt:10,unitsDone,settings:{trStyle:"easy",trStyleAt:10}};
  const changed={...old,updatedAt:20,settings:{trStyle:"detailed",trStyleAt:20}};
  const db=fakeDb(), hub=hubWith(saved({}));
  const tab=loadUi({boot:true,items:true}), account=loadUi({boot:true,items:true});
  const offline=loadUi({boot:true,items:true,pwa:true,fetch:hub.fetch});
  for(const t of [tab,account,offline]){ await tick(); t.setS(old); t.calls.length=0; }
  tab.on.storage({key:KEY,newValue:JSON.stringify(changed)});
  db.m.set(P+"progress",changed); account.use(db,"u1"); await account.pushRemote();
  hub.set("progress.json",changed); assert.equal(offline.ghSave(JSON.parse(CFG)).ok,true); await offline.ghSync("manual");
  for(const t of [tab,account,offline]){
    assert.ok(t.calls.includes("render"),"style alone redraws the current view");
    assert.equal(t.S().settings.trStyle,"detailed"); assert.equal(t.S().updatedAt,20);
    assert.deepEqual(Object.keys(t.S().cards),[],"no sentence cards are fed on a style-only sync");
  }
  tab.on.storage({key:KEY,newValue:JSON.stringify({...changed,streak:1,updatedAt:30})});
  assert.ok(Object.keys(tab.S().cards).some(id=>id.startsWith(D.COURSE[0].id+".s")),"a progress change still feeds sentence cards");
  assert.ok(tab.S().cards["m.0"],"a progress change still feeds Standard Arabic cards");
  assert.equal(tab.S().updatedAt,30,"automatic feeding keeps the incoming progress timestamp");
});
// the page's own state, sync and boot code, run against fakes (no browser, no network)
const main=html.match(/<script>\r?\n\(function\(\)\{([\s\S]*?)<\/script>/)[1];
const cut=(a,b,m=main)=>{ const i=m.indexOf(a), j=b?m.indexOf(b,i):m.lastIndexOf("})();"); assert.ok(i>=0&&j>i,`section ${a} missing`); return m.slice(i,j); };
// the built page's inline scripts, in document order; the app script is the one with no id that holds the state section
const builtScripts=()=>[...fs.readFileSync(path.join(__dirname,"..","docs","index.html"),"utf8").matchAll(/<script(?: id="[^"]*")?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const tick=async(n=12)=>{ for(let i=0;i<n;i++) await new Promise(r=>setImmediate(r)); };
let EXPOSE="readRemote,writeRemote,pushRemote,serialize,save,flush,sync,setS:x=>{S=hydrate(x);},S:()=>S,stamps:()=>shardStamp,use:(db,uid)=>{DB=db;UID=uid;synced=true;}";
// a minimal element tree for the panel: attributes set with setAttribute are kept apart from properties, like the real dom
const findId=(n,id)=>!n?null:n.id===id?n:(n.children||[]).map(c=>findId(c,id)).find(Boolean)||null;
function fakeEl(tag){ const e={tag,attrs:{},children:[],setAttribute(k,v){ e.attrs[k]=String(v); },append(...k){ e.children.push(...k); }}; Object.defineProperty(e,"textContent",{get:()=>e._t||"",set:v=>{ e._t=String(v); e.children=[]; }}); return e; }
function loadUi(o={}){
  const store=o.store||new Map(Object.entries(o.saved||{})); const note={hidden:true,textContent:""}; const on={}, calls=[], timers=new Map(); let tid=0;
  const env={module:{exports:{}},TextEncoder,TextDecoder,atob,btoa,AbortController,crypto:webcrypto,
    setInterval:(f,ms)=>{ if(env) env.__every={f,ms}; return 0; },setTimeout:(f,ms)=>{ timers.set(++tid,{f,ms}); return tid; },clearTimeout:id=>{ timers.delete(id); },
    $:s=>s==="#sync-note"?note:findId(env.rootEl,s.slice(1)),
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>{ store.set(k,String(v)); },removeItem:k=>{ store.delete(k); }},
    document:{createElement:fakeEl,visibilityState:"visible",addEventListener:(t,f)=>{ on[t]=f; }},addEventListener:(t,f)=>{ on[t]=f; },
    window:{claude:o.claude,HARF_PWA:o.built?undefined:o.pwa},navigator:{onLine:o.online!==false},fetch:o.fetch||(()=>{ throw new Error("unexpected fetch"); }),
    rebuild(){},refresh(){},busy:false,currentTab:"today",RENDER:{today(){ calls.push("render"); }},show(){ calls.push("show"); },
    feedMsa(){ calls.push("msa"); if(o.feed) o.feed(env.T); },feedSentences(){ calls.push("sentences"); },afterRemoteChange(){ calls.push("changed"); },firstMergeDone(){},dayTurn(){}};
  vm.createContext(env); let m=main;
  if(o.built){ const sc=builtScripts(), mi=sc.findIndex(x=>x.includes("// ===== state =====")); assert.ok(mi>0); sc.slice(0,mi).forEach(x=>vm.runInContext(x,env)); m=sc[mi].match(/\(function\(\)\{([\s\S]*)/)[1]; }
  else vm.runInContext(block("logic"),env);
  vm.runInContext(cut("// ===== state =====","// ===== items index =====",m)+";this.T={"+EXPOSE+"};",env);
  if(o.dom){ vm.runInContext(cut("const ap=","const arSpan=",main),env); env.rootEl=fakeEl("div"); env.renderMe=()=>{ calls.push("renderMe"); }; }
  if(o.items){ vm.runInContext(block("data"),env); vm.runInContext(cut("// ===== items index =====","const plannedOf="),env); }
  if(o.boot) vm.runInContext(cut("// ===== boot =====",undefined,m),env);
  const runTimers=()=>{ const all=[...timers.values()]; timers.clear(); all.forEach(x=>x.f()); };
  return Object.assign(env.T,{store,note,on,calls,timers,runTimers,env,fed:()=>calls.filter(c=>c==="msa"||c==="sentences")});
}
// a stand-in for the account store: doc(path).get()/set(), paths that can be made to fail, and a gate that holds reads back
function fakeDb(docs={}){ const db={m:new Map(Object.entries(docs)),fail:new Set(),reads:0,gate:null};
  db.hold=()=>{ let open; db.gate=new Promise(r=>{ open=r; }); return open; };
  db.doc=p=>({get:async()=>{ db.reads++; if(db.gate) await db.gate; if(db.fail.has(p)) throw Object.assign(new Error("x"),{code:"unavailable"}); return {exists:db.m.has(p),data:()=>db.m.get(p)}; },
    set:async v=>{ db.m.set(p,JSON.parse(JSON.stringify(v))); },collection:()=>({limit:()=>({get:async()=>({docs:[]})}),doc:()=>({set:async()=>{}})})});
  return db; }
const claudeWith=db=>({use:async n=>n==="db"?db:n==="user"?{id:async()=>"u1"}:null});
const P="data/users/u1/", pcard=(t,r)=>[1,5,r,t+1440,0,t,-1,1];

test("normalize strips vowels and unifies letter variants, including gulf letters",()=>{
  assert.equal(L.normalizeArabic("كِتَاب"),"كتاب");
  assert.equal(L.normalizeArabic("أَنَا"),"انا");
  assert.equal(L.normalizeArabic("مَدْرَسَة"),"مدرسه");
  assert.equal(L.normalizeArabic("باچر"),L.normalizeArabic("باكر"));
  assert.equal(L.normalizeArabic("گهوة"),L.normalizeArabic("قهوة"));
});
test("similarity ignores vowel marks",()=>{
  assert.equal(L.similarity("كتاب","كِتَاب"),1);
  assert.ok(L.similarity("كتاب","سيارة")<0.4);
});
test("letter forms",()=>{
  assert.deepEqual({...L.letterForms("ب",true)},{isolated:"ب",initial:"بـ",medial:"ـبـ",final:"ـب"});
  assert.deepEqual({...L.letterForms("د",false)},{isolated:"د",initial:"د",medial:"ـد",final:"ـد"});
});
test("fsrs: new card goes through 1m and 10m steps, then graduates to days",()=>{
  const a=L.schedule({},2,now); assert.equal(a.st,1); assert.equal(a.d,now+10*60000); assert.equal(a.i,0);
  const b=L.schedule(a,2,now+10*60000); assert.equal(b.st,-1); assert.ok(b.i>=3&&b.i<=6,`graduated interval ${b.i}`);
  const again=L.schedule({},0,now); assert.equal(again.st,0); assert.equal(again.d,now+60000);
  const easy=L.schedule({},3,now); assert.equal(easy.st,-1); assert.ok(easy.i>=10,`easy first interval ${easy.i}`);
});
test("fsrs: intervals grow on success and a lapse sends the card back to relearning with lower stability",()=>{
  let c=L.schedule(L.schedule({},2,now),2,now+600000); let t=c.d; const ivs=[c.i];
  for(let k=0;k<4;k++){ c=L.schedule(c,2,t); ivs.push(c.i); t=c.d; }
  for(let k=1;k<ivs.length;k++) assert.ok(ivs[k]>ivs[k-1],`intervals ${ivs}`);
  const s0=c.s; const lapsed=L.schedule(c,0,t); assert.ok(lapsed.s<s0); assert.equal(lapsed.l,1); assert.equal(lapsed.st,0); assert.equal(lapsed.d,t+10*60000);
  const back=L.schedule(lapsed,2,t+10*60000); assert.equal(back.st,-1); assert.ok(back.i>=1);
});
test("fsrs: higher retention target means shorter intervals; difficulty stays in 1..10",()=>{
  const base=L.schedule(L.schedule({},2,now),2,now+600000);
  const lo=L.schedule(base,2,base.d,0.85), hi=L.schedule(base,2,base.d,0.95);
  assert.ok(hi.i<lo.i,`0.95 -> ${hi.i}, 0.85 -> ${lo.i}`);
  let c=base; for(let k=0;k<10;k++){ c=L.schedule(c,1,c.d); assert.ok(c.k>=1&&c.k<=10); }
  assert.ok(Math.abs(L.retrievability(5,5)-0.9)<1e-9); assert.ok(Math.abs(L.intervalDays(5,0.9)-5)<1e-9);
});
test("cards pack and unpack; old sm-2 cards migrate",()=>{
  const c=L.schedule(L.schedule({},2,now),2,now+600000); const u=L.unpackCard(L.packCard(c));
  for(const k of ["r","l","st","i"]) assert.equal(u[k],c[k],k); assert.ok(Math.abs(u.s-c.s)<0.001); assert.ok(Math.abs(u.d-c.d)<60000);
  const old=L.unpackCard([250,7.5,3,Math.round((now+7.5*DAY)/60000),0]);
  assert.equal(old.st,-1); assert.equal(old.i,7.5); assert.ok(old.s>=7); assert.equal(old.k,5);
  const reviewed=L.schedule(old,2,old.d); assert.ok(reviewed.i>7.5);
  assert.equal(L.isLeech({l:4}),true); assert.equal(L.isLeech({l:3}),false);
});
test("card modes follow how well a card is known, not how often it was seen",()=>{
  assert.equal(L.cardMode(undefined,false),"recognize");
  // a brand-new card failed twice is still learning: no jump to speaking on day one
  let c=L.schedule({},0,now); c=L.schedule(c,0,now+60000); c=L.schedule(c,0,now+120000);
  assert.equal(L.cardMode(c,false),"recognize");
  c=L.schedule(L.schedule({},2,now),2,now+600000); assert.equal(c.st,-1); assert.ok(c.i<3||L.cardMode(c,false)!=="recognize");
  assert.equal(L.cardMode({st:-1,i:2,r:3},false),"listen");
  const mature=[3,4,5,6,7,8,9,10].map(r=>L.cardMode({st:-1,i:12,r},false));
  assert.ok(mature.filter(m=>m==="produce").length>=4,`${mature}`);
  // a lapse sends it back to recognise
  const lapsed=L.schedule({s:20,k:5,d:now,t:now-20*DAY,r:8,l:0,st:-1,i:20},0,now); assert.equal(L.cardMode(lapsed,false),"recognize");
  for(let r=0;r<10;r++){ assert.notEqual(L.cardMode({st:-1,i:30,r},true),"produce"); assert.notEqual(L.cardMode({st:-1,i:30,r},true,false),"build"); }
  assert.equal(L.cardMode(undefined,false,true),"build"); assert.equal(L.cardMode({st:-1,i:3,r:6},false,true),"build");
  const ms=[0,1,2,3,4,5].map(r=>L.cardMode({st:-1,i:10,r},false,true)); assert.ok(ms.includes("produce")&&ms.includes("build"),`${ms}`);
});
test("soundShift flags gulf pronunciations the phone voice will miss",()=>{
  assert.deepEqual([...L.soundShift("قهوة","gahwa")],["ق is said g"]);
  assert.deepEqual([...L.soundShift("باكر","bāchir")],["ك is said ch"]);
  assert.deepEqual([...L.soundShift("غالي","ghāli")],[]);
  assert.deepEqual([...L.soundShift("دجاج","diyāy")],["ج is said y"]);
  assert.deepEqual([...L.soundShift("شاي","chāy")],["ش is said ch here"]);
  assert.deepEqual([...L.soundShift("شلونج؟","shlōnich?")],["ج here is said ch"]);
  assert.deepEqual([...L.soundShift("شلونك؟","shlōnak?")],[]);
});
test("planDay: oldest due first, capped, new lesson paused when backlog is big",()=>{
  const cards={a:{d:now-3},b:{d:now-1},c:{d:now+DAY},d:{d:now-2}};
  const p=L.planDay(cards,{d:1},now);
  assert.deepEqual([...p.reviews],["a","b"]); assert.equal(p.allowNew,true);
  const many={}; for(let i=0;i<50;i++) many["x"+i]={d:now-i};
  const q=L.planDay(many,{},now,{maxReviews:60,backlogLimit:40}); assert.equal(q.allowNew,false); assert.equal(q.reviews.length,50);
  // a restored card (negative marker) is back in the plan
  assert.deepEqual([...L.planDay(cards,{d:-5},now).reviews],["a","d","b"]);
});
test("interleave avoids back-to-back cards from one unit",()=>{
  const ids=["u1.0","u1.1","u1.2","u2.0","u2.1","u3.0"]; const out=L.interleave(ids,id=>id.split(".")[0]);
  assert.equal(out.length,6); assert.deepEqual([...out].sort(),[...ids].sort());
  for(let i=1;i<out.length;i++) assert.notEqual(out[i].split(".")[0],out[i-1].split(".")[0]);
});
test("stageStatus needs every unit done and 80% of live items mature",()=>{
  const st={unitsDone:{u1:"x",u2:"x"},suspended:{"u2.1":1},cards:{"u1.0":{i:8},"u1.1":{i:9},"u2.0":{i:1}}};
  const s=L.stageStatus(["u1","u2"],["u1.0","u1.1","u2.0","u2.1"],st);
  assert.equal(s.items,3); assert.equal(s.mature,2); assert.equal(s.complete,false);
  st.cards["u2.0"].i=7; assert.equal(L.stageStatus(["u1","u2"],["u1.0","u1.1","u2.0","u2.1"],st).complete,true);
  assert.equal(L.stageStatus([],[],{unitsDone:{},cards:{}}).complete,false);
});
test("validateUnit accepts a good ai lesson and rejects bad shapes",()=>{
  const good={title:"Family",goal:"Talk about your family",tip:"Possessive endings attach to nouns.",
    dialogue:[{who:"A",ar:"عندك إخوان؟",tr:"ʿindak ikhwān?",en:"Do you have brothers?"},{who:"B",ar:"إي، ثنين",tr:"ī, thnēn",en:"Yes, two."},{who:"A",ar:"ما شاء الله",tr:"mā shāʼ allāh",en:"Lovely."}],
    items:[0,1,2,3].map(i=>({ar:"أخو"+i,tr:"akhu",en:"brother",msa:""}))};
  assert.deepEqual([...L.validateUnit(good)],[]);
  assert.ok(L.validateUnit(null).length);
  assert.ok(L.validateUnit({...good,items:good.items.slice(0,2)}).length);
  // three phrases is the floor a generated lesson can reach after known ones are removed; it must still load everywhere
  assert.deepEqual([...L.validateUnit({...good,items:good.items.slice(0,3)})],[]);
  assert.deepEqual([...L.validateUnit({...good,items:good.items.map(it=>({...it,note:"to a woman: x"}))})],[]);
  assert.ok(L.validateUnit({...good,items:good.items.map(it=>({...it,note:7}))}).length);
  assert.ok(L.validateUnit({...good,dialogue:[...good.dialogue.slice(0,2),{who:"C",ar:"x",tr:"x",en:"x"}]}).length);
  assert.ok(L.validateUnit({...good,items:[...good.items.slice(0,3),{ar:"hello",tr:"x",en:"x"}]}).length);
});
test("data: 28 letters, six non-joiners",()=>{
  assert.equal(D.LETTERS.length,28);
  assert.equal(D.LETTERS.filter(x=>!x[5]).map(x=>x[0]).join(""),"ادذرزو");
});
test("data: every course unit is well formed (5-9 phrases, 3-10 dialogue lines) with no duplicate phrases",()=>{
  const seen=new Set(); const ids=new Set();
  for(const u of D.COURSE){
    assert.ok(!ids.has(u.id)); ids.add(u.id); assert.ok(u.stage>=1&&u.stage<=5,u.id);
    assert.ok(u.title&&u.goal&&u.tip,u.id);
    assert.ok(u.items.length>=5&&u.items.length<=9,`${u.id} has ${u.items.length} items`);
    assert.ok(u.dialogue.length>=3&&u.dialogue.length<=10,u.id);
    // stages 1-2 rows may carry a vowelled form as their last element; later stages never do
    for(const l of u.dialogue){ assert.ok(u.stage<=2?(l.length===4||l.length===5):l.length===4,u.id); assert.ok(["A","B"].includes(l[0])); assert.match(l[1],/[ء-ي]/);
      if(l.length===5) assert.ok(typeof l[4]==="string"&&l[4].trim(),u.id); }
    for(const it of u.items){ assert.ok(u.stage<=2?(it.length===5||it.length===6):it.length===5,`${u.id} ${it[0]}`); assert.match(it[0],/[ء-ي]/); assert.ok(it[1]&&it[2]);
      if(it.length===6) assert.ok(typeof it[5]==="string"&&it[5].trim(),`${u.id} ${it[0]}`);
      const k=L.normalizeArabic(it[0]); assert.ok(!seen.has(k),`duplicate phrase ${it[0]}`); seen.add(k); }
    // the converted unit passes the same check ai lessons must pass
    const conv={title:u.title,goal:u.goal,tip:u.tip,dialogue:u.dialogue.map(([who,ar,tr,en])=>({who,ar,tr,en})),items:u.items.map(([ar,tr,en,msa])=>({ar,tr,en,msa}))};
    assert.deepEqual([...L.validateUnit(conv)],[],u.id);
  }
});
test("data: stage 1-2 vowelled forms strip back to the Arabic and tile one-to-one with it",()=>{
  for(const u of D.COURSE){
    const rows=[...u.dialogue.map(l=>[l[1],l[4]]),...u.items.map(it=>[it[0],it[5]])];
    for(const [ar,v] of rows){
      if(v===undefined) continue;
      assert.equal(L.normalizeArabic(v),L.normalizeArabic(ar),`${u.id} ${ar}`);
      const ta=L.tilesOf(ar), tv=L.tilesOf(v);
      assert.equal(tv.length,ta.length,`${u.id} ${ar}`);
      tv.forEach((t,i)=>assert.equal(L.normalizeArabic(t),L.normalizeArabic(ta[i]),`${u.id} ${ar}`));
    }
  }
});
test("harakat: auto follows the learner's current stage, always and never override it",()=>{
  for(const s of [0,1,2]) assert.equal(L.showHarakat("auto",s),true);
  for(const s of [3,6]) assert.equal(L.showHarakat("auto",s),false);
  assert.equal(L.showHarakat("always",4),true);
  assert.equal(L.showHarakat("never",1),false);
  assert.equal(L.showHarakat("junk",1),true);
});
test("harakat: the vowelled form is shown only when marks are on, and only if the row has one",()=>{
  assert.equal(L.shownAr({ar:"ريّال",arv:"رَيَّالْ"},true),"رَيَّالْ");
  assert.equal(L.shownAr({ar:"ريّال",arv:"رَيَّالْ"},false),"ريّال");
  assert.equal(L.shownAr({ar:"زين"},true),"زين");
  assert.equal(L.shownAr({ar:"زين",arv:""},true),"زين");
});
test("data: the course runs stage by stage in teaching order; pairs and fuṣḥā list are well formed",()=>{
  let last=1; const ids=new Set();
  for(const u of D.COURSE){ assert.ok(u.stage>=last,`${u.id} is out of stage order`); last=u.stage; assert.ok(!ids.has(u.id),`duplicate unit ${u.id}`); ids.add(u.id);
    assert.ok(/^(u\d+|s[1-5]u\d{3})$/.test(u.id),u.id); assert.ok(D.STAGE_LEVELS[u.stage],u.id); }
  for(const p of D.PAIRS){ assert.equal(p.length,2); assert.notEqual(p[0][0],p[1][0]); }
  const seen=new Set(); for(const m of D.MSA){ assert.ok(m.length>=3&&m.length<=5); const k=m[0].replace(/\u0640/g,"").trim(); assert.ok(!seen.has(k),`duplicate fuṣḥā word ${m[0]}`); seen.add(k); // vowelled: homographs are different words
    if(m[3]) assert.ok(/^(G=|G~ .+|M \S.+)$/.test(m[3]),`${m[0]} gulf column: ${m[3]}`); if(m[4]) assert.ok(["function","signs","forms","services","news","religion","general"].includes(m[4]),`${m[0]} domain ${m[4]}`); }
});
test("word match marks which target words speech recognition caught",()=>{
  const m=L.wordMatch("أبي قهوة لو سمحت","ابي قهوه لو"); assert.deepEqual([...m.words.map(w=>w.ok)],[true,true,true,false]); assert.ok(m.pct>=60&&m.pct<100);
  assert.equal(L.wordMatch("زين","زين").pct,100); assert.equal(L.wordMatch("زين","").words[0].ok,false);
});
test("streak: consecutive days grow it, freezes cover gaps, a time-zone change can't reset it",()=>{
  let s={streak:0,freezes:0,lastDay:""}; s=L.nextStreak(s,"2026-01-01"); assert.equal(s.streak,1);
  s=L.nextStreak(s,"2026-01-02"); assert.equal(s.streak,2); assert.equal(L.nextStreak(s,"2026-01-02").newDay,false);
  // flying west: the clock goes back a day; nothing resets
  const w=L.nextStreak(s,"2026-01-01"); assert.equal(w.streak,2); assert.equal(w.newDay,false);
  for(let d=3;d<=7;d++) s=L.nextStreak(s,`2026-01-0${d}`); assert.equal(s.streak,7); assert.equal(s.freezes,1);
  const gap=L.nextStreak(s,"2026-01-09"); assert.equal(gap.streak,8); assert.equal(gap.freezes,0);
  assert.equal(L.nextStreak(s,"2026-01-10").streak,1);
  assert.equal(L.visibleStreak(s,"2026-01-09"),7); assert.equal(L.visibleStreak(s,"2026-01-10"),0);
  assert.equal(L.nextStreak({streak:30,lastDay:"2026-02-28"},"2026-03-01").streak,31);
});
test("merge: a stale copy never overwrites newer work, from either side",()=>{
  const card=(t,r)=>[1,5,r,t+1440,0,t,-1,1];
  const phone={updatedAt:100,lastDay:"2026-03-02",streak:9,cards:{a:card(5000,4),b:card(1000,2)},unitsDone:{u1:"2026-03-01"},suspended:{x:50},custom:[{id:"c1",ar:"ا"}],log:{"2026-03-02":5},session:{day:"2026-03-02",done:{review:1}}};
  const pc={updatedAt:900,lastDay:"2026-03-01",streak:8,cards:{a:card(3000,3),b:card(2000,3),c:card(10,1)},unitsDone:{u2:"2026-03-01"},suspended:{x:-80},custom:[{id:"c2",ar:"ب"}],log:{"2026-03-02":2,"2026-03-01":7},session:{day:"2026-03-01",done:{learn:1}}};
  for(const m of [L.mergeProgress(phone,pc),L.mergeProgress(pc,phone)]){
    assert.equal(m.cards.a[5],5000); assert.equal(m.cards.b[5],2000); assert.ok(m.cards.c);
    assert.deepEqual(Object.keys(m.unitsDone).sort(),["u1","u2"]);
    assert.equal(m.suspended.x,-80); assert.equal(L.isHidden(m.suspended,"x"),false);
    assert.deepEqual([...m.custom.map(c=>c.id)].sort(),["c1","c2"]);
    assert.equal(m.log["2026-03-02"],5); assert.equal(m.log["2026-03-01"],7);
    assert.equal(m.lastDay,"2026-03-02"); assert.equal(m.streak,9); assert.equal(m.session.day,"2026-03-02");
    assert.equal(m.updatedAt,900);
  }
  // old 5-element cards still merge
  assert.ok(L.mergeProgress({cards:{a:[100,2,1,999999,0]}},{cards:{}}).cards.a);
});
test("merge: starting over wins over older progress on other devices, but keeps work done after it",()=>{
  const R=Date.UTC(2026,2,5); const rMin=Math.floor(R/60000);
  const reset={updatedAt:R,resetAt:R,resetDay:"2026-03-05",cards:{},unitsDone:{},lastDay:"",streak:0};
  const old={updatedAt:R+5,lastDay:"2026-03-04",streak:12,cards:{a:[1,5,3,rMin+999,0,rMin-100,-1,2],b:[1,5,1,rMin+999,0,rMin+50,-1,1]},unitsDone:{u1:"2026-03-01",u2:"2026-03-06"},custom:[{id:"c"+(R-1000).toString(36)+"abc"},{id:"c"+(R+1000).toString(36)+"abc"}]};
  const m=L.mergeProgress(old,reset);
  assert.deepEqual(Object.keys(m.cards),["b"]); assert.deepEqual(Object.keys(m.unitsDone),["u2"]); assert.equal(m.streak,0); assert.equal(m.custom.length,1);
  assert.equal(m.resetAt,R);
});
test("grade labels say when the card comes back",()=>{
  assert.equal(L.whenLabel(60000),"in 1 min"); assert.equal(L.whenLabel(10*60000),"in 10 min"); assert.equal(L.whenLabel(3*3600000),"in 3 h");
  assert.equal(L.whenLabel(DAY),"tomorrow"); assert.equal(L.whenLabel(9*DAY),"in 9 days"); assert.equal(L.whenLabel(90*DAY),"in 3 mo");
  // review grades are labelled in whole days: the evening before the clocks go forward, "tomorrow" is only 23 h away
  assert.match(html,/whenLabel\(nx\.st<0\?nx\.i\*DAY:nx\.d-now\)/);
});
test("data: grammar tables and numbers are well formed; stage 1 keeps 7±2 phrases per lesson",()=>{
  for(const g of D.GRAMMAR){ assert.ok(g.title&&Array.isArray(g.rows)&&g.rows.length>=4,g.title); for(const r of g.rows){ assert.equal(r.length,3,g.title); assert.match(r[0],/[ء-ي]/); } }
  const seen=new Set(); for(const n of D.NUMBERS){ assert.equal(n.length,4); assert.match(n[1],/[ء-ي]/); assert.ok(!seen.has(n[3])); seen.add(n[3]); }
  assert.ok(D.COURSE.length>=14); assert.equal(D.COURSE[0].id,"u1");
  for(const p of D.VOWELS) assert.equal(p.length,6); for(const p of D.SHIFTS) assert.equal(p.length,7);
});
test("fsrs: stability has a floor, so a card failed many times keeps its history instead of restarting as new",()=>{
  let c=L.schedule(L.schedule({},2,now),2,now+600000); let t=c.d;
  c=L.schedule(c,0,t); for(let k=1;k<=20;k++){ t+=60000; c=L.schedule(c,0,t); }
  assert.ok(c.s>=L.S_MIN,`s ${c.s}`); assert.equal(c.l,1); assert.ok(c.r>20);
  const u=L.unpackCard(L.packCard(c)); assert.ok(u.s>0); const k0=u.k;
  const next=L.schedule(u,2,t+600000); assert.equal(next.st,-1); assert.ok(Math.abs(next.k-k0)<2,"difficulty kept");
  // a card saved with s 0 by the older code is repaired on load, not treated as brand new
  const old=L.unpackCard([0,6.4,25,Math.round(t/60000),3,Math.round(t/60000),0,0]); assert.ok(old.s>0); assert.equal(L.schedule(old,2,t).r,26);
});
test("fsrs: review intervals keep hard < good < easy, stay capped, and a bad retention setting can't make NaN",()=>{
  let c=L.schedule(L.schedule({},2,now),2,now+600000);
  for(const days of [1,3,30]){ const t=c.d+days*DAY; const iv=[1,2,3].map(g=>L.schedule(c,g,t).i); assert.ok(iv[0]<iv[1]&&iv[1]<iv[2],`${iv}`); c=L.schedule(c,2,t); }
  for(const r of ["x",5,-1,null,NaN]){ const x=L.schedule(c,2,c.d,r); assert.ok(Number.isFinite(x.d)&&Number.isFinite(x.i),String(r)); }
  const huge=L.schedule({s:1e7,k:1,d:now,t:now-1e7*DAY,r:9,l:0,st:-1,i:1e7},3,now); assert.ok(huge.i<=L.MAX_IVL);
});
test("planDay: cards held back by the daily cap stay out of a topped-up session",()=>{
  const many={}; for(let i=0;i<100;i++) many["x"+i]={d:now-100+i};
  const first=L.planDay(many,{},now); assert.equal(first.reviews.length,60);
  const held=new Set(L.planDay(many,{},now,{maxReviews:1e9}).reviews.filter(id=>!first.reviews.includes(id)));
  many.x0={d:now+60000}; // reviewed in the session, comes back in a minute
  const top=L.planDay(many,{},now+120000,{maxReviews:500,exclude:held}).reviews; assert.ok(top.includes("x0")); assert.ok(top.every(id=>!held.has(id)));
});
test("merge and cleanSaved: a damaged or hostile backup never replaces good progress",()=>{
  const good=[1,5,3,1000,0,900,-1,2];
  const local={updatedAt:5,cards:{a:good,b:good}};
  const bad={updatedAt:9e15,cards:{a:[1,5,3,"x",0,"zzz",-1,2],b:null,c:[1,2]},custom:{},unitsDone:"abc",resetAt:9e15,resetDay:"9999-12-31"};
  const clean=L.cleanSaved(bad,now,"2026-11-14");
  assert.deepEqual(Object.keys(clean.cards),[]); assert.equal(JSON.stringify(clean.unitsDone),"{}"); assert.equal(clean.resetAt,0); assert.equal(clean.resetDay,"");
  const skew=L.cleanSaved({resetAt:now+60000,resetDay:"2026-11-15"},now,"2026-11-14"); assert.equal(skew.resetAt,now+60000); assert.equal(skew.resetCut,now); assert.equal(skew.resetDay,"2026-11-14");
  const m=L.mergeProgress(local,clean); assert.deepEqual([...m.cards.a],good); assert.deepEqual([...m.cards.b],good);
  // even unclean, merge itself never picks a broken card or throws on a non-array word list
  const m2=L.mergeProgress(local,{cards:bad.cards,custom:{}}); assert.deepEqual([...m2.cards.a],good); assert.deepEqual([...m2.cards.b],good); assert.equal(m2.cards.c,undefined);
  assert.equal(JSON.stringify(L.cleanSaved(null,now).cards),"{}"); assert.equal(L.cleanSaved([1,2],now).custom.length,0);
});
test("validGen accepts generated lessons only",()=>{
  const u={id:"gabc12",stage:2,title:"T",goal:"G",tip:"t",dialogue:[1,2,3].map(()=>({who:"A",ar:"هلا",tr:"hala",en:"hi"})),items:[1,2,3].map(i=>({ar:"زين"+i,tr:"zēn",en:"good"}))};
  assert.equal(L.validGen(u),true); assert.equal(L.validGen({...u,id:"u1"}),false); assert.equal(L.validGen({...u,stage:"x"}),false); assert.equal(L.validGen({...u,items:[]}),false);
});
test("streak: a clock that was days ahead and got corrected carries on instead of freezing the streak",()=>{
  const s=L.nextStreak({streak:5,freezes:1,lastDay:"2027-01-10"},"2026-11-14"); assert.equal(s.newDay,true); assert.equal(s.lastDay,"2026-11-14"); assert.equal(s.streak,5);
  assert.equal(L.nextStreak(s,"2026-11-15").streak,6);
});
test("built app: no third-party requests, and the csp allows exactly its own inline scripts",()=>{
  const crypto=require("node:crypto");
  const built=fs.readFileSync(path.join(__dirname,"..","docs","index.html"),"utf8");
  assert.ok(!/fonts\.g(oogleapis|static)/.test(built)); assert.ok(!/<(script|link)[^>]*(src|href)="https?:/.test(built));
  const csp=built.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  const scripts=[...built.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  assert.ok(scripts.length>=4);
  for(const js of scripts) assert.ok(csp.includes(`'sha256-${crypto.createHash("sha256").update(js).digest("base64")}'`),"script hash missing from csp");
  assert.match(csp,/default-src 'self'/); assert.match(csp,/object-src 'none'/);
  assert.equal(csp.replace(/ 'sha256-[^']+'/g,""),"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self' https://api.github.com; object-src 'none'; base-uri 'none'; form-action 'none'");
});
test("built app: an update precaches fresh files, not the previous version still in the http cache",()=>{
  const sw=fs.readFileSync(path.join(__dirname,"..","docs","sw.js"),"utf8");
  assert.match(sw,/addAll\(SHELL\.map\(u=>new Request\(u,\{cache:"reload"\}\)\)\)/);
  assert.match(sw,/const CACHE="harf-v[0-9a-f]{10}"/);
  // cloudflare pages redirects /index.html to /, and a redirected cached copy fails to open offline: only "./" is stored
  assert.ok(!/"\.\/index\.html"/.test(sw),"sw must not precache or store ./index.html");
  assert.match(sw,/const SHELL=\["\.\/",/); assert.match(sw,/c\.put\("\.\/",copy\)/); assert.match(sw,/catch\(\(\)=>caches\.match\("\.\/"\)\)/);
});
test("colours: every text/background token pair passes WCAG AA (4.5:1) in light and dark",()=>{
  const css=html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const vars=src=>Object.fromEntries([...src.matchAll(/--([a-z-]+):(#[0-9a-f]{6})/g)].map(m=>[m[1],m[2]]));
  const light=vars(css.match(/:root\{([^}]*)\}/)[1]), dark={...light,...vars(css.match(/:root\[data-theme="dark"\]\{([^}]*)\}/)[1])};
  const lum=h=>{ const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4); return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]; };
  const ratio=(a,b)=>{ const x=lum(a), y=lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); };
  // [text, background]: body and muted text, links and chips, the primary button, the review badge, right/wrong feedback
  const pairs=[["ink","paper"],["ink","card"],["muted","paper"],["muted","card"],["muted","tile-soft"],["tile","card"],["tile","tile-soft"],
    ["saffron-ink","card"],["saffron-ink","paper"],["paper","tile"],["card","saffron-ink"],["good","card"],["bad","card"],["bad","paper"]];
  for(const [name,t] of [["light",light],["dark",dark]]) for(const [fg,bg] of pairs){ const r=ratio(t[fg],t[bg]); assert.ok(r>=4.5,`${name}: --${fg} on --${bg} is ${r.toFixed(2)}:1`); }
  assert.match(css,/\.badge\{[^}]*background:var\(--saffron-ink\);color:var\(--card\)/);
});
test("back gesture: a lesson closes on back, back (asking first) without leaving the app or adding history without a tap",()=>{
  // runs the page's history code against a fake browser history. chrome skips entries a page adds without a fresh tap,
  // so the next back would quit the app: every push must come from a tap
  const main=html.match(/<script>\r?\n\(function\(\)\{([\s\S]*?)<\/script>/)[1];
  const code=main.slice(main.indexOf("let skipPop"),main.indexOf("function show("));
  const entries=[{state:null}]; let at=0, tap=false; const pops=[], clicks=[], pushes=[];
  const history={get state(){ return entries[at].state; },get length(){ return entries.length; },
    pushState(s){ pushes.push(tap); entries.splice(at+1); entries.push({state:s}); at++; },replaceState(s){ entries[at].state=s; },
    go(n){ at+=n; tap=false; pops.forEach(f=>f()); }};
  const body={focus:false,classList:{contains:c=>c==="focus"&&body.focus}};
  let armed=false; const x={click(){ if(!armed){ armed=true; return; } closeLesson(); }};
  const env={history,document:{body,addEventListener:(t,f)=>{ if(t==="click") clicks.push(f); }},addEventListener:(t,f)=>{ if(t==="popstate") pops.push(f); },$:()=>x};
  vm.createContext(env); vm.runInContext(code+";this.api={pushBack,dropBack,setClose:f=>{closeFocus=f;}};",env);
  const closeLesson=()=>{ body.focus=false; armed=false; env.api.setClose(null); env.api.dropBack(); };
  const open=()=>{ tap=true; body.focus=true; env.api.setClose(closeLesson); env.api.pushBack(); };
  const back=()=>{ assert.ok(at>0,"back would leave the app"); history.go(-1); };
  open(); back(); assert.equal(body.focus,true); assert.equal(armed,true); // first back asks
  back(); assert.equal(body.focus,false); assert.equal(at,0);            // second back closes, still in the app
  open(); tap=true; clicks.forEach(f=>f({isTrusted:true})); closeLesson(); assert.equal(at,0); assert.equal(entries[at].state,null); // the x leaves nothing behind
  open(); back(); tap=true; clicks.forEach(f=>f({isTrusted:true})); armed=false; back(); assert.equal(body.focus,true); back(); assert.equal(body.focus,false);
  // a real browser goes back a moment later: closing one screen, then opening and closing another before it lands, goes back once
  const late=[], went=history.go; history.go=n=>late.push(n); open(); closeLesson(); open(); closeLesson(); history.go=went;
  assert.deepEqual(late,[-2]); history.go(late[0]); assert.equal(at,0,"still in the app"); open(); closeLesson(); assert.equal(at,0);
  assert.ok(pushes.length>=4&&pushes.every(Boolean),"history added without a tap: "+pushes);
});
test("export on claude.ai never fakes a download: a page-started download is blocked there",()=>{
  assert.match(html,/try\{ if\(window\.claude\) throw 0; const a=el\("a"/);
  assert.match(html,/document\.addEventListener\("touchstart",\(\)=>\{\},\{passive:true\}\)/); // ios shows the pressed state only with a touch listener
});
test("review days: a card due tomorrow is in all of tomorrow's session (from 4am), across dst, a time-zone change and a clock going back",()=>{
  const tz=process.env.TZ;
  try{
    process.env.TZ="Europe/Berlin";
    const at=(y,m,d,h)=>new Date(y,m-1,d,h).getTime();
    // graded "tomorrow" at 8pm: due in tomorrow's 7am session, not only from 8pm
    let c=L.schedule(L.schedule({},2,at(2026,11,10,19)),2,at(2026,11,10,20)); c=Object.assign({},c,{i:1,d:at(2026,11,10,20)+DAY});
    assert.ok(L.dueAt(c)<=at(2026,11,11,7),"due by 7am the next day");
    assert.ok(L.dueAt(c)>at(2026,11,11,3),"not before that day starts at 4am");
    assert.equal(L.planDay({a:c},{},at(2026,11,11,7)).reviews.length,1);
    assert.equal(L.planDay({a:c},{},at(2026,11,11,2)).reviews.length,0);
    // minute learning steps stay exact
    const step=L.schedule({},2,at(2026,11,10,20)); assert.equal(L.dueAt(step),step.d);
    // the clocks go forward on 29 march 2026: a card graded the evening before is due that morning
    const dst={s:3,k:5,r:3,l:0,st:-1,i:1,t:at(2026,3,28,21),d:at(2026,3,28,21)+DAY};
    assert.equal(L.planDay({a:dst},{},at(2026,3,29,6)).reviews.length,1);
    assert.equal(L.learnDay(at(2026,3,29,6))-L.learnDay(dst.t),1);
    // reviewed next morning, it counts as a day later (not a same-day review), so it grows like any other review
    const next=L.schedule(dst,2,at(2026,3,29,7)); assert.ok(next.i>=2,`next interval ${next.i}`);
    // the clock went back (or a flight west): no negative days, no NaN
    const back=L.schedule(dst,2,dst.t-3*3600000); assert.ok(Number.isFinite(back.d)&&back.i>=1);
    // a long absence (two years): finite, and the interval keeps growing
    const away=L.schedule({s:30,k:5,r:9,l:0,st:-1,i:30,t:at(2024,11,10,9),d:at(2024,12,10,9)},2,at(2026,11,10,9)); assert.ok(Number.isFinite(away.s)&&away.i>30&&away.i<=L.MAX_IVL,`${away.i}`);
    // graded just after 4am the day before the clocks go back (or the hour before 4am ahead of them going forward):
    // the interval still lands that many review days later, not one early (due again the same day) or one late
    for(const t of [at(2026,10,24,4)+30*60000,at(2026,3,28,3)+30*60000]) for(const g of [1,2,3]){
      const x=L.schedule({s:5,k:5,r:3,l:0,st:-1,i:1,t:t-DAY,d:t},g,t);
      assert.equal(L.learnDay(L.dueAt(x))-L.learnDay(t),x.i,`${new Date(t)} grade ${g}`); }
    const one=L.schedule({s:5,k:5,r:3,l:0,st:-1,i:1,t:at(2026,10,23,4)+1800000,d:at(2026,10,24,4)+1800000},0+1,at(2026,10,24,4)+1800000);
    assert.equal(L.planDay({a:one},{},at(2026,10,24,5)).reviews.length,0,"not due again the same morning");
    // saved due times from before review days: a card comes due at the start of its own review day, never later (so none
    // vanish) and never more than that day early (so a big deck doesn't all come due at once)
    for(let k=0;k<2000;k++){ const t=at(2025,1,1,0)+k*4567891, i=1+k%40, old={s:3,k:5,r:3,l:0,st:-1,i,t,d:t+i*DAY};
      const due=L.dueAt(old); assert.ok(due<=old.d&&old.d-due<DAY+3600001&&L.learnDay(due)===L.learnDay(old.d),`${new Date(old.d)}`); }
    // flying from berlin to dubai after grading: still due the next local day
    process.env.TZ="Asia/Dubai"; assert.equal(L.planDay({a:c},{},at(2026,11,11,9)).reviews.length,1);
  }finally{ if(tz===undefined) delete process.env.TZ; else process.env.TZ=tz; }
});
test("cleanSaved: junk day fields can't win every merge or stop the streak",()=>{
  const o=L.cleanSaved({lastDay:"zzz",msaDay:7,freezeUsed:"2026-01-02",session:{day:"x",done:{review:1}}},now,"2026-11-14");
  assert.equal(o.lastDay,""); assert.equal(o.msaDay,""); assert.equal(o.freezeUsed,"2026-01-02"); assert.equal(o.session.day,"");
  assert.equal(L.mergeProgress({lastDay:"2026-11-14",streak:5},o).streak,5);
  const ok=L.cleanSaved({lastDay:"2026-11-14",session:{day:"2026-11-14",done:{review:1}}},now,"2026-11-14"); assert.equal(ok.lastDay,"2026-11-14"); assert.equal(ok.session.done.review,1);
});
test("back gesture: reopened mid-lesson (reload, or the phone closed the app in the background), back isn't dead twice",()=>{
  const main=html.match(/<script>\r?\n\(function\(\)\{([\s\S]*?)<\/script>/)[1];
  const code=main.slice(main.indexOf("let skipPop"),main.indexOf("function show("));
  const run=framed=>{
    const entries=[{state:null},{state:{harf:1}},{state:{harf:2}}]; let at=2;
    const history={get state(){ return entries[at].state; },get length(){ return entries.length; },pushState(){},replaceState(s){ entries[at].state=s; },go(n){ at+=n; }};
    const win={}; win.top=framed?{}:win;
    const env={history,window:win,document:{body:{classList:{contains:()=>false}},addEventListener(){}},addEventListener(){},$:()=>null};
    vm.createContext(env); vm.runInContext(code,env); return {at,state:entries[at].state};
  };
  assert.deepEqual(run(false),{at:0,state:null}); // the installed app steps back over its old lesson entries
  const f=run(true); assert.equal(f.at,2); assert.equal(f.state,null); // inside claude.ai it leaves history alone (the page around may have added some)
});
test("service worker: the page opens from the saved copy offline, on a stalled connection, and updates it when online",async()=>{
  const sw=fs.readFileSync(path.join(__dirname,"..","docs","sw.js"),"utf8");
  const store=new Map(); const cache={put:async(k,v)=>{ store.set(String(k),v); },match:async k=>store.get(String(k)),addAll:async()=>{}};
  const handlers={}; let net=()=>new Promise(()=>{});
  const env={self:{addEventListener:(t,f)=>{ handlers[t]=f; },skipWaiting(){},clients:{claim(){}}},location:{origin:"https://h.test",href:"https://h.test/sw.js"},URL,Request:function(u){ this.url=u; },
    Response:{error:()=>({error:true})},setTimeout:f=>{ f(); return 0; },fetch:()=>net(),
    caches:{open:async()=>cache,match:async k=>store.get(String(k)),keys:async()=>[],delete:async()=>true}};
  vm.createContext(env); vm.runInContext(sw,env);
  const open=async()=>{ let p; const waits=[]; handlers.fetch({request:{method:"GET",mode:"navigate",url:"https://h.test/"},respondWith:x=>{ p=x; },waitUntil:x=>waits.push(x)}); const r=await p; return r; };
  store.set("./",{ok:true,body:"saved"});
  assert.equal((await open()).body,"saved","stalled connection: the saved copy after the timeout");
  net=()=>Promise.reject(new TypeError("offline")); assert.equal((await open()).body,"saved","offline: the saved copy");
  const fresh={ok:true,body:"new",clone(){ return {ok:true,body:"new"}; }}; net=()=>Promise.resolve(fresh);
  env.setTimeout=()=>0; // online and quick: the network answer wins and is saved for next time
  assert.equal((await open()).body,"new"); await new Promise(r=>setImmediate(r)); assert.equal(store.get("./").body,"new");
  // slow but working: the saved copy opens after the timeout, the download finishes anyway, and the next open has the update
  store.set("./",{ok:true,body:"saved"}); let arrive; net=()=>new Promise(ok=>{ arrive=()=>ok({ok:true,body:"v2",clone(){ return {ok:true,body:"v2"}; }}); });
  env.setTimeout=f=>{ f(); return 0; }; assert.equal((await open()).body,"saved"); arrive(); await new Promise(r=>setImmediate(r)); assert.equal(store.get("./").body,"v2");
  // another file opened in the app's scope (a font licence, a folder listing) never replaces the saved page
  const lic={ok:true,body:"licence",clone(){ return this; }}; net=()=>Promise.resolve(lic); let p2;
  handlers.fetch({request:{method:"GET",mode:"navigate",url:"https://h.test/fonts/"},respondWith:x=>{ p2=x; },waitUntil(){}}); await p2; await new Promise(r=>setImmediate(r));
  assert.equal(store.get("./").body,"v2");
  env.setTimeout=()=>0; for(const status of [404,429,503]){ net=()=>Promise.resolve({ok:false,status,body:"host error"}); assert.equal((await open()).body,"v2","the host's error page never hides the saved copy"); }
  net=()=>Promise.resolve({ok:false,status:0,type:"opaqueredirect"}); assert.equal((await open()).type,"opaqueredirect","a redirect still goes through"); env.setTimeout=f=>{ f(); return 0; };
  store.clear(); net=()=>Promise.resolve({ok:false,status:503,body:"host error"}); assert.equal((await open()).body,"host error");
  store.clear(); net=()=>Promise.reject(new TypeError("offline")); assert.equal((await open()).error,true,"nothing saved yet and offline: a network error, not a hang");
});
test("import after start over: the preview counts the backup cards the reset will drop, so a restore is never a silent no-op",()=>{
  const R=Date.UTC(2026,10,14); const rMin=Math.floor(R/60000);
  const here={resetAt:R,resetDay:"2026-11-14",cards:{}};
  const backup=L.cleanSaved({cards:{a:[3,5,3,rMin+999,0,rMin-3000,-1,3],b:[3,5,3,rMin+999,0,rMin+5,-1,3]}},R+DAY,"2026-11-15");
  const merged=L.mergeProgress(here,backup); const gone=Object.keys(backup.cards).filter(k=>!merged.cards[k]);
  assert.deepEqual(gone,["a"]);
  assert.match(html,/away=Object\.keys\(state\.cards\)\.filter\(k=>!merged\.cards\[k\]\)/); assert.match(html,/won't`\} come back\. Start over can't be undone with a backup/);
});
test("account copy is split by card group, and joining gives the same progress back",()=>{
  assert.equal(L.shardOf("u12.3"),"s1"); assert.equal(L.shardOf("u3.s2"),"s1"); assert.equal(L.shardOf("s3u041.2"),"s3"); assert.equal(L.shardOf("s5u120.s4"),"s5");
  assert.equal(L.shardOf("m.40"),"msa"); assert.equal(L.shardOf("cabc123"),"own"); assert.equal(L.shardOf("gk2j.1"),"gen"); assert.equal(L.shardOf("weird"),"other");
  const card=(t,r)=>[1,5,r,t+1440,0,t,-1,1];
  const full={updatedAt:5,streak:3,cards:{"u1.0":card(10,1),"s2u001.0":card(20,1),"m.1":card(30,1),"cxyz":card(40,1)}};
  const {meta,shards}=L.splitProgress(full); assert.equal(meta.cards,undefined); assert.equal(meta.streak,3);
  assert.deepEqual(Object.keys(shards.s1),["u1.0"]); assert.deepEqual(Object.keys(shards.s2),["s2u001.0"]); assert.deepEqual(Object.keys(shards.own),["cxyz"]);
  assert.deepEqual(JSON.parse(JSON.stringify(L.joinProgress(meta,shards))),full);
  // a legacy main document that still holds cards: the newer review wins whichever document it came from
  const joined=L.joinProgress({cards:{"u1.0":card(10,1)}},{s1:{"u1.0":card(99,2)}}); assert.equal(joined.cards["u1.0"][5],99);
  const joined2=L.joinProgress({cards:{"u1.0":card(99,2)}},{s1:{"u1.0":card(10,1)}}); assert.equal(joined2.cards["u1.0"][5],99);
});
test("data: readings are well formed and their answers are among the options",()=>{
  const ids=new Set();
  for(const r of D.READINGS){ assert.ok(/^r[1-5]-\d{2}$/.test(r.id)&&!ids.has(r.id),r.id); ids.add(r.id);
    assert.ok(r.level>=1&&r.level<=5&&r.stage>=1&&r.stage<=5&&r.title,r.id);
    assert.ok(Array.isArray(r.lines)&&r.lines.length>=2); for(const l of r.lines){ assert.equal(l.length,2,r.id); assert.match(l[0],/[ء-ي]/); assert.ok(l[1]); }
    assert.ok(Array.isArray(r.questions)&&r.questions.length>=1); for(const [q,o,a] of r.questions){ assert.ok(q&&o.length>=2&&o.includes(a),`${r.id}: ${q}`); } }
});
test("merge: readings done on either device are kept",()=>{
  const m=L.mergeProgress({read:{r001:"2026-03-01"},updatedAt:1},{read:{r002:"2026-03-02",r001:"2026-03-05"},updatedAt:2});
  assert.deepEqual({...m.read},{r001:"2026-03-05",r002:"2026-03-02"});
});
test("page: every inline script parses (a syntax error anywhere blanks the whole app)",()=>{
  for(const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(()=>new vm.Script(m[1]),m[0].slice(0,40));
});

test("account read: a card group that fails to load leaves nothing marked as read, so the next save can't overwrite it",async()=>{
  const db=fakeDb({[P+"progress"]:{updatedAt:5,shards:{s1:"a1",s2:"b1"}},[P+"cards_s1"]:{cards:{"u1.0":pcard(100,3)}},[P+"cards_s2"]:{cards:{"s2u001.0":pcard(200,3)}}});
  const t=loadUi(); t.use(db,"u1");
  db.fail.add(P+"cards_s2"); await assert.rejects(t.readRemote()); assert.deepEqual({...t.stamps()},{});
  await t.pushRemote(); assert.equal(t.sync.state,"error"); assert.ok(db.m.get(P+"cards_s1").cards["u1.0"],"not rewritten while unread");
  db.fail.clear(); await t.pushRemote();
  assert.ok(db.m.get(P+"cards_s1").cards["u1.0"]); assert.ok(t.S().cards["u1.0"]&&t.S().cards["s2u001.0"]);
  assert.deepEqual({...t.stamps()},{...db.m.get(P+"progress").shards});
});
test("merge: start over wins over everything older on a device that hadn't heard of it, the same day included",()=>{
  const R=Date.UTC(2026,2,5,12), rMin=Math.floor(R/60000), RD="2026-03-05";
  const fresh={updatedAt:R,resetAt:R,resetDay:RD,cards:{},unitsDone:{},lastDay:"",streak:0};
  // the other device studied that morning, before the reset, and hasn't seen it yet
  const stale={updatedAt:R+5,lastDay:RD,streak:12,freezes:1,reviewsToday:40,newToday:1,talks:9,msaDay:RD,
    cards:{a:[1,5,3,rMin+999,0,rMin-100,-1,2]},unitsDone:{sounds:"2026-03-01",u1:RD},log:{[RD]:40,"2026-03-04":10},
    rp:{u1:RD},read:{"r1-01":RD},seen:{letters:1},session:{day:RD,done:{review:1}}};
  for(const m of [L.mergeProgress(stale,fresh),L.mergeProgress(fresh,stale)]){
    for(const f of ["cards","unitsDone","log","rp","read","seen"]) assert.equal(JSON.stringify(m[f]),"{}",f);
    for(const f of ["streak","freezes","reviewsToday","newToday","talks"]) assert.equal(m[f]||0,0,f);
    assert.equal(m.lastDay,""); assert.equal(m.msaDay,""); assert.equal(m.session.day,""); assert.equal(m.resetAt,R); assert.equal(m.resetDay,RD);
  }
  // the device that started over then studies the same day: its own work stays
  const after=Object.assign({},fresh,{updatedAt:R+60000,lastDay:RD,streak:1,reviewsToday:3,unitsDone:{sounds:RD},log:{[RD]:3},read:{"r1-02":RD},seen:{vowels:1},talks:1,session:{day:RD,done:{learn:1}}});
  for(const m of [L.mergeProgress(after,stale),L.mergeProgress(stale,after)]){
    assert.equal(m.streak,1); assert.equal(m.reviewsToday,3); assert.equal(m.log[RD],3); assert.equal(m.talks,1);
    assert.deepEqual(Object.keys(m.unitsDone),["sounds"]); assert.deepEqual(Object.keys(m.read),["r1-02"]); assert.deepEqual(Object.keys(m.seen),["vowels"]); assert.deepEqual({...m.session.done},{learn:1});
  }
  // work done on the other device on later days still counts, but its streak can't reach back past the reset
  const later=Object.assign({},stale,{lastDay:"2026-03-07",streak:14,unitsDone:{u1:RD,u2:"2026-03-06"},cards:{b:[1,5,1,rMin+9999,0,rMin+2000,-1,1]}});
  const k=L.mergeProgress(fresh,later); assert.deepEqual(Object.keys(k.cards),["b"]); assert.deepEqual(Object.keys(k.unitsDone),["u2"]); assert.equal(k.streak,2); assert.equal(k.lastDay,"2026-03-07");
  // two copies that both carry the reset keep everything either has
  const p=Object.assign({},after,{unitsDone:{u3:RD}}); assert.deepEqual(Object.keys(L.mergeProgress(after,p).unitsDone).sort(),["sounds","u3"]);
});
test("start over: the account push replaces instead of merging, and the button asks for that",async()=>{
  const db=fakeDb({[P+"progress"]:{updatedAt:5,lastDay:"2026-03-01",streak:4,shards:{s1:"a1"}},[P+"cards_s1"]:{cards:{"u1.0":pcard(100,3)}}});
  const t=loadUi(); t.use(db,"u1"); await t.pushRemote(); assert.ok(t.S().cards["u1.0"]);
  const R=Date.now(); t.setS({resetAt:R,resetDay:"2026-03-05",updatedAt:R}); const before=db.reads;
  await t.pushRemote({replace:true});
  assert.equal(db.reads,before,"a replace push reads nothing"); assert.deepEqual(db.m.get(P+"cards_s1").cards,{}); assert.equal(db.m.get(P+"progress").resetAt,R); assert.equal(db.m.get(P+"progress").streak,0);
});
test("daily cards are added only after the first merge has been tried",async()=>{
  // account configured: nothing is added until the first read has come back
  const db=fakeDb(); const open=db.hold(); const t=loadUi({boot:true,claude:claudeWith(db)});
  await tick(); assert.deepEqual(t.fed(),[]); open(); await tick(); assert.deepEqual(t.fed(),["msa","sentences"]);
  // the first read fails: still added, once
  const db2=fakeDb(); db2.fail.add(P+"progress"); const t2=loadUi({boot:true,claude:claudeWith(db2)}); await tick(); assert.deepEqual(t2.fed(),["msa","sentences"]);
  // no remote at all, or no connection: added at once, before the first screen
  const t3=loadUi({boot:true}); assert.deepEqual(t3.fed(),["msa","sentences"]); assert.ok(t3.calls.indexOf("sentences")<t3.calls.indexOf("show"));
  const db4=fakeDb(); db4.hold(); const t4=loadUi({boot:true,online:false,claude:claudeWith(db4)}); assert.deepEqual(t4.fed(),["msa","sentences"]);
  assert.match(html,/function afterRemoteChange\(\)\{ rebuild\(\); feed\(\);/);
});
test("github sync: what each answer from the api means",()=>{
  const k=L.ghKind;
  assert.equal(k("read",200),"ok"); assert.equal(k("write",201),"ok"); assert.equal(k("read",404),"missing"); assert.equal(k("write",404),"repo");
  for(const op of ["read","write","user"]) for(const s of [401,403]) assert.equal(k(op,s),"auth");
  assert.equal(k("user",404),"auth"); assert.equal(k("write",409),"conflict"); assert.equal(k("write",422),"conflict"); assert.equal(k("read",409),"server");
  for(const s of [429,500,502,503,418]) assert.equal(k("read",s),"server");
  assert.equal(k("write",0),"offline"); assert.equal(k("read",undefined),"offline");
});
test("github sync: the status line, and how a finished cycle changes it",()=>{
  const t=1e12, line=L.ghLine;
  assert.equal(line(false,{last:t},t),"Not set up");
  assert.equal(line(true,{last:t-59000},t),"Synced just now"); assert.equal(line(true,{last:t-60000},t),"Synced 1 min ago"); assert.equal(line(true,{last:t-125000},t),"Synced 2 min ago");
  assert.equal(line(true,{last:t+5000},t),"Synced just now"); // the clock went back
  assert.equal(line(true,{last:t,waiting:true},t),"Offline, will sync later"); assert.equal(line(true,{last:0},t),"Offline, will sync later"); assert.equal(line(true,null,t),"Offline, will sync later");
  const why={auth:"the token was refused",repo:"the progress repo was not found",server:"GitHub is not responding",conflict:"another device was saving at the same time",bad:"the saved progress could not be read",public:"that repo is public, so anyone could read what's in it. Syncing has stopped. Make it private in its settings on GitHub"};
  assert.deepEqual({...L.GH_WHY},why);
  for(const [k,v] of Object.entries(why)) assert.equal(line(true,{last:t,waiting:true,problem:k},t),"Sync problem: "+v);
  assert.equal(line(true,{problem:"zzz"},t),"Sync problem: GitHub is not responding");
  const after=L.ghAfter;
  assert.deepEqual({...after({last:5,waiting:true,problem:"server"},"ok",t)},{last:t,waiting:false,problem:""});
  assert.deepEqual({...after({last:5,waiting:false,problem:"server"},"offline",t)},{last:5,waiting:true,problem:""});
  assert.deepEqual({...after({last:5,waiting:true,problem:""},"auth",t)},{last:5,waiting:true,problem:"auth"});
  assert.deepEqual({...after(null,"server",t)},{last:0,waiting:false,problem:"server"});
});
test("github sync: when a cycle may run, and the one-a-minute limit on saves",()=>{
  const s={on:true,online:true,halted:false,dirty:true}, go=L.ghAllow;
  for(const tr of ["open","online","show","hide","save","timer","manual"]) assert.equal(go(tr,s),"go",tr);
  for(const tr of ["open","save","manual"]) assert.equal(go(tr,{...s,on:false}),"no");
  assert.equal(go("save",{...s,online:false}),"offline"); assert.equal(go("open",{...s,online:false}),"offline"); assert.equal(go("manual",{...s,online:false}),"go");
  assert.equal(go("online",{...s,halted:true}),"no"); assert.equal(go("save",{...s,halted:true}),"no"); assert.equal(go("manual",{...s,halted:true}),"go");
  assert.equal(go("hide",{...s,dirty:false}),"no"); assert.equal(go("hide",{...s,dirty:false,online:false}),"no"); assert.equal(go("show",{...s,dirty:false}),"go");
  const t=1e12; assert.equal(L.ghWait(0,t),0); assert.equal(L.ghWait(t-10000,t),50000); assert.equal(L.ghWait(t-60000,t),0); assert.equal(L.ghWait(t-3600000,t),0);
  assert.equal(L.ghWait(t+5000,t),60000); // the clock went back: never more than a minute
});
test("github sync: what to fetch and what to send",()=>{
  assert.equal(L.canon({b:1,a:{d:[2,{z:1,y:2}],c:null}}),'{"a":{"c":null,"d":[2,{"y":2,"z":1}]},"b":1}');
  assert.equal(L.GH_META,"progress.json"); assert.equal(L.ghFile("s1"),"cards_s1.json");
  const sha={"cards_s1.json":"x1","cards_s2.json":"y1"};
  assert.deepEqual([...L.ghNeed({s1:"x1",s2:"y2",msa:"m1"},sha,new Set())],["s2","msa"]);
  assert.deepEqual([...L.ghNeed({s1:"x1"},sha,new Set(["cards_s1.json","cards_own.json"]))],["s1","own"]); assert.deepEqual([...L.ghNeed({},{},null)],[]);
  const c=[1,5,3,1000,0,900,-1,2], mem={sha,body:{"cards_s1.json":L.canon({cards:{"u1.0":c,"u1.1":c}}),"cards_s2.json":L.canon({cards:{"s2u001.0":c}})}};
  // s1: the same cards in another order, not sent. s2: emptied by "start over", sent. msa: new, sent. own: empty and never stored, not sent
  const ch=L.ghChanged({s1:{"u1.1":c,"u1.0":c},s2:{},msa:{"m.0":c},own:{}},mem);
  assert.deepEqual([...ch.map(f=>f.path)],["cards_s2.json","cards_msa.json"]); assert.equal(ch[0].text,'{"cards":{}}'); assert.equal(ch[1].text,L.canon({cards:{"m.0":c}}));
  const big=JSON.stringify({x:"قهوة ☕ "+"ab".repeat(200000)}); assert.equal(L.b64dec(L.b64enc(big)),big);
  assert.equal(L.b64dec(Buffer.from("هلا").toString("base64").replace(/(.{2})/g,"$1\n")),"هلا"); // github wraps its base64 in newlines
});

// a stand-in for the github contents api: files with shas, the answers the app must handle, and a log of every request
const TOKEN="github_pat_TESTTOKEN123";
function fakeHub(files={}){
  let n=0; const h={files:new Map(),log:[],status:{},down:false,login:"someone",before:null,asked:[],open:false};
  h.set=(p,o)=>h.files.set(p,{text:typeof o==="string"?o:JSON.stringify(o),sha:"sha"+(++n)}); for(const [p,o] of Object.entries(files)) h.set(p,o);
  h.json=p=>JSON.parse(h.files.get(p).text); const names=m=>h.log.filter(r=>r.method===m).map(r=>r.url.split("/").pop()); h.puts=()=>names("PUT"); h.gets=()=>names("GET");
  const res=(status,body)=>({status,ok:status<300,json:async()=>body,headers:{get:n=>(h.hdr||{})[String(n).toLowerCase()]??null}});
  h.fetch=async(url,o={})=>{ const method=o.method||"GET", ask=/\/repos\/[^/]+\/[^/]+$/.test(url); (ask?h.asked:h.log).push({url,method,headers:o.headers||{},cache:o.cache,redirect:o.redirect,keepalive:!!o.keepalive,body:o.body||""});
    if(h.down||(h.noKeepalive&&o.keepalive)) throw new TypeError("Failed to fetch "+TOKEN);
    const p=url.replace("https://api.github.com","");
    if(h.before) await h.before(method,p);
    const forced=h.status[method+" "+p.split("/").pop()]||h.status[method]||h.status["*"]; if(forced) return res(forced,{message:"no"});
    if(p==="/user") return res(200,{login:h.login});
    if(ask) return p==="/repos/"+h.login+"/harf-progress"?res(200,{private:!h.open}):res(404,{message:"Not Found"});
    const m=/^\/repos\/([^/]+)\/harf-progress\/contents\/(.+)$/.exec(p); if(!m||m[1]!==h.login) return res(404,{message:"Not Found"});
    const f=h.files.get(m[2]);
    if(method==="GET") return f?res(200,{sha:f.sha,size:f.text.length,encoding:"base64",content:Buffer.from(f.text).toString("base64").replace(/(.{60})/g,"$1\n")}):res(404,{message:"Not Found"});
    const b=JSON.parse(o.body); if(f&&!b.sha) return res(422,{message:"sha wasn't supplied"}); if(f&&b.sha!==f.sha) return res(409,{message:"does not match"});
    h.set(m[2],Buffer.from(b.content,"base64").toString()); return res(f?200:201,{content:{sha:h.files.get(m[2]).sha}}); };
  return h;
}
const GNOW=Date.UTC(2026,10,25,12), GDAY="2026-11-25", GT=Math.floor(GNOW/60000)-5000;
const prog=o=>{ const p=L.cleanSaved(Object.assign({updatedAt:GNOW-1000,streak:1,lastDay:"2026-11-24",settings:{translit:"auto"}},o),GNOW,GDAY); return L.mergeProgress(p,p); };
// one device: its progress, what it remembers of the store, and a sync that applies the result the way the page will
const dev=(hub,p)=>{ const d={mem:{sha:{},body:{}},local:p,api:L.ghApi({owner:"someone",repo:"harf-progress",token:TOKEN},hub.fetch)};
  d.sync=async opts=>{ const r=await L.ghCycle(d.api,d.local,d.mem,Object.assign({now:GNOW,today:GDAY},opts)); if(r.merged){ d.local=L.mergeProgress(d.local,r.merged); d.mem=r.mem; } return r; }; return d; };

test("github cycle: the first sync writes card files then progress.json; a second with nothing new writes nothing",async()=>{
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3),"s2u001.0":pcard(GT+1,3)},custom:[{id:"cabc123xyz",ar:"قهوة",tr:"gahwa",en:"coffee"}]}));
  const r=await a.sync(); assert.equal(r.kind,"ok"); assert.deepEqual(hub.puts(),["cards_s1.json","cards_s2.json","progress.json"]);
  assert.deepEqual(Object.keys(hub.json("cards_s1.json")),["cards"]); assert.deepEqual(Object.keys(hub.json("cards_s1.json").cards),["u1.0"]);
  const meta=hub.json("progress.json"); assert.equal(meta.cards,undefined); assert.equal(meta.custom[0].ar,"قهوة");
  assert.deepEqual(meta.shards,{s1:hub.files.get("cards_s1.json").sha,s2:hub.files.get("cards_s2.json").sha});
  hub.log.length=0; const r2=await a.sync(); assert.equal(r2.kind,"ok"); assert.deepEqual(hub.puts(),[]); assert.deepEqual(hub.gets(),["progress.json"]);
  // every request: github only, the token in the header only, never cached
  for(const q of hub.log){ assert.ok(q.url.startsWith("https://api.github.com/")); assert.equal(q.headers.Authorization,"Bearer "+TOKEN); assert.ok(!q.url.includes(TOKEN)&&!q.body.includes(TOKEN)); assert.equal(q.cache,"no-store"); }
});
test("github cycle: two devices converge and then stop writing",async()=>{
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3),"u1.1":pcard(GT,1)}})), b=dev(hub,prog({updatedAt:GNOW-500,cards:{"u1.1":pcard(GT+50,2),"s3u001.0":pcard(GT,1)}}));
  await a.sync(); await b.sync(); await a.sync();
  assert.equal(a.local.cards["u1.1"][5],GT+50); assert.ok(a.local.cards["s3u001.0"]); assert.ok(b.local.cards["u1.0"]);
  hub.log.length=0; await b.sync(); await a.sync(); assert.deepEqual(hub.puts(),[]);
  // a fresh page load on b (nothing remembered) reads everything once and still writes nothing
  b.mem={sha:{},body:{}}; hub.log.length=0; await b.sync(); assert.deepEqual(hub.puts(),[]); assert.deepEqual(hub.gets().sort(),["cards_s1.json","cards_s3.json","progress.json"]);
});
test("github cycle: a refused write is re-read, merged and retried",async()=>{
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3)}})); await a.sync();
  a.local=L.mergeProgress(a.local,prog({updatedAt:GNOW,cards:{"u1.1":pcard(GT+9,1)}}));
  // another device saves between this one's read and its write
  let once=true; hub.before=async(method,p)=>{ if(once&&method==="PUT"&&p.endsWith("cards_s1.json")){ once=false; const d=hub.json("cards_s1.json"); d.cards["u1.2"]=pcard(GT+7,1); hub.set("cards_s1.json",d); } };
  const r=await a.sync(); assert.equal(r.kind,"ok"); assert.deepEqual(Object.keys(hub.json("cards_s1.json").cards).sort(),["u1.0","u1.1","u1.2"]); assert.ok(a.local.cards["u1.2"]);
});
test("github cycle: refused three times, it gives up and keeps local work",async()=>{
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3)}})); hub.status.PUT=409;
  const r=await a.sync(); assert.equal(r.kind,"conflict"); assert.equal(hub.puts().length,3); assert.ok(a.local.cards["u1.0"]);
});
test("github cycle: a card file that fails to load means nothing is noted as read, and the next sync still merges it",async()=>{
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3),"s2u001.0":pcard(GT,3)}})); await a.sync();
  const b=dev(hub,prog({updatedAt:GNOW-9000,cards:{"u1.5":pcard(GT,1)}}));
  hub.status["GET cards_s2.json"]=500; const r=await b.sync(); assert.equal(r.kind,"server"); assert.equal(r.merged,null); assert.deepEqual(b.mem,{sha:{},body:{}}); assert.equal(hub.puts().length,3);
  delete hub.status["GET cards_s2.json"]; const r2=await b.sync(); assert.equal(r2.kind,"ok"); assert.deepEqual(Object.keys(hub.json("cards_s1.json").cards).sort(),["u1.0","u1.5"]); assert.ok(b.local.cards["s2u001.0"]);
});
test("github cycle: refused token, no connection, unreadable file: nothing is written and nothing leaks",async()=>{
  const hub=fakeHub({"progress.json":"{not json"}); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3)}}));
  assert.equal((await a.sync()).kind,"bad"); assert.equal(hub.files.get("progress.json").text,"{not json"); hub.files.clear();
  const cfg={owner:"someone",repo:"harf-progress",token:TOKEN};
  const big=L.ghApi(cfg,async()=>({status:200,json:async()=>({sha:"x",size:2000000,encoding:"none",content:""})})); assert.equal((await big.get("progress.json")).kind,"bad");
  const page=L.ghApi(cfg,async()=>({status:200,json:async()=>{ throw new SyntaxError("<html>"); }})); assert.equal((await page.get("progress.json")).kind,"server"); assert.equal((await page.user()).kind,"server");
  hub.status["*"]=401; assert.equal((await a.sync()).kind,"auth"); hub.status["*"]=403; assert.equal((await a.sync()).kind,"auth"); hub.status={};
  hub.down=true; const r=await a.sync(); assert.equal(r.kind,"offline"); assert.ok(!JSON.stringify(r).includes(TOKEN)); assert.deepEqual(hub.puts(),[]); assert.ok(a.local.cards["u1.0"]);
});
test("github cycle: start over: the push replaces, and wins even from a page that has read nothing yet",async()=>{
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3),"s2u001.0":pcard(GT,3)},unitsDone:{u1:"2026-11-20"}})); await a.sync();
  const blank=prog({updatedAt:GNOW,resetAt:GNOW,resetDay:GDAY,streak:0,lastDay:""});
  a.local=blank; hub.log.length=0; const r=await a.sync({replace:true}); assert.equal(r.kind,"ok"); assert.deepEqual(hub.gets(),[]);
  assert.deepEqual(hub.json("cards_s1.json"),{cards:{}}); assert.deepEqual(hub.json("cards_s2.json"),{cards:{}}); assert.equal(hub.json("progress.json").resetAt,GNOW); assert.deepEqual(hub.json("progress.json").unitsDone,{});
  // again, from a page that never read the store (reset pressed offline, sent later)
  const hub2=fakeHub(); const c=dev(hub2,prog({cards:{"u1.0":pcard(GT,3)},unitsDone:{u1:"2026-11-20"}})); await c.sync();
  const d=dev(hub2,blank); const r2=await d.sync({replace:true}); assert.equal(r2.kind,"ok"); assert.deepEqual(hub2.json("cards_s1.json"),{cards:{}}); assert.equal(hub2.json("progress.json").resetAt,GNOW); assert.deepEqual(Object.keys(d.local.cards),[]);
  // and the device that hadn't heard of it drops its old work on its next sync
  await c.sync(); assert.deepEqual(Object.keys(c.local.cards),[]); assert.deepEqual(Object.keys(c.local.unitsDone),[]);
});
test("github cycle: a card file that exists but isn't listed is merged, never overwritten",async()=>{
  const hub=fakeHub({"cards_s1.json":{cards:{"u1.7":pcard(GT,2)}}}); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3)}}));
  const r=await a.sync(); assert.equal(r.kind,"ok"); assert.deepEqual(Object.keys(hub.json("cards_s1.json").cards).sort(),["u1.0","u1.7"]);
});
test("github client: keepalive only for bodies a browser will accept",async()=>{
  const hub=fakeHub(); const api=L.ghApi({owner:"someone",repo:"harf-progress",token:TOKEN},hub.fetch);
  await api.put("progress.json","{}",undefined,true); await api.put("cards_s1.json",JSON.stringify({x:"a".repeat(70000)}),undefined,true);
  assert.deepEqual(hub.log.map(q=>q.keepalive),[true,false]);
});
test("github cycle: a file of unknown shape is never replaced",async()=>{
  for(const [files,why] of [[{"progress.json":{updatedAt:1,shards:{s1:"zzz"}},"cards_s1.json":{cards:"x"}},"cards string"],[{"progress.json":{updatedAt:1,shards:{s1:"zzz"}},"cards_s1.json":{cards:[]}},"cards array"],[{"progress.json":{updatedAt:1,shards:"x"}},"shards string"],[{"progress.json":{updatedAt:1,shards:[]}},"shards array"]]){
    const hub=fakeHub(files); const before=[...hub.files].map(([p,f])=>p+f.text+f.sha).join("|"); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3)}}));
    const r=await a.sync(); assert.equal(r.kind,"bad",why); assert.deepEqual(hub.puts(),[],why); assert.equal(r.merged,null,why); assert.equal([...hub.files].map(([p,f])=>p+f.text+f.sha).join("|"),before,why); }
});
test("github cycle: a write refused part-way keeps what was written and finishes the rest next time",async()=>{
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3),"s2u001.0":pcard(GT,3)}}));
  const localBefore=JSON.stringify(a.local); hub.status["PUT cards_s2.json"]=500;
  const r=await L.ghCycle(a.api,a.local,a.mem,{now:GNOW,today:GDAY}); assert.equal(r.kind,"server"); assert.equal(JSON.stringify(a.local),localBefore);
  assert.equal(hub.puts().filter(n=>n==="cards_s1.json").length,1); assert.deepEqual([...r.wrote],["cards_s1.json"]);
  assert.equal(r.mem.sha["cards_s1.json"],hub.files.get("cards_s1.json").sha); assert.equal(r.mem.sha["cards_s2.json"],undefined);
  a.local=r.merged; a.mem=r.mem; delete hub.status["PUT cards_s2.json"]; hub.log.length=0;
  const r2=await a.sync(); assert.equal(r2.kind,"ok"); assert.deepEqual(hub.puts(),["cards_s2.json","progress.json"]);
});
test("github client: results never carry the token, and fetch never follows a redirect",async()=>{
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3)}}));
  for(const st of [401,500,409]){ hub.status["*"]=st; const r=await a.sync(); assert.ok(!JSON.stringify(r).includes(TOKEN)); assert.ok(["auth","server","conflict"].includes(r.kind)); } hub.status={};
  hub.files.clear(); hub.set("progress.json","{not json"); const r=await a.sync(); assert.equal(r.kind,"bad"); assert.ok(!JSON.stringify(r).includes(TOKEN));
  for(const q of hub.log) assert.equal(q.redirect,"manual");
  assert.ok(hub.log.length>0);
});

// ===== the offline app syncs through github =====
EXPOSE+=",ghSync,ghForget,ghSave,savedMsg,gh:()=>GH";
EXPOSE+=",ghConnect,ghPanel,startOver";
const KEY="harf-gulf-v1", CFG=JSON.stringify({owner:"someone",repo:"harf-progress",token:TOKEN});
// a store that already holds another device's progress
function hubWith(p){ const hub=fakeHub(); const {meta,shards}=L.splitProgress(p); const st={};
  for(const n of L.SHARDS) if(Object.keys(shards[n]).length){ hub.set("cards_"+n+".json",{cards:shards[n]}); st[n]=hub.files.get("cards_"+n+".json").sha; }
  hub.set("progress.json",Object.assign({},meta,{shards:st})); return hub; }
// progress as another device running this app would have saved it (every field present)
const saved=o=>{ const d=loadUi(); d.setS(L.cleanSaved(o,now,"2026-11-14")); return d.serialize(); };
const study=(t,id="u1.9")=>{ const p=t.serialize(); p.cards[id]=pcard(Math.floor(Date.now()/60000),2); t.setS(p); t.save(); };

async function skewedEdits(offset){
  const hub=fakeHub(), base=Date.UTC(2026,10,25,12), initial=saved({updatedAt:base-2*DAY,settings:{retention:0.9},cards:{"u1.0":pcard(Math.floor((base-3*DAY)/60000),2)}});
  const a=loadUi({pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}}), b=loadUi({pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}});
  for(const t of [a,b]){ t.setS(initial); vm.runInContext("globalThis.__now=0; Date.now=()=>globalThis.__now",t.env); }
  a.env.__now=base+offset; b.env.__now=base;
  const edit=(t,retention,g)=>{ t.S().settings.retention=retention; vm.runInContext(`S.cards["u1.0"]=gradedCard("u1.0",S.cards["u1.0"],${g},Date.now()); save()`,t.env); };
  edit(a,0.85,1); await a.ghSync("manual"); await b.ghSync("manual");
  const seen=b.serialize(); assert.equal(seen.settings.retention,0.85); assert.deepEqual([...seen.cards["u1.0"]],[...a.serialize().cards["u1.0"]]);
  edit(b,0.95,0); const newer=b.serialize(); assert.ok(newer.updatedAt>seen.updatedAt); assert.ok(newer.cards["u1.0"][5]>seen.cards["u1.0"][5]);
  assert.equal(L.dueAt(L.unpackCard(newer.cards["u1.0"])),L.schedule(L.unpackCard(seen.cards["u1.0"]),0,base,0.95).d,"Forgot keeps its real-time return step");
  await b.ghSync("manual"); await a.ghSync("manual"); await b.ghSync("manual");
  for(const t of [a,b]){ const p=t.serialize(); assert.equal(p.settings.retention,0.95); assert.deepEqual([...p.cards["u1.0"]],[...newer.cards["u1.0"]]); }
  assert.equal(hub.json("progress.json").settings.retention,0.95);
  assert.deepEqual(hub.json("cards_s1.json").cards["u1.0"],[...newer.cards["u1.0"]]);
}
test("clock skew: a fast device's setting and grade yield to later edits on the other device",async()=>skewedEdits(DAY));
test("clock skew: a slow device's setting and grade yield to later edits on the other device",async()=>skewedEdits(-DAY));
test("clock skew: an idle device keeps its old setting stamp until its first merge",async()=>{
  const base=Date.UTC(2026,10,25,12), hub=hubWith(saved({updatedAt:base+1000,settings:{retention:0.95},cards:{}}));
  const idle=loadUi({pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}}); idle.setS(saved({updatedAt:base-DAY,settings:{retention:0.85},cards:{}}));
  vm.runInContext("Date.now=()=>globalThis.__now; globalThis.__now=0",idle.env); idle.env.__now=base+DAY;
  const before=idle.serialize().updatedAt; assert.equal(before,base-DAY); await idle.ghSync("manual");
  assert.equal(idle.S().settings.retention,0.95); assert.equal(idle.S().updatedAt,base+1000); assert.equal(hub.json("progress.json").settings.retention,0.95);
});

test("offline app: on open the remote copy is merged before daily cards are added, and a second sync sends nothing",async()=>{
  const hub=hubWith(saved({updatedAt:5,lastDay:"2026-03-01",streak:4,cards:{"u1.0":pcard(100,3),"m.0":pcard(200,5)}}));
  const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}});
  assert.ok(t.calls.includes("show"),"the first screen never waits for the network"); assert.deepEqual(t.fed(),[]);
  await tick(); assert.ok(t.S().cards["u1.0"]&&t.S().cards["m.0"]); assert.equal(t.S().streak,4); assert.deepEqual(t.fed(),["msa","sentences"]);
  assert.equal(t.savedMsg(),"Synced just now"); assert.equal(JSON.parse(t.store.get(KEY+"-ghs")).waiting,false);
  hub.log.length=0; await t.ghSync("manual"); assert.deepEqual(hub.puts(),[]); assert.deepEqual(hub.gets(),["progress.json"]);
});
test("offline app: saves while studying share one timer; going to the background sends at once, with keepalive",async()=>{
  const hub=fakeHub(); const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}}); await tick(); hub.log.length=0;
  study(t); t.save(); t.save();
  const pend=[...t.timers.values()]; assert.equal(pend.length,1); assert.ok(pend[0].ms>55000&&pend[0].ms<=60000,`waits ${pend[0].ms} ms`); assert.equal(hub.log.length,0);
  t.env.document.visibilityState="hidden"; t.on.visibilitychange(); await tick();
  assert.ok(hub.puts().includes("cards_s1.json")); assert.ok(hub.log.every(q=>q.keepalive)); assert.equal(t.timers.size,0);
  hub.log.length=0; t.on.pagehide(); await tick(); assert.equal(hub.log.length,0,"nothing new, nothing sent");
  // the timer path: one cycle when it fires
  t.env.document.visibilityState="visible"; study(t,"u1.8"); assert.equal(t.timers.size,1); t.runTimers(); await tick(); assert.deepEqual(hub.puts(),["cards_s1.json","progress.json"]);
});
test("offline app: no connection is not an error, and the waiting state survives a reload",async()=>{
  const hub=fakeHub(); const store=new Map([[KEY+"-gh",CFG]]); let n=0;
  const t=loadUi({boot:true,pwa:true,online:false,store,fetch:()=>{ n++; return Promise.reject(new Error("x")); }});
  assert.deepEqual(t.fed(),["msa","sentences"]); assert.equal(n,0); assert.equal(t.savedMsg(),"Offline, will sync later"); assert.equal(t.note.hidden,true);
  assert.equal(JSON.parse(store.get(KEY+"-ghs")).waiting,true);
  assert.equal(loadUi({pwa:true,online:false,store}).savedMsg(),"Offline, will sync later");
  // a request that fails while the browser says it's online is the same state
  hub.down=true; const t3=loadUi({boot:true,pwa:true,store,fetch:hub.fetch}); await tick(); assert.equal(t3.savedMsg(),"Offline, will sync later"); assert.equal(t3.note.hidden,true); assert.deepEqual(t3.fed(),["msa","sentences"]);
  hub.down=false; t3.on.online(); await tick(); assert.equal(t3.savedMsg(),"Synced just now"); assert.ok(hub.files.has("progress.json"));
});
test("offline app: a refused token stops automatic sync, keeps progress, says so, and the token is never shown or saved elsewhere",async()=>{
  const hub=fakeHub(); const store=new Map([[KEY+"-gh",CFG]]); const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store}); await tick();
  study(t); hub.status["*"]=401; await t.ghSync("manual");
  assert.equal(t.savedMsg(),"Sync problem: the token was refused"); assert.equal(t.note.hidden,false); assert.equal(t.note.textContent,"Sync problem: the token was refused. Open Progress, Sync and paste a new token.");
  assert.ok(t.S().cards["u1.9"]); assert.ok(JSON.parse(store.get(KEY)).cards["u1.9"]);
  hub.log.length=0; t.save(); t.runTimers(); t.on.online(); t.on.visibilitychange(); await tick(); assert.equal(hub.log.length,0,"no automatic retries");
  for(const text of [t.note.textContent,store.get(KEY),store.get(KEY+"-ghs"),JSON.stringify(t.serialize())]) assert.ok(!text.includes(TOKEN));
  hub.status={}; await t.ghSync("manual"); assert.equal(t.savedMsg(),"Synced just now"); assert.equal(t.note.hidden,true); assert.ok(hub.json("cards_s1.json").cards["u1.9"]);
  for(const f of hub.files.values()) assert.ok(!f.text.includes(TOKEN));
});
test("claude.ai build: never talks to github, even with a stored token",async()=>{
  const db=fakeDb(); let n=0; const t=loadUi({boot:true,claude:claudeWith(db),saved:{[KEY+"-gh"]:CFG},fetch:()=>{ n++; return Promise.reject(new Error("x")); }}); await tick();
  assert.equal(t.gh(),null); t.save(); t.runTimers(); t.on.online(); t.on.visibilitychange(); t.on.pagehide(); await tick();
  assert.equal(n,0); assert.ok(db.m.has(P+"progress")); assert.equal(t.savedMsg(),"Saved to your account");
});
test("offline app: a connection that never answers is given up on, so nothing waits on it for good",async()=>{
  let aborted=0; const hang=(u,o)=>new Promise((_,rej)=>o.signal.addEventListener("abort",()=>{ aborted++; rej(new Error("aborted")); }));
  const t=loadUi({boot:true,pwa:true,fetch:hang,saved:{[KEY+"-gh"]:CFG}}); await tick(); assert.ok(t.calls.includes("show")); assert.deepEqual(t.fed(),[]);
  assert.deepEqual([...t.timers.values()].map(x=>x.ms),[30000]); t.runTimers(); await tick();
  assert.equal(aborted,1); assert.deepEqual(t.fed(),["msa","sentences"]); assert.equal(t.savedMsg(),"Offline, will sync later");
});
test("offline app: disconnecting in another tab stops this one",async()=>{
  const hub=fakeHub(); const store=new Map([[KEY+"-gh",CFG]]); const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store}); await tick();
  store.delete(KEY+"-gh"); store.delete(KEY+"-ghs"); t.on.storage({key:KEY+"-gh",newValue:null}); assert.equal(t.gh(),null); assert.equal(t.savedMsg(),"This browser only");
  hub.log.length=0; study(t); t.runTimers(); t.on.online(); await tick(); assert.equal(hub.log.length,0);
});
test("offline app: saving the connection trims the token, and refuses one that would make every request throw",()=>{
  const store=new Map(); const t=loadUi({pwa:true,store});
  assert.deepEqual({...t.ghSave({owner:"someone",repo:"harf-progress",token:"  "+TOKEN+"\n"})},{ok:true}); assert.deepEqual(JSON.parse(store.get(KEY+"-gh")),{owner:"someone",repo:"harf-progress",token:TOKEN}); assert.equal(t.gh().token,TOKEN);
  t.ghForget(); assert.ok(!store.has(KEY+"-gh"));
  for(const bad of ["","   ","git hub_pat","tok\nen","tok\ten","tokén","tok\u0000en","تو كن","tok​en"]){
    assert.deepEqual({...t.ghSave({owner:"someone",repo:"harf-progress",token:bad})},{ok:false,kind:"auth",why:"the token was refused"},JSON.stringify(bad)); assert.ok(!store.has(KEY+"-gh"),"nothing stored"); assert.equal(t.gh(),null); }
});

// ===== fix round 1 =====
test("built app: the installed-app flag is set before the app script reads it, so a stored connection is picked up on load",async()=>{
  const sc=builtScripts(), flag=sc.findIndex(x=>/window\.HARF_PWA\s*=\s*true/.test(x)), app=sc.findIndex(x=>x.includes("// ===== state ====="));
  assert.ok(flag>=0&&flag<app,`flag script ${flag}, app script ${app}`);
  const hub=fakeHub(); const t=loadUi({built:true,boot:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}});
  assert.ok(t.gh(),"the saved connection is loaded"); await tick(); assert.ok(hub.log.length>0,"the open sync made its first request");
});
test("offline app: a server that sends headers and then stalls the body is given up on too",async()=>{
  let n=0; const stall=async()=>{ n++; return {status:200,ok:true,json:()=>new Promise(()=>{})}; };
  const t=loadUi({boot:true,pwa:true,fetch:stall,saved:{[KEY+"-gh"]:CFG}}); await tick(); assert.deepEqual(t.fed(),[]);
  assert.deepEqual([...t.timers.values()].map(x=>x.ms),[30000],"the timeout is still running while the body is read"); t.runTimers(); await tick();
  assert.deepEqual(t.fed(),["msa","sentences"]); assert.equal(t.savedMsg(),"Offline, will sync later");
  const before=n, again=t.ghSync("manual"); await tick(); assert.equal(n,before+1,"a later trigger starts a new cycle"); t.runTimers(); assert.equal(await again,"offline");
});
function heldCycle(t,first){ const calls=[]; const orig=t.env.ghCycle; let go; t.env.ghCycle=(api,l,m,o)=>{ calls.push(o); return calls.length===1?new Promise(r=>{ go=()=>r(first||orig(api,l,m,o)); }):orig(api,l,m,o); }; return {calls,release:()=>go()}; }
test("offline app: a start-over queued behind a running cycle is not lost to a later automatic trigger",async()=>{
  const hub=fakeHub(); const t=loadUi({pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}}); const h=heldCycle(t);
  const p=t.ghSync("open"); t.ghSync("manual",{replace:true}); t.ghSync("online"); t.ghSync("show"); await tick(); h.release(); await p; await tick();
  assert.equal(h.calls.length,2); assert.equal(h.calls[1].replace,true);
});
test("offline app: a refused token during a cycle stops what was queued behind it, unless it was queued by hand",async()=>{
  const hub=fakeHub(); const t=loadUi({pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}}); const h=heldCycle(t,{kind:"auth",merged:null,mem:{sha:{},body:{}}});
  const p=t.ghSync("open"); t.ghSync("online"); t.ghSync("show"); await tick(); h.release(); await p; await tick();
  assert.equal(h.calls.length,1); assert.equal(hub.log.length,0); assert.equal(t.savedMsg(),"Sync problem: the token was refused");
  const t2=loadUi({pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}}); const h2=heldCycle(t2,{kind:"auth",merged:null,mem:{sha:{},body:{}}});
  const p2=t2.ghSync("open"); t2.ghSync("online"); t2.ghSync("manual"); await tick(); h2.release(); await p2; await tick(); assert.equal(h2.calls.length,2);
});
test("offline app: saving the connection refuses an empty owner or repo",()=>{
  const store=new Map(); const t=loadUi({pwa:true,store});
  for(const c of [{owner:"",repo:"harf-progress"},{owner:"  ",repo:"harf-progress"},{owner:"someone",repo:""},{owner:"someone",repo:" \n"},{owner:"someone"},{repo:"harf-progress"}]){
    assert.deepEqual({...t.ghSave(Object.assign({token:TOKEN},c))},{ok:false,kind:"repo",why:"the progress repo was not found"},JSON.stringify(c)); assert.ok(!store.has(KEY+"-gh")); assert.equal(t.gh(),null); }
  assert.deepEqual({...t.ghSave({owner:" someone ",repo:" harf-progress ",token:TOKEN})},{ok:true}); assert.deepEqual(JSON.parse(store.get(KEY+"-gh")),{owner:"someone",repo:"harf-progress",token:TOKEN});
});

test("connect: the owner comes from /user, the token is kept only under its own key, and a bad token or repo is not kept",async()=>{
  const hub=fakeHub(); hub.login="a-learner"; const store=new Map(); const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store}); await tick();
  assert.equal(t.savedMsg(),"This browser only");
  assert.equal(await t.ghConnect("  "+TOKEN+"\n",""),"ok");
  assert.deepEqual(JSON.parse(store.get(KEY+"-gh")),{owner:"a-learner",repo:"harf-progress",token:TOKEN}); assert.ok(hub.files.has("progress.json")); assert.equal(t.savedMsg(),"Synced just now");
  for(const [k,v] of store) if(k!==KEY+"-gh") assert.ok(!v.includes(TOKEN),k);
  for(const f of hub.files.values()) assert.ok(!f.text.includes(TOKEN));
  for(const q of hub.log){ assert.ok(q.url.startsWith("https://api.github.com/")); assert.ok(!q.url.includes(TOKEN)&&!q.body.includes(TOKEN)); }
  t.ghForget(); assert.ok(!store.has(KEY+"-gh")&&!store.has(KEY+"-ghs")); assert.equal(t.gh(),null);
  hub.log.length=0; assert.equal(await t.ghConnect("","harf-progress"),"auth"); assert.equal(await t.ghConnect(TOKEN,"a-learner/harf-progress"),"repo"); assert.equal(await t.ghConnect("tok\u00e9n","harf-progress"),"auth"); assert.equal(hub.log.length,0);
  hub.status["GET user"]=401; assert.equal(await t.ghConnect(TOKEN,"harf-progress"),"auth"); assert.ok(!store.has(KEY+"-gh")); hub.status={};
  // the repo isn't there, or the token can't reach it: found out on the first write, and not kept
  assert.equal(await t.ghConnect(TOKEN,"other-repo"),"repo"); assert.ok(!store.has(KEY+"-gh")); assert.equal(t.note.hidden,true);
  t.env.navigator.onLine=false; assert.equal(await t.ghConnect(TOKEN,"harf-progress"),"offline"); assert.ok(!store.has(KEY+"-gh"));
  // not the offline app: nothing happens
  const c=loadUi({boot:true,claude:claudeWith(fakeDb()),fetch:hub.fetch}); await tick(); hub.log.length=0; assert.equal(await c.ghConnect(TOKEN,"harf-progress"),"no"); assert.equal(hub.log.length,0);
});
test("connect: a device started over before it was connected asks first, and can keep what the others have",async()=>{
  const DAYS=n=>new Date(Date.now()-n*864e5).toISOString().slice(0,10), min=Math.floor(Date.now()/60000);
  const pc=()=>saved({updatedAt:Date.now()-864e5,cards:{"u1.0":pcard(min-3000,3),"u1.1":pcard(min-3000,3),"u2.0":pcard(min-3000,3)},unitsDone:{sounds:Date.now()-9*864e5,u1:Date.now()-8*864e5},streak:5,lastDay:DAYS(2)});
  const setUp=async()=>{ const hub=hubWith(pc()), store=new Map(), t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store,dom:true}); await tick(); t.env.renderMe=()=>{}; t.startOver(); return {hub,store,t,before:JSON.stringify([...hub.files])}; };
  for(const answer of ["keep","erase",null]){
    const {hub,store,t,before}=await setUp(); assert.equal(await t.ghConnect(TOKEN,""),"ask"); assert.ok(!store.has(KEY+"-gh"),"not connected yet"); assert.equal(hub.puts().length,0); assert.equal(JSON.stringify([...hub.files]),before);
    const sec=t.env.rootEl; sec.innerHTML=""; sec.children.length=0; t.ghPanel(sec); const say=walk(sec).find(n=>/notice/.test(n.className)); assert.match(txt(say),/3 cards and 2 finished lessons/); assert.ok(!txt(sec).includes(TOKEN));
    if(!answer){ assert.ok(byText(sec,"Don't connect")); continue; }
    press(byText(sec,answer==="keep"?"Keep everything":"Carry the reset over")); for(let i=0;i<9;i++) await tick(9); assert.ok(store.has(KEY+"-gh"));
    const there=[...hub.files.keys()].filter(k=>/^cards/.test(k)).flatMap(k=>Object.keys(hub.json(k).cards)).sort(), here=Object.keys(t.serialize().cards).sort();
    assert.deepEqual(there,answer==="keep"?["u1.0","u1.1","u2.0"]:[]); assert.deepEqual(here,there); assert.equal(!!hub.json("progress.json").unitsDone.u1,answer==="keep"); const M=hub.json("progress.json"); assert.equal(M.resetAt>0,answer!=="keep"); assert.equal(M.resetOff>0,answer==="keep"); assert.equal(t.serialize().resetOff,M.resetOff);
  }
  // nothing there to lose, or nothing from before the reset: no question
  { const hub=fakeHub(), t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store:new Map()}); await tick(); t.env.renderMe=()=>{}; t.startOver(); assert.equal(await t.ghConnect(TOKEN,""),"ok"); }
  { const hub=hubWith(pc()), t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store:new Map()}); await tick(); assert.equal(await t.ghConnect(TOKEN,""),"ok"); assert.equal(Object.keys(t.serialize().cards).length,3); }
  { const hub=hubWith(pc()), t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store:new Map()}); await tick(); t.env.renderMe=()=>{}; t.startOver(); hub.open=true; assert.equal(await t.ghConnect(TOKEN,""),"public"); hub.open=false; hub.status.GET=500; assert.notEqual(await t.ghConnect(TOKEN,""),"ok"); assert.equal(hub.puts().length,0); }
});
test("connect: another open tab holding the same start over keeps everything too, once the first tab was told to",async()=>{
  const store=new Map(), t=loadUi({boot:true,pwa:true,store}), wipe=x=>{ x.env.renderMe=()=>{}; x.startOver(); }; await tick(); wipe(t); const other=loadUi({boot:true,pwa:true,store}); await tick();
  const R=other.serialize().resetAt, min=Math.floor(Date.now()/60000); assert.ok(R>0);
  const told=off=>JSON.stringify(({updatedAt:Date.now(),...(off?{resetOff:R}:{resetAt:R,resetDay:other.serialize().resetDay}),cards:{"u1.0":pcard(min-3000,3)}}));
  other.on.storage({key:KEY,newValue:told(false)}); assert.deepEqual(Object.keys(other.serialize().cards),[],"without that answer the reset still counts");
  other.on.storage({key:KEY,newValue:told(true)}); assert.deepEqual(Object.keys(other.serialize().cards),["u1.0"]); assert.equal(other.serialize().resetOff,R);
});
// two devices that were both used before they first met, one of them reset: whichever way round they connect, nothing is lost without asking
const DAYSAGO=n=>new Date(Date.now()-n*864e5).toISOString().slice(0,10), NOWMIN=()=>Math.floor(Date.now()/60000);
const grown=(ago,s=40)=>[s,5,9,NOWMIN()-ago+s*1440,0,NOWMIN()-ago,-1,s];
const resetDev=(d,more={})=>({cards:{},unitsDone:{},resetAt:Date.now()-d*864e5,resetDay:DAYSAGO(d),updatedAt:Date.now()-d*864e5,...more});
const usedDev=(more={})=>({updatedAt:Date.now()-36e5,cards:{"u1.0":grown(2000),"u1.1":grown(1500)},unitsDone:{sounds:DAYSAGO(28),u1:DAYSAGO(27)},seen:{lettersOk:1,earOk:1},streak:20,lastDay:DAYSAGO(1),stageOpen:{2:Date.now()-5*864e5},...more});
const device=async(hub,p)=>{ const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store:new Map(p?[[KEY,JSON.stringify(p)]]:[]),dom:true}); await tick(); t.env.renderMe=()=>{}; return t; };
const settle=async()=>{ for(let i=0;i<9;i++) await tick(9); };
const replyTo=async(t,label)=>{ const sec=t.env.rootEl; sec.children.length=0; t.ghPanel(sec); const b=byText(sec,label); assert.ok(b,label); press(b); await settle(); };
const copy=t=>JSON.parse(JSON.stringify(t.serialize()));
const asked=t=>{ const sec=t.env.rootEl; sec.children.length=0; t.ghPanel(sec); return txt(walk(sec).find(n=>/notice/.test(n.className))); };
test("connect: a used device asks before a reset made elsewhere takes its progress",async()=>{
  for(const label of ["Keep everything","Carry the reset over"]){
    const hub=fakeHub(), pc=await device(hub,resetDev(3)), ph=await device(hub,usedDev()), before=copy(ph);
    assert.equal(await pc.ghConnect(TOKEN,""),"ok","an empty store has nothing to lose"); await settle();
    const puts=hub.puts().length; assert.equal(await ph.ghConnect(TOKEN,""),"ask"); assert.equal(hub.puts().length,puts); assert.deepEqual(copy(ph).cards,before.cards); assert.match(asked(ph),/reset on another device while this one/);
    await replyTo(ph,label); await pc.ghSync("manual"); await settle(); await ph.ghSync("manual"); await settle();
    for(const s of [copy(ph),copy(pc)]){
      if(label==="Keep everything"){ assert.deepEqual(s.cards,before.cards); assert.deepEqual(Object.keys(s.unitsDone).sort(),["sounds","u1"]); assert.equal(s.streak,20); assert.deepEqual(Object.keys(s.stageOpen),["2"]); assert.equal(s.seen.earOk,1); }
      else { assert.deepEqual(s.unitsDone,{}); assert.ok(s.streak<20); for(const c of Object.values(s.cards)) assert.ok(c[0]<4,"back to the start"); }
    }
  }
});
test("connect: a reset that would only send cards back to the start asks too",async()=>{
  const hub=fakeHub(), pc=await device(hub,resetDev(30)), ph=await device(hub,usedDev()), before=copy(ph);
  assert.equal(await ph.ghConnect(TOKEN,""),"ok"); await settle(); assert.equal(await pc.ghConnect(TOKEN,""),"ask"); assert.match(asked(pc),/reset on this device while it wasn't connected/); assert.match(asked(pc),/2 cards back/);
  await replyTo(pc,"Keep everything"); await ph.ghSync("manual"); await settle(); assert.deepEqual(copy(ph).cards,before.cards); assert.deepEqual(copy(pc).cards,before.cards); assert.deepEqual(copy(ph).stageOpen,before.stageOpen);
});
test("connect: keeping everything also keeps what this device learnt since an earlier reset, and a later reset still clears it all",async()=>{
  const hub=fakeHub(), ph=await device(hub,usedDev({resetAt:Date.now()-40*864e5,resetDay:DAYSAGO(40)})); assert.equal(await ph.ghConnect(TOKEN,""),"ok"); await settle();
  const pc=await device(hub,resetDev(10,{updatedAt:Date.now()-6e5,cards:{"u3.0":grown(1000,12)},unitsDone:{u3:DAYSAGO(8)}})), own=copy(pc).cards["u3.0"], there=copy(ph).cards;
  assert.equal(await pc.ghConnect(TOKEN,""),"ask"); await replyTo(pc,"Keep everything"); await ph.ghSync("manual"); await settle();
  for(const t of [pc,ph]) assert.deepEqual(copy(t).cards,{...there,"u3.0":own});
  ph.startOver(); await settle(); await ph.ghSync("manual"); await settle(); await pc.ghSync("manual"); await settle();
  for(const t of [pc,ph]){ assert.deepEqual(copy(t).cards,{}); assert.ok(!t.serialize().resetOff); } assert.ok(!hub.json("progress.json").resetOff);
});
test("connect: a newer reset that arrives while the question is open is a new question, and a new device is never asked",async()=>{
  const hub=fakeHub(), pc=await device(hub,resetDev(3)), ph=await device(hub,usedDev()); await pc.ghConnect(TOKEN,""); await settle(); assert.equal(await ph.ghConnect(TOKEN,""),"ask");
  pc.startOver(); await settle(); await pc.ghSync("manual"); await settle(); assert.equal(await ph.ghConnect(TOKEN,"","erase"),"ask"); assert.equal(Object.keys(copy(ph).cards).length,2);
  const fresh=await device(hub,null); assert.equal(await fresh.ghConnect(TOKEN,""),"ok");
});
test("connect: keeping everything sends no reset marker, so a device still on an older version loses nothing",async()=>{
  const hub=fakeHub(), ph=await device(hub,usedDev()); await ph.ghConnect(TOKEN,""); await settle();
  const pc=await device(hub,resetDev(2)); assert.equal(await pc.ghConnect(TOKEN,""),"ask"); await replyTo(pc,"Keep everything");
  const m=hub.json("progress.json"); assert.ok(!m.resetAt); assert.ok(m.resetOff>0);
  // with an earlier reset both had heard of or not, the marker that stays is that earlier one
  const R0=Date.now()-40*864e5, hub2=fakeHub(), ph2=await device(hub2,usedDev({resetAt:R0,resetDay:DAYSAGO(40)})); await ph2.ghConnect(TOKEN,""); await settle();
  const pc2=await device(hub2,resetDev(2)); assert.equal(await pc2.ghConnect(TOKEN,""),"ask"); await replyTo(pc2,"Keep everything"); assert.equal(hub2.json("progress.json").resetAt,R0);
});
test("account sync: a card group another device wrote over at the same moment gets this device's cards back, and nothing is rewritten without need",async()=>{
  const db=fakeDb(), open=async p=>{ const t=loadUi({boot:true,built:true,claude:claudeWith(db),saved:p?{[KEY]:JSON.stringify(p)}:{}}); await settle(); return t; };
  const ph=await open(usedDev()); await ph.pushRemote(); await settle(); const has=t=>Object.keys(t.serialize().cards).sort().join();
  // the laptop has read the account and its write is on its way while the phone grades a card and saves
  const slow=[], real=db.doc, late={doc:p=>{ const d=real(p); return {...d,set:async v=>{ const c=JSON.parse(JSON.stringify(v)); await new Promise(r=>slow.push(r)); return d.set(c); }}; }};
  const lp=loadUi({boot:true,built:true,claude:claudeWith(late),saved:{}}); await settle(); assert.ok(slow.length);
  const s=copy(ph); s.cards["u1.5"]=grown(1,9); s.updatedAt=Date.now(); ph.setS(s); ph.save(); await ph.pushRemote(); await settle();
  for(let i=0;i<20;i++){ slow.splice(0).forEach(r=>r()); await tick(); } late.doc=real;
  for(let i=0;i<2;i++){ await ph.pushRemote(); await settle(); await lp.pushRemote(); await settle(); }
  assert.match(has(ph),/u1\.5/); assert.match(has(lp),/u1\.5/); assert.match(has(await open(null)),/u1\.5/);
  await ph.pushRemote(); await lp.pushRemote(); const at=JSON.stringify({...ph.stamps()}); for(let i=0;i<3;i++){ await ph.pushRemote(); await lp.pushRemote(); } assert.equal(JSON.stringify({...ph.stamps()}),at,"two devices that agree don't keep rewriting");
});
test("start over after keeping everything is always a new reset, even when the one called off came from a clock ahead",()=>{
  const t=loadUi({boot:true}), off=Date.now()+36e5; t.env.renderMe=()=>{}; t.setS({...copy(t),resetOff:off}); t.startOver(); const s=t.serialize(); assert.ok(s.resetAt>off); assert.ok(!s.resetOff); assert.ok(s.resetCut<=Date.now());
  const n=Date.now(), out=L.mergeProgress(s,usedDev({resetOff:off}),n); assert.deepEqual(Object.keys(out.cards),[]); assert.equal(out.resetAt,s.resetAt); assert.ok(!out.resetOff);
});
test("merge: a reset that was called off removes nothing whichever copy still carries it; one made later does",()=>{
  const n=Date.now(), R=n-3*864e5, day=DAYSAGO(3), kept=usedDev({resetOff:R}), wiped={cards:{},unitsDone:{},resetAt:R,resetDay:day,updatedAt:n-1000};
  for(const [a,b] of [[kept,wiped],[wiped,kept]]){ const m=L.mergeProgress(a,b,n); assert.equal(JSON.stringify(m.cards),JSON.stringify(kept.cards)); assert.equal(m.resetAt||0,0); assert.equal(m.resetOff,R); }
  const later={...wiped,resetAt:n-864e5,resetDay:DAYSAGO(1)}; for(const [a,b] of [[kept,later],[later,kept]]){ const m=L.mergeProgress(a,b,n); assert.equal(m.resetAt,n-864e5); assert.ok(!m.resetOff); assert.equal(Object.keys(m.unitsDone).length,0); }
  assert.equal(L.cleanSaved({cards:{},resetAt:R,resetOff:R},n).resetOff,undefined); assert.equal(L.cleanSaved({cards:{},resetOff:n+9*864e5},n).resetOff,undefined); assert.equal(L.cleanSaved({cards:{},resetOff:R},n).resetOff,R);
});
test("connect: a used device that can't check for a reset does not sync unchecked",async()=>{
  const hub=fakeHub(), pc=await device(hub,resetDev(3)), ph=await device(hub,usedDev()); await pc.ghConnect(TOKEN,""); await settle();
  hub.status["GET progress.json"]=500; assert.equal(await ph.ghConnect(TOKEN,""),"server"); assert.equal(ph.gh(),null); assert.equal(Object.keys(copy(ph).cards).length,2);
});
test("connect: a browser that won't store the token is told so, and nothing is kept",async()=>{
  const hub=fakeHub(); const t=loadUi({boot:true,pwa:true,fetch:hub.fetch}); await tick();
  t.env.localStorage.setItem=()=>{ throw new Error("full"); };
  assert.equal(await t.ghConnect(TOKEN,"harf-progress"),"store"); assert.equal(t.gh(),null); assert.equal(hub.files.size,0);
});
test("sync panel: a password field outside any form, one place that names github, and a backup that is still progress only",()=>{
  const panel=html.slice(html.indexOf("function ghPanel("),html.indexOf("// ===== items index =====")); assert.ok(panel.length>500);
  assert.ok(!/<form\b/i.test(html)&&!/el\("form"/.test(panel)); // the csp has form-action 'none'; the chat box has its own form, the panel has none
    assert.match(html,/select,input\[type=text\],input\[type=password\],textarea\{/);
  assert.ok(!/console\./.test(html)); assert.equal(html.split("api.github.com").length-1,1);
  assert.match(html,/state:serialize\(\),gen:S\.gen\}/);
  for(const s of ["Not set up","Synced just now","Offline, will sync later","Sync problem: ","Connecting…","Disconnect","Sync now"]) assert.ok(html.includes(s),s);
});

test("sync panel: the input hints are real attributes on the built inputs, not properties",()=>{
  const t=loadUi({pwa:true,dom:true}); const sec=t.env.rootEl; t.ghPanel(sec);
  for(const id of ["gh-token","gh-repo"]){ const i=findId(sec,id); assert.ok(i,id); assert.equal(i.attrs.autocomplete,"off"); assert.equal(i.attrs.autocapitalize,"off"); assert.equal(i.attrs.autocorrect,"off"); assert.equal(i.attrs.spellcheck,"false"); }
  assert.equal(findId(sec,"gh-token").type,"password"); assert.equal(findId(sec,"gh-repo").value,"harf-progress");
  const tags=n=>[n.tag,...(n.children||[]).flatMap(c=>c&&c.tag?tags(c):[])]; assert.ok(!tags(sec).includes("form"),"the page forbids form submission, so the panel has no form");
});
test("disconnect stops the cycle that is running: nothing more goes out with the old token, and a reconnect syncs on its own",async()=>{
  const OLD="github_pat_OLDTOKEN9999"; const hub=fakeHub(); let first=true, release; const gate=new Promise(r=>{ release=r; });
  hub.before=async(m,p)=>{ if(first&&m==="GET"&&p.includes("/contents/")){ first=false; await gate; } };
  const store=new Map([[KEY+"-gh",JSON.stringify({owner:"someone",repo:"harf-progress",token:OLD})]]);
  const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store}); await tick();
  const oldReqs=()=>hub.log.filter(q=>q.headers.Authorization==="Bearer "+OLD).length; assert.equal(oldReqs(),1);
  t.ghForget(); assert.equal(await Promise.race([t.ghConnect(TOKEN,"harf-progress"),tick(30).then(()=>"joined the old run")]),"ok"); assert.ok(hub.files.has("progress.json"));
  release(); await tick(); assert.equal(oldReqs(),1); assert.equal(t.gh().token,TOKEN); assert.equal(t.savedMsg(),"Synced just now");
  // and with no reconnect: still nothing more
  const hub2=fakeHub(); let rel2; const g2=new Promise(r=>{ rel2=r; }); let f2=true; hub2.before=async(m,p)=>{ if(f2&&m==="GET"&&p.includes("/contents/")){ f2=false; await g2; } };
  const t2=loadUi({boot:true,pwa:true,fetch:hub2.fetch,store:new Map([[KEY+"-gh",CFG]])}); await tick(); const n=hub2.log.length; t2.ghForget(); rel2(); await tick(); assert.equal(hub2.log.length,n); assert.equal(t2.gh(),null);
});
test("another tab changing or removing the connection stops the cycle running here, and the next sync starts fresh with the new one",async()=>{
  const OLD="github_pat_OLDTOKEN9999", NEW="github_pat_NEWTOKEN7777", cfg=tk=>JSON.stringify({owner:"someone",repo:"harf-progress",token:tk});
  const mk=async()=>{ const hub=fakeHub(); let first=true, release; const gate=new Promise(r=>{ release=r; });
    hub.before=async(m,p)=>{ if(first&&m==="GET"&&p.includes("/contents/")){ first=false; await gate; } };
    const store=new Map([[KEY+"-gh",cfg(OLD)]]); const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store}); await tick();
    return {hub,store,t,release,old:()=>hub.log.filter(q=>q.headers.Authorization==="Bearer "+OLD).length,fresh:()=>hub.log.filter(q=>q.headers.Authorization==="Bearer "+NEW).length}; };
  // removed in another tab
  let x=await mk(); assert.equal(x.old(),1);
  x.store.delete(KEY+"-gh"); x.store.delete(KEY+"-ghs"); x.t.on.storage({key:KEY+"-gh",newValue:null}); x.release(); await tick();
  assert.equal(x.old(),1,"no request with the old token after it was removed"); assert.equal(x.hub.log.length,1);
  // changed in another tab: the held run is dropped, the next sync is a fresh cycle with the new token
  x=await mk(); assert.equal(x.old(),1);
  x.store.set(KEY+"-gh",cfg(NEW)); x.t.on.storage({key:KEY+"-gh",newValue:cfg(NEW)});
  const next=x.t.ghSync("manual"); await tick(); assert.ok(x.fresh()>0,"the next sync starts at once with the new token, not by joining the old run");
  x.release(); await next; await tick(); assert.equal(x.old(),1,"the old run sent nothing more"); assert.ok(x.hub.files.has("progress.json"));
});
test("connect: a failure shows on the panel that is on screen when it ends, never with the token, and clears on the next attempt",async()=>{
  const hub=fakeHub(); let release; const gate=new Promise(r=>{ release=r; }); hub.before=async(m,p)=>{ if(p==="/user") await gate; }; hub.status["GET user"]=401;
  const t=loadUi({pwa:true,dom:true,fetch:hub.fetch}); const sec=t.env.rootEl; t.ghPanel(sec);
  findId(sec,"gh-token").value=TOKEN; const first=findId(sec,"gh-go").onclick();
  sec.children=[]; t.ghPanel(sec); // the page redraws while Connect is pending
  assert.equal(findId(sec,"gh-go").disabled,true); assert.equal(findId(sec,"gh-go").textContent,"Connecting…");
  release(); await first; await tick();
  assert.equal(findId(sec,"gh-line").textContent,"Sync problem: the token was refused"); assert.equal(findId(sec,"gh-go").disabled,false); assert.equal(findId(sec,"gh-go").textContent,"Connect");
  assert.ok(!JSON.stringify(sec,(k,v)=>k==="onclick"?undefined:v).includes(TOKEN.slice(4)));
  sec.children=[]; t.ghPanel(sec); assert.equal(findId(sec,"gh-line").textContent,"Sync problem: the token was refused"); // kept until the next try
  hub.status={}; hub.before=null; findId(sec,"gh-token").value=TOKEN; await findId(sec,"gh-go").onclick(); assert.ok(t.gh()); assert.ok(t.calls.includes("renderMe"));
  t.ghForget(); sec.children=[]; t.ghPanel(sec); assert.equal(findId(sec,"gh-line").textContent,"Not set up");
});

// ===== final fix wave =====
// a card as a feed, a lesson or "add my own word" first creates it has r (reps) 1; any grade makes it 2 or more
test("merge: a card nobody has graded since it was added never replaces one that has been graded, whatever the clocks say",()=>{
  const T=Math.floor(now/60000), graded=[1,5,3,T-3000,0,T-3000,-1,4], fresh=[1.18,5,1,T,0,T,1,0]; // the fresh copy has the later review time
  const mk=c=>({updatedAt:now,cards:{"m.10":c}});
  for(const [a,b] of [[mk(graded),mk(fresh)],[mk(fresh),mk(graded)]]) assert.deepEqual(L.mergeProgress(a,b).cards["m.10"],graded);
  // both graded: the later review wins, as before
  const later=[1,5,4,T+9000,0,T-10,-1,6]; for(const [a,b] of [[mk(graded),mk(later)],[mk(later),mk(graded)]]) assert.deepEqual(L.mergeProgress(a,b).cards["m.10"],later);
  // neither graded: the later one wins
  const fresh2=[1.18,5,1,T+5,0,T-1,1,0]; for(const [a,b] of [[mk(fresh),mk(fresh2)],[mk(fresh2),mk(fresh)]]) assert.deepEqual(L.mergeProgress(a,b).cards["m.10"],fresh);
  // start over: a graded card from before the reset does not come back, the card added after it stays
  const R=now-60000, RD="2026-11-25", rMin=Math.floor(R/60000);
  const before={updatedAt:R-5000,cards:{"m.10":[1,5,3,rMin-100,0,rMin-3000,-1,4]}}, after={updatedAt:R+5000,resetAt:R,resetDay:RD,cards:{"m.10":[1.18,5,1,rMin+5,0,rMin+5,1,0]}};
  for(const [a,b] of [[before,after],[after,before]]) assert.deepEqual(L.mergeProgress(a,b).cards["m.10"],after.cards["m.10"]);
});
test("offline app: opening with no signal adds the day's cards, and they never reset the reviews another device made of the same words",async()=>{
  const nowMin=Math.floor(Date.now()/60000), reviewed=id=>[3,5,3,nowMin+9000,0,nowMin-600,-1,4];
  // the other device already added and reviewed m.10 to m.12; this one was last synced the day before
  const hub=hubWith(saved({updatedAt:5,lastDay:"2026-03-01",streak:4,cards:{"m.10":reviewed(),"m.11":reviewed(),"m.12":reviewed()}}));
  const feed=t=>{ const p=t.serialize(); for(const id of ["m.10","m.11","m.12"]) if(!p.cards[id]) p.cards[id]=[1.18,5,1,nowMin,0,nowMin,1,0]; t.setS(p); t.save(); };
  const t=loadUi({boot:true,pwa:true,online:false,fetch:hub.fetch,feed,saved:{[KEY+"-gh"]:CFG}});
  assert.deepEqual(t.fed(),["msa","sentences"]); assert.equal(t.S().cards["m.10"].r,1,"fed offline"); assert.equal(hub.log.length,0);
  t.env.navigator.onLine=true; t.on.online(); await tick();
  for(const id of ["m.10","m.11","m.12"]){ assert.equal(t.S().cards[id].r,3,id+" locally"); assert.equal(hub.json("cards_msa.json").cards[id][2],3,id+" in the store"); }
  assert.equal(t.savedMsg(),"Synced just now");
});
test("start over with a clock that is ahead: the other device keeps the marker as sent, so its own later work the same day stays",()=>{
  const RD="2026-11-25", R=now+300000; // the device that started over has a clock 5 minutes ahead of this one
  const A={updatedAt:R,resetAt:R,resetDay:RD,cards:{},unitsDone:{},lastDay:"",streak:0};
  const B0=L.cleanSaved(A,now,RD); assert.equal(B0.resetAt,R,"the marker is kept as sent"); assert.equal(B0.resetCut,now,"work from here on is not dropped"); assert.equal(B0.resetDay,RD);
  assert.equal(L.cleanSaved(A,R+1,RD).resetCut,undefined,"a marker that isn't ahead needs no cut"); assert.equal(L.cleanSaved({resetAt:now+2*DAY,resetDay:RD},now,RD).resetAt,0,"far ahead is still junk");
  // this device then studies, still before R on its own clock, and its copy goes back to the other one
  const tMin=Math.floor((now+60000)/60000);
  const B=Object.assign({},B0,{updatedAt:now+60000,lastDay:RD,streak:1,reviewsToday:2,unitsDone:{u1:RD},log:{[RD]:2},cards:{"u1.0":[1,5,2,tMin+1,0,tMin,-1,1]}});
  for(const m of [L.mergeProgress(A,B),L.mergeProgress(B,A),L.mergeProgress(L.mergeProgress(A,B),A)]){
    assert.equal(m.streak,1); assert.equal(m.lastDay,RD); assert.deepEqual(Object.keys(m.unitsDone),["u1"]); assert.equal(m.log[RD],2); assert.deepEqual(Object.keys(m.cards),["u1.0"]); assert.equal(m.resetAt,R); }
  // work from before the reset (this device's clock) is still removed
  const old={updatedAt:now-9000,lastDay:RD,streak:7,unitsDone:{u0:RD},cards:{"u1.5":[1,5,3,Math.floor(now/60000)-50,0,Math.floor(now/60000)-100,-1,2]}};
  const k=L.mergeProgress(B0,old); assert.deepEqual(Object.keys(k.cards),[]); assert.deepEqual(Object.keys(k.unitsDone),[]);
});

// ===== final fix wave: the api client, the panel and start over =====
const findText=(n,s)=>!n?null:n.textContent===s?n:(n.children||[]).map(c=>findText(c,s)).find(Boolean)||null;
test("github sync: a 403 that is a rate limit is a busy server, not a refused token, and Connect keeps the token",async()=>{
  assert.equal(L.ghKind("read",403,true),"server"); assert.equal(L.ghKind("write",403,true),"server"); assert.equal(L.ghKind("read",403),"auth"); assert.equal(L.ghKind("read",401,true),"auth");
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3)}}));
  hub.status["*"]=403; hub.hdr={"x-ratelimit-remaining":"0"}; assert.equal((await a.sync()).kind,"server");
  hub.hdr={"retry-after":"60"}; assert.equal((await a.sync()).kind,"server");
  hub.hdr={"x-ratelimit-remaining":"41"}; assert.equal((await a.sync()).kind,"auth"); hub.hdr={}; assert.equal((await a.sync()).kind,"auth");
  hub.status={}; const store=new Map(); const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store}); await tick();
  hub.status["GET progress.json"]=403; hub.hdr={"x-ratelimit-remaining":"0"};
  assert.equal(await t.ghConnect(TOKEN,"harf-progress"),"server"); assert.ok(store.has(KEY+"-gh"),"the token is kept"); assert.equal(t.savedMsg(),"Sync problem: GitHub is not responding");
  t.ghForget(); hub.hdr={}; assert.equal(await t.ghConnect(TOKEN,"harf-progress"),"auth"); assert.ok(!store.has(KEY+"-gh"),"a plain 403 still drops it");
});
test("github client: a repo that moved answers with a redirect, which is never followed and reads as not found",async()=>{
  assert.equal(L.ghKind("read",301),"repo"); assert.equal(L.ghKind("write",308),"repo"); assert.equal(L.ghKind("user",301),"server");
  const hub=fakeHub(); const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3)}})); hub.status["*"]=301;
  const r=await a.sync(); assert.equal(r.kind,"repo"); assert.ok(hub.log.length>0); for(const q of hub.log) assert.equal(q.redirect,"manual");
  // a browser hides the status of a redirect it was told not to follow
  const opaque=async()=>({type:"opaqueredirect",status:0,json:async()=>{ throw new Error("no body"); }});
  const api=L.ghApi({owner:"someone",repo:"harf-progress",token:TOKEN},opaque); assert.deepEqual({...await api.get("progress.json")},{kind:"repo"}); assert.deepEqual({...await api.put("progress.json","{}")},{kind:"repo"});
  const t=loadUi({boot:true,pwa:true,fetch:opaque,saved:{[KEY+"-gh"]:CFG}}); await tick(); assert.equal(t.savedMsg(),"Sync problem: the progress repo was not found");
});
test("github client: a keepalive request the browser refuses is sent again without keepalive before it counts as offline",async()=>{
  const hub=fakeHub(); hub.noKeepalive=true; const a=dev(hub,prog({cards:{"u1.0":pcard(GT,3)}}));
  const r=await a.sync({keepalive:true}); assert.equal(r.kind,"ok"); assert.ok(hub.files.has("progress.json"));
  assert.ok(hub.log.some(q=>q.keepalive)&&hub.log.some(q=>!q.keepalive));
  hub.log.forEach((q,i)=>{ if(q.keepalive){ const n=hub.log[i+1]; assert.ok(n&&!n.keepalive&&n.url===q.url&&n.method===q.method&&n.body===q.body,"one plain retry"); } });
  const hub2=fakeHub(); hub2.down=true; const b=dev(hub2,prog({})); assert.equal((await b.sync({keepalive:true})).kind,"offline"); assert.equal(hub2.log.length,2,"one retry, then offline");
  // the page: going to the background still ends synced
  const hub3=fakeHub(); hub3.noKeepalive=true; const t=loadUi({boot:true,pwa:true,fetch:hub3.fetch,saved:{[KEY+"-gh"]:CFG}}); await tick();
  study(t); t.env.document.visibilityState="hidden"; t.on.visibilitychange(); await tick();
  assert.equal(t.savedMsg(),"Synced just now"); assert.ok(hub3.json("cards_s1.json").cards["u1.9"]);
});
test("sync panel: Connect and Sync now always come back, even when the sync itself fails",async()=>{
  const t=loadUi({pwa:true,dom:true}); const sec=t.env.rootEl; t.ghPanel(sec); let n=0; t.env.ghConnect=()=>{ n++; return Promise.reject(new Error("boom")); };
  findId(sec,"gh-token").value=TOKEN; await findId(sec,"gh-go").onclick();
  assert.equal(findId(sec,"gh-go").disabled,false); assert.equal(findId(sec,"gh-go").textContent,"Connect"); assert.equal(findId(sec,"gh-line").textContent,"Sync problem: GitHub is not responding"); assert.equal(findId(sec,"gh-token").value,"");
  await findId(sec,"gh-go").onclick(); assert.equal(n,1,"an empty box sends nothing"); assert.equal(findId(sec,"gh-line").textContent,"Paste your access token first.");
  findId(sec,"gh-token").value=TOKEN; await findId(sec,"gh-go").onclick(); assert.equal(n,2,"a second press is not ignored");
  t.env.ghConnect=()=>Promise.resolve("public"); findId(sec,"gh-token").value="x"; await findId(sec,"gh-go").onclick(); assert.match(findId(sec,"gh-line").textContent,/Nothing was sent.*paste the token again and press Connect\.$/);
  const u=loadUi({pwa:true,dom:true,saved:{[KEY+"-gh"]:CFG}}); const s2=u.env.rootEl; u.ghPanel(s2); u.env.ghSync=()=>Promise.reject(new Error("boom"));
  const btn=findText(s2,"Sync now"); assert.ok(btn); await btn.onclick({currentTarget:btn}); assert.equal(btn.disabled,false); assert.ok(u.calls.includes("renderMe"));
});
test("sync panel: Disconnect asks for a second tap, and the first one wears off",()=>{
  const store=new Map([[KEY+"-gh",CFG]]); const t=loadUi({pwa:true,dom:true,store}); const sec=t.env.rootEl; t.ghPanel(sec);
  const b=findText(sec,"Disconnect"); assert.ok(b); b.onclick(); assert.equal(b.textContent,"Tap again to disconnect"); assert.ok(t.gh()); assert.ok(store.has(KEY+"-gh"));
  t.runTimers(); assert.equal(b.textContent,"Disconnect"); b.onclick(); assert.ok(t.gh(),"a tap after it wore off only asks again");
  b.onclick(); assert.equal(t.gh(),null); assert.ok(!store.has(KEY+"-gh")); assert.ok(t.calls.includes("renderMe"));
});
test("sync panel: the connected panel shows the repo and never the token, and a refused token says what to do",async()=>{
  const hub=fakeHub(); const store=new Map([[KEY+"-gh",CFG]]); const t=loadUi({pwa:true,dom:true,fetch:hub.fetch,store}); const sec=t.env.rootEl; t.ghPanel(sec);
  const dump=()=>JSON.stringify(sec,(k,v)=>typeof v==="function"?undefined:v);
  assert.ok(!dump().includes(TOKEN)&&!dump().includes(TOKEN.slice(4))); assert.ok(findText(sec,"someone/harf-progress")); assert.ok(!findId(sec,"gh-token"),"no token box while connected"); assert.equal(findId(sec,"gh-hint"),null);
  hub.status["*"]=401; await t.ghSync("manual"); sec.children=[]; t.ghPanel(sec);
  assert.equal(findId(sec,"gh-line").textContent,"Sync problem: the token was refused"); assert.equal(findId(sec,"gh-hint").textContent,"Press Disconnect, then paste a new token."); assert.ok(!dump().includes(TOKEN.slice(4)));
  assert.equal(t.note.textContent,"Sync problem: the token was refused. Open Progress, Sync and paste a new token."); assert.ok(!t.note.textContent.includes("will sync when it can"));
  const t2=loadUi({pwa:true,dom:true,fetch:hub.fetch,store:new Map([[KEY+"-gh",CFG]])}); hub.status={"*":404}; await t2.ghSync("manual");
  assert.equal(t2.savedMsg(),"Sync problem: the progress repo was not found"); assert.equal(t2.note.textContent,"Sync problem: the progress repo was not found. Open Progress, Sync and check the repo name.");
});
test("start over on the offline app: the next cycle replaces what the repo holds, and the old work does not come back",async()=>{
  const hub=fakeHub(); const t=loadUi({pwa:true,dom:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}});
  study(t); await t.ghSync("manual"); assert.deepEqual(Object.keys(hub.json("cards_s1.json").cards),["u1.9"]);
  hub.log.length=0; t.startOver(); await tick();
  assert.deepEqual(hub.gets(),[],"a replace reads nothing first"); assert.deepEqual(hub.json("cards_s1.json"),{cards:{}}); assert.ok(t.S().resetAt>0); assert.equal(hub.json("progress.json").resetAt,t.S().resetAt); assert.ok(t.calls.includes("renderMe"));
  assert.deepEqual(Object.keys(t.S().cards),[]);
});
test("start over on the claude.ai build: the account copy is replaced, not merged",async()=>{
  const db=fakeDb({[P+"progress"]:{updatedAt:5,lastDay:"2026-03-01",streak:4,shards:{s1:"a1"}},[P+"cards_s1"]:{cards:{"u1.0":pcard(100,3)}}});
  const t=loadUi({dom:true}); t.use(db,"u1"); await t.pushRemote(); assert.ok(t.S().cards["u1.0"]); const before=db.reads;
  t.startOver(); await tick(); assert.equal(db.reads,before); assert.deepEqual(db.m.get(P+"cards_s1").cards,{}); assert.ok(t.S().resetAt>0); assert.equal(db.m.get(P+"progress").resetAt,t.S().resetAt);
});

// ===== second wave =====
test("merge: a migrated old card with reps 1 but a lapse and a long interval is not 'never graded', in either order",()=>{
  const T=Math.floor(now/60000), graded=[1,5,3,T-3000,0,T-3000,-1,4], legacy=[2,5,1,T+4000,1,T,-1,30], mk=c=>({updatedAt:now,cards:{"u1.0":c}});
  for(const [a,b] of [[mk(graded),mk(legacy)],[mk(legacy),mk(graded)]]) assert.deepEqual(L.mergeProgress(a,b).cards["u1.0"],legacy);
  const noStep=[1,5,1,T+1,0,T,-1,0]; for(const [a,b] of [[mk(graded),mk(noStep)],[mk(noStep),mk(graded)]]) assert.deepEqual(L.mergeProgress(a,b).cards["u1.0"],noStep);
});
test("start over: a damaged or hand-edited cut can't make the reset stop removing older cards",()=>{
  const R=now-3600000, RD="2026-11-25", rMin=Math.floor(R/60000);
  const c=L.cleanSaved({resetAt:R,resetDay:RD,resetCut:1,cards:{}},now,RD); assert.equal(c.resetAt,R); assert.equal(c.resetCut,undefined);
  const other={updatedAt:R-9000,cards:{"u1.0":[1,5,3,rMin-30,0,rMin-60,-1,2]}};
  for(const m of [L.mergeProgress(c,other),L.mergeProgress(other,c),L.mergeProgress({resetAt:R,resetDay:RD,resetCut:1,cards:{}},other)]) assert.deepEqual(Object.keys(m.cards),[]);
  assert.equal(L.cleanSaved({resetAt:now+300000,resetDay:RD,resetCut:now-2*DAY},now,RD).resetCut,now,"a cut more than a day before the marker is ignored");
});
test("start over: two devices with the same marker time agree on the reset day, whichever copy comes first",()=>{
  // the phone's clock is ahead: it starts over at 00:10 on the 21st; the PC hears at 23:50 on the 20th and finishes a lesson that day
  const R=Date.UTC(2026,10,21,0,10), pcNow=R-20*60000;
  const phone={updatedAt:R,resetAt:R,resetDay:"2026-11-21",cards:{},unitsDone:{},lastDay:"",streak:0};
  const heard=L.cleanSaved(phone,pcNow,"2026-11-20"); assert.equal(heard.resetDay,"2026-11-20");
  const pc=Object.assign({},heard,{updatedAt:pcNow+60000,lastDay:"2026-11-20",streak:1,unitsDone:{u1:"2026-11-20"},log:{"2026-11-20":1}});
  const x=L.mergeProgress(phone,pc), y=L.mergeProgress(pc,phone);
  assert.equal(JSON.stringify(x.unitsDone),'{"u1":"2026-11-20"}'); assert.equal(x.resetDay,"2026-11-20"); assert.equal(x.streak,1);
  for(const f of ["unitsDone","resetDay","resetAt","streak","lastDay","log"]) assert.equal(JSON.stringify(y[f]),JSON.stringify(x[f]),f);
});

// ===== vowel marks: the setting and every place a stage 1-2 phrase is shown =====
test("settings: vowel marks default to auto, keep a valid choice, and drop a junk one",()=>{
  const T=loadUi();
  T.setS({settings:{}}); assert.equal(T.S().settings.harakat,"auto");
  T.setS({settings:{harakat:"never"}}); assert.equal(T.S().settings.harakat,"never"); assert.equal(T.serialize().settings.harakat,"never");
  T.setS({settings:{harakat:"tap"}}); assert.equal(T.S().settings.harakat,"auto");
  T.setS({}); assert.equal(T.S().settings.harakat,"auto");
});
test("settings: the newer copy's vowel-mark choice wins a merge, and the account split keeps it",()=>{
  const a={updatedAt:2,settings:{translit:"never",harakat:"never"}}, b={updatedAt:1,settings:{translit:"auto",harakat:"always"}};
  assert.equal(L.mergeProgress(a,b).settings.harakat,"never"); assert.equal(L.mergeProgress(b,a).settings.harakat,"never");
  const sp=L.splitProgress({settings:{harakat:"always"},cards:{}}); assert.equal(sp.meta.settings.harakat,"always");
  assert.equal(L.joinProgress(sp.meta,sp.shards).settings.harakat,"always");
});
test("progress: the vowel marks control sits after pronunciation lines, with auto, always and never",()=>{
  const k='select("set-harakat","Vowel marks",[["auto","Auto"],["always","Always (stage 1 and 2 phrases)"],["never","Never"]],S.settings.harakat,';
  const i=main.indexOf(k); assert.ok(i>0); assert.ok(i>main.indexOf('select("set-translit"')); assert.ok(i<main.indexOf('select("set-new"'));
});
test("harakat: the vowelled form is display-only: no audio, speech, matching or tile call is given it",()=>{
  for(const re of [/\b(?:say|speakPart|sayQueue|auto|playBtn|slowBtn|shadowBtn|recordWidget|speakWidget|wordMatch|similarity|pickOptions|nativeLink|soundShift|normalizeArabic|addCustom)\([^()]*\b(?:shownAr|arv)\b/,/text:\s*(?:shownAr|[\w.]*\barv\b)/,/bigAr\(\s*shownAr/,/"aria-label":[^,]*shownAr/])
    assert.ok(!re.test(main),String(re));
  assert.ok(main.split("shownAr(").length-1>=10,"one shownAr( per display site");
});

// the screens themselves, run against a small fake dom with the audio and checking calls recorded
function uiEl(tag){ const e={tag,tagName:tag.toUpperCase(),attrs:{},children:[],parent:null,style:{},hidden:false,className:"",
  setAttribute(k,v){ e.attrs[k]=String(v); },
  detached:false, get isConnected(){ for(let n=e;n;n=n.parent) if(n.detached) return false; return true; },
  // like the browser: a node is added as it is, anything else (null, undefined, false, a number) becomes a text node of its string form
  append(...k){ for(const c of k){ if(c&&typeof c==="object"){ c.parent=e; c.detached=false; } e.children.push(c&&typeof c==="object"?c:String(c)); } },
  remove(){ if(e.parent) e.parent.children=e.parent.children.filter(x=>x!==e); e.parent=null; e.detached=true; },
  replaceWith(n){ const p=e.parent; if(!p) return; n.remove(); p.children[p.children.indexOf(e)]=n; n.parent=p; n.detached=false; e.parent=null; e.detached=true; },
  querySelector(q){ const m=/^\[([\w-]+)="([^"]*)"\]$/.exec(q); return walk(e).find(n=>n!==e&&n.tag&&(m?n.attrs[m[1]]===m[2]:q[0]==="."?(n.className||"").split(/\s+/).includes(q.slice(1)):n.tag===q))||null; },
  contains(n){ return n===e||e.children.some(c=>c&&typeof c==="object"&&c.contains(n)); },
  classList:{add:c=>{ e.className=(e.className+" "+c).trim(); },remove:c=>{ e.className=e.className.split(/\s+/).filter(x=>x&&x!==c).join(" "); },contains:c=>e.className.split(/\s+/).includes(c)},
  get lastChild(){ return e.children[e.children.length-1]||null; },
  get firstElementChild(){ return e.children.find(c=>typeof c==="object")||null; },
  querySelectorAll(sel){ const c=sel.slice(1); return walk(e).slice(1).filter(n=>n.className.split(/\s+/).includes(c)); },
  scrollIntoView(){}, focus(){ e.focused=true; } };
  const own={}; e.dataset=new Proxy(own,{get:(o,k)=>k in o?o[k]:e.attrs["data-"+String(k).replace(/[A-Z]/g,c=>"-"+c.toLowerCase())]});
  Object.defineProperty(e,"textContent",{get:()=>e._t||"",set:v=>{ e._t=String(v); e.children.forEach(c=>{ if(c&&typeof c==="object"){ c.parent=null; c.detached=true; } }); e.children=[]; }}); return e; }
const walk=n=>typeof n==="string"||!n?[]:[n,...n.children.flatMap(walk)];
const txt=n=>typeof n==="string"?n:(n._t||"")+n.children.map(txt).join("");
const byText=(root,t)=>walk(root).find(n=>n.tag==="button"&&txt(n)===t);
const talkOf=sc=>{ const s=uiEl("div"); s.id="talk"; sc.env.rootEl=s; Object.assign(sc.env,{DIALECT:"Gulf",learnerGender:()=>"",stageLine:()=>"",knownList:()=>""}); return s; };
const byId=(root,id)=>walk(root).find(n=>n.id===id);
const press=n=>{ assert.ok(n,"control missing"); n.onclick({currentTarget:n}); };
const MARKS=/[\u064B-\u0652\u0670]/;
const UNIT={id:"u1",stage:1,title:"Greetings",goal:"g",tip:"t",
  items:[{ar:"هلا",tr:"hala",en:"hi",arv:"هَلَا"},{ar:"شلونك",tr:"shlōnak",en:"how are you",arv:"شْلَوْنَكْ"},{ar:"زين",tr:"zēn",en:"good",arv:"زَيْنْ"},{ar:"مع السلامة",tr:"maʿ is-salāma",en:"bye",arv:"مَعْ السَّلَامَة"}],
  dialogue:[{who:"A",ar:"شلونك",tr:"shlōnak",en:"how are you",arv:"شْلَوْنَكْ"},{who:"B",ar:"زين",tr:"zēn",en:"good",arv:"زَيْنْ"}]};
function loadScreens({harakat="auto",stage=1,autoplay=true,trStyle="detailed",translit="always",ui={}}={}){
  const t=loadUi(ui), env=t.env; t.setS({settings:{harakat,autoplay,trStyle,translit}}); env.__stage=stage; env.currentStage=()=>env.__stage;
  const spy={say:[],queue:[],auto:[],played:[],widget:[],view:null}; env.document.createElement=uiEl;
  const rec=name=>(text,label)=>{ spy.widget.push([name,text,label]); return uiEl("span"); };
  Object.assign(env,{say(text){ spy.say.push(text); spy.played.push(text); return Promise.resolve(); },sayQueue(parts){ spy.queue.push(parts.map(p=>p.text)); parts.forEach(p=>{ if(p.text) spy.played.push(p.text); }); return Promise.resolve(); },auto:text=>{ spy.auto.push(text); if(t.S().settings.autoplay!==false) spy.played.push(text); },
    voiceRow:()=>null,canHear:()=>true,merged:false,feedMsa(){},flush(){},playBtn:rec("play"),slowBtn:rec("slow"),shadowBtn:rec("shadow"),recordWidget:rec("record"),speakWidget:rec("speak"),nativeLink:()=>uiEl("span"),soundShift:L.soundShift,
    icon:()=>uiEl("span"),
    focusView:opts=>{ spy.view={title:opts.title,body:uiEl("div"),progress(){},alive:()=>true}; return spy.view; },announce(){},buzz(){},stopAudio(){},keepAwake(){},
    sched:c=>c,touchDay(){},logActivity(){},addSentenceCards(){},show(){},refresh(){},heatmap:()=>uiEl("div"),forecastBars:()=>uiEl("div"),savedMsg:()=>"",
    STAGE_NAMES:[],stageInfo:()=>({}),shownStreak:()=>0,lessonsDone:()=>0,standalone:()=>false,ghPanel(){},installEvt:null,cleanIn:x=>x,DAY:86400000,SAMPLE:null,micBlocked:false,SR:null,DB:null,GH:null});
  vm.runInContext("var enVoice=null, TTS=null, curNote=null, voiceNote=()=>{}, chatLog=[], generating=false, DICT=null, dictSink=null, dictLang='ar-AE'; let keyHandler=null;",env);
  vm.runInContext(cut("const EASY_EXCEPTIONS=","// ===== navigation"),env);
  for(const s of [cut("const ap=","const SVG="),cut("let ITEMS={}","function rebuild"),cut("const liveCards=","const lessonsDone"),
      cut("const harOn=","\n"),cut("const bigAr=","\n"),cut("const focusCard=","\n"),cut("function showTr(","\n"),cut("const trHidden=","\n"),
      cut("function roleplayUnit(","// ===== lesson"),cut("// the lesson's place is kept","// ===== role-play"),cut("const nextSentences=","// ===== review tab"),
      cut("let talkMode=","// ===== progress"),cut("function startReview","// ===== hands-free"),cut("function renderLessons","// ===== talk"),
      cut("function audioDrill","// ===== course"),cut("function renderMe","// ===== boot")])
    vm.runInContext(s,env);
  const items={}, unitOf={}; UNIT.items.forEach((it,i)=>{ items["u1."+i]=Object.assign({id:"u1."+i,unit:"u1",stage:1},it); unitOf["u1."+i]="u1"; });
  const s0=Object.assign({id:"u1.s0",unit:"u1",stage:"s1",sentence:true},UNIT.items[3]); items["u1.s0"]=s0; unitOf["u1.s0"]="u1";
  Object.assign(env,{PAIRS:[[["قلب","qalb","heart"],["كلب","kalb","dog"]]],NUMBERS:[["١","واحد","wāhid","one"],["٢","ثنين","thnayn","two"],["٣","ثلاثة","thalātha","three"],["٤","أربعة","arbaʿa","four"]],LETTERS:D.LETTERS,VOWELS:D.VOWELS,SHIFTS:D.SHIFTS,READINGS:D.READINGS,GRAMMAR:D.GRAMMAR});
  vm.runInContext("this.__set=(i,u,m)=>{ ITEMS=i; UNITS=u; ITEM_UNIT=m; };",env); env.__set(items,[UNIT],unitOf);
  const card=(st,i,r)=>({s:1,k:5,d:1,t:0,r,l:0,st,i});
  return {t,env,spy,items,card,shown:root=>walk(root).filter(n=>n.lang==="ar").map(txt)};
}
// what each screen puts on the page, in order, as {shown: arabic texts on screen}, while the spies keep what audio, speech and checking were given
function tour(sc){
  const {env,spy,shown}=sc, out={}; const body=()=>spy.view.body;
  env.openLesson(UNIT); out.step1=shown(body()); out.step1Labels=walk(body()).filter(n=>n.attrs["aria-label"]).map(n=>n.attrs["aria-label"]);
  press(byText(body(),"Learn the phrases →")); out.step2=[]; out.step2Labels=[];
  for(let k=0;k<UNIT.items.length;k++){ out.step2.push(shown(body())[0]); out.step2Labels.push(walk(body()).find(n=>/\bsay\b/.test(n.className)).attrs["aria-label"]); press(byText(body(),k<3?"Next →":"Quick check →")); }
  out.step3=walk(body()).filter(n=>n.attrs["data-ar"]!==undefined).map(n=>({data:n.attrs["data-ar"],shown:shown(n)[0]}));
  env.roleplay(UNIT); out.rpA=shown(body()); out.rpALabel=walk(body()).find(n=>/\bsay\b/.test(n.className)).attrs["aria-label"]; press(byText(body(),"Your turn →"));
  out.rpB=shown(body());
  return out;
}
const PLAIN=UNIT.items.map(x=>x.ar), VOW=UNIT.items.map(x=>x.arv);
test("a device with no Arabic voice is never asked to answer by ear",()=>{
  for(const hears of [true,false]){
    const sc=loadScreens({harakat:"never"}); sc.env.canHear=()=>hears; sc.t.S().cards={"u1.1":Object.assign(sc.card(-1,1,3),{t:Date.now()-DAY})}; sc.env.startReview(null);
    const mode=txt(walk(sc.spy.view.body).find(n=>n.className==="mode")); assert.equal(mode,hears?"Listen: what does it mean?":"What does it mean?");
    if(!hears) assert.ok(walk(sc.spy.view.body).some(n=>/\bsay\b/.test(n.className)&&txt(n)==="شلونك"),"the phrase is on screen instead");
    vm.runInContext("Math.random=()=>0",sc.env); sc.env.numbersDrill(); assert.equal(txt(walk(sc.spy.view.body).find(n=>n.className==="mode")),hears?"Which number did you hear?":"Which is it?");
  }
});
test("harakat off: every lesson and role-play screen shows today's text and nothing else",()=>{
  for(const sc of [loadScreens({harakat:"never",stage:1}),loadScreens({harakat:"auto",stage:3}),loadScreens({harakat:"auto",stage:6})]){
    const o=tour(sc);
    assert.deepEqual(o.step1,["شلونك","زين"]); assert.deepEqual(o.step2,PLAIN); assert.deepEqual(o.step3.map(x=>x.shown),o.step3.map(x=>x.data));
    assert.deepEqual(o.rpA,["شلونك"]); assert.deepEqual(o.rpB,["زين"]);
    for(const s of [...o.step1,...o.step2,...o.rpA,...o.rpB,...o.step3.map(x=>x.shown)]) assert.ok(!MARKS.test(s),s);
  }
});
test("harakat on: lesson and role-play screens show the vowelled form, audio and labels keep the plain spelling",()=>{
  for(const sc of [loadScreens({harakat:"always",stage:4}),loadScreens({harakat:"auto",stage:1}),loadScreens({harakat:"auto",stage:0}),loadScreens({harakat:"auto",stage:2})]){
    const o=tour(sc);
    assert.deepEqual(o.step1,["شْلَوْنَكْ","زَيْنْ"]); assert.deepEqual(o.step2,VOW); assert.equal(o.step3.length,4);
    for(const x of o.step3){ const row=UNIT.items.find(i=>i.ar===x.data); assert.ok(row,"data-ar is a plain spelling: "+x.data); assert.equal(x.shown,row.arv); }
    assert.deepEqual(o.rpA,["شْلَوْنَكْ"]); assert.deepEqual(o.rpB,["زَيْنْ"]);
    assert.deepEqual(o.step2Labels,PLAIN.map(a=>"Hear: "+a)); assert.equal(o.rpALabel,"Hear: شلونك");
    for(const s of [...o.step1Labels,...o.step2Labels,o.rpALabel]) assert.ok(!MARKS.test(s),s);
    // everything handed to audio, recording and speech scoring is the plain text
    const heard=[...sc.spy.auto,...sc.spy.say,...sc.spy.queue.flat(),...sc.spy.widget.filter(w=>!["Hear kh","Hear gh"].includes(w[2])).map(w=>w[1])];
    assert.ok(heard.length>=8,"audio and widgets were reached"); for(const h of heard) assert.ok(PLAIN.includes(h),"plain text only: "+h);
  }
});
test("harakat on: tapping the big phrase and the answer check use the plain spelling",()=>{
  const sc=loadScreens({harakat:"always",stage:1}); const {env,spy}=sc; env.openLesson(UNIT); press(byText(spy.view.body,"Learn the phrases →"));
  press(walk(spy.view.body).find(n=>/\bsay\b/.test(n.className))); assert.deepEqual(spy.say,["هلا"]);
  for(let k=0;k<4;k++) press(byText(spy.view.body,k<3?"Next →":"Quick check →"));
  const right=walk(spy.view.body).filter(n=>n.attrs["data-ar"]!==undefined); const en=walk(spy.view.body).find(n=>n.className==="en"&&UNIT.items.some(i=>i.en===txt(n))); const it=UNIT.items.find(i=>i.en===txt(en));
  const wrong=right.find(n=>n.attrs["data-ar"]!==it.ar); press(wrong); assert.ok(/\bright\b/.test(right.find(n=>n.attrs["data-ar"]===it.ar).className),"the plain spelling is the right answer"); assert.ok(/\bwrong\b/.test(wrong.className));
  assert.equal(spy.auto.at(-1),it.ar);
});
const reviewOf=(sc,id,c)=>{ sc.t.S().cards[id]=c; sc.env.startReview(null); return sc.spy.view.body; };
const bigOf=n=>walk(n).filter(x=>x.lang==="ar"&&/\bbig\b/.test(x.className)).map(txt);
test("harakat: review recognise card shows the vowelled form, labels and audio keep the plain one",()=>{
  for(const [hk,stage,want] of [["always",4,"مَعْ السَّلَامَة"],["auto",1,"مَعْ السَّلَامَة"],["never",1,"مع السلامة"],["auto",3,"مع السلامة"]]){
    const sc=loadScreens({harakat:hk,stage}); const body=reviewOf(sc,"u1.3",sc.card(0,0,0)); assert.ok(/What does it mean/.test(txt(body)));
    const b=walk(body).find(n=>/\bsay\b/.test(n.className)); assert.equal(txt(b),want); assert.equal(b.attrs["aria-label"],"Hear: مع السلامة"); press(b); assert.deepEqual(sc.spy.say,["مع السلامة"]);
    press(byText(body,"Show answer")); for(const a of sc.spy.auto) assert.equal(a,"مع السلامة");
  }
});
test("harakat: build-the-sentence tiles show the marks, but the check compares the plain words",()=>{
  for(const hk of ["always","never"]){
    const sc=loadScreens({harakat:hk,stage:1}); const body=reviewOf(sc,"u1.s0",sc.card(-1,3,6)); assert.ok(/Build the sentence/.test(txt(body)),txt(body));
    const target=["مع","السلامة"], vow=["مَعْ","السَّلَامَة"]; const bank=()=>walk(body).filter(n=>/wtile/.test(n.className)&&n.parent&&n.parent.tag==="div"&&/center/.test(n.parent.className));
    const tilesNow=bank(); assert.equal(tilesNow.length,2);
    const label=n=>txt(n); const want=hk==="always"?vow:target; assert.deepEqual(tilesNow.map(label).sort(),[...want].sort());
    for(let i=0;i<2;i++){ const t=bank().find(n=>label(n)===want[i]); press(t); }
    press(byText(body,"Check")); const built=walk(body).find(n=>/\bbuilt\b/.test(n.className)); assert.ok(/ok/.test(built.className),"built in order is right: "+built.className);
    assert.ok(sc.spy.say.concat(sc.spy.auto).every(x=>x==="مع السلامة"));
  }
  // the wrong order is still wrong with marks shown
  const sc=loadScreens({harakat:"always",stage:1}); const body=reviewOf(sc,"u1.s0",sc.card(-1,3,6)); const bank=()=>walk(body).filter(n=>/wtile/.test(n.className)&&/center/.test(n.parent.className));
  press(bank().find(n=>txt(n)==="السَّلَامَة")); press(bank().find(n=>txt(n)==="مَعْ")); press(byText(body,"Check")); assert.ok(/\bno\b/.test(walk(body).find(n=>/\bbuilt\b/.test(n.className)).className));
});
test("harakat: the taller line is used only while marks are shown (tiles and quick-check options)",()=>{
  assert.ok(/\.wtile\{font:400 24px\/1\.4 /.test(html),"tiles keep their old line height by default");
  assert.ok(/\.wtile\.har\{font:400 24px\/1\.8 /.test(html),"the taller line is on .wtile.har");
  assert.ok(/\.options \.btn \.ar\{font-size:26px;line-height:1\.5\}/.test(html)&&/\.options\.har \.btn \.ar\{[^}]*line-height:1\.8/.test(html));
  for(const [hk,on] of [["always",true],["never",false]]){
    const sc=loadScreens({harakat:hk,stage:1}); const body=reviewOf(sc,"u1.s0",sc.card(-1,3,6));
    const tiles=walk(body).filter(n=>/wtile/.test(n.className)); assert.equal(tiles.length,2);
    for(const t of tiles) assert.equal(/\bhar\b/.test(t.className),on,hk+" tile: "+t.className);
    const sc2=loadScreens({harakat:hk,stage:1}); sc2.env.openLesson(UNIT); press(byText(sc2.spy.view.body,"Learn the phrases →"));
    for(let k=0;k<4;k++) press(byText(sc2.spy.view.body,k<3?"Next →":"Quick check →"));
    const opt=walk(sc2.spy.view.body).find(n=>n.attrs["data-ar"]!==undefined); assert.ok(opt);
    assert.equal(/\bhar\b/.test(opt.parent.className),on,hk+" options: "+opt.parent.className);
  }
});
test("harakat: tiles fall back to the plain words when the vowelled form splits into a different number of words",()=>{
  const sc=loadScreens({harakat:"always",stage:1}); sc.items["u1.s0"].arv="مَعْالسَّلَامَة";
  const body=reviewOf(sc,"u1.s0",sc.card(-1,3,6)); assert.deepEqual(walk(body).filter(n=>/wtile/.test(n.className)).map(txt).sort(),["السلامة","مع"].sort());
});
test("harakat: the review answer shows the vowelled form and a stage 3 phrase without one is untouched",()=>{
  const sc=loadScreens({harakat:"always",stage:1}); const body=reviewOf(sc,"u1.s0",sc.card(-1,3,6)); assert.deepEqual(bigOf(body),["مَعْ السَّلَامَة"]);
  const sc2=loadScreens({harakat:"always",stage:4}); delete sc2.items["u1.s0"].arv; assert.deepEqual(bigOf(reviewOf(sc2,"u1.s0",sc2.card(-1,3,6))),["مع السلامة"]);
  const sc3=loadScreens({harakat:"never",stage:1}); assert.deepEqual(bigOf(reviewOf(sc3,"u1.s0",sc3.card(-1,3,6))),["مع السلامة"]);
});
test("harakat: the hands-free drill reveals the vowelled form but speaks the plain one",()=>{
  for(const [hk,want] of [["always","شْلَوْنَكْ"],["never","شلونك"]]){
    const sc=loadScreens({harakat:hk,stage:1}); sc.t.S().cards["u1.1"]=sc.card(-1,3,6); sc.env.audioDrill();
    assert.deepEqual(bigOf(sc.spy.view.body),[want]); assert.deepEqual(sc.spy.queue.flat().filter(Boolean),["شلونك","شلونك"]);
  }
});
test("hands-free drill: a phrase learnt only to understand is never asked for from English",()=>{
  const sc=loadScreens({stage:4}); sc.t.S().cards["u1.1"]=sc.card(-1,3,6); sc.items["u1.1"].receptive=true; sc.env.audioDrill();
  assert.match(txt(sc.spy.view.body),/Learn a lesson first/); assert.equal(sc.spy.queue.flat().filter(Boolean).length,0);
  sc.items["u1.1"].receptive=false; sc.env.audioDrill(); assert.ok(sc.spy.queue.flat().filter(Boolean).length>0);
});
test("harakat: Progress shows tricky cards vowelled when marks are on, and the control saves the choice",()=>{
  for(const [hk,stage,want] of [["always",4,"شْلَوْنَكْ"],["auto",1,"شْلَوْنَكْ"],["never",1,"شلونك"],["auto",3,"شلونك"]]){
    const sc=loadScreens({harakat:hk,stage}); const me=uiEl("div"); me.id="me"; sc.env.rootEl=me; sc.t.S().cards["u1.1"]=Object.assign(sc.card(-1,3,6),{l:5});
    sc.env.renderMe(); const row=walk(me).find(n=>n.lang==="ar"&&/\bmid\b/.test(n.className)); assert.equal(txt(row),want);
    assert.deepEqual(sc.spy.widget.filter(w=>w[0]==="play"&&!["Hear kh","Hear gh"].includes(w[2])).map(w=>w[1]),["شلونك"]);
  }
  const sc=loadScreens({harakat:"auto",stage:1}); const me=uiEl("div"); me.id="me"; sc.env.rootEl=me; sc.env.renderMe();
  const sel=walk(me).find(n=>n.id==="set-harakat"); assert.ok(sel,"the control is there"); assert.deepEqual(sel.children.map(o=>[o.value,txt(o)]),[["auto","Auto"],["always","Always (stage 1 and 2 phrases)"],["never","Never"]]);
  assert.equal(sel.children.find(o=>o.selected).value,"auto"); sel.value="never"; sel.onchange(); assert.equal(sc.t.S().settings.harakat,"never"); assert.equal(sc.t.serialize().settings.harakat,"never");
  const ids=walk(me).filter(n=>n.tag==="select").map(n=>n.id); assert.ok(ids.indexOf("set-harakat")===ids.indexOf("set-translit")+1&&ids.indexOf("set-new")===ids.indexOf("set-harakat")+1,ids.join());
});
test("harakat: the memory-aid prompt for a tricky card is built from the plain spelling",()=>{
  const sc=loadScreens({harakat:"always",stage:1}); const me=uiEl("div"); me.id="me"; sc.env.rootEl=me; sc.t.S().cards["u1.1"]=Object.assign(sc.card(-1,3,6),{l:5});
  const asked=[]; sc.env.DIALECT="Gulf Arabic"; sc.env.SAMPLE={json:(q)=>{ asked.push(q); return new Promise(()=>{}); }}; sc.env.renderMe();
  press(byText(me,"Help me remember")); assert.equal(asked.length,1); assert.ok(asked[0].includes('"شلونك"')); assert.ok(!MARKS.test(asked[0]));
});

// native append() prints the text "null" for a null child: lessons, review answers and stories must never show that
const texts=root=>{ const out=[]; const go=n=>{ if(typeof n==="string") out.push(n); else if(n){ if(n._t) out.push(n._t); n.children.forEach(go); } }; go(root); return out; };
const junk=root=>texts(root).filter(t=>/^\s*(null|undefined|false|true)\s*$/.test(t));
const SCHOLARLY=/[āīūēōʿʼʾḥṣḍṭẓ]/iu;
const exactControls=root=>walk(root).filter(n=>n.className==="tr-control");
function plainScreen(root){
  for(const s of texts(root).concat(walk(root).map(n=>n.attrs["aria-label"]||""))) assert.ok(!SCHOLARLY.test(s),s);
}
test("pronunciation visibility follows all four settings in both styles on lesson cards and role-play answers",()=>{
  for(const trStyle of ["easy","detailed"]) for(const [translit,stage,mode] of [
    ["always",5,"always"],["tap",1,"tap"],["never",1,"never"],["auto",1,"always"],["auto",2,"tap"],["auto",3,"never"]
  ]){
    const sc=loadScreens({trStyle,translit,stage}); const {env,spy}=sc;
    const expected=trStyle==="easy"?"shlohnak":"shlōnak";
    const check=body=>{
      const reveal=byText(body,"Show pronunciation");
      assert.equal(Boolean(reveal),mode==="tap");
      if(mode==="tap"){ assert.ok(!txt(body).includes(expected)); press(reveal); }
      assert.equal(txt(body).includes(expected),mode!=="never");
    };
    const unit={...UNIT,dialogue:[UNIT.dialogue[0],{...UNIT.dialogue[0],who:"B"}]};
    env.openLesson(unit); check(spy.view.body);
    press(byText(spy.view.body,"Learn the phrases →")); press(byText(spy.view.body,"Next →")); check(spy.view.body);
    env.roleplay(unit); press(byText(spy.view.body,"Your turn →")); press(byText(spy.view.body,"Show the answer")); check(spy.view.body);
  }
});
test("reveal moves focus to the Easy toggle or the detailed text, and exact spelling is a separate native button",()=>{
  for(const trStyle of ["easy","detailed"]){
    const sc=loadScreens({trStyle,translit:"tap",autoplay:false});
    sc.env.openLesson(UNIT); const body=sc.spy.view.body;
    const arabic=walk(body).find(n=>n.className==="line-play");
    assert.equal(arabic.tagName,"BUTTON"); press(arabic); assert.deepEqual(sc.spy.say,["شلونك"]);
    const frozen=JSON.stringify(sc.t.serialize()), reveal=byText(body,"Show pronunciation"); press(reveal);
    if(trStyle==="detailed"){
      const line=walk(body).find(n=>n.className==="tr");
      assert.equal(txt(line),"shlōnak"); assert.ok(line.focused); assert.equal(line.attrs.tabindex,"-1");
    }else{
      const [toggle]=exactControls(body);
      assert.equal(toggle.tagName,"BUTTON"); assert.equal(toggle.type,"button"); assert.ok(toggle.focused);
      plainScreen(body); assert.match(toggle.attrs["aria-label"],/^shlohnak.*Show exact spelling/);
      press(toggle); assert.equal(txt(toggle),"shlōnak"); assert.match(toggle.attrs["aria-label"],/^shlōnak.*Show easy spelling/);
      press(toggle); assert.equal(txt(toggle),"shlohnak"); plainScreen(body);
    }
    assert.deepEqual(sc.spy.say,["شلونك"]); assert.equal(JSON.stringify(sc.t.serialize()),frozen);
  }
});
test("review keyboard activation of exact spelling does not reveal or grade the answer, and the spelling is carried into the answer",()=>{
  const sc=loadScreens({trStyle:"easy",translit:"tap",autoplay:false});
  const body=reviewOf(sc,"u1.1",sc.card(0,0,0));
  press(byText(body,"Show pronunciation")); const [toggle]=exactControls(body);
  vm.runInContext("this.reviewKey=keyHandler",sc.env);
  sc.env.reviewKey({key:"Enter",target:toggle,preventDefault(){ assert.fail("review took over Enter"); }});
  press(toggle);
  assert.equal(txt(toggle),"shlōnak"); assert.ok(byText(body,"Show answer"));
  press(byText(body,"Show answer")); assert.deepEqual(exactControls(body),[toggle]); assert.equal(txt(toggle),"shlōnak");
  const never=loadScreens({trStyle:"easy",translit:"never"});
  const hidden=reviewOf(never,"u1.s0",never.card(-1,3,6)); press(byText(hidden,"Check"));
  assert.ok(!txt(hidden).includes("salaama")); assert.ok(!byText(hidden,"Show pronunciation"));
});
test("review keeps focus on the Detailed pronunciation after Enter reveals the answer",()=>{
  const sc=loadScreens({trStyle:"detailed",translit:"tap",autoplay:false});
  const body=reviewOf(sc,"u1.1",sc.card(0,0,0));
  press(byText(body,"Show pronunciation"));
  const line=walk(body).find(n=>n.className==="tr"), doc=sc.env.document;
  assert.ok(line.focused); assert.equal(txt(line),"shlōnak");
  const remove=line.remove;
  line.remove=()=>{ remove(); if(doc.activeElement===line) doc.activeElement=null; };
  line.focus=()=>{ doc.activeElement=line; };
  line.focus();
  vm.runInContext("this.reviewKey=keyHandler",sc.env);
  let handled=false;
  sc.env.reviewKey({key:"Enter",target:line,preventDefault(){ handled=true; }});
  assert.ok(handled); assert.ok(walk(body).some(n=>n.className==="grades"));
  assert.equal(line.parent.hidden,false); assert.ok(doc.activeElement===line,"focus returns to the moved pronunciation line");
});
test("Today converts the next lesson and role-play labels, respecting the goal exception",()=>{
  const sc=loadScreens({trStyle:"easy"}); const unit=D.COURSE.find(u=>u.id==="s1u025"), except=D.COURSE.find(u=>u.id==="s5u069");
  sc.env.__set(sc.items,[unit],{}); sc.t.S().unitsDone[unit.id]="2026-11-25";
  sc.env.plan=()=>({reviews:[],allowNew:true}); sc.env.nextUnit=()=>({kind:"unit",unit});
  const speak=sc.env.todaySteps().find(s=>s.key==="speak"); assert.match(speak.desc,/Sayf's dad's car/);
  assert.match(sc.env.todaySteps()[1].desc,/Sayf's dad's car/);
  sc.env.nextUnit=()=>({kind:"unit",unit:except});
  assert.ok(sc.env.todaySteps()[1].desc.includes(except.goal));
});
test("lesson explanations use Easy spelling and hiding pronunciation leaves a usable wrong-answer message",()=>{
  const sc=loadScreens({trStyle:"easy",translit:"never"});
  const unit={...UNIT,tip:"Use shlōnak.",grammar:"The vowel ō.",culture:"Say salām.",
    items:UNIT.items.map((it,i)=>i===0?{...it,ar:"قهوة",tr:"gahwa ḥārra",note:"Say it with ḥalīb."}:it)};
  sc.env.openLesson(unit); const body=sc.spy.view.body;
  assert.match(txt(body),/Grammar: The vowel oh.*Tip: Use shlohnak.*Culture: Say salaam/s);
  press(byText(body,"Learn the phrases →"));
  assert.match(txt(body),/Say it with haleeb.*Gulf pronunciation differs/s);
  assert.doesNotMatch(txt(body),/gahwa haarra/); plainScreen(body);
  for(let k=0;k<3;k++) press(byText(body,"Next →"));
  press(byText(body,"Quick check →"));
  const english=walk(body).find(n=>n.className==="en"), item=unit.items.find(it=>it.en===txt(english));
  press(walk(body).find(n=>n.dataset.ar&&n.dataset.ar!==item.ar));
  assert.match(txt(body),/Not quite\./); assert.ok(!byText(body,"Show pronunciation")); plainScreen(body);
});
test("Stage 0 letters show distinct easy names and reveal their exact sounds only on request",()=>{
  const sc=loadScreens({trStyle:"easy",translit:"never"}); const sec=uiEl("div");
  const before=sc.t.S().updatedAt; sc.env.renderSounds(sec); plainScreen(sec);
  assert.equal(sc.t.serialize().seen.letters,1); assert.equal(sc.t.S().updatedAt,before);
  const names=walk(sec).filter(n=>n.className==="n").map(txt);
  assert.equal(names.length,28); assert.equal(new Set(names).size,28);
  for(const label of ["haa' · deep h","haa' · plain h","taa' · deep t","taa' · plain t"]) assert.ok(names.includes(label),label);
  assert.ok(txt(sec).includes("Easy spelling key")); assert.ok(txt(sec).includes("لا (laa)"));
  assert.deepEqual(sc.spy.widget.filter(w=>["Hear kh","Hear gh"].includes(w[2])),[["play","خالي","Hear kh"],["play","غالي","Hear gh"]]);
  const [toggle]=exactControls(sec); assert.equal(txt(toggle),"alif · aa"); press(toggle); assert.equal(txt(toggle),"alif · ā");
});
test("Stage 0 vowels and Gulf shifts explain contrasts that Easy spelling collapses",()=>{
  const sc=loadScreens({trStyle:"easy",translit:"never"});
  vm.runInContext('soundTab="vowels"',sc.env);
  const vowels=uiEl("div"); sc.env.renderSounds(vowels);
  const key=walk(vowels).find(n=>txt(n).startsWith("Long vowels:")&&n.tag==="p");
  assert.equal(txt(key),"Long vowels: ā → aa, ī → ee, ū → oo, ē → ay, ō → oh.");
  key.remove(); plainScreen(vowels);
  const rows=walk(vowels).filter(n=>n.className==="vowel").map(txt);
  assert.match(rows[9],/Standard Arabic: a \+ y.*one steady vowel.*bayt.*bayt, with a \+ y/);
  assert.match(rows[10],/Standard Arabic: a \+ w.*one steady vowel.*yohm.*yawm/);
  assert.match(rows[14],/sun letters.*ص ض ط ظ.*ish-shams/); assert.doesNotMatch(rows[14],/a \+ w/);
  vm.runInContext('soundTab="gulf"',sc.env);
  const gulf=uiEl("div"); sc.env.renderSounds(gulf); plainScreen(gulf);
  assert.match(txt(gulf),/ay \(a \+ y\).*ay \/ oh \(steady vowels\).*bayt \(a \+ y\).*bayt/);
  assert.match(txt(gulf),/shlohnak \/ shlohnich.*barooh/);
  const bayt=byText(gulf,"bayt"); press(bayt); assert.equal(txt(bayt),"bēt");
});
test("Stage 0 ear choices and feedback present distinct descriptions without scholarly lettering",()=>{
  for(const pair of D.PAIRS){
    const sc=loadScreens({trStyle:"easy"}); sc.env.PAIRS=[pair];
    vm.runInContext('soundTab="ear"; Math.random=()=>0.9',sc.env);
    const sec=uiEl("div"); sc.env.renderSounds(sec);
    const opts=walk(sec).filter(n=>n.dataset.w);
    assert.equal(opts.length,2);
    const labels=opts.map(n=>txt(n.children[1])); assert.equal(new Set(labels).size,2);
    if(pair[0][1]==="ṣayf"){ assert.ok(labels.some(x=>x.includes("deep s"))); assert.ok(labels.some(x=>x.includes("plain s"))); }
    if(pair[0][1]==="ʿayn"){ assert.ok(labels.some(x=>x.includes("throat sound"))); assert.ok(labels.some(x=>x.includes("short catch"))); }
    press(opts.find(n=>n.dataset.w===pair[0][0]));
    assert.match(txt(sec),/That was /); plainScreen(sec);
  }
});
test("numbers convert the introduction, choice captions and feedback and keep audio independent of spelling",()=>{
  const sc=loadScreens({trStyle:"easy",autoplay:false}); const sec=uiEl("div");
  sc.env.renderNumbers(sec); plainScreen(sec); assert.match(txt(sec),/khamsata 'ashar/);
  const tile=walk(sec).find(n=>n.className==="number"), audio=tile.firstElementChild, [exact]=exactControls(tile);
  assert.equal(audio.tagName,"BUTTON"); assert.notEqual(exact.parent,audio);
  press(audio); assert.deepEqual(sc.spy.say,["واحد"]); press(exact); assert.equal(txt(exact),"wāhid"); assert.deepEqual(sc.spy.say,["واحد"]);
  sc.env.NUMBERS[0][2]="arbaʼa"; // the wrong answer and the correct one share an easy caption
  assert.notEqual(sc.env.NUMBERS[0][2],sc.env.NUMBERS[3][2]);
  assert.equal(easy(sc.env.NUMBERS[0][2]),easy(sc.env.NUMBERS[3][2]));
  vm.runInContext("Math.random=()=>0.9",sc.env); sc.env.numbersDrill();
  const body=sc.spy.view.body; assert.match(txt(body),/arba'a/);
  const one=walk(body).find(n=>n.dataset.k==="one"), four=walk(body).find(n=>n.dataset.k==="four");
  press(one);
  assert.match(txt(body),/It's four arba'a/); plainScreen(body);
  assert.ok(one.classList.contains("wrong")); assert.ok(four.classList.contains("right"));
});
test("number drill pronunciation controls reveal and toggle choice spelling before grading",()=>{
  for(const translit of ["tap","always","never"]){
    const sc=loadScreens({trStyle:"easy",translit,autoplay:false});
    vm.runInContext("Math.random=()=>0.9",sc.env); sc.env.numbersDrill();
    const body=sc.spy.view.body, four=walk(body).find(n=>n.dataset.k==="four");
    if(translit==="never") assert.doesNotMatch(txt(body),/Show pronunciation|arba'a/);
    else{
      if(translit==="tap"){
        assert.doesNotMatch(txt(body),/arba'a/);
        press(byText(four.parent,"Show pronunciation"));
      }
      const exact=byText(four.parent,"arba'a");
      assert.ok(exact); assert.ok(!four.contains(exact));
      press(exact); assert.equal(txt(exact),"arbaʿa");
      press(exact); assert.equal(txt(exact),"arba'a");
      assert.ok(!byText(body,"Next"),"pronunciation controls do not submit an answer");
    }
    press(four); assert.match(txt(body),/Yes: four/); assert.ok(byText(body,"Next"));
  }
});
test("authored readings convert titles, English and question text while retaining the raw answer identity",()=>{
  const sc=loadScreens({trStyle:"easy",stage:5}), sec=uiEl("div"); sc.env.renderReading(sec);
  assert.match(txt(sec),/Children's Qur'an competition/); plainScreen(sec);
  const reading=D.READINGS.find(r=>r.id==="r4-15"); sc.env.openReading(reading);
  const body=sc.spy.view.body; assert.match(sc.spy.view.title,/Qur'an/);
  press(byText(body,"Show all English")); assert.match(txt(body),/whole Qur'an/); plainScreen(body);
  const mosque=D.READINGS.find(r=>r.id==="r3-09"); sc.env.openReading(mosque);
  const quiz=sc.spy.view.body; press(byText(quiz,"Questions →")); press(byText(quiz,mosque.questions[0][2])); const lineOf=(b,k)=>walk(b).find(n=>n.dataset&&n.attrs["data-l"]===String(k));
  assert.ok(!byText(quiz,"Next"),"an answer without its line isn't marked yet"); press(lineOf(quiz,mosque.questions[0][3][0])); press(byText(quiz,"Next")); assert.match(txt(quiz),/How many rak'as/);
  const r={...mosque,questions:[["What did they say?",["Shlōnak","Shlohnak"],"Shlōnak",[1]],["And then?",["Shlōnak","Shlohnak"],"Shlōnak",[2,3]],["Last?",["Shlōnak","Shlohnak"],"Shlōnak",[2]],["Really?",["Shlōnak","Shlohnak"],"Shlōnak",[2]]]};
  sc.env.openReading(r); const answer=sc.spy.view.body; press(byText(answer,"Questions →"));
  const choices=()=>walk(answer).filter(n=>n.dataset.o);
  assert.deepEqual(choices().map(txt),["Shlohnak","Shlohnak"]);
  press(lineOf(answer,1)); assert.match(txt(answer),/Pick an answer first/);
  press(choices().find(n=>n.dataset.o==="Shlohnak")); press(lineOf(answer,1)); assert.match(txt(answer),/Right line\. Answer: Shlohnak/); plainScreen(answer);
  press(byText(answer,"Next"));
  press(choices().find(n=>n.dataset.o==="Shlōnak")); press(lineOf(answer,3)); assert.ok(walk(answer).some(n=>n.className==="feedback ok"));
  press(byText(answer,"Next")); press(choices().find(n=>n.dataset.o==="Shlōnak")); press(lineOf(answer,0)); assert.match(txt(answer),/another line proves it/);
  press(byText(answer,"Next")); press(byText(answer,"I don't know")); press(byText(answer,"Next")); assert.match(txt(answer),/1 of 4 right, with the line that proves it/);
});
const gulfRow=gulf=>({id:"m.0",unit:"msa",stage:"msa",msaTrack:true,ar:"ماء",tr:"maa",en:"water",gulf});
const msaAnswer=gulf=>{ const sc=loadScreens({harakat:"never",stage:3}); sc.items["m.0"]=gulfRow(gulf); return reviewOf(sc,"m.0",sc.card(0,0,0)); };
test("a lesson without grammar or culture shows no stray null text, and still shows title, tip and dialogue",()=>{
  const sc=loadScreens({harakat:"never"}); sc.env.openLesson(UNIT); const body=sc.spy.view.body, all=texts(body);
  assert.deepEqual(junk(body),[]);
  assert.ok(all.includes("Greetings")&&all.includes("Tip: t"),all.join("|"));
  assert.ok(!all.some(t=>/^(Grammar|Culture):/.test(t)));
  assert.deepEqual(sc.shown(body),["شلونك","زين"]);
});
test("a lesson with grammar and culture shows the Grammar chip and the Culture note",()=>{
  const sc=loadScreens(); sc.env.openLesson(Object.assign({},UNIT,{grammar:"past tense",culture:"Greet first"})); const body=sc.spy.view.body, all=texts(body);
  assert.deepEqual(junk(body),[]); assert.ok(all.includes("Grammar: past tense")&&all.includes("Culture: Greet first")&&all.includes("Tip: t"),all.join("|"));
});
test("a fuṣḥā review answer shows no null text, whatever the gulf field holds",()=>{
  for(const g of ["","  ","G?","M x","nonsense"]){ const body=msaAnswer(g); assert.deepEqual(junk(body),[],JSON.stringify(g)); assert.ok(!texts(body).some(t=>/^Gulf speech/.test(t))); assert.ok(texts(body).includes("water")); }
  assert.ok(texts(msaAnswer("G=")).includes("Gulf speech uses this word too."));
  assert.ok(walk(msaAnswer("G~ maay")).some(n=>n.className==="msa"&&txt(n)==="Gulf speech says it: maay"));
  const m=msaAnswer("M مي maay"); assert.deepEqual(junk(m),[]); assert.ok(texts(m).includes("Gulf speech uses ")&&texts(m).includes("maay")&&texts(m).includes(" instead."),texts(m).join("|"));
});
test("the AI story shows no null text for a plain story and the fuṣḥā chip only for a fuṣḥā one",async()=>{
  for(const [rand,chip] of [[0.9,false],[0.1,true]]){
    const sc=loadScreens({stage:3}); vm.runInContext("Math.random=()=>"+rand,sc.env); sc.env.DIALECT="Gulf Arabic"; sc.env.knownList=()=>"";
    sc.env.SAMPLE={json:async()=>({title:"The market",lines:[{ar:"هلا",tr:"hala",en:"hi"}],question:{q:"Who?",options:["a","b","c"],answer:"a"},new_words:[]})};
    const sec=uiEl("div"); sc.env.renderStory(sec); press(byText(sec,"Write me a story")); await tick();
    const all=texts(sec); assert.ok(all.includes("The market"),all.join("|")); assert.deepEqual(junk(sec),[]);
    assert.equal(all.some(t=>/^Standard Arabic story/.test(t)),chip);
  }
});
test("Talk converts replies, hints, corrections and word labels without changing the learner message or saved word",async()=>{
  const sc=loadScreens({trStyle:"easy"}), sec=talkOf(sc), asked=[];
  const word={ar:"سلام",tr:"salām",en:"the greeting salām"};
  sc.env.SAMPLE={json:async prompt=>{ asked.push(prompt); return {arabic:"هلا",translit:"Ḥayyāk",english:"The greeting salām.",
    hint:"Check shlōnak.",correction:"Use shlōnich.",new_words:[word]}; }};
  sc.env.renderTalk(); plainScreen(sec);
  const input=byId(sec,"chat-input"); input.value="I typed ḥayyāk";
  await walk(sec).find(n=>n.tag==="form").onsubmit({preventDefault(){}});
  assert.match(asked[0],/Learner: I typed ḥayyāk/); assert.match(asked[0],/Accept Easy spelling/);
  const messages=walk(sec).filter(n=>n.className==="msg ");
  assert.ok(txt(sec).includes("I typed ḥayyāk"));
  const reply=messages.at(-1);
  assert.match(txt(reply),/Hayyaak.*the greeting salaam/is); assert.match(txt(reply),/Check shlohnak/);
  press(byText(reply,"Show the Gulf version")); assert.match(txt(reply),/Use shlohnich/); plainScreen(reply);
  press(byText(reply,"+ سلام (the greeting salaam)"));
  assert.equal(sc.t.serialize().custom[0].tr,word.tr); assert.equal(sc.t.serialize().custom[0].en,word.en);
});
test("Make a sentence displays Easy prompts and feedback and submits the original question and answer to AI",async()=>{
  const sc=loadScreens({trStyle:"easy"}), sec=talkOf(sc), asked=[];
  const q={english:"Greet Ḥamad.",hint:"Start with salām."};
  const r={verdict:"close",hint:"Check ḥayyāk.",best:{ar:"حياك",tr:"ḥayyāk"},explanation:"Try ḥayyāk with a long ā."};
  sc.env.SAMPLE={json:async prompt=>{ asked.push(prompt); return asked.length===1?q:r; }};
  sc.env.renderPractice(sec); await tick();
  assert.match(txt(sec),/Greet Hamad.*Start with salaam/s); plainScreen(sec);
  const input=byId(sec,"practice-input"); input.value="ḥayyaak";
  press(byText(sec,"Check")); await tick();
  assert.match(asked[1],/translate: "Greet Ḥamad\.". They wrote: "ḥayyaak"/);
  assert.match(asked[1],/Accept Easy spelling/); assert.match(txt(sec),/Close\. Check hayyaak/);
  press(byText(sec,"Show the answer")); assert.match(txt(sec),/Try hayyaak with a long aa/); plainScreen(sec);
  press(byText(sec,"+ Add to my cards"));
  assert.equal(sc.t.serialize().custom[0].tr,r.best.tr); assert.equal(sc.t.serialize().custom[0].en,q.english);
});
test("the AI story converts all learner-facing prose and grades the original answer",async()=>{
  const sc=loadScreens({trStyle:"easy",stage:3}), sec=talkOf(sc); vm.runInContext("Math.random=()=>0.1",sc.env);
  sc.env.SAMPLE={json:async()=>({title:"Ḥamad",lines:[{ar:"سلام",tr:"salām",en:"He says salām."}],
    question:{q:"Who said salām?",options:["Ḥamad","Sēf","Sayf"],answer:"Sēf"},new_words:[{ar:"سلام",tr:"salām",en:"the greeting salām"}]})};
  sc.env.renderStory(sec); press(byText(sec,"Write me a story")); await tick();
  assert.match(txt(sec),/Hamad.*Standard Arabic story.*salaam/s);
  press(byText(sec,"English")); assert.match(txt(sec),/He says salaam\.?.*Who said salaam/s);
  assert.ok(byText(sec,"Hamad")); assert.equal(easy("Sēf"),easy("Sayf"));
  press(byText(sec,"Sayf")); assert.match(txt(sec),/Answer: Sēf/); plainScreen(walk(sec).find(n=>n.className==="panel dialogue"));
  press(byText(sec,"+ سلام (the greeting salaam)")); assert.equal(sc.t.serialize().custom[0].tr,"salām");
});
test("AI story quiz distinguishes colliding Easy labels and grades each original choice",async()=>{
  const sc=loadScreens({trStyle:"easy"}), sec=talkOf(sc);
  sc.env.SAMPLE={json:async()=>({lines:[],question:{q:"Who?",options:["Sēf","Sayf","Ḥamad","Sayf"],answer:"Sēf"}})};
  sc.env.renderStory(sec); press(byText(sec,"Write me a story")); await tick();
  const choices=()=>walk(sec).find(n=>n.className==="options").children.map(txt);
  assert.deepEqual(choices(),["Sēf","Sayf","Hamad"]);
  press(byText(sec,"Sayf")); assert.match(txt(sec),/Answer: Sēf/); assert.ok(byText(sec,"Sayf").classList.contains("wrong"));
  press(byText(sec,"Another story")); await tick();
  press(byText(sec,"Sēf")); assert.match(txt(sec),/Right/); assert.ok(byText(sec,"Sēf").classList.contains("right"));
});
test("AI story quizzes require a valid answer and discard blank or non-string options",async()=>{
  for(const answer of [undefined,null,""," ","Two",1]){
    const sc=loadScreens(), sec=talkOf(sc);
    sc.env.SAMPLE={json:async()=>({lines:[],question:{q:"Which one?",options:[null,"One",1],answer}})};
    sc.env.renderStory(sec); press(byText(sec,"Write me a story")); await tick();
    assert.ok(texts(sec).includes("Play the story")); assert.ok(!texts(sec).includes("Which one?"));
    assert.ok(!walk(sec).some(n=>n.className==="options"));
  }
  const sc=loadScreens(), sec=talkOf(sc);
  sc.env.SAMPLE={json:async()=>({lines:[],question:{q:"Which one?",options:[null,""," ",1,"One"],answer:"One"}})};
  sc.env.renderStory(sec); press(byText(sec,"Write me a story")); await tick();
  assert.deepEqual(walk(sec).find(n=>n.className==="options").children.map(txt),["One"]);
});
test("AI story quiz combines canonically equivalent options and accepts the normalized answer",async()=>{
  for(const trStyle of ["easy","detailed"]){
    const sc=loadScreens({trStyle}), sec=talkOf(sc);
    sc.env.SAMPLE={json:async()=>({lines:[],question:{q:"Who?",options:["\u1e62ayf","S\u0323ayf","Sayf"],answer:"S\u0323ayf"}})};
    sc.env.renderStory(sec); press(byText(sec,"Write me a story")); await tick();
    assert.deepEqual(walk(sec).find(n=>n.className==="options").children.map(txt),["\u1e62ayf","Sayf"]);
    const right=byText(sec,"\u1e62ayf"); press(right);
    assert.ok(right.classList.contains("right")); assert.ok(texts(sec).includes("Right"));
  }
});
test("Progress converts the memory hook and example while sending the saved transliteration to AI",async()=>{
  const sc=loadScreens({trStyle:"easy"}), me=uiEl("div"), asked=[]; me.id="me"; sc.env.rootEl=me; sc.env.DIALECT="Gulf Arabic";
  sc.env.SAMPLE={json:async q=>{ asked.push(q); return {hook:"Imagine shlōnak.",example_ar:"شلونك",example_tr:"shlōnak",example_en:"The word shlōnak."}; }};
  sc.t.S().cards["u1.1"]={...sc.card(-1,3,6),l:5}; sc.env.renderMe();
  assert.match(txt(me),/Standard Arabic words in rotation.*shlohnak/s); plainScreen(me);
  press(byText(me,"Help me remember")); await tick();
  assert.match(asked[0],/\(shlōnak\)/); assert.match(txt(me),/Imagine shlohnak.*The word shlohnak/s); plainScreen(me);
  assert.equal(exactControls(me).length,2);
  const style=byId(me,"set-tr-style"), before=sc.t.S().updatedAt; style.value="detailed"; style.onchange();
  assert.equal(sc.t.serialize().settings.trStyle,"detailed"); assert.equal(sc.t.S().updatedAt,before);
  const chosenAt=sc.t.serialize().settings.trStyleAt; assert.ok(chosenAt>0);
  assert.ok(byId(me,"set-tr-style").focused); assert.match(txt(me),/shlōnak/);
  const visibility=byId(me,"set-translit"); visibility.value="never"; visibility.onchange();
  assert.equal(sc.t.serialize().settings.trStyleAt,chosenAt);
  assert.ok(sc.t.S().updatedAt>before);
  assert.ok(byId(me,"set-translit").focused); assert.doesNotMatch(txt(me),/shlōnak/);
});
test("changing only spelling syncs through both stores without reverting a newer autoplay choice",async()=>{
  const a={updatedAt:10,settings:{autoplay:true,trStyle:"easy",trStyleAt:10}}, b={...a,updatedAt:20,settings:{...a.settings,autoplay:false}};
  for(const backend of ["account","github"]){
    const db=fakeDb({[P+"progress"]:L.splitProgress(b).meta}), hub=hubWith(b);
    const sc=loadScreens({ui:backend==="github"?{pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}}:{}}), {t,env}=sc;
    if(backend==="account") t.use(db,"u1");
    t.setS(a); const me=uiEl("div"); me.id="me"; env.rootEl=me; env.renderMe();
    const style=byId(me,"set-tr-style"); style.value="detailed"; style.onchange();
    assert.equal(t.S().updatedAt,10); assert.equal(JSON.parse(t.store.get(KEY)).settings.trStyle,"detailed");
    const merged=L.mergeProgress(t.serialize(),b);
    assert.equal(merged.settings.autoplay,false); assert.equal(merged.settings.trStyle,"detailed");
    t.runTimers(); await tick();
    const meta=backend==="account"?db.m.get(P+"progress"):hub.json("progress.json");
    assert.equal(meta.updatedAt,20); assert.equal(meta.settings.autoplay,false); assert.equal(meta.settings.trStyle,"detailed");
  }
});
test("a restored unsafe spelling timestamp is unranked and the next Detailed choice wins",async()=>{
  const backup={updatedAt:10,cards:{},settings:{trStyle:"easy",trStyleAt:9007199254740992}};
  const sc=loadScreens({trStyle:"easy"}), {t,env}=sc, me=uiEl("div"); me.id="me"; env.rootEl=me; env.renderMe();
  const file=byId(me,"import-file"); file.files=[{size:100,text:async()=>JSON.stringify({app:"harf-gulf",state:backup})}];
  const before=L.mergeProgress(t.serialize(),t.serialize()).settings.trStyleAt;
  file.onchange(); await tick(); press(byText(me,"Restore it"));
  assert.equal(t.S().settings.trStyleAt,before); // the device's own valid choice keeps its exact stamp
  const style=byId(me,"set-tr-style"); style.value="detailed"; style.onchange();
  assert.ok(Number.isSafeInteger(t.S().settings.trStyleAt));
  for(const m of [L.mergeProgress(backup,t.serialize()),L.mergeProgress(t.serialize(),backup)]) assert.equal(m.settings.trStyle,"detailed");
});
test("a restored far-future spelling timestamp is unranked and the next Detailed choice wins",async()=>{
  const backup={updatedAt:10,cards:{},settings:{trStyle:"easy",trStyleAt:Number.MAX_SAFE_INTEGER}};
  const sc=loadScreens({trStyle:"easy"}), {t,env}=sc, me=uiEl("div"); me.id="me"; env.rootEl=me; env.renderMe();
  const file=byId(me,"import-file"); file.files=[{size:100,text:async()=>JSON.stringify({app:"harf-gulf",state:backup})}];
  const before=L.mergeProgress(t.serialize(),t.serialize()).settings.trStyleAt;
  file.onchange(); await tick(); press(byText(me,"Restore it"));
  const restored=t.serialize(); assert.equal(restored.settings.trStyleAt,before);
  const style=byId(me,"set-tr-style"); style.value="detailed"; style.onchange();
  for(const m of [L.mergeProgress(restored,t.serialize()),L.mergeProgress(t.serialize(),restored)]) assert.equal(m.settings.trStyle,"detailed");
  t.on.storage({key:KEY,newValue:JSON.stringify(backup)}); assert.equal(t.S().settings.trStyle,"detailed");
});
test("a restored bad spelling stamp stays unranked on a device with no choice of its own",async()=>{
  for(const at of [9007199254740992,Number.MAX_SAFE_INTEGER]){
    const backup={updatedAt:10,cards:{},settings:{trStyle:"easy",trStyleAt:at}};
    const sc=loadScreens(), {t,env}=sc, me=uiEl("div"); t.setS({settings:{harakat:"auto",autoplay:true,translit:"always"}}); assert.equal(t.serialize().settings.trStyle,undefined); me.id="me"; env.rootEl=me; env.renderMe();
    const file=byId(me,"import-file"); file.files=[{size:100,text:async()=>JSON.stringify({app:"harf-gulf",state:backup})}];
    file.onchange(); await tick(); press(byText(me,"Restore it"));
    assert.equal(t.serialize().settings.trStyleAt,null); assert.equal(L.cleanSaved(t.serialize(),Date.now()).settings.trStyleAt,null);
  }
});
test("the next spelling choice uses the corrected clock in an open tab",()=>{
  const {t,env}=loadScreens(), me=uiEl("div"), at=Date.UTC(2026,4,2,12);
  me.id="me"; env.rootEl=me; env.__now=at+60*DAY; vm.runInContext("Date.now=()=>__now",env); env.renderMe();
  const choose=v=>{ const style=byId(me,"set-tr-style"); style.value=v; style.onchange(); };
  choose("easy"); assert.equal(t.S().settings.trStyleAt,env.__now);
  env.__now=at;
  choose("detailed"); assert.equal(t.serialize().settings.trStyleAt,at);
  assert.equal(L.cleanSaved(t.serialize(),at).settings.trStyleAt,at);
  choose("easy"); assert.equal(t.serialize().settings.trStyleAt,at+1);
});
test("review displays a saved custom word and both Standard Arabic row variants through the pronunciation setting",()=>{
  for(const [gulf,expected] of [["G~ shlōnak","shlohnak"],["M الحين il-ḥīn","il-heen"]]){
    const sc=loadScreens({trStyle:"easy"});
    sc.items["m.0"]={...gulfRow(gulf),tr:"ṣifr",en:"zero, ṣifr"};
    const body=reviewOf(sc,"m.0",sc.card(0,0,0)); press(byText(body,"Show answer"));
    assert.ok(byText(body,expected)); assert.match(txt(body),/sifr.*zero, sifr/s); plainScreen(body);
  }
  const sc=loadScreens({trStyle:"easy",translit:"tap"});
  sc.env.addCustom({ar:"حياك",tr:"ḥayyāk",en:"welcome"});
  const [word]=sc.t.S().custom, body=reviewOf(sc,word.id,sc.card(0,0,0));
  press(byText(body,"Show answer")); assert.doesNotMatch(txt(body),/hayyaak/);
  press(byText(body,"Show pronunciation")); assert.ok(byText(body,"hayyaak")); plainScreen(body);
  assert.equal(sc.t.serialize().custom[0].tr,"ḥayyāk");
});
test("grammar and hands-free drill use Easy spelling and keep exact spelling on a separate action",()=>{
  const sc=loadScreens({trStyle:"easy"}), sec=uiEl("div");
  sc.env.renderGrammar(sec); plainScreen(sec); assert.match(txt(sec),/Verbs with a long aa/); assert.ok(exactControls(sec).length>0);
  sc.t.S().cards["u1.1"]=sc.card(-1,3,6); sc.env.audioDrill();
  const [toggle]=exactControls(sc.spy.view.body); assert.equal(txt(toggle),"shlohnak");
  press(toggle); assert.equal(txt(toggle),"shlōnak");
});
test("guard: no screen the harness can reach shows a bare null or undefined",async()=>{
  const sc=loadScreens({harakat:"always",stage:3}); const {env,spy}=sc, seen=[];
  const check=what=>{ const j=junk(spy.view.body); if(j.length) seen.push(what+": "+j); };
  env.openLesson(UNIT); check("lesson 1"); press(byText(spy.view.body,"Learn the phrases →")); check("lesson 2");
  for(let k=0;k<4;k++){ press(byText(spy.view.body,k<3?"Next →":"Quick check →")); check("lesson step "+k); }
  env.roleplay(UNIT); check("role-play A"); press(byText(spy.view.body,"Your turn →")); check("role-play B");
  for(const card of [sc.card(0,0,0),sc.card(1,2,3),sc.card(2,3,5),sc.card(-1,3,6)]) for(const id of ["u1.1","u1.3","u1.s0"]){ sc.t.S().cards[id]=card; env.startReview(null); check("review "+id+" "+JSON.stringify(card)); }
  sc.items["m.0"]=gulfRow("G="); sc.t.S().cards={"m.0":sc.card(0,0,0)}; env.startReview(null); check("review msa");
  sc.t.S().cards={"u1.1":sc.card(-1,3,6)}; env.audioDrill(); check("drill");
  const me=uiEl("div"); me.id="me"; env.rootEl=me; sc.t.S().cards["u1.1"]=Object.assign(sc.card(-1,3,6),{l:5}); env.renderMe(); if(junk(me).length) seen.push("progress: "+junk(me));
  assert.deepEqual(seen,[]);
});

test("typing boxes: chat and sentence boxes follow the text's direction with autocorrect and autocapitalise off, as attributes; the topic box follows direction",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); sc.env.SAMPLE={json:async()=>({english:"I want coffee",hint:"abi"})};
  const want={dir:"auto",autocapitalize:"off",autocorrect:"off",spellcheck:"false"}, has=(n)=>Object.fromEntries(Object.keys(want).map(k=>[k,n.attrs[k]]));
  sc.env.renderTalk(); assert.deepEqual(has(byId(sec,"chat-input")),want);
  vm.runInContext('talkMode="practice"',sc.env); sc.env.renderTalk(); await tick(); assert.deepEqual(has(byId(sec,"practice-input")),want);
  sc.env.generateUnit(6,null,()=>{}); const topic=byId(sc.spy.view.body,"topic-input"); assert.equal(topic.attrs.dir,"auto"); assert.equal(topic.attrs.autocorrect,undefined);
});
test("redraw: a chat draft survives the Talk tab being drawn again, and sending clears it",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); sc.env.SAMPLE={json:()=>new Promise(()=>{})};
  sc.env.renderTalk(); const inp=byId(sec,"chat-input"); inp.value="شلونك"; inp.oninput();
  sc.env.renderTalk(); assert.equal(byId(sec,"chat-input").value,"شلونك");
  walk(sec).find(n=>n.tag==="form").onsubmit({preventDefault(){}}); sc.env.renderTalk(); assert.equal(byId(sec,"chat-input").value,"");
});
test("redraw: sentence practice keeps its sentence, your answer and your tries, and asks for no new sentence",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); let asks=0, give; sc.env.SAMPLE={json:()=>{ asks++; return new Promise(r=>{ give=r; }); }};
  vm.runInContext('talkMode="practice"',sc.env); sc.env.renderTalk(); sc.env.renderTalk(); // redrawn while the sentence is still coming
  give({english:"I want coffee",hint:"abi"}); await tick(); assert.equal(asks,1); assert.ok(texts(sec).includes("I want coffee"));
  const inp=byId(sec,"practice-input"); inp.value="ابي قهوة"; inp.oninput(); sc.env.renderTalk(); await tick();
  assert.equal(asks,1); assert.ok(texts(sec).includes("I want coffee")); assert.equal(byId(sec,"practice-input").value,"ابي قهوة");
});

// the speech-out section against a fake speechSynthesis. fire: "end" (starts then ends), "start" (starts, never ends), "error", "none" (nothing ever fires)
function loadSpeech({translit="always",voices=[{lang:"ar-SA"}],engine=true,fire="end",store,quietCancel=false,throwSpeak=false}={}){
  const t=loadUi({store}), env=t.env, note=uiEl("p"), spoken=[], cancels=[], announced=[]; note.hidden=true; let cur=null; env.announce=x=>{ announced.push(x); };
  env.document.createElement=uiEl; env.$=s=>s==="#voice-note"?note:s==="#sync-note"?t.note:null;
  env.SpeechSynthesisUtterance=function(text){ this.text=text; };
  if(engine) env.window.speechSynthesis={getVoices:()=>voices,addEventListener(){},cancel(){ cancels.push(1); if(!quietCancel&&cur&&cur.onerror) cur.onerror({error:"interrupted"}); cur=null; },
    speak(u){ if(throwSpeak) throw new Error("boom"); cur=u; spoken.push(u.text); if(fire==="end"){ u.onstart&&u.onstart(); u.onend(); } else if(fire==="start") u.onstart&&u.onstart(); else if(fire==="error") u.onerror({error:"synthesis-failed"}); }};
  vm.runInContext(`function showTr(){ return "${translit}"; }`+cut("const trHidden=","// ===== speech out")+cut("const ap=","const SVG=")+cut("const synth=","// ===== speech in")+";function pauseRec(){} /* the record widget is not loaded here */ this.__tts=x=>{ TTS=x; pickVoices(); }; Object.assign(this,{VOICE_NONE,VOICE_NOAR,VOICE_STALL});",env);
  return {t,env,note,spoken,cancels,announced,run:async()=>{ for(let i=0;i<4;i++){ t.runTimers(); await tick(); } }};
}
test("audio: a voice that never answers is given up on, the queue carries on, and one line says so",async()=>{
  const s=loadSpeech({fire:"none"}); let done; s.env.sayQueue([{text:"هلا"},{pause:400},{text:"زين"}]).then(r=>{ done=r; });
  await s.run(); assert.equal(done,true); assert.deepEqual(s.spoken,["هلا","زين"]);
  assert.equal(s.note.hidden,false); assert.ok(txt(s.note).startsWith(s.env.VOICE_STALL));
  const e=loadSpeech({fire:"error"}); await e.env.say("هلا"); assert.ok(txt(e.note).startsWith(e.env.VOICE_STALL),"an error before it starts is the same");
});
test("audio: a voice that starts is never cut off or reported, and an interrupted line is not a failure",async()=>{
  const s=loadSpeech({fire:"start"}); let done=false; s.env.say("هلا").then(()=>{ done=true; }); await s.run(); assert.equal(done,true); assert.equal(s.note.hidden,true);
  const i=loadSpeech({fire:"none"}); i.env.say("هلا"); i.env.say("زين"); await tick(); assert.equal(i.note.hidden,true,"the second tap interrupted the first");
  const ok=loadSpeech(); await ok.env.say("هلا"); assert.equal(ok.note.hidden,true);
});
test("audio: no speech engine and no Claude voice shows one line at load, and play goes on at once; the claude.ai voice clears it",async()=>{
  const s=loadSpeech({engine:false}); assert.ok(txt(s.note).startsWith(s.env.VOICE_NONE)); await s.env.say("هلا");
  s.env.__tts({speak:async()=>{},stop:async()=>{}}); assert.equal(s.note.hidden,true);
});
test("audio: the Claude voice that never finishes is given up on too (claude.ai build)",async()=>{
  const s=loadSpeech({voices:[]}); s.env.__tts({speak:()=>new Promise(()=>{}),stop:async()=>{}}); let done=false;
  s.env.say("هلا").then(()=>{ done=true; }); await s.run(); assert.equal(done,true); assert.ok(txt(s.note).startsWith(s.env.VOICE_STALL));
});
test("voice notice: Hide keeps it hidden on this device after a reload, and it is not part of progress",async()=>{
  const s=loadSpeech({voices:[{lang:"en-GB"}]}); assert.ok(txt(s.note).startsWith(s.env.VOICE_NOAR)); const before=JSON.stringify(s.t.serialize());
  press(byText(s.note,"Hide")); assert.equal(s.note.hidden,true); assert.equal(s.t.store.get(KEY+"-voice"),"hidden"); assert.equal(JSON.stringify(s.t.serialize()),before);
  const r=loadSpeech({voices:[{lang:"en-GB"}],fire:"none",store:s.t.store}); assert.equal(r.note.hidden,true); r.env.say("هلا"); await r.run(); assert.equal(r.note.hidden,true);
});

// fix round 1
const talkSend=(sec,text)=>{ const f=walk(sec).find(n=>n.tag==="form"); const i=byId(sec,"chat-input"); i.value=text; i.oninput(); return f.onsubmit({preventDefault(){}}); };
const typeIn=(sec,id,text)=>{ const i=byId(sec,id); i.value=text; i.oninput(); return i; };
test("dictation: dictated text reaches the draft, survives a redraw, and a dictation left over from before the redraw writes nowhere",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); sc.env.SAMPLE={json:()=>new Promise(()=>{})}; let stopped=0;
  vm.runInContext("DICT=null",sc.env); sc.env.__dict={start:async()=>{},stop:async()=>{ stopped++; }}; vm.runInContext("DICT=this.__dict",sc.env);
  sc.env.renderTalk(); const old=byId(sec,"chat-input"); walk(sec).find(n=>n.attrs["aria-label"]==="Dictate in Arabic").onclick();
  const sink=vm.runInContext("dictSink",sc.env); sink.final="مرحبا"; sink.update();
  sc.env.renderTalk(); assert.equal(byId(sec,"chat-input").value.trim(),"مرحبا"); assert.equal(stopped,1); assert.equal(vm.runInContext("dictSink",sc.env),null);
  old.value=""; sink.final="مرحبا بك"; sink.update(); assert.equal(old.value,""); assert.equal(byId(sec,"chat-input").value.trim(),"مرحبا");
});
test("dictation: dictated text in the sentence box reaches the practice draft",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); sc.env.SAMPLE={json:async()=>({english:"I want coffee",hint:"abi"})};
  sc.env.__dict={start:async()=>{},stop:async()=>{}}; vm.runInContext("DICT=this.__dict; talkMode='practice'",sc.env);
  sc.env.renderTalk(); await tick(); walk(sec).find(n=>n.attrs["aria-label"]==="Dictate in Arabic").onclick();
  const sink=vm.runInContext("dictSink",sc.env); sink.final="ابي قهوة"; sink.update(); sc.env.renderTalk(); await tick();
  assert.equal(byId(sec,"practice-input").value.trim(),"ابي قهوة");
});
test("scenario buttons: the starter text is the draft even when a reply is still on its way",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); sc.env.SAMPLE={json:()=>new Promise(()=>{})};
  sc.env.renderTalk(); talkSend(sec,"hi"); const form=walk(sec).find(n=>n.tag==="form"); form.requestSubmit=()=>form.onsubmit({preventDefault(){}});
  press(byText(sec,"Order at a café")); sc.env.renderTalk();
  assert.equal(byId(sec,"chat-input").value,"Let's role-play: order at a café. You start.");
});
test("chat errors: a failed send puts the text back and it survives a redraw; Try again does too",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); sc.env.SAMPLE={json:async()=>{ throw new Error("x"); }};
  sc.env.renderTalk(); await talkSend(sec,"hello"); assert.equal(byId(sec,"chat-input").value,"hello"); sc.env.renderTalk(); assert.equal(byId(sec,"chat-input").value,"hello");
  const sc2=loadScreens(), sec2=talkOf(sc2); sc2.env.SAMPLE={json:async()=>({arabic:"زين",translit:"zēn",english:"good",correction:"c",hint:"h"})};
  sc2.env.renderTalk(); await talkSend(sec2,"bad"); assert.equal(byId(sec2,"chat-input").value,"");
  press(byText(sec2,"Try again")); assert.equal(byId(sec2,"chat-input").value,"bad"); sc2.env.renderTalk(); assert.equal(byId(sec2,"chat-input").value,"bad");
});
test("chat: a reply that lands after the Talk tab was redrawn is on screen, and the redrawn Send stays off until it arrives",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); let ok; vm.runInContext('currentTab="talk"',sc.env); sc.env.SAMPLE={json:()=>new Promise(r=>{ ok=r; })};
  sc.env.renderTalk(); const sent=talkSend(sec,"hello"); sc.env.renderTalk();
  const send=()=>walk(sec).find(n=>n.tag==="button"&&txt(n)==="Send"); assert.equal(send().disabled,true,"Send is off in the redrawn form while the reply is awaited");
  const before=walk(sec).filter(n=>n.tag==="form").length; walk(sec).find(n=>n.tag==="form").onsubmit({preventDefault(){}}); await tick(); assert.equal(vm.runInContext("chatLog.length",sc.env),1,"no second send");
  ok({arabic:"زين",translit:"zēn",english:"good"}); await sent;
  assert.ok(texts(sec).includes("good"),texts(sec).join("|")); assert.equal(before,1); assert.equal(send().disabled,false);
  // not redrawn when the learner has gone to another tab
  const sc2=loadScreens(), sec2=talkOf(sc2); let ok2; sc2.env.SAMPLE={json:()=>new Promise(r=>{ ok2=r; })}; vm.runInContext('currentTab="talk"',sc2.env);
  sc2.env.renderTalk(); const s2=talkSend(sec2,"hi"); vm.runInContext('currentTab="today"',sc2.env); sc2.env.renderTalk(); ok2({arabic:"زين",translit:"zēn",english:"good"}); await s2; assert.ok(!texts(sec2).includes("good"));
});
test("chat errors: a send that fails after a redraw writes to the box on screen, and never over a newer draft",async()=>{
  for(const newer of [null,"newer"]){
    const sc=loadScreens(), sec=talkOf(sc); let fail; sc.env.SAMPLE={json:()=>new Promise((_,rej)=>{ fail=rej; })};
    sc.env.renderTalk(); const sent=talkSend(sec,"hello"); sc.env.renderTalk(); const now=byId(sec,"chat-input"); if(newer) typeIn(sec,"chat-input",newer);
    fail(new Error("x")); await sent; assert.equal(byId(sec,"chat-input"),now); assert.equal(now.value,newer||"hello"); sc.env.renderTalk(); assert.equal(byId(sec,"chat-input").value,newer||"hello");
  }
});
const PRACTICE_OK={verdict:"correct",best:{ar:"ابي قهوة",tr:"abi gahwa"},explanation:"ok"};
test("practice: tries are kept across a redraw, so the second check reveals the answer",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); const replies=[{english:"I want coffee",hint:"abi"},{verdict:"wrong",hint:"h",best:{ar:"ابي قهوة",tr:"abi gahwa"},explanation:"e"}]; let n=0;
  sc.env.SAMPLE={json:async()=>replies[Math.min(n++,1)]}; vm.runInContext('talkMode="practice"',sc.env); sc.env.renderTalk(); await tick();
  typeIn(sec,"practice-input","x"); press(byText(sec,"Check")); await tick(); assert.equal(vm.runInContext("practiceTries",sc.env),1);
  sc.env.renderTalk(); await tick(); assert.equal(vm.runInContext("practiceTries",sc.env),1); assert.ok(!byText(sec,"Next sentence"));
  press(byText(sec,"Check")); await tick(); assert.ok(byText(sec,"Next sentence"));
});
test("practice: a redraw after the answer is shown keeps the answer and its buttons, and asks for nothing new",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); let n=0; sc.env.SAMPLE={json:async()=>n++?PRACTICE_OK:{english:"I want coffee",hint:"abi"}};
  vm.runInContext('talkMode="practice"',sc.env); sc.env.renderTalk(); await tick(); typeIn(sec,"practice-input","ابي قهوة"); press(byText(sec,"Check")); await tick();
  assert.ok(byText(sec,"Next sentence")); sc.env.renderTalk(); await tick();
  assert.equal(n,2); assert.ok(byText(sec,"Next sentence")); assert.ok(byText(sec,"+ Add to my cards")); assert.ok(!byText(sec,"Check")); assert.ok(texts(sec).includes("I want coffee"));
  press(byText(sec,"Next sentence")); await tick(); assert.equal(n,3); assert.ok(!byText(sec,"Next sentence"));
});
test("practice: a redraw while checking keeps Check disabled and shows the result in the box on screen",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); let n=0, give; sc.env.SAMPLE={json:()=>n++?new Promise(r=>{ give=r; }):Promise.resolve({english:"I want coffee",hint:"abi"})};
  vm.runInContext('talkMode="practice"',sc.env); sc.env.renderTalk(); await tick(); typeIn(sec,"practice-input","ابي قهوة"); press(byText(sec,"Check")); await tick();
  sc.env.renderTalk(); await tick(); assert.equal(byText(sec,"Check").disabled,true); assert.ok(texts(sec).includes("Checking…"));
  give(PRACTICE_OK); await tick(); assert.ok(byText(sec,"Next sentence")); assert.equal(n,2);
});
test("start over: the Talk draft, sentence, answer and result are forgotten",()=>{
  const sc=loadScreens(); vm.runInContext('chatDraft="a"; practiceQ={english:"x"}; practiceDraft="b"; practiceTries=1; practiceRes={}; practiceBusy=true;',sc.env); sc.env.resetTalk();
  assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify([chatDraft,practiceQ,practiceAsk,practiceDraft,practiceTries,practiceRes,practiceBusy])",sc.env)),["",null,null,"",0,null,false]);
  assert.ok(/function startOver\(\)\{[^\n]*\bresetTalk\(\)/.test(main));
});

test("audio: a given-up line is stopped before the next one, on the Claude voice and the device voice, and a line that started is left alone",async()=>{
  const log=[], c=loadSpeech({voices:[]}); c.env.__tts({speak:t=>{ log.push("speak "+t); return new Promise(()=>{}); },stop:async()=>{ log.push("stop"); }}); log.length=0;
  c.env.sayQueue([{text:"هلا"},{text:"زين"}]); await c.run(); await c.run();
  assert.deepEqual(log,["stop","speak هلا","stop","speak زين","stop"],"each given-up line is stopped before the next is spoken"); assert.ok(txt(c.note).startsWith(c.env.VOICE_STALL));
  const d=loadSpeech({fire:"none"}); d.env.say("هلا"); const before=d.cancels.length; await d.run(); assert.equal(d.cancels.length,before+1,"a line that never started is cancelled");
  const st=loadSpeech({fire:"start"}); st.env.say("هلا"); const b2=st.cancels.length; await st.run(); assert.equal(st.cancels.length,b2,"a line that started is not cut off");
});
test("audio: speak, the utterance or the Claude voice throwing ends the part like a failure and the queue still completes",async()=>{
  const a=loadSpeech({throwSpeak:true}); let done; a.env.sayQueue([{text:"هلا"},{text:"زين"}]).then(r=>{ done=r; }); await a.run(); assert.equal(done,true); assert.ok(txt(a.note).startsWith(a.env.VOICE_STALL));
  const b=loadSpeech(); b.env.SpeechSynthesisUtterance=function(){ throw new Error("boom"); }; await b.env.say("هلا"); assert.ok(txt(b.note).startsWith(b.env.VOICE_STALL));
  const c=loadSpeech({voices:[]}); c.env.__tts({speak:()=>{ throw new Error("boom"); },stop:async()=>{}}); await c.env.say("هلا"); assert.ok(txt(c.note).startsWith(c.env.VOICE_STALL));
});
test("audio: a voices-changed event does not clear a didn't-play notice, but still updates the no-voice one",async()=>{
  const s=loadSpeech({fire:"none"}); s.env.say("هلا"); await s.run(); assert.ok(txt(s.note).startsWith(s.env.VOICE_STALL)); s.env.pickVoices(); assert.equal(s.note.hidden,false); assert.ok(txt(s.note).startsWith(s.env.VOICE_STALL));
  const n=loadSpeech({voices:[{lang:"en-GB"}]}); assert.equal(n.note.hidden,false); n.env.__tts({speak:async()=>{},stop:async()=>{}}); assert.equal(n.note.hidden,true);
});
test("audio: after one line in a queue stalls the rest get a short limit and the notice shows once; a new tap starts fresh",async()=>{
  const s=loadSpeech({fire:"none"}); let shown=0; const ap=s.note.append; s.note.append=(...a)=>{ shown++; ap.apply(s.note,a); };
  s.env.sayQueue([{text:"هلا"},{text:"زين"},{text:"شلونك"}]); const ms=()=>[...s.t.timers.values()].map(x=>x.ms);
  assert.ok(ms()[0]>=4000); s.t.runTimers(); await tick();
  assert.deepEqual(ms(),[1500],"the second line waits only the short limit"); await s.run(); assert.equal(shown,1,"one notice, not one per line");
  s.env.say("هلا"); assert.ok(ms().every(x=>x>=4000),"a new play tap gets the full limit again");
});
test("audio: the notice sits in the main page, which a focus view leaves visible",()=>{
  assert.match(html,/<main>\s*<p class="notice" id="voice-note"/); assert.doesNotMatch(html,/body\.focus[^{}]*(main|voice-note(?!\.setup))[^{}]*\{[^}]*display:none/); assert.match(html,/body\.focus #voice-note\.setup\{display:none\}/,"how to add a voice stays out of lessons; a line that didn't play is still said");
});
test("voice notice: a Settings row brings hidden notices back",()=>{
  const s=loadSpeech({voices:[{lang:"en-GB"}]}); assert.equal(s.env.voiceRow(),null,"no row while the notice is not hidden");
  press(byText(s.note,"Hide")); let again=0; const row=s.env.voiceRow(()=>{ again++; }); assert.ok(row); assert.ok(txt(row).startsWith("Audio notices are hidden"));
  press(byText(row,"Show them again")); assert.equal(s.t.store.has(KEY+"-voice"),false); assert.equal(s.note.hidden,false); assert.ok(txt(s.note).startsWith(s.env.VOICE_NOAR)); assert.equal(again,1); assert.equal(s.env.voiceRow(),null);
});
test("audio: a line cut by the next tap stays quiet, even when the engine says nothing on cancel, and for an interrupted Claude line",async()=>{
  const s=loadSpeech({fire:"none",quietCancel:true}); s.env.say("هلا"); s.env.stopAudio(); const c0=s.cancels.length; await s.run(); assert.equal(s.note.hidden,true); assert.equal(s.cancels.length,c0,"a stale timer cancels nothing");
  const stops=[], c=loadSpeech({voices:[]}); let rej; c.env.__tts({speak:()=>new Promise((_,r)=>{ rej=r; }),stop:async()=>{ stops.push(1); }});
  c.env.say("هلا"); c.env.stopAudio(); rej({code:"interrupted"}); const n0=stops.length; await c.run(); assert.equal(c.note.hidden,true); assert.equal(stops.length,n0);
});

// a claude.ai voice that reports the documented states: speak() returns a promise the test settles, onState hands the handler over
const runShort=s=>{ for(const [id,x] of [...s.t.timers]) if(x.ms<60000){ s.t.timers.delete(id); x.f(); } }; // the ordinary limits only, not the hard one
function fakeVoice({withState=true}={}){ const v={calls:[],stops:0,h:null,pend:[]};
  v.speak=t=>{ v.calls.push(t); return new Promise((res,rej)=>{ v.pend.push({res,rej}); }); }; v.stop=async()=>{ v.stops++; };
  if(withState) v.onState=h=>{ v.h=h; return ()=>{}; }; v.emit=state=>v.h&&v.h({state}); return v; }
test("audio: a claude.ai line that reaches speaking is not reported, and one still speaking at its limit is not cut off or played over",async()=>{
  const s=loadSpeech({voices:[]}), v=fakeVoice(); s.env.__tts(v); let done; s.env.sayQueue([{text:"هلا"},{text:"زين"}]).then(r=>{ done=r; });
  v.emit("starting"); v.emit("speaking"); runShort(s); await tick();
  assert.deepEqual(v.calls,["هلا"],"the next line waits for the one that is playing"); assert.equal(s.note.hidden,true); assert.equal(v.stops,1,"only the stop that opened the queue");
  v.pend[0].res({playedMs:900}); await tick(); assert.deepEqual(v.calls,["هلا","زين"]); v.emit("starting"); v.emit("speaking"); v.pend[1].res({playedMs:900}); await tick(); assert.equal(done,true); assert.equal(s.note.hidden,true);
});
test("audio: a claude.ai line stuck in speaking that never settles is stopped by a second, longer timer, and the queue moves on",async()=>{
  const s=loadSpeech({voices:[]}), v=fakeVoice(); s.env.__tts(v); let done; s.env.sayQueue([{text:"هلا"},{text:"زين"}]).then(r=>{ done=r; });
  v.emit("starting"); v.emit("speaking"); const ms=()=>[...s.t.timers.values()].map(x=>x.ms).sort((a,b)=>a-b); assert.equal(ms().length,2); assert.ok(ms()[1]>=60000,"a hard limit of a minute or more");
  const st=v.stops; for(const [id,x] of [...s.t.timers]) if(x.ms<60000){ s.t.timers.delete(id); x.f(); } await tick(); assert.deepEqual(v.calls,["هلا"],"the ordinary limit still waits for a playing line");
  for(const [id,x] of [...s.t.timers]){ s.t.timers.delete(id); x.f(); } await tick();
  assert.equal(v.stops,st+1,"the stuck line is stopped"); assert.deepEqual(v.calls,["هلا","زين"],"the next line starts"); assert.equal(s.note.hidden,true,"no notice: it was playing");
  v.emit("starting"); v.emit("speaking"); v.pend[1].res({playedMs:900}); await tick(); assert.equal(done,true);
});
test("audio: a claude.ai line that never reaches speaking is stopped and reported; a stale speaking event cannot start the next line",async()=>{
  const s=loadSpeech({voices:[]}), v=fakeVoice(); s.env.__tts(v); s.env.say("هلا"); v.emit("starting"); const st=v.stops; s.t.runTimers(); await tick();
  assert.equal(v.stops,st+1); assert.ok(txt(s.note).startsWith(s.env.VOICE_STALL));
  const t=loadSpeech({voices:[]}), w=fakeVoice(); t.env.__tts(w); t.env.say("هلا"); w.emit("starting"); w.emit("speaking"); t.env.say("زين"); w.emit("speaking"); // the old line's event arrives after the new tap
  const s2=w.stops; t.t.runTimers(); await tick(); assert.equal(w.stops,s2+1,"the new line never started"); assert.ok(txt(t.note).startsWith(t.env.VOICE_STALL));
});
test("audio: a claude.ai voice with no onState behaves as before",async()=>{
  const s=loadSpeech({voices:[]}), v=fakeVoice({withState:false}); s.env.__tts(v); s.env.say("هلا"); const st=v.stops; s.t.runTimers(); await tick();
  assert.equal(v.stops,st+1); assert.ok(txt(s.note).startsWith(s.env.VOICE_STALL));
});
test("voice notice: a new notice is announced once and a repeat is not",async()=>{
  const s=loadSpeech({fire:"none"}); assert.deepEqual(s.announced,[]); s.env.say("هلا"); await s.run(); assert.deepEqual(s.announced,[s.env.VOICE_STALL]);
  s.env.say("زين"); await s.run(); assert.equal(s.announced.length,1,"the same notice again is not announced");
});
function loadRec({fails=false,never=false,startThrows=false,ctorThrows=false}={}){
  const sc=loadScreens(), {env,spy,t}=sc, audios=[], log=[], revoked=[], state={tapping:false,stopped:0,n:0,recs:[]};
  Object.assign(env,{policyBlocksMic:()=>false,Blob:class{},URL:{createObjectURL:()=>"blob:"+(++state.n),revokeObjectURL:u=>revoked.push(u)},
    MediaRecorder:class{ constructor(){ if(ctorThrows) throw new Error("no"); this.state="inactive"; state.recs.push(this); } start(){ if(startThrows) throw new Error("no"); this.state="recording"; } stop(){ this.state="inactive"; this.ondataavailable({data:"x"}); this.onstop(); } },
    Audio:class{ constructor(){ this.plays=[]; audios.push(this); } pause(){ this.paused=true; log.push("pause"); } play(){ log.push("play"); this.plays.push(state.tapping); return never?new Promise(()=>{}):fails?Promise.reject(new Error("no")):Promise.resolve(); } }});
  env.window.MediaRecorder=env.MediaRecorder; env.navigator.mediaDevices={getUserMedia:async()=>({getTracks:()=>[{stop(){ state.stopped++; }}]})};
  vm.runInContext("var audioGen=0,synth=null,curRec=null;",env);
  vm.runInContext(cut("let recBlocked=false","// phone and claude voices"),env);
  vm.runInContext(cut("function stopAudio()","\n"),env); const real=env.stopAudio; env.stopAudio=()=>{ log.push("stop"); real(); };
  const w=env.recordWidget("هلا"), rb=walk(w).find(n=>n.tag==="button");
  const record=async()=>{ press(rb); await tick(); t.runTimers(); };
  const compare=()=>{ state.tapping=true; press(byText(w,"Compare: you, then the model")); state.tapping=false; };
  return {sc,env,spy,t,w,rb,audios,log,revoked,state,record,compare};
}
test("record yourself: Compare plays your recording inside the tap, then the model; a recording that won't play still plays the model",async()=>{
  for(const fails of [false,true]){
    const r=loadRec({fails}); await r.record(); r.compare();
    assert.deepEqual(r.audios[0].plays,[true],"played inside the tap"); await tick();
    if(!fails){ assert.deepEqual(r.spy.queue,[]); r.audios[0].onended(); } assert.deepEqual(r.spy.queue.flat(),["هلا"]);
  }
});
test("record yourself: another play tap, a leaving screen or speech already playing never overlaps the recording",async()=>{
  for(const fails of [false,true]){ // another tap while the recording plays: it is stopped and the model line never follows
    const r=loadRec({fails}); await r.record(); r.compare(); r.env.stopAudio(); assert.ok(r.audios[0].paused,"recording stopped");
    await tick(); if(r.audios[0].onended) r.audios[0].onended(); r.t.runTimers(); await tick(); assert.deepEqual(r.spy.queue,[]);
  }
  { const r=loadRec(); await r.record(); r.log.length=0; r.compare(); assert.deepEqual(r.log.filter(x=>x!=="pause"),["stop","play"],"speech is stopped first, inside the tap"); }
  { const r=loadRec(); await r.record(); r.compare(); r.w.remove(); r.env.stopAudio(); r.audios[0].onended&&r.audios[0].onended(); r.t.runTimers(); await tick();
    assert.ok(r.audios[0].paused); assert.deepEqual(r.spy.queue,[],"nothing plays after the widget left"); assert.deepEqual(r.revoked,["blob:1"]); }
  { const r=loadRec(); await r.record(); r.compare(); r.w.remove(); r.audios[0].onended(); assert.deepEqual(r.spy.queue,[],"a widget no longer on the screen plays nothing"); }
  assert.match(html,/function leaveActivity\(\)\{[^\n]*releaseRec\(\)/,"leaving an activity releases the recording");
});
test("record yourself: a recording's link is released when a new recording replaces it",async()=>{
  const r=loadRec(); await r.record(); assert.deepEqual(r.revoked,[]); await r.record(); assert.deepEqual(r.revoked,["blob:1"]); assert.equal(r.audios.length,2);
  assert.equal(walk(r.w).filter(n=>/\bcmp\b/.test(n.className)).length,1);
});
test("record yourself: a recorder that fails frees the microphone and restores the button, with a plain message",async()=>{
  for(const mode of [{ctorThrows:true},{startThrows:true},"onerror"]){
    const r=loadRec(typeof mode==="string"?{}:mode); press(r.rb); await tick();
    if(mode==="onerror"){ assert.equal(r.rb.disabled,true); r.state.recs[0].onerror({}); }
    assert.equal(r.state.stopped,1,"microphone stopped"); assert.equal(r.rb.disabled,false); assert.equal(txt(r.rb),"Record yourself");
    assert.ok(texts(r.w).includes("Couldn't record. Try again."),JSON.stringify(mode)); r.t.runTimers(); assert.equal(walk(r.w).filter(n=>/\bcmp\b/.test(n.className)).length,0);
  }
});
test("record yourself: a recording that neither ends nor fails still lets the model follow, unless audio was stopped",async()=>{
  { const r=loadRec({never:true}); await r.record(); r.compare(); await tick(); assert.deepEqual(r.spy.queue,[]); r.t.runTimers(); assert.deepEqual(r.spy.queue.flat(),["هلا"]); }
  { const r=loadRec({never:true}); await r.record(); r.compare(); r.audios[0].onerror(); assert.deepEqual(r.spy.queue.flat(),["هلا"]); r.t.runTimers(); assert.equal(r.spy.queue.length,1,"only once"); }
  { const r=loadRec({never:true}); await r.record(); r.compare(); r.env.stopAudio(); r.t.runTimers(); assert.deepEqual(r.spy.queue,[]); }
});
test("speech check: caught and missed words differ by underline style, not only colour",()=>{
  const sc=loadScreens(); Object.assign(sc.env,{canListen:()=>true,srListen:cb=>cb({alts:["مع"]})});
  vm.runInContext(cut("function speakWidget","// record yourself"),sc.env);
  const w=sc.env.speakWidget("مع السلامة"); press(byText(w,"Say it"));
  const words=walk(w).filter(n=>n.parent&&/\bwords\b/.test(n.parent.className)); assert.deepEqual(words.map(n=>[txt(n),n.className]),[["مع","hit"],["السلامة","miss"]]);
  assert.ok(texts(w).includes("Underlined with dashes: words it didn't catch. Listen again and say those clearly."));
  assert.match(html,/\.words \.hit\{border-bottom:3px solid var\(--good\)\}/); assert.match(html,/\.words \.miss\{border-bottom:3px dashed var\(--bad\);/);
});
const toCheck=(sc,k=0)=>{ const b=()=>sc.spy.view.body; press(byText(b(),"Learn the phrases →")); for(let i=0;i<k;i++) press(byText(b(),"Next →")); };
const answer=(sc,right)=>{ const b=sc.spy.view.body, en=walk(b).find(n=>n.className==="en"&&UNIT.items.some(i=>i.en===txt(n))), it=UNIT.items.find(i=>i.en===txt(en));
  press(walk(b).find(n=>n.attrs["data-ar"]!==undefined&&(n.attrs["data-ar"]===it.ar)===right)); const nx=byText(b,"Next"); if(nx) press(nx); return it; };
test("lesson resume: leaving during the phrases and reopening the same day offers to continue at the same phrase",()=>{
  const sc=loadScreens({harakat:"never"}); sc.env.openLesson(UNIT); toCheck(sc,2);
  assert.ok(sc.t.store.has(KEY+"-resume")); sc.env.openLesson(UNIT); const b=sc.spy.view.body;
  assert.ok(texts(b).includes("You stopped part-way through this lesson.")); assert.ok(byText(b,"Start again"));
  press(byText(b,"Continue where you left off")); assert.equal(sc.shown(sc.spy.view.body)[0],"زين");
});
// the phrase now being asked, from the english on screen
const askedItem=b=>UNIT.items.find(i=>i.en===txt(walk(b).find(n=>n.className==="en"&&UNIT.items.some(i=>i.en===txt(n)))));
const typeRecall=(sc,text)=>{ const b=sc.spy.view.body, it=askedItem(b); const f=walk(b).find(n=>n.tag==="form"); walk(f).find(n=>n.tag==="input").value=text===undefined?it.tr:text; f.onsubmit({preventDefault(){}}); return it; };
const stepOf=sc=>txt(walk(sc.spy.view.body).find(n=>n.className==="mode"));
const toMemory=sc=>{ toCheck(sc,3); press(byText(sc.spy.view.body,"Quick check →")); for(let i=0;i<4;i++) answer(sc,true); };
test("lesson check: the warm-up asks a missed phrase again and scores nothing; the score is first tries from memory, and the lesson ends only once every phrase was right",()=>{
  const sc=loadScreens({harakat:"never"}); sc.env.sched=(c,g,n)=>L.schedule(c,g,n,0.9); sc.env.openLesson(UNIT); toCheck(sc,3); press(byText(sc.spy.view.body,"Quick check →"));
  assert.equal(stepOf(sc),"Warm-up · 1 of 4"); answer(sc,false); assert.equal(stepOf(sc),"Warm-up · 1 of 4","a miss doesn't move on"); for(let i=0;i<4;i++) answer(sc,true);
  assert.equal(stepOf(sc),"From memory · 1 of 4"); assert.ok(!walk(sc.spy.view.body).some(n=>n.attrs["data-ar"]!==undefined||n.lang==="ar"),"nothing in arabic to pick from or copy");
  const missed=typeRecall(sc,"zzz"); assert.ok(texts(sc.spy.view.body).some(x=>/Not quite/.test(x))); press(byText(sc.spy.view.body,"Next")); assert.deepEqual({...sc.t.S().unitsDone},{});
  sc.env.openLesson(UNIT); assert.ok(texts(sc.spy.view.body).includes("You stopped in the part from memory, with 4 to go."),texts(sc.spy.view.body).join("|")); press(byText(sc.spy.view.body,"Continue where you left off"));
  for(let i=0;i<4;i++){ assert.deepEqual({...sc.t.S().unitsDone},{},"not done with "+(4-i)+" to go"); typeRecall(sc); press(byText(sc.spy.view.body,"Next")); }
  assert.ok(texts(sc.spy.view.body).includes("3 of 4 from memory, first time"),texts(sc.spy.view.body).join("|")); assert.ok(!sc.t.store.has(KEY+"-resume")); assert.ok(sc.t.S().unitsDone.u1);
  UNIT.items.forEach((it,i)=>assert.equal(sc.t.S().cards["u1."+i].st,it===missed?0:1,it.ar));
});
test("lesson check: I don't know counts as a miss, and calling your own spelling right is graded Hard and kept out of the score",()=>{
  const sc=loadScreens({harakat:"never"}); sc.env.sched=(c,g,n)=>Object.assign(L.schedule(c,g,n,0.9),{g}); sc.env.openLesson(UNIT); toMemory(sc);
  const a=askedItem(sc.spy.view.body); press(byText(sc.spy.view.body,"I don't know")); assert.ok(!byText(sc.spy.view.body,"My spelling was right")); press(byText(sc.spy.view.body,"Next"));
  let own=null; for(let i=0;i<9&&!sc.t.S().unitsDone.u1;i++){ const it=askedItem(sc.spy.view.body);
    if(it.en==="how are you"&&!own){ typeRecall(sc,"qqqq"); assert.ok(!byText(sc.spy.view.body,"My spelling was right"),"a wild guess can't be waved through"); press(byText(sc.spy.view.body,"Next")); own="missed"; continue; }
    if(it.en==="bye"&&it!==a&&own!=="hard"){ typeRecall(sc,"ma salamat"); const b=byText(sc.spy.view.body,"My spelling was right"); assert.ok(b); press(b); own="hard"; continue; }
    typeRecall(sc); press(byText(sc.spy.view.body,"Next")); }
  assert.ok(sc.t.S().unitsDone.u1); const line=texts(sc.spy.view.body).find(x=>/from memory, first time/.test(x)); assert.match(line,own==="hard"?/^[012] of 4 .*plus 1 you marked yourself/:/^[0123] of 4/);
});
test("today: the minutes to go are added up from what is left, not a fixed number",()=>{
  const sc=loadScreens({harakat:"never"}), mins=steps=>vm.runInContext("minutesLeft",sc.env)(steps);
  assert.equal(mins([{avail:true,done:false,min:21},{avail:true,done:false,min:15},{avail:true,done:false,min:3}]),40); assert.equal(mins([{avail:true,done:false,min:21},{avail:false,soon:true,done:false,min:15}]),35,"a lesson that opens after the reviews counts"); assert.equal(mins([{avail:false,done:true,min:21},{avail:false,done:false,min:15},{avail:true,done:false,min:3}]),3);
  Object.assign(sc.env,{nextUnit:()=>({kind:"unit",unit:UNIT}),newSentences:L.newSentences}); const steps=sc.env.todaySteps(); assert.ok(steps.length>=3&&steps.every(x=>x.min>0),JSON.stringify(steps.map(x=>[x.key,x.min])));
});
test("standard arabic words: a morning with many reviews still gets its three new words, once the reviews are cleared",()=>{
  for(const [waiting,capped] of [[25,false],[90,true]]){
    const sc=loadScreens({harakat:"never"}), {env,t}=sc, S=t.S(), due=Object.assign(sc.card(-1,1,3),{t:Date.now()-DAY-6e4,d:Date.now()-6e4}); env.sched=(c,g,n)=>L.schedule(c,g,n,0.9);
    for(let i=0;i<waiting;i++){ sc.items["w."+i]={id:"w."+i,unit:"w"+i%7,stage:1,ar:"كلمة",tr:"kilma",en:"word "+i,receptive:false}; S.cards["w."+i]={...due}; }
    for(let i=0;i<4;i++) sc.items["m."+i]={id:"m."+i,unit:"msa",stage:"msa",msaTrack:true,ar:"خبر",tr:"khabar",en:"news "+i};
    env.MSA=[0,1,2,3]; env.lessonsDone=()=>9; env.merged=true; env.canFeedMsa=L.canFeedMsa; vm.runInContext(cut("function feedMsa(","const unitsOfStage"),env);
    env.feedMsa(); assert.ok(!S.cards["m.0"],"too many are waiting at first");
    env.startReview(null); const b=()=>sc.spy.view.body; let asked=0, msa=0;
    while(asked<200){ if(byText(b(),"Finish for now")||texts(b()).includes("Review done")) break; if(/^Standard Arabic/.test(txt(walk(b()).find(n=>n.className==="mode")))){ msa++; const id=Object.keys(S.cards).filter(k=>k.startsWith("m.")); assert.match(txt(b()),/Standard Arabic · new word · What does it mean\?You haven't seen this one yet/); assert.equal(id.length,3); }
      press(byText(b(),"Show answer")); asked++; press(walk(b()).find(n=>String(n.attrs["data-g"])==="2")); }
    const words=Object.keys(S.cards).filter(k=>k.startsWith("m.")).length; assert.equal(words,capped?0:3,waiting+" waiting"); assert.equal(msa,capped?0:3); if(!capped) assert.ok(S.msaDay);
  }
});
test("start over: a card graded seconds before it doesn't come back from an older copy, whichever way the minute rounds",()=>{
  for(const [graded,reset] of [[31000,32000],[59000,59900],[1000,2000],[40000,65000]]){
    const base=Math.floor(now/60000)*60000, old={updatedAt:base+graded,cards:{"u1.0":[5,5,3,base/60000+9999,0,Math.round((base+graded)/60000),-1,7]}}, R=base+reset, wiped={resetAt:R,resetDay:"2001-09-09",updatedAt:R,cards:{}};
    // the other device may also have been used since, so its copy is not all from before the reset
    for(const at of [old.updatedAt,R+9e5]) for(const m of [L.mergeProgress({...old,updatedAt:at},wiped,R+9e5),L.mergeProgress(wiped,{...old,updatedAt:at},R+9e5)]) assert.deepEqual(Object.keys(m.cards),[],graded+" "+reset+" "+(at>R));
  }
  const R=now, later={updatedAt:R+9e5,cards:{"u1.0":[5,5,3,R/60000+9999,0,Math.round(R/60000)+5,-1,7]}}; assert.deepEqual(Object.keys(L.mergeProgress({resetAt:R,resetDay:"2001-09-09",updatedAt:R,cards:{}},later,R+9e5).cards),["u1.0"],"work done after it is kept");
});
test("lesson check: an older phrase with the same meaning is called right too and asked again once, never just marked wrong",()=>{
  const sc=loadScreens({harakat:"never"}); sc.env.sched=(c,g,n)=>L.schedule(c,g,n,0.9); sc.items["u0.0"]={id:"u0.0",unit:"u0",stage:1,ar:"مرحبا",tr:"marḥaba",en:"hi"}; sc.t.S().cards["u0.0"]=sc.card(-1,9,5);
  sc.env.openLesson(UNIT); toMemory(sc); const b=()=>sc.spy.view.body;
  for(let i=0;i<4;i++){ if(askedItem(b()).en==="hi"){ typeRecall(sc,"marhaba"); assert.ok(texts(b()).some(x=>/^That's right too/.test(x))); assert.ok(!texts(b()).some(x=>/Not quite/.test(x))); assert.ok(!byText(b(),"Next"),"still being asked"); }
    typeRecall(sc); press(byText(b(),"Next")); }
  assert.ok(texts(b()).includes("4 of 4 from memory, first time"),"the reminder cost nothing");
  delete sc.t.S().unitsDone.u1; sc.env.openLesson(UNIT); toMemory(sc); while(askedItem(b()).en!=="hi"){ typeRecall(sc); press(byText(b(),"Next")); }
  typeRecall(sc,"marhaba"); typeRecall(sc,"marhaba"); assert.ok(texts(b()).some(x=>/Not quite/.test(x)),"only one reminder");
});
test("lesson resume: a miss counts from the moment the answer shows, so closing the lesson before Next can't undo it",()=>{
  const sc=loadScreens({harakat:"never"}); sc.env.sched=(c,g,n)=>L.schedule(c,g,n,0.9); sc.env.openLesson(UNIT); toMemory(sc); const it=askedItem(sc.spy.view.body); press(byText(sc.spy.view.body,"I don't know"));
  sc.env.openLesson(UNIT); press(byText(sc.spy.view.body,"Continue where you left off")); assert.notEqual(askedItem(sc.spy.view.body),it,"it comes back later, as after Next");
  for(let i=0;i<4;i++){ typeRecall(sc); press(byText(sc.spy.view.body,"Next")); } assert.ok(texts(sc.spy.view.body).includes("3 of 4 from memory, first time"));
});
test("listening questions: the play buttons never name the word to a screen reader",()=>{
  const src=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
  for(const at of ['mode==="listen"){ ap(stage','textContent:"Which word did you hear?"','listen?el("div",{className:"row center"}']){ const i=src.indexOf(at); assert.ok(i>0,at); assert.match(src.slice(i,i+260),/quiz:true/,at); }
});
test("lesson resume: Start again, another day, another lesson and Start over all start from the top",()=>{
  const sc=loadScreens(); sc.env.openLesson(UNIT); toCheck(sc,1); sc.env.openLesson(UNIT); press(byText(sc.spy.view.body,"Start again"));
  assert.ok(byText(sc.spy.view.body,"Learn the phrases →")); assert.ok(!sc.t.store.has(KEY+"-resume"));
  toCheck(sc,1); sc.env.openLesson(Object.assign({},UNIT,{id:"u2"})); assert.ok(!byText(sc.spy.view.body,"Continue where you left off"));
  assert.ok(sc.t.store.has(KEY+"-resume"),"looking at another lesson leaves it alone"); vm.runInContext(`{ const n=Date.now; Date.now=()=>n()+${DAY}; }`,sc.env);
  sc.env.openLesson(UNIT); assert.ok(!byText(sc.spy.view.body,"Continue where you left off"));
  const u=loadUi({dom:true,saved:{[KEY+"-resume"]:'{"u":"u1"}'}}); u.startOver(); assert.ok(!u.store.has(KEY+"-resume"));
});
test("lesson resume: a resume point that no longer fits the lesson is ignored",()=>{
  for(const bad of ["{",'{"u":"u1","day":"DAY","step":2,"k":9}','{"u":"u1","day":"DAY","step":3,"k":0,"order":[0,0,1,2],"q":1,"right":0,"missed":[]}']){
    const sc=loadScreens(); sc.t.store.set(KEY+"-resume",bad.replace("DAY",vm.runInContext("today()",sc.env)));
    assert.doesNotThrow(()=>sc.env.openLesson(UNIT)); assert.ok(byText(sc.spy.view.body,"Learn the phrases →"),bad); }
});
test("lesson resume: the offer says where the learner stopped, in phrases and in the quick check",()=>{
  const sc=loadScreens({harakat:"never"}); sc.env.openLesson(UNIT); toCheck(sc,1); sc.env.openLesson(UNIT);
  assert.ok(texts(sc.spy.view.body).includes("You stopped part-way through this lesson.")); assert.ok(texts(sc.spy.view.body).includes("You stopped at phrase 2 of 4."),texts(sc.spy.view.body).join("|"));
  press(byText(sc.spy.view.body,"Start again")); toCheck(sc,3); press(byText(sc.spy.view.body,"Quick check →")); answer(sc,true); sc.env.openLesson(UNIT);
  assert.ok(texts(sc.spy.view.body).includes("You stopped in the warm-up, with 3 to go."),texts(sc.spy.view.body).join("|"));
});
test("lesson resume: a resume point from a past day is removed and not offered; a storage that throws does not break the lesson; a bad position or missed list is discarded",()=>{
  const sc=loadScreens(); sc.env.openLesson(UNIT); toCheck(sc,1); assert.ok(sc.t.store.has(KEY+"-resume")); vm.runInContext(`{ const n=Date.now; Date.now=()=>n()+${DAY}; }`,sc.env);
  sc.env.openLesson(UNIT); assert.ok(!byText(sc.spy.view.body,"Continue where you left off")); assert.ok(byText(sc.spy.view.body,"Learn the phrases →")); assert.ok(!sc.t.store.has(KEY+"-resume"),"the old key is removed");
  const th=loadScreens(); th.env.localStorage={getItem(){ throw new Error("blocked"); },setItem(){ throw new Error("blocked"); },removeItem(){ throw new Error("blocked"); }};
  assert.doesNotThrow(()=>th.env.openLesson(UNIT)); assert.ok(byText(th.spy.view.body,"Learn the phrases →")); assert.doesNotThrow(()=>toCheck(th,2)); assert.doesNotThrow(()=>press(byText(th.spy.view.body,"Next →")));
  for(const bad of ['{"u":"u1","day":"DAY","step":3,"k":0,"order":[0,1,2,3],"q":9,"right":0,"missed":[]}','{"u":"u1","day":"DAY","step":3,"k":0,"order":[0,1,2,3],"q":-1,"right":0,"missed":[]}','{"u":"u1","day":"DAY","step":3,"k":0,"order":[0,1,2,3],"q":1,"right":0,"missed":["x"]}','{"u":"u1","day":"DAY","step":3,"k":0,"order":[0,1,2,3],"q":1,"right":0,"missed":[7]}','{"u":"u1","day":"DAY","step":3,"k":0,"order":[0,1,2,3],"q":1,"right":0,"missed":[1,1]}','{"u":"u1","day":"DAY","step":3,"k":0,"order":[0,1,2,3],"q":1,"right":0,"missed":5}']){
    const s2=loadScreens(); s2.t.store.set(KEY+"-resume",bad.replace("DAY",vm.runInContext("today()",s2.env)));
    assert.doesNotThrow(()=>s2.env.openLesson(UNIT)); assert.ok(byText(s2.spy.view.body,"Learn the phrases →"),bad); assert.ok(!texts(s2.spy.view.body).some(x=>/You stopped/.test(x)),bad); assert.ok(!s2.t.store.has(KEY+"-resume"),bad); }
});
// every place that speaks without a tap on a play control, in order; returns what was played
function quietTour(sc){
  const {env,spy,t}=sc, b=()=>spy.view.body, got={};
  env.openLesson(UNIT); toCheck(sc,3); press(byText(b(),"Quick check →")); spy.played.length=0; answer(sc,false); got.check=[...spy.played];
  env.roleplay(UNIT); press(byText(b(),"Your turn →")); spy.played.length=0; press(byText(b(),"Show the answer")); got.roleplay=[...spy.played];
  spy.played.length=0; t.S().cards={"u1.1":Object.assign(sc.card(-1,1,3),{t:Date.now()-DAY})}; env.startReview(null); t.runTimers(); got.listen=[...spy.played];
  vm.runInContext("Math.random=()=>0.1; soundTab='ear'",env); spy.played.length=0; env.renderSounds(uiEl("div")); got.ear=[...spy.played];
  spy.played.length=0; env.numbersDrill(); got.numbers=[...spy.played];
  vm.runInContext("TTS={}",env); const me=uiEl("div"); me.id="me"; env.rootEl=me; env.renderMe(); spy.played.length=0;
  const sel=walk(me).find(n=>n.id==="set-voice"); sel.value="device"; sel.onchange(); got.voice=[...spy.played];
  return got;
}
test("autoplay off: nothing speaks by itself, and play controls still play",()=>{
  const sc=loadScreens({autoplay:false}); const got=quietTour(sc);
  for(const [k,v] of Object.entries(got)) if(k!=="voice") assert.deepEqual(v,[],k);
  assert.deepEqual(got.voice,["هلا والله، شلونك؟"],"choosing a voice is a request to hear it");
  assert.ok(sc.spy.widget.some(w=>w[0]==="play"&&w[1]==="شلونك"),"the listen card has its Play button");
  sc.t.store.delete(KEY+"-resume"); sc.env.openLesson(UNIT); toCheck(sc,0); sc.spy.played.length=0; press(walk(sc.spy.view.body).find(n=>/\bsay\b/.test(n.className))); assert.deepEqual(sc.spy.played,["هلا"],"a tap plays");
});
test("autoplay on: the same screens still speak by themselves",()=>{
  const got=quietTour(loadScreens({autoplay:true})); for(const [k,v] of Object.entries(got)) assert.ok(v.length>=1,k);
});
test("autoplay off: a lesson resumed at a phrase or at the quick check stays quiet, and its taps still play",()=>{
  const sc=loadScreens({autoplay:false}); sc.env.openLesson(UNIT); toCheck(sc,2); sc.env.openLesson(UNIT); sc.spy.played.length=0;
  press(byText(sc.spy.view.body,"Continue where you left off")); assert.deepEqual(sc.spy.played,[],"resumed at a phrase");
  press(walk(sc.spy.view.body).find(n=>/\bsay\b/.test(n.className))); assert.deepEqual(sc.spy.played,["زين"],"its phrase button plays");
  for(const k of [2,3]) press(byText(sc.spy.view.body,k<3?"Next →":"Quick check →"));
  answer(sc,true); sc.env.openLesson(UNIT); sc.spy.played.length=0; press(byText(sc.spy.view.body,"Continue where you left off")); assert.deepEqual(sc.spy.played,[],"resumed at the quick check");
  sc.spy.played.length=0; answer(sc,false); assert.deepEqual(sc.spy.played,[],"a resumed answer");
});
test("autoplay: through the real gate, a screen that plays by itself plays unless the setting is false; a setting that is absent after hydrate means on",()=>{
  for(const [setting,want] of [[false,false],[true,true],[undefined,true]]){
    const sc=loadScreens({harakat:"never"}); const settings={harakat:"never"}; if(setting!==undefined) settings.autoplay=setting; sc.t.setS({settings});
    vm.runInContext(cut("const auto=","\n").replace("const auto=","this.auto="),sc.env); // the real gate, in place of the harness's spy
    assert.equal(sc.t.S().settings.autoplay,want,"hydrate fills the setting in"); sc.env.openLesson(UNIT); sc.spy.played.length=0; press(byText(sc.spy.view.body,"Learn the phrases →"));
    assert.equal(sc.spy.played.length>0,want,`autoplay ${setting}`); if(want) assert.equal(sc.spy.played.length,1,"one line, played once");
  }
});
test("autoplay off: Play, Slow, Shadow and Compare are taps and always play",()=>{
  const sc=loadScreens({autoplay:false}), {env,spy}=sc;
  for(const a of ["const playBtn=","const slowBtn="]) vm.runInContext(cut(a,"\n"),env);
  vm.runInContext(cut("const shadowBtn=","// text is what is spoken"),env);
  const mk=c=>vm.runInContext(c,env); press(mk('playBtn("هلا")')); press(mk('slowBtn("شلونك")')); press(mk('shadowBtn("زين")')); assert.deepEqual(spy.played,["هلا","شلونك","زين","زين","زين"]);
  const cmp=cut('const cmp=el("button"','wrap.querySelectorAll(".cmp")'); assert.ok(/sayQueue\(/.test(cmp)&&!/auto\(/.test(cmp),"Compare plays the model on the tap");
  spy.played.length=0; env.say("x"); assert.deepEqual(spy.played,["x"]);
});
test("speech check: a screen reader is told which words were caught",()=>{
  for(const [alts,want] of [[["مع"],"Not caught: السلامة"],[["مع السلامة"],"All words caught"]]){
    const sc=loadScreens(); Object.assign(sc.env,{canListen:()=>true,srListen:cb=>cb({alts})});
    vm.runInContext(cut("function speakWidget","// record yourself"),sc.env);
    const w=sc.env.speakWidget("مع السلامة"); press(byText(w,"Say it"));
    const fb=walk(w).find(n=>/\bfeedback\b/.test(n.className)), sr=walk(fb).find(n=>/\bsr\b/.test(n.className));
    assert.equal(fb.attrs.role||fb.role,"status"); assert.ok(sr,"hidden summary"); assert.equal(txt(sr),want);
  }
});
// six recognise cards due in a fixed order, the real scheduler and day counters, and a clock the test moves
function reviewSix(own,late,ui){ // own: the first card is a word the learner added (this id)
  const sc=loadScreens({harakat:"never",ui}), {env,t}=sc, ids=[own||"x.0","x.1","x.2","x.3","x.4","x.5"], ar=["هلا","زين","شاي","قهوة","ماي","خبز"];
  ids.forEach((id,i)=>{ sc.items[id]={id,unit:"x"+i,stage:1,ar:ar[i],tr:"t",en:"e"+i}; t.S().cards[id]=Object.assign(sc.card(0,0,0),{d:late&&i===0?50:i+1}); });
  if(own){ sc.items[own]={id:own,unit:"custom",stage:"custom",ar:ar[0],tr:"t",en:"e0"}; t.S().custom=[{id:own,ar:ar[0],tr:"t",en:"e0"}]; }
  // minute-aligned, so a card that is saved and read back (minutes in storage) keeps the same due time
  vm.runInContext("globalThis.__now=Math.floor(Date.now()/60000)*60000; Date.now=()=>globalThis.__now;"+cut("function touchDay","const shownStreak"),env);
  env.sched=(c,g,n)=>L.schedule(c,g,n,0.9); env.startReview(null); const b=()=>sc.spy.view.body;
  const shown=()=>ids[ar.indexOf((walk(b()).find(n=>/\bsay\b/.test(n.className))||{attrs:{}}).attrs["aria-label"]?.slice(6))];
  const grade=lab=>{ press(byText(b(),"Show answer")); press(walk(b()).find(n=>n.tag==="button"&&n.parent&&/grades/.test(n.parent.className)&&txt(n).startsWith(lab))); };
  // the whole stored form (what is saved and synced), without the save stamp
  const full=()=>{ const p=t.serialize(); delete p.updatedAt; return JSON.stringify(p); };
  return {sc,env,t,b,shown,grade,full,at:ms=>{ env.__now+=ms; }};
}
const activityDate="2026-05-02", laterActivityDate="2026-05-03";
const counted=(id,n,t=activityDate)=>({lastDay:t,reviewsToday:n,log:{[t]:n},activity:{reviews:{[id]:n},log:{[t]:{[id]:n}}}});
const activityAt=Date.parse(activityDate), mergeActivityAt=(a,b)=>L.mergeProgress(a,b,activityAt,activityDate);
const totals=p=>[p.reviewsToday,{...p.log}];
const activityOf=p=>L.canon([p.reviewsToday,p.log,p.activity||null]);
const withoutActivity=s=>JSON.stringify(JSON.parse(s),(k,v)=>k==="activity"||k==="activityV"?undefined:v);
test("offline reviews of different cards add across devices and keep the log total in sync metadata",()=>{
  const a=reviewSix(), b=reviewSix(undefined,true); b.env.__now=a.env.__now;
  assert.equal(a.shown(),"x.0"); assert.equal(b.shown(),"x.1");
  a.grade("Easy"); b.grade("Easy"); assert.equal(b.shown(),"x.2"); b.grade("Easy");
  const m=L.mergeProgress(a.t.serialize(),b.t.serialize());
  assert.deepEqual(totals(m),[3,{[m.lastDay]:3}]);
  const {meta,shards}=L.splitProgress(m);
  assert.equal(activityOf(L.joinProgress(meta,shards)),activityOf(m));
});
test("two devices upgrading the same plain total add both grades and replaying that copy adds nothing",()=>{
  const a=reviewSix(), b=reviewSix(undefined,true), day=vm.runInContext("today()",a.env);
  b.env.__now=a.env.__now;
  const old={lastDay:day,reviewsToday:10,log:{[day]:10}};
  for(const r of [a,b]){
    r.t.on.storage({key:KEY,newValue:JSON.stringify(old)}); r.grade("Easy");
    assert.deepEqual(totals(r.t.S()),[11,{[day]:11}]);
    assert.equal(r.t.S().activity.reviews[day].b,10); assert.equal(r.t.S().activity.log[day].b,10);
  }
  const m=L.mergeProgress(a.t.serialize(),b.t.serialize(),a.env.__now,day);
  assert.deepEqual(totals(m),[12,{[day]:12}]);
  for(const p of [L.mergeProgress(m,old,a.env.__now,day),L.mergeProgress(old,m,a.env.__now,day)]) assert.equal(activityOf(p),activityOf(m));
});
test("restoring a backup without activity adds its baseline to grades from both browsers",async()=>{
  const a=reviewSix(), b=reviewSix(undefined,true), day=vm.runInContext("today()",a.env);
  b.env.__now=a.env.__now; a.grade("Easy"); b.grade("Easy");
  a.t.on.storage({key:KEY,newValue:JSON.stringify(b.t.serialize())});
  assert.deepEqual(totals(a.t.S()),[2,{[day]:2}]);
  const me=uiEl("section"); me.id="me"; a.env.rootEl=me; a.env.renderMe();
  const state={cards:{},lastDay:day,reviewsToday:10,log:{[day]:10}};
  const file=byId(me,"import-file"); file.files=[{size:100,text:async()=>JSON.stringify({app:"harf-gulf",state})}];
  file.onchange(); await tick(); press(byText(me,"Restore it"));
  assert.deepEqual(totals(JSON.parse(a.t.store.get(KEY))),[12,{[day]:12}]);
});
test("a direct merge adds a copy without activity as a baseline in both orders",()=>{
  const v3=mergeActivityAt(counted("000000000000000a",1),counted("000000000000000b",1));
  const old={lastDay:activityDate,reviewsToday:10,log:{[activityDate]:10}};
  for(const m of [mergeActivityAt(v3,old),mergeActivityAt(old,v3)]){
    assert.deepEqual(totals(m),[12,{[activityDate]:12}]);
    for(const f of ["reviews","log"]) assert.equal(m.activity[f][activityDate].b,10);
  }
});
test("start over clears the activity marker and a grade adds to a later plain total",()=>{
  const r=reviewSix(), {t,env}=r; env.__now=new Date(2026,4,2,12).getTime();
  r.grade("Easy"); const graded=t.serialize();
  assert.equal(graded.activityV,3);
  r.at(60000); env.renderMe=()=>{}; t.startOver();
  const reset=t.serialize(), {resetAt,resetDay}=reset;
  const merged=L.mergeProgress(graded,reset,env.__now,resetDay);
  for(const p of [reset,L.afterReset(graded,resetAt,resetDay,true),merged,L.cleanSaved({...reset,activityV:3},env.__now,resetDay)]){
    assert.equal(p.activity,undefined); assert.equal(p.activityV,undefined);
  }
  t.setS(merged);
  const old={...reset,lastDay:resetDay,reviewsToday:10,log:{[resetDay]:10}};
  t.on.storage({key:KEY,newValue:JSON.stringify(old)});
  t.S().cards["x.0"]=r.sc.card(0,0,0); env.startReview(null); r.grade("Easy");
  assert.deepEqual(totals(t.S()),[11,{[resetDay]:11}]);
});
test("a phone that ran the previous release once and then grades does not count the laptop's reviews twice",()=>{
  const r=reviewSix(), day=vm.runInContext("today()",r.env), X="0000000a";
  // the laptop's v3 copy: 10 reviews by its own writer
  const laptop={lastDay:day,reviewsToday:10,log:{[day]:10},activityV:3,activity:{v:3,reviews:{[day]:{[X]:10}},log:{[day]:{[X]:10}}}};
  // what the previous release saves after merging it: totals kept, the 8-character writer dropped, the marker carried through
  const rewritten={lastDay:day,reviewsToday:10,log:{[day]:10},activityV:3,activity:{reviews:{},log:{}}};
  r.t.on.storage({key:KEY,newValue:JSON.stringify(rewritten)}); r.grade("Easy");
  for(const m of [L.mergeProgress(r.t.serialize(),laptop,r.env.__now,day),L.mergeProgress(laptop,r.t.serialize(),r.env.__now,day)])
    assert.deepEqual(totals(m),[11,{[day]:11}]);
});
test("an earlier day's bare total from a copy without activity is a floor, so a writer's count for that day is not added twice",()=>{
  const r=reviewSix(), day=vm.runInContext("today()",r.env), older=vm.runInContext("daysAgo(40)",r.env), X="0000000a";
  const laptop={lastDay:day,reviewsToday:0,log:{[older]:10},activityV:3,activity:{v:3,reviews:{},log:{[older]:{[X]:10}}}};
  const bare={lastDay:day,reviewsToday:0,log:{[older]:10}}; // what the previous release keeps once it has compacted that day and dropped activity
  for(const m of [L.mergeProgress(laptop,bare,r.env.__now,day),L.mergeProgress(bare,laptop,r.env.__now,day)]) assert.equal(m.log[older],10);
});
test("previous-release totals migrate once and new grades add to their baseline",()=>{
  const r=reviewSix(), day=vm.runInContext("today()",r.env), older=vm.runInContext("daysAgo(40)",r.env);
  const w="000000000000000a", x="000000000000000b", copy=id=>({lastDay:day,reviewsToday:11,log:{[day]:11,[older]:8},
    activity:{reviews:{[id]:1},log:{[day]:{[id]:1}}}});
  const raw=copy(w), merge=(a,b)=>L.mergeProgress(a,b,r.env.__now,day), migrated=L.cleanSaved(raw,r.env.__now,day);
  assert.equal(migrated.activity.v,3);
  for(const f of ["reviews","log"]) assert.deepEqual({...migrated.activity[f][day]},{b:10,[w]:1});
  assert.deepEqual({...migrated.activity.log[older]},{f:8});
  const compacted=L.cleanSaved({...raw,activity:{log:raw.activity.log}},r.env.__now,day);
  assert.deepEqual({...compacted.activity.reviews[day]},{f:11});
  for(const p of [merge(migrated,migrated),merge(migrated,raw),merge(raw,migrated)]) assert.equal(activityOf(p),activityOf(migrated));
  for(const p of [merge(raw,copy(x)),merge(copy(x),raw)]) assert.deepEqual(totals(p),[12,{[older]:8,[day]:12}]);
  r.t.on.storage({key:KEY,newValue:JSON.stringify(raw)}); r.grade("Easy");
  assert.deepEqual(totals(r.t.S()),[12,{[older]:8,[day]:12}]);
});
test("a previous-release rewrite of v3 activity keeps its total as a floor",()=>{
  const r=reviewSix(), day=vm.runInContext("today()",r.env), merge=(a,b)=>L.mergeProgress(a,b,r.env.__now,day);
  const w="000000000000000a", old=counted(w,10,day);
  r.t.on.storage({key:KEY,newValue:JSON.stringify(old)}); r.grade("Easy");
  const saved=r.t.serialize(), rewritten={...saved,activity:old.activity};
  assert.deepEqual(totals(saved),[11,{[day]:11}]);
  for(const copy of [rewritten,L.cleanSaved(rewritten,r.env.__now,day)]){
    for(const m of [merge(saved,copy),merge(copy,saved)]){
      assert.deepEqual(totals(m),[11,{[day]:11}]);
      for(const f of ["reviews","log"]){
        assert.equal(m.activity[f][day][w],10); assert.equal(m.activity[f][day].f,11);
      }
      for(const p of [merge(m,rewritten),merge(rewritten,m)]) assert.equal(activityOf(p),activityOf(m));
    }
  }
  assert.equal(rewritten.activityV,3);
});
test("a day compacted by the previous release keeps its total as a floor",()=>{
  const day=new Date(activityAt-40*DAY).toISOString().slice(0,10), w="000000000000000a";
  const laptop={...counted(w,1),log:{[activityDate]:1,[day]:10}}, phone=counted(w,10,day);
  for(const m of [mergeActivityAt(laptop,phone),mergeActivityAt(phone,laptop)]){
    assert.equal(m.log[day],10);
    assert.deepEqual({...m.activity.log[day]},{f:10,[w]:10});
  }
});
test("baselines, undo and legacy floors merge in all orders and groupings even on older log days",()=>{
  const older=new Date(activityAt-60*DAY).toISOString().slice(0,10);
  const state=(base,id,n,u)=>{ const bucket={base,done:{[id]:n},undone:{[id]:u}};
    return {lastDay:activityDate,reviewsToday:base+n-u,log:{[activityDate]:base+n-u,[older]:base+n-u},activity:{v:2,reviews:{[activityDate]:bucket},log:{[activityDate]:bucket,[older]:bucket}}}; };
  const a=state(10,"000000000000000a",2,1), b=state(12,"000000000000000b",4,2);
  const c={lastDay:activityDate,reviewsToday:14,log:{[activityDate]:17,[older]:16},activity:{}};
  const merge=mergeActivityAt, expected=merge(merge(a,b),c);
  for(const [x,y,z] of [[a,b,c],[a,c,b],[b,a,c],[b,c,a],[c,a,b],[c,b,a]]){
    for(const m of [merge(merge(x,y),z),merge(x,merge(y,z))]){
      assert.deepEqual(totals(m),[15,{[activityDate]:17,[older]:16}]);
      assert.equal(activityOf(m),activityOf(expected));
      assert.equal(activityOf(merge(m,m)),activityOf(m));
    }
  }
});
test("a device offline for 60 days can contribute to a day already synced by another device",()=>{
  const a=reviewSix(), b=reviewSix(undefined,true), day=vm.runInContext("today()",a.env);
  b.env.__now=a.env.__now; a.grade("Easy"); b.grade("Easy");
  a.at(60*DAY); a.grade("Easy"); const today=vm.runInContext("today()",a.env);
  const merge=(x,y)=>L.mergeProgress(x,y,a.env.__now,today), local=a.t.serialize(), offline=b.t.serialize();
  for(const m of [merge(local,offline),merge(offline,local)]){
    assert.deepEqual(totals(m),[1,{[day]:2,[today]:1}]);
    assert.equal(activityOf(merge(m,offline)),activityOf(m));
  }
});
const saveEvent=(from,to)=>to.t.on.storage({key:KEY,newValue:from.t.store.get(KEY)});
test("tabs sharing a browser continue the same writer across interleaved storage events",()=>{
  const store=new Map(), a=reviewSix(undefined,false,{store}), b=reviewSix(undefined,true,{store});
  b.env.__now=a.env.__now;
  const day=vm.runInContext("today()",a.env), writer=store.get(KEY+"-writer");
  a.grade("Easy"); saveEvent(a,b); b.grade("Easy"); saveEvent(b,a); a.grade("Easy"); saveEvent(a,b);
  for(const r of [a,b]){
    assert.deepEqual(totals(r.t.S()),[3,{[day]:3}]);
    for(const f of ["reviews","log"]) assert.deepEqual({...r.t.S().activity[f][day]},{[writer]:3});
  }
});
test("tabs sharing a browser read the latest grade and undo counters before storage events",()=>{
  const store=new Map(), a=reviewSix(undefined,false,{store}), b=reviewSix(undefined,true,{store});
  b.env.__now=a.env.__now;
  const day=vm.runInContext("today()",a.env), writer=store.get(KEY+"-writer");
  store.set(KEY,JSON.stringify(counted(writer,5,day))); saveEvent(a,a); saveEvent(a,b);
  a.grade("Easy"); b.grade("Easy");
  saveEvent(b,a); saveEvent(b,b);
  for(const r of [a,b]){
    assert.deepEqual(totals(r.t.S()),[7,{[day]:7}]);
    for(const f of ["reviews","log"]) assert.equal(r.t.S().activity[f][day][writer],7);
  }
  press(byText(a.b(),"Undo last grade")); press(byText(b.b(),"Undo last grade"));
  saveEvent(b,a); saveEvent(b,b);
  for(const p of [a.t.serialize(),b.t.serialize(),JSON.parse(store.get(KEY))]){
    assert.deepEqual(totals(p),[5,{[day]:5}]);
    for(const f of ["reviews","log"]) assert.deepEqual([...p.activity[f][day][writer]],[7,2]);
  }
});
test("grade and undo still count when local storage reads are blocked",()=>{
  const r=reviewSix(), day=vm.runInContext("today()",r.env);
  r.env.localStorage.getItem=()=>{ throw new Error("blocked"); };
  r.grade("Easy"); assert.deepEqual(totals(r.t.S()),[1,{[day]:1}]);
  press(byText(r.b(),"Undo last grade")); assert.deepEqual(totals(r.t.S()),[0,{}]);
});
test("a grade uses the local day even when lastDay is tomorrow, and Progress shows the local reviews",()=>{
  const r=reviewSix(); r.env.__now=new Date(2026,4,2,12).getTime();
  r.t.on.storage({key:KEY,newValue:JSON.stringify(counted("000000000000000a",3,laterActivityDate))});
  r.grade("Easy"); const p=r.t.S();
  assert.equal(p.lastDay,laterActivityDate); assert.deepEqual(totals(p),[3,{[activityDate]:1,[laterActivityDate]:3}]);
  assert.deepEqual(Object.values(p.activity.reviews[activityDate]),[1]);
  const page=uiEl("section"); page.id="me"; r.env.rootEl=page; r.env.renderMe();
  assert.equal(txt(walk(page).find(n=>n.children[0]&&txt(n.children[0])==="Reviews today").children[1]),"1");
});
test("a grade that crosses midnight and its undo both use the day the grade started",()=>{
  const r=reviewSix(); r.env.__now=new Date(2026,4,2,23,59,59,999).getTime();
  press(byText(r.b(),"Show answer"));
  vm.runInContext("Date.now=()=>__now++",r.env);
  press(walk(r.b()).find(n=>n.tag==="button"&&n.parent&&/grades/.test(n.parent.className)&&txt(n).startsWith("Easy")));
  assert.equal(vm.runInContext("today()",r.env),laterActivityDate);
  assert.equal(r.t.S().lastDay,activityDate); assert.deepEqual(totals(r.t.S()),[1,{[activityDate]:1}]);
  assert.deepEqual(Object.keys(r.t.S().activity.reviews),[activityDate]);
  press(byText(r.b(),"Undo last grade")); assert.deepEqual(totals(r.t.S()),[0,{}]);
  for(const f of ["reviews","log"]){ const days=r.t.serialize().activity[f];
    assert.deepEqual(Object.keys(days),[activityDate]); assert.deepEqual([...Object.values(days[activityDate])[0]],[1,1]);
  }
});
test("undo preserves another tab's work and a later stale tab save does not revive the grade",()=>{
  const store=new Map(), a=reviewSix(undefined,false,{store}), b=reviewSix(undefined,true,{store});
  b.env.__now=a.env.__now; const day=vm.runInContext("today()",a.env);
  a.t.S().lastDay=day; b.t.S().lastDay=day;
  a.grade("Easy"); saveEvent(a,b); b.grade("Easy"); saveEvent(b,a);
  const stale=store.get(KEY), otherCard=[...b.t.serialize().cards["x.1"]];
  press(byText(a.b(),"Undo last grade")); assert.deepEqual(totals(a.t.S()),[1,{[day]:1}]);
  assert.deepEqual([...a.t.serialize().cards["x.1"]],otherCard);
  const undone=store.get(KEY); a.t.on.storage({key:KEY,newValue:stale});
  assert.deepEqual(totals(a.t.S()),[1,{[day]:1}]);
  b.t.save(); saveEvent(b,a);
  assert.deepEqual(totals(a.t.S()),[1,{[day]:1}]);
  assert.deepEqual(totals(JSON.parse(store.get(KEY))),[1,{[day]:1}]);
  b.t.on.storage({key:KEY,newValue:undone}); b.grade("Easy"); saveEvent(b,a);
  assert.deepEqual(totals(a.t.S()),[2,{[day]:2}]);
  for(const f of ["reviews","log"]) assert.deepEqual([...Object.values(a.t.serialize().activity[f][day])[0]],[3,1]);
});
test("activity merges commute, are idempotent and associate across three devices",()=>{
  const a=counted("000000000000000a",20), b=counted("000000000000000b",30), c=counted("000000000000000c",5);
  const merge=mergeActivityAt, ab=merge(a,b);
  assert.deepEqual(totals(ab),[50,{[activityDate]:50}]);
  for(const m of [merge(ab,ab),merge(ab,a),merge(a,ab),merge(b,a)]) assert.equal(activityOf(m),activityOf(ab));
  for(const [x,y,z] of [[a,b,c],[b,c,a],[c,a,b]]){
    const l=merge(merge(x,y),z), r=merge(x,merge(y,z));
    assert.deepEqual(totals(l),[55,{[activityDate]:55}]);
    assert.equal(activityOf(l),activityOf(r));
  }
  const more=counted("000000000000000a",21);
  assert.deepEqual(totals(merge(ab,more)),[51,{[activityDate]:51}]);
});
test("rewritten copies supply a floor in either merge order and a field-dropping round trip adds nothing",()=>{
  const a=counted("000000000000000a",20), b=counted("000000000000000b",30), m=mergeActivityAt(a,b);
  const legacy={lastDay:activityDate,reviewsToday:70,log:{[activityDate]:80},activityV:3};
  for(const p of [mergeActivityAt(m,legacy),mergeActivityAt(legacy,m)]){
    assert.deepEqual(totals(p),[70,{[activityDate]:80}]); assert.equal(p.activity.reviews[activityDate].f,70);
    const {f,...writers}=p.activity.log[activityDate];
    assert.equal(f,80); assert.equal(L.canon(writers),L.canon(m.activity.log[activityDate]));
    const {activity,...roundTrip}=p;
    for(const closed of [mergeActivityAt(p,roundTrip),mergeActivityAt(roundTrip,p)]) assert.equal(activityOf(closed),activityOf(p));
  }
  const {activity,...roundTrip}=m;
  assert.deepEqual(totals(mergeActivityAt(mergeActivityAt(a,roundTrip),b)),totals(m));
  assert.deepEqual(totals(mergeActivityAt(mergeActivityAt(a,b),roundTrip)),totals(m));
});
test("a later day takes the plain reviews total and keeps both day buckets unless reset",()=>{
  const a=counted("000000000000000a",20), b=counted("000000000000000b",3,laterActivityDate);
  for(const m of [mergeActivityAt(a,b),mergeActivityAt(b,a)]){
    assert.deepEqual(totals(m),[3,{[activityDate]:20,[laterActivityDate]:3}]);
    assert.deepEqual({...m.activity.reviews[activityDate]},{"000000000000000a":20});
    assert.deepEqual({...m.activity.reviews[laterActivityDate]},{"000000000000000b":3});
  }
  const reset={resetAt:Date.UTC(2026,4,2),resetDay:activityDate};
  assert.equal(L.mergeProgress(a,reset).activity,undefined);
  assert.deepEqual(totals(L.mergeProgress(a,reset)),[0,{}]);
  const m=mergeActivityAt(mergeActivityAt(a,b),reset);
  assert.deepEqual(totals(m),[3,{[laterActivityDate]:3}]);
  const legacy=mergeActivityAt(b,reset);
  assert.equal(activityOf(legacy),activityOf(m));
});
test("cleanIn discards malformed activity and merging keeps only the latest 400 log totals",()=>{
  const writer="000000000000000a", t=loadUi();
  const clean=state=>{ t.env.__raw=state; return vm.runInContext("cleanIn(__raw)",t.env); };
  const broken=clean({lastDay:activityDate,reviewsToday:2,log:{[activityDate]:3},activity:{reviews:[1],log:{
    [activityDate]:{[writer]:{n:4},"000000000000000b":9007199254740992,"not-a-writer":1},"2026-02-30":{[writer]:10}
  }}});
  assert.deepEqual({...broken.activity.reviews[activityDate]},{f:2});
  assert.deepEqual({...broken.activity.log[activityDate]},{f:3});
  assert.deepEqual(totals(broken),[2,{[activityDate]:3}]);
  const log=Object.fromEntries(Array.from({length:401},(_,i)=>[new Date(activityAt-(400-i)*DAY).toISOString().slice(0,10),{[writer]:1}]));
  const raw=clean({lastDay:activityDate,activity:{log}}), [first,second]=Object.keys(log);
  assert.equal(Object.keys(raw.activity.log).length,400);
  const c=mergeActivityAt(raw,{});
  assert.equal(Object.keys(c.log).length,400); assert.equal(Object.keys(c.activity.log).length,400);
  assert.equal(c.log[first],undefined); assert.equal(c.log[second],1);
});
test("cleaned copies with a missing or stale last day still merge recent writers",()=>{
  const day=new Date(activityAt-29*DAY).toISOString().slice(0,10), stale=new Date(activityAt-60*DAY).toISOString().slice(0,10);
  const clean=o=>L.cleanSaved(o,activityAt,activityDate);
  const a=clean({...counted("000000000000000a",20,day),lastDay:activityDate});
  for(const lastDay of ["",stale]){
    const b=clean({...counted("000000000000000b",30,day),lastDay});
    for(const m of [mergeActivityAt(a,b),mergeActivityAt(b,a)]){
      assert.equal(m.log[day],50); assert.equal(Object.keys(m.activity.log[day]).length,2);
      assert.equal(activityOf(mergeActivityAt(m,b)),activityOf(m));
    }
  }
});
test("a far-future last day leaves today's and recent writers in the merge window",()=>{
  const day=new Date(activityAt-29*DAY).toISOString().slice(0,10), future=new Date(activityAt+60*DAY).toISOString().slice(0,10);
  const a=L.cleanSaved(counted("000000000000000a",20),activityAt,activityDate);
  const b=L.cleanSaved({...counted("000000000000000b",30),lastDay:future,
    activity:{log:{[activityDate]:{"000000000000000b":30},[day]:{"000000000000000b":1}}}},activityAt,activityDate);
  for(const m of [mergeActivityAt(a,b),mergeActivityAt(b,a)]){
    assert.deepEqual({...m.log},{[activityDate]:50,[day]:1});
    assert.equal(Object.keys(m.activity.log[activityDate]).length,2); assert.ok(m.activity.log[day]);
    assert.equal(activityOf(mergeActivityAt(m,m)),activityOf(m));
  }
  const tomorrow=mergeActivityAt(b,{...a,lastDay:laterActivityDate});
  assert.ok(tomorrow.activity.log[activityDate]);
  assert.ok(mergeActivityAt(a,{...b,lastDay:laterActivityDate}).activity.log[day]);
});
test("the activity size limit folds the oldest days without losing totals or counting a replay twice",()=>{
  const log={}, counts={}, expected={}, writers=Array.from({length:10},(_,i)=>i.toString(16).padStart(16,"0"));
  for(let i=0;i<400;i++){
    const day=new Date(Date.parse(activityDate)-(399-i)*DAY).toISOString().slice(0,10);
    counts[day]=Object.fromEntries(writers.map(k=>[k,i+1]));
    log[day]=10*(i+1)+(i%2?1:-1); expected[day]=Math.max(log[day],10*(i+1));
  }
  const raw={lastDay:activityDate,log,activity:{log:counts}}, merge=mergeActivityAt;
  const compact=merge(L.cleanSaved(raw,activityAt,activityDate),{});
  assert.deepEqual({...compact.log},expected);
  const retained=Object.keys(compact.activity.log).filter(k=>!Array.isArray(compact.activity.log[k]));
  assert.ok(retained.length>0&&retained.length<400); assert.deepEqual(retained,Object.keys(counts).slice(-retained.length));
  assert.ok(JSON.stringify(compact.activity).length<16000);
  for(const m of [merge(raw,raw),merge(compact,raw),merge(raw,compact),merge(compact,compact)]) assert.equal(activityOf(m),activityOf(compact));
  const old=Object.keys(counts).at(1); counts[old][writers[0]]+=10;
  expected[old]+=9;
  for(const m of [merge(compact,raw),merge(raw,compact)]){
    assert.deepEqual({...m.log},expected); assert.deepEqual([...m.activity.log[old]],[expected[old]]);
    assert.equal(activityOf(merge(m,raw)),activityOf(m));
  }
});
test("400 days of three browsers and daily undos fit the activity budget with exact totals",()=>{
  const log={}, expected={}, writers=["11111111","22222222","33333333"];
  for(let i=0;i<400;i++){
    const day=new Date(activityAt-(399-i)*DAY).toISOString().slice(0,10);
    log[day]={[writers[0]]:[12,1],[writers[1]]:13,[writers[2]]:14+i%5}; expected[day]=38+i%5;
  }
  const raw={lastDay:activityDate,activity:{v:3,log,reviews:{[activityDate]:log[activityDate]}}};
  const p=mergeActivityAt(raw,{});
  assert.ok(JSON.stringify(p.activity).length<16000);
  assert.deepEqual(totals(p),[expected[activityDate],expected]);
  assert.equal(L.canon(p.activity.log[activityDate]),L.canon(log[activityDate]));
  assert.equal(activityOf(mergeActivityAt(p,p)),activityOf(p));
});
test("the activity budget also folds oversized recent review buckets",()=>{
  const bucket=Object.fromEntries(Array.from({length:2000},(_,i)=>[i.toString(16).padStart(8,"0"),[2,1]]));
  const p=mergeActivityAt({lastDay:activityDate,activity:{v:3,reviews:{[activityDate]:bucket},log:{[activityDate]:bucket}}},{});
  assert.ok(JSON.stringify(p.activity).length<16000);
  assert.deepEqual(totals(p),[2000,{[activityDate]:2000}]);
});
test("a reload reuses the browser writer and a copied backup gets an independent writer",()=>{
  const r=reviewSix(); r.grade("Easy"); const original=r.t.serialize();
  assert.match(r.t.store.get(KEY+"-writer"),/^[0-9a-f]{8}$/);
  assert.equal(original[KEY+"-writer"],undefined);
  const copies=[loadUi({store:r.t.store}),loadUi({saved:{[KEY]:JSON.stringify(original)}})];
  for(const t of copies){ t.env.__now=r.env.__now; vm.runInContext("Date.now=()=>__now;"+cut("function touchDay","const shownStreak")+"logActivity(1,true); save();",t.env); }
  const merged=L.mergeProgress(copies[0].serialize(),copies[1].serialize());
  assert.deepEqual(totals(merged),[3,{[original.lastDay]:3}]);
  assert.equal(Object.keys(merged.activity.reviews[original.lastDay]).length,2);
});
test("an activity-only merge updates the open Progress view",()=>{
  const t=loadUi(), a={...counted("000000000000000a",20),streak:1}, b={...counted("000000000000000b",30),streak:1};
  t.setS(a); t.env.currentTab="me"; t.env.RENDER.me=()=>t.calls.push("progress");
  t.on.storage({key:KEY,newValue:JSON.stringify(b)});
  assert.deepEqual(t.calls,["progress"]); assert.deepEqual(totals(t.S()),[50,{[activityDate]:50}]);
  t.on.storage({key:KEY,newValue:JSON.stringify(b)}); assert.deepEqual(t.calls,["progress"]);
});
test("undo restores the earlier day and keeps the latest 400 activity buckets at the log limit",()=>{
  const r=reviewSix(), t=r.t, writer="000000000000000a";
  const days=vm.runInContext("Array.from({length:400},(_,i)=>daysAgo(400-i))",r.env);
  const lastDay=days.at(-1), reviews={[writer]:7}, log=Object.fromEntries(days.map(k=>[k,7]));
  Object.assign(t.S(),{lastDay,reviewsToday:7,log,activity:{reviews,log:Object.fromEntries(days.map(k=>[k,reviews]))}});
  const today=vm.runInContext("today()",r.env); r.grade("Easy");
  assert.notEqual(today,lastDay); assert.equal(t.S().reviewsToday,1); assert.deepEqual(Object.values(t.S().activity.reviews[today]),[1]);
  assert.equal(t.S().log[days[0]],undefined); assert.equal(t.S().activity.log[days.at(-30)][writer],7);
  assert.equal(Object.keys(t.S().activity.log).length,400); assert.equal(t.S().log[days.at(-30)],7);
  press(byText(r.b(),"Undo last grade"));
  assert.equal(t.S().lastDay,lastDay); assert.equal(t.S().reviewsToday,7); assert.equal(t.S().log[today],undefined);
  assert.deepEqual([...Object.values(t.serialize().activity.log[today])[0]],[1,1]);
  assert.deepEqual({...t.S().log},Object.fromEntries(days.slice(1).map(k=>[k,7])));
});
test("review: a card you forgot comes back after three other cards when a minute has already passed",()=>{
  const r=reviewSix(), seen=[r.shown()]; r.grade("Forgot"); r.at(61000);
  for(let i=0;i<5;i++){ seen.push(r.shown()); r.grade("Got it"); } assert.deepEqual(seen,["x.0","x.1","x.2","x.3","x.0","x.4"]);
});
test("review: a card you forgot never comes back before its minute, however fast you go",()=>{
  const r=reviewSix(), seen=[r.shown()]; r.grade("Forgot"); r.at(5000);
  for(let i=0;i<5;i++){ seen.push(r.shown()); if(i===3) r.at(60000); r.grade("Got it"); } assert.deepEqual(seen,["x.0","x.1","x.2","x.3","x.4","x.0"]);
});
test("review: moving a forgotten card earlier changes the queue only, every stored card is what schedule() gives",()=>{
  const r=reviewSix(), S=()=>r.t.S(), start=JSON.parse(JSON.stringify(S().cards)), ev=[], seen=[];
  const go=lab=>{ const id=r.shown(); seen.push(id); ev.push([id,{Forgot:0,Hard:1,"Got it":2,Easy:3}[lab],r.env.__now]); r.grade(lab); };
  go("Forgot"); r.at(61000); go("Hard"); go("Forgot"); go("Easy"); go("Got it"); r.at(61000); go("Got it"); go("Got it"); go("Got it");
  assert.equal(seen.indexOf("x.0",1),4,"the forgotten card came back after three others: "+seen);
  const want={}; for(const [id,c] of Object.entries(start)) want[id]=Object.assign({},c); for(const [id,g,now] of ev) want[id]=L.schedule(want[id],g,now,0.9);
  const ids=Object.keys(want); assert.deepEqual(Object.keys(S().cards).sort(),ids.sort());
  for(const id of ids) assert.equal(JSON.stringify(L.packCard(S().cards[id])),JSON.stringify(L.packCard(want[id])),id);
  assert.equal(S().reviewsToday,ev.length); assert.equal(JSON.stringify(Object.keys(S().cards[ev[0][0]]).sort()),JSON.stringify(Object.keys(want[ev[0][0]]).sort()));
});
test("undo: puts the last graded card back exactly as it was, with the day's counters, one grade deep",()=>{
  const r=reviewSix(), before=r.full(), live=JSON.stringify(r.t.S().cards["x.0"]);
  r.grade("Easy"); assert.notEqual(r.full(),before); assert.equal(r.shown(),"x.1"); press(byText(r.b(),"Undo last grade"));
  assert.equal(r.shown(),"x.0"); assert.equal(withoutActivity(r.full()),withoutActivity(before)); assert.equal(JSON.stringify(r.t.S().cards["x.0"]),live); assert.ok(!byText(r.b(),"Undo last grade"));
  r.grade("Got it"); r.grade("Got it"); press(byText(r.b(),"Undo last grade")); assert.equal(r.shown(),"x.1","only the latest grade"); assert.ok(!byText(r.b(),"Undo last grade"));
  assert.equal(JSON.parse(r.full()).reviewsToday,1);
});
test("undo: a forgotten card taken back leaves the queue as it was, and the counters, log and session as they were",()=>{
  const r=reviewSix(), S=()=>r.t.S(); r.grade("Got it"); const before=r.full(), live=JSON.stringify(S().cards["x.1"]), seen=[];
  r.grade("Forgot"); assert.equal(r.shown(),"x.2"); press(byText(r.b(),"Undo last grade")); assert.equal(withoutActivity(r.full()),withoutActivity(before)); assert.equal(JSON.stringify(S().cards["x.1"]),live);
  for(let i=0;i<5;i++){ seen.push(r.shown()); r.grade("Got it"); } assert.deepEqual(seen,["x.1","x.2","x.3","x.4","x.5"],"the undone card is back at the front, in order, and nothing was moved by the undone Forgot");
});
test("undo: a second open tab gives the grade back too, and its next save doesn't bring it back",()=>{
  const r=reviewSix(), S=()=>r.t.S(), raw=()=>r.t.store.get(KEY); const before=JSON.stringify(S().cards["x.0"]);
  r.grade("Got it"); const other=loadUi({saved:{[KEY]:raw()}}), graded=JSON.stringify(other.S().cards["x.0"]); assert.notEqual(graded,before);
  press(byText(r.b(),"Undo last grade")); other.on.storage({key:KEY+"-undone",newValue:r.t.store.get(KEY+"-undone")}); other.on.storage({key:KEY,newValue:raw()});
  assert.equal(other.S().cards["x.0"].r,JSON.parse(before).r); const merged=L.mergeProgress(r.t.serialize(),other.serialize()); assert.equal(merged.cards["x.0"][2],JSON.parse(before).r);
  other.on.storage({key:KEY+"-undone",newValue:"not json"}); assert.equal(other.S().cards["x.0"].r,JSON.parse(before).r);
});
test("undo: a new day's reset by the grade is put back too (streak, freezes, day, counters, empty log)",()=>{
  const r=reviewSix(), S=()=>r.t.S(); Object.assign(S(),{streak:4,freezes:1,freezeUsed:0,lastDay:"2000-01-01",reviewsToday:7,newToday:2,log:{"2000-01-01":3}}); S().session={day:"2000-01-01",done:{lesson:1}};
  const before=r.full(); r.grade("Got it"); assert.notEqual(r.full(),before); press(byText(r.b(),"Undo last grade")); assert.equal(withoutActivity(r.full()),withoutActivity(before));
  assert.ok(!("review" in S().session.done)&&!(vm.runInContext("today()",r.env) in S().log),"keys that did not exist are removed, not left undefined");
});
test("undo: gone when the session ends, and refused when a sync changed the card meanwhile",()=>{
  const r=reviewSix(); r.grade("Got it"); const p=r.t.serialize(); p.cards["x.0"][5]+=7; r.t.setS(p); const after=r.full();
  press(byText(r.b(),"Undo last grade")); assert.equal(r.t.S().cards["x.0"].t,p.cards["x.0"][5]*60000); assert.equal(r.full(),after,"nothing restored"); assert.ok(texts(r.b()).includes("That card changed on another device, so it can't be undone."));
  assert.ok(!byText(r.b(),"Undo last grade"),"button removed after the refusal");
  for(let i=0;i<5;i++) r.grade("Got it"); assert.ok(/come back in 10 min/.test(texts(r.b()).join(" ")),"the six new cards wait 10 min"); press(byText(r.b(),"Finish for now")); assert.ok(texts(r.b()).includes("Review done")); assert.ok(!byText(r.b(),"Undo last grade"));
});
test("undo: from the waiting screen the card comes back and the wait is cancelled",()=>{
  const sc=loadScreens({harakat:"never"}), {env,t}=sc; t.S().cards={"u1.0":sc.card(0,0,0)}; env.sched=(c,g,n)=>L.schedule(c,g,n,0.9);
  vm.runInContext(cut("function touchDay","const shownStreak"),env); const full=()=>{ const p=t.serialize(); delete p.updatedAt; return JSON.stringify(p); }, before=full();
  env.startReview(null); press(byText(sc.spy.view.body,"Show answer")); press(walk(sc.spy.view.body).find(n=>txt(n).startsWith("Forgot")&&n.tag==="button"));
  assert.ok(/comes? back in/.test(texts(sc.spy.view.body).join(" "))); press(byText(sc.spy.view.body,"Undo last grade"));
  assert.equal(withoutActivity(full()),withoutActivity(before)); assert.ok(byText(sc.spy.view.body,"Show answer")); assert.equal(t.timers.size,0);
});
test("review: a card due in exactly 10 minutes is on the waiting screen even when the clock moved on a millisecond or more",()=>{
  for(const [st,i,lab] of [[0,0,"Got it"],[-1,8,"Forgot"]]) for(const step of [0,1,7]){
    const sc=loadScreens({harakat:"never"}), {env,t}=sc; t.S().cards={"u1.0":sc.card(st,i,st<0?4:0)}; env.sched=(c,g,n)=>L.schedule(c,g,n,0.9);
    vm.runInContext(`globalThis.__now=Math.floor(Date.now()/60000)*60000; Date.now=()=>(globalThis.__now+=${step});`+cut("function touchDay","const shownStreak"),env);
    env.startReview(null); press(byText(sc.spy.view.body,"Show answer")); press(walk(sc.spy.view.body).find(n=>txt(n).startsWith(lab)&&n.tag==="button"));
    assert.ok(/1 card comes back in 10 min/.test(texts(sc.spy.view.body).join(" ")),`${lab}, clock +${step} ms: ${texts(sc.spy.view.body).join("|")}`);
  }
});
test("review: Finish for now ends the wait; the waiting timer does not bring the waiting screen back over Review done",()=>{
  const sc=loadScreens({harakat:"never"}), {env,t}=sc; t.S().cards={"u1.0":sc.card(0,0,0)}; env.sched=(c,g,n)=>L.schedule(c,g,n,0.9);
  vm.runInContext(cut("function touchDay","const shownStreak"),env); env.startReview(null); const b=()=>sc.spy.view.body;
  press(byText(b(),"Show answer")); press(walk(b()).find(n=>txt(n).startsWith("Got it")&&n.tag==="button")); assert.ok(/comes back in/.test(texts(b()).join(" ")));
  press(byText(b(),"Finish for now")); assert.ok(texts(b()).includes("Review done")); t.runTimers();
  assert.ok(texts(b()).includes("Review done"),texts(b()).join("|")); assert.equal(t.timers.size,0,"no timer left");
});
test("review waiting refresh and Continue only request focus from inside the review or the page body",()=>{
  for(const where of ["inside","outside","body",null]){
    const sc=loadScreens({harakat:"never"}), {env,t}=sc, doc=env.document;
    t.S().cards={"u1.0":sc.card(0,0,0)}; env.sched=(c,g,n)=>L.schedule(c,g,n,0.9);
    vm.runInContext(cut("function touchDay","const shownStreak"),env);
    env.startReview(null); const b=sc.spy.view.body, close=uiEl("button"); doc.body=uiEl("body");
    press(byText(b,"Show answer")); press(walk(b).find(n=>txt(n).startsWith("Got it")&&n.tag==="button"));
    const active=go=>where==="inside"?go:where==="outside"?close:where==="body"?doc.body:null;
    doc.activeElement=active(byText(b,"Finish for now")); t.runTimers();
    const go=byText(b,"Finish for now"); assert.equal(!!go.focused,where!=="outside");
    doc.activeElement=active(go); press(go);
    assert.equal(!!byText(b,"Continue").focused,where!=="outside");
  }
});
const WORD={id:"cabc1",ar:"قهوة",tr:"gahwa",en:"coffee"}, wcard=()=>[1,5,2,GT+9999,0,GT+60,-1,1];
test("delete my own word: a second tap deletes the word and its card; the first tap wears off; course cards have no such button",()=>{
  const sc=loadScreens({harakat:"never"}), {env,t}=sc; t.S().custom=[{...WORD}]; sc.items.cabc1=Object.assign({unit:"custom",stage:"custom"},WORD);
  t.S().cards={cabc1:sc.card(0,0,0),"u1.0":Object.assign(sc.card(0,0,0),{d:5})}; env.startReview(null); const b=()=>sc.spy.view.body;
  const del=byText(b(),"Delete this word"); press(del); assert.equal(txt(del),"Tap again to delete"); assert.equal(t.S().custom.length,1);
  t.runTimers(); assert.equal(txt(del),"Delete this word"); press(del); press(del);
  assert.deepEqual([...t.S().custom],[]); assert.equal(t.S().cards.cabc1,undefined); assert.ok(t.S().deleted.cabc1>0);
  assert.ok(!byText(b(),"Delete this word"),"the next card is a course card");
});
test("delete my own word: the deletion wins every merge, a later grade elsewhere included; junk is dropped; a reset clears only what came before it",()=>{
  const T=GNOW, here={updatedAt:T,deleted:{cabc1:T},custom:[],cards:{}}, there={updatedAt:T+9000,custom:[WORD],cards:{cabc1:wcard()}};
  for(const m of [L.mergeProgress(here,there),L.mergeProgress(there,here)]){ assert.deepEqual([...m.custom],[]); assert.equal(m.cards.cabc1,undefined); assert.equal(m.deleted.cabc1,T); }
  assert.deepEqual({...L.cleanSaved({deleted:{"u1.0":5,cabc1:"x",cdef2:7,m:{}}},now,"2026-11-14").deleted},{cdef2:7});
  const sp=L.splitProgress(here); assert.equal(sp.meta.deleted.cabc1,T); assert.equal(L.joinProgress(sp.meta,sp.shards).deleted.cabc1,T);
  for(const [R,kept] of [[T+60000,false],[T-60000,true]]){ const reset={updatedAt:R,resetAt:R,resetDay:GDAY,cards:{}}; const m=L.mergeProgress(here,reset); assert.equal(!!(m.deleted||{}).cabc1,kept,String(R)); }
  for(const o of [{},{built:true}]){ const u=loadUi(o); u.setS({deleted:{cabc1:T}}); assert.equal(u.serialize().deleted.cabc1,T); }
});
test("delete my own word: the other device loses it through github and through the account",async()=>{
  const hub=fakeHub(), a=dev(hub,prog({custom:[WORD],cards:{cabc1:wcard()}})), b=dev(hub,prog({custom:[WORD],cards:{cabc1:wcard()}}));
  await a.sync(); await b.sync(); a.local=L.mergeProgress(a.local,{updatedAt:GNOW+5,deleted:{cabc1:GNOW},custom:[],cards:{}}); await a.sync(); await b.sync();
  assert.deepEqual([...b.local.custom],[]); assert.equal(b.local.cards.cabc1,undefined);
  const db=fakeDb(), one=loadUi(), two=loadUi(); one.use(db,"u1"); two.use(db,"u1");
  one.setS(saved({custom:[WORD],cards:{cabc1:wcard()}})); await one.pushRemote(); await two.pushRemote(); assert.equal(two.S().custom.length,1);
  const p=two.serialize(); p.custom=[]; delete p.cards.cabc1; p.deleted={cabc1:Date.now()}; two.setS(p); await two.pushRemote(); await one.pushRemote();
  assert.deepEqual([...one.S().custom],[]); assert.equal(one.S().cards.cabc1,undefined);
});
test("delete my own word: a marker removes only an added word, never a course card, even from a hand-edited backup; an old copy without the field still merges",()=>{
  const course={"u1.0":wcard(),"s1u1.s0":wcard(),"m.0":wcard(),"g1x":wcard()}, bad={updatedAt:GNOW+9,deleted:{"u1.0":GNOW,"m.0":GNOW,"s1u1.s0":GNOW,"g1x":GNOW,"__proto__":GNOW,"c":-5,"cq":0,"cz":"9"},custom:[],cards:{}};
  const clean=L.cleanSaved(bad,GNOW+99,GDAY); assert.deepEqual({...clean.deleted},{});
  for(const m of [L.mergeProgress({updatedAt:GNOW,cards:course},bad),L.mergeProgress(bad,{updatedAt:GNOW,cards:course})]){ assert.deepEqual(Object.keys(m.cards).sort(),Object.keys(course).sort()); assert.deepEqual({...m.deleted},{}); }
  const u=loadUi(); u.setS(Object.assign({},bad,{cards:course})); assert.deepEqual(Object.keys(u.serialize().cards).sort(),Object.keys(course).sort()); assert.deepEqual({...u.serialize().deleted},{});
  const old={updatedAt:GNOW,custom:[WORD],cards:{cabc1:wcard()}}, m1=L.mergeProgress(old,{updatedAt:GNOW-5,cards:{}}), m2=L.mergeProgress({updatedAt:GNOW-5,cards:{}},old);
  for(const m of [m1,m2]){ assert.equal(m.custom.length,1); assert.ok(m.cards.cabc1); assert.deepEqual({...(m.deleted||{})},{}); }
  const uo=loadUi(); uo.setS(old); assert.deepEqual({...uo.S().deleted},{}); assert.equal(uo.S().custom.length,1);
});
test("delete my own word: the later time wins per key, and a word added again under a new id is untouched",()=>{
  const a={updatedAt:GNOW,deleted:{cabc1:100,cold:9},cards:{}}, b={updatedAt:GNOW+1,deleted:{cabc1:300,cxyz:5},custom:[{...WORD,id:"cnew9"}],cards:{cnew9:wcard()}};
  for(const m of [L.mergeProgress(a,b),L.mergeProgress(b,a)]){ assert.deepEqual({...m.deleted},{cabc1:300,cold:9,cxyz:5}); assert.equal(m.custom.length,1); assert.ok(m.cards.cnew9); }
  const m=L.mergeProgress(a,{updatedAt:GNOW,resetAt:GNOW+50,resetDay:GDAY,cards:{}}); assert.deepEqual({...m.deleted},{}); // before the reset
  const m2=L.mergeProgress({updatedAt:GNOW,deleted:{cabc1:GNOW+80},cards:{}},{updatedAt:GNOW,resetAt:GNOW+50,resetDay:GDAY,cards:{}}); assert.deepEqual({...m2.deleted},{cabc1:GNOW+80}); // after it
});
test("delete my own word: a card you just forgot and then delete cannot be brought back by undo, and the next card has no undo button",()=>{
  const r=reviewSix("cabc1"), S=()=>r.t.S(); r.grade("Forgot"); r.at(61000);
  for(const id of ["x.1","x.2","x.3"]){ assert.equal(r.shown(),id); press(byText(r.b(),"Hide it from reviews")); }
  assert.equal(r.shown(),"cabc1"); assert.ok(byText(r.b(),"Undo last grade"),"the snapshot of the word's grade is still offered");
  const del=byText(r.b(),"Delete this word"); press(del); press(del);
  assert.equal(S().cards.cabc1,undefined); assert.deepEqual([...S().custom],[]); assert.equal(r.shown(),"x.4"); assert.ok(!byText(r.b(),"Undo last grade"),"snapshot dropped");
  r.grade("Got it"); for(let i=0;i<3;i++) assert.notEqual(r.shown(),"cabc1"); assert.equal(S().cards.cabc1,undefined);
  assert.ok(!byText(r.b(),"Delete this word"),"a course card has no such button");
});
test("delete my own word: joining the account copy drops a stale shard card of a deleted word, and leaves a copy without the field alone",()=>{
  const {meta,shards}=L.splitProgress({updatedAt:5,cards:{cabc1:wcard(),"u1.0":wcard()},custom:[WORD]}); meta.deleted={cabc1:9,"u1.0":9};
  const j=L.joinProgress(meta,shards); assert.deepEqual(Object.keys(j.cards),["u1.0"]); assert.deepEqual([...j.custom],[]); assert.deepEqual({...j.deleted},{cabc1:9});
  assert.equal("deleted" in L.joinProgress({updatedAt:5},{}),false);
});
// ===== a stage you have reached stays open =====
const U2={id:"s2u001",stage:2,title:"Shopping",goal:"g",tip:"t",items:[{ar:"بكم",tr:"bcham",en:"how much"}],dialogue:[]};
function stageScreens(o){
  const sc=loadScreens(), {env,t}=sc; if(o) t.setS(o); Object.assign(env,{STAGE_NAMES:{0:"Foundations",1:"Survival",2:"Everyday",3:"C",4:"F",5:"N",6:"O"},STAGE_LEVELS:{1:"A1",2:"A2",3:"B1",4:"B2",5:"C1"},MSA:[],nextUnit:()=>({kind:"consolidate"})});
  sc.items["s2u001.0"]=Object.assign({id:"s2u001.0",unit:"s2u001",stage:2},U2.items[0]); env.__set(sc.items,[UNIT,U2],{});
  vm.runInContext(cut("const unitsOfStage=","function nextUnit")+cut("function renderLessons","let curLetter=0"),env);
  t.S().unitsDone={sounds:"2026-11-01",u1:"2026-11-01"}; return sc;
}
const lessonBtn=(sec,title)=>walk(sec).find(n=>n.tag==="button"&&/\bunit\b/.test(n.className)&&texts(n).includes(title));
test("stage reached: forgotten cards lower the percentage but not the lessons; a device that has not heard keeps its own lock",()=>{
  const sc=stageScreens(); for(let i=0;i<4;i++) sc.t.S().cards["u1."+i]=sc.card(-1,8,4);
  assert.equal(sc.env.currentStage(),2); assert.ok(sc.t.S().stageOpen["2"]>0);
  sc.t.S().cards["u1.0"]=sc.card(0,0,5); sc.t.S().cards["u1.1"]=sc.card(0,0,5);
  assert.equal(sc.env.currentStage(),2); const sec=uiEl("div"); sc.env.renderLessons(sec);
  assert.equal(lessonBtn(sec,"Shopping").disabled,false); assert.ok(texts(sec).some(s=>/50% known for a week\+/.test(s)));
  const other=stageScreens(); other.t.S().cards={"u1.0":other.card(0,0,5)}; const s2=uiEl("div"); other.env.renderLessons(s2); assert.equal(lessonBtn(s2,"Shopping").disabled,true);
});
test("stage reached: the known percentage is the computed one, whatever is remembered; the time is set once",()=>{
  const sc=stageScreens(); for(let i=0;i<4;i++) sc.t.S().cards["u1."+i]=sc.card(-1,8,4);
  assert.equal(sc.env.currentStage(),2); const first=sc.t.S().stageOpen["2"]; sc.t.S().cards["u1.0"]=sc.card(0,0,5); sc.t.S().cards["u1.1"]=sc.card(0,0,5);
  assert.equal(sc.env.currentStage(),2); assert.equal(sc.t.S().stageOpen["2"],first);
  assert.equal(sc.env.stageInfo(1).frac,0.5); assert.equal(sc.env.stageInfo(1).complete,false);
  sc.t.S().stageOpen={2:1,3:1,6:1}; assert.equal(sc.env.stageInfo(1).frac,0.5); assert.equal(sc.env.stageInfo(2).frac,0); assert.equal(sc.env.currentStage(),6);
  assert.equal(sc.env.liveStage(),1);
});
test("stage reached: merges keep the earliest time per stage in both orders; junk is dropped; a reset clears what came before it; backups keep it",()=>{
  const a={updatedAt:2,stageOpen:{2:500,3:900}}, b={updatedAt:1,stageOpen:{2:300}};
  for(const m of [L.mergeProgress(a,b),L.mergeProgress(b,a)]) assert.deepEqual({...m.stageOpen},{2:300,3:900});
  assert.deepEqual({...L.cleanSaved({stageOpen:{1:5,2:"x",3:7,9:4,"u1":3}},now,"2026-11-14").stageOpen},{3:7});
  const reset={updatedAt:GNOW,resetAt:GNOW,resetDay:GDAY,cards:{}}; const stale={updatedAt:5,stageOpen:{2:GNOW-DAY,3:GNOW+60000}};
  // a copy that never heard of the reset keeps no stage at all, even one stamped after it (it was derived from progress the reset removes)
  for(const m of [L.mergeProgress(stale,reset),L.mergeProgress(reset,stale)]) assert.deepEqual({...m.stageOpen},{});
  // a copy that already knows the reset keeps a stage recorded at or after it
  const knows={updatedAt:GNOW+9,resetAt:GNOW,resetDay:GDAY,stageOpen:{2:GNOW-1,3:GNOW,4:GNOW+60000},cards:{}};
  for(const m of [L.mergeProgress(knows,reset),L.mergeProgress(reset,knows)]) assert.deepEqual({...m.stageOpen},{3:GNOW,4:GNOW+60000});
  const sp=L.splitProgress(a); assert.deepEqual({...L.joinProgress(sp.meta,sp.shards).stageOpen},{2:500,3:900});
  for(const o of [{},{built:true}]){ const u=loadUi(o); u.setS({stageOpen:{2:500}}); assert.equal(u.serialize().stageOpen["2"],500); }
});
test("stage reached: the other device gets it through github and through the account",async()=>{
  const hub=fakeHub(), a=dev(hub,prog({stageOpen:{2:GNOW-5}})), b=dev(hub,prog({})); await a.sync(); await b.sync(); assert.equal(b.local.stageOpen["2"],GNOW-5);
  const db=fakeDb(), one=loadUi(), two=loadUi(); one.use(db,"u1"); two.use(db,"u1"); one.setS(saved({stageOpen:{3:777}})); await one.pushRemote(); await two.pushRemote(); assert.equal(two.S().stageOpen["3"],777);
});
test("stage reached: a device that has not reached it gains it by merging, and a merge never takes one away, in either order",()=>{
  const sets=[{},{2:5},{2:9,3:4},{4:1},{2:5,3:7,4:8,5:9,6:10}], flat=m=>Object.keys(m.stageOpen).sort().join();
  for(const x of sets) for(const y of sets){ const want=[...new Set([...Object.keys(x),...Object.keys(y)])].sort().join();
    for(const m of [L.mergeProgress({updatedAt:1,stageOpen:x},{updatedAt:2,stageOpen:y}),L.mergeProgress({updatedAt:2,stageOpen:y},{updatedAt:1,stageOpen:x})]){ assert.equal(flat(m),want);
      for(const k of Object.keys(m.stageOpen)) assert.equal(m.stageOpen[k],Math.min(...[x[k],y[k]].filter(v=>v>0))); } }
  const m=L.mergeProgress({updatedAt:9,stageOpen:{2:5}},{updatedAt:1,stageOpen:{2:7,3:4}}); assert.deepEqual({...m.stageOpen},{2:5,3:4}); assert.deepEqual({...L.mergeProgress(m,m).stageOpen},{2:5,3:4});
});
test("stage reached: a damaged or hand-edited backup can not raise it past the real stages or make it fractional, in cleanSaved, merging or loading",()=>{
  const bad={updatedAt:99,stageOpen:{7:1,8:1,"2.5":1,"-3":1,"02":1,"3":-4,"4":0,"5":"9","6":null,"1":5,"0":5,"":5,"2e0":5,"__proto__":5,constructor:5,"u1":3}};
  assert.deepEqual({...L.cleanSaved(bad,now,"2026-11-14").stageOpen},{});
  for(const junk of [5,"x",null,[2,3],[5,5,5,5,5,5,5],true]) assert.deepEqual({...L.cleanSaved({stageOpen:junk},now,"2026-11-14").stageOpen},{});
  const good={updatedAt:1,stageOpen:{2:500}};
  for(const m of [L.mergeProgress(good,bad),L.mergeProgress(bad,good),L.mergeProgress(good,{updatedAt:99,stageOpen:[2,3,4,5,6,7]}),L.mergeProgress({updatedAt:99,stageOpen:"x"},good)]) assert.deepEqual({...m.stageOpen},{2:500});
  const u=loadUi(); u.setS(bad); assert.deepEqual({...u.S().stageOpen},{}); assert.deepEqual({...u.serialize().stageOpen},{});
  const sp=L.splitProgress(bad); assert.deepEqual({...L.joinProgress(sp.meta,sp.shards).stageOpen},{});
  const sc=stageScreens({stageOpen:{7:1,"2.5":1,9:1}}); assert.equal(sc.env.currentStage(),sc.env.liveStage()); assert.ok(sc.env.currentStage()<=6);
});
test("stage reached: start over clears it, and an older value held by another device does not bring it back",()=>{
  const R=GNOW, old={updatedAt:R-5000,stageOpen:{2:R-9000,3:R-8000}}, reset={updatedAt:R,resetAt:R,resetDay:GDAY,cards:{}};
  for(const m of [L.mergeProgress(old,reset),L.mergeProgress(reset,old)]){ assert.deepEqual({...m.stageOpen},{}); assert.deepEqual({...L.mergeProgress(m,old).stageOpen},{}); assert.deepEqual({...L.mergeProgress(old,m).stageOpen},{}); }
  const u=loadUi({dom:true}); u.setS({stageOpen:{2:500,4:600}}); u.startOver(); assert.deepEqual({...u.S().stageOpen},{});
  const after=u.serialize(); assert.deepEqual({...after.stageOpen},{});
  const staleOld={updatedAt:after.resetAt-5000,stageOpen:{2:500,4:600},resetAt:0};
  for(const m of [L.mergeProgress(staleOld,after),L.mergeProgress(after,staleOld)]) assert.deepEqual({...m.stageOpen},{});
  const reopened={...after,stageOpen:{3:after.resetAt+7},updatedAt:after.updatedAt+9};
  for(const m of [L.mergeProgress(staleOld,reopened),L.mergeProgress(reopened,staleOld)]) assert.deepEqual({...m.stageOpen},{3:after.resetAt+7});
});
test("stage reached: a copy from before this change (no such field) still loads, merges and saves cleanly",()=>{
  const old={updatedAt:5,cards:{},unitsDone:{u1:"2026-11-01"},custom:[],streak:2,lastDay:"2026-11-24"};
  assert.ok("stageOpen" in L.cleanSaved(old,now,"2026-11-14")); assert.deepEqual({...L.cleanSaved(old,now,"2026-11-14").stageOpen},{});
  for(const m of [L.mergeProgress(old,{updatedAt:3,cards:{}}),L.mergeProgress({updatedAt:3,cards:{}},old),L.mergeProgress(old,old)]) assert.deepEqual({...m.stageOpen},{});
  for(const m of [L.mergeProgress(old,{updatedAt:3,stageOpen:{4:8}}),L.mergeProgress({updatedAt:3,stageOpen:{4:8}},old)]) assert.deepEqual({...m.stageOpen},{4:8});
  const u=loadUi(); u.setS(old); assert.deepEqual({...u.S().stageOpen},{}); assert.deepEqual({...u.serialize().stageOpen},{}); assert.equal(u.S().streak,2);
  const sp=L.splitProgress(old); assert.ok(Object.keys(L.joinProgress(sp.meta,sp.shards)).includes("cards"));
});
// the review with a store behind it (path "claude" = account store, "gh" = github hub, "local" = none): cards that were really graded before (r>=1),
// a clock and timers the test moves (adv), and the remote to compare with
async function reviewSync(path,{n=6,day=null}={}){
  const hub=path==="gh"?fakeHub():null, db=path==="claude"?fakeDb():null, store=new Map(path==="gh"?[[KEY+"-gh",CFG]]:[]);
  const sc=loadScreens({harakat:"never",ui:path==="gh"?{pwa:true,store,fetch:hub.fetch}:{store}}), {env,t}=sc;
  const ids=[...Array(n).keys()].map(i=>"x."+i), ar=[...Array(n).keys()].map(i=>["هلا","زين","شاي","قهوة","ماي","خبز","لبن","تمر","سمك"][i]||"كلم"+"ا".repeat(i));
  vm.runInContext("globalThis.__now=Math.floor(Date.now()/60000)*60000; Date.now=()=>globalThis.__now;"+cut("function touchDay","const shownStreak"),env);
  ids.forEach((id,i)=>{ sc.items[id]={id,unit:"x"+i,stage:1,ar:ar[i],tr:"t",en:"e"+i}; t.S().cards[id]=Object.assign(sc.card(0,0,2),{d:i+1,t:env.__now-3*864e5}); });
  if(day) Object.assign(t.S(),day);
  const q=[]; let tid=0; env.setTimeout=(f,ms)=>{ q.push({id:++tid,at:env.__now+ms,f}); return tid; }; env.clearTimeout=id=>{ const i=q.findIndex(x=>x.id===id); if(i>=0) q.splice(i,1); };
  const adv=async ms=>{ const end=env.__now+ms; for(;;){ q.sort((a,b)=>a.at-b.at||a.id-b.id); const x=q[0]; if(!x||x.at>end) break; q.shift(); env.__now=Math.max(env.__now,x.at); x.f(); await tick(); } env.__now=end; await tick(); };
  if(path==="claude"){ t.use(db,"u1"); await t.pushRemote(); } if(path==="gh"){ assert.ok(t.gh()); await env.ghSync("manual"); await tick(); }
  await adv(61000); // past the github gap
  env.sched=(c,g,n)=>L.schedule(c,g,n,0.9); const focused=[], said=[]; env.announce=x=>{ said.push(x); };
  env.document.createElement=tag=>{ const e=uiEl(tag); e.focus=()=>{ focused.push(e); }; return e; }; env.startReview(null); const b=()=>sc.spy.view.body;
  const shown=()=>ids[ar.indexOf((walk(b()).find(n=>/\bsay\b/.test(n.className))||{attrs:{}}).attrs["aria-label"]?.slice(6))];
  const grade=lab=>{ press(byText(b(),"Show answer")); press(walk(b()).find(n=>n.tag==="button"&&n.parent&&/grades/.test(n.parent.className)&&txt(n).startsWith(lab))); };
  const full=()=>{ const p=t.serialize(); delete p.updatedAt; return JSON.stringify(p); };
  const remote=()=>path==="gh"?JSON.stringify([...hub.files].map(([k,v])=>[k,k==="progress.json"?Object.assign(JSON.parse(v.text),{updatedAt:0}):v.text]).sort()):path==="claude"?JSON.stringify([...db.m].map(([k,v])=>[k,Object.assign({},v,{updatedAt:0})]).sort()):"";
  return {sc,env,t,b,shown,grade,full,remote,adv,focused,said,hub,db,undoBtn:()=>byText(b(),"Undo last grade"),sync:()=>path==="gh"?env.ghSync("manual"):t.pushRemote()};
}
const SYNCED="That grade has already synced, so it can't be undone.";
for(const path of ["claude","gh"]) test(`undo holds the push (${path}): nothing is uploaded while an undo is open, and remote totals are restored`,async()=>{
  const r=await reviewSync(path), remoteBefore=r.remote(), before=r.full();
  r.grade("Easy"); await r.adv(2000); assert.equal(r.remote(),remoteBefore,"held"); assert.notEqual(r.full(),before);
  press(r.undoBtn()); assert.equal(withoutActivity(r.full()),withoutActivity(before)); await r.adv(10000);
  assert.equal(withoutActivity(r.remote()),withoutActivity(remoteBefore)); assert.equal(withoutActivity(r.full()),withoutActivity(before));
  const saved=JSON.parse(r.remote()).map(([,v])=>v).find(v=>v.activity);
  assert.deepEqual(Object.values(Object.values(saved.activity.reviews)[0]),[[1,1]]);
});
test("undo after the grade synced is refused, drawn no more, and changes nothing",async()=>{
  const r=await reviewSync("claude"), remoteBefore=r.remote(); r.grade("Easy"); const btn=r.undoBtn(); assert.ok(btn); await r.adv(9000);
  assert.notEqual(r.remote(),remoteBefore,"pushed after the hold"); const state=r.full(); press(btn);
  assert.ok(texts(r.b()).includes(SYNCED)); assert.equal(r.full(),state); assert.ok(!r.undoBtn(),"button removed");
  // a screen drawn after the grade went out has no button
  const w=await reviewSync("claude",{n:1}); w.grade("Forgot"); assert.ok(w.undoBtn()); await w.adv(9000); await w.adv(53000);
  assert.ok(byText(w.b(),"Show answer"),"the card is back"); assert.ok(!w.undoBtn(),"not drawn once sent");
});
test("undo: a page hidden at 2 s pushes at once and the undo is then refused",async()=>{
  for(const path of ["claude","gh"]){ const r=await reviewSync(path), remoteBefore=r.remote(); r.grade("Easy"); await r.adv(2000); assert.equal(r.remote(),remoteBefore);
    const btn=r.undoBtn(); r.env.document.visibilityState="hidden"; r.t.on.visibilitychange(); await tick(); assert.notEqual(r.remote(),remoteBefore,path);
    const state=r.full(); press(btn); assert.ok(texts(r.b()).includes(SYNCED),path); assert.equal(r.full(),state); }
});
test("undo: Sync now during the hold pushes at once and the undo is then refused",async()=>{
  for(const path of ["claude","gh"]){ const r=await reviewSync(path), remoteBefore=r.remote(); r.grade("Easy"); await r.adv(1000); await r.sync(); await tick();
    assert.notEqual(r.remote(),remoteBefore,path); press(r.undoBtn()); assert.ok(texts(r.b()).includes(SYNCED),path); }
});
test("undo hold: grading every 5 s never delays a push past 30 s, and the undo open then is refused",async()=>{
  for(const path of ["claude","gh"]){ const r=await reviewSync(path,{n:9}), remoteBefore=r.remote();
    for(let k=0;k<6;k++){ r.grade("Got it"); await r.adv(5000); if(k<5) assert.equal(r.remote(),remoteBefore,`${path}: still held at ${(k+1)*5} s`); }
    assert.notEqual(r.remote(),remoteBefore,path+": pushed by 31 s"); press(r.undoBtn()); assert.ok(texts(r.b()).includes(SYNCED),path); }
});
test("undo hold: a grade on a new day, undone within the hold, leaves the remote's day, streak, freezes and log as they were",async()=>{
  for(const path of ["claude","gh"]){ const r=await reviewSync(path,{day:{streak:4,freezes:1,freezeUsed:0,lastDay:"2000-01-01",reviewsToday:7,newToday:2,log:{"2000-01-01":3}}});
    if(path==="claude") await r.t.pushRemote(); else await r.env.ghSync("manual"); await tick(); const remoteBefore=r.remote(), before=r.full();
    r.grade("Got it"); assert.notEqual(r.full(),before); await r.adv(2000); press(r.undoBtn()); await r.adv(10000);
    assert.equal(withoutActivity(r.remote()),withoutActivity(remoteBefore),path); assert.equal(withoutActivity(r.full()),withoutActivity(before)); }
});
test("undo hold: the waiting screen does not push, and an undo from it leaves the remote as it was",async()=>{
  for(const path of ["claude","gh"]){ const r=await reviewSync(path,{n:1}), remoteBefore=r.remote(), before=r.full();
    r.grade("Forgot"); assert.ok(/comes? back in/.test(texts(r.b()).join(" "))); await r.adv(3000); assert.equal(r.remote(),remoteBefore,path+": no forced push");
    press(r.undoBtn()); assert.equal(withoutActivity(r.full()),withoutActivity(before)); assert.ok(byText(r.b(),"Show answer")); await r.adv(10000);
    assert.equal(withoutActivity(r.remote()),withoutActivity(remoteBefore),path); }
});
test("undo hold: how long a timer-started push still waits",()=>{
  const g=1e6, w=L.holdWait; assert.equal(w(g+500,0,0),0,"no undo open"); assert.equal(w(g+1500,g,g),6500,"inside the 8 s"); assert.equal(w(g+7999,g,g),1);
  assert.equal(w(g+8000,g,g),0,"hold over"); assert.equal(w(g+20000,g,g),0);
  assert.equal(w(g+29500,g+29000,g),500,"capped at 30 s from the first wish to push"); assert.equal(w(g+30000,g+29000,g),0,"at the limit"); assert.equal(w(g+31000,g+29000,g),0);
});
test("review: a forgotten card that was the last one shown comes back from the waiting screen",async()=>{
  const one=await reviewSync("local",{n:1}); one.grade("Forgot"); assert.ok(/comes? back in/.test(texts(one.b()).join(" "))); await one.adv(61000); assert.ok(byText(one.b(),"Show answer")); assert.equal(one.shown(),"x.0");
  const six=await reviewSync("local"); for(let i=0;i<5;i++) six.grade("Got it"); assert.equal(six.shown(),"x.5"); six.grade("Forgot"); assert.ok(/comes? back soon, the first in 1 min/.test(texts(six.b()).join(" ")));
  await six.adv(61000); assert.equal(six.shown(),"x.5"); assert.ok(byText(six.b(),"Show answer"));
});
test("undo: it is announced, focus goes to the refusal line, and a stage with nothing to undo has no empty row",async()=>{
  const r=await reviewSync("claude"); const stage=()=>walk(r.b()).find(n=>n.className==="stage"); assert.match(stage().children[0].className,/mode/,"nothing to undo, no empty row first");
  r.grade("Easy"); press(r.undoBtn()); assert.ok(r.said.includes("Grade undone"));
  r.grade("Easy"); const p=r.t.serialize(); p.cards["x.0"][5]+=7; r.t.setS(p); press(r.undoBtn()); const line=walk(r.b()).find(n=>n.tag==="p"&&txt(n)==="That card changed on another device, so it can't be undone.");
  assert.ok(line&&r.focused.includes(line),"focus on the refusal line");
});

// what a merge from a device that deleted the word does to this one while a review is open: the real merge, then the item table loses it
const goneRemote=(r,id)=>{ const T=Date.now(); r.t.setS(L.mergeProgress(r.t.serialize(),{updatedAt:T+1,deleted:{[id]:T},custom:[],cards:{}})); delete r.sc.items[id]; };
const finishAll=r=>{ const seen=[]; for(let i=0;i<12&&r.shown();i++){ seen.push(r.shown()); r.grade("Got it"); } const fin=byText(r.b(),"Finish for now"); if(fin) press(fin); return seen; }; // a card just graded is due in exactly 10 min and waits on screen: leave through "Finish for now"
test("delete my own word: a word deleted on another device while it waits in the open review is skipped, nothing throws, the review finishes",()=>{
  const r=reviewSix("cabc1",true); assert.equal(r.shown(),"x.0".replace("x.0","x.1")); goneRemote(r,"cabc1"); assert.ok(!r.t.S().custom.length);
  r.grade("Got it"); const seen=finishAll(r); assert.ok(!seen.includes("cabc1")); assert.ok(texts(r.b()).includes("Review done"),texts(r.b()).join("|")); assert.ok(texts(r.b()).some(x=>x.startsWith("5 cards reviewed")),texts(r.b()).join("|"));
});
test("delete my own word: a forgotten word deleted on another device does not come back or stall the review",()=>{
  const r=reviewSix("cabc1"); r.grade("Forgot"); goneRemote(r,"cabc1"); r.at(61000); const seen=finishAll(r);
  assert.ok(!seen.includes("cabc1")); assert.ok(texts(r.b()).includes("Review done"),texts(r.b()).join("|")); assert.equal(r.t.S().cards.cabc1,undefined);
});
test("delete my own word: when every remaining card was deleted elsewhere the review ends with Review done; the one graded before it is the only one counted",()=>{
  const sc=loadScreens({harakat:"never"}), {env,t}=sc, W2={id:"cdef2",ar:"شاي",tr:"shay",en:"tea"}; t.S().custom=[{...WORD},{...W2}];
  for(const w of [WORD,W2]){ sc.items[w.id]=Object.assign({unit:"custom",stage:"custom"},w); t.S().cards[w.id]=sc.card(0,0,0); }
  env.startReview(null); const b=()=>sc.spy.view.body, r={t,sc}; const firstAr=texts(b()).some(x=>x==="قهوة"||x==="coffee")?"cabc1":"cdef2", other=firstAr==="cabc1"?"cdef2":"cabc1";
  goneRemote(r,other); press(byText(b(),"Show answer")); press(walk(b()).find(n=>n.tag==="button"&&txt(n).startsWith("Got it"))); assert.ok(/1 card comes back in 10 min/.test(texts(b()).join(" ")),texts(b()).join("|")); press(byText(b(),"Finish for now"));
  assert.ok(texts(b()).includes("Review done"),texts(b()).join("|")); assert.ok(texts(b()).some(x=>x.startsWith("1 card reviewed")));
});
test("delete my own word: a marker map or word id named like an object property neither makes a marker nor removes anything",()=>{
  const W3={id:"constructor",ar:"ا",tr:"a",en:"a"}, W4={id:"toString",ar:"ب",tr:"b",en:"b"}, card={constructor:wcard(),toString:wcard()};
  for(const [x,y] of [[{updatedAt:1,custom:[W3,W4],cards:card},{updatedAt:2,cards:{}}],[{updatedAt:2,cards:{}},{updatedAt:1,custom:[W3,W4],cards:card}]]){
    const m=L.mergeProgress(x,y); assert.deepEqual({...m.deleted},{}); assert.deepEqual([...m.custom.map(c=>c.id).sort()],["constructor","toString"]); assert.deepEqual(Object.keys(m.cards).sort(),["constructor","toString"]);
  }
  const m=L.mergeProgress({updatedAt:1,deleted:{},custom:[W3],cards:{}},{updatedAt:2,deleted:{cabc1:5},cards:{}}); assert.deepEqual({...m.deleted},{cabc1:5}); assert.equal(m.custom.length,1);
  const j=L.joinProgress({updatedAt:1,deleted:{},custom:[W3,W4]},{own:{constructor:wcard()}}); assert.equal(j.custom.length,2); assert.ok(j.cards.constructor);
});
test("delete my own word: a hidden word that is deleted leaves no hidden-card entry, by the delete button and by a merge",()=>{
  const r=reviewSix("cabc1"); r.t.S().suspended={cabc1:5,"x.2":7}; const del=byText(r.b(),"Delete this word"); press(del); press(del);
  assert.deepEqual({...r.t.S().suspended},{"x.2":7});
  for(const m of [L.mergeProgress({updatedAt:1,suspended:{cabc1:5,"u1.0":-7},custom:[WORD],cards:{cabc1:wcard()}},{updatedAt:2,deleted:{cabc1:9},cards:{}}),L.mergeProgress({updatedAt:2,deleted:{cabc1:9},cards:{}},{updatedAt:1,suspended:{cabc1:5,"u1.0":-7},cards:{}})]) assert.deepEqual({...m.suspended},{"u1.0":-7});
});
test("delete my own word: deleting changes no day counter, streak, log, freezes or session; the only card deleted is not counted as reviewed; the armed state is announced",()=>{
  const r=reviewSix("cabc1"), said=[]; r.env.announce=x=>said.push(x); const S=()=>r.t.S(), pick=()=>JSON.stringify(["reviewsToday","newToday","streak","lastDay","log","freezes","session"].map(k=>S()[k]));
  const before=pick(), del=byText(r.b(),"Delete this word"); press(del); assert.ok(said.includes("Tap again to delete")); press(del); assert.equal(pick(),before); assert.ok(S().deleted.cabc1>0);
  const sc=loadScreens({harakat:"never"}); sc.t.S().custom=[{...WORD}]; sc.items.cabc1=Object.assign({unit:"custom",stage:"custom"},WORD); sc.t.S().cards={cabc1:sc.card(0,0,0)}; sc.env.startReview(null);
  const d=byText(sc.spy.view.body,"Delete this word"); press(d); press(d); const t=texts(sc.spy.view.body); assert.ok(t.includes("Nothing due"),t.join("|")); assert.ok(!t.some(x=>/reviewed/.test(x)));
});
test("stage reached: recording a stage does not touch updatedAt, reaches local storage, and a stale device that records one on first draw cannot revert a newer setting",()=>{
  const sc=stageScreens(); const {env,t}=sc; for(let i=0;i<4;i++) t.S().cards["u1."+i]=sc.card(-1,8,4);
  t.S().updatedAt=1234; t.S().settings.retention=0.8; const stale0=t.serialize();
  assert.equal(env.currentStage(),2); assert.equal(t.S().updatedAt,1234); assert.ok(t.S().stageOpen["2"]>0);
  const re=loadUi({store:t.store}); assert.ok(re.S().stageOpen["2"]>0,"survived a reload"); assert.equal(re.S().updatedAt,1234);
  const stale=t.serialize(), phone={...stale0,updatedAt:5000,stageOpen:{},settings:{...stale0.settings,retention:0.95}};
  for(const m of [L.mergeProgress(stale,phone),L.mergeProgress(phone,stale)]){ assert.equal(m.settings.retention,0.95); assert.ok(m.stageOpen["2"]>0); }
});
test("stage reached: the built page does not bump updatedAt when it records a stage either",()=>{
  const sc=builtScripts(), mi=sc.findIndex(x=>x.includes("// ===== state =====")), m=sc[mi].match(/\(function\(\)\{([\s\S]*)/)[1], u=loadUi({built:true});
  vm.runInContext(cut("function liveStage","function nextUnit",m),u.env);
  Object.assign(u.env,{unitsOfStage:()=>[],stageInfo:n=>({complete:n<2}),ITEMS:{}}); u.S().unitsDone={sounds:"2026-11-01"}; u.S().updatedAt=77;
  assert.equal(u.env.currentStage(),2); assert.ok(u.S().stageOpen["2"]>0); assert.equal(u.S().updatedAt,77);
});
test("stage reached: a merge that changes only a remembered stage redraws, and the lesson is open",()=>{
  const u=loadUi(); u.setS({updatedAt:5}); const copy=u.serialize(); copy.stageOpen={3:GNOW-9}; copy.updatedAt=4;
  u.calls.length=0; u.on.storage({key:KEY,newValue:JSON.stringify(copy)}); assert.ok(u.calls.includes("changed")); assert.equal(u.S().stageOpen["3"],GNOW-9);
});
test("stage reached: a stage time from a clock set ahead is dropped on load and does not survive a reset; one hour ahead is kept",()=>{
  const c=L.cleanSaved({stageOpen:{2:now+3*DAY,3:1e300,4:now+3600000,5:now-5}},now,"2026-11-14"); assert.deepEqual({...c.stageOpen},{4:now+3600000,5:now-5});
  const R=now, reset={updatedAt:R,resetAt:R,resetDay:"2026-11-14",cards:{}};
  const far=L.cleanSaved({updatedAt:R-5,stageOpen:{2:now+3*DAY,3:1e300}},now,"2026-11-14");
  for(const m of [L.mergeProgress(far,reset),L.mergeProgress(reset,far)]) assert.deepEqual({...m.stageOpen},{});
});
test("stage reached: a stage recorded on first draw by a copy that has not heard of the reset does not survive it, on the account and on github",async()=>{
  for(const path of ["claude","pwa"]){
    const d0=new Date(), day=`${d0.getFullYear()}-${String(d0.getMonth()+1).padStart(2,"0")}-${String(d0.getDate()).padStart(2,"0")}`, R=Date.now()-2000;
    const remote={updatedAt:R,resetAt:R,resetDay:day,cards:{}}, local=saved({updatedAt:R-5000,unitsDone:{sounds:"2026-11-01"},cards:{}});
    let t,meta;
    if(path==="claude"){ const db=fakeDb(); const sp=L.splitProgress(remote); db.m.set(P+"progress",sp.meta); for(const [k,v] of Object.entries(sp.shards)) db.m.set(P+"cards_"+k,v);
      t=loadUi({boot:true,claude:claudeWith(db),saved:{[KEY]:JSON.stringify(local)}}); meta=()=>db.m.get(P+"progress"); }
    else { const hub=hubWith(remote); t=loadUi({boot:true,pwa:true,fetch:hub.fetch,saved:{[KEY]:JSON.stringify(local),[KEY+"-gh"]:CFG}}); meta=()=>hub.json("progress.json"); }
    vm.runInContext(cut("function liveStage","function nextUnit",main),t.env); Object.assign(t.env,{unitsOfStage:()=>[],stageInfo:n=>({complete:n<3}),ITEMS:{}});
    assert.equal(t.env.currentStage(),3); assert.ok(t.S().stageOpen["3"]>R,"the first draw stamps stage 3 after the reset");
    await tick(); await tick();
    assert.equal(t.env.currentStage(),0,path); assert.deepEqual({...t.S().stageOpen},{},path); assert.deepEqual({...(meta().stageOpen||{})},{},path);
  }
});
test("stage reached: recording a stage with github sync on marks the github copy dirty, so it is pushed with the next sync",async()=>{
  const hub=fakeHub(); const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,saved:{[KEY+"-gh"]:CFG}}); await tick();
  vm.runInContext(cut("function liveStage","function nextUnit",main),t.env); Object.assign(t.env,{unitsOfStage:()=>[],stageInfo:n=>({complete:n<3}),ITEMS:{}}); t.S().unitsDone={sounds:"2026-11-01"};
  hub.log.length=0; assert.equal(t.env.currentStage(),3); assert.ok(t.S().stageOpen["3"]>0);
  t.env.document.visibilityState="hidden"; t.on.visibilitychange(); await tick();
  assert.ok(hub.puts().includes("progress.json"),"a hide pushes what was recorded"); assert.ok(hub.json("progress.json").stageOpen["3"]>0);
  const off=loadUi({boot:true,pwa:true,fetch:hub.fetch}); await tick(); vm.runInContext(cut("function liveStage","function nextUnit",main),off.env); Object.assign(off.env,{unitsOfStage:()=>[],stageInfo:n=>({complete:n<3}),ITEMS:{}}); off.S().unitsDone={sounds:"2026-11-01"};
  hub.log.length=0; off.env.currentStage(); off.env.document.visibilityState="hidden"; off.on.visibilitychange(); await tick(); assert.deepEqual(hub.log,[],"with sync off nothing is sent");
});
function earTest(){
  const sc=loadScreens(); vm.runInContext("Math.random=()=>0.9; soundTab='ear'",sc.env); let sec=uiEl("div"); sc.t.S().seen.lettersOk=1; sc.env.renderSounds(sec);
  const pick=sc.env.PAIRS[0][1][0];
  return {sc,redraw(){ sec=uiEl("div"); sc.env.renderSounds(sec); },answer(ok){ press(walk(sec).find(n=>n.attrs["data-w"]!==undefined&&(n.attrs["data-w"]===pick)===ok)); press(byText(sec,"Next")); },done:()=>!!sc.t.S().unitsDone.sounds,hint:()=>earHint(sec)};
}
test("stage 0 test: a bad start doesn't block it: 14 of the last 15 pass",()=>{
  const e=earTest(); for(let i=0;i<6;i++) e.answer(false); for(let i=0;i<13;i++) e.answer(true); assert.equal(e.done(),false,"13 of the last 15");
  e.answer(true); assert.equal(e.done(),true);
});
test("stage 0 test: the answers so far survive the screen being drawn again",()=>{
  const e=earTest(); for(let i=0;i<14;i++) e.answer(true); e.redraw(); assert.equal(e.done(),false,"never before 15 answers"); e.answer(true); assert.equal(e.done(),true);
});

const shiftDays=(t,n)=>vm.runInContext(`{ const d=Date.now; Date.now=()=>d()+${n*DAY}; }`,t.env);
test("app left open overnight: back in front the next day it feeds today's cards and redraws, on both builds; the same day does nothing",async()=>{
  for(const o of [{boot:true},{boot:true,pwa:true},{boot:true,claude:claudeWith(fakeDb())}]){
    const t=loadUi(o); await tick(); const fed=t.fed().length, drawn=()=>t.calls.filter(c=>c==="render").length, d0=drawn();
    t.on.visibilitychange(); assert.equal(t.fed().length,fed); assert.equal(drawn(),d0);
    shiftDays(t,1); t.env.document.visibilityState="hidden"; t.on.visibilitychange(); assert.equal(t.fed().length,fed,"not while hidden");
    t.env.document.visibilityState="visible"; t.on.visibilitychange(); await tick(); assert.equal(t.fed().length,fed+2); assert.equal(drawn(),d0+1);
    shiftDays(t,1); t.env.busy=true; t.on.visibilitychange(); await tick(); assert.equal(t.fed().length,fed+4); assert.equal(drawn(),d0+1,"a lesson on screen is not redrawn");
  }
});
test("app left open: a clock that went back a day changes nothing",async()=>{
  const t=loadUi({boot:true}); await tick(); const fed=t.fed().length; shiftDays(t,-1); t.on.visibilitychange(); assert.equal(t.fed().length,fed);
});
test("app left open: with sync on, the day turn feeds after the pull, so a newer setting from another device is not overwritten by a stale one (both GitHub builds and the account)",async()=>{
  const feed=t=>{ t.S().updatedAt=vm.runInContext("Date.now()",t.env); }, pageNow=t=>vm.runInContext("Date.now()",t.env);
  const p0=saved({updatedAt:5,lastDay:"2026-03-01",streak:4,settings:{retention:0.9},cards:{"u1.0":pcard(100,3)}});
  for(const b of [{pwa:true},{built:true}]){
    const hub=hubWith(p0);
    const t=loadUi({boot:true,...b,fetch:hub.fetch,feed,saved:{[KEY+"-gh"]:CFG}}); await tick(); const fed=t.fed().length;
    shiftDays(t,1); const meta=hub.json("progress.json"); meta.updatedAt=pageNow(t)-1000; meta.settings={...meta.settings,retention:0.8}; hub.set("progress.json",meta);
    t.on.visibilitychange(); assert.equal(t.fed().length,fed,"not before the pull"); await tick(); await tick();
    assert.equal(t.fed().length,fed+2); assert.equal(t.S().settings.retention,0.8,"github locally"); assert.equal(hub.json("progress.json").settings.retention,0.8,"github store");
  }
  const {meta,shards}=L.splitProgress(p0), db=fakeDb({[P+"progress"]:{...meta,shards:{s1:"a1"}},[P+"cards_s1"]:{cards:shards.s1}});
  const t=loadUi({boot:true,claude:claudeWith(db),feed}); await tick(); const fed=t.fed().length;
  shiftDays(t,1); db.m.set(P+"progress",{...db.m.get(P+"progress"),updatedAt:pageNow(t)-1000,settings:{...db.m.get(P+"progress").settings,retention:0.8}});
  t.on.visibilitychange(); assert.equal(t.fed().length,fed,"not before the pull"); await tick(); await tick();
  assert.equal(t.fed().length,fed+2); assert.equal(t.S().settings.retention,0.8,"account locally"); assert.equal(db.m.get(P+"progress").settings.retention,0.8,"account store");
});
const remoteAcct=()=>{ const {meta}=L.splitProgress(saved({updatedAt:5,lastDay:"2026-03-01",streak:4,settings:{retention:0.9},cards:{}})); return fakeDb({[P+"progress"]:{...meta,shards:{}}}); };
const newerSetting=(db,t)=>db.m.set(P+"progress",{...db.m.get(P+"progress"),updatedAt:vm.runInContext("Date.now()",t.env)-1000,settings:{...db.m.get(P+"progress").settings,retention:0.8}});
const pageNow=t=>vm.runInContext("Date.now()",t.env);
test("app left open: a push already in flight and its queued re-run both finish before the day turn feeds",async()=>{
  const db=remoteAcct(), feed=t=>{ t.S().updatedAt=pageNow(t); }; const t=loadUi({boot:true,claude:claudeWith(db),feed}); await tick(); const fed=t.fed().length;
  let open=db.hold(); t.save(); t.runTimers(); await tick();
  shiftDays(t,1); t.on.visibilitychange(); open(); const open2=db.hold(); await tick();
  assert.equal(t.fed().length,fed,"second read still pending");
  newerSetting(db,t); db.gate=null; open2(); await tick(); await tick();
  assert.equal(t.fed().length,fed+2); assert.equal(t.S().settings.retention,0.8,"locally"); assert.equal(db.m.get(P+"progress").settings.retention,0.8,"in the store");
});
test("app left open: a pull that never comes back redraws after 30 seconds without feeding; the late pull feeds once, after its merge",async()=>{
  const db=remoteAcct(), feed=t=>{ t.S().updatedAt=pageNow(t); }; const t=loadUi({boot:true,claude:claudeWith(db),feed}); await tick(); const fed=t.fed().length, drawn=()=>t.calls.filter(c=>c==="render").length, d0=drawn();
  const open=db.hold(); const day0=vm.runInContext("openDay",t.env); shiftDays(t,1); t.on.visibilitychange(); await tick(); assert.equal(t.fed().length,fed);
  const w=[...t.timers.values()].find(x=>x.ms===30000); assert.ok(w,"a 30 s fallback"); w.f();
  assert.equal(t.fed().length,fed,"not fed"); assert.equal(drawn(),d0+1,"redrawn"); assert.equal(vm.runInContext("openDay",t.env),day0);
  t.on.visibilitychange(); await tick(); assert.equal(t.fed().length,fed,"a second event while the read is held does not feed");
  newerSetting(db,t); db.gate=null; open(); await tick(); await tick();
  assert.equal(t.fed().length,fed+2,"fed once"); assert.equal(t.S().settings.retention,0.8); assert.equal(db.m.get(P+"progress").settings.retention,0.8);
});
const earHint=sec=>walk(sec).map(txt).find(t=>/of the last \d+ right/.test(t));
const PASS=[false,...Array(14).fill(true)];
test("stage 0 test: start over clears the answers, so the stage does not pass again with no new answers",()=>{
  const e=earTest(); for(const ok of PASS) e.answer(ok); assert.equal(e.done(),true);
  e.sc.env.renderMe=()=>{}; e.sc.t.startOver(); e.sc.t.S().seen.lettersOk=1; e.redraw(); assert.equal(e.done(),false,"no answers after start over");
  for(const ok of PASS) e.answer(ok); assert.equal(e.done(),true);
});
test("stage 0 test: a reset merged in from another device clears the answers the same way",()=>{
  const e=earTest(); for(const ok of PASS) e.answer(ok); assert.equal(e.done(),true);
  e.sc.t.S().unitsDone={}; e.sc.t.S().seen={lettersOk:1}; e.redraw(); assert.equal(e.done(),false,"no answers after the merged reset");
  for(const ok of PASS) e.answer(ok); assert.equal(e.done(),true);
});
test("stage 0 test: 15 answers with 13 right do not pass, and tapping at random practically can't",()=>{
  const e=earTest(); for(const ok of [...Array(13).fill(true),false,false]) e.answer(ok); assert.equal(e.done(),false); assert.ok(e.hint().includes("13 of the last 15 right"),e.hint());
  let pass=0; for(let i=0;i<32768;i++) if(L.earPassed([...i.toString(2).padStart(15,"0")].map(x=>x==="1"))) pass++; assert.equal(pass,16,"16 of 32768: 1 in 2048 by chance in 15 answers");
});
test("stage 0 test: both tests are needed, in either order or on two devices, and an earlier pass still counts",()=>{
  const e=earTest(); delete e.sc.t.S().seen.lettersOk; for(const ok of PASS) e.answer(ok); assert.equal(e.done(),false,"letters still to do"); assert.ok(e.sc.t.S().seen.earOk);
  const m=L.mergeProgress({updatedAt:1,seen:{earOk:1}},{updatedAt:2,seen:{lettersOk:1}}); assert.deepEqual({...m.seen},{earOk:1,lettersOk:1});
  e.sc.t.S().seen.lettersOk=1; e.redraw(); assert.equal(e.done(),true,"the merged copy finishes the stage");
});
test("stage 0 test: with no Arabic voice it can be skipped, and is never called a pass",()=>{
  const sc=loadScreens(); sc.env.canHear=()=>false; sc.t.S().seen.lettersOk=1; vm.runInContext("soundTab='ear'",sc.env); const sec=uiEl("div"); sc.env.renderSounds(sec);
  press(byText(sec,"Skip the listening test for now")); assert.ok(sc.t.S().unitsDone.sounds); assert.equal(sc.t.S().seen.earOk,2); assert.ok(!/ear is ready/i.test(txt(sec)));
});
test("letter check: a start over merged in half-way drops the answers so far",()=>{
  const src=cut("function receiveMerged","function pushRemote"); assert.match(src,/resetAt\|\|0\)>reset\)\{ dropPlaces\(\)/); assert.match(html,/function dropPlaces\(\)\{ if\(typeof resetEar==="function"\) resetEar\(\)/); assert.match(html,/if\(!letterQ\) return ask\(true\)/);
});
test("letter check: tapping anything never passes, however long it goes on",()=>{
  const sc=loadScreens(); vm.runInContext("soundTab='check'",sc.env); const sec=uiEl("div"); sc.env.renderSounds(sec);
  for(let i=0;i<1500;i++){ press(byText(sec,"Try again")||byText(sec,"Next")||walk(sec).find(n=>n.className==="options one").children[0]); assert.ok(!sc.t.S().seen.lettersOk); }
});
test("letter check: every letter is named once, a miss comes back, and only then is it passed",()=>{
  const sc=loadScreens(); vm.runInContext("soundTab='check'",sc.env); const sec=uiEl("div"); sc.env.renderSounds(sec); let n=0, missed=0;
  const right=()=>{ const g=txt(walk(sec).find(x=>x.className==="big")).replace(/ـ/g,""), l=D.LETTERS.find(x=>x[0]===g); assert.ok(l,g); return walk(sec).filter(x=>x.tag==="button"&&x.className.startsWith("btn")).find(x=>txt(x).startsWith(l[2]+" · ")); };
  while(!sc.t.S().seen.lettersOk&&n<60){ const b=right(); if(n%9===3&&missed<4){ missed++; press(byText(sec,"I don't know")); } else press(b); n++; press(byText(sec,"Next")); }
  assert.equal(missed,4); assert.equal(n-missed,28); assert.ok(sc.t.S().seen.lettersOk); assert.ok(!sc.t.S().unitsDone.sounds,"the listening test is still to do");
});
test("stage 0 test: the first round shows only the round, with no 0 of the last 0; the count comes with the first answer",()=>{
  const e=earTest();
  const sec=uiEl("div"); e.sc.env.renderSounds(sec); const status=()=>walk(sec).map(txt).filter(t=>/^Round \d/.test(t));
  assert.deepEqual(status(),["Round 1 · 14 of your last 15 right passes"]); assert.ok(!walk(sec).map(txt).some(t=>/0 of the last 0/.test(t)));
  e.answer(true); e.redraw(); assert.ok(e.hint().includes("Round 2 · 1 of the last 1 right"),e.hint());
});
test("stage 0 test: a redraw keeps counting rounds from the answers so far",()=>{
  const e=earTest(); for(let i=0;i<7;i++) e.answer(true); e.redraw(); assert.ok(e.hint().includes("Round 8 · 7 of the last 7 right"),e.hint());
});

test("undo hold (github): a hide or online that arrives while a cycle runs is re-run at once, not held; a queued save is still held",async()=>{
  for(const trig of ["hide","online"]){ const r=await reviewSync("gh"), remoteBefore=r.remote(); let open; const gate=new Promise(x=>{ open=x; });
    const hub=r.hub; hub.before=async()=>{ await gate; }; const cycle=r.sync(); await tick();
    r.grade("Easy"); if(trig==="hide"){ r.env.document.visibilityState="hidden"; r.t.on.visibilitychange(); } else r.t.on.online();
    open(); await cycle; await tick(); assert.notEqual(r.remote(),remoteBefore,trig+": pushed straight after the cycle, not after the hold");
    press(r.undoBtn()); assert.ok(texts(r.b()).includes(SYNCED),trig); }
  const r=await reviewSync("gh"), remoteBefore=r.remote(); let open; const gate=new Promise(x=>{ open=x; }); r.hub.before=async()=>{ await gate; }; const cycle=r.sync(); await tick();
  r.grade("Easy"); open(); await cycle; await tick(); assert.equal(r.remote(),remoteBefore,"a queued save is held"); await r.adv(2000); assert.equal(r.remote(),remoteBefore); await r.adv(61000); assert.notEqual(r.remote(),remoteBefore,"and goes later, on its normal timer");
});
test("github sync: a show queued before a hide behind a running cycle is re-run as the hide, with keepalive",async()=>{
  for(const order of [["show","hide"],["hide","show","hide"],["online","hide"]]){
    const r=await reviewSync("gh"); let open; const gate=new Promise(x=>{ open=x; }); r.hub.before=async()=>{ await gate; }; const cycle=r.sync(); await tick();
    r.grade("Easy"); for(const o of order){ if(o==="online") r.t.on.online(); else { r.env.document.visibilityState=o==="hide"?"hidden":"visible"; r.t.on.visibilitychange(); } }
    r.hub.log.length=0; open(); await cycle; await tick();
    const again=r.hub.log.filter(q=>q.keepalive); assert.ok(again.length>0,order.join(">")+": the re-run is sent with keepalive"); assert.ok(r.hub.log[r.hub.log.length-1].keepalive,order.join(">")+": and so is the last request");
  }
});
test("undo hold (claude.ai): grading every 1.4 s still pushes by the 30 s cap",async()=>{
  const r=await reviewSync("claude",{n:34}), remoteBefore=r.remote(); let first=0;
  for(let k=1;k<=32&&!first;k++){ r.grade("Got it"); await r.adv(1400); if(r.remote()!==remoteBefore) first=k*1400; }
  assert.ok(first>0&&first<=30000+1400,"first push at "+first+" ms");
});
test("undo hold: once the grade has gone out the hold ends, so another save is not delayed",async()=>{
  for(const path of ["claude"]){ const r=await reviewSync(path); r.grade("Easy"); await r.adv(1000); r.env.document.visibilityState="hidden"; r.t.on.visibilitychange(); await tick(); const sent=r.remote();
    await r.adv(2000); r.t.S().settings.newPerDay=2; r.t.save(); await r.adv(1400); assert.equal(r.remote(),sent,path+": not yet"); await r.adv(1000); assert.notEqual(r.remote(),sent,path+": pushed at 4.5 s, not 8 s"); }
});
test("undo: a remote copy whose clock is five minutes ahead does not take the Undo button away from an unsent grade",async()=>{
  const r=await reviewSync("claude"); const k="data/users/u1/progress"; const doc=JSON.parse(JSON.stringify(r.db.m.get(k))); doc.updatedAt=r.env.__now+300000; r.db.m.set(k,doc); await r.t.pushRemote();
  r.grade("Easy"); assert.ok(r.undoBtn(),"button drawn"); const remoteBefore=r.remote(); press(r.undoBtn()); await r.adv(10000); assert.ok(!texts(r.b()).includes(SYNCED)); assert.equal(withoutActivity(r.remote()),withoutActivity(remoteBefore));
});

// ===== answers that can't be guessed =====
const courseItems=D.COURSE.map(u=>({id:u.id,dialogue:u.dialogue.map(([who,ar,tr,en,arv])=>({who,ar,tr,en,arv})),items:u.items.map(([ar,tr,en,msa,note,arv])=>({ar,tr,en,note,arv}))}));
test("typed answers: the whole course accepts its own detailed spelling and Arabic, and never another phrase of the lesson",()=>{
  for(const u of courseItems) for(const x of u.items){
    for(const s of [x.tr,x.ar]) assert.equal(L.judgeRecall(s,x,u.items),"right",u.id+" "+s);
    for(const y of u.items) if(L.meaning(y.en)!==L.meaning(x.en)) for(const s of [y.tr,y.ar]) if(!(s===y.ar&&(x.note||"").includes("written "+s.replace(/[؟?!]/g,"")))) assert.equal(L.judgeRecall(s,x,u.items),"wrong",u.id+": "+s+" for "+x.tr); }
});
test("typed answers: fair spellings pass, a small slip is close, and a different word or form is wrong",()=>{
  const j=(t,tr,ar="س")=>L.judgeRecall(t,{tr,ar,en:"x"},[]);
  for(const [t,tr] of [["shlonak","shlōnak?"],["Shloonak","shlōnak?"],["shlohnak","shlōnak?"],["zain","zēn"],["zen","zēn"],["7ilu","ḥilu"],["ma3 salama","maʿa s-salāma"],["alhamdulillah","il-ḥamdu lillāh"],["sheno","shinu"],["chidhi","chī / chidhi"]]) assert.equal(j(t,tr),"right",t);
  for(const [t,tr] of [["tafaddal","tfaẓẓal"],["salam alaikum","as-salāmu ʿalaykum"],
    // what a beginner hears: no last h, ah for a, y for i, k for kh, g for gh, th for dh, no il-
    ["hala walla","hala wallāh"],["zaynah","zēna"],["ismy","ismi"],["kamsa","khamsa"],["galy","ghāli"],["hatha","hādha"],["sabah khayr","ṣabāḥ il-khēr"],["weya","wiyya"],["shloan","shlōn?"]]) assert.equal(j(t,tr),"close",t);
  // but not when that spelling fits another phrase of the lesson just as well
  assert.equal(L.judgeRecall("saah",{tr:"sāʿa",en:"an hour",ar:"ساعة"},[{tr:"is-sāʿa",en:"the watch",ar:"الساعة"}]),"wrong");
  for(const [t,tr] of [["shlonich","shlōnak?"],["mashkur","mashkūra"],["ashtaghil","bashtaghil"],["agdar","ma agdar"],["shku","shu"],["","shu"],["???","shu"]]) assert.equal(j(t,tr),"wrong",t);
  assert.equal(j("شلونك","shlōnak","شلونك؟"),"right"); assert.equal(j("شلونج","shlōnak","شلونك؟"),"wrong"); assert.ok(L.judgeRecall("a".repeat(5000),{tr:"shu",ar:"شو",en:"x"},[])==="wrong");
  const her={tr:"shlōnich?",ar:"شلونج؟",en:"how are you? (to a woman)",note:"often written شلونك too"}, him={tr:"shlōnak?",ar:"شلونك؟",en:"how are you? (to a man)"};
  assert.equal(L.judgeRecall("شلونك",her,[her,him]),"right","a spelling the note teaches"); assert.equal(L.judgeRecall("shlonak",her,[her,him]),"wrong"); assert.equal(L.judgeRecall("شلونج",him,[her,him]),"wrong");
  assert.equal(L.judgeRecall("باجر",{tr:"dawām",ar:"دوام",en:"work hours",note:"ʿindi dawām bāchir: you'll see written باجر"},[]),"wrong","another word in the note is no spelling of this one");
  assert.ok(!L.canOverride("qqqq",{tr:"shlōnak",ar:"شلونك"})); assert.ok(L.canOverride("shalonack",{tr:"shlōnak",ar:"شلونك"}));
});
test("warm-up options: one right answer, no repeats, and picking by length, question mark or position is close to chance",()=>{
  let seed=7; const rand=()=>(seed=(seed*16807)%2147483647)/2147483647; const hit={first:0,longest:0,shortest:0}; let n=0;
  for(const u of courseItems) for(const x of u.items){ const o=L.phraseOptions(x,u.items,false,null,rand); n++;
    assert.equal(o.filter(y=>y===x).length,1); assert.equal(new Set(o.map(y=>y.ar)).size,o.length,u.id); assert.ok(o.every(y=>y===x||L.meaning(y.en)!==L.meaning(x.en)),u.id+" "+x.en);
    if(o[0]===x) hit.first++; const by=[...o].sort((a,b)=>a.ar.length-b.ar.length); if(by[0]===x) hit.shortest++; if(by.at(-1)===x) hit.longest++; }
  for(const [k,v] of Object.entries(hit)) assert.ok(v/n<0.32,k+" "+(v/n).toFixed(2));
});
test("reviews: the learner's own grade never makes a phrase count as known; an answer the app marked can",()=>{
  const now=Date.UTC(2026,11,25,9); let c=L.schedule({},2,now,0.9), checked=0;
  for(const own of [2,3]){ let x=c, t=now; for(let i=0;i<30;i++){ t=Math.max(t+60000,L.dueAt(x)); const g=L.offeredGrades(x,t,0.9); assert.ok(g.includes(0)); x=L.schedule(x,Math.max(...g.filter(v=>v<=own)),t,0.9); assert.ok(x.i<L.MATURE_DAYS,"day "+i); if(L.needsCheck(x,L.dueAt(x),0.9)){ checked++; break; } } }
  assert.equal(checked,2,"both soon reach a review the app marks");
  const near={...c,st:-1,i:6,s:6,r:4}; near.d=now; assert.ok(L.needsCheck(near,now,0.9)); assert.deepEqual([...L.offeredGrades(near,now,0.9,"right")],[1,2,3]); assert.deepEqual([...L.offeredGrades(near,now,0.9,"wrong")],[0]); assert.deepEqual([...L.offeredGrades(near,now,0.9,"hard")],[1]);
  assert.ok(!L.offeredGrades({...near,i:3,s:3},now,0.9,"wrong",true).includes(2)); assert.ok(!L.needsCheck({...near,i:9},now,0.9),"already known");
});
test("reviews: a grade the app didn't mark right is held under a week, however it was reached",()=>{
  const now=Date.now(), four={s:4,k:5,r:2,l:0,st:-1,i:4,t:now-4*DAY,d:now}, hard=L.schedule(four,1,now,0.9), up=L.unproven(four,{...hard,i:7,d:now+7*DAY},now);
  assert.equal(up.i,6); assert.ok(up.d<now+7*DAY&&up.d>now+5*DAY); assert.equal(up.s,hard.s,"only the date moves");
  const known={...four,i:12}; assert.equal(L.unproven(known,{...hard,i:20},now).i,20,"a phrase already known is left alone"); const low={...hard,i:5}; assert.equal(L.unproven(four,low,now),low);
});
test("new sentences: only unseen lines, only taught words, no greetings, never twice, the same all day, and quick",()=>{
  const done={}; courseItems.slice(0,30).forEach(u=>done[u.id]="2026-12-01"); const day="2026-12-25", known=new Set(courseItems.slice(0,30).flatMap(u=>[...u.items,...u.dialogue]).flatMap(x=>L.wordsOf(x.ar))), old=new Set(courseItems.slice(0,30).flatMap(u=>u.dialogue).flatMap(L.sentenceParts).map(p=>L.wordsOf(p.ar).join(" ")));
  const a=L.newSentences(courseItems,done,{},day); assert.equal(a.length,3); assert.deepEqual(L.newSentences(courseItems,done,{},day).map(p=>p.id),a.map(p=>p.id));
  const used={}, texts=new Set(); for(let i=0;i<12;i++) for(const p of L.newSentences(courseItems,done,used,"d"+i)){ assert.ok(p.words.length>=3&&p.words.length<=8&&p.words.every(w=>known.has(w)),p.ar); assert.ok(!old.has(p.key),p.ar); assert.ok(!texts.has(p.key),p.ar); texts.add(p.key); used["n."+p.id]="2026-12-25"; }
  assert.ok(texts.size>=30); const x=L.mergeProgress({updatedAt:1,rp:{"n.a":"2026-12-24"}},{updatedAt:2,rp:{"n.b":"2026-12-25"}}); assert.deepEqual(Object.keys(x.rp).sort(),["n.a","n.b"]);
  const t=Date.now(); for(let i=0;i<10;i++) L.newSentences(courseItems,done,used,"e"+i); assert.ok((Date.now()-t)/10<60);
  assert.deepEqual([...L.newSentences(courseItems,{},{},day)],[],"nothing before the first lesson");
});
test("sentence parts split only when every version splits the same way",()=>{
  const p=L.sentenceParts({ar:"زين. وين البيت؟",tr:"zēn. wēn il-bēt?",en:"Good. Where's the house?"}); assert.deepEqual([...p.map(x=>x.en)],["Good.","Where's the house?"]);
  assert.equal(L.sentenceParts({ar:"زين. وين البيت؟",tr:"zēn, wēn il-bēt?",en:"Good. Where's the house?"}).length,1);
});
test("decoy tiles: known words that are not in the sentence, nor a spelling or synonym of a word that is",()=>{
  let seed=11; const rand=()=>(seed=(seed*16807)%2147483647)/2147483647; const known=courseItems.slice(0,66).flatMap(u=>u.items), words=new Set(known.flatMap(x=>L.wordsOf(x.ar)));
  for(const u of courseItems.slice(0,66)) for(const l of u.dialogue){ const t=L.tilesOf(l.ar); if(t.length<2||t.length>8) continue; const need=t.map(L.normalizeArabic), d=L.decoyTiles(t,known,rand); assert.equal(d.length,t.length>=6?3:2);
    for(const o of d){ const w=L.normalizeArabic(o.w); assert.ok(words.has(w)); assert.ok(need.every(x=>x!==w&&L.levenshtein(x,w)>1),l.ar+" / "+o.w); } }
  for(let i=0;i<40;i++) assert.ok(!L.decoyTiles(["شو","تبي"],[{ar:"شنو",en:"what"},{ar:"شو",en:"what"},{ar:"قهوة",en:"coffee"},{ar:"بيت",en:"house"}],rand).some(o=>o.w==="شنو"));
});
test("settings: each keeps its latest change whichever copy was saved last, in both orders, and a copy without times still works",()=>{
  const now=Date.UTC(2026,11,25), day="2026-12-25", m=(a,b)=>L.mergeProgress(a,b,now,day).settings;
  const changed={updatedAt:now-9000,settings:{retention:0.95,harakat:"auto",at:{retention:[now-9000,0.95]}}}, reviewed={updatedAt:now-1000,settings:{retention:0.9,harakat:"never"}};
  for(const s of [m(changed,reviewed),m(reviewed,changed)]) assert.equal(L.canon(s),L.canon({retention:0.95,harakat:"never",at:{retention:[now-9000,0.95]}}));
  const later={updatedAt:now-5000,settings:{retention:0.85,harakat:"always",at:{retention:[now-4000,0.85],harakat:[now-7000,"always"]}}};
  for(const s of [m(changed,later),m(later,changed)]) assert.equal(s.retention,0.85);
  const bad={updatedAt:now-1000,settings:{retention:0.7,at:{retention:[now+9*DAY,0.7],constructor:5}}}; for(const s of [m(changed,bad),m(bad,changed)]) assert.equal(s.retention,0.95,"a time from the future doesn't win");
  // an older version changes the value and leaves the time as it was: that copy's save time counts, even against a later save elsewhere
  const oldApp={updatedAt:now-3000,settings:{retention:0.95,at:{retention:[now-9000,0.85]}}}, savedLater={updatedAt:now-1000,settings:{retention:0.85,at:{retention:[now-9000,0.85]}}};
  for(const s of [m(oldApp,savedLater),m(savedLater,oldApp)]){ assert.equal(s.retention,0.95); assert.deepEqual([...s.at.retention],[now-3000,0.95]); }
  assert.equal(L.mergeSettings({pace:"longer"},{pace:"standard"},now).pace,"longer","no times: the newer copy, as before");
});
test("a backup with an interval on a card still being learned can't make it count as known",()=>{
  const now=Date.UTC(2026,11,25), c=L.cleanSaved({cards:{"u1.0":[0,0,0,0,0,0,0,7],"u1.1":[3,5,2,1,0,1,1,30],"u1.2":[9,5,4,1,0,1,-1,9],"u1.3":[8,5,9,2]}},now,"2026-12-25").cards;
  assert.deepEqual([c["u1.0"][7],c["u1.1"][7],c["u1.2"][7]],[0,0,9]); assert.ok(!c["u1.3"]);
});
test("daily session, formal words and the voice steps",()=>{
  assert.deepEqual({...L.dailySession("longer")},{maxReviews:100,backlogLimit:60,minutes:45}); assert.equal(L.dailySession("x").maxReviews,60); assert.ok(L.canFeedMsa(20)&&!L.canFeedMsa(21));
  assert.equal(L.voicePlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X)",5),"iPhone or iPad"); assert.equal(L.voicePlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X)",0),"Mac"); assert.equal(L.voicePlatform("Linux; Android 15",5),"Android"); assert.equal(L.voicePlatform("Windows NT 10.0",0),"Windows");
});

// ===== second review round =====
test("stage gate: hiding a few phrases is fine, but hiding the hard ones can't open the next stage",()=>{
  const ids=Array.from({length:100},(_,i)=>"u1."+i), st=(known,hidden)=>({unitsDone:{u1:"2026-12-01"},cards:Object.fromEntries(ids.slice(0,known).map(k=>[k,{i:9}])),suspended:Object.fromEntries(ids.slice(100-hidden).map(k=>[k,5]))});
  const go=(k,h)=>L.stageStatus(["u1"],ids,st(k,h)); assert.equal(go(76,5).complete,true,"five hidden stop counting"); assert.equal(go(76,5).items,95);
  const cheat=go(20,80); assert.equal(cheat.complete,false); assert.equal(cheat.over,75); assert.equal(cheat.items,95); assert.equal(go(75,20).complete,false);
  assert.equal(L.stageStatus(["u1"],ids.slice(0,4),st(4,0)).complete,true);
});
test("speech check: a repeated word has to be said each time, and one heard word can't stand for two",()=>{
  const ok=(a,b)=>[...L.wordMatch(a,b).words.map(w=>w.ok)]; assert.deepEqual(ok("شوي شوي","شوي"),[true,false]); assert.deepEqual(ok("شوي شوي","شوي شوي"),[true,true]);
  assert.deepEqual(ok("كتابي كتاب","كتاب"),[false,true],"the exact word is matched first");
});
test("typed answers: a phrase with a word missing is wrong, not a small slip, and can't be waved through",()=>{
  const it={tr:"in shāʼ allāh",ar:"إن شاء الله",en:"God willing"};
  for(const s of ["in allah","shaa allah","in shaa","الله"]){ assert.equal(L.judgeRecall(s,it,[]),"wrong",s); assert.equal(L.canOverride(s,it,[]),false,s); }
  assert.equal(L.judgeRecall("in shaa allah",it,[]),"right");
  // no phrase in the course is ever marked down by the rule
  for(const u of D.COURSE) for(const r of u.items){ const x={ar:r[0],tr:r[1],en:r[2],note:r[4]}; assert.equal(L.judgeRecall(x.tr,x,[x]),"right",x.tr); }
});
test("my spelling was right: never offered for another real phrase, or for a form the note gives for someone else",()=>{
  const him={tr:"shlōnak",ar:"شلونك",en:"how are you",note:"to a woman: shlōnich"}, other={tr:"shlōnkum",ar:"شلونكم",en:"how are you all"};
  assert.equal(L.canOverride("shlonich",him,[him,other]),false); assert.equal(L.canOverride("shlonkum",him,[him,other]),false); assert.equal(L.canOverride("shalonack",him,[him,other]),true);
});
test("a way to say it that the note itself teaches gets a reminder, not a wrong mark; other forms in the note don't",()=>{
  const it={tr:"shlōnak",ar:"شلونك",en:"how are you",note:"to a woman: shlōnich; UAE also: shḥālak?"};
  assert.equal(L.alsoSaid("shhalak",it),true); assert.equal(L.alsoSaid("shlonich",it),false); assert.equal(L.alsoSaid("shhalak",{...it,note:""}),false);
  const took={note:"you'll also hear khadht (خذت), spelled like khadhat 'she took'"}; assert.equal(L.alsoSaid("khadht",took),true); assert.equal(L.alsoSaid("خذت",took),true); assert.equal(L.alsoSaid("khadhat",took),false,"a word that only explains the alternative");
  const sc=loadScreens({harakat:"never"}); sc.items["u1.1"].note=it.note; UNIT.items[1].note=it.note;
  try{ sc.env.sched=(c,g,n)=>L.schedule(c,g,n,0.9); sc.env.openLesson(UNIT); toMemory(sc); const b=()=>sc.spy.view.body; while(askedItem(b()).tr!=="shlōnak"){ typeRecall(sc); press(byText(b(),"Next")); }
    typeRecall(sc,"shhalak"); assert.ok(texts(b()).some(x=>/^That's right too/.test(x))); assert.ok(!byText(b(),"Next")); }
  finally{ delete UNIT.items[1].note; }
});
test("typing from memory: the box says what is asked, and the verdict is announced with the answer",()=>{
  const sc=loadScreens({harakat:"never"}), said=[]; sc.env.announce=t=>said.push(t); sc.env.sched=(c,g,n)=>L.schedule(c,g,n,0.9); sc.env.openLesson(UNIT); toMemory(sc);
  const it=askedItem(sc.spy.view.body), box=walk(sc.spy.view.body).find(n=>n.tag==="input"); assert.ok((box.attrs["aria-label"]||box["aria-label"]).includes(it.en));
  typeRecall(sc,"qqqq"); assert.ok(said.some(t=>/Not quite/.test(t)&&t.includes(it.tr)&&t.includes(it.en)),JSON.stringify(said));
});
test("warm-up answers: nothing inside the answer button is a button of its own",()=>{
  const sc=loadScreens({stage:1,trStyle:"easy"}); sc.env.openLesson(UNIT); press(byText(sc.spy.view.body,"Learn the phrases →")); for(let k=0;k<4;k++) press(byText(sc.spy.view.body,k<3?"Next →":"Quick check →"));
  const opts=walk(sc.spy.view.body).filter(n=>n.attrs["data-ar"]!==undefined); assert.equal(opts.length,4); for(const o of opts) assert.ok(!walk(o).some(n=>n!==o&&(n.tag==="button"||n.onclick||n.attrs.role==="button")));
});
test("review summary: a hidden card isn't counted as reviewed",()=>{
  const r=reviewSix(); for(let i=0;i<5;i++) press(byText(r.b(),"Hide it from reviews")); r.grade("Easy"); const t=texts(r.b()); assert.ok(t.some(x=>/^1 card reviewed/.test(x)),JSON.stringify(t));
});
test("Today counts only phrases that are still in reviews",()=>{
  const sc=loadScreens({harakat:"never"}), {env,t}=sc; t.S().cards={"u1.0":sc.card(-1,9,5),"u1.1":sc.card(-1,9,5),"gone.7":sc.card(-1,9,5)}; t.S().suspended={"u1.1":Date.now()};
  const src=cut("const shown=Object.entries(liveCards())","if(nm)"); assert.equal(vm.runInContext("(()=>{ const S=T.S(); "+src+" return nm; })()",Object.assign(env,{T:t})),1);
});
test("listening test: skipping it is shown as skipped, and can still be passed later",()=>{
  const e=earTest(), {env,t}=e.sc; t.S().seen.earOk=2; t.S().unitsDone.sounds="2026-12-01"; e.redraw(); let sec=uiEl("div"); env.renderSounds(sec);
  const tab=()=>texts(sec).find(x=>/skipped/.test(x)); assert.ok(tab(),"says skipped"); assert.ok(!texts(sec).some(x=>/^✓ .*[Ll]isten|You've passed this/.test(x)));
  for(let i=0;i<15;i++) e.answer(true); assert.equal(t.S().seen.earOk,1); sec=uiEl("div"); env.renderSounds(sec); assert.ok(!tab());
  for(const [a,b] of [[1,2],[2,1]]) assert.equal(L.mergeProgress({updatedAt:1,seen:{earOk:a}},{updatedAt:2,seen:{earOk:b}}).seen.earOk,1);
});
test("start over heard a day early: an older copy loses the lessons along with their cards",()=>{
  const R=Date.UTC(2026,10,21,0,10), pcNow=R-20*60000, heard=L.cleanSaved({updatedAt:R,resetAt:R,resetDay:"2026-11-21",cards:{},unitsDone:{}},pcNow,"2026-11-20");
  const old={updatedAt:R-5000,cards:{"u1.0":[5,5,3,99999999,0,Math.floor(R/60000)-60,-1,7]},unitsDone:{u1:"2026-11-21"},lastDay:"2026-11-21",streak:4};
  for(const m of [L.mergeProgress(heard,old,pcNow,"2026-11-20"),L.mergeProgress(old,heard,pcNow,"2026-11-20")]){ assert.deepEqual(Object.keys(m.cards),[]); assert.deepEqual(Object.keys(m.unitsDone),[]); assert.equal(m.streak||0,0); assert.ok(!("resetSent" in m)); }
});
test("a reset merged in closes the lesson that was open and forgets its place",()=>{
  const {t,env,...sc}=loadScreens({harakat:"never"}), shows=[]; env.show=n=>shows.push(n); env.dropResume=vm.runInContext("dropResume",env); env.openLesson(UNIT); press(byText(sc.spy.view.body,"Learn the phrases →")); env.busy=true; t.store.set(KEY+"-resume","{}");
  const R=Date.now()+1000; t.on.storage({key:KEY,newValue:JSON.stringify({updatedAt:R,resetAt:R,resetDay:vm.runInContext("today()",env),cards:{}})});
  assert.deepEqual(shows,["today"]); assert.ok(!t.store.has(KEY+"-resume"));
});
test("restoring a backup made after Start over warns even when only lessons would go",async()=>{
  const sc=loadScreens(), {t,env}=sc, me=uiEl("div"); me.id="me"; env.rootEl=me; t.S().unitsDone={u1:"2026-11-01"}; env.renderMe();
  const R=Date.now()-1000, file=byId(me,"import-file"); file.files=[{size:100,text:async()=>JSON.stringify({app:"harf-gulf",state:{updatedAt:R,resetAt:R,resetDay:"2026-12-01",cards:{}}})}]; file.onchange(); await tick();
  assert.ok(texts(me).some(x=>/0 cards and 1 finished lesson here/.test(x)),texts(me).join(" | "));
});
test("undo: another tab starting an upload closes this tab's undo too",()=>{
  const r=reviewSix(); r.grade("Easy"); assert.ok(byText(r.b(),"Undo last grade")); r.t.on.storage({key:KEY+"-sent",newValue:"1"}); press(byText(r.b(),"Undo last grade"));
  assert.ok(texts(r.b()).some(x=>/already synced/.test(x)));
});
test("a browser that can't save is never told its progress is safe, even when sync fails as well",()=>{
  const t=loadUi(), {env}=t, set=env.localStorage.setItem; env.localStorage.setItem=()=>{ throw new Error("full"); }; vm.runInContext("persistLocal()",env); assert.match(t.note.textContent,/isn't letting Harf save/);
  vm.runInContext('setSync("error","No connection.")',env); assert.match(t.note.textContent,/isn't letting Harf save/); assert.ok(!t.note.hidden);
  env.localStorage.setItem=set; vm.runInContext("persistLocal()",env); assert.match(t.note.textContent,/^No connection\./); vm.runInContext('setSync("ok","Saved")',env); assert.equal(t.note.hidden,true);
});
test("app left open on screen through midnight: the day turns within a minute",async()=>{
  const t=loadUi({boot:true}); await tick(); const day=()=>vm.runInContext("openDay",t.env), d0=day(); assert.equal(t.env.__every.ms,60000); t.env.__every.f(); assert.equal(day(),d0);
  shiftDays(t,1); t.env.document.visibilityState="hidden"; t.env.__every.f(); await tick(); assert.equal(day(),d0,"not in the background"); t.env.document.visibilityState="visible"; t.env.__every.f(); await tick(); assert.notEqual(day(),d0);
});
test("role-play: the button says what comes next, also when the other person has the last word",()=>{
  const sc=loadScreens({harakat:"never"}), [a,b]=UNIT.dialogue, go=lines=>{ sc.env.roleplay({...UNIT,dialogue:lines}); return sc.spy.view.body; };
  assert.ok(byText(go([a,b]),"Your turn →")); assert.ok(byText(go([a]),"Finish →")); assert.ok(byText(go([a,a]),"Next →"));
});
test("settings: who is talking is only asked where something uses it",()=>{
  for(const has of [true,false]){ const sc=loadScreens(), me=uiEl("div"); me.id="me"; sc.env.rootEl=me; sc.env.SAMPLE=has?{}:null; sc.env.renderMe(); assert.equal(!!byId(me,"set-gender"),has); }
});
test("sentence practice lessons are locked again after a start over",()=>{
  const src=cut("function renderLessons","// ===== talk"); assert.match(src,/open\.map\(u=>unitBtn\(u,cur<6&&!S\.unitsDone\[u\.id\]\)\)/);
});
// ===== third review round =====
test("typed answers: a little word left out is wrong even when the rest sounds the same run together, and a short word counts",()=>{
  const it={tr:"gabil la ansa",ar:"قبل لا أنسى",en:"before I forget"}, w={tr:"w inta min ahlah",ar:"وانت من أهله",en:"and you too"};
  assert.equal(L.judgeRecall("gabil ansa",it,[]),"wrong"); for(const s of ["gabil la ansa","gabilla ansa","gabil laansa"]) assert.equal(L.judgeRecall(s,it,[]),"right",s);
  assert.equal(L.judgeRecall("inta min ahlah",w,[]),"wrong"); assert.equal(L.canOverride("inta min ahlah",w,[]),false); assert.equal(L.judgeRecall("winta min ahlah",w,[]),"right");
});
test("typed answers: the form for someone else is wrong, also in the middle of a phrase; a real slip is still close",()=>{
  const it={tr:"ḥayyāk allāh",ar:"حياك الله",en:"welcome (to a man)",note:"to a woman: ḥayyāch allāh (حياج الله)"};
  for(const x of [it,{...it,note:""}]) assert.equal(L.judgeRecall("hayyaach allaah",x,[]),"wrong"); assert.equal(L.judgeRecall("hayyaak allaah",it,[]),"right"); assert.notEqual(L.judgeRecall("hayaak alah",it,[]),"wrong");
  assert.equal(L.judgeRecall("is-salam alaykum",{tr:"is-salāmu ʿalaykum",ar:"السلام عليكم",en:"hello"},[]),"close");
});
test("typed answers: \"yes\" and \"I'm coming\" don't pass for each other",()=>{
  const yes={tr:"ī",ar:"إي",en:"yes"}, come={tr:"ayi",ar:"أيي",en:"I come"}; for(const s of ["ayi","aayi"]){ assert.equal(L.judgeRecall(s,yes,[]),"wrong"); assert.equal(L.judgeRecall(s,come,[]),"right"); }
  for(const s of ["ee","ii","i"]){ assert.equal(L.judgeRecall(s,yes,[]),"right",s); assert.equal(L.judgeRecall(s,come,[]),"wrong",s); }
});
test("notes: every way they say \"this is right too\" is known, and a related phrase with its own meaning isn't one",()=>{
  for(const [note,t,want] of [["also everyday: lann (لأن)","lann",true],["maʿlēsh (معليش) means the same","ma'lesh",true],["ma aʿarf and ma adri mean the same","ma adri",true],["everyone also says baʿd ma (بعد ما)","ba3d ma",true],["also kill jumʿa (every Friday)","kill jum'a",false],["also means 'he brings'","he",false],["the same for every month: shahar ʿashra = October","shahar ashra",false]]) assert.equal(L.alsoSaid(t,{note}),want,note);
});
test("speech check: the reply to a greeting isn't the greeting",()=>{
  const m=L.wordMatch("السلام عليكم","وعليكم السلام"); assert.ok(m.pct<100); assert.equal(m.words.filter(w=>w.ok).length,1); assert.equal(L.wordMatch("السلام عليكم","السلام عليكم").pct,100); assert.deepEqual([...L.wordMatch("أبي قهوة لو سمحت","قهوة سمحت").words.map(w=>w.ok)],[false,true,false,true]);
});
test("start over: a copy last saved before it loses everything dated, even a day the reset's own calendar hadn't reached",()=>{
  const R=Date.UTC(2026,11,24,20,30), old={updatedAt:R-600000,cards:{"u1.0":[5,5,3,99999999,0,Math.floor(R/60000)-20,-1,7]},unitsDone:{sounds:"2026-12-20",u1:"2026-12-25"},log:{"2026-12-25":9},lastDay:"2026-12-25",streak:5,seen:{lettersOk:1}};
  const reset={updatedAt:R,resetAt:R,resetDay:"2026-12-24",cards:{},unitsDone:{}};
  for(const m of [L.mergeProgress(old,reset,R+1000,"2026-12-25"),L.mergeProgress(reset,old,R+1000,"2026-12-25"),L.mergeProgress(L.mergeProgress(old,reset,R+1000,"2026-12-25"),old,R+1000,"2026-12-25")]){ assert.deepEqual(Object.keys(m.unitsDone),[]); assert.deepEqual(Object.keys(m.log||{}),[]); assert.equal(m.streak||0,0); }
  const after=L.mergeProgress({...old,updatedAt:R+60000},reset,R+90000,"2026-12-25"); assert.deepEqual(Object.keys(after.unitsDone),["u1"],"a copy still being used keeps what may be newer");
});
test("undo: the day still counts when another tab reviewed too",()=>{
  const r=reviewSix(); r.grade("Easy"); const S=()=>r.t.S(), day=vm.runInContext("today()",r.env); assert.equal(S().lastDay,day); S().log[day]=2;
  press(byText(r.b(),"Undo last grade")); assert.equal(S().lastDay,day); assert.ok(S().streak>=1);
  const one=reviewSix(); one.grade("Easy"); press(byText(one.b(),"Undo last grade")); assert.notEqual(one.t.S().lastDay,day,"the only review: the day is taken back");
});
test("restoring a backup made after Start over counts cards it replaces, not just ones that vanish",async()=>{
  const sc=loadScreens(), {t,env}=sc, me=uiEl("div"); me.id="me"; env.rootEl=me; const T=Date.now(), m=Math.floor(T/60000); t.S().cards={"u1.0":Object.assign(sc.card(-1,9,20),{t:T-9*DAY,d:T+DAY})}; t.S().unitsDone={u1:"2026-11-01"}; env.renderMe();
  const R=T-600000, day=vm.runInContext("today()",env), file=byId(me,"import-file"); file.files=[{size:100,text:async()=>JSON.stringify({app:"harf-gulf",state:{updatedAt:T,resetAt:R,resetDay:day,unitsDone:{u1:day},cards:{"u1.0":[1,5,1,m+10,0,m-1,1,0]}}})}]; file.onchange(); await tick();
  assert.ok(texts(me).some(x=>/1 card and 1 finished lesson here/.test(x)),texts(me).join(" | "));
});
test("a written lesson the browser can't keep is reported, also while progress itself still saves",()=>{
  const t=loadUi(), {env}=t, set=env.localStorage.setItem; env.localStorage.setItem=(k,v)=>{ if(/-gen$/.test(k)) throw new Error("full"); set(k,v); }; vm.runInContext("keepGen(); persistLocal()",env); assert.ok(!t.note.hidden); assert.match(t.note.textContent,/isn't letting Harf save/);
  env.localStorage.setItem=set; vm.runInContext("keepGen()",env); assert.equal(t.note.hidden,true);
});
test("two tabs: a setting changed in one is shown in the other's open Progress; a reset redraws whatever is open and ends the chat",()=>{
  const {t,env}=loadScreens(), drawn=[]; env.RENDER={me:()=>drawn.push("me"),course:()=>drawn.push("course")}; env.busy=false; env.currentTab="me"; const base=JSON.parse(JSON.stringify(t.serialize()));
  t.on.storage({key:KEY,newValue:JSON.stringify({...base,settings:{...base.settings,newPerDay:2,at:{newPerDay:[Date.now(),2]}}})}); assert.deepEqual(drawn,["me"]); t.on.storage({key:KEY,newValue:JSON.stringify(t.serialize())}); assert.equal(drawn.length,1,"nothing new, no redraw");
  env.currentTab="course"; vm.runInContext('chatLog.push({role:"user",content:"hi"})',env); const R=Date.now()+1000; t.on.storage({key:KEY,newValue:JSON.stringify({updatedAt:R,resetAt:R,resetDay:vm.runInContext("today()",env),cards:{}})});
  assert.ok(drawn.includes("course")); assert.equal(vm.runInContext("chatLog.length",env),0);
});
test("chat: a reply that arrives after a start over is dropped",async()=>{
  const sc=loadScreens(), sec=talkOf(sc); let answer; sc.env.SAMPLE={json:()=>new Promise(r=>{ answer=r; })}; sc.env.renderTalk(); byId(sec,"chat-input").value="hi"; const sent=walk(sec).find(n=>n.tag==="form").onsubmit({preventDefault(){}});
  vm.runInContext("resetTalk()",sc.env); answer({arabic:"هلا",translit:"hala",english:"hi"}); await sent; assert.equal(vm.runInContext("chatLog.length",sc.env),0); assert.ok(!sc.t.S().talks);
});
test("start over button: the second tap gets the focus, and gives it back when time runs out",()=>{
  const sc=loadScreens(), me=uiEl("div"); me.id="me"; sc.env.rootEl=me; sc.env.renderMe(); press(byText(me,"Reset all progress")); assert.ok(byText(me,"Tap again to erase everything").focused);
});
test("listening test: skipping updates the checklist above it straight away",()=>{
  const sc=loadScreens(); sc.env.canHear=()=>false; sc.t.S().seen.lettersOk=1; vm.runInContext("soundTab='ear'",sc.env); const sec=uiEl("div"); sc.env.renderSounds(sec); assert.ok(texts(sec).includes("Ear training · test"));
  press(byText(sec,"Skip the listening test for now")); assert.ok(texts(sec).includes("Ear training · skipped"));
});
test("course: 79.96% reads as 79%, and lessons on your own topics are only promised where they can be written",()=>{
  for(const has of [true,false]){ const sc=loadScreens(); vm.runInContext(cut("function stageInfo(","const plannedOf"),Object.assign(sc.env,{unitsOfStage:()=>[]})); Object.assign(sc.env,{SAMPLE:has?{}:null,STAGE_LEVELS:[],STAGE_NAMES:[],MSA:[],plannedOf:()=>1,nextUnit:()=>({kind:"none"}),stageInfo:()=>({unitsDone:66,frac:443/554})});
    const sec=uiEl("div"); sc.env.renderLessons(sec); const t=texts(sec).join(" "); assert.ok(t.includes("79% known")&&!t.includes("80% known")); assert.equal(/topics you choose need the claude\.ai version/.test(t),!has); }
});
test("typed answers over the whole course: no phrase passes with a word missing, and the spellings the app shows always pass",()=>{
  const easyOf=t=>t.replace(/ā/g,"aa").replace(/ī/g,"ee").replace(/ū/g,"oo").replace(/ē/g,"ay").replace(/ō/g,"oh").replace(/[ʿʼ]/g,"'").replace(/ḥ/g,"h").replace(/ṣ/g,"s").replace(/ṭ/g,"t").replace(/ẓ/g,"dh"), plain=t=>t.normalize("NFD").replace(/[\p{M}ʿʼ]/gu,"");
  for(const u of D.COURSE){ const items=u.items.map(r=>({ar:r[0],tr:r[1],en:r[2],note:r[4]}));
    for(const x of items){ const tr=x.tr.split("/")[0].replace(/…/g," ").trim(); for(const f of [easyOf,plain]) assert.notEqual(L.judgeRecall(f(tr),x,items),"wrong",f(tr)); assert.equal(L.judgeRecall(easyOf(tr),x,items),"right",easyOf(tr));
      for(const t of [tr,x.ar.split("/")[0].replace(/…/g," ").trim()]){ const w=t.split(/\s+/).filter(v=>/\p{L}/u.test(v)); if(w.length<2) continue; w.forEach((_,i)=>{ const less=w.filter((_,j)=>j!==i).join(" "); assert.equal(L.judgeRecall(less,x,items),"wrong",x.tr+" / "+less); }); } } }
});
test("typed answers: a note about how one word is written applies to that word, not in place of the phrase",()=>{
  const it={tr:"in-natāyij bitiṭlaʿ",ar:"النتايج بتطلع",en:"the results will come out",note:"you'll see written النتائج"}; assert.equal(L.judgeRecall("النتائج",it,[]),"wrong"); assert.equal(L.judgeRecall("النتائج بتطلع",it,[]),"right");
});
test("typed answers: another real phrase of the course is that phrase, never a small slip of this one",()=>{
  const items=u=>u.items.map(r=>({ar:r[0],tr:r[1],en:r[2],note:r[4]})), all=D.COURSE.flatMap(items), find=tr=>all.find(x=>x.tr===tr);
  for(const [asked,typed] of [["killhum","killkum"],["tirtāḥ","tirbaḥ"],["maḥallāt","mahārāt"],["chī","chay"],["tidrisīn","tidrisun"]]) assert.equal(L.judgeRecall(typed,find(asked),[],all),"wrong",asked+" <- "+typed);
  assert.equal(L.judgeRecall("maballat",find("maḥallāt"),[],all),"close","a typo that is no other word"); assert.equal(L.judgeRecall("zen",find("zēn"),[],all),"right");
  assert.match(cut("function typeAnswer(","function verdict("),/judgeRecall\(inp\.value,it,items,kin\(\)\)/);
});
test("keyboard focus: when a tap redraws the screen it goes to the same button, else the part it was in, else the title",()=>{
  const body=uiEl("body"), sec=uiEl("section"), stage=uiEl("div"), h=uiEl("h2"), b=uiEl("button"); body.append(sec); sec.append(h,stage,b); b.textContent="✓ Letters"; b.closest=()=>null; b.getAttribute=()=>null;
  sec.querySelectorAll=()=>walk(sec).filter(n=>n.tag==="button"); sec.querySelector=q=>q==="h2"?h:null; const env={document:{body,activeElement:body,addEventListener(){}},$:()=>sec,currentTab:"course",busy:false,focusCard:n=>n.focus()}; vm.createContext(env);
  for(const n of [h,stage,b]) n.focus=()=>{ env.at=n; }; vm.runInContext(cut("const labelOf=","document.addEventListener(\"click\",e=>{ const b=")+";this.refocus=refocus;",env);
  env.refocus("Letters",[]); assert.equal(env.at,b); env.refocus("Next",[stage,sec]); assert.equal(env.at,stage); stage.detached=true; env.refocus("Next",[stage,sec]); assert.equal(env.at,h);
  env.at=null; env.document.activeElement=b; env.refocus("Letters",[]); assert.equal(env.at,null,"focus that is somewhere useful is left alone");
});
// ===== fourth review round =====
test("typed answers: the note's form for someone else is wrong even when it sounds the same run together",()=>{
  const it={tr:"rudd ʿalēha",ar:"رد عليها",en:"answer her! (to a man)",note:"to a woman: ruddi ʿalēha (ردي عليها)"};
  for(const s of ["ruddi alayha","ruddi 'alayha","ردي عليها"]) assert.equal(L.judgeRecall(s,it,[]),"wrong",s); for(const s of ["rudd alayha","rud 3alayha","rudd 'alayha"]) assert.equal(L.judgeRecall(s,it,[]),"right",s);
});
test("speech check: leaving out or adding a \"not\" is never good",()=>{
  assert.ok(L.wordMatch("أقدر","ما أقدر").pct<75); assert.ok(L.wordMatch("إي أقدر بس ما أعرف وايد","إي أقدر بس أعرف وايد").pct<75); assert.equal(L.wordMatch("ما أقدر","ما أقدر").pct,100); assert.ok(L.wordMatch("أبي قهوة","والله أبي قهوة").pct>=75);
});
test("sentence practice: a check still running when everything is erased doesn't start a streak in the new course",async()=>{
  const sc=loadScreens(), sec=talkOf(sc), asked=[]; sc.env.SAMPLE={json:()=>new Promise(r=>asked.push(r))}; let days=0; sc.env.touchDay=()=>days++; vm.runInContext('talkMode="practice"',sc.env); sc.env.renderTalk(); asked.shift()({english:"I want coffee",hint:"abi"}); await tick();
  byId(sec,"practice-input").value="abi gahwa"; press(byText(sec,"Check")); await tick(); assert.equal(asked.length,1); vm.runInContext("resetTalk()",sc.env); asked.shift()({verdict:"correct",best:{ar:"أبي قهوة",tr:"abi gahwa"},explanation:"ok"}); await tick(); assert.equal(days,0); assert.equal(vm.runInContext("practiceRes",sc.env),null);
});
test("start over: a card another copy went on reviewing starts fresh from that review, and a copy saved before it keeps nothing even with a fast clock",()=>{
  const R=Date.UTC(2026,11,24,12), rm=R/60000, reset={updatedAt:R,resetAt:R,resetDay:"2026-12-24",cards:{},unitsDone:{}};
  const used={updatedAt:R+400000,cards:{"u1.0":[40,5,5,rm+50000,1,rm+6,-1,35],"u1.1":[1,5,1,rm+15,0,rm+5,1,0]},unitsDone:{u1:"2026-12-20"}};
  for(const m of [L.mergeProgress(reset,used,R+500000,"2026-12-24"),L.mergeProgress(L.mergeProgress(used,reset,R+500000,"2026-12-24"),used,R+500000,"2026-12-24")]){ const c=m.cards["u1.0"]; assert.equal(c[2],2); assert.ok(c[7]<L.MATURE_DAYS&&c[0]<10); assert.equal(c[5],rm+6); assert.deepEqual([...m.cards["u1.1"]],used.cards["u1.1"]); }
  const fast={updatedAt:R-20000,cards:{"u1.0":[5,5,2,rm+9000,0,rm+4,-1,7]},suspended:{"u1.1":R+200000},custom:[]}; const m=L.mergeProgress(reset,fast,R+90000,"2026-12-24"); assert.deepEqual(Object.keys(m.cards),[]); assert.deepEqual(Object.keys(m.suspended||{}),[]);
});
test("start over then flying west: a lesson done the same evening, on an earlier date, is kept",()=>{
  const R=Date.UTC(2026,11,23,20,30), mine={updatedAt:R+3600000,resetAt:R,resetDay:"2026-12-24",cards:{},unitsDone:{sounds:"2026-12-23",u1:"2026-12-23"},log:{"2026-12-23":9},lastDay:"2026-12-23",streak:1};
  const m=L.mergeProgress(mine,mine,R+3700000,"2026-12-23"); assert.deepEqual(Object.keys(m.unitsDone).sort(),["sounds","u1"]); assert.equal(m.streak,1); assert.equal(m.log["2026-12-23"],9);
});
test("undo: another open tab gives the day back as well, unless something else was done that day",()=>{
  for(const [log,back] of [[1,true],[2,false]]){ const r=reviewSix(); r.grade("Easy"); const day=vm.runInContext("today()",r.env), t=loadUi(); t.setS(t.serialize&&JSON.parse(JSON.stringify(r.t.serialize()))); t.S().log={[day]:log}; press(byText(r.b(),"Undo last grade"));
    t.on.storage({key:KEY+"-undone",newValue:r.t.store.get(KEY+"-undone")}); assert.equal(t.S().lastDay===day,!back); assert.equal(t.S().streak,back?0:1); }
});
test("restoring a reset backup drops the open lesson's place and the chat, and warns when only activity would go",async()=>{
  const sc=loadScreens(), {t,env}=sc, me=uiEl("div"); me.id="me"; env.rootEl=me; const day=vm.runInContext("today()",env); t.S().log={[day]:1}; t.S().streak=1; t.S().lastDay=day; t.store.set(KEY+"-resume","{}"); vm.runInContext('chatLog.push({role:"user",content:"hi"})',env); env.renderMe();
  const R=Date.now()+500, file=byId(me,"import-file"); file.files=[{size:100,text:async()=>JSON.stringify({app:"harf-gulf",state:{updatedAt:R,resetAt:R,resetDay:day,streak:1,lastDay:day,cards:{}}})}]; file.onchange(); await tick();
  assert.ok(texts(me).some(x=>/made after “Start over”/.test(x))); press(byText(me,"Restore it")); assert.ok(!t.store.has(KEY+"-resume")); assert.equal(vm.runInContext("chatLog.length",env),0);
});
test("a full browser: losing the lesson's place is reported, and the notice goes once it can be kept or isn't needed",()=>{
  const sc=loadScreens(), {t,env}=sc, set=env.localStorage.setItem; env.localStorage.setItem=(k,v)=>{ if(/-resume$/.test(k)) throw new Error("full"); set(k,v); };
  vm.runInContext('keepResume({step:2,k:1},{id:"u1"})',env); assert.match(t.note.textContent,/isn't letting Harf save/); assert.ok(!t.note.hidden); env.localStorage.setItem=set; vm.runInContext('keepResume({step:2,k:2},{id:"u1"})',env); assert.equal(t.note.hidden,true);
});
test("a written lesson that failed to reach the account goes with the next sync, and a failure is shown",async()=>{
  const db=fakeDb(), t=loadUi({claude:claudeWith(db)}), {env}=t; let ok=false; const sent=[]; const doc=db.doc; db.doc=p=>({...doc(p),collection:()=>({limit:()=>({get:async()=>({docs:[]})}),doc:id=>({set:async()=>{ if(!ok) throw new Error("offline"); sent.push(id); }})})}); t.use(db,"u1");
  vm.runInContext('saveGenUnit({id:"g1"})',env); await tick(); await t.pushRemote(); assert.equal(t.sync.state,"error"); ok=true; await t.pushRemote(); assert.equal(t.sync.state,"ok"); assert.deepEqual(sent,["g1"]); await t.pushRemote(); assert.deepEqual(sent,["g1"],"once");
});
test("progress marks stay inside the page whatever the title",()=>{ assert.match(html,/\.tiles\{[^}]*overflow:hidden/); assert.match(html,/\.x\.confirm~\.ft\{display:none\}/); });
test("typed answers over the whole course: the form a note gives for someone else never passes, in letters or in Arabic",()=>{
  const plain=t=>t.normalize("NFD").replace(/[\p{M}ʿʼ]/gu,""), same=(a,b)=>L.normalizeArabic(a).replace(/[^\p{L}]/gu,"")===L.normalizeArabic(b).replace(/[^\p{L}]/gu,""); let n=0;
  for(const u of D.COURSE){ const items=u.items.map(r=>({ar:r[0],tr:r[1],en:r[2],note:r[4]}));
    for(const x of items) for(const seg of (x.note||"").split(";")){ const m=seg.match(/^\s*to (?:a )?(?:woman|man|group)[^:]*:\s*(.+)$/); if(!m) continue; const tr=m[1].split(/[(,=]|\s['‘“"]/)[0].trim(), ar=(m[1].match(/\(([\u0600-\u06FF\s؟!]+)\)/)||[])[1];
      for(const [t,own] of [[plain(tr),plain(x.tr)],[ar,x.ar]]) if(t&&!same(t,own)&&t.toLowerCase()!==own.toLowerCase()){ n++; assert.equal(L.judgeRecall(t,x,items),"wrong",x.tr+" <- "+t); assert.equal(L.canOverride(t,x,items),false,x.tr+" <- "+t); } } }
  assert.ok(n>500,String(n));
});

test("a spoken \"not\" counts the same whether the phone writes it joined or apart",()=>{
  const nots=["ما","مب","مو","لا"], bad=[]; let n=0;
  for(const u of D.COURSE) for(const [ar] of u.items){ const t=L.normalizeArabic(ar), pct=h=>L.wordMatch(ar,h).pct;
    if(pct(t)!==100) bad.push(ar);
    for(const m of nots){ const re=new RegExp("(^|\\s)"+m+"\\s(?=\\S)","g"); if(!re.test(t)) continue; n++;
      if(pct(t.replace(re,"$1"+m))<90) bad.push("joined "+ar); if(pct(t.replace(re,"$1"))>60) bad.push("dropped "+ar); }
    if(!t.split(" ").some(w=>nots.includes(w))) t.split(" ").forEach((w,i,ws)=>{ if(w.length<3) return; const g=ws.slice(); g[i]="ما"+w; if(pct(g.join(" "))>60) bad.push("added "+ar); }); }
  assert.ok(n>300); assert.deepEqual(bad,[]);
  assert.equal(L.wordMatch("ماجستير","ما جستير").pct,100);
});
test("a spoken number the phone writes in digits counts as the phrase's own words, and another number doesn't",()=>{
  for(const [ar,h] of [["عشرين","20"],["عشر دقايق","10 دقائق"],["ثلاث مية وخمسين","٣٥٠"],["خمسين ألف","50,000"],["الساعة ثلاث","الساعة 3:00"],["ثلاث ونص","3:30"],["مية بالمية","100%"],["بعشرين درهم","ب20 درهم"],["واحد واحد","1 1"]]) assert.equal(L.wordMatch(ar,h).pct,100,ar+" <- "+h);
  assert.deepEqual([...L.wordMatch("شلون تقول … بالعربي؟","شلون تقول بالعربي").words.map(w=>w.ok)],[true,true,true],"a gap in the phrase is not a word to say");
  for(const [ar,h] of [["عشرين","30"],["عشر دقايق","20 دقايق"],["واحد واحد","1"],["زين","20"]]) assert.ok(L.wordMatch(ar,h).pct<75,ar+" <- "+h);
});
test("every number taught, in the course and the number list, can be spoken and written back in digits",()=>{
  let n=0; for(const [,ar,,d] of D.NUMBERS) if(d!=="0"){ n++; assert.equal(L.wordMatch(ar,d).pct,100,ar); assert.equal(L.wordMatch(ar+" درهم",d+" درهم").pct,100,ar); assert.ok(L.wordMatch(ar,String(+d+1)).pct<75,ar); }
  assert.ok(n>30); assert.equal(L.wordMatch("والدوا بخمسة وأربعين درهم","والدواء ب45 درهم").pct,100);
});
test("review: showing the answer from the keyboard puts focus on the highlighted grade",()=>{
  const sc=loadScreens(), focused=[], make=sc.env.document.createElement; sc.items["m.0"]=gulfRow("G~ shlōnak");
  sc.env.document.createElement=t=>{ const n=make(t); n.focus=()=>focused.push(n); n.contains=x=>walk(n).includes(x); n.querySelector=()=>walk(n).find(x=>x!==n&&/primary/.test(x.className))||null; return n; };
  const body=reviewOf(sc,"m.0",sc.card(0,0,0)), show=byText(body,"Show answer"); sc.env.document.activeElement=show; press(show);
  assert.ok(focused.length,"focus moved"); assert.match(focused.at(-1).className,/primary/); assert.equal(focused.at(-1).attrs["data-g"],"2");
});
test("restoring a backup says so next to the buttons, once",async()=>{
  const sc=loadScreens(), {env}=sc, me=uiEl("div"); me.id="me"; env.rootEl=me; env.renderMe();
  const file=byId(me,"import-file"); file.files=[{size:100,text:async()=>JSON.stringify({app:"harf-gulf",state:{updatedAt:10,cards:{},settings:{}}})}];
  file.onchange(); await tick(); press(byText(me,"Restore it")); assert.equal(walk(me).filter(n=>n.id==="backup-msg").at(-1).textContent,"Backup restored.");
  me.children=[]; env.renderMe(); assert.equal(byId(me,"backup-msg").textContent,"");
});
test("typed answers: the Standard Arabic word gets one reminder that the Gulf one is wanted, then counts as wrong",()=>{
  const sc=loadScreens(), {env}=sc; sc.items["u2.0"]={id:"u2.0",unit:"u2",stage:1,ar:"إي",tr:"ī",en:"yes"}; sc.items["m.1"]={id:"m.1",unit:"msa",msaTrack:true,ar:"نعم",tr:"naʿam",en:"yes"};
  const got=[], box=env.typeAnswer(sc.items["u2.0"],[],r=>got.push(r)), inp=walk(box).find(n=>n.tag==="input"), send=()=>walk(box).concat(box).find(n=>n.onsubmit).onsubmit({preventDefault(){}});
  inp.value="naam"; send(); assert.deepEqual(got,[]); assert.match(txt(box),/Standard Arabic word\. Type the Gulf one/); send(); assert.deepEqual(got,["wrong"]);
});
test("new sentences: the praise at the end is only for getting them right",()=>{
  assert.match(html,/right===n\?"You hadn't seen any of these before\. You knew the words and put them together\."/);
});
test("streak: days studied on two devices that sync late count as one run, whichever way round they merge",()=>{
  const day=i=>new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10), run=(days,from={})=>{ let st=from; const log={...from.log}; for(const d of days){ st=L.nextStreak(st,day(d)); log[day(d)]=5; } return {cards:{},unitsDone:{},...st,log}; };
  const seq=n=>Array.from({length:n},(_,i)=>i), both=(a,b)=>{ const x=L.mergeProgress({...a,updatedAt:1},{...b,updatedAt:2}), y=L.mergeProgress({...b,updatedAt:2},{...a,updatedAt:1}); assert.equal(x.streak,y.streak); assert.equal(x.freezes,y.freezes); return x; };
  const phone=run(seq(21)), laptop=run([21],run(seq(14))); assert.equal(phone.streak,21); assert.equal(laptop.streak,1); const m=both(phone,laptop); assert.equal(m.streak,22); assert.equal(m.freezes,phone.freezes);
  assert.equal(both(run([0,2,4,6,8]),run([1,3,5,7,9])).streak,10,"alternating days");
  assert.equal(both(run(seq(5)),run([20])).streak,1,"a real gap still ends it");
  const undone=run([0,1]); undone.log[day(2)]=0; assert.equal(both(undone,run([3])).streak,1,"a day whose only grade was undone doesn't bridge a gap");
});
test("start over: a card restarted from a later review still beats the same card graded earlier on the reset device",()=>{
  const R=Date.UTC(2026,11,24,8), rm=R/60000, reset={updatedAt:R+36e5,resetAt:R,resetDay:"2026-12-24",unitsDone:{},cards:{"u1.0":[2,5,2,rm+20,0,rm+10,1,0]}}, behind={updatedAt:R+72e5,unitsDone:{},cards:{"u1.0":[30,5,9,rm+9000,1,rm+90,-1,20]}};
  for(const [a,b] of [[reset,behind],[behind,reset]]){ const c=L.mergeProgress(a,b,R+72e5,"2026-12-24").cards["u1.0"]; assert.equal(c[5],rm+90,"the later review is kept"); assert.ok(c[0]<30,"without the erased history"); }
});
// ===== review round with separate reviewers =====
test("review: a missed phrase can't become known the same day by copying the answer, whether the review is closed or the grade undone",()=>{
  for(const route of ["none","close","undo","reload"]){
    let sc=loadScreens({harakat:"never"}); const id="u1.1", start=()=>{ const {env}=sc; env.sched=(c,g,n)=>L.schedule(c,g,n,0.9);
      const make=env.document.createElement; env.document.createElement=t=>{ const e=make(t); e.querySelector=()=>walk(e).slice(1).find(n=>/primary/.test(n.className))||null; e.focus=()=>{}; if(!("firstElementChild" in e)) Object.defineProperty(e,"firstElementChild",{get(){ return e.children.find(c=>typeof c!=="string")||null; }}); return e; }; };
    start(); sc.t.S().cards={[id]:Object.assign(sc.card(-1,4,3),{s:4,d:Date.now()-1000,t:Date.now()-4*DAY})};
    const body=()=>sc.spy.view.body, grade=l=>press(walk(body()).find(n=>n.tag==="button"&&txt(n).startsWith(l))); sc.env.startReview(null); assert.match(txt(body()),/From memory: type it/);
    if(route!=="none") press(byText(body(),"I don't know"));
    if(route==="undo"){ grade("Forgot"); press(byText(body(),"Undo last grade")); } if(route==="close") sc.env.startReview(null); if(route==="reload"){ vm.runInContext("missedAt=null",sc.env); sc.env.startReview(null); }
    walk(body()).find(n=>n.tag==="input").value=sc.items[id].tr; walk(body()).find(n=>n.tag==="form").onsubmit({preventDefault(){}}); grade("Got it");
    const c=sc.t.S().cards[id]; if(route==="none") assert.ok(c.i>=L.MATURE_DAYS,"known when it was never shown"); else assert.ok(c.i<L.MATURE_DAYS,route+": "+c.i); }
});
test("typed answers: an added \"not\" is wrong anywhere in any phrase, apart or joined, in letters or Arabic",()=>{
  const bad=[]; let n=0; for(const u of D.COURSE){ const items=u.items.map(r=>({ar:r[0],tr:r[1],en:r[2],note:r[4]})); for(const it of items){ if(/\b(ma|la|mub|mū|māni|walla)\b|\/|…/.test(it.tr)) continue; const w=it.tr.split(" "), a=it.ar.split(" ");
      if(w.length<2) continue; w.forEach((x,i)=>{ n++; for(const t of [[...w.slice(0,i),"ma",...w.slice(i)].join(" "),[...a.slice(0,i),"ما",...a.slice(i)].join(" ")]) if(L.judgeRecall(t,it,items)!=="wrong") bad.push(t); }); } }
  assert.ok(n>2000); assert.deepEqual(bad,[]);
  const go={ar:"لازم أمشي",tr:"lāzim amshi",en:"I have to go"}; for(const s of ["laazim ma amshi","laazim maamshi","lazim la amshi"]) assert.equal(L.judgeRecall(s,go,[]),"wrong",s); assert.equal(L.judgeRecall("laazim amshi",go,[]),"right");
});
test("speech check: a \"not\" the phone runs into its neighbour, or shortens, still counts",()=>{
  for(const [ar,h] of [["بعد ما خلصت","بعدما خلصت"],["مثل ما يقولون","مثلما يقولون"],["ما شاء الله","ماشاءالله"],["ما أبي","مابي"],["ما أقدر","ماقدر"],["ما أدري","مدري"],["ما عليه","معليه"],["محد","ما حد"]]) assert.equal(L.wordMatch(ar,h).pct,100,ar+" <- "+h);
  assert.ok(L.wordMatch("أدري","مدري").pct<75); assert.ok(L.wordMatch("أقدر أيي","ماقدر أيي").pct<75);
});
test("typed answers: al- before a sun letter, chat 3' and 7', and an Urdu or Persian keyboard are all understood",()=>{
  const it=(ar,tr,en)=>({ar,tr,en}); for(const s of ["al saa'a","alsaa'a","il saa3a","el saa3a"]) assert.notEqual(L.judgeRecall(s,it("الساعة","is-sāʿa","the hour"),[]),"wrong",s);
  assert.equal(L.judgeRecall("3'ali",it("غالي","ghāli","expensive"),[]),"right"); assert.equal(L.judgeRecall("7'amsa",it("خمسة","khamsa","five"),[]),"right"); assert.equal(L.judgeRecall("زین",it("زين","zēn","good"),[]),"right"); assert.equal(L.judgeRecall("کم",it("كم","cham","how many"),[]),"right");
});
test("multiple choice: no two English choices share a meaning, and who it's said to still tells two apart",()=>{
  const x=(id,ar,en)=>({id,ar,en,tr:id}), it=x("a","حين","when, at the time"), pool=[it,x("b","عندما","when (not a question)"),x("c","بيت","house"),x("d","باب","door"),x("e","شمس","sun"),x("f","دار","a house (formal)")];
  for(let i=0;i<20;i++){ const o=L.phraseOptions(it,pool,true).map(y=>y.id); assert.ok(o.includes("a")&&!o.includes("b")); assert.ok(!(o.includes("c")&&o.includes("f"))); }
  const m=x("a","شلونك","how are you? (to a man)"); assert.ok(L.phraseOptions(m,[m,x("b","شلونج","how are you? (to a woman)")],true).length===2);
});
test("start over forgets which phrases were just missed",()=>{
  const sc=loadScreens(), {env,t}=sc; env.missedLately("u1.0",true); assert.ok(env.missedLately("u1.0")); assert.ok(t.store.get(KEY+"-missed")); env.renderMe=()=>{}; t.startOver(); assert.ok(!env.missedLately("u1.0")); assert.ok(!t.store.has(KEY+"-missed"));
});
test("typed answers: a word the card's own note gives as Gulf too is never called Standard Arabic",()=>{
  const sc=loadScreens(), {env}=sc, it=sc.items["u9.0"]={id:"u9.0",unit:"u9",stage:1,ar:"ريوق",tr:"riyūg",en:"breakfast",note:"you'll also hear fuṭūr (فطور)"}; sc.items["m.1"]={id:"m.1",unit:"msa",msaTrack:true,ar:"فطور",tr:"fuṭūr",en:"breakfast"};
  for(const s of ["فطور","futuur"]){ const box=env.typeAnswer(it,[],()=>{}); walk(box).find(n=>n.tag==="input").value=s; walk(box).concat(box).find(n=>n.onsubmit).onsubmit({preventDefault(){}}); assert.match(txt(box),/That's right too/,s); }
});
test("sync: a freeze earned over both devices' days survives the next sync, whichever copy is newer",()=>{
  const D=n=>`2026-01-0${n}`, log=(...n)=>Object.fromEntries(n.map(x=>[D(x),3]));
  const old={updatedAt:10,streak:2,freezes:0,lastDay:D(7),log:log(1,2,3,4,6,7),cards:{}}, laptop={updatedAt:9,streak:1,freezes:0,lastDay:D(5),log:log(5),cards:{}};
  const one=L.mergeProgress(laptop,old); assert.equal(one.streak,7); assert.equal(one.freezes,1);
  for(const m of [L.mergeProgress(one,old),L.mergeProgress(old,one),L.mergeProgress(one,{...old,updatedAt:99})]){ assert.equal(m.streak,7); assert.equal(m.freezes,1); assert.equal(L.nextStreak(m,D(9)).streak,8); }
  // a freeze that was really spent stays spent
  const spent={updatedAt:20,streak:8,freezes:0,lastDay:D(9),log:log(1,2,3,4,5,6,7,9),cards:{}}; assert.equal(L.mergeProgress(spent,one).freezes,0); assert.equal(L.mergeProgress(spent,spent).freezes,0);
});
test("written lessons that didn't fit are stored by the next save once there's room, and never replace another tab's",()=>{
  const t=loadUi(), {env}=t, set=env.localStorage.setItem, key=vm.runInContext('KEY+"-gen"',env), S=t.S();
  const g=id=>({id,stage:6,title:"Family",goal:"Talk about family",tip:"A tip.",dialogue:[0,1,2].map(()=>({who:"A",ar:"أخو",tr:"x",en:"x"})),items:[0,1,2,3].map(()=>({ar:"أخو",tr:"akhu",en:"brother",msa:"",note:""})),createdAt:5,ai:true});
  S.gen=[g("gabc")]; env.localStorage.setItem=(k,v)=>{ if(/-gen$/.test(k)) throw new Error("full"); set(k,v); }; vm.runInContext("keepGen(); persistLocal()",env); assert.ok(!t.note.hidden);
  env.localStorage.setItem=set; set(key,JSON.stringify([g("gxyz")])); vm.runInContext("persistLocal()",env); assert.equal(t.note.hidden,true);
  assert.deepEqual(JSON.parse(env.localStorage.getItem(key)).map(u=>u.id).sort(),["gabc","gxyz"]);
});
test("tap again: a double tap or a held key never erases, deletes or disconnects; a second tap a moment later does",()=>{
  const at=ms=>({timeStamp:ms,preventDefault(){},stopPropagation(){}});
  { const sc=loadScreens(), me=uiEl("div"); me.id="me"; sc.env.rootEl=me; let wiped=0; sc.env.startOver=()=>{ wiped++; }; sc.env.renderMe(); const r1=byText(me,"Reset all progress"), r2=byText(me,"Tap again to erase everything");
    r1.onclick(at(1000)); r2.onclick(at(1150)); r2.onclick(at(1800)); assert.equal(wiped,0); r2.onclick(at(2600)); assert.equal(wiped,1); }
  { const r=reviewSix("cabc1"), del=byText(r.b(),"Delete this word"); del.onclick(at(1000)); del.onclick(at(1120)); assert.equal(r.t.S().deleted?.cabc1,undefined); del.onclick(at(2000)); assert.ok(r.t.S().deleted.cabc1>0); }
  { const t=loadUi({pwa:true,dom:true,store:new Map([[KEY+"-gh",CFG]])}), sec=t.env.rootEl; t.ghPanel(sec); const b=findText(sec,"Disconnect"); b.onclick(at(1000)); b.onclick(at(1100)); assert.ok(t.gh()); b.onclick(at(1900)); assert.equal(t.gh(),null); }
});
test("questions never hold their answer: side remarks with the word in them go or are blanked, notes wait for the answer",()=>{
  const g=(tr,en,note)=>({tr,en,note}), m=(tr,en)=>({tr,en,msaTrack:true});
  assert.equal(L.askEn(g("nuṣṣ","half; half past (thintēn w nuṣṣ)")),"half; half past (thintēn w …)"); assert.equal(L.askEn(g("karak","karak (strong tea)")),"karak (strong tea)");
  assert.equal(L.askEn(m("mundhu","since; ago (mundhu sana, a year ago)")),"since; ago"); assert.equal(L.askEn(m("fataḥa","to open (yaftaḥu)")),"to open"); assert.equal(L.askEn(m("tamma","to be done (yatimmu); tamma + verbal noun = a passive")),"to be done");
  assert.match(L.askEn(m("laqad","(stresses a past verb: laqad qāla, he did say)")),/^\(stresses a past verb: … /); assert.equal(L.askEn(g("shlōnak","how are you? (to a man)"),true),"how are you? (to a man)");
  assert.equal(L.askNote(g("law samaḥt","excuse me","to a woman: law samaḥti")),""); assert.equal(L.askNote(g("khudh","take (to a man)","to a woman: khudhi; khudhah = take it")),""); assert.equal(L.askNote(g("yaʿṭīk il-ʿāfya","well done","said to someone working; to a woman: yaʿṭīch il-ʿāfya")),"said to someone working"); assert.equal(L.askNote(g("shlōnich","how are you?","to a woman")),"to a woman");
  assert.equal(L.askEn({ar:"x"}),""); assert.equal(L.askNote({ar:"x"}),"");
});
test("say it from memory: a note that spells the other form shows with the answer, not before it; the hands-free drill says who it's said to",()=>{
  const sc=loadScreens({harakat:"never"}), {env,t}=sc, it=sc.items["u1.1"]; it.note="to a woman: khudhi"; it.tr="khudh"; it.en="take (to a man)"; t.S().cards={"u1.1":sc.card(-1,9,0)}; env.startReview(null); const b=()=>sc.spy.view.body;
  assert.ok(texts(b()).some(x=>/Say it in Gulf Arabic/.test(x)),texts(b()).join('|')); { const hidden=walk(b()).filter(n=>n.hidden), before=walk(b()).filter(n=>!hidden.some(h=>walk(h).includes(n))); assert.ok(!before.some(n=>/khudhi/.test(n.textContent||""))); }
  const show=byText(b(),"Show answer"); if(show) press(show); assert.ok(texts(b()).some(x=>/khudhi/.test(x)));
  assert.equal(L.saidEn({tr:"shlōnak",en:"how are you? (to a man)"}),"how are you?, to a man"); assert.equal(L.saidEn({tr:"hala",en:"please (warm; lit. God keep you)"}),"please, warm"); assert.equal(L.saidEn({tr:"mub",en:"(I'm) not speeding (a man)"}),"I'm not speeding, a man");
});
test("sync privacy: a public repo gets nothing, at connect or later; it is asked again each hour, and an unclear answer sends nothing",async()=>{
  const hub=fakeHub(); hub.open=true; const store=new Map(); const t=loadUi({boot:true,pwa:true,fetch:hub.fetch,store}); await tick();
  assert.equal(await t.ghConnect(TOKEN,""),"public"); assert.ok(!store.has(KEY+"-gh")); assert.equal(hub.files.size,0); assert.equal(hub.puts().length,0);
  hub.open=false; assert.equal(await t.ghConnect(TOKEN,""),"ok"); const sent=hub.puts().length; assert.ok(sent>0);
  // made public later: the next open stops before reading or writing, says why, and stays stopped until the learner asks
  hub.open=true; hub.log.length=0; const u=loadUi({boot:true,pwa:true,fetch:hub.fetch,store}); await tick(); await u.ghSync("manual"); assert.equal(hub.log.length,0); assert.match(u.savedMsg(),/that repo is public/); assert.equal(await u.ghSync("show"),undefined);
  hub.open=false; assert.equal(await u.ghSync("manual"),"ok"); const n=hub.asked.length; await u.ghSync("manual"); assert.equal(hub.asked.length,n,"not asked again straight away");
  // an hour on it is asked again, and a repo made public meanwhile gets no content request; after a failed sync it is asked again at once
  vm.runInContext("{ const real=Date.now; globalThis.__late=0; Date.now=()=>real()+globalThis.__late; }",u.env); u.env.__late=61*60000; await u.ghSync("manual"); assert.equal(hub.asked.length,n+1,"asked again after an hour");
  hub.status["*"]=500; await u.ghSync("manual"); delete hub.status["*"]; const k=hub.asked.length; await u.ghSync("manual"); assert.equal(hub.asked.length,k+1,"asked again after a failure");
  u.env.__late+=61*60000; hub.open=true; hub.log.length=0; await u.ghSync("manual"); assert.equal(hub.log.length,0); hub.open=false; assert.equal(await u.ghSync("manual"),"ok");
  const v=L.ghApi({owner:"someone",repo:"harf-progress",token:TOKEN},async()=>({status:200,ok:true,headers:{get:()=>null},json:async()=>({})})); assert.equal((await v.priv()).kind,"server");
  hub.down=true; assert.equal((await L.ghApi({owner:"someone",repo:"harf-progress",token:TOKEN},hub.fetch).priv()).kind,"offline"); hub.down=false; hub.status["*"]=401; assert.equal((await L.ghApi({owner:"someone",repo:"harf-progress",token:TOKEN},hub.fetch).priv()).kind,"auth");
});
test("typed answers: a final چ is the ch of the woman's form, never the k of the man's",()=>{
  const man={ar:"شحالك",tr:"shḥālak",en:"how are you? (to a man)"}, woman={ar:"شحالج",tr:"shḥālich",en:"how are you? (to a woman)"};
  assert.equal(L.judgeRecall("شحالچ",woman,[man]),"right"); assert.equal(L.judgeRecall("شحالچ",man,[woman]),"wrong"); assert.equal(L.judgeRecall("شحالچ؟",man,[]),"wrong"); assert.equal(L.judgeRecall("شحالك",man,[woman]),"right"); assert.equal(L.judgeRecall("شحالك",woman,[man]),"wrong");
  assert.equal(L.judgeRecall("سمچ",{ar:"سمك",tr:"simach",en:"fish"},[]),"right"); assert.equal(L.judgeRecall("چم",{ar:"كم",tr:"cham",en:"how many"},[]),"right"); assert.equal(L.judgeRecall("چاي",{ar:"چاي",tr:"chāy",en:"tea"},[]),"right");
});
test("multiple choice: length and shared words don't give the answer away",()=>{
  const it={id:"a",ar:"كلمة",tr:"kilma",en:"what's past is past, let it all go now"}, pool=[it]; for(let i=0;i<30;i++) pool.push({id:"p"+i,ar:"كلمة"+String.fromCharCode(1576+i%18).repeat(1+i%5)+(i>17?"ن":""),tr:"p"+i,en:(i%2?"one"+i+" x y z it all go nw":"somewhere"+i+" beautiful unrelated different words entirely")});
  let longest=0, n=600; for(let i=0;i<n;i++){ const o=L.phraseOptions(it,pool,true); assert.equal(o.length,4); if(o.every(x=>x===it||x.en.length<=it.en.length)) longest++; } assert.ok(longest>n*0.17&&longest<n*0.34,String(longest));
  const s=(key,en)=>({key,en,content:new Set(en.toLowerCase().split(" "))}), ans=s("a","you work in town"), all=[ans,s("b","you work at home"),s("c","they live in town"),s("d","cats sleep at home"),s("e","they live far away"),s("f","dogs run far away"),s("g","you sleep in here")]; for(let i=0;i<40;i++){ const o=L.sentenceOptions(ans,all); assert.equal(new Set(o).size,4); assert.ok(o.includes(ans)); }
});
test("say it: hearing another taught phrase is said, never plain Good; a sentence built wrong is held like a phrase typed wrong",()=>{
  const sc=loadScreens(), {env}=sc; env.canListen=()=>true; let give; env.srListen=cb=>{ give=cb; }; env.DICT=null; vm.runInContext(cut("function speakWidget","// record yourself"),env);
  sc.items["u9.0"]={id:"u9.0",ar:"أختي",tr:"ikhti",en:"my sister"}; sc.items["u9.1"]={id:"u9.1",ar:"انتي",tr:"inti",en:"you (to a woman)"};
  const w=env.speakWidget("أختي"); press(byText(w,"Say it")); give({alts:["انتي"]}); let t=texts(w).join("|"); assert.match(t,/Nearly/); assert.match(t,/which means “you/); assert.ok(!/Good|All words caught/.test(t),t);
  press(byText(w,"Say it")||walk(w).find(n=>n.tag==="button")); give({alts:["أختي"]}); t=texts(w).join("|"); assert.match(t,/Good/); assert.ok(!/which means/.test(t));
  sc.items["u9.2"]={id:"u9.2",ar:"شلونج؟",tr:"shlōnich?",en:"how are you? (to a woman)"}; sc.items["u9.3"]={id:"u9.3",ar:"شلونك؟",tr:"shlōnak?",en:"how are you? (to a man)"};
  { const x=env.speakWidget("شلونج؟"), say=alts=>{ press(walk(x).find(n=>n.tag==="button")); give({alts}); return texts(x).join("|"); }; for(const alts of [["شلونك؟","شلونج؟"],["شلونج؟","شلونك؟"]]) assert.match(say(alts),/Good/); assert.match(say(["شلونك؟"]),/Nearly/); } // the phrase itself among the phone's guesses wins a tie
  assert.match(html,/tileBuilder\(it,knownPhrases\(\),hv,ok=>\{ if\(!ok\) missedLately\(id,true\)/);
});
test("my spelling was right: never offered when the ending says it to someone else",()=>{
  const m={ar:"ما بطول عليك",tr:"ma baṭawwil ʿalēk",en:"I won't keep you long (to a man)"};
  for(const s of ["ما بطول عليچ","ما بطول عليج","ma batawwil 3alech"]) assert.equal(L.canOverride(s,m,[]),false,s); for(const s of ["ما بتول عليك","ma batawl alek"]) assert.equal(L.canOverride(s,m,[]),true,s);
});
test("a tricky card promises a memory aid only where there is one",()=>{
  for(const ai of [true,false]){ const sc=loadScreens({harakat:"never"}); sc.env.SAMPLE=ai?{json(){}}:null; sc.t.S().cards={"u1.1":Object.assign(sc.card(0,0,0),{l:5})}; sc.env.startReview(null); const b=sc.spy.view.body; const s=byText(b,"Show answer"); if(s) press(s); const t=texts(b).join("|"); assert.match(t,/Tricky card/); assert.equal(/memory aid in Progress/.test(t),ai); }
});
test("every letter an Arabic, Urdu or Persian keyboard writes for a Gulf sound counts, none is dropped",()=>{
  for(const [a,b] of [["ڤ","ف"],["پ","ب"],["گ","ق"],["چم","كم"],["عليچ","عليج"],["ک","ك"],["ی","ي"],["بروڤة","بروفة"],["شامپو","شامبو"],["ڤيلا","فيلا"]]) assert.equal(L.normalizeArabic(a),L.normalizeArabic(b),a);
  assert.equal(L.judgeRecall("بروڤة",{ar:"بروفة",tr:"brōva",en:"rehearsal"},[]),"right");
});
test("a phrase known by its Arabic name is asked by what it is, so copying the question is never the answer",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en])=>({ar,tr,en}))), ask=t=>L.askEn(all.find(x=>x.tr===t));
  for(const [t,q] of [["karak",/^strong tea boiled/],["il-machbūs",/^spiced rice/],["laban",/^buttermilk$/],["il-fuṣḥa",/^Modern Standard Arabic/],["zakāt il-fiṭr",/^the alms/],["is-saḥūr",/^the meal before dawn/],["il-majlis",/^the room where guests sit$/],["kandūra",/^a man's long robe/]]) assert.match(ask(t),q,t);
  for(const [t,q] of [["kwēti",/^Kuwaiti \(a man\)$/],["il-bank",/^the bank$/],["il-lift",/^the lift/]]) assert.match(ask(t),q,t); // nothing else to go on
  const msa=t=>L.askEn({msaTrack:true,tr:t[0],en:D.MSA.find(x=>x[1]===t[0]&&(!t[1]||x[2].startsWith(t[1])))[2]});
  for(const [t,q] of [[["ṣaḥw"],"clear, fair (sky)"],[["wulida"],"to be born"],[["qism"],"department, section"],[["dhakar"],"male"],[["taqaddum"],"progress"],[["darasa"],"to study"]]) assert.equal(msa(t),q);
});
test("when the app moves on by itself, a tap meant for the old Next does nothing for a moment",()=>{
  const src=cut("let movedAt=0;","\n"); let now=1000, clicks=0; const run=[], env={setTimeout:(f,ms)=>run.push([f,ms]),Date:{now:()=>now}}; vm.createContext(env); vm.runInContext(src+";this.M=moveOn;this.J=justMoved;",env);
  assert.equal(env.J(),false); const go={isConnected:true,click(){ clicks++; assert.equal(env.J(),false,"the app's own move isn't blocked"); }}; now=5000; env.M(go,800); assert.equal(run[0][1],800); run[0][0]();
  assert.equal(clicks,1); assert.equal(env.J(),true); now+=449; assert.equal(env.J(),true); now+=2; assert.equal(env.J(),false); now=10; assert.equal(env.J(),false,"a clock set back never locks taps");
  go.isConnected=false; env.M(go,800); run[1][0](); assert.equal(clicks,1); assert.match(html,/addEventListener\("click",e=>\{ if\(justMoved\(\)\)\{ e\.stopImmediatePropagation\(\); e\.preventDefault\(\); \} \},true\)/);
  assert.equal((html.match(/moveOn\(go,/g)||[]).length,3); assert.ok(!/setTimeout\(\(\)=>\{ if\((?:go|acts)\.isConnected\)/.test(cut("let movedAt=0;","// ===== boot").split("\n").slice(1).join("\n")));
});
test("build the sentence: vowel marks on every tile or on none, so they never show which tiles don't belong",()=>{
  const marks=s=>/[\u064b-\u0652]/.test(s), sc=loadScreens({harakat:"always"}), first=D.COURSE.filter(u=>u.stage===1).slice(0,6), known=first.flatMap(u=>u.items.map(([ar,tr,en,,,arv])=>({ar,tr,en,arv}))).concat({ar:"بيت كبير",tr:"bēt chibīr",en:"a big house"});
  const plain={id:"z",ar:"عمي هو الكبير أول",tr:"ʿammi huwa l-chibīr awwal",en:"my uncle first"}, marked=first.flatMap(u=>u.dialogue).filter(l=>l[4]&&L.tilesOf(l[1]).length>2).map(([,ar,tr,en,arv])=>({id:"y",ar,tr,en,arv}))[0]; assert.ok(marked);
  for(let i=0;i<30;i++) for(const [it,want] of [[plain,false],[marked,true]]){ const t=sc.env.tileBuilder(it,known,true,()=>{}), tiles=walk(t.parts[1]).filter(n=>n.tag==="button"); assert.ok(tiles.length>L.tilesOf(it.ar).length-0); assert.ok(want?tiles.filter(b=>marks(b.textContent)).length===tiles.length:!tiles.some(b=>marks(b.textContent)),tiles.map(b=>b.textContent).join(" ")); }
});
test("closed on its last screen, a role-play or New sentences still counts, and nothing asks to leave",()=>{
  const sc=loadScreens({harakat:"never"}), {env,spy}=sc; let opts; const fv=env.focusView; env.focusView=o=>{ opts=o; return fv(o); }; let done=0, shown=0; env.show=()=>{ shown++; };
  env.roleplay({...UNIT,dialogue:UNIT.dialogue.slice(0,2)},()=>{ done++; }); opts.onClose(); assert.deepEqual([done,shown],[0,1],"left before the end: not done");
  press(byText(spy.view.body,"Your turn →")); assert.equal(opts.confirm(),true); press(byText(spy.view.body,"Next →")); assert.equal(opts.confirm(),false); opts.onClose(); assert.equal(done,1);
  env.sentencePractice([],()=>{ done++; }); opts.onClose(); assert.equal(done,2);
});
test("reviews from the Review tab finish the day's reviews as well; when the app moves on by itself it stays put on a page that was left",()=>{
  const r=reviewSix(); r.grade("Got it"); assert.equal(r.t.S().session.done.review,1); assert.equal(r.t.S().session.day,vm.runInContext("today()",r.env));
  assert.match(html,/if\(go\.isConnected&&!go\.closest\?\.\("\[hidden\]"\)\)/);
});
test("typed answers: another person's form is wrong, whether the note spells it or only the ending changes",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), j=(id,t)=>{ const it=all.find(x=>x.id===id); return L.judgeRecall(t,it,all.filter(x=>x.u===it.u),all); };
  for(const [id,t] of [["s3u103.3","dakhalti l-lift"],["s4u075.0","hutti l-maay 'ala n-naar"],["s4u093.5","yeebi l-faham"],["s3u060.1","khalleeha 'alay"],["s1u051.1","la troohoon"],["s2u002.7","tadroon"],["s1u024.4","hagg-ha"],["s2u021.8","bakallimah"]]) assert.equal(j(id,t),"wrong",id+" "+t);
  for(const [id,t] of [["s3u103.3","dakhalt il-lift"],["s4u075.0","hutt il may ala nar"],["s1u051.1","la trooheen"],["s2u002.7","tadreen"],["s1u024.4","haggah"],["s2u021.8","bakallimha"]]) assert.notEqual(j(id,t),"wrong",id+" "+t);
  const g={ar:"لا تروحين",tr:"la trūḥīn",en:"don't go (to a woman)"}; assert.equal(L.judgeRecall("لا تروحون",g,[]),"wrong"); assert.equal(L.judgeRecall("لا تروحين",g,[]),"right"); assert.equal(L.canOverride("la troohoon",g,[]),false);
});
test("a phrase met today is never known today, whatever the settings: a card in its first steps stops under a week",()=>{
  const sc=loadScreens({harakat:"never"}), {env,t}=sc; t.S().settings.retention=0.85; env.sched=(c,g,n)=>L.schedule(c,g,n,0.85); t.S().cards={"u1.1":Object.assign(sc.card(1,0,0),{s:10})}; const it=sc.items["u1.1"]; assert.ok(L.schedule(t.S().cards["u1.1"],3,Date.now(),0.85).i>L.MATURE_DAYS,"the plain schedule would pass a week");
  for(let i=0;i<4&&t.S().cards["u1.1"].st>=0;i++){ t.S().cards["u1.1"].d=1; env.startReview(null); const b=()=>sc.spy.view.body, inp=walk(b()).find(n=>n.tag==="input"); if(inp){ inp.value=it.tr; walk(b()).find(n=>n.onsubmit).onsubmit({preventDefault(){}}); } else press(byText(b(),"Show answer")); press(walk(b()).find(n=>n.tag==="button"&&n.parent&&/grades/.test(n.parent.className)&&txt(n).startsWith("Easy"))); }
  const c=t.S().cards["u1.1"]; assert.ok(c.st<0,"graduated"); assert.ok(c.i<L.MATURE_DAYS,"interval "+c.i);
});
test("build the sentence: a word that means the same, whatever its note says, is never offered as a wrong tile",()=>{
  const phrases=D.COURSE.slice(0,8).flatMap(u=>u.items.map(([ar,tr,en])=>({ar,tr,en}))), sorry=phrases.filter(x=>/^sorry/.test(x.en)); assert.ok(sorry.length>=2,"two ways to say sorry are taught early");
  for(const x of sorry) for(let i=0;i<300;i++){ const got=L.decoyTiles([x.ar,"هلا","زين"],phrases).map(o=>L.normalizeArabic(o.w)); for(const y of sorry) assert.ok(!got.includes(L.normalizeArabic(y.ar)),x.ar+" / "+y.ar); }
});
test("typed answers: your / their, me / us and I / she endings are other people, in English letters and in Arabic, also before an ellipsis",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), j=(id,t)=>{ const it=all.find(x=>x.id===id); return L.judgeRecall(t,it,all.filter(x=>x.u===it.u),all); };
  for(const [id,t] of [["s1u026.7","عيالكم"],["s1u032.0","shhalhum"],["s2u071.2","khallini nkhallis"],["s2u025.5","atna iyyah"],["s1u040.1","shu sawwat"],["s3u025.0","تدرون وين"],["s3u025.0","tadroon wayn"]]) assert.equal(j(id,t),"wrong",id+" "+t);
  for(const [id,t] of [["s1u026.7","عيالهم"],["s1u032.0","shhalkum"],["s2u071.2","khallina nkhallis"],["s2u025.5","atni iyyah"],["s1u040.1","shu sawwait"],["s1u040.1","shu sawwet"],["s3u025.0","تدرين وين"]]) assert.notEqual(j(id,t),"wrong",id+" "+t);
});
test("a lesson's typed question is asked by meaning too, never with the answer in it",()=>{
  assert.match(html,/frame\(el\("p",\{className:"en",textContent:displayTr\(askEn\(it\)\)\}\),note\?/); assert.match(html,/frame\(el\("p",\{className:"en",textContent:displayTr\(askEn\(it\)\)\}\),box,fb,acts\)/);
});
test("a backup with a word deleted since then says so, and never blames Start over",async()=>{
  const sc=loadScreens(), {env,t}=sc, root=uiEl("section"), now=Date.now(), m=Math.floor(now/60000), day=new Date(now).toISOString().slice(0,10); env.document.createElement=uiEl;
  t.setS(L.cleanSaved({updatedAt:now-5000,settings:{},custom:[{id:"cabc",ar:"سيارة",tr:"sayyāra",en:"car"}],cards:{cabc:[1,5,2,m,0,m-100,-1,3]}},now,day)); const backup=JSON.parse(JSON.stringify(t.serialize())); assert.ok(backup.cards.cabc);
  env.$=q=>q==="#me"?root:(walk(root).find(n=>n.id===q.slice(1))||uiEl("span"));
  const says=async here=>{ t.setS(L.cleanSaved(here,now,day)); env.renderMe(); const imp=walk(root).filter(n=>n.id==="import-file").pop(); imp.files=[{size:100,text:async()=>JSON.stringify({app:"harf-gulf",v:2,saved:new Date(now).toISOString(),state:backup,gen:[]})}]; imp.onchange(); await new Promise(r=>setTimeout(r,20)); return walk(walk(root).filter(n=>n.id==="backup-msg").pop()).map(n=>n.textContent||"").join(" "); };
  const gone=await says({...backup,deleted:{cabc:now},custom:[],cards:{}}); assert.match(gone,/You deleted one word you'd added/); assert.doesNotMatch(gone,/Start over/);
  const reset=await says({updatedAt:now,resetAt:now,resetDay:day,cards:{},unitsDone:{}}); assert.match(reset,/You chose “Start over”/); assert.doesNotMatch(reset,/You deleted/);
});
test("the hands-free drill keeps the screen on again after a visit to another app, and lets go if it was closed meanwhile",async()=>{
  const locks=[], on=[], env=vm.createContext({viewId:1,wake:null,document:{visibilityState:"visible",addEventListener:(k,f)=>on.push(f)},navigator:{wakeLock:{request:async()=>{ const l={released:false,release(){ l.released=true; }}; locks.push(l); return l; }}}});
  vm.runInContext(cut("function releaseWake()","function leaveActivity()"),env); const back=async()=>{ on.forEach(f=>f()); await new Promise(r=>setImmediate(r)); };
  await back(); assert.equal(locks.length,0,"nothing running, nothing asked"); await env.keepAwake(); assert.equal(locks.length,1); await back(); assert.equal(locks.length,1,"still held");
  locks[0].released=true; await back(); assert.equal(locks.length,2); assert.equal(env.wake,locks[1]);
  env.releaseWake(); assert.ok(locks[1].released); await back(); assert.equal(locks.length,2,"closed: not asked again");
  const p=env.keepAwake(); env.viewId++; await p; assert.ok(locks[2].released); assert.equal(env.wake,null);
});
test("when the microphone is refused, focus lands on the reason instead of being lost, unless it had already moved on",()=>{
  const sc=loadScreens(), {env}=sc; let give; env.canListen=()=>true; env.srListen=cb=>{ give=cb; }; env.DICT=null; env.micBlocked=false; vm.runInContext(cut("function speakWidget","// record yourself"),env);
  for(const moved of [false,true]){ env.micBlocked=false; const w=env.speakWidget("مع السلامة"), other=uiEl("button"); press(byText(w,"Say it")); env.document.activeElement=moved?other:env.document.body; env.micBlocked=true; give({error:"not-allowed"});
    const fb=walk(w).find(n=>/feedback/.test(n.className||"")); assert.match(txt(fb),/microphone isn't available/); assert.equal(!!fb.focused,!moved); assert.ok(!byText(w,"Say it")); }
});
test("a standard arabic word is called new only the first time it's asked",()=>{
  for(const [card,isNew] of [[{r:1,l:0},true],[{r:2,l:0},false],[{r:1,l:1},false]]){ const sc=loadScreens({harakat:"never"}), {env,t}=sc; env.sched=(c,g,n)=>L.schedule(c,g,n,0.9); sc.items["m.0"]={id:"m.0",unit:"msa",stage:"msa",msaTrack:true,ar:"خبر",tr:"khabar",en:"news"}; t.S().cards={"m.0":Object.assign(sc.card(0,0,0),{d:Date.now()-1000,t:Date.now()-6e4},card)};
    env.startReview(null); assert.equal(/new word/.test(txt(sc.spy.view.body)),isNew,JSON.stringify(card)); assert.match(txt(sc.spy.view.body),/Standard Arabic · /); }
});
test("progress shows the count of Talk conversations only when there have been some: role-plays aren't in it",()=>{
  for(const [talks,shown] of [[0,false],[3,true]]){ const sc=loadScreens(), {env,t}=sc, root=uiEl("section"); env.$=q=>q==="#me"?root:(walk(root).find(n=>n.id===q.slice(1))||uiEl("span")); t.S().talks=talks; env.renderMe(); assert.equal(/Conversations/.test(txt(root).replace(/· Conversations/g,"")),shown); assert.match(txt(root),/Lessons done/); }
});
test("typed answers: the person at the front of a future verb, my / his / her / your, and the form a note gives for a woman",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), j=(id,t)=>{ const it=all.find(x=>x.id===id); assert.ok(it,id); return L.judgeRecall(t,it,all.filter(x=>x.u===it.u),all); };
  const will=all.find(x=>x.u==="s2u015"&&x.tr==="binrūḥ").id;
  for(const [id,t] of [[will,"bitrooh"],[will,"biyrooh"],[will,"barooh"],[will,"بتروح"],[will,"بيروح"],["s2u048.6","'indha ijtimaa'"],["s1u047.4","'indah maw'id"],["s3u105.3","sayyartak kharbaana"],["u2.8","'eedi marra thaanya"],["s4u012.4","hajazti tadhkarteen"],["s3u099.6","yimkin ahad ligaaha"],["s4u047.0","ma fakkart feeh chee"]]) assert.equal(j(id,t),"wrong",id+" "+t);
  for(const [id,t] of [[will,"binrooh"],[will,"benrooh"],[will,"بنروح"],["s2u048.6","'indi ijtimaa'"],["s2u048.6","indee ijtimaa"],["s1u047.4","'indy maw'id"],["s3u105.3","sayyartah kharbaana"],["u2.8","'eed marra thaanya"],["s4u012.4","hajazt tadhkarteen"],["s3u099.6","yimkin ahad ligaah"],["s4u033.4","yaa hadhdhah"],["s4u047.0","ma fakkart feeha chee"]]) assert.notEqual(j(id,t),"wrong",id+" "+t);
});
test("typed answers: across the course, no future verb passes with another person in it",()=>{
  const all=D.COURSE.flatMap(u=>{ const r=new Set(u.receptive||[]); return u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note,r:r.has(i)})); }), bad=[]; let n=0;
  for(const it of all) if(!it.r) for(const [re,who] of [[/(^|\s)bi?t(?=[iauāīū])/,"biy"],[/(^|\s)biy(?=[^aeiouāēīōū])/,"bit"],[/(^|\s)bin(?=[^aeiouāēīōū])/,"bit"]]){ const t=it.tr.split("/")[0].replace(re,(m,s)=>s+who); if(t===it.tr.split("/")[0]) continue; n++; if(L.judgeRecall(t,it,all.filter(x=>x.u===it.u),all)!=="wrong") bad.push(it.id+" "+t); }
  assert.ok(n>40,String(n)); assert.deepEqual(bad,[]);
});
test("today: after the last lesson of a stage or of the course, nobody is promised another one tomorrow",()=>{
  for(const [kind,extra,want,not] of [["unit",{},/More tomorrow/,/last lesson/],["consolidate",{},/lesson is done\. Keep reviewing: this stage completes once 80%/,/More tomorrow/],["generate",{},/last lesson of the course/,/More tomorrow/],["generate",{SAMPLE:async()=>{}},/More tomorrow/,/last lesson/]]){
    const sc=loadScreens({harakat:"never"}), {env,t}=sc; Object.assign(env,{newSentences:L.newSentences,stageInfo:()=>({over:0}),SAMPLE:null,...extra,nextUnit:()=>({kind,unit:UNIT,stage:1})}); const S=t.S(); S.lastDay=vm.runInContext("today()",env); S.newToday=1; S.settings.newPerDay=1;
    const d=env.todaySteps().find(x=>x.key==="learn"); assert.ok(d.done); assert.match(d.desc,want,kind); assert.doesNotMatch(d.desc,not,kind); }
});
test("typed answers: an h that belongs to the letter before, or is left off, never turns a right answer into another person's",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), j=(id,t)=>{ const it=all.find(x=>x.id===id); return L.judgeRecall(t,it,all.filter(x=>x.u===it.u),all); };
  for(const [id,t] of [["s2u007.1","b-rouhah"],["s2u065.7","khallni amsaha"],["s3u103.4","asari5"],["s4u033.4","yaa hadhdha!"],["s5u072.1","jenahah"],["s5u038.2","it-tari5"],["s1u033.0","al-baarha"],["s4u011.7","is-soora mub waadhha"],["s2u065.0","is-samou7a"]]) assert.notEqual(j(id,t),"wrong",id+" "+t);
});
test("typed answers: another word the course teaches, inside the phrase, isn't a slip; the greeting without its last u still passes",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), by=tr=>all.find(x=>x.tr===tr), j=(tr,t)=>{ const it=by(tr); assert.ok(it,tr); return L.judgeRecall(t,it,all.filter(x=>x.u===it.u),all); };
  for(const [tr,t] of [["ma kint adri","ma kinti adri"],["kān taʿbān","kaanaw ta'baan"]]) assert.equal(j(tr,t),"wrong",t);
  for(const t of ["as-salaam alaykum","salam alaikum","assalam alaikum","as-salaamu 'alaykum"]) assert.notEqual(j("as-salāmu ʿalaykum",t),"wrong",t);
  for(const [tr,t] of [["ma kint adri","ma kent adri"],["miftāḥ is-sayyāra","miftaah il-sayyaara"]]) assert.notEqual(j(tr,t),"wrong",t);
});
test("typed answers: the usual spellings of 'the' before s, n, sh are right, and ḍ and ẓ are written by ear either way in Arabic",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), j=(tr,t)=>{ const it=all.find(x=>x.tr.startsWith(tr)); assert.ok(it,tr); return L.judgeRecall(t,it,all.filter(x=>x.u===it.u),all); };
  for(const [tr,t] of [["wa ʿalaykum is-salām","wa alaikum assalam"],["wa ʿalaykum is-salām","wa alaikum as-salam"],["ṣabāḥ in-nūr","sabah annur"],["ṣabāḥ in-nūr","sabah an-noor"]]) assert.equal(j(tr,t),"right",t);
  assert.notEqual(j("wa ʿalaykum is-salām","walaikum assalam"),"wrong"); const go=all.find(x=>x.ar==="تفضل"); assert.ok(go); assert.equal(L.judgeRecall("تفظل",go,[go],all),"close");
  const clash=[]; for(const u of D.COURSE) for(const a of u.items) for(const b of u.items) if(a!==b&&L.meaning(a[2])!==L.meaning(b[2])&&L.soundKey(a[1])===L.soundKey(b[1])) clash.push(u.id+" "+a[1]+" / "+b[1]); assert.ok(clash.length<=16,clash.join("; "));
});
test("build the sentence: the other word order the course uses for the same thing is right too, and only that",()=>{
  const ok=(g,t)=>L.sameOrder(g.split(" "),t.split(" "));
  for(const [g,t] of [["أنا خالد من وين انت","أنا خالد انت من وين"],["الحمد لله بخير","بخير الحمد لله"],["كلامك صح خلاص","صح كلامك خلاص"],["انت من وين","انت من وين"]]) assert.ok(ok(g,t),g);
  for(const [g,t] of [["خالد أنا انت من وين","أنا خالد انت من وين"],["وين من انت","انت من وين"],["الحمد لله","بخير الحمد لله"],["كلامك خلاص صح","صح كلامك خلاص"],["انت من وين زين","انت من وين"]]) assert.ok(!ok(g,t),g);
  assert.match(html,/const ok=sameOrder\(got\.map\(b=>b\.dataset\.w\),target\); got\.forEach\(\(b,i\)=>b\.classList\.add\(ok\|\|/,"every tile of an accepted order is marked right");
});
test("a taught phrase that says everything the question asks isn't counted as a miss, one that says only part of it is",()=>{
  assert.ok(L.coversSense("better","better, nicer")); assert.ok(L.coversSense("OK","OK, all right")); assert.ok(!L.coversSense("better, nicer","better")); assert.ok(!L.coversSense("try! (to a man)","try! (to a woman)")); assert.ok(!L.coversSense("","x"));
  for(const [en,hint] of [["better, nicer",true],["bigger",false]]){ const sc=loadScreens({harakat:"never"}), {env}=sc, a={id:"u5.0",unit:"u5",stage:1,ar:"أحسن",tr:"aḥsan",en:"better"}, b={id:"u5.1",unit:"u5",stage:1,ar:"أزين",tr:"azyan",en}; sc.items["u5.0"]=a; sc.items["u5.1"]=b; let done=null;
    const box=env.typeAnswer(a,[a,b],r=>{ done=r; }), inp=walk(box).find(n=>n.tag==="input"); inp.value="azyan"; box.onsubmit({preventDefault(){}}); assert.equal(/That's right too/.test(txt(box)),hint); assert.equal(done,hint?null:"wrong"); }
});
test("another gender, a reply or a different use of a word is never called right too",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(r=>r[2]));
  for(const [a,b] of [["good morning (the reply)","good morning"],["good morning","good morning (the reply)"],["that, that one (feminine)","that, that one (masculine)"],["(she / it) was","was; (he / it) was"],["(she) says hi to you","(he) says hi to you"],["big (with a feminine noun)","big"],
    ["two (o'clock); two (counting feminine things)","two (٢)"],["before (before a verb)","before"],["company","could you raise the salary a little? (to a group, a company)"],["really?","very, really, a lot (Kuwait)"],["what?","the thing that, what"],["no","no, it's not OK; that won't do"],["now","now, then, come on (adds push)"],["he","because it / he …"],["building","the building"],["month","a month, per month"],["please","in Arabic, please"],["thank you (reply to nawwart; lit. the light is yours) (to a man)","thank you, you've been very kind (to a man)"],["right (the direction)","properly, right; straight"],["excuse me (UAE) (to a woman)","excuse me (to a man)"],["excuse me (to a woman, UAE)","excuse me"]]) assert.ok(!L.coversSense(a,b),a+" / "+b);
  for(const [a,b] of [["now","now (Kuwait)"],["how are you? (to a man)","how are you? (Saudi) (to a man)"],["gladly, with pleasure (lit. from my eyes)","with pleasure, gladly (lit. on this nose)"],["yes","yes (Kuwait)"],["what's going on?","what's going on? (Kuwait)"],["no problem","no problem, that's fine"],["sorry (said by a man)","sorry / never mind"]]) assert.ok(L.coversSense(a,b),a+" / "+b);
  assert.ok(!L.coversSense("sorry (said by a man)","sorry (said by a woman)")); assert.ok(!L.coversSense("reply to welcome (to a woman)","reply to welcome"));
  const sorry=[["آسف","āsif","sorry (said by a man)"],["معليش","maʿlēsh","sorry / never mind"],["آسفة","āsfa","sorry (said by a woman)"],["لازم","lāzim","must"],["زين","zēn","good"],["هلا","hala","hi"]].map(([ar,tr,en],i)=>({id:"u."+i,ar,tr,en})); for(let i=0;i<30;i++) assert.ok(!L.phraseOptions(sorry[0],sorry).some(x=>x.tr==="maʿlēsh"),"two right answers");
  // over the whole course: the two never name a different person or gender
  const who=s=>[/\bfeminine|\(f\.\)|\(she\b/.test(s),/\bmasculine|\(m\.\)|\(he\b/.test(s),/\(the reply\)/.test(s)].join();
  for(const a of new Set(all)) if(/feminine|masculine|\(she\b|\(he\b|the reply\)|\([fm]\.\)/.test(a)) for(const b of new Set(all)) if(a!==b&&L.coversSense(a,b)){ assert.equal(who(a),who(b),a+" / "+b); }
});
test("lesson check: another phrase of the same lesson that says it too gets the reminder, before either is a card",()=>{
  const sc=loadScreens({harakat:"never"}), a={ar:"أحسن",tr:"aḥsan",en:"better"}, b={ar:"أزين",tr:"azyan",en:"better, nicer"}; let done=null; // a lesson's own rows carry no id
  Object.assign(sc.items,{"u5.0":{...a,id:"u5.0",unit:"u5",stage:1},"u5.1":{...b,id:"u5.1",unit:"u5",stage:1}});
  for(const [rows,hint] of [[[a,b],true],[[a],false]]){ done=null; const box=sc.env.typeAnswer(a,rows,r=>{ done=r; }), inp=walk(box).find(n=>n.tag==="input"); inp.value="azyan"; box.onsubmit({preventDefault(){}}); assert.equal(/That's right too/.test(txt(box)),hint); assert.equal(done,hint?null:"wrong"); }
});
test("typed answers: wa for and, a doubled letter after a first a, and a different taught word in place of a one-word phrase",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map((r,i)=>({id:u.id+"."+i,ar:r[0],tr:r[1],en:r[2],note:r[4]||""}))), J=(tr,s)=>{ const it=all.find(x=>x.tr.replace(/[?!]/g,"")===tr); assert.ok(it,tr); return L.judgeRecall(s,it,[it],all); };
  for(const [tr,s] of [["minnah w minkum","minna wa minkum"],["thalāth w nuṣṣ","thalaath wa nuss"],["āsif","assif"],["ana basūg","anna basoog"],["atʿallam","attallam"]]) if(all.some(x=>x.tr.replace(/[?!]/g,"")===tr)) assert.equal(J(tr,s),"right",s);
  assert.ok(all.some(x=>x.tr==="atʿallam"));
  for(const [tr,s] of [["atʿallam","atkallam"],["il-gamīṣ","il-khamees"],["il-jāmʿa","il-jum'a"],["maḥallāt","mahattaat"],["iṭ-ṭayyāra","as-sayyara"]]) assert.equal(J(tr,s),"wrong",s);
  for(const x of all) for(const f of x.tr.split("/")) if(f.trim()) assert.equal(L.judgeRecall(f.replace(/(^|\s)w (?=\S)/g,"$1wa "),x,[x],all),"right",f);
});
test("typed answers: another person, tense or word is wrong however the words are spaced, and odd spacing alone never is",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map((r,i)=>({id:u.id+"."+i,u:u.id,ar:r[0],tr:r[1],en:r[2],note:r[4]||""}))), J=(en,s)=>{ const it=all.find(x=>x.en===en); assert.ok(it,en); return L.judgeRecall(s,it,all.filter(x=>x.u===it.u),all); };
  const say=s=>s.normalize("NFD").replace(/\p{M}/gu,"").replace(/[ʿʼʾ]/g,"");
  for(const [part,...bad] of [["seen him today","ma shiftak il-yohm","mashiftak il-yohm","mashiftak il yohm","ماشفتك اليوم"],["know how it happened","ma tadri shlohn saarat","matadri shlohn saarat","ماتدري شلون صارت"],["they changed the date","ghayyarna il-maw'id","ghayyarna il maw'id","غيرنا الموعد"],["I nearly died of fright","kaan bamoot min il-khohf","kaan bamoot min il khohf"]]){
    const it=all.find(x=>x.en.includes(part)); assert.ok(it,part); for(const s of bad) assert.equal(J(it.en,s),"wrong",s); }
  let n=0; for(const x of all){ const f=x.tr.split("/")[0].trim(), mates=all.filter(y=>y.u===x.u); if(!/[\s-]/.test(f)||/…/.test(f)) continue; n++;
    for(const s of [say(f).replace(/(^|\s)(ma|la) (?=[a-z])/g,"$1$2"),say(f).replace(/(^|\s)(i(?:l|s|t|d|r|z|n|sh|th|dh))-/g,"$1$2 "),say(f).replace(/-/g," ")]) if(L.judgeRecall(s,x,[x],all)==="wrong"){ const usual=L.judgeRecall(say(f),x,[x],all); assert.equal(usual,"wrong",f+" <- "+s); } }
  assert.ok(n>1500);
  const it=all.find(x=>x.tr==="mā shāʼ allāh"); assert.notEqual(L.judgeRecall("maashaa'allaah",it,[it],all),"wrong");
});
test("a note shortened for the question never leaves a scrap that means nothing alone",()=>{
  for(const [note,left] of [["one word; with ma and a verb say aḥad: ma shift aḥad = I didn't see anybody",""],["the default is il-ḥīn (الحين); both are fine",""],["as if she: chinnha; some say kinnah",""],["to a woman: kansalti; from English 'cancel'",""],["a woman says the same; you hope: titmanna","a woman says the same"]]) assert.equal(L.askNote({ar:"كلمة",tr:"kilma",en:"word",note}),left,note);
});
test("the voice notice is drawn again when the pronunciation lines are shown or hidden",()=>{
  const sc=loadScreens(), me=uiEl("div"), drawn=[]; me.id="me"; sc.env.rootEl=me; sc.env.voiceNote=x=>drawn.push(x); sc.env.curNote="no voice"; sc.env.renderMe();
  for(const v of ["never","tap"]){ const s=byId(me,"set-translit"); s.value=v; s.onchange(); } assert.deepEqual(drawn,["no voice","no voice"]);
});
test("the AI story: still there after a look at another tab, one being written too, and gone after a start over",async()=>{
  const sc=loadScreens({stage:3}), sec=talkOf(sc); vm.runInContext('Math.random=()=>0.9; talkMode="story"',sc.env); let give; sc.env.SAMPLE={json:()=>new Promise(r=>{ give=r; })};
  sc.env.renderTalk(); press(byText(sec,"Write me a story")); sc.env.renderTalk();
  give({title:"The market",lines:[{ar:"هلا",tr:"hala",en:"hi"}],question:{q:"Who?",options:["a","b","c"],answer:"a"},new_words:[{ar:"سوق",tr:"sūg",en:"market"}]}); await tick();
  assert.ok(texts(sec).includes("The market")); sc.env.renderTalk(); assert.ok(texts(sec).includes("The market")); assert.equal(texts(sec).filter(x=>x==="The market").length,1);
  // a changed pronunciation setting shows in the story that is kept, with the answer given and the word added still there
  let acts=0; sc.env.logActivity=()=>{ acts++; }; const line=()=>walk(sec).some(n=>txt(n)==="hala"); assert.ok(line()); press(byText(sec,"b")); assert.ok(texts(sec).includes("Answer: a")); press(byText(sec,"+ سوق (market)")); assert.ok(!byText(sec,"Another story").disabled);
  sc.t.S().settings.translit="never"; sc.env.renderTalk(); assert.ok(!line()); assert.ok(texts(sec).includes("Answer: a")&&texts(sec).includes("Added")); assert.equal(texts(sec).filter(x=>x==="The market").length,1);
  sc.t.S().settings.translit="always"; sc.env.renderTalk(); assert.ok(line()); press(byText(sec,"a")); assert.equal(acts,1,"counted once"); assert.ok(texts(sec).includes("Answer: a"));
  sc.env.resetTalk(); vm.runInContext('talkMode="story"',sc.env); sc.env.renderTalk(); assert.ok(!texts(sec).includes("The market")); assert.ok(byText(sec,"Write me a story"));
});
test("a different word that sounds alike when چ is typed for ك is still found, and very long typing stays quick",()=>{
  assert.ok(L.soundsLike("شلونچ")({ar:"شلونك",tr:"shlōnak"})); const long="shlonak ".repeat(5e4), t0=Date.now(); L.soundsLike(long); L.judgeRecall(long.slice(0,200),{ar:"شلونك",tr:"shlōnak",en:"hi"},[]); assert.ok(Date.now()-t0<1500);
});
test("one lesson and one card are said in the singular",()=>{
  assert.match(html,/S\.newToday===1\?"new lesson":"new lessons"/); assert.match(html,/reviewsOn\(S,today\(\)\)===1\?"card reviewed":"cards reviewed"/); assert.match(html,/\$\{n\} card\$\{n===1\?"":"s"\}, /);
});
test("typed answers: a wrong one is compared in full only with phrases that sound like it, however long the course",()=>{
  const sc=loadScreens({harakat:"never"}), {env,t}=sc, S=t.S(); let calls=0; D.COURSE.slice(0,60).forEach(u=>u.items.forEach(([ar,tr,en,,note],i)=>{ const id=u.id+"."+i; sc.items[id]={id,unit:u.id,stage:u.stage,ar,tr,en,note}; S.cards[id]=sc.card(-1,5,5); }));
  const real=env.judgeRecall; env.judgeRecall=(...a)=>{ calls++; return real(...a); }; const it=sc.items["u1.0"];
  const said=env.verdict("wrong",sc.items["u2.1"].tr,it).map(txt).join(" "); assert.match(said,/which means “/); assert.ok(calls<10,"judged "+calls); calls=0;
  assert.doesNotMatch(env.verdict("wrong","ma adri shay wallah",it).map(txt).join(" "),/which means/); assert.ok(calls<10,"judged "+calls); calls=0;
  const box=env.typeAnswer(it,[it],()=>{}), inp=walk(box).find(n=>n.tag==="input"); inp.value="ma adri shay wallah"; box.onsubmit({preventDefault(){}}); assert.ok(calls<10,"judged "+calls);
  for(const x of D.COURSE.flatMap(u=>u.items)){ const o={ar:x[0],tr:x[1]}; for(const f of [x[0],x[1]]) assert.ok(L.soundsLike(f.split("/")[0])(o),f); }
});
test("typed answers: k for kh and an unheard y are slips, not another person",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), j=(id,t)=>{ const it=all.find(x=>x.id===id); return L.judgeRecall(t,it,all.filter(x=>x.u===it.u),all); };
  const kitchen=all.find(x=>x.tr==="il-maṭbakh"), stir=all.find(x=>/(^|\s)biyifham/.test(x.tr)); assert.ok(kitchen&&stir);
  assert.notEqual(j(kitchen.id,"il-matbak"),"wrong"); assert.notEqual(j("s3u064.4","titbak kil yoom"),"wrong"); assert.notEqual(j(stir.id,stir.tr.replace("biyifham","beefham")),"wrong");
  assert.equal(j("s1u053.2","وين بيروحون؟"),"wrong"); assert.equal(j("s3u010.3","kan baruh"),"wrong");
});
test("where the app points to the pronunciation lines while they're hidden, it says how to show them",()=>{
  const hid=/They're hidden at the moment: to see them, set “Pronunciation lines” to “Show on tap” in Progress/;
  for(const [translit,hidden] of [["never",true],["tap",false],["always",false]]) for(const o of [{engine:false},{voices:[{lang:"en-GB"}]}]) assert.equal(hid.test(txt(loadSpeech({...o,translit}).note)),hidden,translit);
  assert.match(html,/the pronunciation line shows what Gulf speakers say\."\)\+trHidden\(\)/);
});
test("new sentences: every meaning on offer is the whole sentence, also after 'He said:'",()=>{
  const parts=courseItems.flatMap(u=>L.unitWords(u).parts), says=parts.filter(p=>/: /.test(p.en)); assert.ok(says.length>5,String(says.length));
  for(const s of says.slice(0,25)){ const sc=loadScreens({harakat:"never"}), opts=L.sentenceOptions(s,parts), box=sc.env.pickMeaning(s,opts,()=>{}), shown=walk(box).filter(n=>n.tag==="button").map(b=>txt(b)); for(const o of opts) assert.ok(shown.includes(o.en)||shown.some(x=>L.meaning(x)===L.meaning(o.en)),o.en+" | "+shown.join(" | ")); }
});
test("review: cards that come back at different times aren't all promised for the first one's",()=>{
  for(const [mins,want] of [[[1,9],/2 cards come back soon, the first in 1 min/],[[9.2,9.1],/2 cards come back in 9 min/]]){ const sc=loadScreens({harakat:"never"}), {env,t}=sc; env.sched=(c,g,n)=>L.schedule(c,g,n,0.9); const S=t.S(); S.cards={"u1.1":Object.assign(sc.card(0,0,0),{t:Date.now()-6e5,d:Date.now()-1000})};
    mins.forEach((m,i)=>{ sc.items["w."+i]={id:"w."+i,unit:"u1",stage:1,ar:"كلمة",tr:"kilma",en:"word "+i}; S.cards["w."+i]=Object.assign(sc.card(0,0,0),{d:Date.now()+m*60000,t:Date.now()-1000}); });
    env.startReview(null); const b=()=>sc.spy.view.body; press(byText(b(),"Show answer")); press(walk(b()).find(n=>String(n.attrs["data-g"])==="3")); assert.match(texts(b()).join(" "),want); }
});
test("start over says it erases all progress, and mentions kept lessons only when some were written for the learner",()=>{
  for(const [gen,kept] of [[[],false],[[{id:"g1"}],true]]){ const sc=loadScreens(), {env,t}=sc, root=uiEl("section"); env.$=q=>q==="#me"?root:(walk(root).find(n=>n.id===q.slice(1))||uiEl("span")); t.S().gen=gen; env.renderMe(); assert.match(txt(root),/Start over, on every device: this erases all your progress/); assert.equal(/lessons written for you are kept/.test(txt(root)),kept); }
  assert.doesNotMatch(html,/textContent:"Shadow"|tog\("Shadow"/);
});
test("typed answers: wa written onto the next word, the person of a past verb inside a phrase, and spellings the notes teach",()=>{
  const items=D.COURSE.flatMap(u=>u.items.map((r,i)=>({id:u.id+"."+i,ar:r[0],tr:r[1],en:r[2],note:r[4],unit:u.id}))).filter(x=>!/[\/…]/.test(x.tr+x.ar)), by={}; for(const x of items) (by[x.unit]=by[x.unit]||[]).push(x);
  const judge=(it,t)=>L.judgeRecall(t,it,by[it.unit],items), all=(re,key,to,check,most=0,skip=()=>false)=>{ let n=0, off=0; for(const it of items) it[key].split(" ").forEach((w,i,A)=>{ if(!re.test(w)||skip(it)) return; n++; if(!check(judge(it,A.map((y,j)=>j===i?w.replace(re,to):y).join(" ")))) off++; }); assert.ok(n>3,String(re)); assert.ok(off<=most,`${re} → ${to}: ${off} of ${n}`); };
  for(const v of ["wa","wi"]){ const w=items.filter(x=>/(^| )w /.test(x.tr)); assert.ok(w.length>20); assert.ok(w.filter(x=>judge(x,x.tr.replace(/(^| )w /g,"$1"+v))==="wrong").length<=2,v); }
  const wrong=r=>r==="wrong", right=r=>r==="right";
  for(const e of ["ti","tu","tee","ty","too","to"]) all(/(?<=[^aeiouāēīōū])t$/,"tr",e,wrong);
  all(/(?<=[^ابو])يت$/,"ar","ت",wrong,0,it=>!/ēt/.test(it.tr));
  all(/^جان$/,"ar","چان",right); all(/وا$/,"ar","و",right); all(/وا$/,"ar","نا",wrong); all(/^ياي/,"ar","جاي",right); all(/^برا$/,"ar","برع",right);
  all(/^جان$/,"ar","كان",wrong,1);
  // a letter missed in a word with "the" is a slip, not somebody else's verb; "and coming" isn't "with me"
  const at=id=>items.find(x=>x.id===id); let house=0; for(const it of items) if(/(^| )[وبف]?ال\S*يت( |$)/.test(it.ar)&&it.ar.length>9){ house++; assert.notEqual(judge(it,it.ar.replace(/(ال\S*)يت(?= |$)/,"$1ت")),"wrong",it.ar); } assert.ok(house>3);
  assert.notEqual(judge(at("s3u006.6"),at("s3u006.6").ar.replace("وياي","وجاي")),"right");
});
test("backup: a role-play or reading record that isn't a day is dropped, so Today still opens",()=>{
  const c=L.cleanSaved({cards:{},rp:{u1:5,u2:"2026-11-10",u3:{}},read:{a:7,b:"2026-11-10"}},now,"2026-11-14"); assert.equal(JSON.stringify([c.rp,c.read]),'[{"u2":"2026-11-10"},{"b":"2026-11-10"}]');
});
test("merge: the same card graded on two devices in the same minute comes out the same whichever copy is first",()=>{
  const x=grown(100,5), y=[...x]; y[0]=9; const n=Date.now(), a={cards:{"u1.0":x},updatedAt:n}, b={cards:{"u1.0":y},updatedAt:n-5};
  assert.equal(JSON.stringify(L.mergeProgress(a,b,n).cards),JSON.stringify(L.mergeProgress(b,a,n).cards));
});
test("account sync: a save cut off after its card group but before the main document is repaired when the app is opened again",async()=>{
  const db=fakeDb(), P="data/users/u1/progress"; let cut=false; // the app is closed: the main write never lands
  const wire={...db,doc:p=>{ const d=db.doc(p); return {...d,set:v=>cut&&p===P?new Promise(()=>{}):d.set(v)}; }};
  const open=async p=>{ const t=loadUi({boot:true,built:true,claude:claudeWith(wire),saved:p?{[KEY]:JSON.stringify(p)}:{}}); await settle(); return t; };
  const ph=await open(usedDev()); await ph.pushRemote(); await settle(); const lp=await open(null); await lp.pushRemote(); await settle(); await ph.pushRemote(); await settle();
  const s=copy(ph); s.cards["u1.5"]=grown(1,9); s.updatedAt=Date.now(); ph.setS(s); ph.save(); cut=true; ph.pushRemote(); await settle(); cut=false; assert.ok(db.m.get("data/users/u1/cards_s1").cards["u1.5"],"the group did land");
  const again=await open(copy(ph)); for(let i=0;i<2;i++){ await again.pushRemote(); await settle(); await lp.pushRemote(); await settle(); }
  assert.ok(again.serialize().cards["u1.5"]); assert.ok(lp.serialize().cards["u1.5"],"the other device gets the card"); assert.ok((await open(null)).serialize().cards["u1.5"]);
});
test("review: hiding the only phrase that was due doesn't say to learn a first lesson",()=>{
  const sc=loadScreens({stage:1}), body=reviewOf(sc,"u1.1",sc.card(-1,3,6)); press(byText(body,"Hide it from reviews"));
  assert.match(txt(sc.spy.view.body),/No other phrase is due right now/); assert.doesNotMatch(txt(sc.spy.view.body),/Learn a lesson/);
});
test("typed answers: 'you know' for 'I know' after a word ending in t is another person, and a Kuwaiti 'not' isn't offered as another way to say it",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), of=id=>all.find(x=>x.id===id), j=(id,t)=>L.judgeRecall(t,of(id),all.filter(x=>x.u===of(id).u),all);
  for(const [id,t] of [["s2u077.3","ma kint tadri"],["s3u110.2","ma kint ta3arf ahad"],["s2u027.4","mu awwal marra"],["s2u083.4","mu ghasb"]]) assert.equal(j(id,t),"wrong",t);
  for(const [id,t] of [["s2u077.3","ma kint adri"],["s2u077.3","ma kintadri"],["s2u077.3","ma kint a-dri"],["s3u110.2","ma kint a3arf ahad"],["s2u027.4","awwal marra"]]) assert.equal(j(id,t),"right",t);
  for(const [id,t] of [["s2u027.4","mu awwal marra"],["s2u083.4","mu ghasb"]]) assert.equal(L.alsoSaid(t,of(id)),false,t);
});
test("hands-free drill: it says what this device will really do, whichever voice is missing",()=>{
  for(const [en,ar,want,not] of [[true,true,/You'll hear the English, then a pause.*before it plays/,/no (English|Arabic) voice/],[false,true,/no English voice.*read the English.*before it plays/,/You'll hear|no Arabic voice/],
    [true,false,/You'll hear the English.*before it appears.*no Arabic voice/,/it plays|no English voice/],[false,false,/no English voice.*before it appears.*no Arabic voice/,/You'll hear|it plays/]]){
    const sc=loadScreens({stage:1}); vm.runInContext(`enVoice=${en?"{}":"null"}`,sc.env); sc.env.canHear=()=>ar; sc.t.S().cards["u1.1"]=sc.card(-1,3,6); sc.env.audioDrill();
    const s=txt(sc.spy.view.body); assert.match(s,want); assert.doesNotMatch(s,not);
  }
});
test("Progress lists every tricky card, since each one's review card points there",()=>{
  const sc=loadScreens({stage:1}); sc.env.SAMPLE={json(){}}; const cards={};
  for(let i=0;i<13;i++){ sc.items["u9."+i]=Object.assign({},sc.items["u1.1"],{id:"u9."+i,en:"phrase "+i}); cards["u9."+i]=Object.assign(sc.card(0,3,6),{l:4+i}); }
  sc.t.S().cards=cards; const sec=uiEl("section"); sc.env.$=()=>sec; sc.env.renderMe(); assert.equal(walk(sec).filter(n=>n.tag==="button"&&txt(n)==="Help me remember").length,13);
});
test("Talk: a word already added still says so after a look at another tab",async()=>{
  const sc=loadScreens(), sec=talkOf(sc), word={ar:"قطوة",tr:"gaṭwa",en:"cat"};
  sc.env.SAMPLE={json:async p=>/Give an English/.test(p)?{english:"I want water",hint:"abi"}:/conversation partner/.test(p)?{arabic:"وين القطوة؟",translit:"wēn il-gaṭwa?",english:"Where's the cat?",new_words:[word]}:{verdict:"correct",best:{ar:"أبي ماي",tr:"abi māy"},explanation:"good"}};
  sc.env.renderTalk(); await talkSend(sec,"hala"); await tick(); const b=()=>walk(sec).find(n=>n.tag==="button"&&/قطوة/.test(txt(n))&&/^(\+|Added)/.test(txt(n)));
  assert.ok(!b().disabled); press(b()); sc.env.renderTalk(); assert.ok(b().disabled); assert.match(txt(b()),/^Added/); assert.equal(sc.t.S().custom.length,1);
});
test("typed answers: he for I, our for his and I for we are never a slip, however they are spelled",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), of=x=>all.find(y=>y.id===x||y.tr.replace(/[.!?]$/,"")===x), j=(x,t)=>{ const it=of(x); assert.ok(it,x); return L.judgeRecall(t,it,all.filter(y=>y.u===it.u),all); };
  const line=all.find(x=>x.tr.startsWith("tilifōnah mash")).id, eat=all.find(x=>x.tr.startsWith("baʿdēn nākil")).id, young=all.find(x=>x.tr.startsWith("kinna sh")).id, go=all.find(x=>x.tr.startsWith("ma barūḥ")).id;
  for(const [x,t] of [[go,"ma biyiruh"],[go,"ma biyirooh"],[go,"ma biyrooh"],[line,"tilifonna mashghul"],[eat,"baden akil"],["ma bansa","ma btansa"],["ma bansa","ma bnansa"],["ʿashān nilḥag","ashan alhag"],["shu lōnah","shu lonna"],["sharikatkum maʿrūfa","sharikathum marufa"],["yimkin ykūn","yimkin nikun"]]) assert.equal(j(x,t),"wrong",t);
  for(const [x,t] of [[go,"ma barooh"],[line,"tilifonah mashghul"],[eat,"baden nakil"],[eat,"badenakil"],[young,"kinna shabab"],["ma bansa","ma bansa"],["ʿashān nilḥag","ashan nilhag"],["ʿashān nilḥag","ashan ilhag"],["shu lōnah","shu lonah"],["yimkin ykūn","yimkin ykun"],["sharikatkum maʿrūfa","sharikatkum marufa"]]) assert.equal(j(x,t),"right",t);
  assert.equal(j(young,"kinah shabab"),"close"); assert.equal(j("yimkin ykūn","yimkin yikun"),"close"); assert.equal(L.alsoSaid("shirēt-ha",of("s3u016.3")),false);
});
test("the AI story: a word deleted from the cards can be added again, and adding one leaves an opened line open",async()=>{
  const sc=loadScreens({stage:2}), sec=talkOf(sc); vm.runInContext('talkMode="story"',sc.env); const b=()=>walk(sec).find(n=>n.tag==="button"&&/^(\+ قطوة|Added)/.test(txt(n))), line=()=>walk(sec).find(n=>n.className==="en"&&/A cat/.test(txt(n)));
  sc.env.SAMPLE={json:async()=>({title:"Cat",lines:[{ar:"قطوة",tr:"gaṭwa",en:"A cat."}],new_words:[{ar:"قطوة",tr:"gaṭwa",en:"cat"}]})};
  sc.env.renderTalk(); press(byText(sec,"Write me a story")); await tick(); press(byText(sec,"English")); press(b()); sc.env.renderTalk(); assert.ok(b().disabled); assert.equal(line().hidden,false);
  sc.env.deleteCustom?.(sc.t.S().custom[0].id); sc.t.S().custom=[]; sc.env.renderTalk(); assert.ok(!b().disabled); assert.match(txt(b()),/^\+/);
});
test("a full browser: Progress says it isn't saved instead of naming where",()=>{
  const t=loadUi(), {env}=t, set=env.localStorage.setItem; assert.equal(vm.runInContext("savedMsg()",env),"This browser only");
  env.rootEl=fakeEl("div"); const line=fakeEl("b"); line.id="saved-line"; env.rootEl.append(line); env.localStorage.setItem=()=>{ throw new Error("full"); }; vm.runInContext("persistLocal()",env); assert.match(vm.runInContext("savedMsg()",env),/^Not saved/);  assert.match(line.textContent,/^Not saved/);
  env.localStorage.setItem=set; vm.runInContext("persistLocal()",env); assert.equal(vm.runInContext("savedMsg()",env),"This browser only");
});
test("typed answers: a woman's command with its i kept, and he for they in the past, are other people",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), j=(id,t)=>{ const it=all.find(y=>y.id===id); return L.judgeRecall(t,it,all.filter(y=>y.u===it.u),all); };
  for(const [id,t] of [["s1u020.8","sallimi aleh"],["s1u020.8","sallmi aleh"],["s2u030.5","sallimi aleha"],["s3u032.2","dawwiri aleh"],["u15.2","waggifi hni"],["s4u059.2","sajjal hadaf"],["s3u052.3","ghayyar il-maw3id"],["s4u053.0","dakhalaw 3alay"],["s4u046.3","ismahi-li bas"],["s4u046.3","ismahi li bas"],["s4u083.3","dhakkartini b-salftak"]]) assert.equal(j(id,t),"wrong",t);
  for(const [id,t] of [["s1u020.8","sallim aleh"],["s2u030.5","sallim aleha"],["s3u032.2","dawwir aleh"],["u15.2","waggif hni"],["s4u059.2","sajjalaw hadaf"],["s4u059.2","sajalaw hadaf"],["s3u052.3","ghayyaraw il-maw3id"],["s4u053.0","dakhal 3alay"],["s4u046.3","ismah-li bas"],["s4u083.3","dhakkartni b-salftak"]]) assert.equal(j(id,t),"right",t);
});
test("dialogue lines and added words join from the start of the next review day, not a day later to the minute",()=>{
  const sc=loadScreens({stage:1}); sc.t.S().cards={}; const due=h=>{ const now=new Date(2026,11,10,h,30).getTime(), next=new Date(2026,11,h<4?10:11,4).getTime(); vm.runInContext(`Date.now=()=>${now}`,sc.env); return next; };
  let n=due(21); vm.runInContext('addSentenceCards("u1",6)',sc.env); const c=sc.t.S().cards["u1.s0"]; assert.ok(c); assert.equal(c.d,n);
  n=due(2); sc.env.addCustom({ar:"قطوة",tr:"gaṭwa",en:"cat"}); const w=sc.t.S().custom[0].id; assert.equal(sc.t.S().cards[w].d,n);
});
test("Make a sentence: an answer that comes back as plain text or without its Arabic never becomes a card reading 'undefined'",async()=>{
  for(const [best,ar] of [["أبي ماي","أبي ماي"],[{ar:"أبي ماي",tr:"abi māy"},"أبي ماي"],[{},null],["",null],[7,null],[{ar:5},null]]){
    const sc=loadScreens(), sec=talkOf(sc); let n=0; sc.env.SAMPLE={json:async()=>n++?{verdict:"correct",best,explanation:"good"}:{english:"I want water",hint:"abi"}};
    sc.env.renderPractice(sec); await tick(); byId(sec,"practice-input").value="abi may"; press(byText(sec,"Check")); await tick(); assert.match(txt(sec),/Correct/); assert.doesNotMatch(txt(sec),/undefined/);
    const b=byText(sec,"+ Add to my cards"); assert.equal(!!b,!!ar,JSON.stringify(best)); if(b){ press(b); assert.equal(sc.t.S().custom[0].ar,ar); }
  }
});
test("Progress left open: the saved line follows GitHub sync, like the line in the sync section",()=>{
  const t=loadUi({pwa:true,fetch:()=>new Promise(()=>{}),saved:{[KEY+"-gh"]:CFG}}), {env}=t; env.rootEl=fakeEl("div"); const a=fakeEl("b"), b=fakeEl("p"); a.id="saved-line"; b.id="gh-line"; env.rootEl.append(a,b);
  for(const st of ['{last:Date.now(),waiting:false,problem:""}','{last:Date.now()-9e6,waiting:true,problem:""}','{last:5,waiting:false,problem:"server"}']){ vm.runInContext(`ghSt=${st}; ghNote()`,env); assert.ok(a.textContent); assert.equal(a.textContent,b.textContent); }
});
test("typed answers: a last hamza left off in Arabic letters is right, and 'he plays' for 'I play' is wrong",()=>{
  const all=D.COURSE.flatMap(u=>u.items.map(([ar,tr,en,,note],i)=>({id:u.id+"."+i,u:u.id,ar,tr,en,note}))), j=(id,t)=>{ const it=all.find(y=>y.id===id); return L.judgeRecall(t,it,all.filter(y=>y.u===it.u),all); };
  for(const [id,t] of [["u10.5","ان شا الله"],["u10.5","إن شاء الله"],["u11.1","مسا الخير"],["s1u045.8","يوم الثلاثا"],["s3u098.1","w ana al3ab koora"],["s3u098.1","w ana alab kura"]]) assert.equal(j(id,t),"right",t);
  for(const t of ["w ana yil3ab koora","w ana til3ab koora"]) assert.equal(j("s3u098.1",t),"wrong",t); assert.notEqual(L.normalizeArabic("غدا"),L.normalizeArabic("غداء"),"only marking overlooks it");
});
