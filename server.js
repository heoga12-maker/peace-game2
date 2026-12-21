// 지구 평화 회의 — 실시간 교실 게임 서버 (의존성 없음, Node.js 18 이상)
// 실행: node server.js        (새 게임: node server.js --new)
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const D = require('./gamedata');

const PORT = Number(process.env.PORT) || 3000;
const SAVE_FILE = process.env.SAVE_FILE || path.join(__dirname, 'data', 'save.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

const PROPOSAL_MS = 60 * 1000;
const DEFENSE_MS = 40 * 1000;
const MINIGAME_MS = 45 * 1000;
const MAX_ENV_CARDS = 3;
const STUDY_PER_ROUND = 3;
const KNOW_PER_LEVEL = 3, KNOW_MAX_BONUS = 3;
const START = { power: 100, peace: 50, env: 50, earth: 100 };

const ATK = Object.fromEntries(D.ATTACK_CARDS.map(c => [c.id, { ...c, type: 'attack' }]));
const DEF = Object.fromEntries(D.DEFENSE_CARDS.map(c => [c.id, { ...c, type: 'defense' }]));
const ENVA = Object.fromEntries(D.ENV_ATTACK_CARDS.map(c => [c.id, { ...c, cat: 'env', type: 'envAttack' }]));
const ENVD = Object.fromEntries(D.ENV_DEFENSE_CARDS.map(c => [c.id, { ...c, cat: 'env', type: 'envDefense', style: 'peace' }]));
const ALLCARDS = { ...ATK, ...DEF, ...ENVA, ...ENVD };
const EVENTS = Object.fromEntries(D.EVENTS.map(e => [e.id, e]));
const NATION_IDS = D.NATIONS.map(n => n.id);
const NATION = Object.fromEntries(D.NATIONS.map(n => [n.id, n]));

const rid = (n = 8) => crypto.randomBytes(n).toString('hex');
const now = () => Date.now();
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ───────────────────────── 상태 ─────────────────────────
function freshNation(id) {
  return { id, power: START.power, peace: START.peace, env: START.env,
    coops: 0, peacefulDefs: 0, defs: 0, attacks: 0, heals: 0, envGot: 0,
    knowledge: { peace: 0, rights: 0, labor: 0, env: 0 }, studyRight: 0, studyTotal: 0, roundRight: 0, roundTotal: 0,
    envCards: [], flags: {}, log: [], snap: null, lastSummary: null };
}
function freshState(hostKey) {
  return {
    version: 1, hostKey: hostKey || process.env.HOST_KEY || rid(3),
    phase: 'lobby', // lobby | quiz | nation | round | resolving | roundEnd | final
    settings: { rounds: 4, actionSec: 240, maxPerNation: 7 },
    nationLocked: false, round: 0, eventId: null, usedEvents: [], roundEndsAt: 0,
    earth: START.earth, players: {}, nations: Object.fromEntries(NATION_IDS.map(id => [id, freshNation(id)])),
    proposals: {}, defenses: {}, minigames: {}, coopPairs: [], news: [], decks: {}, final: null, seq: 0,
  };
}
let S = freshState();
let dirty = false;

function load() {
  if (process.argv.includes('--new')) return;
  try {
    const raw = JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8'));
    if (raw && raw.version === 1) { S = raw; for (const nid of NATION_IDS) Object.assign(S.nations[nid], Object.fromEntries(Object.entries(freshNation(nid)).filter(([k]) => S.nations[nid][k] === undefined))); if (process.env.HOST_KEY) S.hostKey = process.env.HOST_KEY; console.log('💾 저장된 게임을 이어서 불러왔어요. (새 게임: node server.js --new)'); }
  } catch (_) { /* 저장 파일 없음 */ }
}
function save() {
  if (!dirty) return; dirty = false;
  try { fs.mkdirSync(path.dirname(SAVE_FILE), { recursive: true }); fs.writeFileSync(SAVE_FILE + '.tmp', JSON.stringify(S)); fs.renameSync(SAVE_FILE + '.tmp', SAVE_FILE); }
  catch (e) { console.error('저장 실패', e.message); }
}

// ───────────────────────── 접속 관리 ─────────────────────────
const clients = new Map(); // res -> {pid|null, host:bool}
function onlineCount(pid) { let c = 0; for (const v of clients.values()) if (v.pid === pid) c++; return c; }
const isOnline = pid => onlineCount(pid) > 0;
function members(nid) { return Object.values(S.players).filter(p => p.nation === nid); }
function onlineMembers(nid) { return members(nid).filter(p => isOnline(p.pid)); }
function needed(nid) { const n = Math.max(1, onlineMembers(nid).length); return Math.floor(n / 2) + 1; }

// ───────────────────────── 기록/뉴스 ─────────────────────────
function news(text, kind = 'info') { S.news.push({ t: now(), text, kind }); if (S.news.length > 80) S.news.shift(); }
function nlog(nid, text, kind = 'info') { const n = S.nations[nid]; n.log.push({ t: now(), text, kind, round: S.round }); if (n.log.length > 60) n.log.shift(); }
const nname = nid => `${NATION[nid].emoji} ${NATION[nid].name}`;

// ───────────────────────── 카드 분배 ─────────────────────────
function drawCard(type, grade) { // type: A | D, grade: S | W — 섞은 덱에서 차례로 뽑아 골고루
  const key = type + grade;
  if (!S.decks[key] || S.decks[key].length === 0) {
    const src = (type === 'A' ? D.ATTACK_CARDS : D.DEFENSE_CARDS).filter(c => c.grade === grade).map(c => c.id);
    S.decks[key] = shuffle(src);
  }
  return S.decks[key].pop();
}
function knowledgeBonus(nid, cat) { // 교과서 지식 3개마다 같은 주제 카드 +1 (최대 +3)
  const t = D.CAT_TOPIC[cat]; if (!t) return 0;
  return Math.min(KNOW_MAX_BONUS, Math.floor(((S.nations[nid].knowledge || {})[t] || 0) / KNOW_PER_LEVEL));
}
function statBonus(nid, cat) {
  const st = D.CATS[cat] && D.CATS[cat].stat; let b = 0;
  if (st) { const v = NATION[nid].stats[st]; b = v >= 8 ? 2 : v >= 6 ? 1 : 0; }
  return b + knowledgeBonus(nid, cat);
}
const mods = () => (S.eventId && (S.phase === 'round' || S.phase === 'resolving') ? EVENTS[S.eventId].mods || {} : {});

// ───────────────────────── 플레이어 ─────────────────────────
function cleanName(s) { return String(s || '').replace(/[<>\n\r\t]/g, '').trim().slice(0, 12); }
function join(name, token) {
  if (token) { const p = Object.values(S.players).find(x => x.token === token); if (p) return p; }
  name = cleanName(name); if (!name) throw new Error('이름을 입력해 주세요.');
  if (Object.values(S.players).some(p => p.name === name)) {
    let i = 2; while (Object.values(S.players).some(p => p.name === `${name}${i}`)) i++; name = `${name}${i}`;
  }
  const p = { pid: rid(4), token: rid(12), name, nation: null, joinedAt: now(), cards: [], quiz: null };
  S.players[p.pid] = p;
  if (S.phase !== 'lobby') startQuiz(p);
  if (S.nationLocked && p.quiz && p.quiz.done) autoAssign(p);
  dirty = true; return p;
}
function startQuiz(p) {
  if (p.quiz) return;
  const qs = shuffle(D.QUIZ.map((_, i) => i)).slice(0, 4);
  // 보기 순서도 학생마다 섞어서 '정답은 늘 1번' 같은 요령이 통하지 않게 함
  const perms = qs.map(i => shuffle(D.QUIZ[i].o.map((_, k) => k)));
  p.quiz = { qs, perms, types: shuffle(['A', 'A', 'D', 'D']), answers: [], done: false };
}
function answerQuiz(p, choice) {
  if (!p.quiz || p.quiz.done) throw new Error('풀 문제가 없어요.');
  const i = p.quiz.answers.length; const q = D.QUIZ[p.quiz.qs[i]];
  const perm = p.quiz.perms ? p.quiz.perms[i] : q.o.map((_, k) => k);
  const correct = perm[Number(choice)] === q.a;
  const cardId = drawCard(p.quiz.types[i], correct ? 'S' : 'W');
  p.quiz.answers.push({ choice: Number(choice), correct, cardId });
  p.cards.push({ uid: rid(4), cardId, used: false });
  if (p.quiz.answers.length >= 4) { p.quiz.done = true; if (S.nationLocked) autoAssign(p); }
  dirty = true;
  return { correct, answer: perm.indexOf(q.a), explain: q.e, card: ALLCARDS[cardId] };
}
// ── 공부방: 라운드마다 3문제. 맞히면 우리 나라의 주제별 지식이 쌓여요 ──
function makeStudy(p) {
  p.seen = p.seen || [];
  if (p.quiz) for (const i of p.quiz.qs) if (!p.seen.includes(i)) p.seen.push(i);
  let pool = D.QUIZ.map((_, i) => i).filter(i => !p.seen.includes(i));
  if (pool.length < STUDY_PER_ROUND) { p.seen = []; pool = D.QUIZ.map((_, i) => i); }
  const qs = shuffle(pool).slice(0, STUDY_PER_ROUND);
  p.seen.push(...qs);
  p.study = { round: S.round, qs, perms: qs.map(i => shuffle(D.QUIZ[i].o.map((_, k) => k))), answers: [] };
}
function answerStudy(p, choice) {
  if (S.phase !== 'round') throw new Error('공부방은 라운드 시간에 열려요.');
  if (!p.nation) throw new Error('먼저 나라를 골라 주세요.');
  if (!p.study || p.study.round !== S.round) makeStudy(p);
  const st = p.study; const i = st.answers.length;
  if (i >= st.qs.length) throw new Error('이번 라운드 공부방 문제를 모두 풀었어요!');
  const q = D.QUIZ[st.qs[i]]; const perm = st.perms[i];
  const correct = perm[Number(choice)] === q.a; const n = S.nations[p.nation];
  st.answers.push({ choice: Number(choice), correct });
  n.studyTotal++; n.roundTotal++;
  if (correct) { n.studyRight++; n.roundRight++; n.knowledge[q.t] = (n.knowledge[q.t] || 0) + 1; nlog(p.nation, `📚 ${p.name}: ${D.TOPICS[q.t].emoji} ${D.TOPICS[q.t].name} 지식 +1`, 'good'); }
  dirty = true;
  return { correct, answer: perm.indexOf(q.a), explain: q.e, topic: q.t, left: st.qs.length - st.answers.length };
}
function chooseNation(p, nid) {
  if (!NATION[nid]) throw new Error('없는 나라예요.');
  if (S.phase !== 'nation' || S.nationLocked) throw new Error('지금은 나라를 고를 수 없어요.');
  if (p.nation === nid) return;
  if (members(nid).length >= S.settings.maxPerNation) throw new Error('이 나라는 정원이 찼어요. 다른 나라를 골라 주세요.');
  p.nation = nid; dirty = true;
}
function autoAssign(p) {
  if (p.nation) return;
  const counts = NATION_IDS.map(id => ({ id, c: members(id).length }));
  const min = Math.min(...counts.map(x => x.c));
  const cands = counts.filter(x => x.c === min && x.c < S.settings.maxPerNation).map(x => x.id);
  p.nation = pick(cands.length ? cands : counts.filter(x => x.c === min).map(x => x.id));
  nlog(p.nation, `${p.name} 님이 우리 나라에 배정되었어요.`);
  dirty = true;
}
function lockNations() {
  S.nationLocked = true;
  for (const p of shuffle(Object.values(S.players))) { if (!p.quiz) startQuiz(p); if (!p.nation) autoAssign(p); }
  news('🏳️ 나라 배정이 끝났어요. 이제 국제 무대가 열립니다!');
}

// ───────────────────────── 라운드 ─────────────────────────
function snapshot(n) { return { power: n.power, peace: n.peace, env: n.env, coops: n.coops, peacefulDefs: n.peacefulDefs, attacks: n.attacks, studyRight: n.studyRight }; }
function applyNow(ev) {
  const e = ev.now || {};
  for (const nid of NATION_IDS) {
    const n = S.nations[nid]; const st = NATION[nid].stats;
    if (e.powerIfStatLE && st[e.powerIfStatLE.stat] <= e.powerIfStatLE.le) { n.power += e.powerIfStatLE.power; nlog(nid, `${ev.emoji} ${ev.title}: 국력 ${e.powerIfStatLE.power}`); }
    if (e.powerIfStatGE && st[e.powerIfStatGE.stat] >= e.powerIfStatGE.ge) { n.power += e.powerIfStatGE.power; nlog(nid, `${ev.emoji} ${ev.title}: 국력 +${e.powerIfStatGE.power}`); }
    if (e.powerAll) { n.power += e.powerAll; nlog(nid, `${ev.emoji} ${ev.title}: 국력 ${e.powerAll}`); }
    if (e.envAll) { n.env += e.envAll; nlog(nid, `${ev.emoji} ${ev.title}: 환경 ${e.envAll > 0 ? '+' : ''}${e.envAll}`); }
    if (e.peaceAll) { n.peace += e.peaceAll; nlog(nid, `${ev.emoji} ${ev.title}: 평화 +${e.peaceAll}`); }
  }
  if (e.earth) S.earth = clamp(S.earth + e.earth, 0, 100);
}
function startRound() {
  if (!S.nationLocked) lockNations();
  if (S.round >= S.settings.rounds) throw new Error('모든 라운드가 끝났어요. 결과 발표를 눌러 주세요.');
  S.round++;
  const left = D.EVENTS.filter(e => !S.usedEvents.includes(e.id));
  const ev = pick(left.length ? left : D.EVENTS); S.usedEvents.push(ev.id); S.eventId = ev.id;
  S.coopPairs = [];
  for (const nid of NATION_IDS) { const n = S.nations[nid]; n.flags = {}; n.snap = snapshot(n); n.roundRight = 0; n.roundTotal = 0; }
  for (const p of Object.values(S.players)) if (p.nation) makeStudy(p);
  applyNow(ev);
  S.phase = 'round'; S.roundEndsAt = now() + S.settings.actionSec * 1000;
  news(`🌐 ${S.round}라운드 국제 상황: ${ev.emoji} ${ev.title}`, 'event');
  dirty = true;
}
function endRound() {
  if (S.phase !== 'round') return;
  S.phase = 'resolving';
  for (const pr of Object.values(S.proposals)) if (pr.kind !== 'defend' && pr.kind !== 'accept') expireProposal(pr, '라운드가 끝나서 취소되었어요.');
  for (const mg of Object.values(S.minigames)) { delete S.minigames[mg.nation]; nlog(mg.nation, '⏱️ 라운드가 끝나 미니게임이 취소되었어요.'); }
  dirty = true; maybeFinalizeRound();
}
function maybeFinalizeRound() {
  if (S.phase !== 'resolving') return;
  if (Object.keys(S.defenses).length > 0) return; // 방어 창이 닫힐 때까지 기다림
  if (Object.values(S.proposals).some(p => p.kind === 'accept')) return;
  const m = EVENTS[S.eventId].mods || {};
  for (const nid of NATION_IDS) {
    const n = S.nations[nid];
    if (!n.flags.attacked) { const b = 3 + (m.noAttackExtra || 0); n.peace += b; nlog(nid, `🕊️ 이번 라운드에 공격하지 않았어요: 평화 +${b}`, 'good'); }
  }
  { // 📚 지식왕: 한 사람당 정답이 가장 많은 나라 (인원이 달라도 공정하게)
    const rates = NATION_IDS.map(id => ({ id, r: members(id).length ? S.nations[id].roundRight / members(id).length : 0 }));
    const top = Math.max(...rates.map(x => x.r));
    if (top > 0) for (const x of rates.filter(x => x.r === top)) { S.nations[x.id].power += 6; nlog(x.id, '📚 지식왕! 이번 라운드 공부방 1등 → 국력 +6', 'good'); news(`📚 ${S.round}라운드 지식왕: ${nname(x.id)} (한 사람당 정답 ${x.r.toFixed(1)}개)`, 'good'); }
  }
  let disaster = 0;
  if (S.earth < 25) disaster = -10; else if (S.earth < 50) disaster = -5;
  if (disaster) {
    for (const nid of NATION_IDS) { S.nations[nid].power += disaster; nlog(nid, `🌪️ 기후 재난! 지구 환경이 나빠져 모든 나라 국력 ${disaster}`, 'bad'); }
    news(`🌪️ 지구 환경 게이지가 ${S.earth}까지 떨어져 기후 재난이 일어났어요. 모든 나라 국력 ${disaster}`, 'bad');
  }
  for (const nid of NATION_IDS) {
    const n = S.nations[nid]; const s = n.snap || snapshot(n);
    n.lastSummary = { round: S.round, power: n.power - s.power, peace: n.peace - s.peace, env: n.env - s.env,
      coops: n.coops - s.coops, peacefulDefs: n.peacefulDefs - s.peacefulDefs, attacks: n.attacks - s.attacks, studyRight: n.studyRight - (s.studyRight || 0) };
  }
  S.phase = 'roundEnd';
  news(`🔔 ${S.round}라운드가 끝났어요.`);
  dirty = true;
}
function score(nid) {
  const n = S.nations[nid];
  const parts = { peace: n.peace, coops: n.coops * 8, peacefulDefs: n.peacefulDefs * 5, env: Math.round(n.env * 0.5), power: Math.round(n.power * 0.3), attacks: -n.attacks * 5,
    knowledge: Math.round(n.studyRight / Math.max(1, members(nid).length) * 4) };
  return { parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}
function finalize() {
  if (S.phase === 'round') throw new Error('먼저 라운드를 끝내 주세요.');
  if (S.phase === 'resolving') throw new Error('정산이 끝날 때까지 잠시 기다려 주세요.');
  const rows = NATION_IDS.map(id => {
    const n = S.nations[id]; const sc = score(id);
    return { id, total: sc.total, parts: sc.parts, raw: { power: n.power, peace: n.peace, env: n.env, coops: n.coops, peacefulDefs: n.peacefulDefs, attacks: n.attacks, heals: n.heals, studyRight: n.studyRight, knowledge: n.knowledge }, members: members(id).map(p => p.name) };
  }).sort((a, b) => b.total - a.total || b.raw.peace - a.raw.peace);
  rows.forEach((r, i) => { r.rank = i + 1; if (i > 0 && r.total === rows[i - 1].total && r.raw.peace === rows[i - 1].raw.peace) r.rank = rows[i - 1].rank; });
  S.final = { rows, earth: S.earth, revealed: 0 }; S.phase = 'final';
  news('🏆 최종 결과 발표!');
  dirty = true;
}

// ───────────────────────── 제안 · 투표 ─────────────────────────
function findCard(p, uid) { return p.cards.find(c => c.uid === uid && !c.used); }
function requireRound() { if (S.phase !== 'round') throw new Error('지금은 행동할 수 없는 시간이에요.'); }
function openProposalsBy(pid) { return Object.values(S.proposals).filter(x => x.by === pid); }

function propose(p, body) {
  const nid = p.nation; if (!nid) throw new Error('아직 나라가 없어요.');
  const n = S.nations[nid]; const kind = body.kind;
  if (openProposalsBy(p.pid).length >= 1 && kind !== 'defend') throw new Error('내가 낸 제안이 아직 투표 중이에요. 결과가 나온 뒤 다시 제안해 주세요.');
  const pr = { id: rid(4), nation: nid, kind, by: p.pid, byName: p.name, votes: { [p.pid]: true }, createdAt: now(), expiresAt: now() + PROPOSAL_MS };
  if (kind === 'attack') {
    requireRound();
    if (n.flags.attacked || Object.values(S.proposals).some(x => x.nation === nid && (x.kind === 'attack' || x.kind === 'envAttack'))) throw new Error('공격은 라운드마다 1번, 제안도 하나씩만 할 수 있어요.');
    const c = findCard(p, body.uid); if (!c || !ATK[c.cardId]) throw new Error('내 공격 카드를 골라 주세요.');
    if (!NATION[body.target] || body.target === nid) throw new Error('공격할 나라를 골라 주세요.');
    pr.cardOwner = p.pid; pr.uid = c.uid; pr.cardId = c.cardId; pr.target = body.target;
  } else if (kind === 'envAttack' || kind === 'heal') {
    requireRound();
    const c = n.envCards.find(x => x.uid === body.uid && !x.used);
    if (!c) throw new Error('우리 나라 환경 카드를 골라 주세요.');
    if (Object.values(S.proposals).some(x => x.uid === c.uid)) throw new Error('이 카드는 이미 투표 중이에요.');
    if (kind === 'envAttack') {
      if (!ENVA[c.cardId]) throw new Error('환경 공격 카드가 아니에요.');
      if (n.flags.attacked || Object.values(S.proposals).some(x => x.nation === nid && (x.kind === 'attack' || x.kind === 'envAttack'))) throw new Error('공격은 라운드마다 1번만 할 수 있어요.');
      if (!NATION[body.target] || body.target === nid) throw new Error('대상 나라를 골라 주세요.');
      pr.target = body.target;
    } else if (!ENVD[c.cardId]) throw new Error('환경 해결 카드가 아니에요.');
    pr.uid = c.uid; pr.cardId = c.cardId; pr.envCard = true;
  } else if (kind === 'coop') {
    requireRound();
    if (n.flags.coopProposed || Object.values(S.proposals).some(x => x.nation === nid && x.kind === 'coop')) throw new Error('협력 제안은 라운드마다 1번 할 수 있어요.');
    if (!NATION[body.target] || body.target === nid) throw new Error('협력할 나라를 골라 주세요.');
    if (!D.COOP_TYPES[body.coopType]) throw new Error('협력 종류를 골라 주세요.');
    pr.target = body.target; pr.coopType = body.coopType;
  } else if (kind === 'defend') {
    const d = S.defenses[body.defenseId]; if (!d || d.target !== nid) throw new Error('막을 공격이 없어요.');
    if (Object.values(S.proposals).some(x => x.kind === 'defend' && x.by === p.pid)) throw new Error('내가 낸 방어 제안이 아직 투표 중이에요.');
    let card;
    if (body.env) { card = n.envCards.find(x => x.uid === body.uid && !x.used); if (!card || !ENVD[card.cardId]) throw new Error('환경 해결 카드를 골라 주세요.'); pr.envCard = true; }
    else { card = findCard(p, body.uid); if (!card || !DEF[card.cardId]) throw new Error('내 방어 카드를 골라 주세요.'); pr.cardOwner = p.pid; }
    if (Object.values(S.proposals).some(x => x.uid === card.uid)) throw new Error('이 카드는 이미 투표 중이에요.');
    pr.uid = card.uid; pr.cardId = card.cardId; pr.defenseId = d.id; pr.expiresAt = d.endsAt;
  } else throw new Error('알 수 없는 행동이에요.');
  S.proposals[pr.id] = pr; dirty = true;
  evaluate(pr);
  return pr;
}
function vote(p, prId, yes) {
  const pr = S.proposals[prId]; if (!pr) throw new Error('이미 끝난 투표예요.');
  if (pr.nation !== p.nation) throw new Error('우리 나라 투표가 아니에요.');
  pr.votes[p.pid] = !!yes; dirty = true; evaluate(pr);
}
function cancelProposal(p, prId) {
  const pr = S.proposals[prId]; if (!pr || pr.by !== p.pid) throw new Error('내 제안만 취소할 수 있어요.');
  delete S.proposals[pr.id]; dirty = true;
}
function evaluate(pr) {
  if (!S.proposals[pr.id]) return;
  const online = onlineMembers(pr.nation).map(x => x.pid);
  const n = Math.max(1, online.length); const need = Math.floor(n / 2) + 1;
  const yes = Object.entries(pr.votes).filter(([pid, v]) => v && online.includes(pid)).length;
  const no = Object.entries(pr.votes).filter(([pid, v]) => !v && online.includes(pid)).length;
  if (yes >= need) { delete S.proposals[pr.id]; execute(pr); dirty = true; }
  else if (no > n - need) { delete S.proposals[pr.id]; rejected(pr); dirty = true; }
}
function rejected(pr) {
  if (pr.kind === 'accept') { declineCoop(pr, '거절'); return; }
  nlog(pr.nation, `🗳️ ${pr.byName} 님의 제안(${proposalLabel(pr)})이 반대가 많아 부결되었어요.`);
}
function expireProposal(pr, why) {
  delete S.proposals[pr.id];
  if (pr.kind === 'accept') { declineCoop(pr, '시간 초과'); return; }
  nlog(pr.nation, `⌛ ${pr.byName} 님의 제안(${proposalLabel(pr)}): ${why}`);
}
function proposalLabel(pr) {
  const c = pr.cardId ? ALLCARDS[pr.cardId].name : '';
  switch (pr.kind) {
    case 'attack': return `${nname(pr.target)}에 '${c}' 공격`;
    case 'envAttack': return `${nname(pr.target)}에 환경 공격 '${c}'`;
    case 'heal': return `지구 살리기 '${c}'`;
    case 'coop': return `${nname(pr.target)}에 '${D.COOP_TYPES[pr.coopType].name}' 협력 제안`;
    case 'defend': return `'${c}'(으)로 방어`;
    case 'accept': return `${nname(pr.from)}의 '${D.COOP_TYPES[pr.coopType].name}' 협력 수락`;
  }
  return pr.kind;
}

// ───────────────────────── 실행 ─────────────────────────
function useCard(pr) {
  if (pr.envCard) { const c = S.nations[pr.nation].envCards.find(x => x.uid === pr.uid); if (!c || c.used) return false; c.used = true; return true; }
  const owner = S.players[pr.cardOwner]; const c = owner && owner.cards.find(x => x.uid === pr.uid);
  if (!c || c.used) return false; c.used = true; return true;
}
function execute(pr) {
  const m = mods(); const n = S.nations[pr.nation];
  if (pr.kind === 'attack' || pr.kind === 'envAttack') {
    if (S.phase !== 'round' || n.flags.attacked) { nlog(pr.nation, '공격은 지금 실행할 수 없어요.'); return; }
    if (!useCard(pr)) return;
    const card = ALLCARDS[pr.cardId];
    let atk = card.power;
    if (pr.kind === 'attack') atk += statBonus(pr.nation, card.cat) + ((m.catPower || {})[card.cat] || 0);
    let dPeace = pr.kind === 'attack' ? card.peace : -6;
    dPeace = dPeace * (m.atkPeaceMult || 1) + (m.atkPeaceExtra || 0) + ((card.style === 'hard' || pr.kind === 'envAttack') ? (m.hardAtkPeaceExtra || 0) : 0);
    n.peace += dPeace; n.attacks++; n.flags.attacked = true;
    const d = { id: rid(4), from: pr.nation, target: pr.target, cardId: pr.cardId, cat: card.cat, atk, env: pr.kind === 'envAttack', endsAt: now() + DEFENSE_MS };
    S.defenses[d.id] = d;
    nlog(pr.nation, `⚔️ ${nname(pr.target)}에 '${card.name}'(공격 힘 ${atk}) 사용! 평화 ${dPeace}`, 'bad');
    nlog(pr.target, `🚨 ${nname(pr.nation)}이(가) '${card.name}'(${D.CATS[card.cat].name}, 공격 힘 ${atk})(으)로 공격했어요! 40초 안에 방어를 정하세요.`, 'alert');
    news(`${pr.kind === 'envAttack' ? '☣️' : '⚔️'} ${nname(pr.nation)}이(가) ${nname(pr.target)}에 '${card.name}' ${pr.kind === 'envAttack' ? '환경 공격' : '공격'}을 했어요!`, 'bad');
  } else if (pr.kind === 'heal') {
    if (!useCard(pr)) return;
    const card = ENVD[pr.cardId]; const mult = m.envHealMult || 1;
    const g = card.power * 2 * mult; const pe = 3 + (m.healPeaceExtra || 0);
    S.earth = clamp(S.earth + g, 0, 100); n.env += g; n.peace += pe; n.heals++;
    nlog(pr.nation, `🌱 지구 살리기 '${card.name}': 지구 +${g}, 우리 환경 +${g}, 평화 +${pe}`, 'good');
    news(`🌱 ${nname(pr.nation)}이(가) '${card.name}'(으)로 지구를 살렸어요! 지구 환경 +${g}`, 'good');
  } else if (pr.kind === 'coop') {
    if (S.phase !== 'round') return;
    n.flags.coopProposed = true;
    const offer = { id: rid(4), nation: pr.target, kind: 'accept', by: null, byName: '협력 제안', from: pr.nation, coopType: pr.coopType, votes: {}, createdAt: now(), expiresAt: now() + PROPOSAL_MS };
    S.proposals[offer.id] = offer;
    nlog(pr.nation, `🤝 ${nname(pr.target)}에 '${D.COOP_TYPES[pr.coopType].name}' 협력을 제안했어요. 상대의 대답을 기다려요.`);
    nlog(pr.target, `📨 ${nname(pr.nation)}이(가) '${D.COOP_TYPES[pr.coopType].name}' 협력을 제안했어요! 수락할지 투표하세요.`, 'alert');
  } else if (pr.kind === 'accept') {
    const a = S.nations[pr.from], b = S.nations[pr.nation];
    const key = [pr.from, pr.nation].sort().join('-');
    if (S.coopPairs.includes(key)) { nlog(pr.nation, '이 나라와는 이번 라운드에 이미 협력했어요.'); nlog(pr.from, `${nname(pr.nation)}와(과)는 이번 라운드에 이미 협력했어요.`); return; }
    S.coopPairs.push(key);
    const pe = 10 + (m.coopPeaceExtra || 0); const po = 5 + (m.coopPowerExtra || 0);
    let extra = '';
    for (const x of [a, b]) { x.peace += pe; x.power += po; x.coops++; }
    if (pr.coopType === 'env') {
      const g = 5 + (m.coopEnvEarth || 0); S.earth = clamp(S.earth + g, 0, 100);
      const e = m.coopEnvEarth ? 5 : 0; if (e) { a.env += e; b.env += e; }
      extra = `, 지구 +${g}${e ? `, 환경 +${e}` : ''}`;
    }
    const t = D.COOP_TYPES[pr.coopType];
    nlog(pr.from, `🤝 ${nname(pr.nation)}와(과) '${t.name}' 협력 성공! 평화 +${pe}, 국력 +${po}${extra}`, 'good');
    nlog(pr.nation, `🤝 ${nname(pr.from)}와(과) '${t.name}' 협력 성공! 평화 +${pe}, 국력 +${po}${extra}`, 'good');
    news(`🤝 ${nname(pr.from)}와(과) ${nname(pr.nation)}이(가) ${t.emoji} '${t.name}' 협력을 맺었어요!`, 'good');
  } else if (pr.kind === 'defend') {
    const d = S.defenses[pr.defenseId]; if (!d) return;
    if (!useCard(pr)) return;
    resolveDefense(d, pr.cardId);
  }
}
function declineCoop(pr, why) {
  const a = S.nations[pr.from]; a.peace += 2;
  nlog(pr.from, `📭 ${nname(pr.nation)}이(가) 협력을 받아들이지 않았어요(${why}). 그래도 먼저 손 내민 덕분에 평화 +2`);
  nlog(pr.nation, `📭 ${nname(pr.from)}의 협력 제안을 받아들이지 않았어요(${why}).`);
  dirty = true; maybeFinalizeRound();
}
function resolveDefense(d, defCardId) {
  delete S.defenses[d.id];
  const A = S.nations[d.from], T = S.nations[d.target]; const m = mods();
  let def = 0, card = null, peaceful = false;
  if (defCardId) {
    card = ALLCARDS[defCardId];
    def = card.power;
    if (card.type === 'defense') def += statBonus(d.target, card.cat) + ((m.catPower || {})[card.cat] || 0);
    if (card.cat === d.cat) def += 2;
    peaceful = card.style === 'peace';
    T.defs++;
  }
  const dmg = Math.max(0, d.atk - def);
  const atkCard = ALLCARDS[d.cardId];
  let msg = card ? `🛡️ '${card.name}'(방어 힘 ${def})(으)로 '${atkCard.name}'(공격 힘 ${d.atk})을(를) 막았어요.` : `💥 방어하지 못했어요. '${atkCard.name}'(공격 힘 ${d.atk})`;
  if (peaceful) { const pe = 5 + (m.peacefulDefExtra || 0); T.peace += pe; T.peacefulDefs++; msg += ` 평화적 해결 평화 +${pe}.`; }
  if (card && dmg === 0) { T.peace += 3; msg += ' 완벽 방어 평화 +3.'; }
  if (d.env) {
    const envLoss = dmg * 3, powLoss = dmg * 2;
    T.env -= envLoss; T.power -= powLoss;
    S.earth = clamp(S.earth - 5, 0, 100);
    msg += ` 환경 −${envLoss}, 국력 −${powLoss}.`;
    nlog(d.target, msg, dmg ? 'bad' : 'good');
    nlog(d.from, `☣️ ${nname(d.target)} 결과: ${card ? `'${card.name}'(으)로 방어, ` : '방어 실패, '}상대 환경 −${envLoss}.`);
    const chance = m.boomerang || 0.5;
    if (Math.random() < chance) {
      for (const nid of NATION_IDS) { S.nations[nid].env -= 5; nlog(nid, `🪃 환경 부메랑! ${nname(d.from)}의 '${atkCard.name}' 오염이 온 지구로 퍼졌어요. 환경 −5`, 'bad'); }
      S.earth = clamp(S.earth - 10, 0, 100);
      news(`🪃 부메랑! ${nname(d.from)}이(가) 일으킨 오염이 모든 나라에 퍼졌어요. 지구 환경 −10`, 'bad');
    } else news(`🌫️ ${nname(d.target)}에 오염이 생겼어요. 지구 환경 −5`, 'bad');
  } else {
    const loss = dmg * 4, gain = Math.floor(loss / 2);
    T.power -= loss; A.power += gain;
    msg += ` 국력 −${loss}.`;
    nlog(d.target, msg, dmg ? 'bad' : 'good');
    nlog(d.from, `⚔️ ${nname(d.target)} 결과: ${card ? `상대가 '${card.name}'(으)로 방어, ` : '상대가 막지 못함, '}우리 국력 +${gain}.`);
  }
  news(card ? `🛡️ ${nname(d.target)}이(가) '${card.name}'(으)로 ${dmg === 0 ? '공격을 완전히 막았어요!' : '공격을 일부 막았어요.'}` : `💥 ${nname(d.target)}이(가) 공격을 막지 못했어요.`, card ? 'good' : 'bad');
  for (const pr of Object.values(S.proposals)) if (pr.defenseId === d.id) delete S.proposals[pr.id];
  dirty = true; maybeFinalizeRound();
}

// ───────────────────────── 미니게임 ─────────────────────────
function miniZone(nid) { const t = NATION[nid].stats.tech; return (t >= 8 ? 0.22 : t >= 6 ? 0.18 : 0.14) + (mods().miniBonus || 0); }
function startMini(p) {
  requireRound(); const nid = p.nation; const n = S.nations[nid];
  if (n.envGot >= MAX_ENV_CARDS) throw new Error('환경 카드는 나라당 3장까지만 얻을 수 있어요.');
  if (n.flags.miniTried) throw new Error('미니게임은 라운드마다 1번 도전할 수 있어요.');
  const on = onlineMembers(nid); if (!on.length) throw new Error('접속한 구성원이 없어요.');
  const chosen = pick(on); n.flags.miniTried = true;
  S.minigames[nid] = { nation: nid, pid: chosen.pid, name: chosen.name, zone: miniZone(nid), speed: 0.9 + Math.random() * 0.3, endsAt: now() + MINIGAME_MS, by: p.name };
  nlog(nid, `🎯 ${p.name} 님이 환경 미니게임에 도전! 무작위로 ${chosen.name} 님이 뽑혔어요.`);
  dirty = true;
}
function finishMini(p, hits) {
  const mg = S.minigames[p.nation]; if (!mg || mg.pid !== p.pid) throw new Error('지금 내 미니게임이 없어요.');
  delete S.minigames[p.nation];
  hits = clamp(Number(hits) || 0, 0, 3); const n = S.nations[p.nation];
  if (hits >= 2) {
    const isAtk = Math.random() < 0.5; const card = pick(isAtk ? D.ENV_ATTACK_CARDS : D.ENV_DEFENSE_CARDS);
    n.envCards.push({ uid: rid(4), cardId: card.id, used: false }); n.envGot++;
    nlog(p.nation, `🎉 ${p.name} 님이 미니게임 성공(${hits}/3)! 환경 ${isAtk ? '공격' : '해결'} 카드 '${card.name}' 획득 (${n.envGot}/3)`, 'good');
    news(`🎯 ${nname(p.nation)}이(가) 환경 카드를 얻었어요.`);
    dirty = true; return { success: true, card: ALLCARDS[card.id] };
  }
  nlog(p.nation, `😢 ${p.name} 님의 미니게임 실패(${hits}/3). 다음 라운드에 다시 도전해요.`);
  dirty = true; return { success: false };
}

// ───────────────────────── 주기 작업 ─────────────────────────
setInterval(() => {
  const t = now();
  for (const pr of Object.values(S.proposals)) {
    if (pr.kind === 'defend') continue;
    if (t > pr.expiresAt) expireProposal(pr, '60초 안에 과반수가 모이지 않아 취소되었어요.'), dirty = true;
    else evaluate(pr); // 접속 인원이 바뀌었을 때 다시 계산
  }
  for (const d of Object.values(S.defenses)) if (t > d.endsAt) resolveDefense(d, null);
  for (const mg of Object.values(S.minigames)) {
    if (t > mg.endsAt) { delete S.minigames[mg.nation]; nlog(mg.nation, `⌛ ${mg.name} 님의 미니게임 시간이 끝났어요(실패).`); dirty = true; }
    else if (!isOnline(mg.pid)) { // 뽑힌 학생 접속이 끊기면 다른 구성원으로 다시 뽑기
      const on = onlineMembers(mg.nation);
      if (on.length) { const c = pick(on); Object.assign(mg, { pid: c.pid, name: c.name, endsAt: t + MINIGAME_MS }); nlog(mg.nation, `🔁 접속이 끊겨 ${c.name} 님이 대신 미니게임에 도전해요.`); dirty = true; }
    }
  }
  if (S.phase === 'round' && t >= S.roundEndsAt) endRound();
  if (S.phase === 'resolving') maybeFinalizeRound();
  if (dirty) broadcast();
}, 1000);
setInterval(save, 3000);

// ───────────────────────── 화면별 상태 ─────────────────────────
function cardView(c) { const k = ALLCARDS[c.cardId]; return { uid: c.uid, used: c.used, ...k, topic: D.CAT_TOPIC[k.cat], bonus: undefined }; }
function publicBase() {
  const ev = S.eventId ? EVENTS[S.eventId] : null;
  return {
    phase: S.phase, round: S.round, rounds: S.settings.rounds, roundEndsAt: S.roundEndsAt, serverNow: now(), earth: S.earth,
    nationLocked: S.nationLocked, maxPerNation: S.settings.maxPerNation,
    event: ev && S.phase !== 'final' ? { id: ev.id, title: ev.title, emoji: ev.emoji, text: ev.text, effect: ev.effect, link: ev.link } : null,
    nations: D.NATIONS.map(n => ({ ...n, count: members(n.id).length, names: members(n.id).map(p => p.name) })),
    news: S.news.slice(-40),
    final: S.phase === 'final' ? S.final : null,
  };
}
function studentView(p) {
  const v = publicBase();
  v.me = { pid: p.pid, name: p.name, nation: p.nation, cards: p.cards.map(cardView) };
  if (p.quiz) {
    const i = p.quiz.answers.length;
    v.me.quiz = { done: p.quiz.done, index: i, total: 4,
      current: !p.quiz.done ? { q: D.QUIZ[p.quiz.qs[i]].q, o: (p.quiz.perms ? p.quiz.perms[i] : [0, 1, 2, 3]).map(k => D.QUIZ[p.quiz.qs[i]].o[k]), type: p.quiz.types[i] } : null,
      results: p.quiz.answers.map((a, k) => ({ correct: a.correct, q: D.QUIZ[p.quiz.qs[k]].q, answer: D.QUIZ[p.quiz.qs[k]].o[D.QUIZ[p.quiz.qs[k]].a], explain: D.QUIZ[p.quiz.qs[k]].e, card: ALLCARDS[a.cardId] })) };
  }
  if (p.nation && S.phase === 'round') {
    if (!p.study || p.study.round !== S.round) makeStudy(p);
    const st = p.study, i = st.answers.length;
    v.me.study = { total: st.qs.length, index: i, done: i >= st.qs.length,
      current: i < st.qs.length ? { q: D.QUIZ[st.qs[i]].q, o: st.perms[i].map(k => D.QUIZ[st.qs[i]].o[k]), topic: D.QUIZ[st.qs[i]].t } : null,
      right: st.answers.filter(a => a.correct).length };
  }
  if (p.nation) {
    const n = S.nations[p.nation];
    const on = onlineMembers(p.nation).map(x => x.pid);
    v.my = {
      id: n.id, power: n.power, peace: n.peace, env: n.env, coops: n.coops, peacefulDefs: n.peacefulDefs, attacks: n.attacks, heals: n.heals,
      envGot: n.envGot, flags: n.flags, knowledge: n.knowledge, studyRight: n.studyRight, studyTotal: n.studyTotal, memberCount: members(p.nation).length,
      kbonus: Object.fromEntries(Object.keys(D.TOPICS).map(t => [t, Math.min(KNOW_MAX_BONUS, Math.floor((n.knowledge[t] || 0) / KNOW_PER_LEVEL))])), needed: needed(p.nation), online: on.length,
      bonus: Object.fromEntries(Object.keys(D.CATS).map(c => [c, statBonus(p.nation, c)])), miniZone: miniZone(p.nation),
      members: members(p.nation).map(x => ({ pid: x.pid, name: x.name, online: on.includes(x.pid), cards: x.cards.map(cardView) })),
      envCards: n.envCards.map(cardView),
      proposals: Object.values(S.proposals).filter(x => x.nation === p.nation).map(x => ({
        id: x.id, kind: x.kind, by: x.by, byName: x.byName, label: proposalLabel(x), expiresAt: x.expiresAt, defenseId: x.defenseId,
        yes: Object.entries(x.votes).filter(([k, val]) => val && on.includes(k)).length,
        no: Object.entries(x.votes).filter(([k, val]) => !val && on.includes(k)).length,
        myVote: x.votes[p.pid], card: x.cardId ? ALLCARDS[x.cardId] : null })),
      defenses: Object.values(S.defenses).filter(d => d.target === p.nation).map(d => ({ id: d.id, from: d.from, cat: d.cat, atk: d.atk, env: d.env, endsAt: d.endsAt, card: ALLCARDS[d.cardId] })),
      outgoing: Object.values(S.defenses).filter(d => d.from === p.nation).map(d => ({ target: d.target, endsAt: d.endsAt })),
      minigame: S.minigames[p.nation] ? { pid: S.minigames[p.nation].pid, name: S.minigames[p.nation].name, zone: S.minigames[p.nation].zone, speed: S.minigames[p.nation].speed, endsAt: S.minigames[p.nation].endsAt } : null,
      log: n.log.slice(-40), summary: n.lastSummary,
    };
  }
  return v;
}
function hostView() {
  const v = publicBase();
  v.settings = S.settings; v.hostKey = S.hostKey;
  v.players = Object.values(S.players).map(p => ({ pid: p.pid, name: p.name, nation: p.nation, online: isOnline(p.pid), quizDone: !!(p.quiz && p.quiz.done), answered: p.quiz ? p.quiz.answers.length : 0, correct: p.quiz ? p.quiz.answers.filter(a => a.correct).length : 0 }));
  v.pendingDefenses = Object.keys(S.defenses).length;
  v.pendingAccepts = Object.values(S.proposals).filter(p => p.kind === 'accept').length;
  v.lanUrls = lanUrls();
  v.event = S.eventId && S.phase !== 'final' ? EVENTS[S.eventId] : null;
  v.final = S.final;
  return v;
}
function scoresView() { return NATION_IDS.map(id => { const n = S.nations[id]; return { id, ...score(id), raw: { power: n.power, peace: n.peace, env: n.env, coops: n.coops, peacefulDefs: n.peacefulDefs, attacks: n.attacks, studyRight: n.studyRight } }; }); }

// ───────────────────────── 실시간 전송 (SSE) ─────────────────────────
let bTimer = null;
function broadcast() {
  dirty = true;
  if (bTimer) return;
  bTimer = setTimeout(() => {
    bTimer = null;
    for (const [res, c] of clients) {
      try {
        let v;
        if (c.host) v = hostView();
        else { const p = S.players[c.pid]; if (!p) { res.write(`event: kicked\ndata: {}\n\n`); continue; } v = studentView(p); }
        res.write(`data: ${JSON.stringify(v)}\n\n`);
      } catch (_) { /* 연결 끊김 */ }
    }
  }, 120);
}
setInterval(() => { for (const res of clients.keys()) { try { res.write(': ping\n\n'); } catch (_) {} } }, 15000);

function lanUrls() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
    if (a.family === 'IPv4' && !a.internal) out.push({ name, url: `http://${a.address}:${PORT}` });
  }
  const score = u => (/^http:\/\/192\.168\./.test(u.url) ? 0 : /^http:\/\/10\./.test(u.url) ? 1 : /^http:\/\/172\./.test(u.url) ? 2 : 3);
  return out.sort((a, b) => score(a) - score(b));
}

// ───────────────────────── HTTP ─────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
function sendJSON(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = ''; req.on('data', c => { b += c; if (b.length > 1e5) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(new Error('잘못된 요청')); } });
  });
}
function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  if (pathname === '/host') pathname = '/host.html';
  const fp = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!fp.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('없는 페이지예요.'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(data);
  });
}
function hostAction(b) {
  switch (b.type) {
    case 'phase':
      if (b.phase === 'quiz') { S.phase = 'quiz'; for (const p of Object.values(S.players)) startQuiz(p); news('🃏 캐릭터 만들기 퀴즈가 시작되었어요!'); }
      else if (b.phase === 'nation') { S.phase = 'nation'; for (const p of Object.values(S.players)) startQuiz(p); news('🏳️ 나라를 골라 주세요! 나라마다 최대 ' + S.settings.maxPerNation + '명, 선착순이에요.'); }
      else if (b.phase === 'lobby') S.phase = 'lobby';
      break;
    case 'lockNations': lockNations(); break;
    case 'startRound': if (S.phase === 'round' || S.phase === 'resolving') throw new Error('라운드가 진행 중이에요.'); startRound(); break;
    case 'endRound': endRound(); break;
    case 'addTime': if (S.phase === 'round') S.roundEndsAt = Math.max(now() + 10000, S.roundEndsAt + Number(b.sec || 60) * 1000); break;
    case 'finalize': finalize(); break;
    case 'reveal': if (S.final) S.final.revealed = clamp(Number(b.n) || 0, 0, 4); break;
    case 'settings':
      if (b.rounds) S.settings.rounds = clamp(Number(b.rounds), Math.max(1, S.round), 8);
      if (b.actionSec) S.settings.actionSec = clamp(Number(b.actionSec), 60, 900);
      if (b.maxPerNation) S.settings.maxPerNation = clamp(Number(b.maxPerNation), 1, 12);
      break;
    case 'kick': { const p = S.players[b.pid]; if (p) { delete S.players[b.pid]; for (const pr of Object.values(S.proposals)) if (pr.by === b.pid) delete S.proposals[pr.id]; } break; }
    case 'move': { const p = S.players[b.pid]; if (p && NATION[b.nation]) p.nation = b.nation; break; }
    case 'reset': { const key = S.hostKey; S = freshState(key); for (const [res, c] of clients) if (!c.host) { try { res.write('event: kicked\ndata: {}\n\n'); } catch (_) {} } break; }
    case 'scores': return { scores: scoresView() };
    default: throw new Error('알 수 없는 명령');
  }
  dirty = true; broadcast(); return { ok: true };
}
function playerAction(p, b) {
  let out = { ok: true };
  switch (b.type) {
    case 'answer': out = answerQuiz(p, b.choice); break;
    case 'study': out = answerStudy(p, b.choice); break;
    case 'nation': chooseNation(p, b.nation); break;
    case 'propose': propose(p, b); break;
    case 'vote': vote(p, b.id, b.yes); break;
    case 'cancel': cancelProposal(p, b.id); break;
    case 'mini': startMini(p); break;
    case 'miniResult': out = finishMini(p, b.hits); break;
    default: throw new Error('알 수 없는 행동');
  }
  broadcast(); return out;
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/stream') {
      const token = u.searchParams.get('token'), key = u.searchParams.get('key');
      let c;
      if (key) { if (key !== S.hostKey) return sendJSON(res, 403, { error: '교사용 열쇠가 맞지 않아요.' }); c = { host: true, pid: null }; }
      else { const p = Object.values(S.players).find(x => x.token === token); if (!p) return sendJSON(res, 404, { error: 'unknown' }); c = { host: false, pid: p.pid }; }
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 2000\n\n');
      clients.set(res, c); broadcast();
      req.on('close', () => { clients.delete(res); broadcast(); });
      return;
    }
    if (req.method === 'POST' && u.pathname === '/api/join') {
      const b = await readBody(req); const p = join(b.name, b.token); broadcast();
      return sendJSON(res, 200, { token: p.token, pid: p.pid, name: p.name });
    }
    if (req.method === 'POST' && u.pathname === '/api/action') {
      const b = await readBody(req); const p = Object.values(S.players).find(x => x.token === b.token);
      if (!p) return sendJSON(res, 404, { error: '다시 입장해 주세요.' });
      return sendJSON(res, 200, playerAction(p, b));
    }
    if (req.method === 'POST' && u.pathname === '/api/host') {
      const b = await readBody(req); if (b.key !== S.hostKey) return sendJSON(res, 403, { error: '교사용 열쇠가 맞지 않아요.' });
      return sendJSON(res, 200, hostAction(b));
    }
    if (u.pathname === '/healthz') return sendJSON(res, 200, { ok: true });
    if (u.pathname === '/api/check') { const t = u.searchParams.get('token'); return sendJSON(res, Object.values(S.players).some(x => x.token === t) ? 200 : 404, {}); }
    if (u.pathname === '/api/data') return sendJSON(res, 200, { cats: D.CATS, stats: D.STAT_NAMES, coop: D.COOP_TYPES, rules: D.RULES, reflection: D.REFLECTION, nations: D.NATIONS, topics: D.TOPICS, catTopic: D.CAT_TOPIC });
    if (u.pathname === '/api/cards') return sendJSON(res, 200, { attack: D.ATTACK_CARDS, defense: D.DEFENSE_CARDS, envAttack: D.ENV_ATTACK_CARDS, envDefense: D.ENV_DEFENSE_CARDS });
    if (req.method === 'GET') return serveStatic(req, res, decodeURIComponent(u.pathname));
    res.writeHead(405); res.end();
  } catch (e) {
    sendJSON(res, 400, { error: e.message || '오류' });
  }
});

if (require.main === module) {
  load();
  server.listen(PORT, '0.0.0.0', () => {
    const base = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : `http://localhost:${PORT}`);
    const hostUrl = `${base}/host?key=${S.hostKey}`;
    console.log('\n🌍 지구 평화 회의 서버가 켜졌어요!');
    console.log(`👩‍🏫 교사용 화면: ${hostUrl}`);
    for (const l of lanUrls()) console.log(`📱 학생 접속 주소(같은 와이파이): ${l.url}   [${l.name}]`);
    console.log('   (서버 창을 닫으면 게임이 멈춰요. 게임 상태는 data/save.json 에 자동 저장돼요.)\n');
    if (!process.env.NO_OPEN) {
      const cmd = process.platform === 'win32' ? `start "" "${hostUrl}"` : process.platform === 'darwin' ? `open "${hostUrl}"` : `xdg-open "${hostUrl}"`;
      require('child_process').exec(cmd, () => {});
    }
  });
}
module.exports = { server, _state: () => S };
