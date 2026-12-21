// 모의 수업: 학생 봇 30명이 접속해 전체 게임을 진행하고 규칙이 지켜지는지 검사해요.
// 실행: node test/sim.js
'use strict';
const http = require('http');
const path = require('path');
const os = require('os');
process.env.NO_OPEN = '1';
process.env.SAVE_FILE = path.join(os.tmpdir(), 'pg-sim-' + Date.now() + '.json');
process.env.HOST_KEY = 'testkey';
const PORT = 3999;
const { server, _state } = require('../server');

const sleep = ms => new Promise(r => setTimeout(r, ms));
function post(p, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request({ host: '127.0.0.1', port: PORT, path: p, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, res => {
      let b = ''; res.on('data', c => b += c); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(b || '{}') }));
    });
    req.on('error', reject); req.end(data);
  });
}
function stream(q, onState) {
  const req = http.get({ host: '127.0.0.1', port: PORT, path: '/api/stream?' + q }, res => {
    let buf = '';
    res.on('data', c => { buf += c; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const chunk = buf.slice(0, i); buf = buf.slice(i + 2); const line = chunk.split('\n').find(l => l.startsWith('data: ')); if (line) { try { onState(JSON.parse(line.slice(6))); } catch (_) {} } } });
  });
  return req;
}
const host = b => post('/api/host', { key: 'testkey', ...b });
let errors = 0; const check = (cond, msg) => { if (!cond) { errors++; console.log('❌', msg); } };

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const N = 30; const bots = [];
  for (let i = 0; i < N; i++) {
    const r = await post('/api/join', { name: `학생${i + 1}` });
    const bot = { i, token: r.body.token, pid: r.body.pid, v: null };
    bot.req = stream('token=' + bot.token, v => { bot.v = v; });
    bots.push(bot);
  }
  // 같은 이름 중복 처리
  const dup = await post('/api/join', { name: '학생1' }); check(dup.body.name === '학생12' || dup.body.name.startsWith('학생1'), '중복 이름 처리');
  await host({ type: 'kick', pid: dup.body.pid });
  await sleep(300);
  // 재접속: 같은 토큰으로 join 하면 같은 사람
  const re = await post('/api/join', { token: bots[0].token }); check(re.body.pid === bots[0].pid, '토큰으로 재입장');

  await host({ type: 'phase', phase: 'quiz' }); await sleep(300);
  for (const b of bots) for (let k = 0; k < 4; k++) await post('/api/action', { token: b.token, type: 'answer', choice: Math.floor(Math.random() * 4) });
  const S = _state();
  for (const p of Object.values(S.players)) {
    const types = p.cards.map(c => c.cardId[0]);
    check(p.cards.length === 4 && types.filter(t => t === 'a').length === 2, `${p.name} 카드 4장(공2·방2)`);
    p.quiz.answers.forEach(a => { const g = (a.cardId[0] === 'a' ? require('../gamedata').ATTACK_CARDS : require('../gamedata').DEFENSE_CARDS).find(c => c.id === a.cardId).grade; check((a.correct ? 'S' : 'W') === g, '정답→강한 카드, 오답→약한 카드'); });
  }
  const allIds = Object.values(S.players).flatMap(p => p.cards.map(c => c.cardId));
  console.log(`카드 종류 분포: ${new Set(allIds).size}종이 ${allIds.length}장에 나뉨`);

  await host({ type: 'phase', phase: 'nation' }); await sleep(200);
  // 22명은 모두 굳센바위국을 원함 → 7명만 들어가야 함
  for (const b of bots.slice(0, 22)) await post('/api/action', { token: b.token, type: 'nation', nation: 'rock' });
  check(Object.values(S.players).filter(p => p.nation === 'rock').length === 7, '정원 7명 제한');
  for (const b of bots.slice(7, 12)) await post('/api/action', { token: b.token, type: 'nation', nation: 'forest' });
  await host({ type: 'settings', maxPerNation: 8 }); // 30명이라 8명으로 늘림
  await host({ type: 'lockNations' });
  const counts = ['forest', 'light', 'people', 'rock'].map(id => Object.values(S.players).filter(p => p.nation === id).length);
  console.log('나라별 인원:', counts.join(', '));
  check(counts.every(c => c >= 7 && c <= 8) && counts.reduce((a, b) => a + b) === 30, '미배정 학생 무작위 배정');

  // 접속 끊김 흉내: 봇 2명 연결 종료
  bots[3].req.destroy(); bots[20].req.destroy(); await sleep(300);

  await host({ type: 'settings', rounds: 3, actionSec: 60 });
  for (let r = 1; r <= 3; r++) {
    const st = await host({ type: 'startRound' }); check(st.status === 200, `${r}라운드 시작`);
    await sleep(300);
    // 📚 공부방: 학생마다 3문제 (짝수 번호 학생은 정답, 홀수 번호는 오답을 골라 지식이 쌓이는지 확인)
    const D = require('../gamedata'); let gotRight = 0;
    for (const b of bots) {
      if (!S.players[b.pid].nation) continue;
      for (let k = 0; k < 3; k++) {
        const pl = S.players[b.pid]; const st = pl.study; if (!st) { check(false, '공부방 문제가 준비되지 않았어요'); break; }
        const q = D.QUIZ[st.qs[st.answers.length]]; const perm = st.perms[st.answers.length];
        const want = b.i % 2 === 0 ? perm.indexOf(q.a) : (perm.indexOf(q.a) + 1) % 4;
        const res = await post('/api/action', { token: b.token, type: 'study', choice: want });
        check(res.status === 200 && res.body.correct === (b.i % 2 === 0), `공부방 채점 (학생${b.i + 1})`);
        if (res.body.correct) gotRight++;
      }
      const over = await post('/api/action', { token: b.token, type: 'study', choice: 0 });
      check(over.status !== 200, '공부방 4번째 문제는 막혀야 해요');
    }
    const sumK = Object.values(S.nations).reduce((a, n) => a + Object.values(n.knowledge).reduce((x, y) => x + y, 0), 0);
    check(sumK === (r === 1 ? gotRight : sumK) && sumK >= gotRight, `지식 합계 일치 (${sumK}/${gotRight})`);
    // 각 나라: 한 명이 공격 또는 협력 제안, 다른 구성원이 찬성
    const byNation = {};
    for (const b of bots) { const p = S.players[b.pid]; (byNation[p.nation] = byNation[p.nation] || []).push(b); }
    for (const [nid, list] of Object.entries(byNation)) {
      const lead = list.find(b => b.v && b.v.my);
      if (!lead) continue;
      const others = ['forest', 'light', 'people', 'rock'].filter(x => x !== nid);
      if (Math.random() < 0.5) {
        const card = S.players[lead.pid].cards.find(c => !c.used && c.cardId[0] === 'a');
        if (card) await post('/api/action', { token: lead.token, type: 'propose', kind: 'attack', uid: card.uid, target: others[Math.floor(Math.random() * 3)] });
      }
      await post('/api/action', { token: list[1].token, type: 'propose', kind: 'coop', coopType: 'env', target: others[0] });
      await post('/api/action', { token: list[2].token, type: 'mini' });
    }
    await sleep(300);
    // 모두 찬성 투표
    for (const b of bots) { const p = S.players[b.pid]; for (const pr of Object.values(S.proposals).filter(x => x.nation === p.nation && x.kind !== 'defend')) await post('/api/action', { token: b.token, type: 'vote', id: pr.id, yes: true }); }
    await sleep(300);
    // 미니게임 결과
    for (const mg of Object.values(S.minigames)) { const b = bots.find(x => x.pid === mg.pid); await post('/api/action', { token: b.token, type: 'miniResult', hits: Math.random() < 0.7 ? 2 : 1 }); }
    // 수락 투표
    for (const b of bots) { const p = S.players[b.pid]; for (const pr of Object.values(S.proposals).filter(x => x.nation === p.nation && x.kind === 'accept')) await post('/api/action', { token: b.token, type: 'vote', id: pr.id, yes: Math.random() < 0.8 }); }
    await sleep(200);
    // 방어: 공격받은 나라는 방어 카드가 있는 학생이 제안 → 찬성
    for (const d of Object.values(S.defenses)) {
      const mem = bots.filter(b => S.players[b.pid].nation === d.target);
      const owner = mem.find(b => S.players[b.pid].cards.some(c => !c.used && c.cardId[0] === 'd'));
      if (!owner || Math.random() < 0.25) continue; // 가끔은 방어 실패
      const c = S.players[owner.pid].cards.find(c => !c.used && c.cardId[0] === 'd');
      const r2 = await post('/api/action', { token: owner.token, type: 'propose', kind: 'defend', defenseId: d.id, uid: c.uid });
      check(r2.status === 200, '방어 제안 ' + JSON.stringify(r2.body));
      for (const b of mem) for (const pr of Object.values(S.proposals).filter(x => x.defenseId === d.id)) await post('/api/action', { token: b.token, type: 'vote', id: pr.id, yes: true });
    }
    // 환경 카드: 해결 카드는 지구 살리기
    for (const [nid, n] of Object.entries(S.nations)) {
      const c = n.envCards.find(x => !x.used && x.cardId[0] === 'h'); if (!c) continue;
      const mem = bots.filter(b => S.players[b.pid].nation === nid);
      const r3 = await post('/api/action', { token: mem[4].token, type: 'propose', kind: 'heal', uid: c.uid });
      if (r3.status === 200) for (const b of mem) for (const pr of Object.values(S.proposals).filter(x => x.uid === c.uid)) await post('/api/action', { token: b.token, type: 'vote', id: pr.id, yes: true });
    }
    await sleep(200);
    // 두 번 공격 금지 확인
    const someAtt = Object.values(S.nations).find(n => n.flags.attacked);
    if (someAtt) {
      const b = bots.find(x => S.players[x.pid].nation === someAtt.id && S.players[x.pid].cards.some(c => !c.used && c.cardId[0] === 'a') && !Object.values(S.proposals).some(p => p.by === x.pid));
      if (b) { const c = S.players[b.pid].cards.find(c => !c.used && c.cardId[0] === 'a'); const r4 = await post('/api/action', { token: b.token, type: 'propose', kind: 'attack', uid: c.uid, target: someAtt.id === 'rock' ? 'light' : 'rock' }); check(r4.status === 400, '라운드당 공격 1회 제한'); }
    }
    await host({ type: 'endRound' });
    // 남은 방어 창(최대 40초)·수락 투표(최대 60초) 만료 기다리기 — 테스트에서는 시간을 당김
    for (const d of Object.values(S.defenses)) d.endsAt = Date.now() - 1;
    for (const p of Object.values(S.proposals)) p.expiresAt = Date.now() - 1;
    await sleep(2500);
    check(S.phase === 'roundEnd', `${r}라운드 정산 완료 (현재 ${S.phase})`);
    console.log(`R${r} ${S.eventId}: ` + Object.values(S.nations).map(n => `${n.id} 국력${n.power}/평화${n.peace}/환경${n.env}/협력${n.coops}/평방${n.peacefulDefs}/공격${n.attacks}/환경카드${n.envGot}`).join(' | ') + ` | 지구 ${S.earth}`);
  }
  const fin = await host({ type: 'finalize' }); check(fin.status === 200, '결과 발표');
  for (let k = 1; k <= 4; k++) await host({ type: 'reveal', n: k });
  await sleep(400);
  const live = bots.find(b => b.v && b.v.final);
  check(live && live.v.final.revealed === 4, '학생 화면에 결과 전달');
  console.log('최종 순위:', S.final.rows.map(r => `${r.rank}위 ${r.id} ${r.total}점`).join(' / '));
  // 학생 화면에는 다른 나라 점수가 없어야 함 (결과 발표 전)
  const sample = JSON.stringify(bots[1].v.nations); check(!/"peace"/.test(sample), '다른 나라 점수 비공개');
  console.log(errors ? `\n${errors}개 실패` : '\n✅ 모든 검사 통과');
  process.exit(errors ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
