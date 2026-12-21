'use strict';
// 학생 화면
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// 주소 끝에 ?test 를 붙이면 탭마다 다른 학생으로 입장(교사 혼자 시험할 때)
const STORE = new URLSearchParams(location.search).has('test') ? sessionStorage : localStorage;
let TOKEN = STORE.getItem('pg_token');
let DATA = null, V = null, OFFSET = 0, ES = null;
const UI = { tab: 'home', sheet: null, feedback: null, busy: false, lastAlertCount: 0, seenNews: 0 };

async function api(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || '연결 오류');
  return j;
}
async function act(body) {
  try { return await api('/api/action', { token: TOKEN, ...body }); }
  catch (e) { toast(e.message, true); if (e.message.includes('다시 입장')) logout(); return null; }
}
function toast(msg, err) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}
function logout() { STORE.removeItem('pg_token'); TOKEN = null; if (ES) ES.close(); ES = null; V = null; render(); }
const srvNow = () => Date.now() + OFFSET;
const left = t => Math.max(0, Math.ceil((t - srvNow()) / 1000));
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const NAT = id => V && V.nations.find(n => n.id === id);
const nlabel = id => { const n = NAT(id); return n ? `${n.emoji} ${n.name}` : ''; };

// ───── 연결 ─────
function connect() {
  if (ES) ES.close();
  ES = new EventSource('/api/stream?token=' + encodeURIComponent(TOKEN));
  ES.onmessage = e => {
    V = JSON.parse(e.data); OFFSET = V.serverNow - Date.now();
    render(); setConn(true);
  };
  ES.addEventListener('kicked', () => { toast('선생님이 게임을 새로 시작했어요. 다시 입장해 주세요.'); logout(); });
  ES.onerror = () => {
    setConn(false);
    // 서버가 우리 토큰을 모르면(새 게임) 다시 입장
    fetch('/api/check?token=' + encodeURIComponent(TOKEN)).then(r => { if (r.status === 404) logout(); }).catch(() => {});
  };
}
function setConn(ok) { const el = $('#conn'); if (el) el.innerHTML = ok ? '' : '<span class="pill red">연결 중…</span>'; }

// ───── 공통 조각 ─────
function stars(c) { return c.grade === 'S' ? '★★★' : c.grade === 'W' ? '★' : ''; }
function typeName(c) { return { attack: '⚔️ 공격권', defense: '🛡️ 방어권', envAttack: '☣️ 환경 공격', envDefense: '🌱 환경 해결' }[c.type]; }
function styleName(c) {
  if (c.type === 'attack') return c.style === 'hard' ? '강경 공격' : '평화적 압박';
  if (c.type === 'defense') return c.style === 'peace' ? '🕊️ 평화적 해결' : '🧱 스스로 지키기';
  if (c.type === 'envDefense') return '🕊️ 평화적 해결';
  return '🪃 부메랑 주의';
}
function topicBadge(c) {
  const t = c.topic && DATA.topics && DATA.topics[c.topic]; if (!t) return '';
  const k = V.my && V.my.knowledge ? V.my.knowledge[c.topic] || 0 : 0, b = V.my && V.my.kbonus ? V.my.kbonus[c.topic] || 0 : 0;
  return `<div class="small tbadge">📚 ${t.emoji} ${esc(t.name)} 지식 ${k}${b ? ` → 힘 +${b}` : ''}</div>`;
}
function cardHTML(c, opts = {}) {
  const cat = DATA.cats[c.cat] || {};
  const bonus = V.my && V.my.bonus && c.type !== 'envAttack' && c.type !== 'envDefense' ? V.my.bonus[c.cat] : 0;
  const peace = c.type === 'attack' ? `<span class="pill red">평화 ${c.peace}</span>` : (c.style === 'peace' ? '<span class="pill green">평화 +5</span>' : '');
  return `<div class="gcard ${c.type} ${c.used ? 'used' : ''} ${opts.sel ? 'sel' : ''}" ${opts.click ? `onclick="${opts.click}"` : ''}>
    <div class="meta"><span>${typeName(c)}</span><span class="stars">${stars(c)}</span></div>
    <div class="nm">${esc(c.name)}</div>
    <div class="row small"><span class="pill gray">${cat.emoji || ''} ${cat.name || ''}</span><span class="power">${c.power}${bonus ? `<small style="font-size:.55em;color:var(--green)">+${bonus}</small>` : ''}</span></div>
    <div class="ds">${esc(c.desc)}</div>
    ${topicBadge(c)}
    <div class="row small" style="margin-top:4px">${peace}<span class="muted">${styleName(c)}</span></div>
    ${opts.owner ? `<div class="small muted" style="margin-top:4px">👤 ${esc(opts.owner)}</div>` : ''}
  </div>`;
}
function earthHTML() {
  const e = V.earth; const col = e >= 60 ? 'var(--green)' : e >= 40 ? 'var(--gold)' : 'var(--red)';
  return `<div class="panel"><div class="earth"><b>🌍 지구 환경</b><div class="bar"><i style="width:${e}%;background:${col}"></i></div><b>${e}</b></div>
    <div class="small muted">모든 나라가 함께 쓰는 지구예요. 50 아래로 떨어지면 라운드 끝에 모든 나라가 기후 재난을 겪어요.</div></div>`;
}
function eventHTML() {
  const ev = V.event; if (!ev) return '';
  return `<div class="event"><div class="small" style="opacity:.8">${V.round}라운드 국제 상황</div><div class="t">${ev.emoji} ${esc(ev.title)}</div><div>${esc(ev.text)}</div><div class="eff">📌 ${esc(ev.effect)}</div><div class="link">📖 교과서: ${esc(ev.link)}</div></div>`;
}
function statsHTML(n) {
  return Object.entries(DATA.stats).map(([k, nm]) => `<div class="stat"><span>${nm}</span><div class="bar"><i style="width:${n.stats[k] * 10}%;background:${n.color}"></i></div><b>${n.stats[k]}</b></div>`).join('');
}

// ───── 화면 그리기 ─────
function render() {
  const app = $('#app');
  if (!TOKEN) { $('#top').innerHTML = ''; $('#tabs').innerHTML = ''; $('#sheet').innerHTML = ''; app.innerHTML = joinHTML(); return; }
  if (!V || !DATA) return;
  topbar();
  const me = V.me; const ph = V.phase;
  if (UI.feedback) { app.innerHTML = feedbackHTML(); $('#tabs').innerHTML = ''; return; }
  if (ph === 'lobby') { app.innerHTML = lobbyHTML(); $('#tabs').innerHTML = ''; }
  else if (me.quiz && !me.quiz.done) { app.innerHTML = quizHTML(); $('#tabs').innerHTML = ''; }
  else if (ph === 'quiz' || (ph === 'nation' && !V.nationLocked) || !me.nation) { app.innerHTML = prepHTML(); $('#tabs').innerHTML = ''; }
  else { tabsBar(); app.innerHTML = UI.tab === 'study' ? studyTab() : UI.tab === 'cards' ? cardsTab() : UI.tab === 'news' ? newsTab() : UI.tab === 'rules' ? rulesHTML() : homeTab(); }
  renderSheet(); miniCheck(); tick();
}
function topbar() {
  const me = V.me; const n = me.nation ? NAT(me.nation) : null;
  const timer = V.phase === 'round' ? `<span class="timer" data-ends="${V.roundEndsAt}"></span>` : V.phase === 'resolving' ? '<span class="pill gold">정산 중</span>' : '';
  $('#top').innerHTML = `<div class="topbar"><span class="who">${esc(me.name)} ${n ? `· ${n.emoji} ${esc(n.name)}` : ''}</span><span id="conn"></span><span>${V.round ? `R${V.round}/${V.rounds}` : ''} ${timer}</span></div>`;
}
function tabsBar() {
  const my = V.my; const alerts = my ? my.defenses.length + my.proposals.filter(p => p.myVote === undefined).length : 0;
  const t = (id, label, dot) => `<button class="${UI.tab === id ? 'on' : ''}" onclick="UI.tab='${id}';render();window.scrollTo(0,0)">${label}${dot ? '<span class="dot"></span>' : ''}</button>`;
  $('#tabs').innerHTML = `<div class="tabs">${t('home', '🏛️ 회의실', alerts && UI.tab !== 'home')}${t('study', '📚 공부방', V.phase === 'round' && V.me.study && !V.me.study.done && UI.tab !== 'study')}${t('cards', '🃏 카드')}${t('news', '📰 뉴스', V.news.length > UI.seenNews && UI.tab !== 'news')}${t('rules', '📖 규칙')}</div>`;
  if (UI.tab === 'news') UI.seenNews = V.news.length;
  if (alerts > UI.lastAlertCount && navigator.vibrate) navigator.vibrate(200);
  UI.lastAlertCount = alerts;
}
function joinHTML() {
  return `<div class="panel center" style="margin-top:30px"><div style="font-size:3em">🌍🕊️</div><h1>지구 평화 회의</h1>
    <p class="muted">경쟁 속에서도 협력하는 나라가 이기는 게임</p>
    <input id="nm" maxlength="12" placeholder="이름 (예: 3번 김지구)" onkeydown="if(event.key==='Enter')doJoin()">
    <button style="width:100%;margin-top:10px" onclick="doJoin()">입장하기</button></div>`;
}
async function doJoin() {
  const name = $('#nm').value.trim(); if (!name) return toast('이름을 입력해 주세요.', true);
  try { const j = await api('/api/join', { name }); TOKEN = j.token; STORE.setItem('pg_token', TOKEN); connect(); }
  catch (e) { toast(e.message, true); }
}
function lobbyHTML() {
  return `<div class="panel center"><div style="font-size:2.4em">⏳</div><h2>${esc(V.me.name)} 님, 환영해요!</h2><p>선생님이 시작할 때까지 규칙을 읽어 보세요.</p></div>${rulesHTML()}`;
}
function quizHTML() {
  const q = V.me.quiz; const c = q.current;
  return `<div class="panel"><div class="row"><span class="pill">캐릭터 만들기 ${q.index + 1}/4</span><span class="pill ${c.type === 'A' ? 'red' : ''}">${c.type === 'A' ? '⚔️ 공격권' : '🛡️ 방어권'} 카드가 걸린 문제</span></div>
    <div class="quizq">Q${q.index + 1}. ${esc(c.q)}</div>
    <div class="opts">${c.o.map((o, i) => `<button ${UI.busy ? 'disabled' : ''} onclick="answer(${i})">${i + 1}. ${esc(o)}</button>`).join('')}</div>
    <div class="small muted">맞히면 강한 카드(★★★), 틀려도 약한 카드(★)를 받아요.</div></div>`;
}
async function answer(i) {
  if (UI.busy) return; UI.busy = true; render();
  const q = V.me.quiz.current;
  const r = await act({ type: 'answer', choice: i }); UI.busy = false;
  if (r) UI.feedback = { ...r, choice: i, q }; render();
}
function feedbackHTML() {
  const f = UI.feedback;
  return `<div class="panel"><div class="quizq">${f.correct ? '⭕ 정답이에요!' : '❌ 아쉬워요!'}</div>
    <div class="opts">${f.q.o.map((o, i) => `<button disabled class="${i === f.answer ? 'right' : i === f.choice ? 'wrong' : ''}" style="opacity:1">${i + 1}. ${esc(o)}</button>`).join('')}</div>
    <p>💡 ${esc(f.explain)}</p></div>
    <div class="panel"><h3>🎁 받은 카드</h3>${cardHTML(f.card)}</div>
    <button style="width:100%" onclick="UI.feedback=null;render()">다음 ▶</button>`;
}
function prepHTML() {
  const me = V.me; const done = me.quiz && me.quiz.done;
  let h = '';
  if (done) h += `<div class="panel"><h3>🃏 나의 능력 카드 4장</h3><div class="cards">${me.cards.map(c => cardHTML(c)).join('')}</div>
    <div class="small muted" style="margin-top:6px">퀴즈 ${me.quiz.results.filter(r => r.correct).length}/4 정답</div></div>`;
  if (V.phase === 'nation' && !V.nationLocked) {
    h += `<div class="panel"><h3>🏳️ 나라를 골라 주세요</h3><p class="small muted">나라마다 최대 ${V.maxPerNation}명, 선착순! 마감 전까지는 바꿀 수 있어요. 못 고르면 빈 나라에 자동으로 들어가요.</p>
      <div class="nations">${V.nations.map(n => `<div class="ncard ${me.nation === n.id ? 'mine' : ''}" style="border-top:6px solid ${n.color}">
        <div class="head">${n.emoji} ${esc(n.name)}</div><div class="small muted">${esc(n.desc)}</div>${statsHTML(n)}
        <div class="small">👥 ${n.count}/${V.maxPerNation}명 ${n.names.map(esc).join(', ')}</div>
        <button class="${me.nation === n.id ? 'green' : ''} small" style="width:100%;margin-top:6px" ${n.count >= V.maxPerNation && me.nation !== n.id ? 'disabled' : ''} onclick="act({type:'nation',nation:'${n.id}'})">${me.nation === n.id ? '✔ 우리 나라' : n.count >= V.maxPerNation ? '정원 마감' : '이 나라 선택'}</button></div>`).join('')}</div></div>`;
  } else if (me.nation) {
    const n = NAT(me.nation);
    h = `<div class="panel center" style="border-top:6px solid ${n.color}"><div style="font-size:2.5em">${n.emoji}</div><h2>${esc(n.name)}</h2><p>${esc(n.desc)}</p>${statsHTML(n)}<p class="small">함께하는 친구: ${n.names.map(esc).join(', ')}</p><p class="muted">곧 1라운드가 시작돼요!</p></div>` + h;
  } else {
    h = `<div class="panel center"><h3>⏳ 잠시 기다려 주세요</h3><p class="muted">친구들이 퀴즈를 다 풀면 선생님이 나라 고르기를 시작해요.</p></div>` + h;
  }
  return h;
}

// ───── 회의실 ─────
function homeTab() {
  const my = V.my; const me = V.me; const n = NAT(my.id);
  let h = '';
  if (V.phase === 'final') return finalHTML();
  if (V.phase === 'roundEnd') h += summaryHTML();
  h += missionHTML();
  h += eventHTML();
  // 공격 경보
  for (const d of my.defenses) {
    const mine = me.cards.filter(c => !c.used && c.type === 'defense');
    h += `<div class="alert"><b>🚨 ${nlabel(d.from)}의 ${d.env ? '환경 공격' : '공격'}!</b> <span class="timer" data-ends="${d.endsAt}"></span>
      <div>'${esc(d.card.name)}' · ${DATA.cats[d.cat].emoji} ${DATA.cats[d.cat].name} · 공격 힘 <b>${d.atk}</b></div>
      <div class="small">${d.env ? '🌱 환경 해결 카드로 막으면 +2!' : `같은 분야(${DATA.cats[d.cat].name}) 방어 카드로 막으면 +2!`} 시간 안에 정하지 못하면 피해를 그대로 받아요.</div>
      <button class="red" style="width:100%;margin-top:8px" onclick="openSheet({kind:'defend',defenseId:'${d.id}'})">🛡️ 방어 카드 고르기 ${mine.length ? '' : '(내 카드는 없지만 친구 카드를 볼 수 있어요)'}</button></div>`;
  }
  // 투표
  if (my.proposals.length) {
    h += `<div class="panel"><h3>🗳️ 우리 나라 투표 <span class="small muted">(접속 ${my.online}명 중 ${my.needed}명 찬성이면 통과)</span></h3>`;
    for (const p of my.proposals) {
      const bars = Array.from({ length: my.online }, (_, i) => `<i class="${i < p.yes ? 'y' : i >= my.online - p.no ? 'n' : ''}"></i>`).join('');
      h += `<div class="prop ${p.kind}"><div><b>${p.kind === 'accept' ? '📨 협력 제안이 왔어요!' : `${esc(p.byName)} 님의 제안`}</b> <span class="timer small" data-ends="${p.expiresAt}"></span></div>
        <div>${esc(p.label)}</div>${p.card ? `<div class="small muted">${typeName(p.card)} · 힘 ${p.card.power} · ${styleName(p.card)}</div>` : ''}
        <div class="votebar">${bars}</div><div class="small">찬성 ${p.yes} · 반대 ${p.no} · 필요 ${my.needed}</div>
        <div class="row" style="margin-top:6px">${p.by === me.pid ? `<span class="small muted grow">내가 낸 제안이에요</span><button class="ghost small" onclick="act({type:'cancel',id:'${p.id}'})">취소</button>` :
          `<button class="green grow ${p.myVote === true ? '' : ''}" ${p.myVote === true ? 'disabled' : ''} onclick="act({type:'vote',id:'${p.id}',yes:true})">👍 찬성</button><button class="red grow" ${p.myVote === false ? 'disabled' : ''} onclick="act({type:'vote',id:'${p.id}',yes:false})">👎 반대</button>`}</div></div>`;
    }
    h += '</div>';
  }
  // 미니게임 진행
  if (my.minigame && my.minigame.pid !== me.pid) h += `<div class="panel center">🎯 <b>${esc(my.minigame.name)}</b> 님이 환경 미니게임에 도전 중! 응원해 주세요 📣</div>`;
  // 행동
  if (V.phase === 'round') {
    const f = my.flags || {};
    const myAtk = me.cards.filter(c => !c.used && c.type === 'attack').length;
    const envA = my.envCards.filter(c => !c.used && c.type === 'envAttack').length, envD = my.envCards.filter(c => !c.used && c.type === 'envDefense').length;
    h += `<div class="panel"><h3>🎬 이번 라운드 행동 <span class="small muted">(제안 → 과반수 찬성 → 실행)</span></h3>
      <div class="grid2">
        <button class="red" ${f.attacked || !myAtk ? 'disabled' : ''} onclick="openSheet({kind:'attack'})">⚔️ 공격 제안<br><small>${f.attacked ? '이번 라운드 사용함' : myAtk ? `내 공격권 ${myAtk}장` : '내 공격권 없음'}</small></button>
        <button class="green" ${f.coopProposed ? 'disabled' : ''} onclick="openSheet({kind:'coop'})">🤝 협력 제안<br><small>${f.coopProposed ? '이번 라운드 사용함' : '평화 +10, 국력 +5'}</small></button>
        <button class="purple" ${f.miniTried || my.envGot >= 3 ? 'disabled' : ''} onclick="startMini()">🎯 환경 미니게임<br><small>${my.envGot >= 3 ? '환경 카드 3장 완료' : f.miniTried ? '이번 라운드 도전함' : `무작위 1명 도전 · ${my.envGot}/3장`}</small></button>
        <button class="gold" ${!(envA || envD) ? 'disabled' : ''} onclick="openSheet({kind:'env'})">🌍 환경 카드 쓰기<br><small>${envA || envD ? `해결 ${envD} · 공격 ${envA}` : '미니게임으로 얻어요'}</small></button>
      </div><p class="small muted" style="margin-bottom:0">🕊️ 공격하지 않고 라운드를 마치면 평화 +3! 공격하지 않는 것도 훌륭한 선택이에요.</p></div>`;
  } else if (V.phase === 'resolving') h += `<div class="panel center">⏳ 라운드 정산 중이에요. 남은 방어가 끝나면 결과가 나와요.</div>`;
  else if (V.phase === 'roundEnd' || V.phase === 'nation' || V.phase === 'quiz') h += `<div class="panel center muted">⏳ 선생님이 다음 라운드를 시작할 때까지 우리 나라 작전을 세워 보세요.</div>`;
  // 우리 나라 상태
  h += `<div class="panel" style="border-top:6px solid ${n.color}"><h3>${n.emoji} ${esc(n.name)} 상황판 <span class="small muted">(다른 나라는 볼 수 없어요)</span></h3>
    <div class="grid2"><div>🏰 국력 <b>${my.power}</b></div><div>🕊️ 평화 지수 <b>${my.peace}</b></div><div>🌳 환경 지수 <b>${my.env}</b></div><div>🤝 협력 성공 <b>${my.coops}</b></div>
    <div>🛡️ 평화적 방어 <b>${my.peacefulDefs}</b></div><div>⚔️ 공격 횟수 <b>${my.attacks}</b></div></div>
    <div class="small muted" style="margin-top:6px">구성원: ${my.members.map(m => `<span class="on-dot ${m.online ? 'on' : ''}"></span>${esc(m.name)}`).join(' ')}</div></div>`;
  h += knowledgeHTML();
  h += earthHTML();
  h += `<div class="panel"><h3>📋 우리 나라 기록</h3><div class="log">${my.log.slice(-8).reverse().map(l => `<div class="${l.kind}">${esc(l.text)}</div>`).join('') || '<div class="muted">아직 기록이 없어요.</div>'}</div></div>`;
  return h;
}
// ───── 공부방 · 목표 ─────
function knowledgeHTML() {
  const my = V.my; if (!my || !my.knowledge) return '';
  const rows = Object.entries(DATA.topics).map(([t, info]) => {
    const k = my.knowledge[t] || 0, b = my.kbonus[t] || 0, into = b >= 3 ? 3 : k % 3;
    return `<div class="krow"><span class="kname">${info.emoji} ${esc(info.name)}</span><span class="kpips">${[0, 1, 2].map(i => `<i class="${i < into ? 'on' : ''}"></i>`).join('')}</span><span class="klv">지식 ${k} · 카드 <b>+${b}</b></span></div>`;
  }).join('');
  return `<div class="panel"><h3>📚 우리 나라 지식 (공부할수록 카드가 강해져요)</h3>${rows}<p class="small muted" style="margin:6px 0 0">지식 3개마다 그 주제 카드 힘 +1 (최대 +3). 우리 나라가 지금까지 맞힌 문제: <b>${my.studyRight}</b>개</p></div>`;
}
function missionHTML() {
  const my = V.my, me = V.me; if (!my || V.phase === 'final') return '';
  const st = me.study, f = my.flags || {};
  const ck = (ok, text, go) => `<div class="mrow ${ok ? 'ok' : ''}" ${go ? `onclick="${go}"` : ''}><span class="mbox">${ok ? '✔' : ''}</span><span>${text}</span></div>`;
  const rounding = V.phase === 'round';
  return `<div class="panel mission"><h3>🎯 우리 목표: 교과서를 알수록 강해지고, 평화롭게 협력해서 이겨요!</h3>
    ${rounding ? `<div class="mhead">이번 라운드 할 일</div>
      ${ck(st && st.done, `📚 공부방 문제 풀기 <b>${st ? st.index : 0}/${st ? st.total : 3}</b> (맞히면 우리 나라 카드가 강해져요)`, "UI.tab='study';render()")}
      ${ck(f.attacked || f.coopProposed || f.miniTried, '🗳️ 친구들과 회의해서 <b>협력 · 방어 · 미니게임 · 공격</b> 중 한 가지 정하기')}
      ${ck(!f.attacked, '🕊️ 가능하면 공격 대신 <b>평화적으로 해결</b>하기 (평화 +3)')}`
      : `<div class="small muted">라운드가 시작되면 할 일 목록이 나와요. 지금은 우리 나라 지식과 카드를 확인해 보세요.</div>`}
    <details style="margin-top:6px"><summary class="small">🏆 이기는 방법 3가지</summary><ol class="small" style="margin:6px 0 0;padding-left:20px"><li><b>공부</b>: 공부방 문제를 맞혀 지식을 쌓아요.</li><li><b>힘</b>: 지식이 쌓인 주제의 카드는 공격도 방어도 더 강해요.</li><li><b>협력</b>: 협력·평화적 방어는 큰 점수! 공격은 점수를 깎아요.</li></ol></details></div>`;
}
function studyTab() {
  const me = V.me, st = me.study; let h = '';
  if (V.phase !== 'round' || !st) h += `<div class="panel center"><div style="font-size:2.4em">📚</div><h3>공부방</h3><p class="muted">공부방은 <b>라운드 시간</b>에 열려요. 라운드가 시작되면 문제 ${3}개가 나와요.</p></div>`;
  else if (UI.studyFb) {
    const f = UI.studyFb, t = DATA.topics[f.topic];
    h += `<div class="panel"><div class="quizq">${f.correct ? '⭕ 정답!' : '❌ 아쉬워요'}</div>
      <div class="opts">${f.q.o.map((o, i) => `<button disabled class="${i === f.answer ? 'right' : i === f.choice ? 'wrong' : ''}" style="opacity:1">${i + 1}. ${esc(o)}</button>`).join('')}</div>
      <p>💡 ${esc(f.explain)}</p>
      ${f.correct ? `<div class="pill green">${t.emoji} ${esc(t.name)} 지식 +1 → 우리 나라 카드가 강해져요!</div>` : '<div class="pill gray">틀려도 해설을 읽으면 다음 문제에 도움이 돼요.</div>'}</div>
      <button style="width:100%" onclick="UI.studyFb=null;render()">${f.left ? `다음 문제 ▶ (${f.left}개 남음)` : '확인 ✔'}</button>`;
  } else if (st.done) h += `<div class="panel center"><div style="font-size:2.4em">🎉</div><h3>이번 라운드 공부방 끝!</h3><p>이번 라운드 정답 <b>${st.right}</b> / ${st.total}</p><p class="muted">회의실로 돌아가 친구들과 작전을 세워요. 라운드가 끝나면 한 사람당 정답이 가장 많은 나라가 <b>지식왕</b>이에요.</p><button onclick="UI.tab='home';render()">🏛️ 회의실로 가기</button></div>`;
  else {
    const c = st.current, t = DATA.topics[c.topic];
    h += `<div class="panel"><div class="row"><span class="pill">공부방 ${st.index + 1}/${st.total}</span><span class="pill gold">${t.emoji} ${esc(t.name)}</span></div>
      <div class="quizq">Q. ${esc(c.q)}</div>
      <div class="opts">${c.o.map((o, i) => `<button ${UI.busy ? 'disabled' : ''} onclick="studyAnswer(${i})">${i + 1}. ${esc(o)}</button>`).join('')}</div>
      <div class="small muted">맞히면 ${t.emoji} ${esc(t.name)} 지식이 쌓여서 우리 나라 카드가 강해져요.</div></div>`;
  }
  return h + knowledgeHTML();
}
async function studyAnswer(i) {
  if (UI.busy) return; UI.busy = true; render();
  const q = V.me.study.current; const r = await act({ type: 'study', choice: i }); UI.busy = false;
  if (r) UI.studyFb = { ...r, choice: i, q }; render();
}
function summaryHTML() {
  const s = V.my.summary; if (!s) return '';
  const f = v => `${v > 0 ? '+' : ''}${v}`;
  return `<div class="panel" style="border:3px solid var(--blue)"><h3>📊 ${s.round}라운드 우리 나라 결과</h3>
    <div class="grid2"><div>🏰 국력 <b>${f(s.power)}</b></div><div>🕊️ 평화 <b>${f(s.peace)}</b></div><div>🌳 환경 <b>${f(s.env)}</b></div><div>🤝 협력 <b>${f(s.coops)}</b></div><div>🛡️ 평화적 방어 <b>${f(s.peacefulDefs)}</b></div><div>⚔️ 공격 <b>${f(s.attacks)}</b></div><div>📚 맞힌 문제 <b>${f(s.studyRight || 0)}</b></div></div>
    ${V.round >= V.rounds ? '<p class="center"><b>모든 라운드가 끝났어요! 선생님의 결과 발표를 기다려요 🥁</b></p>' : ''}</div>`;
}
function cardsTab() {
  const my = V.my, me = V.me;
  let h = `<div class="panel"><h3>🃏 내 카드</h3><p class="small muted">초록 숫자는 우리 나라 능력치 보너스예요. 내 카드는 내가 제안해야 쓸 수 있어요.</p><div class="cards">${me.cards.map(c => cardHTML(c)).join('')}</div></div>`;
  h += `<div class="panel"><h3>🌍 우리 나라 환경 카드 (${my.envGot}/3)</h3>${my.envCards.length ? `<div class="cards">${my.envCards.map(c => cardHTML(c)).join('')}</div>` : '<p class="muted small">환경 미니게임에 성공하면 얻어요.</p>'}</div>`;
  h += `<div class="panel"><h3>👥 친구들 카드</h3><p class="small muted">작전 회의에 쓰세요! 친구 카드는 친구가 제안해야 해요.</p>`;
  for (const m of my.members.filter(m => m.pid !== me.pid)) h += `<h4 style="margin:10px 0 4px"><span class="on-dot ${m.online ? 'on' : ''}"></span>${esc(m.name)}</h4><div class="cards">${m.cards.map(c => cardHTML(c)).join('')}</div>`;
  return h + '</div>';
}
function newsTab() {
  return `<div class="panel"><h3>📰 세계 뉴스</h3><p class="small muted">다른 나라의 점수는 비밀이에요. 뉴스로만 짐작할 수 있어요!</p><div class="log">${V.news.slice().reverse().map(n => `<div class="${n.kind}">${esc(n.text)}</div>`).join('')}</div></div>
    ${V.my ? `<div class="panel"><h3>📋 우리 나라 전체 기록</h3><div class="log">${V.my.log.slice().reverse().map(l => `<div class="${l.kind}"><span class="pill gray">R${l.round}</span> ${esc(l.text)}</div>`).join('')}</div></div>` : ''}`;
}
function rulesHTML() {
  return `<div class="panel"><h3>📖 게임 규칙</h3>${DATA.rules.map(r => `<div style="margin:10px 0"><b>${r.title}</b><div class="small">${r.body}</div></div>`).join('')}</div>
    <div class="panel small"><b>나라 능력치 보너스</b><br>군사력→🪖군사, 자원량→💰경제, 기술력→💻기술·정보, 인구수→🗣️외교·여론 카드의 힘이 세져요. (능력치 8 이상 +2, 6~7 +1)</div>`;
}
function finalHTML() {
  const f = V.final; const rows = f.rows; const shown = rows.filter(r => r.rank > rows.length - f.revealed || f.revealed >= rows.length);
  const shownIds = new Set(rows.slice(rows.length - f.revealed).map(r => r.id));
  let h = `<div class="panel center"><div style="font-size:2.5em">🏆</div><h2>최종 결과 발표</h2><p class="muted">협력 능력 지수 = 평화 + 협력×8 + 평화적 방어×5 + 환경×0.5 + 국력×0.3 + 지식 점수 − 공격×5</p></div>`;
  for (const r of rows) {
    const n = NAT(r.id);
    if (!shownIds.has(r.id)) { h += `<div class="rank"><div class="no">?</div><div class="grow muted">두구두구… 🥁</div></div>`; continue; }
    h += `<div class="rank ${r.rank === 1 ? 'first' : ''}" style="border-left:8px solid ${n.color}"><div class="no">${r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : r.rank + '위'}</div>
      <div class="grow"><b>${n.emoji} ${esc(n.name)}</b> ${r.id === V.me.nation ? '<span class="pill">우리 나라</span>' : ''}<div class="power">${r.total}점</div>
      <div class="parts"><span>🕊️ 평화 ${r.parts.peace}</span><span>🤝 협력 ${r.raw.coops}회 (+${r.parts.coops})</span><span>🛡️ 평화적 방어 ${r.raw.peacefulDefs}회 (+${r.parts.peacefulDefs})</span><span>🌳 환경 +${r.parts.env}</span><span>🏰 국력 +${r.parts.power}</span><span>📚 지식 (+${r.parts.knowledge || 0})</span><span>⚔️ 공격 ${r.raw.attacks}회 (${r.parts.attacks})</span></div></div></div>`;
  }
  if (f.revealed >= rows.length) h += `<div class="panel"><h3>💭 되돌아보기</h3><ol>${DATA.reflection.map(q => `<li style="margin:6px 0">${esc(q)}</li>`).join('')}</ol><p class="small muted">🌍 마지막 지구 환경: ${f.earth}</p></div>`;
  return h;
}

// ───── 시트(선택 창) ─────
function openSheet(s) { UI.sheet = { ...s }; renderSheet(); }
function closeSheet() { UI.sheet = null; renderSheet(); }
function renderSheet() {
  const s = UI.sheet; const el = $('#sheet');
  if (!s || !V || !V.my) { el.innerHTML = ''; return; }
  const me = V.me, my = V.my; let body = '';
  const targets = () => `<h4>🎯 대상 나라</h4><div class="grid2">${V.nations.filter(n => n.id !== my.id).map(n => `<button class="${s.target === n.id ? '' : 'ghost'}" onclick="UI.sheet.target='${n.id}';renderSheet()">${n.emoji} ${esc(n.name)}</button>`).join('')}</div>`;
  if (s.kind === 'attack') {
    const cards = me.cards.filter(c => !c.used && c.type === 'attack');
    body = `<h3>⚔️ 공격 제안</h3><p class="small muted">공격하면 평화 지수가 깎이고 공격 횟수가 기록돼요(최종 점수 −5). 정말 필요한지 친구들과 이야기해 보세요.</p>
      <h4>내 공격 카드</h4><div class="cards">${cards.map(c => cardHTML(c, { sel: s.uid === c.uid, click: `UI.sheet.uid='${c.uid}';renderSheet()` })).join('')}</div>${targets()}
      <button class="red" style="width:100%;margin-top:12px" ${s.uid && s.target ? '' : 'disabled'} onclick="submitSheet()">투표 올리기</button>`;
  } else if (s.kind === 'coop') {
    body = `<h3>🤝 협력 제안</h3><p class="small muted">우리 나라 과반수가 찬성하고, 상대 나라도 과반수가 수락하면 두 나라 모두 평화 +10, 국력 +5!</p>
      <h4>협력 종류</h4><div class="grid2">${Object.entries(DATA.coop).map(([k, t]) => `<button class="${s.coopType === k ? 'green' : 'ghost'}" onclick="UI.sheet.coopType='${k}';renderSheet()">${t.emoji} ${t.name}<br><small>${t.desc}</small></button>`).join('')}</div>${targets()}
      <button class="green" style="width:100%;margin-top:12px" ${s.coopType && s.target ? '' : 'disabled'} onclick="submitSheet()">투표 올리기</button>`;
  } else if (s.kind === 'env') {
    const cards = my.envCards.filter(c => !c.used); const sel = cards.find(c => c.uid === s.uid);
    body = `<h3>🌍 환경 카드 쓰기</h3><div class="cards">${cards.map(c => cardHTML(c, { sel: s.uid === c.uid, click: `UI.sheet.uid='${c.uid}';UI.sheet.target=null;renderSheet()` })).join('')}</div>`;
    if (sel && sel.type === 'envDefense') body += `<p class="small">🌱 <b>지구 살리기</b>: 지구 환경 +${sel.power * 2}, 우리 환경 +${sel.power * 2}, 평화 +3. (공격받았을 때 방어용으로 남겨 둘 수도 있어요)</p>
      <button class="green" style="width:100%" onclick="submitSheet('heal')">🌱 지구 살리기 투표 올리기</button>`;
    if (sel && sel.type === 'envAttack') body += `<p class="small">☣️ 상대 나라 환경과 국력을 깎아요. 하지만 <b>지구 환경 −5</b>, 그리고 50% 확률로 <b>부메랑</b>: 우리 나라를 포함한 모든 나라 환경 −5, 지구 −10! (공격 1회로 기록)</p>${targets()}
      <button class="purple" style="width:100%;margin-top:12px" ${s.target ? '' : 'disabled'} onclick="submitSheet('envAttack')">☣️ 환경 공격 투표 올리기</button>`;
  } else if (s.kind === 'defend') {
    const d = my.defenses.find(x => x.id === s.defenseId); if (!d) { UI.sheet = null; el.innerHTML = ''; return; }
    const mine = me.cards.filter(c => !c.used && c.type === 'defense');
    const envs = my.envCards.filter(c => !c.used && c.type === 'envDefense');
    body = `<h3>🛡️ 방어 카드 고르기 <span class="timer" data-ends="${d.endsAt}"></span></h3><p class="small">공격: '${esc(d.card.name)}' (${DATA.cats[d.cat].name}, 힘 ${d.atk}). 같은 분야면 +2, 🕊️평화적 해결이면 평화 +5!</p>
      <h4>내 방어 카드</h4>${mine.length ? `<div class="cards">${mine.map(c => cardHTML(c, { sel: s.uid === c.uid, click: `UI.sheet.uid='${c.uid}';UI.sheet.env=false;renderSheet()` })).join('')}</div>` : '<p class="muted small">남은 방어 카드가 없어요. 친구에게 제안해 달라고 말해 보세요!</p>'}
      ${envs.length ? `<h4>우리 나라 환경 해결 카드</h4><div class="cards">${envs.map(c => cardHTML(c, { sel: s.uid === c.uid, click: `UI.sheet.uid='${c.uid}';UI.sheet.env=true;renderSheet()` })).join('')}</div>` : ''}
      <h4>친구들의 방어 카드</h4><div class="cards">${my.members.filter(m => m.pid !== me.pid).flatMap(m => m.cards.filter(c => !c.used && c.type === 'defense').map(c => cardHTML(c, { owner: m.name }))).join('') || '<span class="muted small">없어요</span>'}</div>
      <button class="red" style="width:100%;margin-top:12px" ${s.uid ? '' : 'disabled'} onclick="submitSheet()">이 카드로 방어 투표 올리기</button>`;
  }
  el.innerHTML = `<div class="sheet-bg" onclick="if(event.target===this)closeSheet()"><div class="sheet">${body}<button class="ghost" style="width:100%;margin-top:8px" onclick="closeSheet()">닫기</button></div></div>`;
  tick();
}
async function submitSheet(kind) {
  const s = UI.sheet; let body;
  if (s.kind === 'attack') body = { type: 'propose', kind: 'attack', uid: s.uid, target: s.target };
  else if (s.kind === 'coop') body = { type: 'propose', kind: 'coop', coopType: s.coopType, target: s.target };
  else if (s.kind === 'env') body = { type: 'propose', kind, uid: s.uid, target: s.target };
  else if (s.kind === 'defend') body = { type: 'propose', kind: 'defend', defenseId: s.defenseId, uid: s.uid, env: !!s.env };
  const r = await act(body);
  if (r) { toast('투표를 올렸어요! 친구들에게 찬성을 부탁해 보세요 🗳️'); UI.sheet = null; UI.tab = 'home'; render(); }
}

// ───── 미니게임 ─────
let MG = null;
async function startMini() { const r = await act({ type: 'mini' }); if (r) toast('구성원 중 한 명이 무작위로 뽑혔어요!'); }
function miniCheck() {
  const mg = V && V.my && V.my.minigame;
  if (mg && mg.pid === V.me.pid && !MG) runMini(mg);
  if ((!mg || mg.pid !== V.me.pid) && MG && !MG.finished) { MG.stop(); }
}
function runMini(cfg) {
  const ov = document.createElement('div'); ov.className = 'slides'; ov.style.background = '#14532d'; document.body.appendChild(ov);
  const zoneW = cfg.zone; let tries = 0, hits = 0, pos = 0, dir = 1, raf = 0, zoneX = 0, lock = false, last = performance.now();
  const newZone = () => { zoneX = 0.1 + Math.random() * (0.8 - zoneW); };
  newZone();
  ov.innerHTML = `<div class="st">🎯 탄소 줄이기 타이밍!</div><div class="sb" style="font-size:1.2em">바늘이 <b style="color:#5fd08a">초록 구간</b>에 있을 때 화면을 누르세요!<br>3번 중 2번 성공하면 환경 카드 획득 🌍</div>
    <div style="width:100%;max-width:640px"><div class="mg" id="mgbar"><div class="zone" id="mgz"></div><div class="needle" id="mgn"></div></div>
    <div class="hits" id="mgh">⚪⚪⚪</div><div class="sb timer" data-ends="${cfg.endsAt}" style="font-size:1em"></div>
    <button class="gold" id="mgbtn" style="width:100%;font-size:1.6em;padding:24px;margin-top:16px">지금! 👆</button></div>`;
  const z = ov.querySelector('#mgz'), nd = ov.querySelector('#mgn'), hb = ov.querySelector('#mgh');
  const drawZ = () => { z.style.left = zoneX * 100 + '%'; z.style.width = zoneW * 100 + '%'; };
  drawZ();
  const loop = t => { const dt = (t - last) / 1000; last = t; if (!lock) { pos += dir * dt * cfg.speed; if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; } } nd.style.left = pos * 100 + '%'; raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  const marks = [];
  const tap = () => {
    if (lock || tries >= 3) return; lock = true; tries++;
    const ok = pos >= zoneX && pos <= zoneX + zoneW; if (ok) hits++; marks.push(ok ? '🟢' : '🔴');
    hb.textContent = marks.join('') + '⚪'.repeat(3 - tries);
    if (navigator.vibrate) navigator.vibrate(ok ? 60 : [40, 40, 40]);
    setTimeout(async () => {
      if (tries >= 3 || hits >= 2 || (3 - tries) + hits < 2) {
        MG.finished = true; cancelAnimationFrame(raf);
        const r = await act({ type: 'miniResult', hits });
        ov.innerHTML = `<div class="st">${hits >= 2 ? '🎉 성공!' : '😢 아쉬워요'}</div><div class="sb">${r && r.card ? `환경 카드 '<b>${esc(r.card.name)}</b>'을(를) 얻었어요!<br><small>${esc(r.card.desc)}</small>` : '다음 라운드에 다시 도전할 수 있어요.'}</div><div class="nav"><button onclick="this.closest('.slides').remove()">확인</button></div>`;
        MG = null;
      } else { lock = false; newZone(); drawZ(); }
    }, 500);
  };
  ov.querySelector('#mgbtn').onclick = tap;
  ov.querySelector('#mgbar').onclick = tap;
  MG = { finished: false, stop() { cancelAnimationFrame(raf); ov.remove(); MG = null; } };
}

// ───── 타이머 ─────
function tick() {
  document.querySelectorAll('[data-ends]').forEach(el => { const s = left(Number(el.dataset.ends)); el.textContent = '⏱ ' + mmss(s); el.style.color = s <= 10 ? '#ff6b6b' : ''; });
}
setInterval(tick, 500);

// ───── 시작 ─────
(async () => {
  DATA = await fetch('/api/data').then(r => r.json());
  if (TOKEN) connect(); else render();
})();
