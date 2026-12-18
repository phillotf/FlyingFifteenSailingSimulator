/* ---------- RACE: course, rivals, helm brain, rounding, places (no drawing here) ---------- */
const Race = (() => {
  const { wrap, clamp, D, KN, lake, wind } = Sim, BEAT = 44.5 * D, R = 8;
  const NAMES = ['Kestrel', 'Magpie', 'Otter'], COLS = [0xb3211c, 0xd9980f, 0x1d7a45], NUMS = ['3871', '4012', '3954'];
  const ST = { free: false, extra: [], on: false, boats: [], legs: [], t: 0, course: null, over: false, ev: [], order: [] };
  const emit = (k, d = {}) => ST.ev.push({ k, ...d });
  const vec = (a, c) => { const q = ST.course; return [q.ox + q.ux * a + q.uy * c, q.oy + q.uy * a - q.ux * c]; }; // a = upwind, c = right looking upwind
  const ac = (x, y) => { const q = ST.course, dx = x - q.ox, dy = y - q.oy; return [dx * q.ux + dy * q.uy, dx * q.uy - dy * q.ux]; };

  /* Fit the biggest triangle the water allows for this wind: line, leeward mark 3, windward mark 1, wing mark 2 */
  function layout() {
    if (RIVER) { const th = wind.twd * D, ux = Math.sin(th), uy = Math.cos(th), p = Sim.RIV.at(Sim.RIV.sB + 60); ST.course = { m: 30, sc: 0, ox: p.x, oy: p.y, ux, uy, L: 100, hw: 34, wing: [84, -54] }; const q = ST.course; q.marks = { 1: vec(134, 0), 2: vec(84, -54), 3: vec(34, 0) }; q.pin = vec(0, -34); q.boat = vec(0, 34); return q }
    const th = wind.twd * D, ux = Math.sin(th), uy = Math.cos(th);
    for (let L = 190; L >= 100; L -= 10) {
      let best = null; const wing = [34 + L * .5, -L * .54];
      const need = [[-46, 42, 14], [-46, -30, 14], [0, -36, 14], [0, 40, 14], [34, 0, 26], [34 + L, 0, 34], [...wing, 24], [34 + L * .5, 48, 10], [34 + L * .25, -50, 10], [34 + L * .78, 38, 12], [34 + L * .8, -45, 10]];
      for (let ox = -540; ox <= 540; ox += 14) for (let oy = -430; oy <= 430; oy += 14) { if (lake(ox, oy) > -12) continue;
        let m = 1e9; for (const [a, c, k] of need) { m = Math.min(m, -lake(ox + ux * a + uy * c, oy + uy * a - ux * c) - k); if (m < 0) break; }
        const sc = Math.min(m, 34) * 3 - Math.hypot(ox + 70, oy - 170) * .16; if (m > 0 && (!best || sc > best.sc)) best = { m, ox, oy, sc }; // room first, then as near to the club as possible
      }
      if (best) { ST.course = { ...best, ux, uy, L, hw: 34, wing }; break; }
    }
    const q = ST.course; q.marks = { 1: vec(34 + q.L, 0), 2: vec(...q.wing), 3: vec(34, 0) }; q.pin = vec(0, -q.hw); q.boat = vec(0, q.hw); return q;
  }
  function legsFor(kind) {
    const q = ST.course, up = [34 + q.L, 0], w = q.wing, lee = [34, 0];
    const L = (type, mark, from, to, next) => {
      const u = (p, o) => { const x = o[0] - p[0], y = o[1] - p[1], h = Math.hypot(x, y); return [x / h, y / h]; }, leg = { type, mark, to };
      if (next) { const i = type == 'beat' ? [1, 0] : u(from, to), o = u(to, next), n = [i[0] - o[0], i[1] - o[1]], h = Math.hypot(...n); leg.n = [n[0] / h, n[1] / h]; leg.A = type == 'beat' ? [to[0] - 6, to[1] + 13] : [to[0] - i[1] * R, to[1] + i[0] * R]; leg.B = [to[0] + leg.n[0] * R, to[1] + leg.n[1] * R]; }
      return leg;
    };
    const st = L('start', 0, [-40, 0], [0, 0]), fin = from => L('finish', 0, from, [0, 0]);
    const legs = kind == 'quick' ? [st, L('beat', 1, [0, 0], up, [0, 0]), fin(up)]
      : [st, L('beat', 1, [0, 0], up, w), L('reach', 2, up, w, lee), L('reach2', 3, w, lee, up), L('beat', 1, lee, up, [0, 0]), fin(up)];
    legs.forEach((l, i) => { l.i = i; l.pt = vec(...l.to); if (l.A) { l.Ap = vec(...l.A); l.Bp = vec(...l.B); } }); return legs;
  }

  function entry(sim, name, col, me) { return { sim, name, col, me, leg: 0, t0: 0, sub: 0, cool: 0, done: 0, prev: null, lane: 0, ask: null, stuck: 0, slow: 0, off: 0, avoid: null, offT: 0, dist: 0, splits: [] }; }
  function begin({ me, role, kind, level, count, rivals = 3 }) {
    ST.free = false; ST.extra = []; layout(); ST.legs = legsFor(kind); ST.t = -count; ST.on = true; ST.over = false; ST.ev = []; ST.role = role; ST.boats = []; ST.order = []; ST.finished = 0;
    const cs = [10, -6, 20, 2]; // where each aims on the line; first is the player
    const all = [entry(me, 'You', 0x2f6f93, true)]; for (let i = 0; i < rivals; i++) { const s = Sim.make(); s.tune.sail = [84, 91, 99][level] - i * 3; s.C.autoM = s.C.autoJ = true; all.push(entry(s, NAMES[i], COLS[i], false)); }
    all.forEach((b, i) => { const a0 = -44 - i * 2, p = vec(a0, cs[i] + 40); b.aim = cs[i]; b.lane = [40, 28, 46, 34][i]; b.beat = BEAT + [0, .5, -.5, 1][i] * D; b.sim.reset(p[0], p[1], 44.5, .9); b.sim.C.hold = true; b.auto = !me || !b.me || role == 'crew'; b.num = NUMS[i - 1]; ST.boats.push(b); });
  }

  /* Free sailing: boats that cruise about, and buoys spread over the whole lake */
  const FN = [...NAMES, 'Heron', 'Swift', 'Kingfisher', 'Curlew', 'Teal', 'Dunlin', 'Avocet'], FC = [...COLS, 0x5a3a8c, 0x0f7f8c, 0x1f4fa8, 0xd2d4d0, 0x7a1f3d, 0x3b3f45, 0xc9571a], FS = [...NUMS, '3645', '4051', '3790', '3917', '4033', '3508', '3826'];
  const spot = (room, near, gap) => { let best = null; for (let k = 0; k < 400; k++) { const x = Math.random() * 1100 - 550, y = Math.random() * 900 - 450; if (lake(x, y) > -room) continue; let m = 1e9; for (const p of near) m = Math.min(m, Math.hypot(p[0] - x, p[1] - y)); if (m > gap && (!best || m > best.m)) best = { m, p: [x, y] }; if (best && (m > 220 || k > 120)) break; } return best && best.p; };
  function scatter(n, me) { ST.extra = []; const q = ST.course, near = [...Object.values(q.marks), q.pin, q.boat, [me.S.x, me.S.y]]; for (let i = 0; i < n; i++) { const p = spot(16, [...near, ...ST.extra], 22); if (p) ST.extra.push(p); } }
  function roam({ me, rivals, level }) {
    const old = ST.free ? ST.boats.filter(b => !b.me) : []; ST.free = true; ST.legs = []; ST.t = 1; ST.ev = []; ST.order = []; const m = entry(me, 'You', 0x2f6f93, true); m.auto = false; ST.boats = [m, ...old.slice(0, rivals)];
    for (let i = ST.boats.length - 1; i < rivals; i++) { const s = Sim.make(); s.tune.sail = [84, 91, 99][level] - i % 4 * 3; s.C.autoM = s.C.autoJ = true; const b = entry(s, FN[i], FC[i], false); b.num = FS[i]; b.auto = true; b.lane = 45; b.beat = BEAT + (i % 3) * .5 * D; const p = spot(26, ST.boats.map(z => [z.sim.S.x, z.sim.S.y]), 26); if (!p) break; s.reset(p[0], p[1], (Math.random() < .5 ? -1 : 1) * (55 + Math.random() * 90), 1.6); s.C.hold = true; ST.boats.push(b); }
  }
  function cruise(b) { // where a free boat is going: a buoy now and then, or just somewhere on the lake
    const S = b.sim.S; b.goT = (b.goT || 0) + .1; if (b.goal && b.goT < 150 && Math.hypot(b.goal[0] - S.x, b.goal[1] - S.y) > 13) return b.goal; b.goT = 0; const L = [...ST.extra, ...Object.values(ST.course.marks)].filter(p => Math.hypot(p[0] - S.x, p[1] - S.y) > 45); let g = null;
    if (L.length && Math.random() < .65) { const p = L[Math.random() * L.length | 0], a = Math.random() * 6.283; g = [p[0] + Math.sin(a) * 8, p[1] + Math.cos(a) * 8]; } b.goal = g || spot(24, [[S.x, S.y]], 60) || [S.x, S.y]; return b.goal;
  }
  const ROAM = { type: 'roam' };

  // aim the boat at a wind angle, tacking or gybing if it is on the other side
  function steerTo(b, th) {
    const C = b.sim.C, a = b.sim.twa(), s = Math.sign(a) || 1; if (C.man) { return; }
    if (Math.sign(th) !== s && Math.abs(th) > 4 * D && Math.abs(th) < 176 * D) {
      const up = Math.abs(a) + Math.abs(th) < Math.PI;
      if (b.cool > 0 && Math.abs(a) > 25 * D) return; if (up && b.sim.S.u < 1 && b.slow < 12) { b.slow += .1; return; } b.slow = 0;
      if (b.me && !b.ask) { b.ask = { up, t: 0, ok: false }; emit('ask', { up }); }
      if (b.me && !b.ask.ok && b.ask.t < 3.5) return;
      C.mode = 'wind'; C.target = th; C.int = 0; C.backed = b.me ? C.backed : false; C.man = up ? s : -s; b.cool = up ? 9 : 6; if (b.me) { emit('turn', { up }); b.ask = null; } return;
    }
    if (b.ask && b.ask.t > 4) b.ask = null;
    C.mode = 'wind'; C.target = th;
  }
  function brain(b, dt) {
    const S = b.sim.S, C = b.sim.C, leg = ST.free ? ROAM : ST.legs[b.leg], tw = b.tw = b.tw == null ? b.sim.twdNow() : b.tw + wrap(b.sim.twdNow() - b.tw) * Math.min(1, dt / 2);
    b.cool -= dt; if (b.ask) b.ask.t += dt; const s = Math.sign(b.sim.twa()) || 1, [a, c] = ac(S.x, S.y); C.luff = false;
    // stuck head to wind: hold the fok to windward until the bow swings away
    const aw = Math.abs(b.sim.twa()); b.irons = S.u < .5 && aw < 34 * D ? (b.irons || 0) + dt : 0;
    if (b.irons > 2.5 && !b.rescue) { b.rescue = s; if (b.me) emit('irons'); }
    if (b.rescue) { C.mode = 'wind'; C.man = 0; C.target = b.rescue * 60 * D; b.resT = (b.resT || 0) + dt; const own = C.autoJ || b.resT > 9; if (own) C.backed = aw < 42 * D; if (aw > 44 * D) { b.rescue = 0; b.cool = 7; if (own) C.backed = false; b.resT = 0; } else return; }
    // too near the bank: head for open water first
    const depth = lake(S.x, S.y); if (depth > -9.5) b.bank = 4; if ((b.bank -= dt) > 0) {
      const e = 2, gx = lake(S.x + e, S.y) - lake(S.x - e, S.y), gy = lake(S.x, S.y + e) - lake(S.x, S.y - e), th = wrap(tw - Math.atan2(-gx, -gy)), ss = Math.sign(th) || 1; C.man = C.man && Math.sign(C.target) === ss ? C.man : 0;
      const tg = ss * clamp(Math.abs(th), 52 * D, 165 * D); if (Math.sign(tg) !== s && !C.man) { const up = Math.abs(th) + aw < Math.PI && S.u > 1.2; C.man = up ? s : -s; if (b.me) emit('turn', { up }); } C.mode = 'wind'; C.target = tg; b.ask = null; return;
    }
    if (leg.type == 'start' && ST.t > 0 && (b.ocs || a > .5)) b.back = true;
    if (leg.type == 'start' && ST.t < 0) {
      const left = -ST.t, gap = -2.5 - a;
      const need = gap / 1.75 + Math.max(0, 1.8 - S.u) * 1.6; C.luff = left > 0 && (need < left || gap < 0);
      const p = vec(26, b.aim), th = wrap(tw - Math.atan2(p[0] - S.x, p[1] - S.y)); steerTo(b, s * clamp(Math.abs(th), b.beat, 75 * D)); return;
    }
    if (b.back && a < -9) b.back = false;
    let T = ST.free ? cruise(b) : leg.type == 'start' ? (b.back ? vec(-16, b.aim * .5) : vec(7, b.aim * .8)) : leg.type == 'finish' ? vec(-14, clamp(b.aim * .7, -20, 20)) : b.sub ? leg.Bp : leg.Ap, d = Math.hypot(T[0] - S.x, T[1] - S.y);
    if (leg.A && b.sub && b.k > 2) { b.sub = 0; T = leg.Ap; d = Math.hypot(T[0] - S.x, T[1] - S.y); }
    if (leg.A && !b.sub && b.k < -1 && (d < 7 || ((S.x - leg.Ap[0]) * (leg.Bp[0] - leg.Ap[0]) + (S.y - leg.Ap[1]) * (leg.Bp[1] - leg.Ap[1]) > 0 && d < 16))) { b.sub = 1; T = leg.Bp; }
    const th = wrap(tw - Math.atan2(T[0] - S.x, T[1] - S.y)), ab = Math.abs(th);
    const short = leg.type == 'beat' && !b.sub && Math.sign(th) !== s && !C.man ? 7 * D : 0; // overstand a little before tacking for the mark
    if (ab < b.beat + short) {
      const hd = tw - s * b.beat, hit = k => lake(S.x + Math.sin(hd) * k, S.y + Math.cos(hd) * k) > -13;
      // lanes narrow towards the mark; on starboard the boat drifts left, on port it goes right
      const tgt = ac(T[0], T[1]), room = Math.min(b.lane, 22 + Math.max(0, tgt[0] - a) * 1.15), out = -s * (c - tgt[1]) > room;
      const head = b.cool < -22 && s * wrap(tw - wind.twd * D) < -5 * D && d > 60;
      const go = b.cool < 0 && (hit(20) || hit(34) || out || head); steerTo(b, (go ? -s : (C.man ? Math.sign(C.target) : s)) * b.beat);
      if (b.ask && !go) steerTo(b, -s * b.beat);
    } else if (ab > 170 * D && Math.sign(th) !== s) steerTo(b, s * 171 * D);
    else steerTo(b, Math.sign(th) * Math.min(ab, 172 * D));
  }
  // keep clear: port gives way to starboard, windward to leeward, astern to ahead
  function avoid(b) {
    const P = b.sim.S, vel = q => { const s = Math.sin(q.psi), c = Math.cos(q.psi); return [q.u * s + q.v * c, q.u * c - q.v * s]; }, v = vel(P); let off = 0, who = null, gw = false, tmin = 9;
    const cpa = (x, y, w, turn) => { const sp = Math.hypot(...v), h = Math.atan2(v[0], v[1]) + turn, vx = w[0] - Math.sin(h) * sp, vy = w[1] - Math.cos(h) * sp, rx = x - P.x, ry = y - P.y, vv = vx * vx + vy * vy, t = vv < .01 ? 0 : clamp(-(rx * vx + ry * vy) / vv, 0, 14); return [Math.hypot(rx + vx * t, ry + vy * t), t]; };
    const sa = Math.sign(b.sim.twa()) || 1, [a0] = ac(P.x, P.y), at = z => ST.legs[z.leg] && ST.legs[z.leg].A && z.dist < 32; // at a buoy the rivals give you room
    if (b.me && at(b)) { b.avoid = null; return 0; }
    for (const o of ST.boats) if (o !== b && !o.gone) {
      const Q = o.sim.S, w = vel(Q), [dm, t] = cpa(Q.x, Q.y, w, 0); if (dm > 5.5 || t >= tmin || Math.hypot(Q.x - P.x, Q.y - P.y) > 45) continue;
      const so = Math.sign(o.sim.twa()) || 1, f = (Q.x - P.x) * Math.sin(P.psi) + (Q.y - P.y) * Math.cos(P.psi), [a1] = ac(Q.x, Q.y);
      const give = o.me && at(o) ? true : sa !== so ? sa < 0 : Math.abs(f) > 6 ? f > 0 : a0 > a1; who = o; gw = give; tmin = t;
      if (give) { const l = cpa(Q.x, Q.y, w, -18 * D)[0], rr = cpa(Q.x, Q.y, w, 18 * D)[0]; off = (l > rr ? -1 : 1) * (b.hail > 0 ? 28 : 18) * D; } else off = 0;
    }
    const q = ST.course; if (!who || !gw) for (const p of [...ST.extra, ...Object.values(q.marks), q.pin, q.boat]) { const [dm, t] = cpa(p[0], p[1], [0, 0], 0); if (dm < 3.2 && t < 7 && t > .3) { const l = cpa(p[0], p[1], [0, 0], -15 * D)[0], rr = cpa(p[0], p[1], [0, 0], 15 * D)[0]; off = (l > rr ? -1 : 1) * 16 * D; } }
    b.avoid = who ? { who, give: gw, t: tmin } : null;
    if (Math.abs(b.sim.twa()) < 47 * D && off * sa > 0) off *= .2;      // cannot point any higher
    return off;
  }

  function progress(b) {
    const S = b.sim.S, leg = ST.legs[b.leg], [a, c] = ac(S.x, S.y); if (b.done) return 1e6 - b.done;
    let d; if (leg.type == 'beat') d = Math.abs(leg.to[0] - a) * 1.4 + Math.max(0, Math.abs(c - leg.to[1]) - (leg.to[0] - a)) * .7; else if (leg.type == 'start' || leg.type == 'finish') d = Math.abs(a); else d = Math.hypot(S.x - leg.pt[0], S.y - leg.pt[1]);
    b.dist = leg.type == 'finish' || leg.type == 'start' ? Math.abs(a) : Math.hypot(S.x - leg.pt[0], S.y - leg.pt[1]); return b.leg * 2000 - d;
  }
  function rules(b) {
    const S = b.sim.S, p = ac(S.x, S.y), q = b.prev || p, leg = ST.legs[b.leg]; b.prev = p; if (b.done) return;
    const inLine = Math.abs(p[1]) < ST.course.hw + 1;
    const pass = () => { b.splits.push(ST.t); b.leg++; b.sub = 0; b.stuck = 0; b.dist = 999; b.k = -99; emit('leg', { b, leg: ST.legs[b.leg] }); };
    if (leg.type == 'start') {
      if (ST.t >= 0 && !b.gun) { b.gun = true; if (p[0] > .3) { b.ocs = true; emit('ocs', { b }); } }
      if (ST.t >= 0 && b.ocs && p[0] < 0) b.ocs = false;
      if (ST.t >= 0 && !b.ocs && q[0] <= 0 && p[0] > 0 && inLine) pass();
      else if (ST.t > 0 && q[0] <= 0 && p[0] > 0 && b.me && !inLine) emit('missline');
      return;
    }
    if (leg.type == 'finish') { if (q[0] > 0 && p[0] <= 0 && inLine) { b.done = ST.t; b.place = ++ST.finished; b.splits.push(ST.t); emit('finish', { b }); } return; }
    const rel = z => [z[0] - leg.to[0], z[1] - leg.to[1]], tx = -leg.n[1], ty = leg.n[0], A = rel(q), B = rel(p); // port rounding: travel is to the left of the outward ray
    const sg = leg.sg ?? (leg.sg = Math.sign(tx * (leg.B[0] - leg.A[0]) + ty * (leg.B[1] - leg.A[1])) || 1), k0 = sg * (tx * A[0] + ty * A[1]), k1 = b.k = sg * (tx * B[0] + ty * B[1]), o = leg.n[0] * B[0] + leg.n[1] * B[1];
    if (k0 < 0 && k1 >= 0 && o > 0 && o < 60) pass();
    else if (k0 < 0 && k1 >= 0 && o < 0 && o > -45 && b.me) emit('wrongside');
    if (b.auto) { b.stuck = Math.hypot(...B) < 26 ? b.stuck + 1 : b.stuck; if (b.stuck > 60 * 45) { b.helped = true; pass(); } }
  }

  // two boats touched: who had to keep clear?
  function contact(b, o) {
    if (ST.free || ST.t < 0 || b.foulT > ST.t || b.done || o.done) return; b.foulT = ST.t + 16; const P = b.sim.S, Q = o.sim.S, s = Math.sign(b.sim.twa()) || 1, z = Math.sign(o.sim.twa()) || 1, at = ST.legs[b.leg] && ST.legs[b.leg].A && b.dist < 30, f = (Q.x - P.x) * Math.sin(P.psi) + (Q.y - P.y) * Math.cos(P.psi), a = ac(P.x, P.y)[0], c = ac(Q.x, Q.y)[0];
    let mine, why; if (o.slowP > 0) { mine = false; why = ''; } else if (at) { mine = false; why = 'You had room at the buoy.'; } else if (s !== z) { mine = s < 0; why = 'They were on starboard tack.'; } else if (Math.abs(f) > 3.4) { mine = f > 0; why = 'The boat behind keeps clear.'; } else { mine = a > c; why = 'The boat nearer the wind keeps clear.'; }
    if (mine) emit('foul', { b, o, why }); else { if (!(o.slowP > 0)) { o.slowP = 13; emit('foul', { b: o, o: b, why }); } }
  }
  let slow = 0;
  function step(h) { // one 1/60 s step for everybody
    ST.t += h; Sim.stepWind(h); slow += h; const sl = slow > .1; if (sl) slow = 0;
    for (const b of ST.boats) {
      if (sl) {
        if (b.hail > 0) b.hail -= .1;
        if (b.auto && !b.done) { brain(b, .1); const C = b.sim.C, a = b.sim.twa(); C.bear = C.mode == 'wind' && Math.sign(C.target) === Math.sign(a) && Math.abs(C.target) - Math.abs(a) > 13 * D; } else if (b.done && !b.gone) { const p = ac(b.sim.S.x, b.sim.S.y); b.sim.C.luff = p[0] < -38; }
        const o = avoid(b); b.sim.C.off = b.auto && !b.done ? (b.sim.C.off + (o - b.sim.C.off) * .25) : 0;
        let sh = 1; const w = Sim.windAt(b.sim.S.x, b.sim.S.y), V = Math.hypot(...w) || 1; b.shadow = null;
        for (const q of ST.boats) if (q !== b) { const dx = b.sim.S.x - q.sim.S.x, dy = b.sim.S.y - q.sim.S.y, al = (dx * w[0] + dy * w[1]) / V, cr = Math.abs(dx * w[1] - dy * w[0]) / V; if (al > 1 && al < 34) { const k = .27 * (1 - al / 34) * Math.exp(-((cr / (3 + al * .09)) ** 2)); sh -= k; if (k > .09) b.shadow = q; } }
        if (b.slowP > 0) { b.slowP -= .1; sh *= .42; }
        b.sim.C.shade = Math.max(b.slowP > 0 ? .3 : .6, sh);
      }
      if (b.me) { b.sim.tick(h / 2, true); b.sim.tick(h / 2, true); } else b.sim.tick(h, false);
      if (!ST.free) rules(b);
    }
    for (const b of ST.boats) { // hulls and marks are solid
      const S = b.sim.S; for (const o of ST.boats) if (o !== b) { const dx = S.x - o.sim.S.x, dy = S.y - o.sim.S.y, d = Math.hypot(dx, dy) || 1; if (d < 3) { const k = (3 - d) * .5; S.x += dx / d * k * .5; S.y += dy / d * k * .5; S.u *= .998; if (b.me) { emit('bump', { b: o }); contact(b, o); } } }
      for (const p of [...ST.extra, ...Object.values(ST.course.marks), ST.course.pin]) { const dx = S.x - p[0], dy = S.y - p[1], d = Math.hypot(dx, dy) || 1; if (d < 1.5) { S.x += dx / d * (1.5 - d); S.y += dy / d * (1.5 - d); S.u *= .996; if (b.me) { emit('touch'); if (!ST.free && ST.t > 0 && !(b.mkT > ST.t)) { b.mkT = ST.t + 14; emit('hitmark', { b }); } } } }
    }
    if (sl && !ST.free) ST.order = [...ST.boats].sort((x, y) => progress(y) - progress(x)); 
  }
  return { ST, layout, begin, roam, scatter, step, vec, ac, NAMES, COLS, R };
})();
/* ---------- END RACE ---------- */
