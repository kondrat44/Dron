/* Генератор расписания: сколько пар нужно на неделе (demand) и как их расставить (solve). Без сервера, работает в браузере. */
(function (root) {
  "use strict";
  const SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб"], DAY = 864e5, P = 5;
  const yo = (t) => t.replace(/ё/g, "е").replace(/Ё/g, "Е");
  const utc = (s) => Date.parse(s + "T00:00:00Z");
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const YEAR0 = utc("2026-08-31");
  const weekIndex = (mon) => Math.round((utc(mon) - YEAR0) / (7 * DAY));
  const round = (x) => { const f = Math.floor(x), d = x - f; return d > 0.5 || (d === 0.5 && f % 2) ? f + 1 : f; }; // как в Python
  const STATUS = { T: "теория", "T?": "теория", TU: "теория + практика", UP: "учебная практика", PP: "производственная практика", S: "промежуточная аттестация", K: "каникулы", G: "ГИА" };

  function limits(L) {
    const T = Object.entries(L["преподаватели"]).map(([k, v]) => [yo(k), v]);
    return (t) => { t = yo(t); const f = T.find(([k]) => t === k || t.startsWith(k + " ") || (k.includes(" ") && t.startsWith(k))); return f ? f[1] : {}; };
  }

  /* ---------- правки учебной части поверх исходных данных ---------- */
  /* ed: { grafik:{группа:[коды]}, assign:{id:{h1,h2,off,tr:[{to,from,till}]}}, add:[строки нагрузки] } */
  function apply(B0, ed) {
    ed = ed || {};
    const B = { ...B0, groups: { ...B0.groups }, teachers: { ...B0.teachers } };
    for (const [g, c] of Object.entries(ed.grafik || {})) if (B.groups[g]) B.groups[g] = { ...B.groups[g], grafik: c };
    const E = ed.assign || {};
    B.assign = B0.assign.map((a, id) => ({ ...a, id: "b" + id })).concat((ed.add || []).map((a) => ({ sub2: 0, kind: "THEORY", subject_full: a.subject, ...a })))
      .map((a) => (E[a.id] ? { ...a, h1: E[a.id].h1 ?? a.h1, h2: E[a.id].h2 ?? a.h2, tr: E[a.id].tr, off: E[a.id].off } : a)).filter((a) => !a.off);
    for (const a of B.assign) for (const t of [a.teacher, ...(a.tr || []).map((x) => x.to)]) if (!B.teachers[t]) B.teachers[t] = { rooms: [] };
    return B;
  }
  /* кто ведёт предмет на этой неделе: последняя подходящая передача */
  const who = (a, mon) => { let t = a.teacher; for (const x of a.tr || []) if (x.from <= mon && (!x.till || mon <= x.till)) t = x.to; return t; };
  const isFirst = (g, mon) => { const y = +mon.slice(2, 4) - (+mon.slice(5, 7) < 8 ? 1 : 0); return +g.slice(0, 2) === y; };

  /* ---------- сколько пар нужно ---------- */
  function demand(B, mon) {
    const i = weekIndex(mon), sem = i < 19 ? 1 : 2, hk = sem === 1 ? "h1" : "h2", items = [], status = {}, log = [], by = {};
    for (const a of B.assign) (by[a.group] = by[a.group] || []).push(a.tr ? { ...a, teacher: who(a, mon) } : a);
    for (const g of Object.keys(B.groups)) {
      const info = B.groups[g], A = by[g];
      if (!A) continue;
      if (info.zaochka) { status[g] = "заочная (не составляется)"; continue; }
      const c = info.grafik, lo = sem === 1 ? 0 : 19, hi = c ? (sem === 1 ? 19 : c.length) : 0;
      let st = "T", k = null, W = 16;
      if (c) {
        st = i >= 0 && i < c.length ? c[i] : null;
        const th = []; for (let j = lo; j < hi; j++) if (c[j][0] === "T") th.push(j);
        k = th.indexOf(i); if (k < 0) k = null; W = th.length;
      } else log.push(`${g}: нет в графике учебного процесса, считаю теорией 16 недель`);
      status[g] = STATUS[st] || "вне графика";
      if (st && st[0] === "T" && (k !== null || !c)) {
        if (k === null) k = i % W;
        const S = new Map();
        for (const a of A) if (a.kind === "THEORY" && a[hk] > 0) { const q = a.subject_full.toLowerCase(); S.has(q) ? S.get(q).push(a) : S.set(q, [a]); }
        let z = -1;
        for (let [q, l] of S) {
          z++;
          const phi = (0.31 + 0.618034 * z) % 1;
          const wk = (h) => { const N = round(h / 2); return Math.floor(((k + 1) * N) / W + phi + 1e-9) - Math.floor((k * N) / W + phi + 1e-9); };
          if (new Set(l.map((a) => a.teacher)).size > 1 && !/иностран|информат/.test(q)) l = l.filter((a) => a.teacher !== "Вакансия");
          if (l.length >= 2 && l[0].teacher !== l[1].teacher) {
            const n = wk(Math.min(l[0][hk], l[1][hk]));
            if (n) items.push({ group: g, kind: "SPLIT", n, subject: l[0].subject, subject2: l[1].subject, teachers: [l[0].teacher, l[1].teacher], sub: 0 });
            continue;
          }
          const a = l.reduce((x, y) => (y[hk] > x[hk] ? y : x)), tot = a.h1 + a.h2;
          const sh = a.sub2 && tot ? Math.min(a[hk], (a.sub2 * a[hk]) / tot) : 0, nA = wk(a[hk] - sh), nS = wk(sh);
          if (nA) items.push({ group: g, kind: "ALL", n: nA, subject: a.subject, teachers: [a.teacher], sub: 0 });
          if (nS) for (const s of [1, 2]) items.push({ group: g, kind: "SUB", n: nS, subject: a.subject, teachers: [a.teacher], sub: s });
        }
        if (st === "TU") {
          const r = []; for (let j = lo; j < hi; j++) if (c[j] === "TU") r.push(j);
          const q = r.indexOf(i), M = r.length;
          A.filter((x) => x.kind === "UP" && x[hk] > 0).forEach((a, z) => {
            const N = round(a[hk] / 2), phi = (0.31 + 0.618034 * z) % 1, n = Math.floor(((q + 1) * N) / M + phi + 1e-9) - Math.floor((q * N) / M + phi + 1e-9);
            if (n) items.push({ group: g, kind: "ALL", n, subject: a.subject, teachers: [a.teacher], sub: 0 });
          });
        }
      } else if (st === "UP") {
        let u = A.filter((a) => a.kind === "UP" && a[hk] > 0); if (!u.length) u = A.filter((a) => a.kind === "UP");
        if (!u.length) { log.push(`${g}: по графику учебная практика, но в поручениях её нет`); continue; }
        const w = []; for (let j = lo; j < hi; j++) if (c[j] === "UP") w.push(j);
        const nw = Math.max(0, w.indexOf(i)); let acc = 0, pick = u[u.length - 1];
        for (const a of u) { acc += Math.max(a[hk], 36) / 36; if (nw < acc) { pick = a; break; } }
        items.push({ group: g, kind: "UP", n: 18, subject: pick.subject, teachers: [pick.teacher], sub: 0 });
      }
    }
    for (const g of Object.keys(status)) {
      const m = items.filter((x) => x.group === g && x.kind !== "UP"), w = () => m.reduce((s, x) => s + x.n * (x.kind === "SUB" ? 0.5 : 1), 0), tot = w();
      if (tot > 18) {
        log.push(`${g}: по часам на неделю выходит ${Math.round(tot)} пар, поставлено не больше 18 (36 часов), остальное нужно перенести на другие недели`);
        while (w() > 18) {
          const x = m.reduce((a, b) => (b.n > a.n ? b : a));
          for (const y of m) if (y === x || (x.kind === "SUB" && y.kind === "SUB" && y.subject === x.subject && y.teachers[0] === x.teachers[0])) y.n--;
        }
      }
    }
    return { items: items.filter((x) => x.n > 0), status, sem, log };
  }

  /* ---------- расстановка ---------- */
  function solve(B, mon, opt, progress) {
    opt = opt || {};
    const { items, status, log } = demand(B, mon); for (const f of opt.fixed || []) items.push({ group: f.group, kind: "FIX", n: 1, len: f.len || 1, subject: f.subject, teachers: [f.teacher || "Вакансия"], sub: f.sub || 0, fix: f });
    const L = B.limits, lim = limits(L), away = opt.absent || {}, hol = new Set([...(L["праздники"] || []), ...(opt.holidays || [])]);
    let seed = opt.seed || 7; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const ri = (n) => (rnd() * n) | 0;
    const dates = [0, 1, 2, 3, 4, 5].map((d) => iso(utc(mon) + d * DAY));
    const gone = (t, d) => {
      const l = lim(t), day = dates[d];
      if ((away[t] || []).includes(d)) return true;
      for (const a of l["отсутствия"] || []) { const [x, y] = a.split(":"); if (x <= day && day <= (y || x)) return true; }
      const s = l["график_2_2_с"];
      return !!s && (((Math.round((utc(day) - utc(s)) / DAY) % 4) + 4) % 4) >= 2;
    };
    const room0 = (t) => ((B.teachers[t] || {}).rooms || [])[0], isGym = (r) => !!(r && B.rooms[r] && B.rooms[r].gym);
    const gi = {}, ti = {}, groups = [], teach = [];
    const G = (g) => (gi[g] === undefined && ((gi[g] = groups.length), groups.push(g)), gi[g]);
    const T = (t) => (ti[t] === undefined && ((ti[t] = teach.length), teach.push(t)), ti[t]);
    const roomIx = {}; let nR = 0;
    const two = new Set(L["только_по_две_подряд"].map(([t, g]) => t + "|" + g)), noTwo = L["не_ставить_две_подряд"];
    const streams = new Set(B.streams.map((s) => s.join("|")));
    const E = []; const missing = [];
    items.forEach((it, x) => {
      const real = it.teachers.filter((t) => t !== "Вакансия");
      const gl = ((L["группы"][it.group] || {})["макс_пара"]) || {}, r = room0(it.teachers[0]);
      const kor = r && B.rooms[r] ? B.rooms[r].korpus : B.groups[it.group].korpus;
      const ok = [], pen = [];
      const len = it.kind === "UP" ? 3 : it.len || 1, F = it.fix;
      for (let d = 0; d < 6; d++) for (let p = 1; p + len - 1 <= P; p++) {
        if (hol.has(dates[d])) continue;
        let bad = false, c = 0;
        if (F && ((F.day != null && F.day !== d) || (F.pair && F.pair !== p))) continue;
        for (let q = p; q < p + len; q++) {
          if (!F && q > (gl[SHORT[d]] || 9)) bad = true;
          if (F && F.day != null && F.pair) continue; // место выбрано вручную
          for (const t of real) {
            const l = lim(t);
            if (gone(t, d) || (l["нет_дней"] || []).includes(SHORT[d]) || (l["только_дни"] && !l["только_дни"].includes(SHORT[d])) || q > ((l["макс_пара"] || {})[SHORT[d]] || 9)) bad = true;
            if ((l["нет_пар"] || []).includes(q)) c += 200;
          }
        }
        if (!bad) { ok.push(d * P + p - 1); pen.push(c); }
      }
      const res = []; // кабинеты, которые заняты жёстко (у преподавателя он один)
      for (const t of real) { const rr = (B.teachers[t] || {}).rooms || []; if (rr.length === 1 || isGym(rr[0])) { const q = rr[0]; if (roomIx[q] === undefined) roomIx[q] = nR++; res.push([roomIx[q], isGym(q)]); } }
      const cnt = it.kind === "UP" ? 6 : it.n, penBy = new Int32Array(30).fill(-1); ok.forEach((s, j) => (penBy[s] = pen[j]));
      for (let j = 0; j < cnt; j++) {
        if (!ok.length || (it.kind === "UP" && j >= new Set(ok.map((s) => (s / P) | 0)).size)) { missing.push([it, len]); continue; }
        E.push({ it, x, g: G(it.group), m: it.sub === 1 ? 1 : it.sub === 2 ? 2 : 3, T: real.map(T), R: res, len, ok, pen: penBy, kor, up: it.kind === "UP", fix: !!F, dbl: two.has(yo(it.teachers[0].split(" ")[0]) + "|" + it.group.toUpperCase()), nod: noTwo.some((t) => yo(it.teachers[0]).startsWith(t)), cap: F ? 9 : Math.max(2, Math.ceil(it.n / 5)), sj: it.subject.trim().toLowerCase(), s: -1 });
      }
    });
    const isUpG = groups.map(() => false); E.forEach((e) => e.up && (isUpG[e.g] = true));
    const satOff = groups.map((g) => opt.satFree !== false && isFirst(g, mon)), one = opt.min2 === false ? 90 : 520;
    const first = teach.map((t) => !!lim(t)["с_первой"]);
    /* поток: один преподаватель, один предмет, две группы */
    const pairKey = new Map();
    const canStream = (a, b) => {
      if (a.g === b.g || a.m !== 3 || b.m !== 3 || a.T.length !== 1 || b.T.length !== 1 || a.T[0] !== b.T[0] || a.sj !== b.sj || a.up !== b.up) return false;
      const k = a.x < b.x ? a.x * 4096 + b.x : b.x * 4096 + a.x; let v = pairKey.get(k);
      if (v === undefined) {
        const A = a.it.group, C = b.it.group, [x, y] = A < C ? [A, C] : [C, A];
        v = streams.has(`${a.it.teachers[0]}|${x}|${y}`) || (a.up && A.slice(0, 2) === C.slice(0, 2) && A.split("-")[1] === C.split("-")[1]);
        pairKey.set(k, v);
      }
      return v;
    };
    const nG = groups.length, nT = teach.length, gs = Array.from({ length: nG * 30 }, () => []), ts = Array.from({ length: nT * 30 }, () => []), rs = Array.from({ length: nR * 30 }, () => []);
    const gymR = new Uint8Array(nR); E.forEach((e) => e.R.forEach(([r, y]) => (gymR[r] = y ? 1 : 0)));
    const HARD = 900;
    const tCost = (l) => {
      const n = l.length; if (n < 2) return 0;
      if (n === 2) return canStream(l[0], l[1]) ? (l[0].up ? 1 : 12) : HARD;
      return HARD * (n - 1);
    };
    const rCost = (r, l) => {
      if (gymR[r]) return l.length > 3 ? HARD * (l.length - 3) + 30 : l.length === 3 ? 30 : 0;
      let c = 0; for (let i = 1; i < l.length; i++) { let same = false; for (let j = 0; j < i; j++) if (l[j].T.some((t) => l[i].T.includes(t))) same = true; if (!same) c += HARD; } // разные преподаватели в одном кабинете
      return c;
    };
    /* первая пара у тех, кто просил */
    const fCost = (t, d) => { if (!first[t]) return 0; let c = 0; const b = t * 30 + d * P; if (!ts[b].length) for (let p = 1; p < P; p++) if (ts[b + p].length) c += 60; return c; };
    function dayCost(g, d) {
      const b = g * 30 + d * P; let c = 0, prevK = 0, prevP = -1, n = 0, starts = 0, on = false, half = 0; const sj = [];
      for (let p = 0; p < P; p++) {
        const l = gs[b + p];
        if (!l.length) { on = false; continue; }
        let m1 = 0, m2 = 0, k = 0;
        for (const e of l) { if (e.m & 1) m1++; if (e.m & 2) m2++; k |= 1 << e.kor; sj.push(e, p); }
        if (m1 > 1) c += HARD * (m1 - 1); if (m2 > 1) c += HARD * (m2 - 1);
        if (!m1 || !m2) half++;
        n++; if (!on) { starts++; on = true; }
        if (prevP >= 0 && !(prevK & k)) c += p - prevP === 1 ? 50 : 25;
        prevK = k; prevP = p; c += p === 4 ? 14 : p === 3 ? 4 : p;
      }
      if (!n) return 0;
      if (starts > 1) c += 230 * (starts - 1);
      if (!isUpG[g]) { if (n > 4) c += 40; if (gs[b].concat(gs[b + 1], gs[b + 2], gs[b + 3], gs[b + 4]).some((e) => !e.fix)) { if (d === 5 && satOff[g]) c += 330 + 45 * n; else if (n === 1) c += one; } }
      c += half * 6;
      /* один предмет в день: не больше двух пар и подряд */
      for (let i = 0; i < sj.length; i += 2) {
        const e = sj[i], p = sj[i + 1]; let same = 1, near = false;
        for (let j = 0; j < sj.length; j += 2) if (j !== i && sj[j].x === e.x) { same++; if (Math.abs(sj[j + 1] - p) === 1) near = true; }
        if (!e.up) { if (same > e.cap) c += 150; else if (same > 2) c += 10; if (same > 1 && !near) c += 20; }
        if (e.dbl && !near) c += 150; if (e.nod && near) c += 45;
      }
      return c;
    }
    const each = (e, s, f) => { for (let q = 0; q < e.len; q++) f(s + q); };
    const put = (e, s) => { e.s = s; each(e, s, (q) => { gs[e.g * 30 + q].push(e); for (const t of e.T) ts[t * 30 + q].push(e); for (const [r] of e.R) rs[r * 30 + q].push(e); }); };
    const rm = (a, e) => { const i = a.indexOf(e); a[i] = a[a.length - 1]; a.pop(); };
    const take = (e) => { each(e, e.s, (q) => { rm(gs[e.g * 30 + q], e); for (const t of e.T) rm(ts[t * 30 + q], e); for (const [r] of e.R) rm(rs[r * 30 + q], e); }); };
    const keysG = new Set(), keysT = new Set(), keysR = new Set(), keysF = new Set();
    const mark = (e, s) => { const d = (s / P) | 0; keysG.add(e.g * 6 + d); each(e, s, (q) => { for (const t of e.T) { keysT.add(t * 30 + q); if (first[t]) keysF.add(t * 6 + d); } for (const [r] of e.R) keysR.add(r * 30 + q); }); };
    const local = () => { let c = 0; for (const k of keysG) c += dayCost((k / 6) | 0, k % 6); for (const k of keysT) c += tCost(ts[k]); for (const k of keysR) c += rCost((k / 30) | 0, rs[k]); for (const k of keysF) c += fCost((k / 6) | 0, k % 6); return c; };
    for (const e of [...E].sort((a, b) => b.len - a.len || a.ok.length - b.ok.length)) {
      let best = 1e9, bs = e.ok[0];
      for (const s of e.ok) { let c = e.pen[s]; each(e, s, (q) => { c += HARD * gs[e.g * 30 + q].filter((o) => o.m & e.m).length; for (const t of e.T) c += HARD * ts[t * 30 + q].length; for (const [r, y] of e.R) c += y ? (rs[r * 30 + q].length > 2 ? HARD : 0) : HARD * rs[r * 30 + q].length; }); c += (s % P) * 3 + rnd() * 9; if (c < best) { best = c; bs = s; } }
      put(e, bs);
    }
    let cost = 0;
    const total = () => { let c = 0; for (let g = 0; g < nG; g++) for (let d = 0; d < 6; d++) c += dayCost(g, d); ts.forEach((l) => (c += tCost(l))); rs.forEach((l, k) => (c += rCost((k / 30) | 0, l))); for (let t = 0; t < nT; t++) if (first[t]) for (let d = 0; d < 6; d++) c += fCost(t, d); for (const e of E) c += e.pen[e.s]; return c; };
    cost = total(); let best = cost, bestS = E.map((e) => e.s);
    const budget = opt.ms || 60000, t0 = Date.now(), T0 = 60, T1 = 1.2; let temp = T0, it = 0, last = 0; const mv = [], old = [];
    while (true) {
      if ((it++ & 255) === 0) {
        const el = Date.now() - t0; if (el > budget) break;
        temp = T0 * Math.pow(T1 / T0, el / budget);
        if (progress && el - last > 250) { last = el; progress(el / budget, best); }
      }
      const e = E[ri(E.length)], s = e.ok[ri(e.ok.length)]; if (s === e.s) continue;
      mv.length = old.length = 0; mv.push(e, s); const from = e.s;
      const r = rnd(), fd = (from / P) | 0;
      if (e.len === 1 && (it & 7) === 0 && !isUpG[e.g] && ((fd === 5 && satOff[e.g]) || (it & 63) === 0)) { // разгрузить день: все его пары разом в другие дни
        const b = e.g * 30 + fd * P, all = new Set(); for (let p = 0; p < P; p++) for (const o of gs[b + p]) all.add(o); if (all.size > 4) continue;
        mv.length = 0; const taken = {}; let ok = true;
        for (const o of all) {
          let bs = -1, bc = 1e9;
          for (const q of o.ok) { const qd = (q / P) | 0; if (o.len > 1 || qd === fd || (qd === 5 && satOff[e.g]) || (taken[q] || 0) & o.m || gs[e.g * 30 + q].some((x) => x.m & o.m)) continue;
            let n = 0; for (const t of o.T) n += ts[t * 30 + q].length; for (const [k, y] of o.R) n += y ? (rs[k * 30 + q].length > 1 ? 1 : 0) : rs[k * 30 + q].length; if (n) continue;
            const p = q % P, bq = e.g * 30 + q, near = (p && (gs[bq - 1].length || taken[q - 1])) || (p < P - 1 && (gs[bq + 1].length || taken[q + 1])); const c = (near ? 0 : 200) + p * 8 + rnd() * 25; if (c < bc) { bc = c; bs = q; } }
          if (bs < 0) { ok = false; break; } taken[bs] = (taken[bs] || 0) | o.m; mv.push(o, bs);
        }
        if (!ok || !mv.length) continue;
      } else if (r < 0.75 && e.len === 1) { // обмен с тем, что стоит на этом месте
        const l = gs[e.g * 30 + s]; let ok = true;
        for (const o of l) if (o.m & e.m || r < 0.12) { if (o.len > 1 || o.pen[from] < 0) { ok = false; break; } mv.push(o, from); }
        if (!ok) continue;
        if (r < 0.4 && mv.length > 2) for (const o of gs[e.g * 30 + from]) if (o !== e && !mv.includes(o)) { if (o.len > 1 || o.pen[s] < 0) { ok = false; break; } mv.push(o, s); }
        if (!ok) continue;
      } else if (r < 0.87 && e.T.length) { // обмен у преподавателя
        for (const o of ts[e.T[0] * 30 + s]) if (o !== e) { if (o.len !== e.len || o.pen[from] < 0 || o.s !== s) { mv.length = 0; break; } mv.push(o, from); }
        if (!mv.length) continue;
      }
      keysG.clear(); keysT.clear(); keysR.clear(); keysF.clear(); let dp = 0;
      for (let i = 0; i < mv.length; i += 2) { old.push(mv[i].s); mark(mv[i], mv[i].s); mark(mv[i], mv[i + 1]); dp += mv[i].pen[mv[i + 1]] - mv[i].pen[mv[i].s]; }
      const a = local();
      for (let i = 0; i < mv.length; i += 2) take(mv[i]);
      for (let i = 0; i < mv.length; i += 2) put(mv[i], mv[i + 1]);
      const dl = local() - a + dp;
      if (dl <= 0 || rnd() < Math.exp(-dl / temp)) { cost += dl; if (cost < best) { best = cost; for (let i = 0; i < E.length; i++) bestS[i] = E[i].s; } }
      else { for (let i = 0; i < mv.length; i += 2) take(mv[i]); for (let i = 0; i < mv.length; i += 2) put(mv[i], old[i / 2]); }
    }
    gs.forEach((a) => (a.length = 0)); ts.forEach((a) => (a.length = 0)); rs.forEach((a) => (a.length = 0)); E.forEach((e, i) => put(e, bestS[i]));
    /* что так и не встало без накладок - убираем в «не поставлено» */
    const out = new Set(), clash = (e) => { let c = 0; each(e, e.s, (q) => { c += gs[e.g * 30 + q].filter((o) => o !== e && o.m & e.m).length; for (const t of e.T) c += tCost(ts[t * 30 + q]) >= HARD ? 1 : 0; for (const [r] of e.R) c += rCost(r, rs[r * 30 + q]) >= HARD ? 1 : 0; }); return c; };
    for (;;) { let w = null, m = 0; for (const e of E) if (!out.has(e)) { const c = clash(e) / e.len; if (c > m) { m = c; w = e; } } if (!w) break; take(w); out.add(w); missing.push([w.it, w.len]); }
    /* кабинеты */
    const used = new Map(), R = B.rooms, owned = new Set(Object.values(B.teachers).flatMap((t) => t.rooms)), lessons = [], byT = new Map();
    const free = (r, s, t) => { const u = used.get(r + "|" + s); return !u || (R[r].gym && true) || u === t; };
    const place = (t, s, k0, vac) => {
      const key = t + "|" + s; if (!vac && byT.has(key)) return byT.get(key);
      const own = (B.teachers[t] || {}).rooms || [], k = own.length && R[own[0]] ? R[own[0]].korpus : k0;
      const l = [...own, ...Object.keys(R).filter((r) => R[r].korpus === k && !R[r].gym && !owned.has(r)), ...Object.keys(R).filter((r) => R[r].korpus === k && !R[r].gym && owned.has(r) && !own.includes(r))];
      const r = l.find((r) => R[r] && free(r, s, t)) || ""; if (r) used.set(r + "|" + s, vac ? key + Math.random() : t); if (!vac) byT.set(key, r); return r;
    };
    const units = []; for (const e of E) if (!out.has(e)) for (let q = 0; q < e.len; q++) e.it.teachers.forEach((t, j) => units.push({ e, s: e.s + q, t, j }));
    const nOwn = (t) => { const n = ((B.teachers[t] || {}).rooms || []).length; return n || 99; };
    for (const u of units) if (u.e.it.fix && u.e.it.fix.room) used.set(u.e.it.fix.room + "|" + u.s, u.t);
    units.sort((a, b) => nOwn(a.t) - nOwn(b.t) || a.s - b.s);
    for (const u of units) {
      const it = u.e.it, r = it.fix && it.fix.room ? it.fix.room : place(u.t, u.s, B.groups[it.group].korpus, u.t === "Вакансия");
      lessons.push({ group: it.group, day: (u.s / P) | 0, pair: (u.s % P) + 1, sub: it.kind === "SPLIT" ? u.j + 1 : it.sub || 0, subject: u.j ? it.subject2 : it.subject, teacher: u.t, room: r, label: r ? R[r].label || r : "", korpus: r ? R[r].korpus : B.groups[it.group].korpus, ...(it.fix ? { fix: it.fix.id, type: it.fix.type } : {}) });
    }
    const M = new Map(); for (const [it, n] of missing) { const k = it.group + it.subject + it.sub, v = M.get(k) || { group: it.group, subject: it.subject, teachers: it.teachers, n: 0 }; v.n += n; M.set(k, v); }
    lessons.sort((a, b) => a.day - b.day || a.pair - b.pair || a.sub - b.sub);
    return { monday: mon, dates, lessons, missing: [...M.values()], status, log, cost: best, iter: it };
  }

  /* ---------- проверка готового (в том числе после правок) ---------- */
  function check(B, w) {
    const T = {}, G = {}, R = {}, bad = [], D = {}, lim = limits(B.limits), wish = [];
    const nm = (l) => `${SHORT[l.day]}, ${l.pair} пара`;
    for (const l of w.lessons) {
      if (l.teacher !== "Вакансия") (T[l.teacher + "|" + l.day + "|" + l.pair] ??= []).push(l);
      (G[l.group + "|" + l.day + "|" + l.pair] ??= []).push(l);
      if (l.room && !(B.rooms[l.room] || {}).gym) (R[l.room + "|" + l.day + "|" + l.pair] ??= []).push(l);
      ((D[l.group + "|" + l.day] ??= {})[l.pair] ??= new Set()).add(l.korpus);
      const m = lim(l.teacher), d = SHORT[l.day];
      if ((m["нет_дней"] || []).includes(d) || (m["только_дни"] && !m["только_дни"].includes(d))) wish.push(`${l.teacher}: ${nm(l)}, ${l.group}. Просили не ставить в этот день`);
      else if ((m["нет_пар"] || []).includes(l.pair) || l.pair > ((m["макс_пара"] || {})[d] || 9)) wish.push(`${l.teacher}: ${nm(l)}, ${l.group}. Просили не ставить эту пару`);
    }
    let streams = 0;
    for (const v of Object.values(T)) if (v.length > 1) { if (new Set(v.map((l) => l.subject.toLowerCase() + l.room)).size > 1 || new Set(v.map((l) => l.group)).size < v.length) bad.push(`${v[0].teacher}: ${nm(v[0])}, сразу ${v.map((l) => l.group).join(" и ")}`); else streams++; }
    for (const v of Object.values(G)) if (v.length > 1 && !(v.length === 2 && v[0].sub && v[1].sub && v[0].sub !== v[1].sub)) bad.push(`${v[0].group}: ${nm(v[0])}, два занятия сразу`);
    for (const v of Object.values(R)) if (new Set(v.map((l) => l.teacher)).size > 1) bad.push(`Кабинет ${v[0].label}: ${nm(v[0])}, ${[...new Set(v.map((l) => l.teacher))].join(" и ")}`);
    let windows = 0, moves = 0, single = 0; const one = [];
    const nofix = new Set(w.lessons.filter((l) => !l.fix).map((l) => l.group + "|" + l.day));
    for (const [k, y] of Object.entries(D)) { const x = { ...y }; Object.defineProperty(x, "key", { value: k }); Object.defineProperty(x, "fix", { value: !nofix.has(k) }); const p = Object.keys(x).map(Number).sort(); windows += p[p.length - 1] - p[0] + 1 - p.length; if (p.length === 1 && !x.fix) { single++; one.push(x.key); } for (let i = 1; i < p.length; i++) if (![...x[p[i]]].some((k) => x[p[i - 1]].has(k))) moves++; }
    return { bad, wish: [...new Set(wish)], windows, moves, single, one, streams, noroom: w.lessons.filter((l) => !l.room).length };
  }
  root.Gen = { apply, who, isFirst, STATUS, demand, solve, check, SHORT, weekIndex, iso, utc };
})(typeof self !== "undefined" ? self : globalThis);
