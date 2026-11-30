// node tools/test-student.js — student sign-in + round scoring against the mock backend (real Code.gs in a vm)
const { chromium } = require('playwright'); const {spawn}=require('child_process'); const path=require('path'); const fs=require('fs');
const PORT=8796, BASE='http://127.0.0.1:'+PORT, SH=path.join(__dirname,'..','shots-student'); fs.mkdirSync(SH,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails++; };
const post=b=>fetch(BASE+'/exec',{method:'POST',body:JSON.stringify(b)}).then(r=>r.json()); const get=()=>fetch(BASE+'/exec').then(r=>r.json());
(async()=>{
  const srv=spawn('node',[path.join(__dirname,'mock.js'),PORT],{stdio:['ignore','pipe','inherit']}); await new Promise(r=>srv.stdout.once('data',r));
  const br=await chromium.launch(); const errs=[];
  async function mk(w,h){ const ctx=await br.newContext({viewport:{width:w,height:h}});
    await ctx.route('**/config.js*',route=>route.fulfill({contentType:'text/javascript',body:'window.API_URL="'+BASE+'/exec";'}));
    const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); return p; }
  await post({action:'register',name:'3/1 Mint'});
  const p=await mk(390,800); await p.goto(BASE+'/'); await p.waitForSelector('#selName option[value="__new"]',{state:'attached'});
  const opts=await p.$$eval('#selName option',o=>o.map(x=>x.textContent)); ok(opts.includes('3/1 Mint'),'registered name in the list');
  await p.screenshot({path:SH+'/signin.png'});
  await p.click('#joinBtn'); ok((await p.textContent('#jerr')).includes('Choose'),'join needs a name');
  await p.selectOption('#selName','__new'); await p.fill('#newName','3/4 Ploy'); await p.click('#joinBtn'); await sleep(600);
  ok((await get()).names.includes('3/4 Ploy'),'new name registered');
  await p.goto(BASE+'/#detective'); await sleep(500);
  ok(await p.isVisible('#gate'),'quiz locked before the round'); await p.screenshot({path:SH+'/waiting.png'});
  ok(!(await p.isVisible('.qcard .opt')) || await p.isVisible('#gate'),'gate covers questions');
  await post({action:'start',pin:'guides2026',minutes:2}); await sleep(4800);
  ok(!(await p.isVisible('#gate')),'gate opens when the round starts');
  // answer: right first try on 3 questions, wrong-then-right on 1
  const ans=await p.evaluate(()=>MODS.detective.items.map(it=>it.o[it.a]));
  for(let i=0;i<4;i++){
    if(i===3){ const wrong=await p.$$eval('.qcard .opt',(b,k)=>b.findIndex(x=>!x.textContent.includes(k)),ans[i]); await (await p.$$('.qcard .opt'))[wrong].click(); await sleep(150); }
    const idx=await p.$$eval('.qcard .opt',(b,k)=>b.findIndex(x=>x.textContent.includes(k)),ans[i]); await (await p.$$('.qcard .opt'))[idx].click(); await sleep(250);
    const nx=await p.$('.nextq'); if(nx) await nx.click(); await sleep(250);
  }
  await sleep(800);
  ok(await p.evaluate(()=>G.score)===10+10+12+5,'score 37 (10,10,12 streak, 5 second try): '+await p.evaluate(()=>G.score));
  const st=await get(); const me=st.players.find(x=>x.name==='3/4 Ploy'); ok(me&&me.score===37&&me.asked===4&&me.accuracy===75,'board has 37 pts, 4 asked, 75%');
  await p.screenshot({path:SH+'/playing.png'});
  // re-answering the same question in this round scores nothing
  await p.evaluate(()=>{ resetModule('detective'); route(); }); await sleep(300);
  const idx=await p.$$eval('.qcard .opt',(b,k)=>b.findIndex(x=>x.textContent.includes(k)),ans[0]); await (await p.$$('.qcard .opt'))[idx].click(); await sleep(400);
  ok(await p.evaluate(()=>G.score)===37,'a question scores only once per round');
  // time up
  await fetch(BASE+'/__time?add=130000'); await sleep(13500);
  ok(await p.isVisible('#gate') && (await p.textContent('#gate')).includes("Time's up"),'time up screen'); await p.screenshot({path:SH+'/timeup.png'});
  await post({action:'stop',pin:'guides2026'}); ok((await get()).rounds.length===1,'round archived');
  // reload keeps sign-in and score
  await p.reload(); await sleep(800); ok(await p.evaluate(()=>G.name==='3/4 Ploy'&&G.score===37),'reload keeps name and score');
  // reset → new epoch → 0
  await post({action:'reset',pin:'guides2026'}); await sleep(4800);
  ok(await p.evaluate(()=>G.score===0&&Object.keys(S.ans).length===0),'reset: score 0 and questions fresh');
  ok(!(await p.textContent('#gate')).includes("Time's up"),'reset: back to waiting');
  // change name
  await p.goto(BASE+'/#home'); await sleep(400); await p.click('#gout'); await sleep(300); ok(await p.isVisible('#selName'),'change name → sign-in');
  // solo
  await p.click('#soloBtn'); await sleep(300); await p.goto(BASE+'/#goals'); await sleep(300); ok(!(await p.isVisible('#gate')),'solo practice not gated');
  // phone overflow
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth); ok(!ov,'no horizontal overflow at 390');
  ok(errs.length===0,'no page errors '+errs.join(' | '));
  await br.close(); srv.kill(); console.log(fails?fails+' FAILED':'ALL PASSED'); process.exit(fails?1:0);
})();
