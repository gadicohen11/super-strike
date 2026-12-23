import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Sim, HOOK, SPOTS, HALF, GUT_W, HEAD_Z, LANE_END, BALL_R, COM } from './physics.js';
import { THEMES, mat, glow, tex, flap, critterName } from './themes.js';
import { fx, rolling, play, unlock, setSfx, setMusic } from './audio.js';

const $ = s => document.querySelector(s), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEY = 'superStrike_v1';
const save = { theme: 0, players: 1, frames: 5, diff: 0, sfx: true, music: true, ball: [0, 0, 0], ball2: [1, 1, 1], best: {}, friends: [0, 0, 0], seen: false };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { }
if (save.bump === false) save.diff = 1; delete save.bump;
const LEVELS = [{ name: 'Easy', bump: true, help: .55, comp: 1, aim: .1, guide: 1 }, { name: 'Medium', bump: false, help: .25, comp: 1, aim: .1, guide: 1 }, { name: 'Hard', bump: false, help: 0, comp: .5, aim: .13, guide: .8 }];
const lev = () => LEVELS[save.diff] || LEVELS[0];
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };
if (!THEMES[save.theme]) save.theme = 0;

let state = 'title', spin = 0, ballX = 0, players = [], turn = 0, frame = 0, stand = 10, tState = 0, downNow = 0, sweep = null, serial = 0;

/* ---------- renderer ---------- */
const canvas = $('#gl');
const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .92;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, .1, 120);
const pm = new THREE.PMREMGenerator(R); const envTex = pm.fromScene(new RoomEnvironment(), .04).texture;
scene.environment = envTex; scene.environmentIntensity = .34;
const composer = new EffectComposer(R, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .24, .45, 1.05);
composer.addPass(new RenderPass(scene, cam)); composer.addPass(bloom); composer.addPass(new OutputPass());

const hemi = new THREE.HemisphereLight(0xffffff, 0x333355, .75); scene.add(hemi);
const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(3.5, 13, -4); key.target.position.set(0, 0, -13); scene.add(key, key.target);
key.castShadow = true; key.shadow.mapSize.set(1024, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .03;
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 18, bottom: -18, near: 1, far: 34 });
const deck = new THREE.PointLight(0xffffff, 9, 9, 1.6); deck.position.set(0, 3, -21.2); scene.add(deck);
const sideL = [-1, 1].map(s => { const l = new THREE.PointLight(0xffffff, 8, 13, 1.6); l.position.set(s * 4, 2.4, -17); scene.add(l); return l; });

/* ---------- the alley shell, shared by every world ---------- */
const shell = new THREE.Group(); scene.add(shell);
const L0 = 8, LEN = L0 - LANE_END, MID = (L0 + LANE_END) / 2;
const laneMat = new THREE.MeshStandardMaterial({ roughness: .22, transparent: true, emissive: 0xffffff, emissiveIntensity: 1.6 });
const flat = (w, l, m, x, y, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; shell.add(o); return o; };
flat(HALF * 2, LEN, laneMat, 0, 0, MID);
const mirror = new Reflector(new THREE.PlaneGeometry(HALF * 2, LEN), { textureWidth: 640, textureHeight: 640, color: 0x8c8c8c, multisample: 0 });
mirror.rotation.x = -Math.PI / 2; mirror.position.set(0, -.012, MID); shell.add(mirror);
const sideLane = new THREE.MeshStandardMaterial({ roughness: .16, emissive: 0xffffff, emissiveIntensity: 1 });
const gutM = new THREE.MeshStandardMaterial({ roughness: .3, metalness: .5, side: THREE.BackSide }), divM = new THREE.MeshStandardMaterial({ roughness: .35 }), neonA = glow(0xffffff, 1.25), neonB = glow(0xffffff, 1.25), panelM = new THREE.MeshStandardMaterial({ roughness: .5 });
const gGeo = new THREE.CylinderGeometry(GUT_W / 2, GUT_W / 2, LEN, 18, 1, true, Math.PI / 2, Math.PI);
const bx = (w, h, d, m, x, y, z, p = shell) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.receiveShadow = true; p.add(o); return o; };
for (const c of [-1, 0, 1]) for (const s of [-1, 1]) {
  const g = new THREE.Mesh(gGeo, gutM); g.rotation.x = -Math.PI / 2; g.rotation.y = 0; g.position.set(c * 6.1 + s * (HALF + GUT_W / 2), .02, MID); g.receiveShadow = true; shell.add(g);
}
const dividers = [-9.15, -3.05, 3.05, 9.15].map(x => bx(1.1, .5, LEN, divM, x, .05, MID));
for (const x of [-3.05, 3.05]) for (const s of [-1, 1]) bx(.045, .05, LEN - 9, s * x > 0 ? neonB : neonA, x + s * .53, .3, MID - 4.4);
for (const s of [-1, 1]) flat(HALF * 2, LEN, sideLane, s * 6.1, 0, MID);
const apron = new THREE.MeshStandardMaterial({ roughness: .25 }); const ap = flat(26, 9, apron, 0, .012, 4.65); ap.scale.y = 1; bx(HALF * 2, .015, .1, neonA, 0, .012, .13);
const wallM = new THREE.MeshBasicMaterial({ color: 0xbbbbbb });
for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(40, 7.4), wallM); w.rotation.y = -s * Math.PI / 2; w.position.set(s * 9.9, 3.6, -9); shell.add(w); bx(.08, .08, 36, s > 0 ? neonB : neonA, s * 9.75, .55, -9); bx(.08, .08, 36, s > 0 ? neonB : neonA, s * 9.75, 6.6, -9); }
const ceilM = new THREE.MeshStandardMaterial({ roughness: .8 }); bx(20, .2, 40, ceilM, 0, 7.4, -9);
for (let i = 0; i < 8; i++) { bx(7.5, .07, .16, i % 2 ? neonA : neonB, 0, 7.25, 2 - i * 3); }
const muralM = new THREE.MeshStandardMaterial({ roughness: .5, emissive: 0xffffff, emissiveIntensity: .32 });
const mural = new THREE.Mesh(new THREE.PlaneGeometry(19.8, 4.95), muralM); mural.position.set(0, 4.65, -22.95); shell.add(mural);
bx(19.8, 5.1, .3, panelM, 0, 4.72, -23.15); bx(19.8, .09, .09, neonB, 0, 2.14, -22.9);
const pitM = new THREE.MeshStandardMaterial({ color: 0x0b0b16, roughness: .9 }); bx(20, 5, .2, pitM, 0, .6, -30.1); bx(20, .1, 3, pitM, 0, -1.4, -28.8);
for (const x of [-9.15, -3.05, 3.05, 9.15]) bx(1.1, 3.4, 7, panelM, x, .8, -26.6);
// neighbour racks, for depth
const sidePins = new THREE.Group(); shell.add(sidePins);
// bumpers
const bumpers = new THREE.Group(); shell.add(bumpers);
for (const s of [-1, 1]) { bx(.14, .2, LEN - 4, neonA, s * (HALF + .09), .3, MID + 1.6, bumpers); for (let i = 0; i < 9; i++) bx(.06, .5, .06, divM, s * (HALF + .09), 0, 5 - i * 3.6, bumpers); }
// pinsetter
const sweeper = new THREE.Group(); shell.add(sweeper); bx(HALF * 2 + 1.7, .75, .14, panelM, 0, 0, 0, sweeper).castShadow = true; bx(HALF * 2 + 1.7, .08, .17, neonB, 0, -.24, 0, sweeper); bx(HALF * 2 + 1.7, .08, .17, neonA, 0, .24, 0, sweeper);
// ball return
const ret = new THREE.Group(); ret.position.set(3.6, 0, 1.2); shell.add(ret); const rb = new THREE.Mesh(new THREE.CapsuleGeometry(.62, 1.5, 6, 20), panelM); rb.rotation.x = Math.PI / 2; rb.scale.y = 1; rb.position.y = .28; rb.castShadow = true; ret.add(rb); const rt = new THREE.Mesh(new THREE.TorusGeometry(.62, .05, 10, 40), neonB); rt.position.set(0, .28, .75); ret.add(rt);
const retBalls = new THREE.Group(); ret.add(retBalls);
// aim chevrons
const chevG = new THREE.Shape(); [[0, .28], [.3, -.05], [.3, -.25], [0, .08], [-.3, -.25], [-.3, -.05]].forEach((p, i) => chevG[i ? 'lineTo' : 'moveTo'](...p));
const chevM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }); const chev = new THREE.Group(); shell.add(chev);
for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(new THREE.ShapeGeometry(chevG), chevM.clone()); c.rotation.x = -Math.PI / 2; chev.add(c); }

/* ---------- effects ---------- */
const N = 220, confM = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(.11, .17), confM, N), bits = []; conf.frustumCulled = false; scene.add(conf);
const O = new THREE.Object3D(), col = new THREE.Color();
for (let i = 0; i < N; i++) { bits.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: Math.random() * 6 }); O.scale.setScalar(0); O.updateMatrix(); conf.setMatrixAt(i, O.matrix); conf.setColorAt(i, col.set(0xffffff)); }
let bi = 0;
function burst(x, y, z, n, pow, hot = 1.6) {
  const cs = TH.confetti; if (calm) n = Math.round(n / 4);
  for (let i = 0; i < n; i++) { const b = bits[bi = (bi + 1) % N]; b.life = 1.6 + Math.random() * 1.2; b.p.set(x + (Math.random() - .5) * .5, y, z); const a = Math.random() * 6.28, u = Math.random(); b.v.set(Math.cos(a) * pow * (1 - u * .5), pow * (.5 + u), Math.sin(a) * pow * .6 + pow * .3); conf.setColorAt(bi, col.set(cs[i % cs.length]).multiplyScalar(hot)); }
  conf.instanceColor.needsUpdate = true;
}
function stepBits(dt) {
  for (let i = 0; i < N; i++) { const b = bits[i]; if (b.life <= 0 && b.dead) continue; b.life -= dt; b.dead = b.life <= 0; b.v.y -= 6.5 * dt; b.v.multiplyScalar(1 - dt * 1.3); b.p.addScaledVector(b.v, dt); if (b.p.y < .04) { b.p.y = .04; b.v.set(0, 0, 0); } O.position.copy(b.p); O.rotation.set(b.r + b.life * 7, b.life * 5, b.r); O.scale.setScalar(b.dead ? 0 : Math.min(1, b.life * 2)); O.updateMatrix(); conf.setMatrixAt(i, O.matrix); }
  conf.instanceMatrix.needsUpdate = true;
}
const TN = 22, trailM = new THREE.MeshBasicMaterial({ transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false }), trail = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL_R, 14, 10), trailM, TN), tp = []; trail.frustumCulled = false; scene.add(trail);
const shock = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); shock.rotation.x = -Math.PI / 2; shock.visible = false; scene.add(shock); let shockT = 9;

/* ---------- worlds ---------- */
let TH = THEMES[save.theme], world = null, live = null, crowd = [], pins = [], ball = null; const mood = { happy: 0, sad: 0 };
const cache = {};
const sim = new Sim((kind, v, p) => {
  if (kind === 'ballpin') { fx.pin(v * 1.3); if (!impact) { impact = true; shake = Math.min(.22, v * .012); burst(p.x, .7, p.z - .4, 26, 3.6); shock.position.set(p.x, .05, p.z); shockT = 0; if (!calm) slow = .5; } }
  else if (kind === 'pinpin') fx.pin(v); else if (kind === 'pinfloor') fx.floor(v);
  else if (kind === 'bumper') { fx.bumper(); burst(p.x, .4, p.z, 8, 2); }
  else if (kind === 'gutter') { fx.gutter(); mood.sad = 1; }
});
function dispose(o) { o.traverse(m => { if (m.isMesh && m.parent && !m.isInstancedMesh) { const g = m.geometry; if (g && g.userData.own) g.dispose(); } }); }
function setTheme(i) {
  save.theme = i; TH = THEMES[i]; const [a, b, d] = TH.css, st = document.documentElement.style; st.setProperty('--a', a); st.setProperty('--b', b); st.setProperty('--d', d);
  const c = cache[TH.id] ||= { lane: tex(512, 4096, (g, w, h) => TH.lane(g, w, h, false)), laneE: tex(256, 2048, (g, w, h) => TH.lane(g, w, h, true)), mural: tex(2048, 512, TH.mural), wall: tex(2048, 400, TH.wall) };
  scene.background = new THREE.Color(TH.bg); scene.fog = new THREE.Fog(TH.bg, ...TH.fog);
  laneMat.map = c.lane; laneMat.emissiveMap = c.laneE; laneMat.opacity = TH.reflect; laneMat.needsUpdate = true; sideLane.map = c.lane; sideLane.emissiveMap = c.laneE; sideLane.needsUpdate = true;
  muralM.map = muralM.emissiveMap = c.mural; muralM.needsUpdate = true; wallM.map = c.wall; wallM.needsUpdate = true;
  hemi.color.set(TH.sky); hemi.groundColor.set(TH.ground); key.color.set(TH.key); neonA.emissive.set(TH.neon[0]); neonB.emissive.set(TH.neon[1]); sideL.forEach((l, k) => l.color.set(TH.neon[k]));
  const base = new THREE.Color(TH.css[2]); divM.color.copy(base).lerp(new THREE.Color(TH.sky), .22); panelM.color.copy(base).lerp(new THREE.Color(TH.sky), .12); gutM.color.copy(base).multiplyScalar(.7); ceilM.color.copy(base).multiplyScalar(.5); apron.color.copy(base).lerp(new THREE.Color(TH.sky), .16);
  trailM.color.set(TH.trail); shock.material.color.set(TH.trail).multiplyScalar(2); chev.children.forEach(k => k.material.color.set(a).multiplyScalar(1.6));
  if (world) { scene.remove(world); world.traverse(m => { if (m.isMesh || m.isPoints) m.geometry.userData.own && m.geometry.dispose(); }); }
  world = new THREE.Group(); scene.add(world); live = TH.build(world); crowd = [];
  pins.forEach(p => scene.remove(p)); pins = SPOTS.map(() => { const p = TH.pin(); scene.add(p); return p; });
  sidePins.clear(); for (const s of [-1, 1]) for (const [x, z] of SPOTS) { const p = TH.pin(); p.position.set(s * 6.1 + x, COM, z); p.castShadow = false; sidePins.add(p); }
  setBall(save.ball[i] % 6); if (!$('#tray').hidden) fillTray();
  for (let k = 0; k < Math.min(12, save.friends[i]); k++) join(k, true);
  play(TH.id); document.querySelectorAll('.card').forEach((e, k) => e.setAttribute('aria-pressed', k === i));
}
function join(k, quiet) { // a new friend turns up to watch
  let f; if (live.join) { if (k < 8) f = live.join(k); return; }
  f = live.friend(k + (TH.id === 'critters' ? 1 : 0)); const s = live.spots[k % 12]; f.position.set(...s); f.rotation.y = -Math.sign(s[0]) * .5; f.scale.setScalar(TH.id === 'space' ? .95 : .82); world.add(f); f.userData.base = f.position.y; f.userData.born = quiet ? 9 : 0; f.userData.size = f.scale.x; crowd.push(f);
}
const ballShot = (cv, k) => snap(cv, () => { const b = (TH.ballsMade[k] ||= TH.balls[k]()).clone(); b.visible = true; b.position.set(0, 0, 0); b.rotation.set(-.35, -1.3, 0); b.scale.setScalar(2.15); return b; }, 2.75, 0);
function fillTray() { document.querySelectorAll('#balls button').forEach((e, k) => { ballShot(e.firstChild, k); e.setAttribute('aria-pressed', k === bag()[save.theme]); }); $('#trayT').textContent = players.length > 1 && state !== 'title' ? `Player ${turn + 1}, pick your ball` : 'Pick your ball'; }
const bag = () => players.length > 1 && turn === 1 && state !== 'title' ? save.ball2 : save.ball;
function setBall(k) {
  bag()[save.theme] = k; if (ball) scene.remove(ball); ball = TH.ballsMade?.[k] || TH.balls[k](); (TH.ballsMade ||= [])[k] = ball; scene.add(ball);
  retBalls.clear(); for (let i = 1; i < 4; i++) { const j = (k + i) % 6, m = (TH.ballsMade[j] ||= TH.balls[j]()).clone(); m.visible = true; m.position.set(0, 1.12, -.9 + (i - 1) * .82); m.rotation.set(i, i * 2, 0); retBalls.add(m); }
  ballShot($('#ballBtn canvas'), k); ballShot($('#oBall canvas'), k);
}
/* small still renders for the menu cards and ball button */
const snapR = new THREE.WebGLRenderer({ antialias: true, alpha: true }); snapR.toneMapping = THREE.ACESFilmicToneMapping; const snapEnv = new THREE.PMREMGenerator(snapR).fromScene(new RoomEnvironment(), .04).texture;
function snap(cv, make, dist, y, bg) {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(36, cv.width / cv.height, .1, 30); s.environment = snapEnv; s.environmentIntensity = .8; const l = new THREE.DirectionalLight(0xffffff, 2.6); l.position.set(2, 4, 5); s.add(l, make()); c.position.set(0, y + .25, dist); c.lookAt(0, y, 0);
  snapR.setSize(cv.width, cv.height, false); snapR.render(s, c); const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); if (bg) bg(g, cv.width, cv.height); g.drawImage(snapR.domElement, 0, 0);
}

/* ---------- camera ---------- */
const cp = new THREE.Vector3(0, 2, -14), cl = new THREE.Vector3(0, 1, -24), wantP = new THREE.Vector3(), wantL = new THREE.Vector3(); let shake = 0, slow = 0, impact = false;
function resize() { const w = innerWidth, h = innerHeight; R.setPixelRatio(dpr); R.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h); cam.aspect = w / h; cam.fov = clamp(2 * Math.atan(Math.tan(.36) / cam.aspect) * 57.3, 40, 68); cam.updateProjectionMatrix(); }
let dpr = Math.min(devicePixelRatio || 1, 1.75); addEventListener('resize', resize);
function camera(dt, t) {
  const tall = cam.aspect < 1, bz = sim.ball.position.z; let k = 3;
  if (state === 'title' || state === 'over') { wantP.set(Math.sin(t * .35) * 1.3, 2.1, tall ? -11.5 : -13.6); wantL.set(0, tall ? .2 : 1.0, -23); k = 1.6; }
  else if (state === 'aim') { wantP.set(ballX * .35, tall ? 3.1 : 2.5, tall ? 5.4 : 4.6); wantL.set(ballX * .2, .1, tall ? -8 : -9); }
  else { const z = Math.max(bz + 4.4, tall ? -17.2 : -18.2); wantP.set(sim.ball.position.x * .25, tall ? 2.7 : 2.25, z); wantL.set(0, .25, Math.min(-12, z - 7)); k = 6; }
  const e = 1 - Math.exp(-dt * k); cp.lerp(wantP, e); cl.lerp(wantL, e); cam.position.copy(cp); shake *= Math.exp(-dt * 6); if (!calm) { cam.position.x += Math.sin(t * 71) * shake; cam.position.y += Math.sin(t * 93) * shake; } cam.lookAt(cl);
}

/* ---------- match ---------- */
const COLORS = ['#43c6ff', '#ff8b3d'];
export function score(frames, n) { // running total after each frame, null while a bonus is pending
  const r = frames.flat(), out = []; let i = 0, sum = 0, ok = true;
  for (let f = 0; f < n; f++) {
    const fr = frames[f]; if (!fr || !fr.length) { out.push(null); continue; }
    let v = 0, need;
    if (f === n - 1) { v = fr.reduce((a, b) => a + b, 0); need = fr[0] === 10 || fr[0] + fr[1] === 10 ? fr.length < 3 : fr.length < 2; }
    else { const cnt = r[i] === 10 || r[i] + r[i + 1] === 10 ? 3 : 2; for (let k = 0; k < cnt; k++) v += r[i + k] || 0; need = r.length < i + cnt; }
    sum += v; if (need) ok = false; out.push(ok ? sum : null); i += fr.length;
  }
  return { out, total: sum };
}
function newGame() {
  players = Array.from({ length: save.players }, () => ({ fr: [], strikes: 0, spares: 0 })); turn = frame = 0; stand = 10; serial++;
  sim.setBumpers(lev().bump); bumpers.visible = lev().bump; sim.rack(); sweep = null; $('#title').hidden = $('#end').hidden = true; $('#hud').hidden = false; $('#pop').innerHTML = ''; board(); aim(); if (save.players > 1) callPlayer();
}
function callPlayer() { const id = serial; pop(`<span style="color:${COLORS[turn]}">Player ${turn + 1}</span>`, 'Your turn!'); setTimeout(() => { if (id === serial && state === 'aim') $('#pop').innerHTML = ''; }, 1100); }
function setSpin(v) { spin = clamp(v, -1, 1); $('#spin').style.setProperty('--s', spin); $('#spinV').setAttribute('aria-label', spin ? `Spin ${spin < 0 ? 'left' : 'right'} ${Math.abs(spin) * 100}%, tap to clear` : 'No spin'); $('#spinL').classList.toggle('hot', spin < 0); $('#spinR').classList.toggle('hot', spin > 0); }
function aim() { state = 'aim'; setSpin(0); if (players.length > 1) setBall(bag()[save.theme] % 6); ballX = 0; sim.holdBall(0); dropT = 0; impact = false; slow = 0; tp.length = 0; $('#hint').hidden = save.seen; $('#spin').hidden = false; }
function goHome() { serial++; state = 'title'; sweep = null; sim.rack(); sim.holdBall(0); players = []; turn = 0; setBall(save.ball[save.theme] % 6); bumpers.visible = lev().bump; $('#hud').hidden = $('#end').hidden = true; $('#title').hidden = false; $('#pop').innerHTML = ''; rolling(0); tray(false); }
function board() {
  $('#board').innerHTML = players.map((p, i) => {
    const s = score(p.fr, save.frames), c = [];
    for (let f = 0; f < save.frames; f++) {
      const r = p.fr[f] || [], last = f === save.frames - 1; const m = r.map((v, k) => v === 10 && (k === 0 || (last && (r[k - 1] === 10 || r[k - 2] + r[k - 1] === 10))) ? '<i class="x">X</i>' : k > 0 && r[k - 1] !== 10 && r[k - 1] + v === 10 && !(k === 2 && r[0] !== 10) ? '<i class="x">/</i>' : `<i>${v || '–'}</i>`).join('');
      c.push(`<div class="fr${i === turn && f === frame && state !== 'over' ? ' now' : ''}">${m || '&nbsp;'}<b>${s.out[f] ?? ''}</b></div>`);
    }
    return `<div class="row dark${i === turn ? ' on' : ''}" style="--pc:${COLORS[i]}">${players.length > 1 ? `<div class="who">${i + 1}</div>` : ''}${c.join('')}<div class="tot" aria-label="Total">${s.total}</div></div>`;
  }).join('');
}
const pop = (h, p, big) => { $('#pop').innerHTML = `<h2${big ? ' class="big"' : ''}>${h}</h2>${p ? `<p class="dark">${p}</p>` : ''}`; };
function launch(slope, hook, power) {
  if (state !== 'aim' || sweep || dropT < .35) return;
  hook = clamp(hook + spin, -1, 1);
  if (lev().help) { // a little friendly help, most of it on Easy
    const up = sim.up(); let tx = ballX + slope * -HEAD_Z, best = 0, bd = 9;
    for (const i of up) { const d = Math.abs(SPOTS[i][0] - tx); if (d < bd) { bd = d; best = SPOTS[i][0]; } }
    if (up.length === 10) best = tx < 0 ? -.2 : .2;
    slope += (best - tx) * lev().help / -HEAD_Z;
  }
  state = 'roll'; tState = 0; save.seen = true; store(); $('#hint').hidden = $('#spin').hidden = true; $('#pop').innerHTML = ''; fx.throw(); sim.launch(slope, hook, power, lev().comp);
}
function finishRoll() {
  const up = sim.up(), k = clamp(stand - up.length, 0, 10), p = players[turn], fr = p.fr[frame] ||= [], last = frame === save.frames - 1; fr.push(k); stand = up.length;
  const strike = k === 10 && stand === 0 && !(fr.length > 1 && fr[fr.length - 2] === 0 && fr.length === 2), spare = !strike && stand === 0;
  let joined = '';
  if (strike || spare) {
    mood.happy = 1; const n = save.friends[save.theme]++; if (n < 12) { join(n); joined = TH.id === 'critters' ? `${critterName(n + 1)} joined your team!` : TH.id === 'cars' ? (n < 8 ? 'New car on the track!' : '') : 'New crew robot!'; }
    if (strike) { p.strikes++; fx.strike(); for (const x of [-2.6, 0, 2.6]) burst(x, 1, -21.5, 60, 6.5, 2); pop('Strike!', joined, 1); } else { p.spares++; fx.spare(); burst(0, 1, -21.5, 90, 5.5, 2); pop('Spare!', joined, 1); }
  } else if (k) { fx.good(); mood.happy = Math.max(mood.happy, k / 14); pop(k, k >= 8 ? 'So close!' : k >= 5 ? 'Nice bowl!' : ''); } else { mood.sad = 1; pop('Oops!', 'Try again!'); }
  const done = last ? fr.length === 3 || (fr.length === 2 && fr[0] + fr[1] < 10) : strike || spare || fr.length === 2; const fresh = done || stand === 0;
  board(); state = 'sweep'; tState = 0;
  sweep = { t: strike || spare ? -1.5 : -.55, fresh, up, over: false, dropped: false, next: () => {
    if (fresh) stand = 10;
    if (done) { turn++; if (turn >= players.length) { turn = 0; frame++; } if (frame >= save.frames) return end(); }
    board(); $('#pop').innerHTML = ''; if (done && players.length > 1) callPlayer(); aim();
  } };
}
function end() {
  state = 'over'; board(); $('#pop').innerHTML = ''; $('#hud').hidden = true; $('#end').hidden = false; sim.holdBall(0); fx.win(); mood.happy = 1; for (const x of [-2, 2]) burst(x, 1, -20, 80, 7, 2);
  const tot = players.map(p => score(p.fr, save.frames).total), max = Math.max(...tot), key = save.frames + (save.diff ? '-' + save.diff : ''), best = save.best[key] || 0; if (max > best) save.best[key] = max; store();
  const tie = tot.length > 1 && tot[0] === tot[1]; $('#endT').textContent = tot.length > 1 ? (tie ? 'It’s a tie!' : `Player ${tot.indexOf(max) + 1} wins!`) : max > best ? 'New best score!' : 'Great game!';
  const per = save.frames * 7; $('#res').innerHTML = players.map((p, i) => { const n = tot[i] >= per * 1.5 ? 3 : tot[i] >= per ? 2 : 1; return `<div class="dark" style="--pc:${COLORS[i]}"><b>${tot[i]}</b><div class="stars">${[1, 2, 3].map(k => `<svg viewBox="0 0 24 24" class="${k <= n ? 'on' : ''}"><path d="M12 1l3.300 7 7.700.900-5.700 5.200 1.600 7.600L12 17.900 5.100 21.700l1.600-7.600L1 8.900 8.700 8z"/></svg>`).join('')}</div><div class="stat">${p.strikes} strike${p.strikes === 1 ? '' : 's'}, ${p.spares} spare${p.spares === 1 ? '' : 's'}</div><div class="stat">${lev().name} best: ${save.best[key] || 0}</div></div>`; }).join('');
}

/* ---------- swipe ---------- */
let drag = null, dropT = 9;
const perPx = () => 2 * Math.tan(cam.fov * Math.PI / 360) * cam.position.distanceTo(sim.ball.position) / innerHeight;
canvas.addEventListener('pointerdown', e => { unlock(); if (state !== 'aim' || drag) return; drag = { id: e.pointerId, pts: [[e.clientX, e.clientY, e.timeStamp]], x0: ballX, up: false }; try { canvas.setPointerCapture(e.pointerId); } catch { } });
canvas.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return; const p = drag.pts, [sx, sy] = p[0]; p.push([e.clientX, e.clientY, e.timeStamp]);
  if (sy - e.clientY > innerHeight * .045) drag.up = true;
  if (!drag.up && state === 'aim') ballX = clamp(drag.x0 + (e.clientX - sx) * perPx(), -1.1, 1.1);
});
const letGo = e => {
  if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (e.type === 'pointercancel' && !d.up) return;
  const p = d.pts; p.push([e.clientX, e.clientY, e.timeStamp]); const b = p[p.length - 1];
  // use the last upward stroke only, so wiggling first is fine
  let i = p.length - 1; while (i > 0 && p[i - 1][1] >= p[i][1] - 2 && b[2] - p[i - 1][2] < 700) i--; const a = p[i], dx = b[0] - a[0], dy = a[1] - b[1], len = Math.hypot(dx, dy), ms = Math.max(16, b[2] - a[2]);
  if (dy < innerHeight * .05 || dy < Math.abs(dx) * .5) return;
  let bow = 0; for (let k = i; k < p.length; k++) { const q = ((p[k][0] - a[0]) * dy + (p[k][1] - a[1]) * dx) / len; if (Math.abs(q) > Math.abs(bow)) bow = q; }
  let hook = -bow / len * 5; hook = Math.abs(hook) < .22 ? 0 : clamp(hook, -1, 1);
  launch(clamp(dx / dy * .17, -lev().aim, lev().aim), hook, clamp((dy / innerHeight / ms * 1000 - .5) / 2.6, 0, 1));
};
canvas.addEventListener('pointerup', letGo); canvas.addEventListener('pointercancel', letGo);
for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick']) document.addEventListener(t, e => { if (e.target === canvas) e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => { if (e.key === 'Escape') tray(false); if (state !== 'aim' || !$('#tray').hidden) return; if (e.key === 'ArrowLeft') ballX = clamp(ballX - .1, -1.1, 1.1); else if (e.key === 'ArrowRight') ballX = clamp(ballX + .1, -1.1, 1.1); else if (e.key === 'a') setSpin(spin - .5); else if (e.key === 'd') setSpin(spin + .5); else if ((e.key === ' ' || e.key === 'ArrowUp') && !e.target.closest('button')) { unlock(); launch(0, 0, .6); e.preventDefault(); } });

/* ---------- main loop ---------- */
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); let acc = 0, T = 0;
function update(dt) {
  T += dt; mood.happy = Math.max(0, mood.happy - dt * .38); mood.sad = Math.max(0, mood.sad - dt * .55); dropT += dt;
  if (state === 'roll') {
    tState += dt; let k = 1; if (slow > 0) { slow -= dt; k = .38; }
    acc += dt * k; while (acc > 0) { sim.step(1 / 120); acc -= 1 / 120; }
    const v = sim.ball.velocity.length(); rolling(sim.ball.position.z > HEAD_Z && !impact ? clamp(v / 26, .2, 1) : 0);
    const z = sim.ball.position.z; if (z < HEAD_Z + 1 && !sim.pastAt) sim.pastAt = tState; if (z > HEAD_Z + 1) sim.pastAt = 0;
    if (sim.pastAt && ((tState - sim.pastAt > .9 && sim.settled()) || tState - sim.pastAt > 4.2) || tState > 11) { rolling(0); sim.pastAt = 0; finishRoll(); }
  } else if (state === 'aim') { const p = sim.ball.position; p.x = lerp(p.x, ballX, 1 - Math.exp(-dt * 22)); }
  const dim = state === 'title' || state === 'over'; muralM.color.setScalar(dim ? (cam.aspect < 1 ? .07 : .3) : 1); muralM.emissiveIntensity = dim ? (cam.aspect < 1 ? 0 : .08) : .32;
  let sy = 4.2, sz = -22.75, lift = 0;
  if (sweep) {
    const s = sweep, w0 = s.t; s.t += dt; const t = s.t; if (w0 < 0 && t >= 0) { fx.sweep(); s.fresh || s.up.forEach(i => { sim.pins[i].type = 4; }); }
    sy = lerp(4.2, .48, ease(t / .4)) + 3.72 * ease((t - 1.75) / .35); sz = lerp(-22.75, -27.6, ease((t - .55) / .55)) + 4.85 * ease((t - 1.2) / .5);
    lift = ease(t / .45) * 3 - ease((t - 1.55) / .6) * 3;
    if (t > 0 && t < 1.25) { sim.pins.forEach((q, i) => { if (q.active && (s.fresh || !s.up.includes(i)) && q.position.z > sz - .25) q.position.z = sz - .25; if (q.active && (s.fresh || !s.up.includes(i)) && sz < -27) sim.remove(i); }); }
    if (t >= 1.25 && !s.dropped) { s.dropped = true; sim.pins.forEach((q, i) => { if (s.fresh || s.up.includes(i)) sim.place(i); else sim.remove(i); }); }
    if (t >= 2.15) { sweep = null; s.next(); }
  }
  sweeper.position.set(0, sy, sz); sweeper.visible = !!sweep && sweep.t > 0;
  // meshes follow the simulation
  sim.pins.forEach((q, i) => { const m = pins[i]; m.visible = q.active; m.position.copy(q.position); m.quaternion.copy(q.quaternion); if (sweep && sweep.t > 0 && (sweep.dropped || (!sweep.fresh && sweep.up.includes(i)))) m.position.y += lift; });
  const b = sim.ball; ball.position.copy(b.position); ball.quaternion.copy(b.quaternion);
  if (state === 'aim') { const y = Math.min(1, dropT / .5); ball.position.y += Math.abs(Math.cos(y * 4.7)) * (1 - y) * 2; if (sim.ball.position.z === 0) ball.rotation.set(-.35 + Math.sin(T * 1.5) * .05, -1.3, 0); }
  ball.visible = state !== 'title' && state !== 'over' && !(state === 'sweep' || b.position.z < -28.5);
  if (state === 'roll' && !impact && !sim.gutter) { tp.unshift(ball.position.clone()); if (tp.length > TN) tp.pop(); } else tp.pop();
  for (let i = 0; i < TN; i++) { const p = tp[i]; if (p) O.position.copy(p); O.rotation.set(0, 0, 0); O.scale.setScalar(p ? 1 - i / TN : 0); O.updateMatrix(); trail.setMatrixAt(i, O.matrix); } trail.instanceMatrix.needsUpdate = true;
  shockT += dt; shock.visible = shockT < .6; if (shock.visible) { shock.scale.setScalar(.3 + shockT * 7); shock.material.opacity = 1 - shockT / .6; }
  chev.visible = state === 'aim'; chev.children.forEach((c, i) => { const f = (i + T * 2.2 % 1) / 7; const g = f * .8 * lev().guide, D = spin * HOOK / 2; c.position.set(ball.position.x - lev().comp * D * g + D * g * g, .03, -1 - g * 21); c.rotation.z = Math.atan((lev().comp * D - 2 * D * g) / 24) * 1.5; c.material.opacity = Math.sin(f * Math.PI) * .75; });
  live.update(T, dt, mood);
  crowd.forEach((c, i) => { const u = c.userData; u.born += dt; const g = Math.min(1, u.born * 2.5), s = u.size * (g < 1 ? g * (1 + Math.sin(g * Math.PI) * .5) : 1); c.scale.setScalar(s); c.position.y = u.base + Math.abs(Math.sin(T * 7.5 + i * 1.3)) * .55 * mood.happy + Math.abs(Math.sin(T * 2 + i)) * .04; c.rotation.z = Math.sin(T * 3 + i) * .05; flap(c, T, mood); });
  deck.intensity = 9 + (mood.happy > .3 ? Math.sin(T * 26) * 5 * mood.happy * !calm : 0); stepBits(dt); camera(dt, T);
}
let last = 0, slowN = 0, nF = 0, level = 0;
function quality(ms) { // step the graphics down until the device keeps up
  if (document.hidden || ms > 250) return; nF++; if (ms > 23) slowN++; if (nF < 90) return; const bad = slowN / nF > .4; nF = slowN = 0; if (!bad || level > 3) return; level++;
  if (level === 1) dpr = Math.min(dpr, 1.35); if (level === 2) { dpr = Math.min(dpr, 1); key.shadow.mapSize.set(512, 1024); key.shadow.map?.dispose(); key.shadow.map = null; } if (level === 3) { mirror.visible = false; laneMat.opacity = 1; laneMat.transparent = false; laneMat.needsUpdate = true; } if (level === 4) bloom.enabled = false; resize();
}
function loop(now) { requestAnimationFrame(loop); if (window.G.manual) return; const ms = now - last; last = now; quality(ms); update(Math.min(.05, ms / 1000)); if (level > 2) laneMat.opacity = 1; composer.render(); }

/* ---------- menu ---------- */
const PERSON = '<svg viewBox="0 0 24 24"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm-9 10c0-5 4-8 9-8s9 3 9 8z"/></svg>';
function opts() {
  $('#oPlayers').innerHTML = PERSON.repeat(save.players) + save.players + ' player' + (save.players > 1 ? 's' : '');
  $('#oFrames').textContent = save.frames + ' frames'; $('#oDiff').innerHTML = LEVELS.map((l, i) => `<button aria-pressed="${i === save.diff}">${l.name}</button>`).join('');
  $('#mus').classList.toggle('off', !save.music); $('#snd').classList.toggle('off', !save.sfx); $('#mus').setAttribute('aria-pressed', save.music); $('#snd').setAttribute('aria-pressed', save.sfx); setMusic(save.music); setSfx(save.sfx); bumpers.visible = lev().bump; store();
}
const on = (id, f) => $(id).addEventListener('click', () => { unlock(); fx.tap(); f(); });
on('#oPlayers', () => { save.players = 3 - save.players; opts(); }); on('#oFrames', () => { save.frames = save.frames === 5 ? 10 : 5; opts(); }); $('#oDiff').addEventListener('click', e => { const i = [...$('#oDiff').children].indexOf(e.target); if (i < 0) return; unlock(); fx.tap(); save.diff = i; opts(); });
on('#spinL', () => setSpin(spin - .5)); on('#spinR', () => setSpin(spin + .5)); on('#spinV', () => setSpin(0));
on('#mus', () => { save.music = !save.music; opts(); }); on('#snd', () => { save.sfx = !save.sfx; opts(); });
on('#go', newGame); on('#again', newGame); on('#home', goHome); on('#endHome', goHome); const tray = open => { $('#tray').hidden = !open; if (open) fillTray(); };
on('#ballBtn', () => { if (state !== 'roll') tray(true); }); on('#oBall', () => tray(true)); on('#trayX', () => tray(false));
$('#tray').addEventListener('click', e => { if (e.target.id === 'tray') tray(false); });
for (let k = 0; k < 6; k++) { const b = document.createElement('button'); b.innerHTML = '<canvas width="240" height="240"></canvas>'; b.setAttribute('aria-label', 'Ball ' + (k + 1)); $('#balls').append(b); b.addEventListener('click', () => { unlock(); fx.good(); setBall(k); store(); fillTray(); setTimeout(() => tray(false), 260); }); }

async function boot() {
  try { await Promise.race([Promise.all([document.fonts.load('100px "Bowlby One"', 'STAR'), document.fonts.load('900 20px Rubik')]), new Promise(r => setTimeout(r, 2500))]); } catch { }
  THEMES.forEach((t, i) => {
    const b = document.createElement('button'); b.className = 'card'; b.style.background = t.card; b.innerHTML = '<canvas width="360" height="270"></canvas>' + t.name; $('#cards').append(b);
    snap(b.firstChild, () => { const g = new THREE.Group(), h = t.hero(), p = t.pin(); h.position.set(-.38, 0, 0); p.position.set(.62, .56, .1); p.rotation.set(.05, -.2, -.14); p.scale.setScalar(1.15); g.add(h, p); return g; }, 3.35, .72, (g, w, h) => { const q = g.createRadialGradient(w / 2, h * .5, 10, w / 2, h * .5, w * .6); q.addColorStop(0, t.css[1] + 'cc'); q.addColorStop(1, t.css[1] + '00'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    b.addEventListener('click', () => { unlock(); fx.tap(); setTheme(i); store(); });
  });
  resize(); opts(); setTheme(save.theme); update(.016); composer.render(); $('#go').disabled = false; $('#go span').textContent = 'Play'; requestAnimationFrame(loop);
}
window.G = { sim, update, render: () => composer.render(), setTheme, newGame, launch, save, score, end, join, get state() { return state; }, get players() { return players; }, mood, info: () => R.info.render, manual: false };
boot();
