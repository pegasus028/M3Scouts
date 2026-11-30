/* Patrol Project Planner backend (M3 Girl Guides, T.Chris) — Apps Script web app (Execute as: Me, Access: Anyone).
   No Sheet: everything lives in Script Properties.
     names      registered student names (kept for ever, served to the sign-in list)
     T:<name>   one per student in the current round: her whole running total (students write only their own key: no lock)
     timer      {startMs, expirationMs, running, minutes, archived}
     epoch      raised by Reset; a student with an older epoch starts again at 0
     H          past rounds, newest first (max 40): {id, endedMs, minutes, n, top:[{name, score, accuracy}]}
     PIN        teacher passcode (set privately; change it from the leaderboard console). Never put it in this file.
*/
var VERSION = '2026-11-30b';
var P = PropertiesService.getScriptProperties();
var DEFAULT_PIN = (typeof TEACHER_PIN !== 'undefined') ? TEACHER_PIN : '';   // TEACHER_PIN: only in the test mock

function out(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function J(s, d){ try { return s ? JSON.parse(s) : d; } catch (e) { return d; } }
function nm_(n){ return String(n || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24); }
function k_(n){ return 'T:' + nm_(n).toLowerCase(); }
function timer_(all){ var t = J(all ? all.timer : P.getProperty('timer'), null) || {startMs: 0, expirationMs: 0, running: false, minutes: 0};
  if (t.running && t.expirationMs && Date.now() > t.expirationMs) t.running = false; return t; }
function epoch_(){ return P.getProperty('epoch') || '1'; }
function pinOk_(p){ var want = String(P.getProperty('PIN') || DEFAULT_PIN || ''); return !!want && String(p || '') === want; }
function players_(all){ var a = []; for (var k in all) if (k.indexOf('T:') === 0) { var r = J(all[k], null); if (r) a.push(r); } return a; }
function sorted_(a){ return a.slice().sort(function(x, y){ return (y.score - x.score) || (y.accuracy - x.accuracy) || ((x.lastMs || 0) - (y.lastMs || 0)); }); }
function wins_(H){ var w = {}; H.forEach(function(h){ if (h.top && h.top[0] && h.top[0].score > 0) w[h.top[0].name] = (w[h.top[0].name] || 0) + 1; }); return w; }

function state_(){
  var all = P.getProperties(), H = J(all.H, []);
  return {ok: true, version: VERSION, players: players_(all), timer: timer_(all), epoch: all.epoch || '1', now: Date.now(),
          rounds: H, wins: wins_(H), names: J(all.names, [])};
}
/* archive the current round once (Stop, or the board noticing the clock reached 0) */
function archive_(){
  var all = P.getProperties(), t = timer_(all);
  if (!t.startMs || t.archived) return false;
  var ps = sorted_(players_(all)).filter(function(p){ return p.asked > 0 || p.score > 0; });
  var H = J(all.H, []);
  H.unshift({id: t.startMs, endedMs: Math.min(Date.now(), t.expirationMs || Date.now()), minutes: t.minutes || 0, n: ps.length,
             top: ps.slice(0, 5).map(function(p){ return {name: p.name, score: p.score, accuracy: p.accuracy}; })});
  while (JSON.stringify(H).length > 8500 && H.length > 1) H.pop();
  t.archived = true; t.running = false;
  P.setProperties({H: JSON.stringify(H.slice(0, 40)), timer: JSON.stringify(t)});
  return true;
}

function doGet(e){
  var a = e && e.parameter && e.parameter.action;
  if (a === 'names') return out({ok: true, names: J(P.getProperty('names'), [])});
  return out(state_());
}

function doPost(e){
  var b = {}; try { b = JSON.parse(e.postData.contents); } catch (err) { return out({ok: false, error: 'bad json'}); }
  var a = b.action;
  if (a === 'register' || a === 'score') {
    var name = nm_(b.name); if (!name) return out({ok: false, error: 'no name'});
    var ep = epoch_(), key = k_(name), cur = P.getProperty(key);
    if (a === 'register') {
      var lock = LockService.getScriptLock(); lock.waitLock(10000);
      try { var names = J(P.getProperty('names'), []);
        if (!names.some(function(x){ return x.toLowerCase() === name.toLowerCase(); })) { names.push(name); names.sort(function(x, y){ return x.localeCompare(y, 'en', {numeric: true}); }); P.setProperty('names', JSON.stringify(names)); }
      } finally { lock.releaseLock(); }
      return out({ok: true, epoch: ep, timer: timer_(), now: Date.now(), saved: J(cur, null)});
    }
    if (String(b.epoch) !== ep) return out({ok: true, stale: true, epoch: ep, timer: timer_(), now: Date.now()});
    var asked = Math.max(0, Number(b.asked) || 0), first = Math.max(0, Number(b.first) || 0);
    var rec = {name: name, score: Math.max(0, Math.min(3000, Number(b.score) || 0)), asked: asked, first: first,
               second: Math.max(0, Number(b.second) || 0), bestStreak: Math.max(0, Number(b.bestStreak) || 0),
               done: Math.max(0, Number(b.done) || 0), accuracy: asked ? Math.round(first / asked * 100) : 0, lastMs: Date.now()};
    P.setProperty(key, JSON.stringify(rec));
    return out({ok: true, epoch: ep, timer: timer_(), now: Date.now(), score: rec.score});
  }
  if (a === 'checkpin') return out({ok: pinOk_(b.pin)});
  if (!pinOk_(b.pin)) return out({ok: false, error: 'pin'});
  if (a === 'start') { var m = Math.max(1, Math.min(90, Number(b.minutes) || 10)), now = Date.now();
    var t0 = timer_(); if (t0.startMs && !t0.archived) archive_();
    P.setProperty('timer', JSON.stringify({startMs: now, expirationMs: now + m * 60000, running: true, minutes: m, archived: false})); return out({ok: true}); }
  if (a === 'stop') { var t = timer_(); if (t.startMs && !t.archived) archive_(); else { t.running = false; P.setProperty('timer', JSON.stringify(t)); } return out({ok: true}); }
  if (a === 'reset') { var all = P.getProperties(), ep2 = String(Number(epoch_()) + 1);
    var t1 = timer_(all); if (t1.startMs && !t1.archived) { archive_(); all = P.getProperties(); }
    for (var k in all) if (k.indexOf('T:') === 0) P.deleteProperty(k);
    P.setProperties({epoch: ep2, timer: JSON.stringify({startMs: 0, expirationMs: 0, running: false, minutes: 0})}); return out({ok: true, epoch: ep2}); }
  if (a === 'forget') { var lock2 = LockService.getScriptLock(); lock2.waitLock(10000);
    try { var nl = J(P.getProperty('names'), []), f = nm_(b.name).toLowerCase(); nl = nl.filter(function(x){ return x.toLowerCase() !== f; }); P.setProperty('names', JSON.stringify(nl)); }
    finally { lock2.releaseLock(); } P.deleteProperty(k_(b.name)); return out({ok: true}); }
  if (a === 'clearHistory') { P.deleteProperty('H'); return out({ok: true}); }
  if (a === 'setpin') { var np = String(b.newPin || '').trim(); if (np.length < 4) return out({ok: false, error: 'short'}); P.setProperty('PIN', np); return out({ok: true}); }
  return out({ok: false, error: 'unknown action'});
}
