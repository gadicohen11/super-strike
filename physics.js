// Bowling physics: one ball, ten pins, lane, gutters, bumpers and sweeper.
// No drawing in here, so it can also be run and tuned in Node.
import * as C from 'cannon-es';

export const LANE_W = 3.1, HALF = LANE_W / 2, GUT_W = 0.95;
export const PIN_H = 1.2, COM = 0.46, BALL_R = 0.4;
export const HEAD_Z = -24, SPACING = 0.9, ROW = SPACING * 0.866, LANE_END = -27.5, BACK_Z = -30;

export const SPOTS = [];
for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) SPOTS.push([(i - r / 2) * SPACING, HEAD_Z - r * ROW]);

export const HOOK = 5; // sideways reach of a full spin
const ENV = 4, SOLID = 1, FEET = 2;

export class Sim {
  constructor(onHit = () => {}) {
    this.onHit = onHit;
    const w = this.world = new C.World({ gravity: new C.Vec3(0, -27, 0) });
    w.allowSleep = true;
    w.solver.iterations = 14;
    w.defaultContactMaterial.friction = 0.3;
    const lane = this.mLane = new C.Material('lane'), ball = new C.Material('ball'), pin = new C.Material('pin'), bump = new C.Material('bump'), soft = new C.Material('soft');
    const cm = (a, b, friction, restitution) => w.addContactMaterial(new C.ContactMaterial(a, b, { friction, restitution }));
    cm(lane, ball, 0.04, 0); cm(lane, pin, 0.32, 0.22); cm(ball, pin, 0.08, 0.4); cm(pin, pin, 0.12, 0.6);
    cm(bump, ball, 0, 0.75); cm(bump, pin, 0.2, 0.5); cm(soft, ball, 0.3, 0.05); cm(soft, pin, 0.4, 0.12);

    const box = (x, y, z, hx, hy, hz, m, type = C.Body.STATIC) => {
      const b = new C.Body({ mass: 0, material: m, type });
      const s = new C.Box(new C.Vec3(hx, hy, hz));
      s.collisionFilterGroup = ENV;
      b.addShape(s); b.position.set(x, y, z); w.addBody(b); return b;
    };
    const len = 8 - LANE_END, mid = (8 + LANE_END) / 2;
    box(0, -0.5, mid, HALF, 0.5, len / 2, lane);
    for (const s of [-1, 1]) {
      box(s * (HALF + GUT_W / 2), -0.92, mid, GUT_W / 2, 0.5, len / 2, lane);       // gutter floor
      box(s * (HALF + GUT_W + 0.5), -0.2, mid, 0.5, 0.45, len / 2, lane);            // divider
      box(s * (HALF + GUT_W + 0.5), 1.5, -26.8, 0.5, 3, 3.4, bump);                  // kickback walls at the pins
    }
    box(0, -1.9, -29, 4, 0.5, 2, soft);
    box(0, 1.5, BACK_Z - 0.5, 4, 4, 0.5, soft);
    this.bumpers = [-1, 1].map(s => box(s * (HALF + 0.09), 0.18, mid + 1.6, 0.09, 0.3, len / 2 - 1.8, bump));
    this.sweeper = box(0, 6, -22.9, HALF + GUT_W - 0.05, 0.45, 0.1, soft, C.Body.KINEMATIC);

    const b = this.ball = new C.Body({ mass: 7.5, material: ball, linearDamping: 0.01, angularDamping: 0.05, allowSleep: false });
    b.addShape(new C.Sphere(BALL_R)); w.addBody(b);
    b.addEventListener('collide', e => this.hit(b, e));

    this.pins = SPOTS.map((p, i) => {
      const q = new C.Body({ mass: 1.15, material: pin, linearDamping: 0.06, angularDamping: 0.12, sleepSpeedLimit: 0.22, sleepTimeLimit: 0.3 });
      for (const [r, y] of [[0.185, 0.36], [0.15, 0.57], [0.1, 0.8], [0.128, 1.07]]) q.addShape(new C.Sphere(r), new C.Vec3(0, y - COM, 0));
      for (let k = 0; k < 8; k++) {
        const s = new C.Sphere(0.03); s.collisionFilterGroup = FEET; s.collisionFilterMask = ENV;
        q.addShape(s, new C.Vec3(Math.cos(k * Math.PI / 4) * 0.088, 0.03 - COM, Math.sin(k * Math.PI / 4) * 0.088));
      }
      q.idx = i; q.isPin = true; q.active = true;
      q.addEventListener('collide', e => this.hit(q, e));
      w.addBody(q); return q;
    });
    this.rack(); this.setBumpers(true); this.holdBall(0);
  }
  hit(a, e) {
    const o = e.body, v = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (v < 0.9) return;
    if (a === this.ball) {
      if (o.isPin) { this.touched = true; this.onHit('ballpin', v, a.position); }
      else if (this.bumpers.includes(o)) { this.bumped = true; this.onHit('bumper', v, a.position); }
    } else if (o.isPin && a.idx < o.idx) this.onHit('pinpin', v, a.position);
    else if (!o.isPin && o !== this.ball && v > 2.2) this.onHit('pinfloor', v, a.position);
  }
  setBumpers(on) {
    this.bumpersOn = on;
    this.bumpers.forEach(b => { b.position.y = on ? 0.18 : -8; b.aabbNeedsUpdate = true; });
  }
  place(i) {
    const q = this.pins[i], [x, z] = SPOTS[i];
    q.position.set(x, COM + 0.001, z); q.quaternion.set(0, 0, 0, 1);
    q.velocity.setZero(); q.angularVelocity.setZero(); q.force.setZero(); q.torque.setZero();
    q.previousPosition.copy(q.position); q.interpolatedPosition.copy(q.position);
    q.active = true; q.collisionResponse = true; q.type = C.Body.DYNAMIC; q.sleep(); q.aabbNeedsUpdate = true;
  }
  rack() { this.pins.forEach((_, i) => this.place(i)); }
  remove(i) {
    const q = this.pins[i]; q.active = false;
    q.position.set(40 + i * 2, -20, 0); q.velocity.setZero(); q.angularVelocity.setZero();
    q.type = C.Body.STATIC; q.aabbNeedsUpdate = true;
  }
  isUp(i) {
    const q = this.pins[i]; if (!q.active) return false;
    const { x, z } = q.quaternion, up = 1 - 2 * (x * x + z * z);
    return up > 0.85 && q.position.y > COM - 0.12 && q.position.y < COM + 0.5;
  }
  up() { return this.pins.map((_, i) => i).filter(i => this.isUp(i)); }
  holdBall(x) {
    const b = this.ball; b.type = C.Body.KINEMATIC; this.rolling = false; this.touched = false;
    b.position.set(x, BALL_R, 0); b.velocity.setZero(); b.angularVelocity.setZero(); b.quaternion.set(0, 0, 0, 1); b.aabbNeedsUpdate = true;
  }
  // slope: sideways drift per unit of lane. hook: spin (-1..1), + curls right. power 0..1
  // comp: 1 = the start is angled so the curl still ends on target, less = the player must aim off
  launch(slope, hook, power, comp = 1) {
    const b = this.ball, v = 14.5 + 11.5 * power, T = -HEAD_Z / v;
    b.type = C.Body.DYNAMIC; b.wakeUp();
    this.hookA = hook * HOOK / (T * T);
    b.velocity.set(slope * v - this.hookA * T / 2 * comp, 0, -v);
    b.angularVelocity.set(-v / BALL_R, -hook * 16, -b.velocity.x / BALL_R);
    this.vx0 = b.velocity.x; this.bumped = false;
    this.rolling = true; this.t = 0; this.gutter = false; this.touched = false;
  }
  step(dt) {
    const b = this.ball;
    if (this.rolling) {
      this.t += dt;
      const p = b.position;
      if (!this.gutter && !this.touched && !this.bumped && p.z > HEAD_Z + 0.5) b.velocity.x = this.vx0 + this.hookA * this.t; // the curl
      if (!this.gutter && Math.abs(p.x) > HALF + 0.02 && p.z > LANE_END && p.y < BALL_R - 0.05) { this.gutter = true; this.onHit('gutter', 5, p); }
      if (this.gutter && p.z > LANE_END) { // stay in the channel
        const s = Math.sign(p.x), c = s * (HALF + GUT_W / 2);
        b.velocity.x += ((c - p.x) * 60 - b.velocity.x * 9) * dt; if (b.velocity.y > 0) b.velocity.y = 0;
      }
      if (p.z > HEAD_Z && b.velocity.z > -9 && this.t > 0.2) b.velocity.z = -9; // never stalls on the lane
    }
    this.world.step(dt);
    for (const q of this.pins) if (q.active && q.position.y < -6) this.remove(q.idx);
  }
  settled() {
    if (this.ball.position.z > LANE_END) return false;
    return this.pins.every(q => !q.active || q.position.z < LANE_END || q.sleepState === C.Body.SLEEPING || (q.velocity.length() < 0.12 && q.angularVelocity.length() < 0.2));
  }
}
