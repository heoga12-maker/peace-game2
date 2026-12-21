'use strict';
// 사실적인 분위기의 그림 생성기 (모두 새로 그린 원본 그림. 외부 이미지 없음)
const hx = h => { if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); };
const mix = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function ridge(seed, y, amp, w, rough, step = 8) { // 중점 변위로 만든 능선
  const R = rng(seed), n = Math.ceil(w / step) + 1, pts = new Array(n).fill(0);
  const mid = (l, r, a) => { if (r - l < 2) return; const m = (l + r) >> 1; pts[m] = (pts[l] + pts[r]) / 2 + (R() - .5) * a; mid(l, m, a * rough); mid(m, r, a * rough); };
  pts[0] = (R() - .5) * amp; pts[n - 1] = (R() - .5) * amp; mid(0, n - 1, amp);
  return 'M0 900 L' + pts.map((p, i) => `${i * step} ${(y + p).toFixed(1)}`).join(' L') + ` L${w} 900 Z`;
}
const LEADER = {
  forest: { skin: '#b9835a', hair: '#2b1b12', style: 'long', acc: 'leaf', eye: '#3a2a1a', f: 1 },
  light: { skin: '#efcaa2', hair: '#14141c', style: 'short', acc: 'visor', eye: '#222', f: 0 },
  people: { skin: '#7b4a2d', hair: '#0c0a0a', style: 'curly', acc: 'laurel', eye: '#1c1209', f: 1 },
  rock: { skin: '#e0ad84', hair: '#a8a8ad', style: 'bald', acc: 'helm', eye: '#3a4a5a', f: 0 }
};
function figureSVG(id, color, emoji) {
  const L = LEADER[id], u = 'f' + id;
  const c0 = mix(color, '#ffffff', .25), c1 = color, c2 = mix(color, '#000000', .45), gold = '#e8c14a', goldD = '#8a6414';
  const sk = L.skin, skL = mix(sk, '#ffffff', .22), skD = mix(sk, '#000000', .32);
  const hair = (back) => {
    if (L.style === 'long') return back ? `<path d="M56 56 Q52 28 80 24 Q108 28 104 56 Q112 100 106 128 Q98 112 98 90 L62 90 Q62 112 54 128 Q48 100 56 56Z" fill="${L.hair}"/>`
      : `<path d="M58 58 Q58 32 80 32 Q102 32 102 58 Q94 44 80 46 Q66 44 58 58Z" fill="${L.hair}"/><path d="M64 44 Q80 36 96 44" stroke="${mix(L.hair, '#fff', .35)}" stroke-width="1.5" fill="none" opacity=".6"/>`;
    if (L.style === 'short') return back ? '' : `<path d="M58 56 Q56 30 80 28 Q104 30 102 56 Q100 44 92 40 Q80 46 66 40 Q60 44 58 56Z" fill="${L.hair}"/><path d="M66 36 Q80 30 94 36" stroke="#fff" stroke-width="1.5" fill="none" opacity=".25"/>`;
    if (L.style === 'curly') return back ? `<g fill="${L.hair}">${[[58, 50], [64, 36], [76, 30], [90, 31], [100, 40], [104, 54], [56, 62], [106, 64]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</g>`
      : `<g fill="${L.hair}">${[[64, 40], [76, 35], [88, 36], [98, 44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7"/>`).join('')}</g>`;
    return back ? '' : `<path d="M60 52 Q62 40 70 38 Q80 36 90 38 Q98 40 100 52" fill="none" stroke="${L.hair}" stroke-width="3"/>`;
  };
  const beard = L.style === 'bald' ? `<path d="M62 70 Q64 98 80 102 Q96 98 98 70 Q92 86 80 86 Q68 86 62 70Z" fill="${L.hair}"/><path d="M71 78 Q80 74 89 78 Q80 82 71 78Z" fill="${L.hair}"/>` : '';
  const acc = {
    leaf: `<g><path d="M58 46 Q80 22 102 46" fill="none" stroke="#2f7a3a" stroke-width="4"/>${[[62, 40], [70, 31], [80, 27], [90, 31], [98, 40]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="3" transform="rotate(${-50 + i * 25} ${x} ${y})" fill="${i % 2 ? '#4fb35a' : '#2f8f43'}"/>`).join('')}</g>`,
    visor: `<g><path d="M57 54 Q80 40 103 54" fill="none" stroke="${goldD}" stroke-width="3"/><rect x="63" y="54" width="34" height="9" rx="4.5" fill="#7fe3ff" opacity=".55" stroke="${gold}" stroke-width="1.5"/><circle cx="57" cy="60" r="5" fill="${gold}" stroke="${goldD}"/><circle cx="103" cy="60" r="5" fill="${gold}" stroke="${goldD}"/></g>`,
    laurel: `<g>${[...Array(7)].map((_, i) => `<ellipse cx="${58 + i * 7.3}" cy="${44 - Math.sin(i / 6 * Math.PI) * 11}" rx="5.5" ry="2.6" transform="rotate(${-60 + i * 20} ${58 + i * 7.3} ${44 - Math.sin(i / 6 * Math.PI) * 11})" fill="${i % 2 ? '#d9b640' : '#bf9a2c'}"/>`).join('')}</g>`,
    helm: `<g><path d="M57 58 Q56 28 80 26 Q104 28 103 58 L97 58 Q96 40 80 38 Q64 40 63 58Z" fill="url(#${u}h)" stroke="#5a3a12"/><path d="M80 26 Q80 10 92 12 Q88 22 86 28" fill="${color}" stroke="${c2}"/><rect x="77" y="38" width="6" height="22" fill="url(#${u}h)"/></g>`
  }[L.acc];
  const brow = L.style === 'bald' ? L.hair : mix(L.hair, '#000', .1);
  return `<svg viewBox="0 0 170 275" class="unit-svg" aria-hidden="true"><defs>
    <linearGradient id="${u}r" x1="0" x2="1"><stop offset="0" stop-color="${c0}"/><stop offset=".5" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
    <linearGradient id="${u}c" x1="0" x2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${mix(color, '#000', .7)}"/></linearGradient>
    <radialGradient id="${u}s" cx=".38" cy=".35" r=".8"><stop offset="0" stop-color="${skL}"/><stop offset=".55" stop-color="${sk}"/><stop offset="1" stop-color="${skD}"/></radialGradient>
    <linearGradient id="${u}h" x1="0" x2="1"><stop offset="0" stop-color="#e8b565"/><stop offset=".5" stop-color="#b9772b"/><stop offset="1" stop-color="#6e4210"/></linearGradient>
    <linearGradient id="${u}f" x1="0" x2="1" y1="0" y2=".4"><stop offset="0" stop-color="${c0}"/><stop offset=".6" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
    <linearGradient id="${u}g" x1="0" x2="1"><stop offset="0" stop-color="#fff2b0"/><stop offset=".5" stop-color="${gold}"/><stop offset="1" stop-color="${goldD}"/></linearGradient>
    <filter id="${u}b"><feGaussianBlur stdDeviation="3"/></filter></defs>
    <ellipse cx="82" cy="266" rx="56" ry="8" fill="#000" opacity=".4" filter="url(#${u}b)"/>
    <path d="M46 96 Q26 176 34 256 L130 256 Q138 176 114 96Z" fill="url(#${u}c)"/>
    ${hair(true)}
    <path d="M50 98 Q80 84 110 98 L124 252 Q80 266 36 252Z" fill="url(#${u}r)"/>
    <path d="M66 98 Q80 112 94 98" fill="none" stroke="${gold}" stroke-width="3"/>
    <path d="M52 100 Q80 90 108 100 L100 128 Q80 138 60 128Z" fill="${mix(color, '#fff', .12)}" stroke="url(#${u}g)" stroke-width="2.5"/>
    <rect x="46" y="150" width="76" height="8" rx="2" fill="url(#${u}g)"/><circle cx="84" cy="154" r="6" fill="url(#${u}g)" stroke="${goldD}"/>
    <path d="M38 238 H124 V250 H38Z" fill="url(#${u}g)" opacity=".92"/>${[...Array(10)].map((_, i) => `<rect x="${42 + i * 8}" y="241" width="4" height="6" fill="${goldD}" opacity=".7"/>`).join('')}
    <path d="M60 106 L48 168" stroke="url(#${u}r)" stroke-width="17" stroke-linecap="round"/><circle cx="47" cy="172" r="7.5" fill="url(#${u}s)"/>
    <line x1="132" y1="34" x2="132" y2="262" stroke="#4a3018" stroke-width="5" stroke-linecap="round"/><line x1="131" y1="34" x2="131" y2="262" stroke="#a8763c" stroke-width="1.5"/>
    <circle cx="132" cy="30" r="5.5" fill="url(#${u}g)"/>
    <path d="M133 40 Q150 34 166 44 Q158 56 166 70 Q150 62 133 74Z" fill="url(#${u}f)" stroke="${c2}" stroke-width=".8"/>
    <path d="M140 42 Q144 58 140 72 M152 40 Q156 56 154 66" stroke="#000" stroke-width="1" fill="none" opacity=".18"/>
    <text x="148" y="63" font-size="15" text-anchor="middle">${emoji}</text>
    <path d="M106 104 Q122 118 130 132" stroke="url(#${u}r)" stroke-width="16" stroke-linecap="round" fill="none"/><circle cx="131" cy="136" r="7.5" fill="url(#${u}s)"/>
    <rect x="72" y="78" width="16" height="22" fill="url(#${u}s)"/><path d="M72 90 Q80 98 88 90 L88 100 L72 100Z" fill="#000" opacity=".22"/>
    <ellipse cx="59" cy="64" rx="3.4" ry="6" fill="${skD}"/><ellipse cx="101" cy="64" rx="3.4" ry="6" fill="${skD}"/>
    <path d="M60 50 Q60 36 80 36 Q100 36 100 50 L100 68 Q99 88 80 96 Q61 88 60 68Z" fill="url(#${u}s)"/>
    <path d="M100 50 L100 68 Q99 88 80 96 Q92 80 94 60Z" fill="#000" opacity=".14"/>
    ${beard}${hair(false)}${acc}
    <path d="M65 56 Q71 52 77 56" fill="none" stroke="${brow}" stroke-width="2.4" stroke-linecap="round"/><path d="M83 56 Q89 52 95 56" fill="none" stroke="${brow}" stroke-width="2.4" stroke-linecap="round"/>
    <ellipse cx="71.5" cy="62" rx="4.4" ry="2.5" fill="#fff"/><ellipse cx="88.5" cy="62" rx="4.4" ry="2.5" fill="#fff"/>
    <circle cx="72" cy="62" r="2.2" fill="${L.eye}"/><circle cx="89" cy="62" r="2.2" fill="${L.eye}"/><circle cx="72.7" cy="61.3" r=".7" fill="#fff"/><circle cx="89.7" cy="61.3" r=".7" fill="#fff"/>
    <path d="M67 60 Q72 58 77 60 M83 60 Q88 58 93 60" stroke="${skD}" stroke-width="1" fill="none"/>
    <path d="M80 62 Q77 72 79.5 74 Q82 75 83 73" fill="none" stroke="${skD}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M73.5 82 Q80 85.5 86.5 82" fill="none" stroke="${mix('#b04a4a', sk, .25)}" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`;
}
// 전체 배경(황금빛 해질녘 하늘, 구름, 산, 세계의 건축물 실루엣, 들판) — 한 번만 그려 둠
function sceneSVG() {
  const L1 = ridge(11, 470, 70, 1600, .55), L2 = ridge(23, 520, 46, 1600, .5), L3 = ridge(37, 575, 30, 1600, .5);
  const turbine = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#e9eef0"><rect x="-1.4" y="-60" width="2.8" height="60"/><g transform="translate(0 -60)">${[0, 120, 240].map(a => `<path transform="rotate(${a + 20})" d="M0 0 L-2 -2 L0 -34 L2 -2Z"/>`).join('')}</g></g>`;
  const tower = (x, y, w, h, c) => `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" fill="${c}"/>${[...Array(Math.floor(h / 12))].map((_, i) => `<rect x="${x + 3}" y="${y - h + 5 + i * 12}" width="${w - 6}" height="3" fill="#ffd98a" opacity="${(i * 7 % 5) < 2 ? .7 : .12}"/>`).join('')}`;
  const arches = (x, y, n, w, h, c) => `<g fill="${c}"><rect x="${x}" y="${y - h}" width="${n * w}" height="${h}"/></g><g fill="#2c2438" opacity=".7">${[...Array(n)].map((_, i) => `<path d="M${x + i * w + 4} ${y} V${y - h * .55} Q${x + i * w + w / 2} ${y - h * .85} ${x + i * w + w - 4} ${y - h * .55} V${y}Z"/>`).join('')}</g>`;
  const col = (x, y, n, c) => `<g fill="${c}"><rect x="${x - 6}" y="${y - 74}" width="${n * 20 + 8}" height="8"/><path d="M${x - 10} ${y - 74} L${x + n * 10} ${y - 94} L${x + n * 20 + 12} ${y - 74}Z"/>${[...Array(n + 1)].map((_, i) => `<rect x="${x + i * 20}" y="${y - 66}" width="8" height="66"/>`).join('')}<rect x="${x - 8}" y="${y - 4}" width="${n * 20 + 24}" height="6"/></g>`;
  const fort = (x, y, c) => `<g fill="${c}"><rect x="${x}" y="${y - 50}" width="120" height="50"/><rect x="${x - 10}" y="${y - 90}" width="30" height="90"/><rect x="${x + 100}" y="${y - 90}" width="30" height="90"/>${[0, 1, 2, 3].map(i => `<rect x="${x - 10 + i * 10}" y="${y - 98}" width="6" height="8"/><rect x="${x + 100 + i * 10}" y="${y - 98}" width="6" height="8"/>`).join('')}</g><path d="M${x + 48} ${y} V${y - 28} Q${x + 60} ${y - 42} ${x + 72} ${y - 28} V${y}Z" fill="#2c2438" opacity=".7"/>`;
  return `<svg id="sceneSvg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>
    <linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16356f"/><stop offset=".35" stop-color="#3f73b8"/><stop offset=".7" stop-color="#f0b27a"/><stop offset="1" stop-color="#ffe0ad"/></linearGradient>
    <radialGradient id="sun" cx="1150" cy="480" r="420" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff8d8" stop-opacity="1"/><stop offset=".25" stop-color="#ffd98a" stop-opacity=".7"/><stop offset="1" stop-color="#ffb066" stop-opacity="0"/></radialGradient>
    <linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7aa84a"/><stop offset=".25" stop-color="#4f8a3a"/><stop offset="1" stop-color="#244a24"/></linearGradient>
    <radialGradient id="dirt" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#d6b27a"/><stop offset=".6" stop-color="#b48c55"/><stop offset="1" stop-color="#b48c55" stop-opacity="0"/></radialGradient>
    <radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#05081a" stop-opacity=".62"/></radialGradient>
    <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe4b8" stop-opacity="0"/><stop offset="1" stop-color="#ffe4b8" stop-opacity=".75"/></linearGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2c0" stop-opacity=".28"/><stop offset="1" stop-color="#fff2c0" stop-opacity="0"/></linearGradient>
    <filter id="cl" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".004 .011" numOctaves="5" seed="8"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 .97  0 0 0 0 .92  0 0 0 2.3 -.95"/></filter>
    <filter id="cl2" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .02" numOctaves="4" seed="21"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 .78  0 0 0 0 .62  0 0 0 2.2 -1.05"/></filter>
    <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .1  0 0 0 0 .2  0 0 0 0 .05  0 0 0 .9 -.28"/></filter>
    <filter id="bl"><feGaussianBlur stdDeviation="22"/></filter>
    <mask id="cm"><rect width="1600" height="520" fill="url(#cmg)"/></mask>
    <linearGradient id="cmg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".8" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#000"/></linearGradient></defs>
    <rect width="1600" height="900" fill="url(#sk)"/>
    <rect width="1600" height="520" filter="url(#cl)" opacity=".95" mask="url(#cm)"/><rect width="1600" height="520" filter="url(#cl2)" opacity=".7" mask="url(#cm)"/>
    <rect width="1600" height="900" fill="url(#sun)"/>
    <g opacity=".9"><path d="${L1}" fill="#9c86a8"/></g>
    <g transform="translate(0 -6)" opacity=".92">
      <g fill="#7f6c90">${tower(150, 500, 20, 70, '#8a7597')}${tower(176, 500, 26, 110, '#8a7597')}${tower(208, 500, 18, 84, '#8a7597')}${tower(230, 500, 30, 128, '#8a7597')}${tower(266, 500, 22, 76, '#8a7597')}<path d="M196 392 L199 360 L202 392Z" fill="#8a7597"/></g>
      <g>${col(620, 505, 5, '#a590a8')}${arches(900, 505, 6, 34, 56, '#9b86a5')}</g>
      <g>${fort(1320, 505, '#8d7a8e')}</g>
    </g>
    <path d="${L2}" fill="#6a6f86"/>
    <g>${turbine(380, 548, 1.1)}${turbine(450, 556, .9)}${turbine(520, 545, 1.2)}${turbine(1080, 560, .8)}${turbine(1150, 552, 1)}</g>
    <rect y="440" width="1600" height="160" fill="url(#haze)"/>
    <path d="${L3}" fill="#3f6b44"/>
    <g fill="#244a2c" opacity=".9">${[...Array(46)].map((_, i) => { const R = rng(90 + i); const x = R() * 1600, y = 585 + R() * 22, s = .6 + R() * .8; return `<path d="M${x} ${y} l${-7 * s} 0 l${7 * s} ${-26 * s} l${7 * s} ${26 * s}Z M${x} ${y - 10 * s} l${-6 * s} 0 l${6 * s} ${-20 * s} l${6 * s} ${20 * s}Z"/>`; }).join('')}</g>
    <rect y="590" width="1600" height="310" fill="url(#gr)"/>
    <rect y="590" width="1600" height="310" filter="url(#grain)" opacity=".55"/>
    <ellipse cx="760" cy="760" rx="760" ry="170" fill="url(#dirt)"/><ellipse cx="760" cy="760" rx="700" ry="140" filter="url(#grain)" opacity=".4"/>
    <polygon points="1150,0 1380,0 560,900 120,900" fill="url(#beam)" opacity=".35"/><polygon points="1180,0 1260,0 1000,900 800,900" fill="url(#beam)" opacity=".25"/>
    <rect width="1600" height="900" fill="url(#vg)"/></svg>`;
}
