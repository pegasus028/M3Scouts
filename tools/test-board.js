// NODE_PATH=$(npm root -g) node tools/test-board.js — the teacher leaderboard console against the mock backend (the real Code.gs in a vm)
// 12 sample students, passcode prompt, 1-minute round, live scores, music, clock to 0, auto podium, Winners, Set-up remove, Reset.
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const fs=require('fs'); const path=require('path');
const PORT=8795, BASE='http://127.0.0.1:'+PORT, SHOTS=path.join(__dirname,'..','shots-board'); fs.mkdirSync(SHOTS,{recursive:true});
let n=0, fails=0; const ok=(c,m)=>{ n++; if(!c){ fails++; console.log('FAIL '+m); } else console.log('ok   '+m); };
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const post=async b=>(await fetch(BASE+'/exec',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(b)})).json();
const get=async()=>(await fetch(BASE+'/exec')).json();
const NAMES=['3/1 Ploy','3/1 Mint','3/2 Fern','3/2 Namtan','3/3 Jaja','3/3 Pim','3/4 Bam','3/4 Praew','3/5 Fah','3/5 Nook','3/6 Kaimuk','3/6 Ice'];
let epoch='1';
async function score(name,s,asked,first,extra){ return post(Object.assign({action:'score',name,epoch,score:s,asked,first,second:Math.max(0,asked-first-1),bestStreak:Math.min(first,6),done:asked},extra||{})); }

(async()=>{
  const srv=spawn('node',[path.join(__dirname,'mock.js'),PORT],{stdio:['ignore','pipe','inherit']}); await new Promise(r=>srv.stdout.once('data',r));
  const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
  const errors=[];
  async function mk(w,h){ const ctx=await browser.newContext({viewport:{width:w,height:h}});
    await ctx.route('**/config.js*',route=>route.fulfill({contentType:'text/javascript',body:'window.API_URL="'+BASE+'/exec";'}));
    const p=await ctx.newPage(); p.on('pageerror',e=>errors.push(String(e))); p.on('console',m=>{ if(m.type()==='error'&&!/fonts|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); }); return p; }
  try{
    // ---- 12 students (+ one typo name) register and score before the round ----
    for(const nm of NAMES.concat(['3/4 Ploi'])) { const r=await post({action:'register',name:nm}); epoch=r.epoch; }
    const base=[[120,10,9],[110,10,8],[110,10,9],[95,9,7],[80,8,6],[70,8,5],[60,7,4],[50,6,4],[40,5,3],[30,4,2],[20,3,1],[10,2,1]];
    for(let i=0;i<NAMES.length;i++){ await score(NAMES[i],...base[i]); await sleep(3); }

    const board=await mk(1366,700); await board.goto(BASE+'/leaderboard.html'); await sleep(1200);
    const modalOk=async val=>{ await board.waitForSelector('#modal.show',{timeout:5000}); if(val!=null) await board.fill('#mInput',val); await board.click('#mOk'); await sleep(350); };
    ok((await board.$$('#feedList .srow')).length===12,'12 students in the standings');
    const top=await board.$$eval('#podStrip .pcard .nm',e=>e.map(x=>x.textContent));
    ok(top[0]==='3/1 Ploy'&&top[1]==='3/2 Fern'&&top[2]==='3/1 Mint','ranking: score, then accuracy (Fern 90% above Mint 80% on 110): '+top);
    ok((await board.$$('#bars .fbrow')).length===9,'chasing pack shows ranks 4–12');
    ok((await board.textContent('#roundState')).includes('not started')&&(await board.textContent('#clock'))==='10:00','idle: clock shows the round length (10:00), not started');

    // ---- passcode: wrong, then right; remembered on this computer ----
    await board.fill('#mins','1');
    await board.click('#startBtn'); await modalOk('wrong');
    ok((await board.textContent('#mTitle'))==='Wrong passcode','wrong passcode refused'); await modalOk();
    ok(!(await get()).timer.startMs,'no round started with a wrong passcode');
    await board.click('#startBtn'); await modalOk('test-pin');
    ok((await board.textContent('#mTitle')).startsWith('Start a new'),'asks to clear last scores before starting');
    await modalOk();                                   // Clear scores & start
    await sleep(700);
    let st=await get();
    ok(st.timer.running&&st.timer.minutes===1,'1-minute round started');
    ok(st.players.length===0&&st.epoch!==epoch,'scores cleared by "Clear scores & start" (epoch raised)'); epoch=st.epoch;
    ok(await board.evaluate(()=>localStorage.getItem('m3pp-pin'))==='test-pin','passcode stored in localStorage');
    const clk=await board.textContent('#clock'); ok(/^(1:00|0:5\d)$/.test(clk),'clock counts down from 1:00: '+clk);

    // ---- scores change during the round ----
    for(let i=0;i<NAMES.length;i++){ await score(NAMES[i],(12-i)*10,4,3); await sleep(3); }
    await board.evaluate(()=>poll()); await sleep(500);
    ok((await board.textContent('#podStrip .p1 .nm'))==='3/1 Ploy','first scores arrive');
    await score('3/6 Ice',200,8,8); await score('3/2 Fern',150,7,6);
    await board.evaluate(()=>poll()); await sleep(1000);
    const t2=await board.$$eval('#podStrip .pcard .nm',e=>e.map(x=>x.textContent));
    ok(t2[0]==='3/6 Ice'&&t2[1]==='3/2 Fern','leader changes when scores change: '+t2);
    ok((await board.textContent('#podStrip .p1 .sc'))==='200','leader score shown (count-up settles)');
    ok((await board.textContent('#kN'))==='12','class snapshot counts 12 students');

    // ---- music toggle ----
    await sleep(600);
    ok(await board.evaluate(()=>!!music),'music plays while the round is live');
    await board.click('#musicBtn'); await sleep(700);
    ok((await board.textContent('#musicBtn')).includes('off')&&await board.evaluate(()=>localStorage.getItem('m3pp-music'))==='off'&&await board.evaluate(()=>!music),'music off: label, localStorage, stopped');
    await board.click('#musicBtn'); await sleep(700);
    ok(await board.evaluate(()=>!!music&&localStorage.getItem('m3pp-music')==='on'),'music back on');
    ok(!(await board.$('#modal.show')),'no passcode asked again');

    await board.screenshot({path:path.join(SHOTS,'board-live-1366.png')});
    const big=await mk(1920,1080); await big.goto(BASE+'/leaderboard.html'); await sleep(1500);
    await big.screenshot({path:path.join(SHOTS,'board-live-1920.png')});

    // ---- clock skew: the server clock jumps; the board follows the server's "now" ----
    await fetch(BASE+'/__time?add=40000'); await board.evaluate(()=>poll()); await sleep(800);
    const c2=await board.textContent('#clock'); ok(/^0:(1\d|2\d)$/.test(c2),'board follows server time after a 40 s jump: '+c2);
    ok(/danger|warn/.test(await board.getAttribute('#clock','class')),'clock turns warning colour near the end');

    // ---- clock reaches 0: board POSTs stop once, round archived, podium opens ----
    await fetch(BASE+'/__time?add=25000'); await board.evaluate(()=>poll());
    await board.waitForSelector('#podium.show',{timeout:8000}).catch(()=>{});
    ok(await board.$('#podium.show'),'podium opens by itself at 0:00');
    await sleep(800); st=await get();
    ok(st.timer.archived&&st.rounds.length===1,'board saved the round (stop POSTed): rounds='+st.rounds.length);
    ok(st.rounds[0].top[0].name==='3/6 Ice'&&st.wins['3/6 Ice']===1,'round winner recorded');
    ok(await board.evaluate(()=>!music),'music stops when the podium opens');
    ok((await board.textContent('#clockLab')).toLowerCase().includes("time's up"),'time-up state shown');
    await sleep(2200);
    const pod=await board.$$eval('#plinks .block .nm',e=>e.map(x=>x.textContent)); ok(pod.join()==='3/2 Fern,3/6 Ice,3/1 Ploy','podium order 2-1-3: '+pod);
    ok((await board.$$('#plinks .dancer')).length===3&&(await board.$$('#clapL svg')).length===15,'three mascots, drawn clapping hands');
    const vis=async p=>p.$$eval('#plinks .dancer, #plinks .block, .podbtns button',(els)=>els.every(e=>{ const r=e.getBoundingClientRect(); return r.top>=0&&r.left>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth; }));
    ok(await vis(board),'1366×700: every mascot, block and button fully visible');
    await board.screenshot({path:path.join(SHOTS,'podium-1366.png')});
    await big.evaluate(()=>poll()); await sleep(600); await big.evaluate(()=>showPodium()); await sleep(2400);
    ok(await vis(big),'1920×1080: every mascot, block and button fully visible');
    await big.screenshot({path:path.join(SHOTS,'podium-1920.png')});
    await big.evaluate(()=>hidePodium()); await big.close();
    await board.click('#closePodium'); await sleep(300);
    await board.screenshot({path:path.join(SHOTS,'board-timeup-1366.png')});

    // ---- Winners tab ----
    await board.click('[data-tab=wins]'); await sleep(400);
    const wrow=await board.textContent('#roundsWrap tbody tr'); ok(/3\/6 Ice/.test(wrow)&&/3\/2 Fern/.test(wrow)&&/200 pts/.test(wrow),'Winners table shows the round');
    ok((await board.textContent('#winsList')).includes('3/6 Ice'),'rounds-won ranking lists the winner');
    await board.screenshot({path:path.join(SHOTS,'board-winners-1366.png')});

    // ---- Set-up: remove the typo name ----
    await board.click('[data-tab=setup]'); await sleep(400);
    ok((await board.$$('#nmList .nrow')).length===13,'13 registered names listed');
    await board.click('#nmList button[data-del="3/4 Ploi"]'); await modalOk(); await sleep(500);
    st=await get(); ok(!st.names.includes('3/4 Ploi')&&st.names.length===12,'typo name removed from the backend');
    ok(!(await board.textContent('#nmList')).includes('3/4 Ploi'),'typo name gone from the list');
    await board.screenshot({path:path.join(SHOTS,'board-setup-1366.png')});

    // ---- Reset clears the screen ----
    await board.click('[data-tab=live]'); await sleep(200);
    await board.click('#resetBtn'); await modalOk(); await sleep(900);
    st=await get(); epoch=st.epoch; ok(st.players.length===0,'backend scores cleared');
    ok((await board.$$('#podStrip .pcard.slotopen')).length===3,'top-three strip empty after Reset');
    ok((await board.$$('#feedList .srow')).length===0&&(await board.$$('#bars .fbrow')).length===0,'standings and chasing pack empty');
    ok((await board.textContent('#roundState')).includes('not started')&&(await board.textContent('#clock'))==='1:00'&&!(await board.$('#podium.show')),'clock back to the idle round length, podium closed');
    await board.screenshot({path:path.join(SHOTS,'board-reset-1366.png')});

    // ---- Stop button on a second round ----
    await post({action:'register',name:'3/1 Ploy'}); await score('3/1 Ploy',30,3,3);
    await board.click('#startBtn'); await sleep(200); if(await board.$('#modal.show')) await modalOk(); await sleep(600);
    ok((await get()).timer.running,'second round started');
    await board.click('#stopBtn'); await sleep(1200);
    st=await get(); ok(st.timer.archived&&st.rounds.length===2&&await board.$('#podium.show'),'Stop & Show Podium saves the round and opens the podium');
    await board.click('#closePodium');

    ok(!errors.length,'no page errors'+(errors.length?': '+errors.join(' | '):''));
  }catch(e){ fails++; console.log('ERROR',e); }
  await browser.close(); srv.kill();
  console.log((n-fails)+'/'+n+' checks passed'); process.exit(fails?1:0);
})();
