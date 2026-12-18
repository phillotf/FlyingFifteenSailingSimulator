/* ---------- PHYSICS ----------
Axes: x east, y north (metres). psi = heading clockwise from north (rad).
Body: u forward, v to starboard (m/s), r yaw rate clockwise, phi heel to starboard, p roll rate.
beta = apparent wind angle, + when the wind comes from starboard. Boom angle + = boom to port. */
const WORLD = (() => { let w = ''; try { w = new URLSearchParams(location.search).get('world') || '' } catch (e) { } if (!w) try { const m = /fof-world=(\w+)/.exec(window.name || ''); if (m) w = m[1] } catch (e) { } if (!w) try { w = localStorage.getItem('fof-world') || '' } catch (e) { } return w == 'river' ? 'river' : 'lake' })(), RIVER = WORLD == 'river';
const Sim = (() => {
  const D = Math.PI / 180, KN = 0.514444, RA = 1.225, RW = 1000, G = 9.81;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
  const lerpT = (X, Y, x) => { if (x <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (x <= X[i]) return Y[i - 1] + (Y[i] - Y[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1]); return Y[Y.length - 1]; };

  // Boat data: class dimensions; coefficients are estimates to be tuned on the water
  const BOAT = RIVER ? { hull: 150, main: 9.3, jib: .001, mastX: 0.77, stayX: 2.45, zMain: 2.75, zJib: 2.0, twM: 6 * D, twJ: 4 * D } : { hull: 305, main: 10.0, jib: 3.9, mastX: 0.77, stayX: 2.45, zMain: 3.2, zJib: 2.0, twM: 5 * D, twJ: 4 * D };
  const TUNE0 = { crew: RIVER ? 85 : 165, sail: 100, drag: 100, keel: 100, rudder: 100, mast: 0 };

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

  // ---- lake: Lake 16 at South Cerney, traced from a map picture. Metres, x to the east, y to the north
  const SHORE0 = [-449,-52,-457,-43,-470,-34,-504,-25,-511,-21,-512,-14,-512,42,-507,52,-490,69,-456,76,-419,90,-383,118,-371,131,-372,148,-402,195,-409,211,-424,278,-420,294,-413,310,-397,327,-370,341,-335,345,-298,363,-257,369,-207,401,-155,420,-140,421,-115,416,-75,390,-40,347,-24,318,-23,312,-25,309,-45,290,-53,258,-67,244,-68,230,-65,223,-54,212,-27,205,3,166,10,160,45,141,68,137,74,132,78,125,79,116,73,110,29,103,11,91,-5,67,-1,46,4,37,19,24,26,21,44,21,69,24,78,28,84,33,115,83,123,85,135,79,142,73,185,15,189,12,202,9,203,5,201,-6,201,-20,209,-36,237,-63,263,-67,268,-69,274,-98,298,-131,304,-133,315,-132,330,-138,347,-139,346,-160,358,-172,383,-210,407,-233,426,-263,441,-278,442,-290,430,-319,430,-329,433,-335,447,-343,457,-344,472,-340,484,-329,491,-326,508,-323,515,-327,530,-352,534,-363,527,-377,513,-384,504,-386,496,-386,480,-371,415,-348,221,-242,26,-141,3,-131,-6,-134,-22,-148,-70,-211,-139,-284,-157,-317,-200,-364,-211,-397,-221,-409,-241,-422,-251,-423,-277,-414,-300,-416,-306,-409,-311,-407,-351,-408,-402,-406,-421,-396,-430,-389,-458,-343,-483,-325,-520,-276,-523,-269,-516,-239,-481,-199,-444,-133,-438,-102,-443,-67], LG = RIVER ? null : (() => { // distance to the bank on a 5 m grid, below zero on the water
    const s = 5, x0 = -900, y0 = -760, nx = 361, ny = 305, g = new Float32Array(nx * ny), n = SHORE0.length / 2; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * s, y = y0 + j * s; let m = 1e12, inn = false; for (let k = 0; k < n; k++) { const q = (k + 1) % n, ax = SHORE0[k * 2], ay = SHORE0[k * 2 + 1], bx = SHORE0[q * 2], by = SHORE0[q * 2 + 1], ex = bx - ax, ey = by - ay; let t = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey); t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = x - ax - ex * t, dy = y - ay - ey * t, d = dx * dx + dy * dy; if (d < m) m = d; if ((ay > y) !== (by > y) && x < ex * (y - ay) / ey + ax) inn = !inn } g[j * nx + i] = (inn ? -1 : 1) * Math.sqrt(m);
    } return { s, x0, y0, nx, ny, g };
  })();
  const lake0 = (x, y) => { const G_ = LG, u = clamp((x - G_.x0) / G_.s, 0, G_.nx - 1.001), v = clamp((y - G_.y0) / G_.s, 0, G_.ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * G_.nx + i, g = G_.g; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + G_.nx] * (1 - a) + g[k + G_.nx + 1] * a) * b + 1.1 * Math.sin(x * .11 + y * .06) + .7 * Math.sin(y * .19 - x * .08); };
  // ---- the River Avon by Eckington Bridge: a centre line, a width, and water that flows gently downstream (west)
  const RV = RIVER ? (() => {
    const K0 = [[-1180, -96], [-900, -70], [-700, -40], [-560, -12], [-470, 0], [-380, 14], [-300, 48], [-242, 108], [-205, 178], [-130, 232], [-40, 226], [30, 176], [72, 98], [136, 36], [226, 12], [318, 40], [384, 108], [452, 158], [540, 170], [624, 132], [700, 74], [900, 40], [1180, 30]];
    const P = []; for (let i = 0; i < K0.length - 1; i++) { const a = K0[Math.max(0, i - 1)], b = K0[i], c = K0[i + 1], d = K0[Math.min(K0.length - 1, i + 2)], n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; P.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))) } } P.push(K0[K0.length - 1]);
    const N = P.length, SS = new Float32Array(N); for (let i = 1; i < N; i++) SS[i] = SS[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const hw = s => 20.5 + 2.2 * Math.sin(s * .0063 + 1.3) + 1.2 * Math.sin(s * .019);
    const near = (x, y) => { let bi = 0, bd = 1e18; for (let i = 0; i < N - 1; i += 6) { const d = (P[i][0] - x) ** 2 + (P[i][1] - y) ** 2; if (d < bd) { bd = d; bi = i } } let best = null; for (let i = Math.max(0, bi - 14); i < Math.min(N - 1, bi + 14); i++) { const ax = P[i][0], ay = P[i][1], ex = P[i + 1][0] - ax, ey = P[i + 1][1] - ay, L2 = ex * ex + ey * ey || 1e-6, t = clamp(((x - ax) * ex + (y - ay) * ey) / L2, 0, 1), px = ax + ex * t - x, py = ay + ey * t - y, d = px * px + py * py; if (!best || d < best.d) { const L = Math.sqrt(L2); best = { d, i, s: SS[i] + t * L, tx: ex / L, ty: ey / L, side: Math.sign(ex * (y - ay) - ey * (x - ax)) || 1 } } } best.d = Math.sqrt(best.d); best.off = -best.side * best.d; return best }; // off: metres to the right, looking upstream
    const at = s => { s = clamp(s, 0, SS[N - 1] - .01); let lo = 0, hi = N - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; SS[m] <= s ? lo = m : hi = m } const t = (s - SS[lo]) / ((SS[hi] - SS[lo]) || 1), ex = P[hi][0] - P[lo][0], ey = P[hi][1] - P[lo][1], L = Math.hypot(ex, ey) || 1; return { x: P[lo][0] + ex * t, y: P[lo][1] + ey * t, tx: ex / L, ty: ey / L, hw: hw(s), s } };
    const sB = near(-470, 0).s, sW = near(612, 140).s, s0 = 5, x0 = -900, y0 = -760, nx = 361, ny = 305, w = new Float32Array(nx * ny), ph = new Float32Array(nx * ny), fx = new Float32Array(nx * ny), fy = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = near(x0 + i * s0, y0 + j * s0), h = hw(q.s), d = q.d - h, k = j * nx + i, v = .22 * Math.max(0, 1 - (q.d / h) ** 2); w[k] = d; ph[k] = Math.max(d, sB + 3.5 - q.s, q.s - sW + 2); fx[k] = -q.tx * v; fy[k] = -q.ty * v }
    const smp = g => (x, y) => { const u = clamp((x - x0) / s0, 0, nx - 1.001), v = clamp((y - y0) / s0, 0, ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * nx + i; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + nx] * (1 - a) + g[k + nx + 1] * a) * b };
    const FX = smp(fx), FY = smp(fy), out = [], L = [], R = []; for (let i = 0; i < N; i += 3) { const p = P[i]; if (Math.abs(p[0]) > 880) continue; const q = at(SS[i]); L.push(p[0] - q.ty * q.hw, p[1] + q.tx * q.hw); R.push(p[0] + q.ty * q.hw, p[1] - q.tx * q.hw) } for (let i = 0; i < L.length; i += 2) out.push(L[i], L[i + 1]); for (let i = R.length - 2; i >= 0; i -= 2) out.push(R[i], R[i + 1]);
    return { lake: smp(ph), water: smp(w), flow: (x, y) => [FX(x, y), FY(x, y)], outline: out, RIV: { P, SS, at, near, hw, sB, sW, len: SS[N - 1] } };
  })() : null;
  const lake = RIVER ? RV.lake : lake0, water = RIVER ? RV.water : lake0, Z2 = [0, 0], flow = RIVER ? RV.flow : () => Z2, SHORE = RIVER ? RV.outline : SHORE0, RIV = RIVER ? RV.RIV : null;

  // ---- wind
  const wind = { tws: 10, twd: 225, gust: 1, t: 0, list: [], shift: 0 };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spawn = any => {
    const a = (wind.twd + 180) * D, gx = Math.sin(a), gy = Math.cos(a), l = any ? rnd() * 1100 - 550 : -580, w = (rnd() - .5) * 900;
    return { x: gx * l + gy * w, y: gy * l - gx * w, r: 35 + rnd() * 45, s: rnd() < .72 ? .18 + rnd() * .3 : -.2 - rnd() * .2, age: any ? 9 : 0 };
  };
  function stepWind(dt) {
    const w = wind; w.t += dt; const t = w.t, g = w.gust;
    w.shift = g * (5 * Math.sin(t / 21) + 3 * Math.sin(t / 8.3 + 1) + 1.5 * Math.sin(t / 3.1 + 2));
    const n = g ? 14 : 0; while (w.list.length < n) w.list.push(spawn(true)); w.list.length = n;
    const a = (w.twd + 180 + w.shift) * D, V = w.tws * KN * .9;
    w.list.forEach((p, i) => { p.x += Math.sin(a) * V * dt; p.y += Math.cos(a) * V * dt; p.age += dt; if (p.x * Math.sin(a) + p.y * Math.cos(a) > 600) w.list[i] = spawn(false); });
  }
  function windAt(x, y) { // returns velocity vector (where the air goes) at sail height
    const w = wind, a0 = (w.twd + w.shift) * D, ux = Math.sin(a0), uy = Math.cos(a0); let k = 1, turn = 0;
    for (const p of w.list) { const dx = x - p.x, dy = y - p.y, e = Math.exp(-(dx * dx + dy * dy) / (p.r * p.r)) * Math.min(1, p.age / 5); k += e * p.s * w.gust; turn += e * 7 * w.gust * clamp((dx * uy - dy * ux) / p.r, -1, 1) * Math.sign(p.s); }
    let sh = 1; for (let d = 12; d <= 84; d += 12) if (lake(x + ux * d, y + uy * d) > 0) { sh = (RIVER ? .86 : .76) + (RIVER ? .14 : .24) * (d - 12) / 84; break; } // a little shelter by the windward bank: this lake has no tree banks
    const s = w.tws * KN * k * sh, a = a0 - turn * D;
    return [-Math.sin(a) * s, -Math.cos(a) * s];
  }

  // ---- one boat
  function make(tune = { ...TUNE0 }) {
  const S = { x: -60, y: 0, psi: 315 * D, u: 2, v: 0, r: 0, phi: 0, p: 0, side: 1, dm: 0, dj: 0, yc: 0, yh: 0, rud: 0, main: .45, jib: .45 };
  const C = { steer: 0, hand: false, hold: true, autoM: false, autoJ: false, backed: false, target: null, mode: 'course', man: 0, int: 0, autoB: true, balAll: false, bal: 0, luff: false, bear: false, off: 0, shade: 1, swap: false, spin: 0, easy: false, stuck: false, wait: false };
  const O = { best: .5, bm: [0, 1], bestJ: .5, bj: [0, 1], live: false };
  const out = { aws: 0, awa: 0, am: 10, aj: 10, drive: 0, side: 0, res: 0, leeway: 0, shore: -50, kn: 0, bal: 0 }; let gT = 0, wT = 0, W = [0, 0];
  const look = () => { const w = windAt(S.x, S.y); W = [w[0] * C.shade, w[1] * C.shade]; };

  const twa = () => wrap(Math.atan2(-W[0], -W[1]) - S.psi); // + = wind from starboard
  const twdNow = () => Math.atan2(-W[0], -W[1]);

  function setHold() {
    const lead = C.easy ? .22 : .5; let a = twa() - (C.easy ? S.r * lead : 0); C.int = 0; C.man = 0;
    if (C.easy && Math.abs(a) < 30 * D && a * S.r > 0 && Math.abs(S.r) > .08) a = -Math.sign(a) * 44 * D; // let go in the middle of a tack: finish it
    if (Math.abs(a) < 62 * D) { C.mode = 'wind'; C.target = Math.sign(a || 1) * Math.max(Math.abs(a), 40 * D); }
    else { C.mode = 'course'; C.target = wrap(S.psi + S.r * lead); }
  }
  function turnThrough() { // tack or gybe to the mirrored wind angle
    const a = twa(), up = Math.abs(a) < 90 * D, s = Math.sign(a) || 1;
    C.mode = 'wind'; C.int = 0; C.backed = false; C.target = -s * (up ? clamp(Math.abs(a), 43 * D, 60 * D) : clamp(Math.abs(a), 130 * D, 162 * D));
    C.man = up ? s : -s;                                              // turn direction: towards or away from the wind
  }
  const wF = { d: null }; let go = 0, own = false;
  const tgt = () => C.mode === 'wind' && go > 0 && !C.man ? Math.sign(C.target || 1) * Math.max(Math.abs(C.target), 54 * D) : C.target; // from a standstill sail a bit freer first
  // easy handling: the boat answers the stick at any speed and stops turning when you let go. Returns the rate of turn it should have
  function turnRate() {
    const top = .23 + .105 * clamp(Math.abs(S.u), 0, 3.2); if (C.spin) return C.spin * top * .85; if (C.hand) return C.stuck && Math.abs(C.steer) > .1 ? Math.sign(C.steer) * Math.max(.30, Math.abs(C.steer) * top) : C.steer * top; if (C.target == null || !(C.hold || C.man)) return null;
    let e = C.mode === 'wind' ? wrap((wF.d ?? twdNow()) - tgt() - S.psi) : wrap(C.target - S.psi); if (C.man && Math.sign(e) !== C.man && Math.abs(e) > 60 * D) e += C.man * 2 * Math.PI; return clamp((C.man ? 1.9 : 1.5) * e, -top * .8, top * .8);
  }
  function unstick(dt) { // stopped head to wind: let the main go, hold the fok out to windward, and the bow falls off the way you steer
    const a = Math.abs(twa()); C.stuck = a < 37 * D && S.u < .75; if (C.stuck) go = 14; else if ((go -= dt) < 0 || S.u > 1.5 || a > 125 * D) go = 0; const b = go > 0 && a > 4 * D && a < 42 * D && S.u < .9;
    if (b && !C.backed) { C.backed = own = true } else if (!b && own) { C.backed = own = false }
  }
  function helm(dt) {
    if (C.spin) return C.spin * (Math.abs(S.r) > .75 ? .55 : 1);
    if (C.hand) return C.easy && S.u < -.05 ? -C.steer : C.steer; // going astern the rudder works backwards, so turn it round for the sailor
    if (!C.hold && !C.man) return 0;
    if (C.target == null) setHold();
    if (C.man) { if ((C.manT = (C.manT || 0) + dt) > 11) { C.man = 0; setHold(); } } else C.manT = 0; // a failed turn gives up
    let e; if (C.mode === 'wind') {
      const now = twdNow(); wF.d = wF.d == null ? now : wF.d + wrap(now - wF.d) * Math.min(1, dt / 1.2);
      e = wrap(wF.d - tgt() - S.psi);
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
    const cap = tune.crew * G * (C.autoB || (C.easy && C.balAll) ? 1.05 : C.balAll ? .1 + .85 * clamp(S.yc * sd, -.1, 1.12) : .525 + .47 * clamp(S.yc * sd, -.4, 1.12)) + (BOAT.hull + tune.crew) * G * (C.easy ? .085 : .15), uu = Math.max(S.u, 1.6), ind = 1 / (.5 * RW * uu * uu * .7 * 5.3);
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
    if (C.easy) unstick(dt); const free = go > 0, sm = free ? (Math.abs(b) < 44 * D ? .05 : C.wait ? Math.min(s.main, O.best) : O.best) : s.main, sj = free && !C.wait ? O.bestJ : s.jib;
    const tm = s.side * Math.min(ab, mainAngle(sm)), tj = C.backed ? -s.side * (ab > 100 * D ? 68 * D : 32 * D) : s.side * Math.min(ab, jibAngle(sj));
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
    let N = A.n + .04 * Fk + xr * Fr - 1350 * s.r * Math.abs(s.r) - 95 * Math.abs(s.u) * s.r - 60 * s.r - 24 * U2 * s.phi; if (C.easy) { const rd = turnRate(); if (rd != null) N += clamp((rd - s.r) * 3600, -1150, 1150); }
    // crew hikes to hold a few degrees of heel
    const mg = tune.crew * G, want = clamp((-A.k * .94 - 9 * mg * .1 * (s.phi - Math.sign(A.k) * 4 * D) - .28 * mg * s.p) / mg, -1.12, 1.12);
    const ideal = clamp(-A.k * .94 / mg / Math.max(.4, Math.cos(s.phi) ** 2), -1.12, 1.12); out.bal = (out.bal || 0) + (ideal - (out.bal || 0)) * Math.min(1, dt / .7);
    s.yh += clamp((C.balAll && !C.autoB ? C.bal * 1.12 : want) - s.yh, -1.5 * dt, 1.5 * dt); s.yc += clamp((C.autoB ? want : C.bal * 1.12) - s.yc, -1.5 * dt, 1.5 * dt);
    const K = A.k + (Fk + Fr) * -.4 + mg * .5 * (s.yc + s.yh) * Math.cos(s.phi) - m * G * gz(s.phi) - 420 * s.p - 160 * Math.abs(s.u) * s.p - (C.easy ? 1100 * clamp(s.phi, -.6, .6) + 260 * s.p : 0);
    s.u += dt * (X / (m * 1.06) + s.v * s.r); s.v += dt * (Y / (m * 1.6) - s.u * s.r * .75);
    s.r += dt * N / 1350; s.p += dt * K / 400; s.phi += dt * s.p; s.psi = wrap(s.psi + dt * s.r);
    const sn = Math.sin(s.psi), cs = Math.cos(s.psi); let vx = s.u * sn + s.v * cs, vy = s.u * cs - s.v * sn;
    // bank: the keel touches and the boat is nudged back
    const L = lake(s.x, s.y); out.shore = L; if (L > (RIVER ? -2.5 : -7)) {
      const e = 1, gx = (lake(s.x + e, s.y) - L) / e, gy = (lake(s.x, s.y + e) - L) / e, g = Math.hypot(gx, gy) || 1, nx = gx / g, ny = gy / g, vn = vx * nx + vy * ny;
      const push = (vn > 0 ? vn * .2 : 0) + (L + (RIVER ? 2.5 : 7)) * dt * .4; vx -= nx * push; vy -= ny * push; s.u = vx * sn + vy * cs; s.v = vx * cs - vy * sn;
    }
    s.x += vx * dt; s.y += vy * dt; if (RIVER) { const f = flow(s.x, s.y); s.x += f[0] * dt; s.y += f[1] * dt }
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
  return { make, wind, stepWind, windAt, lake, water, flow, RIV, mainAngle, jibAngle, clamp, wrap, D, KN, SHORE, BOAT, TUNE0 };
})();
/* ---------- END PHYSICS ---------- */
