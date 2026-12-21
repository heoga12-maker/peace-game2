'use strict';
// 8비트 도트 그림 생성기 — 모두 새로 그린 원본 도트 그림입니다.
const PX_PAL = { k: '#1d1020', w: '#fff1e8', g: '#ffd34a', G: '#ff9d2e', m: '#b8334a', b: '#7fe3ff', L: '#2ec36b', R: '#e03a3a', l: '#d8a24a' };
const PX_MIX = (a, b, t) => { const A = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), B = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16)); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const PX_BASE = [ // 왼쪽 절반(8칸). 오른쪽은 거울처럼 이어 붙임
  '....kkkk', '...khhhh', '..khhhhh', '..khhhhh', '..khhsss', '..khsess', '..khssss', '..kssssm',
  '...kssss', '....kSSS', '..kccccc', '.kcccccc', '.kcccccc', '.kgggggg', '.kcccccc', 'skcccccc',
  '.kcccDDD', '.kcccDDD', '.kcccDDD', '.kcccDDD', 'kcccccDD', 'kccccccc', 'kggggggg', 'kkkkkkkk'];
const PX_LEADER = { // 나라별 지도자: 피부, 머리색, 바뀌는 줄
  forest: { skin: '#c68a5e', hair: '#4a2a18', over: { 0: '....kLLL', 1: '...kLhLh', 8: '..khssss', 9: '..khkSSS' } },
  light: { skin: '#f4d1ab', hair: '#14141c', over: { 5: '..kgbbbb', 4: '..khhhhh' } },
  people: { skin: '#8a5634', hair: '#0e0a0a', over: { 0: '..khhhhh', 1: '.khhhhhh', 2: '.khhhhhh', 3: '.kgggggg', 4: '.khhhsss' } },
  rock: { skin: '#e5b48a', hair: '#8a8a94', over: { 0: '....kRRR', 1: '...kgggg', 2: '..kggggg', 3: '..kggggg', 4: '..kgssss', 7: '..kwwwwm', 8: '...kwwww', 9: '....kwww' } }
};
function pxFigure(id, color, emoji) {
  const L = PX_LEADER[id]; const pal = { ...PX_PAL, c: color, C: PX_MIX(color, '#ffffff', .35), D: PX_MIX(color, '#000000', .35), s: L.skin, S: PX_MIX(L.skin, '#000000', .25), h: L.hair, e: '#1d1020' };
  const W = 22, H = 24; const rows = PX_BASE.map((r, i) => { const l = (L.over[i] || r); return l + l.split('').reverse().join(''); });
  const grid = rows.map(r => r.split(''));
  const put = (x, y, ch) => { if (y >= 0 && y < H && x >= 0 && x < W) { grid[y] = grid[y] || []; grid[y][x] = ch; } };
  for (let y = 1; y < H; y++) put(17, y, 'l'); put(17, 0, 'g'); // 깃대
  for (let y = 2; y <= 7; y++) for (let x = 18; x <= 21; x++) put(x, y, y === 2 || y === 7 ? 'D' : 'c');
  put(19, 4, 'w'); put(20, 4, 'w'); put(19, 5, 'w'); put(20, 5, 'w'); put(16, 14, 's'); put(16, 15, 's');
  let rects = '';
  for (let y = 0; y < H; y++) { let x = 0; const row = grid[y] || []; while (x < W) { const ch = row[x] || '.'; if (ch === '.') { x++; continue; } let e = x; while (e + 1 < W && (row[e + 1] || '.') === ch) e++; rects += `<rect x="${x}" y="${y}" width="${e - x + 1}" height="1" fill="${pal[ch] || '#f0f'}"/>`; x = e + 1; } }
  return `<svg viewBox="0 0 ${W} ${H}" class="unit-svg px" shape-rendering="crispEdges" aria-hidden="true"><ellipse cx="9" cy="23.6" rx="8" ry=".7" fill="#000" opacity=".35"/>${rects}</svg>`;
}
// 배경 장면: 작은 캔버스(160×90)에 그린 뒤 크게 늘려 도트가 보이게 함
function pxScene() {
  const W = 160, H = 90, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rect = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
  const bands = ['#1f4fb5', '#2a63cc', '#3a78dc', '#4f8fe8', '#6aa6f0', '#8bbcf5', '#aed0f8', '#cfe2f8', '#ffe2b8', '#ffd0a0'];
  const hz = 52; bands.forEach((b, i) => { const y0 = Math.round(i * hz / bands.length), y1 = Math.round((i + 1) * hz / bands.length); rect(0, y0, W, y1 - y0, b); if (i < bands.length - 1) for (let x = 0; x < W; x++) if ((x + y1) % 2 === 0) rect(x, y1 - 1, 1, 1, bands[i + 1]); });
  for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (x * x + y * y <= 81) rect(126 + x, 36 + y, 1, 1, x * x + y * y <= 49 ? '#fff6b0' : '#ffe27a');
  const cloud = (x, y, s) => { [[0, 2, 14, 4], [3, 0, 8, 3], [8, 1, 8, 3]].forEach(([a, b, w, h]) => rect(x + a * s, y + b * s, w * s, h * s, '#fff')); rect(x, y + 5 * s, 14 * s, s, '#c8d8f0'); };
  cloud(10, 8, 1); cloud(52, 17, 1); cloud(90, 6, 1); cloud(138, 19, 1); cloud(30, 28, 1);
  const ridge = (y, amp, col, sd) => { seed = sd; let h = 0; for (let x = 0; x < W; x += 4) { h += (R() - .5) * amp; h = Math.max(-amp, Math.min(amp, h)); rect(x, y + h, 4, H - (y + h), col); } };
  ridge(46, 7, '#9a86b8', 11);
  const bld = (x, y, w, h, col, win) => { rect(x, y - h, w, h, col); if (win) for (let yy = y - h + 2; yy < y - 2; yy += 3) for (let xx = x + 1; xx < x + w - 1; xx += 3) rect(xx, yy, 1, 1, win); };
  [[8, 8, 18], [16, 6, 26], [23, 9, 14], [32, 6, 20]].forEach(([x, w, h]) => bld(x, 50, w, h, '#6d5e98', '#ffe27a'));      // 고층 빌딩
  for (let i = 0; i < 5; i++) { rect(62 + i * 5, 36, 2, 14, '#bfb0d8'); } rect(60, 34, 30, 2, '#bfb0d8'); rect(63, 31, 24, 3, '#bfb0d8'); rect(68, 28, 14, 3, '#bfb0d8'); // 신전
  for (let i = 0; i < 5; i++) { rect(96 + i * 7, 41, 6, 9, '#8a79a8'); rect(98 + i * 7, 44, 2, 6, '#5a4a7a'); } // 아치 건축
  [[140, 12], [152, 8]].forEach(([x, h]) => { bld(x, 50, 7, 22 + h, '#6a5a8c'); for (let k = 0; k < 3; k++) rect(x + k * 3, 50 - 22 - h - 2, 2, 2, '#6a5a8c'); }); bld(147, 50, 6, 16, '#6a5a8c');
  ridge(55, 4, '#2f9a5a', 23);
  const turb = (x, y) => { rect(x, y - 12, 1, 12, '#f4f4f4'); rect(x - 1, y - 14, 3, 1, '#f4f4f4'); rect(x, y - 16, 1, 4, '#f4f4f4'); rect(x - 3, y - 11, 3, 1, '#f4f4f4'); };
  turb(40, 60); turb(52, 62); turb(70, 59); turb(112, 61);
  rect(0, 62, W, H - 62, '#3da34a');
  for (let y = 62; y < H; y++) for (let x = 0; x < W; x++) { const v = (x * 7 + y * 13) % 11; if (v === 0) rect(x, y, 1, 1, '#2f8a3e'); else if (v === 5) rect(x, y, 1, 1, '#55b85a'); }
  for (let y = 62; y < H; y += 6) rect(0, y, W, 1, 'rgba(0,0,0,.06)');
  for (let y = -16; y <= 16; y++) for (let x = -64; x <= 64; x++) if ((x / 64) ** 2 + (y / 16) ** 2 <= 1) rect(80 + x, 78 + y, 1, 1, ((x + y) & 1) ? '#c89a5a' : '#d4a868');
  seed = 77; for (let i = 0; i < 40; i++) { const x = Math.floor(R() * W), y = 64 + Math.floor(R() * 26); rect(x, y, 1, 2, '#1f6e2e'); rect(x + 1, y + 1, 1, 1, '#1f6e2e'); }
  return cv.toDataURL('image/png');
}
