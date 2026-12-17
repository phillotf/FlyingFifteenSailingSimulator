/* ---------- PHYSICS ----------
Axes: x east, y north (metres). psi = heading clockwise from north (rad).
Body: u forward, v to starboard (m/s), r yaw rate clockwise, phi heel to starboard, p roll rate.
beta = apparent wind angle, + when the wind comes from starboard. Boom angle + = boom to port. */
const Sim = (() => {
  const D = Math.PI / 180, KN = 0.514444, RA = 1.225, RW = 1000, G = 9.81;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
  const lerpT = (X, Y, x) => { if (x <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (x <= X[i]) return Y[i - 1] + (Y[i] - Y[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1]); return Y[Y.length - 1]; };

  // Boat data: class dimensions; coefficients are estimates to be tuned on the water
  const BOAT = { hull: 305, main: 10.0, jib: 3.9, mastX: 0.77, stayX: 2.45, zMain: 3.2, zJib: 2.0, twM: 5 * D, twJ: 4 * D };
  const TUNE0 = { crew: 165, sail: 100, drag: 100, keel: 100, rudder: 100, mast: 0 };

  // Sail lift and drag against angle of attack (degrees)
  const TA = [0, 4, 8, 12, 16, 20, 25, 30, 40, 50, 60, 75, 90];
  const TL = [0, .25, .72, 1.1, 1.36, 1.48, 1.42, 1.28, 1.1, .95, .75, .38, 0];
  const TD = [.08, .05, .04, .045, .06, .09, .2, .34, .6, .82, 1.0, 1.17, 1.22];
  const foil = a => { // a in rad, any sign
    const s = a < 0 ? -1 : 1; let d = Math.abs(a) / D, f = 1; if (d > 90) { d = 180 - d; f = -0.7; }
    const cl = lerpT(TA, TL, d), cd = lerpT(TA, TD, d) + cl * cl / (Math.PI * 4) * clamp((40 - d) / 20, 0, 1);
    return [s * f * cl, cd];
  };
  // Wave-making drag as a share of boat weight: hump at hull speed (5.2 kn), flattening once planing
  const RS = [0, 1, 1.5, 2, 2.4, 2.7, 3, 3.5, 4, 5, 6, 8], RR = [0, .0004, .0013, .0045, .011, .02, .031, .046, .056, .068, .078, .1];
  const PH = [0, 10, 20, 30, 45, 60, 90, 120], GZ = [0, .13, .2, .23, .22, .19, .12, .03];
  const gz = p => Math.sign(p) * lerpT(PH, GZ, Math.abs(p) / D);

  const mainAngle = s => 85 * D * Math.pow(1 - s, 1.35);            // sheet 0 = right out, 1 = hard in
  const jibAngle = s => (9 + 58 * Math.pow(1 - s, 1.35)) * D;

  /* Both sails together. dm, dj are signed sail angles; side = which side the boom is on. */
  function sails(tune, Au, Av, side, dm, dj, backed, phi) {
    const V2 = Au * Au + Av * Av, V = Math.sqrt(V2) + 1e-6, b = Math.atan2(-Av, -Au);
    let bl = b; if (side > 0 && b < -150 * D) bl += 2 * Math.PI; if (side < 0 && b > 150 * D) bl -= 2 * Math.PI;
    const ab = side * bl, q = .5 * RA * V2 * tune.sail / 100;
    const att = (d, tw, sh) => { let a = bl - d - side * tw + side * sh; const sa = side * a; return sa < 0 && sa > -14 * D ? 0 : wrap(a); };
    let cm = [0, 0], cj = [0, 0], am = 0, aj = 0;
    const close = clamp((110 * D - ab) / (40 * D), 0, 1);             // slot effect only matters with flow across both sails
    for (let k = 0; k < 2; k++) {
      aj = backed ? wrap(bl - dj) : att(dj, BOAT.twJ, close * 3.5 * D * Math.abs(cm[0]) / 1.4); cj = foil(aj);
      am = att(dm, BOAT.twM, backed ? 0 : -close * 5.5 * D * Math.abs(cj[0]) / 1.4); cm = foil(am);
    }
    let shade = 1; if (!backed) shade = 1 - .78 * clamp((ab - 115 * D) / (45 * D), 0, 1); // main blankets the jib on a run
    const nx = Math.sin(b), ny = -Math.cos(b), dx = -Math.cos(b), dy = -Math.sin(b);
    const f = (c, S, k) => { const Q = q * S * k; return [Q * (c[0] * nx + c[1] * dx), Q * (c[0] * ny + c[1] * dy)]; };
    const M = f(cm, BOAT.main, 1), J = f(cj, BOAT.jib, .92 * shade), c = Math.cos(phi), s = Math.sin(phi);
    const W = [q * dx, q * dy * 1.9], mx = tune.mast / 100;           // windage of hull, rig and crew
    const xm = BOAT.mastX + mx - Math.cos(dm) * 1.2, ym = -Math.sin(dm) * 1.2 + BOAT.zMain * s;
    const xj = BOAT.stayX + mx - Math.cos(dj) * .85, yj = -Math.sin(dj) * .85 + BOAT.zJib * s;
    return {
      fx: M[0] + J[0] + W[0], fy: (M[1] + J[1]) * c + W[1],
      n: xm * M[1] * c - ym * M[0] + xj * J[1] * c - yj * J[0],
      k: (M[1] * BOAT.zMain + J[1] * BOAT.zJib) * c * c + W[1] * .5 * c,
      am: side * am, aj: backed ? aj : side * aj, b, ab, V, M, J
    };
  }

  // ---- lake: invented practice water with a narrow waist
  const BL = [[-205, 25, 150], [-20, 5, 95], [165, -15, 185]];
  const lake = (x, y) => { let a = 1e9; for (const [cx, cy, R] of BL) { const d = Math.hypot(x - cx, y - cy) - R, k = 55, h = clamp(.5 + .5 * (a - d) / k, 0, 1); a = a > 1e8 ? d : a * (1 - h) + d * h - k * h * (1 - h); } return a + 5 * Math.sin(x * .031 + y * .02) + 3 * Math.sin(y * .06 - x * .017); };

  // ---- wind
  const wind = { tws: 10, twd: 225, gust: 1, t: 0, list: [], shift: 0 };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spawn = any => {
    const a = (wind.twd + 180) * D, gx = Math.sin(a), gy = Math.cos(a), l = any ? rnd() * 800 - 400 : -420, w = (rnd() - .5) * 620;
    return { x: gx * l + gy * w, y: gy * l - gx * w, r: 35 + rnd() * 45, s: rnd() < .72 ? .18 + rnd() * .3 : -.2 - rnd() * .2, age: any ? 9 : 0 };
  };
  function stepWind(dt) {
    const w = wind; w.t += dt; const t = w.t, g = w.gust;
    w.shift = g * (5 * Math.sin(t / 21) + 3 * Math.sin(t / 8.3 + 1) + 1.5 * Math.sin(t / 3.1 + 2));
    const n = g ? 9 : 0; while (w.list.length < n) w.list.push(spawn(true)); w.list.length = n;
    const a = (w.twd + 180 + w.shift) * D, V = w.tws * KN * .9;
    w.list.forEach((p, i) => { p.x += Math.sin(a) * V * dt; p.y += Math.cos(a) * V * dt; p.age += dt; if (p.x * Math.sin(a) + p.y * Math.cos(a) > 460) w.list[i] = spawn(false); });
  }
  function windAt(x, y) { // returns velocity vector (where the air goes) at sail height
    const w = wind, a0 = (w.twd + w.shift) * D, ux = Math.sin(a0), uy = Math.cos(a0); let k = 1, turn = 0;
    for (const p of w.list) { const dx = x - p.x, dy = y - p.y, e = Math.exp(-(dx * dx + dy * dy) / (p.r * p.r)) * Math.min(1, p.age / 5); k += e * p.s * w.gust; turn += e * 7 * w.gust * clamp((dx * uy - dy * ux) / p.r, -1, 1) * Math.sign(p.s); }
    let sh = 1; for (let d = 12; d <= 84; d += 12) if (lake(x + ux * d, y + uy * d) > 0) { sh = .5 + .5 * (d - 12) / 84; break; } // trees on the windward bank
    const s = w.tws * KN * k * sh, a = a0 - turn * D;
    return [-Math.sin(a) * s, -Math.cos(a) * s];
  }

  // ---- one boat
  function make(tune = { ...TUNE0 }) {
  const S = { x: -60, y: 0, psi: 315 * D, u: 2, v: 0, r: 0, phi: 0, p: 0, side: 1, dm: 0, dj: 0, yc: 0, yh: 0, rud: 0, main: .45, jib: .45 };
  const C = { steer: 0, hand: false, hold: true, autoM: false, autoJ: false, backed: false, target: null, mode: 'course', man: 0, int: 0, autoB: true, balAll: false, bal: 0, luff: false, bear: false, off: 0, shade: 1, swap: false };
  const O = { best: .5, bm: [0, 1], bestJ: .5, bj: [0, 1], live: false };
  const out = { aws: 0, awa: 0, am: 10, aj: 10, drive: 0, side: 0, res: 0, leeway: 0, shore: -50, kn: 0, bal: 0 }; let gT = 0, wT = 0, W = [0, 0];
  const look = () => { const w = windAt(S.x, S.y); W = [w[0] * C.shade, w[1] * C.shade]; };

  const twa = () => wrap(Math.atan2(-W[0], -W[1]) - S.psi); // + = wind from starboard
  const twdNow = () => Math.atan2(-W[0], -W[1]);

  function setHold() {
    const a = twa(); C.int = 0; C.man = 0;
    if (Math.abs(a) < 62 * D) { C.mode = 'wind'; C.target = Math.sign(a || 1) * Math.max(Math.abs(a), 40 * D); }
    else { C.mode = 'course'; C.target = wrap(S.psi + S.r * .5); }
  }
  function turnThrough() { // tack or gybe to the mirrored wind angle
    const a = twa(), up = Math.abs(a) < 90 * D, s = Math.sign(a) || 1;
    C.mode = 'wind'; C.int = 0; C.backed = false; C.target = -s * (up ? clamp(Math.abs(a), 43 * D, 60 * D) : clamp(Math.abs(a), 130 * D, 162 * D));
    C.man = up ? s : -s;                                              // turn direction: towards or away from the wind
  }
  const wF = { d: null };
  function helm(dt) {
    if (C.hand) return C.steer;
    if (!C.hold && !C.man) return 0;
    if (C.target == null) setHold();
    if (C.man) { if ((C.manT = (C.manT || 0) + dt) > 11) { C.man = 0; setHold(); } } else C.manT = 0; // a failed turn gives up
    let e; if (C.mode === 'wind') {
      const now = twdNow(); wF.d = wF.d == null ? now : wF.d + wrap(now - wF.d) * Math.min(1, dt / 1.2);
      e = wrap(wF.d - C.target - S.psi);
    } else e = wrap(C.target - S.psi);
    if (C.man) { if (Math.sign(e) !== C.man && Math.abs(e) > 60 * D) e += C.man * 2 * Math.PI; if (Math.abs(e) < 12 * D) { C.man = 0; } }
    if (Math.abs(e) < 15 * D) C.int = clamp(C.int + e * dt * .5, -.35, .35);
    if (!C.man) e += C.off;
    return clamp(2.1 * e - 1.5 * S.r + C.int, -1, 1) * (C.man ? .85 : .7);
  }

  function apparent() { const w = W, s = Math.sin(S.psi), c = Math.cos(S.psi); return [w[0] * s + w[1] * c - S.u, (w[0] * c - w[1] * s - S.v) * Math.cos(S.phi)]; }

  // Best sheet positions right now: most drive for an amount of heel the crew can hold
  function guide(full = true) {
    const [Au, Av] = apparent(), ab = Math.abs(Math.atan2(-Av, -Au)), sd = S.side;
    const cap = tune.crew * G * (C.autoB ? 1.05 : C.balAll ? .1 + .85 * clamp(S.yc * sd, -.1, 1.12) : .525 + .47 * clamp(S.yc * sd, -.4, 1.12)) + (BOAT.hull + tune.crew) * G * .15, uu = Math.max(S.u, 1.6), ind = 1 / (.5 * RW * uu * uu * .7 * 5.3);
    const J = (sm, sj) => {
      const lim = (m, tw) => sd * Math.min(m, Math.max(0, ab));
      const f = sails(tune, Au, Av, sd, lim(mainAngle(sm)), C.backed ? S.dj : lim(jibAngle(sj)), C.backed, S.phi * .5);
      return f.fx - f.fy * f.fy * ind - .9 * Math.max(0, Math.abs(f.k) - cap) / 3;
    };
    const scan = fn => { const N = 50, a = []; let bi = 0; for (let i = 0; i <= N; i++) { a.push(fn(i / N)); if (a[i] > a[bi]) bi = i; } const tol = Math.max(3, .035 * Math.abs(a[bi])); let l = bi, h = bi; while (l > 0 && a[l - 1] > a[bi] - tol) l--; while (h < N && a[h + 1] > a[bi] - tol) h++; return [bi / N, l / N, h / N, a[bi]]; };
    const m = scan(s => J(s, C.backed ? S.jib : O.bestJ)), j = scan(s => J(O.best, s)), k = O.live ? .35 : 1;
    O.live = true; const mix = (a, b) => a + (b - a) * k;
    O.best = mix(O.best, (m[0] + (m[1] + m[2]) / 2) / 2); O.bm = [mix(O.bm[0], m[1]), mix(O.bm[1], m[2])];
    O.bestJ = mix(O.bestJ, (j[0] + (j[1] + j[2]) / 2) / 2); O.bj = [mix(O.bj[0], j[1]), mix(O.bj[1], j[2])];
    O.nogo = Math.abs(twa()) < 33 * D;
    if (!full) return; let top = -1e9; for (let i = 0; i <= 12; i++) for (let q = 0; q <= 12; q++) top = Math.max(top, J(i / 12, q / 12));
    O.power = clamp(J(S.main, S.jib) / Math.max(top, 8), 0, 1);
  }

  function sub(dt) {
    const s = S, m = BOAT.hull + tune.crew, [Au, Av0] = apparent(), Av = Av0 - 2.9 * s.p;
    const b = Math.atan2(-Av, -Au);
    // which side the boom belongs on; by the lee it waits until 18 degrees past dead downwind
    if (Math.sign(b) !== s.side && Math.abs(b) < 162 * D && Math.hypot(Au, Av) > .2) { s.side = Math.sign(b) || 1; out.flip = Math.abs(b) > 90 * D ? 'gybe' : 'tack'; if (C.swap && !C.autoJ && out.flip == 'tack') out.loose = .6; }
    if (out.loose > 0) { out.loose -= dt; s.jib += (Math.min(s.jib, .35) - s.jib) * Math.min(1, dt * 8); }
    let bl = b; if (s.side > 0 && b < 0 && b < -150 * D) bl += 2 * Math.PI; if (s.side < 0 && b > 150 * D) bl -= 2 * Math.PI;
    const ab = Math.max(0, s.side * bl), V = Math.hypot(Au, Av), rate = (40 + 32 * V) * D;
    const gm = C.luff ? .05 : C.bear ? Math.max(0, O.best - .4) : O.best, gj = C.luff ? .05 : O.bestJ;
    if (C.autoM) s.main += clamp(gm - s.main, -.5 * dt, .45 * dt);
    if (C.autoJ) s.jib += clamp(gj - s.jib, -.6 * dt, .55 * dt);
    const tm = s.side * Math.min(ab, mainAngle(s.main)), tj = C.backed ? -s.side * (ab > 100 * D ? 68 * D : 32 * D) : s.side * Math.min(ab, jibAngle(s.jib));
    s.dm += clamp((tm - s.dm) * 9, -rate, rate) * dt; s.dj += clamp((tj - s.dj) * 8, -3.2, 3.2) * dt;
    const A = sails(tune, Au, Av, s.side, s.dm, s.dj, C.backed, s.phi);

    s.rud += clamp(helm(dt) - s.rud, -3 * dt, 3 * dt);
    const U2 = s.u * s.u, dir = s.u < 0 ? -1 : 1;
    const R0 = (.5 * RW * 5.3 * .0043 * U2 + m * G * lerpT(RS, RR, Math.abs(s.u)) * (1 + 2.4 * s.phi * s.phi)) * tune.drag / 100;
    // keel: lift from leeway, stalls when slow and pushed hard
    const vk = s.v, q = .5 * RW * (U2 + vk * vk), ak = Math.atan2(vk, Math.abs(s.u) + 1e-4), Sk = .7 * tune.keel / 100;
    const ck = .85 * Math.tanh(2.9 * ak / .85) * Math.cos(ak) * Math.cos(s.phi), Fk = -q * Sk * ck, Dk = q * Sk * ck * ck / 5.3;
    const cross = -.5 * RW * 1.35 * 1.1 * s.v * Math.abs(s.v);
    // spade rudder: feels the turn as well as the helm angle, reverses when going astern
    const xr = -1.95, vr = s.v + xr * s.r, ar = Math.atan2(vr, Math.abs(s.u) + 1e-4) + dir * s.rud * 32 * D, qr = .5 * RW * (U2 + vr * vr) * .14 * tune.rudder / 100;
    const cr = 1.05 * Math.tanh(3.1 * ar / 1.05) * Math.cos(ar), Fr = -qr * cr, Dr = qr * (cr * cr / 8 + .9 * Math.sin(ar) ** 4 + .25 * Math.sin(s.rud * 32 * D) ** 2);
    const X = A.fx - dir * (R0 + Dk + Dr), Y = A.fy + Fk + Fr + cross;
    const N = A.n + .04 * Fk + xr * Fr - 1350 * s.r * Math.abs(s.r) - 95 * Math.abs(s.u) * s.r - 60 * s.r - 24 * U2 * s.phi;
    // crew hikes to hold a few degrees of heel
    const mg = tune.crew * G, want = clamp((-A.k * .94 - 9 * mg * .1 * (s.phi - Math.sign(A.k) * 4 * D) - .28 * mg * s.p) / mg, -1.12, 1.12);
    const ideal = clamp(-A.k * .94 / mg / Math.max(.4, Math.cos(s.phi) ** 2), -1.12, 1.12); out.bal = (out.bal || 0) + (ideal - (out.bal || 0)) * Math.min(1, dt / .7);
    s.yh += clamp((C.balAll && !C.autoB ? C.bal * 1.12 : want) - s.yh, -1.5 * dt, 1.5 * dt); s.yc += clamp((C.autoB ? want : C.bal * 1.12) - s.yc, -1.5 * dt, 1.5 * dt);
    const K = A.k + (Fk + Fr) * -.4 + mg * .5 * (s.yc + s.yh) * Math.cos(s.phi) - m * G * gz(s.phi) - 420 * s.p - 160 * Math.abs(s.u) * s.p;
    s.u += dt * (X / (m * 1.06) + s.v * s.r); s.v += dt * (Y / (m * 1.6) - s.u * s.r * .75);
    s.r += dt * N / 1350; s.p += dt * K / 400; s.phi += dt * s.p; s.psi = wrap(s.psi + dt * s.r);
    const sn = Math.sin(s.psi), cs = Math.cos(s.psi); let vx = s.u * sn + s.v * cs, vy = s.u * cs - s.v * sn;
    // bank: the keel touches and the boat is nudged back
    const L = lake(s.x, s.y); out.shore = L; if (L > -7) {
      const e = 1, gx = (lake(s.x + e, s.y) - L) / e, gy = (lake(s.x, s.y + e) - L) / e, g = Math.hypot(gx, gy) || 1, nx = gx / g, ny = gy / g, vn = vx * nx + vy * ny;
      const push = (vn > 0 ? vn * .2 : 0) + (L + 7) * dt * .4; vx -= nx * push; vy -= ny * push; s.u = vx * sn + vy * cs; s.v = vx * cs - vy * sn;
    }
    s.x += vx * dt; s.y += vy * dt;
    Object.assign(out, { aws: V / KN, awa: A.b / D, am: A.am / D, aj: A.aj / D, drive: A.fx, side: A.fy, res: R0 + Dk + Dr, leeway: -ak / D * 1, heelK: A.k });
  }

  function tick(h, full) { // one physics step
    if ((wT -= h) <= 0) { wT = 1 / 30; look(); } sub(h); if ((gT += h) > (full ? .12 : .2)) { gT = 0; guide(full); }
  }
  function report() {
    const a = twa(); out.tws = Math.hypot(W[0], W[1]) / KN; out.twa = a / D; out.twd = ((Math.atan2(-W[0], -W[1]) / D) + 360) % 360;
    out.kn = S.u / KN; const sog = Math.hypot(S.u, S.v); out.vmg = sog * Math.cos(a - Math.atan2(S.v, S.u)) / KN; out.irons = Math.abs(out.twa) < 36 && S.u < .5;
  }
  function reset(x = -60, y = 0, off = 75, u = 2) {
    Object.assign(S, { x, y, psi: wrap((wind.twd - off) * D), u, v: 0, r: 0, phi: 0, p: 0, side: Math.sign(off), dm: .5 * Math.sign(off), dj: .5 * Math.sign(off), yc: 0, yh: 0, rud: 0 });
    look(); C.backed = C.luff = C.bear = false; C.off = 0; C.shade = 1; C.man = 0; wF.d = null; for (let i = 0; i < 6; i++) { O.live = false; guide(); } S.main = O.best; S.jib = O.bestJ; setHold();
  }
    look(); report();
    return { S, C, O, out, tune, tick, report, reset, setHold, turnThrough, twa, twdNow, guide };
  }
  return { make, wind, stepWind, windAt, lake, mainAngle, jibAngle, clamp, wrap, D, KN, BL, BOAT, TUNE0 };
})();
/* ---------- END PHYSICS ---------- */
