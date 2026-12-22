// The three bowling worlds. All characters, cars, creatures and names here are original.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PIN_H, COM, BALL_R } from './physics.js';

const TAU = Math.PI * 2;
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0, ...o });
export const glow = (color, i = 2.2) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: i });
export const tex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
};
const add = (parent, geo, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; parent.add(o); return o;
};
const G = {
  ball: new THREE.SphereGeometry(1, 28, 20), low: new THREE.SphereGeometry(1, 14, 10),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 24), cone: new THREE.ConeGeometry(1, 1, 20), cap: new THREE.CapsuleGeometry(1, 1, 6, 16),
  tor: new THREE.TorusGeometry(1, 0.3, 12, 28), dome: new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI / 2),
};
const rbox = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 4, r);
const rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(4242);
const grad = (g, x0, y0, x1, y1, ...st) => { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach((c, i) => q.addColorStop(i / (st.length - 1), c)); return q; };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const star = (g, x, y, r, c, n = 5, k = 0.45, rot = -Math.PI / 2) => {
  g.fillStyle = c; g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, q = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fill();
};
const eyes = (p, y, z, gap, r, dark = 0x14101f) => { // glossy cartoon eyes
  for (const s of [-1, 1]) {
    add(p, G.low, mat(0xffffff, { roughness: 0.1 }), s * gap, y, z, r, r * 1.15, r * 0.6);
    add(p, G.low, mat(dark, { roughness: 0.05 }), s * gap * 0.94, y, z + r * 0.38, r * 0.62, r * 0.75, r * 0.4);
    add(p, G.low, glow(0xffffff, 1), s * gap * 0.94 + r * 0.2, y + r * 0.3, z + r * 0.72, r * 0.17);
  }
};

/* ---------- pins ---------- */
const PROFILE = [[0, .085], [.02, .1], [.1, .128], [.2, .165], [.32, .189], [.42, .187], [.52, .165], [.62, .128], [.7, .1], [.78, .092], [.84, .098], [.92, .118], [1.0, .129], [1.08, .125], [1.14, .1], [1.18, .06], [1.2, .001]];
const pinGeo = (() => {
  const pts = [], n = 60;
  for (let i = 0; i <= n; i++) {
    const y = PIN_H * i / n; let k = 0; while (k < PROFILE.length - 2 && PROFILE[k + 1][0] < y) k++;
    const [y0, r0] = PROFILE[k], [y1, r1] = PROFILE[k + 1], t = (y - y0) / (y1 - y0);
    pts.push(new THREE.Vector2(i === n ? 0.001 : r0 + (r1 - r0) * t, y));
  }
  const g = new THREE.LatheGeometry(pts, 32, Math.PI); g.translate(0, -COM, 0); g.computeVertexNormals(); return g;
})();
// texture space: x .5 = front, y 0 = top of the pin
const makePin = (map, extra) => {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.12 });
  return () => { const p = new THREE.Mesh(pinGeo, m); p.castShadow = true; if (extra) extra(p); return p; };
};
const ballGeo = new THREE.SphereGeometry(BALL_R, 48, 32);
const holes = (g, w, h) => { for (const [x, y] of [[-.022, 0], [.022, 0], [0, .075]]) { g.beginPath(); g.ellipse(w * (.5 + x), h * (.36 + y), w * .012, h * .024, 0, 0, TAU); g.fillStyle = '#08060c'; g.fill(); } };
const makeBall = (draw, o = {}) => () => {
  const map = tex(1024, 512, (g, w, h) => { draw(g, w, h); holes(g, w, h); });
  const b = new THREE.Mesh(ballGeo, new THREE.MeshPhysicalMaterial({ map, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04, ...(o.glow ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: o.glow } : {}), metalness: o.metal || 0 }));
  b.castShadow = true; return b;
};
const swirl = (cols, n = 70) => (g, w, h) => {
  g.fillStyle = cols[0]; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 110, c = cols[1 + i % (cols.length - 1)];
    for (const dx of [-w, 0, w]) { g.strokeStyle = c; g.globalAlpha = .5; g.lineWidth = 6 + rnd() * 22; g.beginPath(); g.arc(x + dx, y, r, rnd() * 6, rnd() * 6 + 2); g.stroke(); }
  }
  g.globalAlpha = 1;
};

/* ---------- lanes and signs ---------- */
const planks = (g, w, h, cols, line) => {
  const n = 20, pw = w / n;
  for (let i = 0; i < n; i++) for (let y = -rnd() * 300; y < h; y += 420) {
    g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.fillRect(i * pw, y, pw, 420);
    g.globalAlpha = .1; g.strokeStyle = line;
    for (let k = 0; k < 5; k++) { g.beginPath(); const x = i * pw + rnd() * pw; g.moveTo(x, y); g.bezierCurveTo(x + 5, y + 140, x - 5, y + 280, x + 2, y + 420); g.stroke(); }
    g.globalAlpha = .55; g.strokeRect(i * pw, y, pw, 420); g.globalAlpha = 1;
  }
};
const arrows = (g, w, h, c) => { // aiming arrows, about a third of the way down
  g.fillStyle = c;
  for (let i = -3; i <= 3; i++) {
    const x = w / 2 + i * w / 8, y = h * (.60 + Math.abs(i) * .012);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 13, y + 46); g.lineTo(x, y + 36); g.lineTo(x - 13, y + 46); g.fill();
    disc(g, x, h * .73, 6, c);
  }
};
const sign = (g, w, h, text, fill, edge, size = 170, y = .5) => {
  g.font = `${size}px "Bowlby One", "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.strokeStyle = edge; g.lineWidth = size * .22; g.strokeText(text, w / 2, h * y + size * .05);
  g.fillStyle = fill; g.fillText(text, w / 2, h * y);
};

/* ================= 1. STAR GUARDIANS ================= */
const S = { teal: 0x18b6b0, gold: 0xffc23d, cyan: 0x43e8ff, mag: 0xff3fa4, plum: 0x5a1f8c };
function guardian() { // Captain Sola: round teal space suit, bubble helmet, comet staff
  const p = new THREE.Group(), suit = mat(S.teal, { roughness: .3 }), gold = mat(S.gold, { metalness: .7, roughness: .25 }), white = mat(0xf4f7ff);
  for (const s of [-1, 1]) {
    add(p, G.cap, white, s * .19, .3, 0, .13, .18, .13); add(p, G.ball, gold, s * .19, .09, .05, .17, .1, .23);
    const arm = add(p, G.cap, suit, s * .47, .86, .04, .1, .16, .1); arm.rotation.z = s * .5;
    add(p, G.ball, gold, s * .6, .66, .08, .13); add(p, G.ball, gold, s * .37, 1.08, 0, .16, .12, .16);
  }
  add(p, G.ball, suit, 0, .82, 0, .37, .42, .31); add(p, G.tor, gold, 0, .62, 0, .33, .33, .26).rotation.x = Math.PI / 2;
  add(p, G.ball, white, 0, .9, .2, .2, .2, .13);
  const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? .055 : .12; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  add(p, new THREE.ExtrudeGeometry(st, { depth: .03, bevelEnabled: false }), glow(S.gold, 1.6), 0, .9, .32);
  add(p, G.ball, mat(0xc98a5b), 0, 1.4, 0, .25); eyes(p, 1.43, .21, .09, .055);
  add(p, G.tor, mat(0x7a2230), 0, 1.31, .22, .055, .03, .03);
  add(p, G.dome, mat(0x5b2a16), 0, 1.45, -.02, .265, .2, .265);
  add(p, G.ball, new THREE.MeshPhysicalMaterial({ color: 0xbff6ff, transparent: true, opacity: .2, roughness: .02, clearcoat: 1, depthWrite: false }), 0, 1.42, 0, .37).castShadow = false;
  add(p, G.tor, gold, 0, 1.13, 0, .26, .26, .2).rotation.x = Math.PI / 2;
  const staff = new THREE.Group(); staff.position.set(.64, .7, .14); p.add(staff);
  add(staff, G.cyl, white, 0, .1, 0, .03, 1.5, .03); add(staff, G.ball, glow(S.cyan, 2.6), 0, .98, 0, .13);
  const ring = add(staff, G.tor, gold, 0, .98, 0, .22, .22, .1); p.userData.spin = ring; return p;
}
function baron() { // Baron Blobula: three-eyed jelly emperor in a hovering teacup saucer
  const p = new THREE.Group(), skin = new THREE.MeshPhysicalMaterial({ color: 0xd62a86, roughness: .2, clearcoat: 1 }), metal = mat(0x6c5aa8, { metalness: .8, roughness: .25 });
  add(p, G.dome, metal, 0, .5, 0, .72, -.34, .72); add(p, G.tor, glow(0x9dff3c, 2), 0, .5, 0, .72, .72, .22).rotation.x = Math.PI / 2;
  add(p, G.ball, skin, 0, .82, 0, .5, .46, .44); add(p, G.ball, skin, 0, 1.2, 0, .36, .34, .33);
  [-.2, 0, .2].forEach((x, i) => {
    const h = i === 1 ? .34 : .2;
    add(p, G.cyl, skin, x * 1.3, 1.4 + h / 2, .05, .04, h, .04);
    add(p, G.ball, mat(0xf8ffd8, { roughness: .1 }), x * 1.5, 1.46 + h, .06, .11); add(p, G.low, mat(0x101010, { roughness: .05 }), x * 1.5, 1.46 + h, .15, .05, .06, .03);
  });
  const mouth = add(p, G.tor, mat(0x4d0632), 0, 1.12, .3, .13, .07, .06);
  for (const s of [-1, 1]) { add(p, G.cone, mat(0xffffff), s * .07, 1.15, .345, .025, -.07, .02); const t = add(p, G.cap, skin, s * .55, .85, .12, .07, .17, .07); t.rotation.z = s * 1.1; add(p, G.ball, skin, s * .75, .96, .12, .1); }
  p.userData.mouth = mouth; return p;
}
function bot(i) { // cheerful boxy crew robots
  const cols = [0xff8b3d, 0x43c6ff, 0xffd447, 0x7be06a, 0xff6fae, 0xb08cff][i % 6], p = new THREE.Group(), m = mat(cols, { roughness: .25, metalness: .2 }), d = mat(0x30304a, { metalness: .6 });
  add(p, rbox(.52, .44, .4, .12), m, 0, .62, 0); add(p, rbox(.42, .26, .06, .03), mat(0x0a1030, { roughness: .1 }), 0, .66, .19);
  for (const s of [-1, 1]) { add(p, G.low, glow(0xaef7ff, 1.8), s * .1, .68, .22, .05, .07, .03); add(p, G.cyl, d, s * .13, .24, 0, .04, .36, .04); add(p, G.ball, m, s * .13, .07, .04, .1, .07, .15); add(p, G.ball, d, s * .32, .58, 0, .09); }
  add(p, G.cyl, d, 0, .93, 0, .02, .2, .02); add(p, G.low, glow(cols, 2), 0, 1.05, 0, .055); return p;
}
const spacePin = tex(512, 512, (g, w, h) => { // grumpy little space robots
  g.fillStyle = grad(g, 0, 0, 0, h, '#eef1ff', '#d3d6f2', '#f6f4ff'); g.fillRect(0, 0, w, h);
  g.fillStyle = '#7a35c8'; g.fillRect(0, h * .355, w, h * .05); g.fillStyle = '#ff3fa4'; g.fillRect(0, h * .425, w, h * .022);
  g.fillStyle = '#2b1650'; g.fillRect(0, h * .11, w, h * .125);
  g.fillStyle = '#ffd23d'; g.beginPath(); g.ellipse(w * .5, h * .172, 60, 25, 0, 0, TAU); g.fill();
  g.fillStyle = '#1a0c30'; g.beginPath(); g.ellipse(w * .5, h * .178, 20, 19, 0, 0, TAU); g.fill();
  g.fillStyle = '#2b1650'; g.beginPath(); g.moveTo(w * .36, h * .1); g.lineTo(w * .64, h * .1); g.lineTo(w * .5, h * .165); g.fill();
  g.strokeStyle = '#c5bfe6'; g.lineWidth = 4; g.strokeRect(w * .3, h * .56, w * .4, h * .22);
  ['#43e8ff', '#ffd23d', '#ff3fa4'].forEach((c, i) => disc(g, w * (.39 + i * .11), h * .62, 14, c));
  g.fillStyle = '#7a35c8'; g.fillRect(w * .36, h * .69, w * .28, 14); g.fillRect(0, h * .9, w, h * .04);
});
const space = {
  id: 'space', name: 'Star Guardians', hello: 'Knock out Baron Blobula’s robots!',
  css: ['#43e8ff', '#ff3fa4', '#120a34'], bg: 0x0a0626, fog: [18, 62], sky: 0x9f9cff, ground: 0x2a1254, key: 0xe9ecff, neon: [S.cyan, S.mag], reflect: .62,
  trail: 0x43e8ff, confetti: [0x43e8ff, 0xff3fa4, 0xffc23d, 0xffffff, 0x9dff3c],
  pin: makePin(spacePin, p => { add(p, G.cyl, mat(0x7a35c8), 0, PIN_H - COM + .04, 0, .012, .1, .012); add(p, G.low, glow(0xff3fa4, 2), 0, PIN_H - COM + .11, 0, .032); }),
  balls: [
    makeBall((g, w, h) => { swirl(['#0b1c6b', '#1e7bff', '#43e8ff', '#7a35ff', '#0a0f3c'])(g, w, h); for (let i = 0; i < 160; i++) disc(g, rnd() * w, rnd() * h, rnd() * 3 + 1, '#fff'); }, { glow: .35 }),
    makeBall((g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, '#ffe7b0', '#ffb347', '#c8642c', '#ffd58a', '#b34d3a', '#ffcf7a', '#8a3a4a'); g.fillRect(0, 0, w, h); g.fillStyle = '#e2452f'; g.beginPath(); g.ellipse(w * .7, h * .6, 80, 36, 0, 0, TAU); g.fill(); }),
    makeBall(swirl(['#3b064a', '#ff3fa4', '#a51fff', '#ff8bd0']), { glow: .3 }),
    makeBall((g, w, h) => { g.fillStyle = '#c9cfdd'; g.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * h, r = 8 + rnd() * 36; disc(g, x, y, r, '#8e96ab'); disc(g, x + r * .15, y + r * .15, r * .8, '#a9b1c4'); } }),
    makeBall(swirl(['#0d4a1c', '#3dff6a', '#b6ff3a', '#12a84a']), { glow: .3 }),
    makeBall((g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, '#ffe27a', '#ffb51f', '#ffe27a'); g.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) star(g, (i + (r % 2) / 2 + .25) * w / 9, h * (.2 + r * .2), 34, r % 2 ? '#ffffff' : '#7a35c8'); }, { metal: .3 }),
  ],
  hero: guardian, card: '#1b0f52',
  lane: (g, w, h, e) => {
    if (!e) { planks(g, w, h, ['#241a5e', '#281d68', '#20175a', '#2d2174'], '#0b0630'); for (let i = 0; i < 260; i++) disc(g, rnd() * w, rnd() * h, rnd() * 2, '#8d86e8'); }
    else { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c6f86'; g.fillRect(6, 0, 5, h); g.fillRect(w - 11, 0, 5, h); }
    arrows(g, w, h, '#43e8ff');
  },
  mural: (g, w, h) => {
    g.fillStyle = grad(g, 0, 0, w, h, '#1a0b5c', '#5a1f8c', '#b32a86', '#3a1a8c', '#0f1f6e'); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) disc(g, rnd() * w, rnd() * h, rnd() * 2.6 + .4, '#fff');
    disc(g, w * .1, h * .55, 120, '#ff9d4a'); g.fillStyle = '#e06b35'; g.fillRect(w * .1 - 112, h * .56, 224, 20); g.fillRect(w * .1 - 105, h * .42, 210, 12);
    g.strokeStyle = '#ffe3a8'; g.lineWidth = 16; g.beginPath(); g.ellipse(w * .1, h * .55, 200, 42, -.25, -.3, Math.PI + .3); g.stroke();
    disc(g, w * .91, h * .42, 84, '#43c6ff'); disc(g, w * .925, h * .38, 70, '#6fe0ff'); star(g, w * .8, h * .75, 34, '#ffd23d'); star(g, w * .2, h * .2, 28, '#ffd23d');
    sign(g, w, h, 'STAR GUARDIANS', '#ffffff', '#2a0f6b', 176);
  },
  wall: (g, w, h) => {
    g.fillStyle = grad(g, 0, 0, 0, h, '#05031a', '#1b1050', '#3b1a78'); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) disc(g, rnd() * w, rnd() * h, rnd() * 2.2, ['#fff', '#bfe9ff', '#ffd9f0'][i % 3]);
    disc(g, w * .3, h * .45, 150, '#6a4bd8'); disc(g, w * .3 + 26, h * .45 - 22, 122, '#8a6cf0'); disc(g, w * .78, h * .32, 70, '#ff7b5a');
    g.fillStyle = '#2a2454'; for (let i = 0; i <= 8; i++) g.fillRect(i * w / 8 - 16, 0, 32, h); g.fillRect(0, 0, w, 34); g.fillRect(0, h - 80, w, 80);
  },
  build(root) {
    const hero = guardian(); hero.position.set(-3.05, .3, -20.4); hero.rotation.y = .3; hero.scale.setScalar(1.05); root.add(hero);
    const bad = baron(); bad.position.set(3.05, .45, -20.6); bad.rotation.y = -.3; root.add(bad);
    const rocks = []; for (let i = 0; i < 14; i++) { const r = add(root, new THREE.IcosahedronGeometry(1, 0), mat([0x7766aa, 0x5d6bb8, 0x8b5a9c][i % 3], { flatShading: true }), (i % 2 ? 1 : -1) * (6 + rnd() * 3), 3.2 + rnd() * 2.6, -3 - i * 1.4, .15 + rnd() * .3); r.castShadow = false; rocks.push(r); }
    const spots = crowdSpots();
    return {
      spots, friend: bot,
      update(t, dt, mood) {
        hero.userData.spin.rotation.y = t * 3; hero.position.y = .3 + Math.abs(Math.sin(t * 7)) * mood.happy * .5; hero.rotation.z = Math.sin(t * 9) * .1 * mood.happy;
        bad.position.y = .5 + Math.sin(t * 1.7) * .1; bad.rotation.z = Math.sin(t * 24) * .16 * mood.happy + Math.sin(t * 6) * .12 * mood.sad; bad.userData.mouth.scale.y = .07 + mood.sad * .07 + mood.happy * .05;
        rocks.forEach((r, i) => { r.rotation.x += dt * .2; r.rotation.y += dt * .3; r.position.y += Math.sin(t + i) * dt * .1; });
      },
    };
  },
};
function crowdSpots() { const a = []; for (let i = 0; i < 12; i++) a.push([(i % 2 ? 1 : -1) * 3.05, .3, -18.4 + Math.floor(i / 2) * 1.55]); return a; }

/* ================= 2. TURBO LOOPS ================= */
const T = { lime: 0xb6f23a, teal: 0x11c5c9, pink: 0xff4d8d, sun: 0xffd21f, ink: 0x17233f };
const CAR_STYLES = [[0xff4d8d, 0xffffff, 0], [0x1fa2ff, 0xffd21f, 1], [0x35d07f, 0x17233f, 2], [0xffd21f, 0xff4d8d, 1], [0x8a5cff, 0xb6f23a, 0], [0xf5f7ff, 0x11c5c9, 2]];
function car(i) { // nose points to +z, wheels sit on y=0
  const [c, c2, style] = CAR_STYLES[i % 6], p = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color: c, metalness: .35, roughness: .25, clearcoat: 1, clearcoatRoughness: .05 }), glass = mat(0x0d1830, { roughness: .05, metalness: .4 }), trim = mat(c2, { roughness: .3 });
  const ext = (pts, w, m, y = 0) => {
    const s = new THREE.Shape(pts.map(q => new THREE.Vector2(...q))); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 3 });
    g.translate(0, 0, -w / 2); g.rotateY(-Math.PI / 2); return add(p, g, m, 0, y, 0);
  };
  const body = [
    [[-.62, .1], [.6, .1], [.66, .17], [.36, .27], [-.1, .31], [-.6, .33], [-.66, .2]],
    [[-.6, .1], [.62, .1], [.64, .24], [.54, .31], [.05, .33], [-.55, .31], [-.64, .24]],
    [[-.64, .1], [.62, .1], [.64, .2], [.3, .3], [-.62, .37]],
  ][style], cab = [
    [[-.42, .31], [.2, .29], [-.02, .47], [-.3, .48]], [[-.46, .32], [.2, .32], [.04, .52], [-.34, .52]], [[-.3, .34], [.24, .3], [.06, .45], [-.12, .46]],
  ][style];
  ext(body, .5, paint); ext(cab, .34, glass);
  add(p, rbox(.12, .02, 1.1, .008), trim, 0, .352, -.02).visible = style !== 1; ext(cab.map(([x, y]) => [x * .9 - .01, y + .018]), .06, trim);
  if (style !== 1) { add(p, rbox(.62, .035, .16, .015), trim, 0, .54, -.6); for (const s of [-1, 1]) add(p, rbox(.03, .2, .08, .01), trim, s * .2, .44, -.58); }
  else for (const s of [-1, 1]) { const e = add(p, G.cyl, mat(0xdde4ee, { metalness: 1, roughness: .15 }), s * .2, .24, -.7, .05, .2, .05); e.rotation.x = Math.PI / 2; }
  const wheels = [];
  for (const s of [-1, 1]) {
    for (const z of [-.4, .4]) { const w = new THREE.Group(); w.position.set(s * .3, .15, z); p.add(w); wheels.push(w); add(w, G.cyl, mat(0x15161c, { roughness: .8 }), 0, 0, 0, .15, .12, .15).rotation.z = Math.PI / 2; add(w, G.cyl, mat(c2, { metalness: .7, roughness: .2 }), s * .012, 0, 0, .09, .12, .09).rotation.z = Math.PI / 2; add(w, rbox(.02, .15, .03, .005), mat(0xffffff), s * .075, 0, 0); }
    add(p, G.low, glow(0xfff3c0, 2), s * .19, .22, .66, .055, .035, .03); add(p, G.low, glow(0xff2a3a, 1.6), s * .19, .27, -.68, .05, .03, .03);
  }
  p.userData.wheels = wheels; return p;
}
function loopTrack(side) { // closed ribbon with one vertical loop
  const x0 = 5 * side, x1 = x0 + .95 * side, x2 = x1 + 2.2 * side, R = 1.55, y = 1.25, P = [], push = (x, yy, z, ux, uy, uz) => P.push([new THREE.Vector3(x, yy, z), new THREE.Vector3(ux, uy, uz)]);
  for (let z = -1; z > -9; z -= .4) push(x0, y, z, 0, 1, 0);
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; push(x0 + (x1 - x0) * i / 48, y + R - R * Math.cos(a), -9 - R * Math.sin(a), 0, Math.cos(a), Math.sin(a)); }
  for (let z = -9; z > -19; z -= .4) push(x1, y, z, 0, 1, 0);
  const turn = (cx, r, z, dir) => { for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI, b = Math.sin(a) * .55; push(cx - Math.cos(a) * r, y, z - dir * Math.sin(a) * Math.abs(r), Math.cos(a) * Math.sign(r) * b, 1, dir * Math.sin(a) * b); } };
  turn((x1 + x2) / 2, (x2 - x1) / 2, -19, 1);
  for (let z = -18.6; z < -1; z += .4) push(x2, y + Math.sin((z + 18.6) / 17.6 * Math.PI) * 1.1, z, 0, 1, 0);
  turn((x2 + x0) / 2, (x0 - x2) / 2, -1, -1);
  const N = P.length, d = [0]; for (let i = 1; i <= N; i++) d.push(d[i - 1] + P[i % N][0].distanceTo(P[i - 1][0]));
  const L = d[N], at = s => { s = ((s % L) + L) % L; let i = 0, j = N; while (j - i > 1) { const m = (i + j) >> 1; d[m] <= s ? i = m : j = m; } const t = (s - d[i]) / (d[i + 1] - d[i] || 1); return [P[i][0].clone().lerp(P[(i + 1) % N][0], t), P[i][1].clone().lerp(P[(i + 1) % N][1], t).normalize()]; };
  const frame = s => { const [p, u] = at(s), f = at(s + .12)[0].sub(at(s - .12)[0]).normalize(), r = new THREE.Vector3().crossVectors(u, f).normalize(); u.crossVectors(f, r); return { p, u, f, r }; };
  const M = 460, F = []; for (let i = 0; i <= M; i++) F.push(frame(i / M * L));
  const strip = (a, b, ya, yb) => {
    const v = [], ix = []; F.forEach(({ p, u, r }, i) => { for (const [k, l] of [[a, ya], [b, yb]]) { const q = p.clone().addScaledVector(r, k).addScaledVector(u, l); v.push(q.x, q.y, q.z); } if (i < M) { const n = i * 2; ix.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  const g = new THREE.Group(), base = mat(T.teal, { side: THREE.DoubleSide, roughness: .3 }), lip = new THREE.MeshStandardMaterial({ color: T.lime, emissive: T.lime, emissiveIntensity: .7, side: THREE.DoubleSide });
  const deck = new THREE.Mesh(strip(-.42, .42, 0, 0), base); deck.castShadow = true; g.add(deck);
  g.add(new THREE.Mesh(strip(-.42, -.42, -.05, .14), lip), new THREE.Mesh(strip(.42, .42, -.05, .14), lip));
  g.add(new THREE.Mesh(strip(-.05, .05, .012, .012), mat(0xffffff, { side: THREE.DoubleSide })));
  for (let i = 0; i < M; i += 23) if (F[i].u.y > .95 && F[i].p.y < 2.6) add(g, G.cyl, mat(0xffffff), F[i].p.x, F[i].p.y / 2, F[i].p.z, .05, F[i].p.y, .05);
  return { group: g, frame, L };
}
const carsPin = tex(512, 512, (g, w, h) => {
  g.fillStyle = '#fbfcff'; g.fillRect(0, 0, w, h);
  const n = 16, c = w / n; for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { g.fillStyle = (i + r) % 2 ? '#17233f' : '#fff'; g.fillRect(i * c, h * .33 + r * 17, c + 1, 17); }
  g.fillStyle = '#ff4d8d'; g.fillRect(0, 0, w, h * .13); g.fillStyle = '#ffd21f'; g.fillRect(0, h * .13, w, h * .025);
  disc(g, w * .5, h * .67, 66, '#11c5c9'); star(g, w * .5, h * .67, 50, '#ffffff'); disc(g, 0, h * .67, 50, '#ffd21f'); disc(g, w, h * .67, 50, '#ffd21f');
  g.fillStyle = '#ff4d8d'; g.fillRect(0, h * .9, w, h * .05);
});
const wheelBall = (rim, tyre, ac) => makeBall((g, w, h) => {
  g.fillStyle = tyre; g.fillRect(0, 0, w, h); g.fillStyle = rim; g.fillRect(0, 0, w, h * .3); g.fillRect(0, h * .7, w, h * .3);
  g.fillStyle = ac; for (let i = 0; i < 10; i++) { g.fillRect(i * w / 10, 0, w / 22, h * .24); g.fillRect(i * w / 10, h * .76, w / 22, h * .24); }
  g.fillRect(0, h * .3, w, 10); g.fillRect(0, h * .7 - 10, w, 10);
  g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 9; for (let i = 0; i < 28; i++) { const x = i * w / 28; g.beginPath(); g.moveTo(x, h * .36); g.lineTo(x + 18, h * .5); g.lineTo(x, h * .64); g.stroke(); }
});
const skyline = (g, w, h, base, cols) => { for (let i = 0; i < 40; i++) { const bw = w / 34, bh = h * (.18 + rnd() * .34), x = i * w / 38 - 10; g.fillStyle = cols[i % cols.length]; g.fillRect(x, base - bh, bw, bh); g.fillStyle = 'rgba(255,240,170,.75)'; for (let a = 8; a < bw - 8; a += 14) for (let b = 12; b < bh - 8; b += 20) if (rnd() > .5) g.fillRect(x + a, base - bh + b, 6, 9); } };
const cars = {
  id: 'cars', name: 'Turbo Loops', hello: 'Smash the pins and send the cars flying!',
  css: ['#ffd21f', '#ff4d8d', '#0b3a63'], bg: 0x0d3c66, fog: [24, 80], sky: 0xc9f1ff, ground: 0x2b5b86, key: 0xfff4dc, neon: [T.sun, T.pink], reflect: .72,
  trail: 0xffb21f, confetti: [T.sun, T.pink, T.teal, T.lime, 0xffffff],
  pin: makePin(carsPin), balls: [wheelBall('#ffd21f', '#1b2030', '#ff4d8d'), wheelBall('#eef4ff', '#d3204f', '#1fa2ff'), wheelBall('#11c5c9', '#17233f', '#b6f23a'), wheelBall('#ffffff', '#5a35d6', '#ffd21f'),
    makeBall((g, w, h) => { const c = w / 16; for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#17233f' : '#ffffff'; g.fillRect(x * c, y * c, c + 1, c + 1); } g.fillStyle = '#ff4d8d'; g.fillRect(0, h * .46, w, h * .08); }),
    makeBall((g, w, h) => { ['#ff4d8d', '#ff9a3d', '#ffd21f', '#35d07f', '#1fa2ff', '#8a5cff'].forEach((c, i) => { g.fillStyle = c; for (let k = 0; k < 2; k++) g.fillRect((k * 6 + i) * w / 12, 0, w / 12 + 1, h); }); }, { metal: .35 })],
  hero: () => { const p = new THREE.Group(), c = car(0); c.scale.setScalar(1.35); c.rotation.y = .8; c.position.y = .4; p.add(c); return p; }, card: '#0a6fa8',
  lane: (g, w, h, e) => {
    if (e) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); arrows(g, w, h, '#806a10'); return; }
    planks(g, w, h, ['#e9b878', '#f0c386', '#e2ad6b', '#edbd7d'], '#8a5626');
    g.fillStyle = '#ff4d8d'; g.fillRect(0, 0, 14, h); g.fillRect(w - 14, 0, 14, h);
    const c = w / 14; for (let r = 0; r < 2; r++) for (let i = 0; i < 14; i++) { g.fillStyle = (i + r) % 2 ? '#17233f' : '#fff'; g.fillRect(i * c, h * .775 + r * c, c + 1, c); }
    arrows(g, w, h, '#17233f');
  },
  mural: (g, w, h) => {
    g.fillStyle = grad(g, 0, 0, 0, h, '#1390d8', '#5fd0f2', '#ffe38a'); g.fillRect(0, 0, w, h); disc(g, w * .5, h * .9, 210, '#fff2b8');
    skyline(g, w, h, h, ['#0d5c94', '#1273ae', '#0a4a7c']);
    for (const [i, c] of [[0, '#ff4d8d'], [1, '#ffd21f'], [2, '#b6f23a']]) { g.strokeStyle = c; g.lineWidth = 16; for (const m of [0, 1]) { g.beginPath(); const X = x => m ? w - x : x; g.moveTo(X(0), h * .8 + i * 18); g.lineTo(X(170), h * .8 + i * 18); g.arc(X(190), h * .5 + i * 9, 130 - i * 18, Math.PI / 2, Math.PI / 2 + (m ? TAU : -TAU), !m); g.lineTo(X(420), h * .8 + i * 18); g.stroke(); } }
    sign(g, w, h, 'TURBO LOOPS', '#ffd21f', '#17233f', 205);
  },
  wall: (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, '#0c4f8c', '#1c8fcf', '#7fdcf0'); g.fillRect(0, 0, w, h); for (let i = 0; i < 14; i++) { const x = rnd() * w, y = h * (.12 + rnd() * .25); for (let k = 0; k < 4; k++) disc(g, x + k * 26, y - (k % 3) * 9, 24, 'rgba(255,255,255,.55)'); } skyline(g, w, h, h, ['#0d5c94', '#1273ae', '#0a4a7c']); const c = 32; for (let r = 0; r < 2; r++) for (let i = 0; i < w / c; i++) { g.fillStyle = (i + r) % 2 ? '#17233f' : '#fff'; g.fillRect(i * c, h - 64 + r * c, c, c); } },
  build(root) {
    const tracks = [loopTrack(-1), loopTrack(1)]; tracks.forEach(t => root.add(t.group));
    const run = []; const join = i => { const k = i % 2, c = car(i); root.add(c); run.push({ c, k, s: tracks[k].L * ((run.length * .37) % 1), v: 6 + (i % 3) }); return c; };
    for (let i = 0; i < 4; i++) join(i);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) for (let j = 0; j < 3 - (k % 2); j++) { const y = add(root, G.tor, mat([0x20242e, 0xffffff, 0xff4d8d][j], { roughness: .7 }), s * 3.05, .42 + j * .2, -20.6 + k * 4.2, .3, .3, .36); y.rotation.x = Math.PI / 2; }
      const f = new THREE.Group(); f.position.set(s * 3.05, .3, -18.6); root.add(f); add(f, G.cyl, mat(0xffffff), 0, .8, 0, .035, 1.6, .035);
      const fl = add(f, new THREE.PlaneGeometry(.8, .5, 10, 1), mat(0xffffff, { side: THREE.DoubleSide, map: tex(160, 100, (g) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { g.fillStyle = (i + j) % 2 ? '#17233f' : '#fff'; g.fillRect(i * 20, j * 20, 20, 20); } }) }), -s * .42, 1.35, 0); f.userData.fl = fl; (this.flags ||= []).push(fl);
    }
    const flags = this.flags.splice(0); let boost = 0;
    return {
      spots: null, friend: car, join: i => join(i + 4),
      update(t, dt, mood) {
        boost += (mood.happy * 9 - boost) * Math.min(1, dt * 3);
        for (const r of run) { r.s += (r.v + boost) * dt; const { p, u, f, r: rt } = tracks[r.k].frame(r.s); r.c.position.copy(p); r.c.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rt, u, f)); r.c.userData.wheels.forEach(w => w.rotation.x += dt * (r.v + boost) * 6); }
        for (const fl of flags) { const a = fl.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(t * (6 + mood.happy * 8) + a.getX(i) * 7) * .07); a.needsUpdate = true; }
      },
    };
  },
};

/* ================= 3. CRITTER COVE ================= */
// body, belly, accent, feature
const CRITTERS = [
  { name: 'Mossnug', b: 0x5fae4e, y: 0xe9f0c4, a: 0xff6f61, f: 'shroom' }, { name: 'Glimbo', b: 0x3f8fe0, y: 0xd8f3ff, a: 0x57f0d0, f: 'fins' },
  { name: 'Snailoo', b: 0xff9466, y: 0xffe6c9, a: 0x8a5cff, f: 'shell' }, { name: 'Flutterfuzz', b: 0xf49ac6, y: 0xfff0f6, a: 0x9a7bff, f: 'wings' },
  { name: 'Rocklet', b: 0x8d8ba6, y: 0xd9d8e6, a: 0x4ef0e4, f: 'gems' }, { name: 'Lampkin', b: 0xa98be8, y: 0xefe6ff, a: 0xffd86a, f: 'lamp' },
];
export const critterName = i => CRITTERS[i % 6].name;
function critter(i) {
  const d = CRITTERS[i % 6], p = new THREE.Group(), m = mat(d.b, { roughness: .6 }), b = mat(d.y, { roughness: .7 }), a = mat(d.a, { roughness: .35 });
  add(p, G.ball, m, 0, .5, 0, .42, .44, .38); add(p, G.ball, b, 0, .4, .14, .3, .3, .28); eyes(p, .64, .32, .15, .095);
  add(p, G.low, mat(0x4a2030), 0, .5, .395, .05, .03, .03);
  for (const s of [-1, 1]) { add(p, G.ball, m, s * .2, .08, .1, .15, .09, .2); const h = add(p, G.ball, m, s * .4, .42, .12, .1, .16, .1); h.rotation.z = s * .5; }
  if (d.f === 'shroom') { add(p, G.cyl, b, 0, .98, 0, .1, .2, .1); add(p, G.dome, a, 0, 1.02, 0, .4, .3, .4); for (const [x, y, z] of [[0, 1.28, .14], [.24, 1.18, .16], [-.22, 1.17, .2]]) add(p, G.low, b, x, y, z, .06); }
  if (d.f === 'fins') { const f = add(p, G.cone, a, 0, 1.0, -.08, .07, .42, .24); f.rotation.x = -.3; for (const s of [-1, 1]) { const q = add(p, G.cone, a, s * .5, .72, 0, .05, .36, .2); q.rotation.z = -s * 1.1; } }
  if (d.f === 'shell') { add(p, G.ball, a, 0, .72, -.34, .2, .42, .42); const r = add(p, G.tor, mat(0xffd86a), .12, .74, -.34, .24, .24, .2); r.rotation.y = Math.PI / 2; r.position.x = .17; const l = r.clone(); l.position.x = -.17; p.add(l); for (const s of [-1, 1]) { add(p, G.cyl, m, s * .14, .98, .1, .025, .24, .025); add(p, G.low, a, s * .14, 1.12, .1, .06); } }
  if (d.f === 'wings') { p.userData.flap = []; for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * .3, .62, -.2); add(w, G.ball, a, s * .32, .2, 0, .34, .28, .03); add(w, G.ball, b, s * .26, -.18, 0, .22, .18, .03); add(w, G.ball, mat(0xffd86a), s * .36, .22, .025, .12, .1, .02); p.add(w); p.userData.flap.push([w, s]); const an = add(p, G.cyl, m, s * .13, 1.02, 0, .018, .26, .018); an.rotation.z = -s * .4; add(p, G.low, a, s * .19, 1.15, 0, .05); } }
  if (d.f === 'gems') for (const [x, y, z, r, k] of [[0, 1, -.05, 0, .16], [.22, .92, -.08, -.5, .12], [-.22, .92, -.08, .5, .12], [0, .75, -.36, 0, .13]]) { const q = add(p, new THREE.OctahedronGeometry(1), new THREE.MeshStandardMaterial({ color: d.a, emissive: d.a, emissiveIntensity: .7, flatShading: true }), x, y, z, k * .7, k * 1.7, k * .7); q.rotation.z = r; }
  if (d.f === 'lamp') { for (const s of [-1, 1]) { const e = add(p, G.ball, m, s * .3, .93, -.02, .11, .24, .06); e.rotation.z = -s * .7; } const t = add(p, G.tor, m, 0, .72, -.46, .3, .3, .15); t.rotation.y = Math.PI / 2; add(p, G.ball, glow(d.a, 2), 0, 1.06, -.46, .13); }
  return p;
}
const critPin = tex(512, 512, (g, w, h) => { // sleepy little woodland skittles
  g.fillStyle = grad(g, 0, 0, 0, h, '#fff8e6', '#ffeec9', '#f6dcab'); g.fillRect(0, 0, w, h);
  g.fillStyle = '#5fae4e'; g.fillRect(0, 0, w, h * .085); for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(i * w / 12, h * .08); g.lineTo((i + 1) * w / 12, h * .08); g.lineTo((i + .5) * w / 12, h * .125); g.fill(); }
  for (const s of [-1, 1]) { disc(g, w * (.5 + s * .13), h * .178, 23, '#2c1a2e'); disc(g, w * (.5 + s * .13) + 7, h * .168, 8, '#fff'); disc(g, w * (.5 + s * .24), h * .215, 15, 'rgba(255,120,120,.55)'); }
  g.strokeStyle = '#2c1a2e'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(w * .5, h * .19, 16, .3, Math.PI - .3); g.stroke();
  g.fillStyle = '#ff6f61'; g.fillRect(0, h * .33, w, h * .05); g.fillStyle = '#3cb8a4'; g.fillRect(0, h * .4, w, h * .025);
  for (let k = 0; k < 4; k++) { const x = (k + .5) * w / 4, y = h * .67; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; disc(g, x + Math.cos(a) * 24, y + Math.sin(a) * 24, 16, ['#ff6f61', '#8a5cff'][k % 2]); } disc(g, x, y, 14, '#ffd86a'); }
  g.fillStyle = '#5fae4e'; for (let i = 0; i < 24; i++) { g.beginPath(); g.moveTo(i * w / 24, h); g.lineTo((i + 1) * w / 24, h); g.lineTo((i + .5) * w / 24, h * .87); g.fill(); }
});
const egg = (base, spot, spot2) => makeBall((g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < 34; i++) { const x = rnd() * w, y = h * (.12 + rnd() * .76), r = 14 + rnd() * 32; for (const dx of [-w, 0, w]) { disc(g, x + dx, y, r, i % 2 ? spot : spot2); disc(g, x + dx - r * .25, y - r * .25, r * .35, 'rgba(255,255,255,.35)'); } }
});
const mushroom = (root, x, y, z, s, c) => { const p = new THREE.Group(); p.position.set(x, y, z); p.scale.setScalar(s); root.add(p); add(p, G.cyl, mat(0xf4e6cf), 0, .5, 0, .22, 1, .22); add(p, G.dome, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .45, roughness: .4 }), 0, .9, 0, .8, .62, .8); add(p, G.cyl, mat(0xffe9c9), 0, .9, 0, .76, .04, .76); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = .25 + (i % 3) * .17; add(p, G.low, mat(0xfff6e0), Math.cos(a) * r, .9 + .62 * Math.sqrt(Math.max(0, 1 - (r / .8) ** 2)), Math.sin(a) * r, .1, .06, .1); } return p; };
const critters = {
  id: 'critters', name: 'Critter Cove', hello: 'Every strike and spare finds a new critter!',
  css: ['#ffd86a', '#3cb8a4', '#123a34'], bg: 0x123c3c, fog: [16, 60], sky: 0xffe3b8, ground: 0x2f6a4c, key: 0xffe2b0, neon: [0xffc24a, 0x3ff0c0], reflect: .8,
  trail: 0xb8ff7a, confetti: [0xff6f61, 0xffd86a, 0x57f0d0, 0xa98be8, 0xffffff],
  pin: makePin(critPin, p => { const l = add(p, G.ball, mat(0x5fae4e), .06, PIN_H - COM + .03, 0, .09, .02, .05); l.rotation.z = .5; }),
  balls: [egg('#fff0cf', '#ff6f61', '#3cb8a4'), egg('#7fd8f0', '#2f6fd6', '#ffffff'), egg('#b89af2', '#ffd86a', '#6a3fc4'), egg('#8fdc6a', '#2f8a4c', '#fff3a8'),
    makeBall((g, w, h) => { g.fillStyle = '#ffc93a'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a2414'; for (let i = 0; i < 4; i++) g.fillRect(0, h * (.13 + i * .22), w, h * .1); }),
    makeBall((g, w, h) => { g.fillStyle = '#ff4d63'; g.fillRect(0, 0, w, h); g.fillStyle = '#4fae4e'; g.fillRect(0, 0, w, h * .13); for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(i * w / 12, h * .12); g.lineTo((i + 1) * w / 12, h * .12); g.lineTo((i + .5) * w / 12, h * .27); g.fill(); } for (let r = 0; r < 5; r++) for (let i = 0; i < 14; i++) { g.fillStyle = '#ffe9a0'; g.beginPath(); g.ellipse((i + (r % 2) / 2 + .2) * w / 14, h * (.36 + r * .13), 7, 13, 0, 0, TAU); g.fill(); } })],
  hero: () => { const p = new THREE.Group(), c = critter(0); c.scale.setScalar(1.15); c.rotation.y = .35; p.add(c); return p; }, card: '#1f7a5c',
  lane: (g, w, h, e) => { if (e) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); return; } planks(g, w, h, ['#b8743c', '#c27f45', '#ad6a34', '#cb8a50'], '#4a240e'); arrows(g, w, h, '#fff0cf'); },
  mural: (g, w, h) => {
    g.fillStyle = grad(g, 0, 0, 0, h, '#ff8a6a', '#ffc27a', '#ffe9a8'); g.fillRect(0, 0, w, h); disc(g, w * .5, h * .72, 200, '#fff3c4');
    for (const [c, b, k] of [['#5fa88a', .62, 1], ['#2f8068', .78, 2], ['#175446', .92, 3]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * b - Math.sin(x / (170 / k) + k) * 42 - Math.sin(x / 61 + k * 2) * 16); g.lineTo(w, h); g.fill(); }
    for (const [x, c] of [[.07, '#ff6f61'], [.14, '#8a5cff'], [.87, '#3cb8a4'], [.94, '#ff6f61']]) { g.fillStyle = '#ffeccf'; g.fillRect(w * x - 16, h * .55, 32, h * .5); g.fillStyle = c; g.beginPath(); g.arc(w * x, h * .58, 88, Math.PI, 0); g.fill(); disc(g, w * x - 32, h * .5, 13, '#fff6e0'); disc(g, w * x + 26, h * .47, 16, '#fff6e0'); }
    sign(g, w, h, 'CRITTER COVE', '#fff8e0', '#1c4a3c', 190);
  },
  wall: (g, w, h) => {
    g.fillStyle = grad(g, 0, 0, 0, h, '#e8785e', '#f2ab6a', '#5fa88a'); g.fillRect(0, 0, w, h);
    for (const [c, n, s] of [['#3f8f74', 26, .5], ['#256a55', 20, .75], ['#123f34', 14, 1]]) for (let i = 0; i < n; i++) { const x = (i + rnd() * .6) * w / n, y = h * (.75 - .3 * s + rnd() * .1), r = 60 * s + 40; g.fillStyle = c; g.fillRect(x - 9 * s, y, 18 * s, h); disc(g, x, y, r, c); disc(g, x - r * .7, y + r * .45, r * .7, c); disc(g, x + r * .7, y + r * .45, r * .7, c); }
  },
  build(root) {
    const crew = [[0, -3.05, -20.5], [3, 3.05, -20.5]].map(([i, x, z]) => { const c = critter(i); c.position.set(x, .3, z); c.rotation.y = -x * .12; c.scale.setScalar(1.35); root.add(c); return c; });
    const sh = []; for (const s of [-1, 1]) [[8.4, -21, 3.3, 0xff6f61], [7.2, -16.5, 2, 0x8a5cff], [8.7, -12, 3, 0x3cb8a4], [7.6, -7, 2.2, 0xffa94a]].forEach(([x, z, k, c]) => sh.push(mushroom(root, s * x, .2, z, k, c)));
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const y = 5.4 - Math.sin(i / 8 * Math.PI) * .9, l = add(root, G.low, glow([0xffc24a, 0xff7a5a, 0x57f0d0][i % 3], 1.7), s * 4.2, y, -2 - i * 2.1, .14, .19, .14); l.castShadow = false; add(root, G.cyl, mat(0x2a1a10), s * 4.2, (y + 7) / 2, -2 - i * 2.1, .008, 7 - y, .008).castShadow = false; }
    const n = 70, pos = new Float32Array(n * 3), seed = []; for (let i = 0; i < n; i++) seed.push([(rnd() - .5) * 16, .8 + rnd() * 4, -rnd() * 22, rnd() * 9]);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const flies = new THREE.Points(pg, new THREE.PointsMaterial({ size: .09, color: new THREE.Color(3, 2.6, .9), transparent: true, map: tex(32, 32, g => { const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); }), depthWrite: false })); flies.frustumCulled = false; root.add(flies);
    return {
      spots: crowdSpots(), friend: critter,
      update(t, dt, mood) {
        crew.forEach((c, i) => { c.position.y = .3 + Math.abs(Math.sin(t * 7 + i)) * .55 * mood.happy; c.scale.y = 1.35 * (1 + Math.sin(t * 2.4 + i) * .025 - mood.sad * .15); flap(c, t, mood); });
        sh.forEach((m, i) => m.scale.y = m.scale.x * (1 + Math.sin(t * (1.5 + mood.happy * 8) + i) * (.015 + mood.happy * .06)));
        seed.forEach(([x, y, z, k], i) => { pos[i * 3] = x + Math.sin(t * .5 + k) * .7; pos[i * 3 + 1] = y + Math.sin(t * .8 + k * 2) * .4; pos[i * 3 + 2] = z + Math.cos(t * .4 + k) * .7; }); pg.attributes.position.needsUpdate = true;
      },
    };
  },
};
export const flap = (c, t, mood) => c.userData.flap?.forEach(([w, s]) => w.rotation.y = s * Math.sin(t * (6 + mood.happy * 10)) * .5);

export const THEMES = [space, cars, critters];
