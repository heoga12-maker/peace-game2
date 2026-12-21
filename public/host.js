'use strict';
// 교사용 진행 화면
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const params = new URLSearchParams(location.search);
const KEY = params.get('key') || localStorage.getItem('pg_hostkey') || '';
if (KEY) localStorage.setItem('pg_hostkey', KEY);
if (params.get('key')) history.replaceState(null, '', location.pathname); // 프로젝터에 열쇠가 보이지 않게
let V = null, DATA = null, OFFSET = 0, showSettings = false, lastQR = '';
const srvNow = () => Date.now() + OFFSET;
const left = t => Math.max(0, Math.ceil((t - srvNow()) / 1000));
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const NAT = id => V.nations.find(n => n.id === id);

async function cmd(body) {
  const r = await fetch('/api/host', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: KEY, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { toast(j.error || '오류', true); return null; }
  return j;
}
function toast(msg, err) { const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 3000); }

function joinUrl() {
  const saved = localStorage.getItem('pg_joinurl');
  if (saved) return saved;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return location.origin;
  return (V && V.lanUrls[0] && V.lanUrls[0].url) || location.origin;
}
function setJoinUrl(u) { if (u) localStorage.setItem('pg_joinurl', u.replace(/\/$/, '')); else localStorage.removeItem('pg_joinurl'); lastQR = ''; render(); }

function connect() {
  const es = new EventSource('/api/stream?key=' + encodeURIComponent(KEY));
  es.onmessage = e => { V = JSON.parse(e.data); OFFSET = V.serverNow - Date.now(); render(); };
  es.onerror = () => { $('#steps').innerHTML = '<span class="pill red">서버 연결 중…</span>'; };
}

function render() {
  if (!V) return;
  const ph = V.phase;
  const steps = [['lobby', '접속'], ['quiz', '퀴즈'], ['nation', '나라 선택'], ['round', '라운드'], ['final', '결과']];
  const cur = ph === 'resolving' || ph === 'roundEnd' ? 'round' : ph;
  $('#steps').innerHTML = steps.map(([k, n]) => `<span class="pill ${k === cur ? 'gold' : 'gray'}">${n}${k === 'round' && V.round ? ` ${V.round}/${V.rounds}` : ''}</span>`).join('');
  renderLeft(); renderCenter(); renderRight(); renderSettings(); tick();
}
function renderLeft() {
  const url = joinUrl();
  const online = V.players.filter(p => p.online).length;
  if (url !== lastQR) {
    lastQR = url;
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    $('#left').innerHTML = `<div class="qrbox"><h3>📱 QR로 접속하세요</h3><img id="qrimg" src="${qr.createDataURL(10, 2)}" alt="QR"><div class="joinurl">${esc(url)}</div>
      <div class="small muted" style="margin:6px 0">학생 기기와 이 컴퓨터가 <b>같은 와이파이</b>여야 해요. 안 되면 README의 "인터넷 주소 만들기"를 보세요.</div>
      <details class="small" style="text-align:left"><summary>접속 주소 바꾸기</summary>
        ${V.lanUrls.map(l => `<button class="small ghost" style="margin:3px 0;width:100%" onclick="setJoinUrl('${l.url}')">${l.url} <span class="muted">(${esc(l.name)})</span></button>`).join('')}
        <div class="row" style="margin-top:6px"><input id="customUrl" placeholder="https://…trycloudflare.com"><button class="small" onclick="setJoinUrl($('#customUrl').value.trim())">적용</button></div>
        <button class="small ghost" style="margin-top:6px" onclick="setJoinUrl('')">자동으로</button></details>
      <div id="joincount" style="margin-top:10px"></div></div>`;
  }
  $('#joincount').innerHTML = `<span class="pill green" style="font-size:1.1em">👥 입장 ${V.players.length}명 · 접속 중 ${online}명</span>`;
}
function earthHTML() {
  const e = V.earth; const col = e >= 60 ? 'var(--green)' : e >= 40 ? 'var(--gold)' : 'var(--red)';
  return `<div class="panel"><div class="earth"><b>🌍 지구 환경</b><div class="bar"><i style="width:${e}%;background:${col}"></i></div><b style="font-size:1.3em">${e}</b></div></div>`;
}
function renderCenter() {
  const ph = V.phase; let h = '';
  const ps = V.players; const done = ps.filter(p => p.quizDone).length;
  if (ph === 'lobby') {
    h = `<div class="panel center"><div style="font-size:4em">🌍🕊️</div><h1 style="font-size:2.4em">지구 평화 회의</h1><p style="font-size:1.2em">경쟁 속에서도 <b>협력</b>하는 나라가 이기는 게임</p>
      <p class="muted">학생들이 QR로 입장하면 아래에 이름이 나타나요. 다 모이면 규칙을 설명하고 퀴즈를 시작하세요.</p>
      <div class="row" style="justify-content:center"><button class="ghost" onclick="showSlides(0)">📖 규칙 설명 슬라이드</button><button onclick="cmd({type:'phase',phase:'quiz'})">▶ 캐릭터 만들기 퀴즈 시작</button></div></div>
      <div class="panel"><b>입장한 학생</b><div style="margin-top:6px">${ps.map(p => `<span class="pill ${p.online ? 'green' : 'gray'}" style="margin:2px">${esc(p.name)}</span>`).join(' ') || '<span class="muted">아직 없어요</span>'}</div></div>`;
  } else if (ph === 'quiz') {
    h = `<div class="panel center"><h1>🃏 캐릭터 만들기 퀴즈</h1><p style="font-size:1.3em">퀴즈 완료 <b>${done}</b> / ${ps.length}명</p><div class="bar" style="height:18px"><i style="width:${ps.length ? done / ps.length * 100 : 0}%"></i></div>
      <p class="muted">맞히면 강한 카드(★★★), 틀리면 약한 카드(★). 모두 공격권 2장 + 방어권 2장을 받아요.</p>
      <button onclick="cmd({type:'phase',phase:'nation'})">▶ 나라 고르기 시작</button> <span class="small muted">(퀴즈를 덜 푼 학생도 나라를 고르며 계속 풀 수 있어요)</span></div>
      <div class="panel"><table class="players">${ps.map(p => `<tr><td><span class="on-dot ${p.online ? 'on' : ''}"></span>${esc(p.name)}</td><td>${p.answered}/4 문제</td><td>${p.quizDone ? `✅ 정답 ${p.correct}` : '⏳'}</td></tr>`).join('')}</table></div>`;
  } else if (ph === 'nation') {
    const un = ps.filter(p => !p.nation).length;
    h = `<div class="panel center"><h1>🏳️ 나라 고르기</h1><p style="font-size:1.2em">나라마다 최대 ${V.maxPerNation}명 · 선착순 · 아직 안 고른 학생 <b>${un}</b>명</p>
      ${V.nationLocked ? `<p class="pill green">배정 마감 완료</p><br><button class="green" onclick="cmd({type:'startRound'})">▶ 1라운드 시작</button>` : `<button class="gold" onclick="cmd({type:'lockNations'})">🔒 배정 마감 (남은 학생은 빈 나라에 무작위 배정)</button>`}</div>
      <div class="grid2">${V.nations.map(n => nationBox(n, true)).join('')}</div>`;
  } else if (ph === 'round' || ph === 'resolving' || ph === 'roundEnd') {
    const ev = V.event;
    h = ev ? `<div class="hevent"><div style="opacity:.75">${V.round}라운드 국제 상황 · 📖 ${esc(ev.link)}</div><div class="t">${ev.emoji} ${esc(ev.title)}</div><div class="x">${esc(ev.text)}</div><div class="eff">📌 ${esc(ev.effect)}</div></div>` : '';
    if (ph === 'round') h += `<div class="panel"><div class="bigtimer" data-ends="${V.roundEndsAt}"></div><div class="row" style="justify-content:center"><button class="ghost" onclick="cmd({type:'addTime',sec:-60})">−1분</button><button class="ghost" onclick="cmd({type:'addTime',sec:60})">+1분</button><button class="red" onclick="if(confirm('이번 라운드를 지금 끝낼까요?'))cmd({type:'endRound'})">⏹ 라운드 끝내기</button></div>
      <p class="center muted">각 나라는 회의 후 공격·협력·환경 미니게임·지구 살리기를 과반수 투표로 정해요. 공격받은 나라는 40초 안에 방어를 정해요.</p></div>`;
    if (ph === 'resolving') h += `<div class="panel center"><h2>⏳ 정산 중</h2><p>남은 방어 ${V.pendingDefenses}건 · 협력 수락 투표 ${V.pendingAccepts}건이 끝나면 라운드 결과가 나와요 (최대 60초).</p></div>`;
    if (ph === 'roundEnd') h += `<div class="panel center"><h2>🔔 ${V.round}라운드 끝!</h2><p>학생 화면에 우리 나라 결과가 나왔어요. 다른 나라 점수는 비밀이에요.</p>
      ${V.round < V.rounds ? `<button class="green" onclick="cmd({type:'startRound'})">▶ ${V.round + 1}라운드 시작</button> <button class="ghost" onclick="if(confirm('남은 라운드를 건너뛰고 결과를 발표할까요?'))cmd({type:'finalize'})">🏆 바로 결과 발표</button>` : `<button class="gold" style="font-size:1.3em" onclick="cmd({type:'finalize'})">🏆 최종 결과 발표</button>`}</div>`;
    h += earthHTML();
  } else if (ph === 'final') h = finalHTML();
  $('#center').innerHTML = h;
}
function nationBox(n, big) {
  const mem = V.players.filter(p => p.nation === n.id);
  return `<div class="hnation" style="border-top-color:${n.color}"><b style="font-size:${big ? 1.2 : 1}em">${n.emoji} ${esc(n.name)}</b> <span class="pill">${mem.length}/${V.maxPerNation}</span>
    <div class="small muted">자원 ${n.stats.resource} · 기술 ${n.stats.tech} · 인구 ${n.stats.population} · 군사 ${n.stats.military}</div>
    <div class="names">${mem.map(p => `<span title="클릭: 이동/내보내기" style="cursor:pointer" onclick="manage('${p.pid}')"><span class="on-dot ${p.online ? 'on' : ''}"></span>${esc(p.name)}</span>`).join(' ') || '—'}</div></div>`;
}
function renderRight() {
  let h = '';
  if (V.phase !== 'nation') h += `<div class="panel"><h3>🏳️ 나라</h3>${V.nations.map(n => nationBox(n)).join('<div style="height:6px"></div>')}
    ${V.players.some(p => !p.nation) ? `<div class="small muted" style="margin-top:6px">나라 없음: ${V.players.filter(p => !p.nation).map(p => `<span style="cursor:pointer" onclick="manage('${p.pid}')">${esc(p.name)}</span>`).join(', ')}</div>` : ''}</div>`;
  h += `<div class="panel"><h3>📰 세계 뉴스</h3><div class="log" style="max-height:50vh;overflow:auto">${V.news.slice().reverse().map(n => `<div class="${n.kind}">${esc(n.text)}</div>`).join('')}</div></div>`;
  $('#right').innerHTML = h;
}
function finalHTML() {
  const f = V.final; const rows = f.rows; const n = rows.length;
  const shown = new Set(rows.slice(n - f.revealed).map(r => r.id));
  let h = `<div class="panel center"><h1 style="font-size:2.4em">🏆 협력 능력 지수 발표</h1><p class="muted">평화 + 협력×8 + 평화적 방어×5 + 환경×0.5 + 국력×0.3 − 공격×5</p>
    ${f.revealed < n ? `<button class="gold" style="font-size:1.3em" onclick="cmd({type:'reveal',n:${f.revealed + 1}})">🥁 ${n - f.revealed}위 공개</button>` : ''}</div><div class="reveal">`;
  for (const r of rows) {
    const nn = NAT(r.id);
    if (!shown.has(r.id)) { h += `<div class="rank"><div class="no">?</div><div class="grow muted">두구두구… 🥁</div></div>`; continue; }
    h += `<div class="rank ${r.rank === 1 ? 'first' : ''}" style="border-left:10px solid ${nn.color}"><div class="no">${r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : r.rank + '위'}</div>
      <div class="grow"><b>${nn.emoji} ${esc(nn.name)}</b> <span class="power">${r.total}점</span><div class="small muted">${r.members.map(esc).join(', ')}</div>
      <div class="parts"><span>🕊️ 평화 ${r.parts.peace}</span><span>🤝 협력 ${r.raw.coops}회 (+${r.parts.coops})</span><span>🛡️ 평화적 방어 ${r.raw.peacefulDefs}회 (+${r.parts.peacefulDefs})</span><span>🌳 환경 ${r.raw.env} (+${r.parts.env})</span><span>🏰 국력 ${r.raw.power} (+${r.parts.power})</span><span>📚 지식 ${r.raw.studyRight}개 (+${r.parts.knowledge || 0})</span><span>⚔️ 공격 ${r.raw.attacks}회 (${r.parts.attacks})</span><span>🌱 지구 살리기 ${r.raw.heals}회</span></div></div></div>`;
  }
  h += '</div>';
  if (f.revealed >= n) h += `<div class="panel"><h3>💭 되돌아보기</h3><ol style="font-size:1.15em">${DATA.reflection.map(q => `<li style="margin:8px 0">${esc(q)}</li>`).join('')}</ol><p>🌍 마지막 지구 환경: <b>${f.earth}</b> / 100</p></div>`;
  return h;
}
function renderSettings() {
  const el = $('#settings');
  if (!showSettings) { el.innerHTML = ''; return; }
  const s = V.settings;
  el.innerHTML = `<div class="panel"><h3>⚙️ 설정</h3><div class="row">
    <label>라운드 수 <input id="sR" type="number" min="1" max="8" value="${s.rounds}" style="width:80px"></label>
    <label>라운드 행동 시간(초) <input id="sA" type="number" min="60" max="900" step="30" value="${s.actionSec}" style="width:100px"></label>
    <label>나라당 최대 인원 <input id="sM" type="number" min="1" max="12" value="${s.maxPerNation}" style="width:80px"></label>
    <button onclick="cmd({type:'settings',rounds:$('#sR').value,actionSec:$('#sA').value,maxPerNation:$('#sM').value}).then(r=>r&&toast('저장했어요'))">저장</button>
    <span class="grow"></span><button class="red" onclick="if(confirm('정말 모든 기록을 지우고 새 게임을 시작할까요? 학생들은 다시 입장해야 해요.'))cmd({type:'reset'})">🗑️ 새 게임(초기화)</button></div>
    <p class="small muted">교사용 열쇠: <b>${esc(V.hostKey)}</b> · 이 화면 주소를 학생에게 보여 주지 마세요.</p></div>`;
}
function toggleSettings() { showSettings = !showSettings; render(); }
function manage(pid) {
  const p = V.players.find(x => x.pid === pid); if (!p) return;
  const opts = V.nations.map(n => `<button class="small" style="background:${n.color}" onclick="cmd({type:'move',pid:'${pid}',nation:'${n.id}'});closeOv()">${n.emoji} ${esc(n.name)}로 이동</button>`).join(' ');
  $('#overlay').innerHTML = `<div class="sheet-bg" onclick="if(event.target===this)closeOv()"><div class="sheet"><h3>${esc(p.name)}</h3><div class="row">${opts}</div>
    <button class="red" style="margin-top:12px" onclick="if(confirm('${esc(p.name)} 학생을 내보낼까요?')){cmd({type:'kick',pid:'${pid}'});closeOv()}">내보내기</button> <button class="ghost" onclick="closeOv()">닫기</button></div></div>`;
}
function closeOv() { $('#overlay').innerHTML = ''; }
async function peek() {
  const r = await cmd({ type: 'scores' }); if (!r) return;
  $('#overlay').innerHTML = `<div class="sheet-bg" onclick="closeOv()"><div class="sheet"><h3>👀 교사만 보기: 현재 점수 <span class="small muted">(화면 공유 중이면 닫으세요)</span></h3>
    <table class="players"><tr><td><b>나라</b></td><td>지수</td><td>국력</td><td>평화</td><td>환경</td><td>협력</td><td>평화적 방어</td><td>공격</td><td>📚</td></tr>
    ${r.scores.map(s => { const n = NAT(s.id); return `<tr><td>${n.emoji} ${esc(n.name)}</td><td><b>${s.total}</b></td><td>${s.raw.power}</td><td>${s.raw.peace}</td><td>${s.raw.env}</td><td>${s.raw.coops}</td><td>${s.raw.peacefulDefs}</td><td>${s.raw.attacks}</td><td>${s.raw.studyRight}</td></tr>`; }).join('')}</table>
    <button class="ghost" style="margin-top:10px" onclick="closeOv()">닫기</button></div></div>`;
}
let slideI = 0;
function showSlides(i) {
  slideI = i; const R = DATA.rules; const r = R[i];
  $('#overlay').innerHTML = `<div class="slides"><div class="small" style="opacity:.6">${i + 1} / ${R.length}</div><div class="st">${r.title}</div><div class="sb">${r.body}</div>
    <div class="nav"><button class="ghost" ${i === 0 ? 'disabled' : ''} onclick="showSlides(${i - 1})">◀ 이전</button>${i < R.length - 1 ? `<button onclick="showSlides(${i + 1})">다음 ▶</button>` : ''}<button class="red" onclick="closeOv()">닫기</button></div></div>`;
}
document.addEventListener('keydown', e => { if (!$('.slides')) return; if (e.key === 'ArrowRight' && slideI < DATA.rules.length - 1) showSlides(slideI + 1); if (e.key === 'ArrowLeft' && slideI > 0) showSlides(slideI - 1); if (e.key === 'Escape') closeOv(); });
function tick() { document.querySelectorAll('[data-ends]').forEach(el => { const s = left(Number(el.dataset.ends)); el.textContent = '⏱ ' + mmss(s); el.style.color = s <= 30 ? 'var(--red)' : ''; }); }
setInterval(tick, 500);

(async () => {
  DATA = await fetch('/api/data').then(r => r.json());
  if (!KEY) { document.querySelector('.wrap').innerHTML = '<div class="panel center"><h2>교사용 열쇠가 필요해요</h2><p>서버를 켠 창에 나온 "교사용 화면" 주소로 열어 주세요.</p></div>'; return; }
  const r = await fetch('/api/host', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: KEY, type: 'scores' }) });
  if (r.status === 403) { localStorage.removeItem('pg_hostkey'); document.querySelector('.wrap').innerHTML = '<div class="panel center"><h2>교사용 열쇠가 맞지 않아요</h2><p>서버 창에 나온 "교사용 화면" 주소로 다시 열어 주세요.</p></div>'; return; }
  connect();
})();
