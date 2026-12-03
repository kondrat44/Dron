/* Расписание для студентов и преподавателей: только просмотр. Данные — один файл data/schedule.json. */
(() => {
  const C = window.RASP;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const LS = {
    get(k) {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
      } catch {}
    },
    json(k, d) {
      try {
        return JSON.parse(localStorage.getItem(k)) ?? d;
      } catch {
        return d;
      }
    },
  };
  const DAY = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  const DAY_S = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const HUE = { 1: 211, 2: 145, 3: 28 };
  const TYPE = { g: "Группа", t: "Преподаватель", r: "Кабинет" };
  const ALLR = "*"; // «Все кабинеты»: где свободно, где занято
  const allRooms = () => !!(S.who && S.who.type === "r" && S.who.v === ALLR);
  const whoName = (w) => (w.type === "r" ? (w.v === ALLR ? "Все кабинеты" : "ауд. " + w.v) : w.v);
  const iso = (d) => d.toLocaleDateString("sv");
  const at = (s) => new Date(s + "T12:00:00");
  const dm = (s) => s.slice(8, 10) + "." + s.slice(5, 7);
  const addDays = (s, n) => {
    const d = at(s);
    d.setDate(d.getDate() + n);
    return iso(d);
  };
  const hm = (d) => d.toTimeString().slice(0, 5);
  const now = () => (window.__now ? new Date(window.__now) : new Date());

  const S = {
    file: null, // опубликованный файл
    offline: false,
    weeks: [], // недели, которые ещё актуальны (прошедшие студентам не показываем)
    allWeeks: [], // все опубликованные — для списка групп и преподавателей
    target: "", // понедельник недели, расписание которой сейчас нужно студентам
    nextFlip: null,
    wi: 0, // выбранная неделя
    day: "", // выбранный день
    mode: LS.get("rasp-mode") === "week" ? "week" : "day",
    who: ((w) => (w && TYPE[w.type] ? w : null))(LS.json("rasp-who", null)),
    rp: "all", // «Все кабинеты»: какая пара выбрана (all — весь день)
    rb: "", // «Все кабинеты»: какой корпус ("" — все)
    lessons: new Map(), // id издания -> занятия
    userPicked: false,
  };
  window.__S = S;

  /* ---------- данные ---------- */
  const lessonsOf = (ed) => {
    if (!ed) return [];
    if (!S.lessons.has(ed.id)) S.lessons.set(ed.id, Pack.unpack(ed));
    return S.lessons.get(ed.id);
  };
  async function cachePut(text) {
    LS.set("rasp-data-at", new Date().toISOString());
    try {
      const c = await caches.open("rasp-data");
      await c.put("schedule", new Response(text, { headers: { "content-type": "application/json" } }));
    } catch {
      if (text.length < 1500000) LS.set("rasp-data", text);
    }
  }
  async function cacheGet() {
    try {
      const c = await caches.open("rasp-data");
      const r = await c.match("schedule");
      if (r) return await r.text();
    } catch {}
    return LS.get("rasp-data");
  }
  async function load(silent) {
    let text = null;
    try {
      const r = await fetch(C.data + "?t=" + Math.floor(Date.now() / 60000), { cache: "no-store" });
      if (!r.ok) throw Error(r.status);
      text = await r.text();
      JSON.parse(text);
      S.offline = false;
      cachePut(text);
    } catch {
      S.offline = true;
      text = await cacheGet();
    }
    if (text) {
      const next = JSON.parse(text);
      const changed = JSON.stringify((next.editions || []).map((e) => e.id)) !== JSON.stringify(((S.file && S.file.editions) || []).map((e) => e.id));
      S.file = next;
      if (changed) S.lessons.clear();
    }
    compute();
    render();
    if (!silent && S.offline && S.file) toast("Нет интернета — показано сохранённое расписание");
  }
  let flipTimer = null;
  /* какая неделя нужна сейчас: эта; в воскресенье — следующая */
  const targetWeek = () => {
    const today = iso(now());
    const mon = Pack.mondayOf(today);
    return now().getDay() === 0 ? addDays(mon, 7) : mon;
  };
  /* последний учебный день недели: суббота, или воскресенье, если в нём есть пары */
  const lastDay = (w) => (w.dates.includes(addDays(w.week, 6)) ? addDays(w.week, 6) : addDays(w.week, 5));
  function compute() {
    const before = S.allWeeks.map((w) => w.cur.id).join();
    const v = Pack.view(S.file, now());
    const today = iso(now());
    S.allWeeks = v.weeks;
    /* прошедшие недели не показываем: старое расписание вместо нового только путает */
    S.weeks = v.weeks.filter((w) => lastDay(w) >= today);
    S.target = targetWeek();
    S.nextFlip = v.nextFlip;
    clearTimeout(flipTimer);
    if (v.nextFlip) {
      const ms = new Date(v.nextFlip) - now();
      if (ms > 0 && ms < 2147000000)
        flipTimer = setTimeout(() => {
          compute();
          render();
        }, ms + 500);
    }
    /* приложение открыто, а учебная часть опубликовала изменения */
    if (before && before !== S.allWeeks.map((w) => w.cur.id).join()) toast("Расписание изменилось");
    if (!S.weeks.length) return;
    if (!S.userPicked || !S.weeks[S.wi] || before !== S.weeks.map((w) => w.cur.id).join()) {
      if (!S.userPicked || !S.weeks[S.wi]) {
        /* неделя: та, где сегодня; иначе ближайшая будущая; иначе последняя */
        let wi = S.weeks.findIndex((w) => w.week <= today && today <= addDays(w.week, 6));
        if (wi < 0) wi = S.weeks.findIndex((w) => w.week > today);
        if (wi < 0) wi = S.weeks.length - 1;
        /* неделя закончилась (например, суббота вечером) — сразу показываем следующую, если она уже опубликована */
        if (S.weeks[wi + 1] && S.weeks[wi].week <= today) {
          const t = hm(now());
          const left = mine(lessonsOf(S.weeks[wi].cur)).some((l) => l.date > today || (l.date === today && l.end > t));
          if (!left) wi++;
        }
        S.wi = wi;
        S.day = defaultDay();
      }
    }
    if (!stripDays().includes(S.day)) S.day = defaultDay();
  }
  const week = () => S.weeks[S.wi];
  const stripDays = () => {
    const w = week();
    if (!w) return [];
    const ds = [0, 1, 2, 3, 4, 5].map((i) => addDays(w.week, i));
    const sun = addDays(w.week, 6);
    if (w.dates.includes(sun)) ds.push(sun);
    return ds;
  };
  const mine = (ls) => {
    const w = S.who;
    if (!w) return [];
    return ls.filter((l) => (w.type === "g" ? l.groups.includes(w.v) : w.type === "t" ? l.teacher === w.v : w.v === ALLR ? !!l.room : l.room === w.v));
  };
  function defaultDay() {
    const w = week();
    if (!w) return "";
    const ds = stripDays();
    const today = iso(now());
    const has = (d) => mine(lessonsOf(w.cur)).some((l) => l.date === d);
    if (ds.includes(today)) {
      /* вечером, когда пары закончились, удобнее сразу видеть завтра */
      const left = mine(lessonsOf(w.cur)).filter((l) => l.date === today && l.end > hm(now()));
      if (!left.length && now().getHours() >= 15) {
        const next = ds.find((d) => d > today && has(d));
        if (next) return next;
      }
      return today;
    }
    return ds.find((d) => d >= today && has(d)) || ds.find(has) || ds[0];
  }
  /* изменения между прошлым и нынешним изданием недели, только для выбранной группы/преподавателя */
  function changes(w) {
    if (!w || !w.prev || !S.who || allRooms()) return [];
    if (!mine(lessonsOf(w.prev)).length) return []; // у этой группы раньше на этой неделе ничего не было — это новое расписание, а не изменения
    const d = Pack.diff(lessonsOf(w.prev), lessonsOf(w.cur));
    const ids = new Set(mine(d.map((x) => x.l)).concat(mine(d.filter((x) => x.old).map((x) => x.old))));
    return d.filter((x) => ids.has(x.l) || (x.old && ids.has(x.old)));
  }

  /* ---------- отрисовка ---------- */
  const pairName = (p) => (p ? p + " пара" : "до первой пары");
  const where = (l) => (l.room ? "ауд. " + l.room + (l.bld ? " · корпус " + l.bld : "") : "кабинет не указан");
  const brief = (l) => [l.subject, S.who.type === "t" ? l.groups.join(", ") : l.teacher, l.room ? "ауд. " + l.room : ""].filter(Boolean).join(", ");
  function lessonHtml(l, mark, live) {
    const w = S.who;
    const meta = [];
    if (w.type !== "g") meta.push(l.groups.join(", "));
    if (w.type !== "t" && l.teacher) meta.push(l.teacher);
    const roomHtml = l.room && C.buildings && C.buildings[l.bld] ? `<button class="room-link" data-room="${esc(l.room)}" data-bld="${esc(l.bld)}">${esc(where(l))}</button>` : null;
    const gone = mark && mark.type === "removed";
    const tags = [];
    if (l.sub) tags.push(`<span class="tag sg">${l.sub} подгруппа</span>`);
    if (live) tags.push(`<span class="tag ${live.cls}">${esc(live.text)}</span>`);
    if (gone) tags.push('<span class="tag off">Пара снята</span>');
    else if (mark && mark.type === "new") tags.push('<span class="tag new">Новая пара</span>');
    else if (mark && mark.type === "changed") tags.push('<span class="tag ch">Изменено</span>');
    return `<div class="les${gone ? " gone" : ""}" style="--h:${HUE[l.bld] ?? 265}"><h3>${esc(l.subject)}</h3><p>${meta.map(esc).concat(w.type !== "r" ? [roomHtml || esc(where(l))] : []).join(" · ")}</p>${
      mark && mark.type === "changed" ? `<p class="was">Было: ${esc(brief(mark.old))}</p>` : ""
    }<div class="tags">${tags.join("")}</div></div>`;
  }
  /* «Сейчас и дальше»: что идёт сегодня и что следующее; обновляется раз в минуту вместе с экраном */
  function nowBar() {
    if (!S.who || allRooms()) return "";
    const today = iso(now());
    const w = S.weeks.find((x) => x.dates.includes(today));
    if (!w) return "";
    const t = hm(now());
    const by = new Map();
    for (const l of mine(lessonsOf(w.cur)).filter((l) => l.date === today && l.start && l.end).sort((a, b) => a.start.localeCompare(b.start))) {
      const k = l.start + "|" + l.end;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(l);
    }
    const slots = [...by.values()];
    const cur = slots.find((x) => x[0].start <= t && t < x[0].end);
    const next = slots.find((x) => x[0].start > t);
    if (!cur && !next) return "";
    const min = (a, b) => { const [h1, m1] = a.split(":").map(Number), [h2, m2] = b.split(":").map(Number); return h2 * 60 + m2 - (h1 * 60 + m1); };
    const left = (n) => (n >= 60 ? `${Math.floor(n / 60)} ч ${n % 60} мин` : `${n} мин`);
    const subj = (x) => esc(x.map((l) => l.subject).filter((v, i, a) => a.indexOf(v) === i).join(" / "));
    const rooms = (x) => esc(x.map((l) => l.room).filter((v, i, a) => v && a.indexOf(v) === i).map((r) => "ауд. " + r).join(", ") || "кабинет не указан");
    const name = (x) => (x[0].period ? x[0].period + " пара" : "до первой пары");
    let L;
    if (cur) {
      const total = min(cur[0].start, cur[0].end), done = min(cur[0].start, t);
      L = `<div class="nb-left"><div class="nb-lbl">Сейчас · ${name(cur)}</div><div class="nb-t">${subj(cur)}</div><div class="nb-m">${rooms(cur)} · до конца ${left(min(t, cur[0].end))}</div></div>`;
      L += `<div class="nb-bar"><i style="width:${Math.max(2, Math.min(100, Math.round((100 * done) / total)))}%"></i></div>`;
    } else {
      const first = slots.indexOf(next) === 0;
      L = `<div class="nb-left"><div class="nb-lbl">${first ? "Сегодня · первая пара" : "Перерыв"}</div><div class="nb-t">${subj(next)}</div><div class="nb-m">${rooms(next)} · через ${left(min(t, next[0].start))}</div></div>`;
    }
    const R = next ? `<div class="nb-right"><div class="nb-lbl nb-next">${cur ? "Дальше" : "Начало"}</div><div class="nb-t">${esc(next[0].start)}</div><div class="nb-m">${name(next)} · ${rooms(next)}</div></div>` : `<div class="nb-right"><div class="nb-lbl nb-next">Дальше</div><div class="nb-t">—</div><div class="nb-m">последняя пара</div></div>`;
    return `<section class="nowbar${cur ? "" : " idle"}" aria-label="Сейчас и дальше">${L.replace('<div class="nb-bar">', R + '<div class="nb-bar">')}${cur ? "" : R}</section>`;
  }
  /* «Где аудитория»: корпус, адрес и маршрут */
  function roomSheet(room, bld) {
    const bs = C.buildings || {};
    const b = bs[bld];
    if (!b) return;
    const q = encodeURIComponent(`${C.city || ""}, ${b.addr}`);
    openSheet(
      `<div class="sheet-head"><h2>Где аудитория</h2><button class="x-btn" id="sheet-x" aria-label="Закрыть">×</button></div><div class="rs-big">ауд. ${esc(room)}</div><p class="rs-addr">${esc(b.name)} · ${esc(b.addr)}</p><div class="rs-blds">${Object.entries(bs)
        .map(([k, x]) => `<div class="rs-b${k === String(bld) ? " on" : ""}"><b>${esc(x.name.replace("Корпус № ", "Корпус "))}</b>${esc(x.addr.replace("ул. ", ""))}<small>ауд. ${esc(k)}…</small></div>`)
        .join("")}</div><div class="actions"><a class="btn blue" href="https://yandex.ru/maps/?text=${q}" target="_blank" rel="noopener">Маршрут в Яндекс Картах</a><a class="btn" href="https://2gis.ru/search/${q}" target="_blank" rel="noopener">2ГИС</a></div><p class="hint">Корпус определяется по первой цифре номера аудитории.</p>`,
    );
    $("sheet-x").onclick = closeSheet;
  }
  $("app").addEventListener("click", (e) => {
    const b = e.target.closest(".room-link");
    if (b) roomSheet(b.dataset.room, b.dataset.bld);
  });
  /* ---------- кабинеты ---------- */
  /* пары этого дня по всему техникуму (номер → время) */
  function dayPairs(all, date) {
    const m = new Map();
    for (const l of all) if (l.date === date && l.period) if (!m.has(l.period) || (!m.get(l.period)[0] && l.start)) m.set(l.period, [l.start || "", l.end || ""]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }
  const roomSort = (a, b) => a.localeCompare(b, "ru", { numeric: true });
  /* кто в кабинете на паре: группы · преподаватель · предмет */
  const occText = (ls) =>
    ls
      .map((l) => [l.groups.join(", ") + (l.sub ? ` (${l.sub} подгр.)` : ""), l.teacher, l.subject].filter(Boolean).join(" · "))
      .filter((v, i, a) => a.indexOf(v) === i)
      .join("; ");
  const pairLive = (date, tm) => {
    if (iso(now()) !== date || !tm[0]) return null;
    const t = hm(now());
    return tm[0] <= t && t < tm[1] ? "now" : null;
  };
  /* один кабинет: каждая пара дня — занят (кем) или свободен */
  function roomDayHtml(date, w) {
    const all = lessonsOf(w.cur);
    const ps = dayPairs(all, date);
    const room = S.who.v;
    const ls = all.filter((l) => l.date === date && l.room === room);
    if (!ps.length) return '<div class="free"><b>Пар нет</b>В этот день занятий нет.</div>';
    const at = new Map();
    for (const l of ls) {
      const k = l.period || 0;
      if (!at.has(k)) at.set(k, []);
      at.get(k).push(l);
    }
    const busyP = ps.filter(([p]) => at.has(p)).map(([p]) => p);
    const freeP = ps.filter(([p]) => !at.has(p)).map(([p]) => p);
    const sum = !busyP.length
      ? '<div class="rsum ok"><b>Свободен весь день</b></div>'
      : !freeP.length
        ? `<div class="rsum busy"><b>Занят весь день</b> — все ${ps.length} ${ps.length < 5 ? "пары" : "пар"}</div>`
        : `<div class="rsum"><span class="rk busy">Занят: ${busyP.join(", ")} пара</span><span class="rk ok">Свободен: ${freeP.join(", ")} пара</span></div>`;
    const rows = ps
      .map(([p, tm]) => {
        const list = at.get(p);
        const live = pairLive(date, tm);
        const num = `<div class="num"><b>${p}</b><span>${esc(tm[0])}</span><span>${esc(tm[1])}</span></div>`;
        if (!list) return `<div class="row rfree${live ? " now" : ""}">${num}<div class="body"><b>Свободен</b>${live ? '<div class="tags"><span class="tag live">Сейчас</span></div>' : ""}</div></div>`;
        list.sort((a, b) => a.sub - b.sub);
        return `<article class="row${live ? " now" : ""}" aria-label="${p} пара">${num}<div class="body">${list
          .map((l, i) => lessonHtml(l, null, i === 0 && live ? { cls: "live", text: "Идёт сейчас · до " + tm[1] } : null))
          .join("")}</div></article>`;
      })
      .join("");
    return sum + rows;
  }
  /* шапка одного кабинета: номер, корпус, название; назад ко всем */
  function roomHead(w) {
    const l = lessonsOf(w.cur).find((x) => x.room === S.who.v);
    const b = l && C.buildings && C.buildings[l.bld];
    return `<div class="rhead"><button class="link" id="r-back">‹ Все кабинеты</button><div class="rh-main"><b>ауд. ${esc(S.who.v)}</b>${
      l && l.roomName ? `<span>${esc(l.roomName)}</span>` : ""
    }${b ? `<button class="room-link" data-room="${esc(S.who.v)}" data-bld="${esc(l.bld)}">${esc(b.name)} · ${esc(b.addr)}</button>` : ""}</div></div>`;
  }
  /* все кабинеты на день: таблица «кабинет × пара» или «кто свободен на N паре» */
  function roomsDayHtml(date, w) {
    const all = lessonsOf(w.cur);
    const ps = dayPairs(all, date);
    const info = new Map(); // кабинет → { bld, name }
    for (const l of all) if (l.room && !info.has(l.room)) info.set(l.room, { bld: l.bld || "", name: l.roomName || "" });
    const blds = [...new Set([...info.values()].map((x) => x.bld).filter(Boolean))].sort();
    if (S.rb && !blds.includes(S.rb)) S.rb = "";
    if (S.rp !== "all" && !ps.some(([p]) => p === S.rp)) S.rp = "all";
    const rooms = [...info.keys()].filter((r) => !S.rb || info.get(r).bld === S.rb).sort((a, b) => (info.get(a).bld || "9").localeCompare(info.get(b).bld || "9") || roomSort(a, b));
    const occ = new Map(); // кабинет → (пара → занятия)
    for (const l of all)
      if (l.date === date && l.room && l.period) {
        if (!occ.has(l.room)) occ.set(l.room, new Map());
        const m = occ.get(l.room);
        if (!m.has(l.period)) m.set(l.period, []);
        m.get(l.period).push(l);
      }
    const chip = (attr, v, on, text) => `<button class="rchip" ${attr}="${esc(String(v))}" aria-pressed="${on}">${text}</button>`;
    const bs = C.buildings || {};
    const ctrl =
      `<div class="rctl"><div class="rchips" role="group" aria-label="Пара">${chip("data-rp", "all", S.rp === "all", "Весь день")}${ps
        .map(([p, tm]) => chip("data-rp", p, S.rp === p, `${p} пара${pairLive(date, tm) ? " · сейчас" : ""}`))
        .join("")}</div>` +
      (blds.length > 1
        ? `<div class="rchips" role="group" aria-label="Корпус">${chip("data-rb", "", !S.rb, "Все корпуса")}${blds.map((b) => chip("data-rb", b, S.rb === b, "Корпус " + esc(b))).join("")}</div>`
        : "") +
      "</div>";
    if (!ps.length) return ctrl + '<div class="free"><b>Пар нет</b>В этот день занятий нет — все кабинеты свободны.</div>';
    const open = (r, cls, inner) => `<button class="r-open ${cls}" data-room="${esc(r)}" title="${esc(info.get(r).name || "")}">${inner}</button>`;
    if (S.rp !== "all") {
      const p = S.rp,
        tm = (ps.find((x) => x[0] === p) || [0, ["", ""]])[1];
      const free = rooms.filter((r) => !(occ.get(r) && occ.get(r).has(p)));
      const busy = rooms.filter((r) => occ.get(r) && occ.get(r).has(p));
      return (
        ctrl +
        `<div class="rsum"><b>${p} пара${tm[0] ? ` · ${esc(tm[0])}–${esc(tm[1])}` : ""}</b><span class="rk ok">Свободно: ${free.length}</span><span class="rk busy">Занято: ${busy.length}</span></div>` +
        `<h3 class="rh">Свободны</h3>${free.length ? `<div class="rfree-grid">${free.map((r) => open(r, "rf", esc(r))).join("")}</div>` : '<p class="hint">Свободных кабинетов на этой паре нет.</p>'}` +
        `<h3 class="rh">Заняты</h3>${
          busy.length ? `<div class="rbusy-list">${busy.map((r) => `<div class="rb-item">${open(r, "rb", esc(r))}<span>${esc(occText(occ.get(r).get(p)))}</span></div>`).join("")}</div>` : '<p class="hint">Все кабинеты свободны.</p>'
        }`
      );
    }
    const allFree = rooms.filter((r) => !occ.has(r)).length;
    const allBusy = rooms.filter((r) => occ.has(r) && ps.every(([p]) => occ.get(r).has(p))).length;
    let lastB = null;
    const body = rooms
      .map((r) => {
        const m = occ.get(r) || new Map();
        const st = !m.size ? '<small class="ok">свободен весь день</small>' : ps.every(([p]) => m.has(p)) ? '<small class="busy">занят весь день</small>' : "";
        const head =
          !S.rb && info.get(r).bld !== lastB
            ? ((lastB = info.get(r).bld), `<div class="rg-b">${esc(bs[lastB] ? bs[lastB].name + " · " + bs[lastB].addr : lastB ? "Корпус " + lastB : "Другие")}</div>`)
            : "";
        return (
          head +
          `<div class="rg-row">${open(r, "rg-name", `<b>${esc(r)}</b>${st}`)}${ps
            .map(([p, tm]) => {
              const x = m.get(p);
              const live = pairLive(date, tm) ? " now" : "";
              return x
                ? `<span class="rg-c busy${live}" title="${p} пара: ${esc(occText(x))}">${esc(x.map((l) => l.groups.join(", ")).filter((v, i, a) => a.indexOf(v) === i).join(", "))}</span>`
                : `<span class="rg-c free${live}" title="${p} пара: свободен"></span>`;
            })
            .join("")}</div>`
        );
      })
      .join("");
    return (
      ctrl +
      `<div class="rsum"><b>Кабинетов: ${rooms.length}</b><span class="rk ok">Свободны весь день: ${allFree}</span><span class="rk busy">Заняты весь день: ${allBusy}</span></div>` +
      `<div class="rgrid" style="--n:${ps.length}"><div class="rg-row rg-h"><span>Каб.</span>${ps
        .map(([p, tm]) => `<span class="rg-c${pairLive(date, tm) ? " now" : ""}"><b>${p}</b><small>${esc(tm[0])}</small></span>`)
        .join("")}</div>${body}</div><p class="hint">Зелёное — свободен, серое с номером группы — занят. Нажмите на кабинет, чтобы открыть его день. В списке — кабинеты из расписания этой недели.</p>`
    );
  }
  $("app").addEventListener("click", (e) => {
    const r = e.target.closest(".r-open");
    if (r) {
      S.who = { type: "r", v: r.dataset.room };
      LS.set("rasp-who", JSON.stringify(S.who));
      render();
      window.scrollTo(0, 0);
      return;
    }
    const b = e.target.closest("[data-rp],[data-rb]");
    if (b && allRooms()) {
      if (b.dataset.rp !== undefined) S.rp = b.dataset.rp === "all" ? "all" : Number(b.dataset.rp);
      else S.rb = b.dataset.rb;
      render();
    }
    if (e.target.closest("#r-back")) {
      S.who = { type: "r", v: ALLR };
      LS.set("rasp-who", JSON.stringify(S.who));
      render();
    }
  });
  function dayHtml(date, w, ch) {
    if (S.who.type === "r") return allRooms() ? roomsDayHtml(date, w) : roomDayHtml(date, w);
    const all = lessonsOf(w.cur);
    const ls = mine(all).filter((l) => l.date === date);
    const marks = new Map();
    for (const x of ch) if (x.l.date === date) marks.set(x.l, x);
    const gone = ch.filter((x) => x.type === "removed" && x.l.date === date).map((x) => x.l);
    const times = new Map();
    for (const l of all) if (l.date === date && l.start && !times.has(l.period || 0)) times.set(l.period || 0, [l.start, l.end]);
    const slots = new Map();
    for (const l of [...ls, ...gone]) {
      const k = l.period || 0;
      if (!slots.has(k)) slots.set(k, []);
      slots.get(k).push(l);
    }
    if (!slots.size) return `<div class="free"><b>Пар нет</b>${S.who.type === "g" ? "В этот день у группы занятий нет." : "В этот день занятий нет."}</div>`;
    /* окна между парами — только у группы */
    if (S.who.type === "g") {
      const nums = [...slots.keys()].filter((k) => k > 0 && slots.get(k).some((l) => !gone.includes(l)));
      for (let p = Math.min(...nums) + 1; p < Math.max(...nums); p++) if (!slots.has(p)) slots.set(p, null);
    }
    const today = iso(now()) === date;
    const t = hm(now());
    let soonUsed = false;
    const keys = [...slots.keys()].sort((a, b) => a - b);
    const shortNote = (w.cur.short || []).includes(date) ? '<div class="note short-day">⏱ <b>Сокращённый день</b> — пары по 1 часу.</div>' : "";
    return shortNote + keys
      .map((k) => {
        const list = slots.get(k);
        const tm = (list && list.find((l) => l.start) && [list.find((l) => l.start).start, list.find((l) => l.start).end]) || times.get(k) || ["", ""];
        const num = `<div class="num"><b>${k || "•"}</b><span>${esc(tm[0])}</span><span>${esc(tm[1])}</span></div>`;
        if (!list) return `<div class="row gap">${num}<div class="body">Окно</div></div>`;
        let live = null;
        const real = list.some((l) => !gone.includes(l));
        if (today && real && tm[0]) {
          if (tm[0] <= t && t < tm[1]) live = { cls: "live", text: "Идёт сейчас · до " + tm[1] };
          else if (t < tm[0] && !soonUsed) {
            const [h, m] = tm[0].split(":").map(Number);
            const [h2, m2] = t.split(":").map(Number);
            const min = h * 60 + m - (h2 * 60 + m2);
            if (min <= 90) live = { cls: "soon", text: min >= 60 ? "Через 1 ч " + (min - 60) + " мин" : "Через " + min + " мин" };
            soonUsed = true;
          }
        }
        list.sort((a, b) => a.sub - b.sub || a.subject.localeCompare(b.subject, "ru"));
        return `<article class="row${live && live.cls === "live" ? " now" : ""}" aria-label="${esc(pairName(k))}">${num}<div class="body">${list
          .map((l, i) => lessonHtml(l, marks.get(l) || (gone.includes(l) ? { type: "removed" } : null), i === 0 || gone.includes(l) ? (gone.includes(l) ? null : live) : null))
          .join("")}</div></article>`;
      })
      .join("");
  }
  const weekLabel = (w) => {
    const a = at(w.week),
      b = at(addDays(w.week, 5));
    return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MON[b.getMonth()]}` : `${a.getDate()} ${MON[a.getMonth()]} – ${b.getDate()} ${MON[b.getMonth()]}`;
  };
  const whenText = (isoTime) => {
    const d = new Date(isoTime);
    return `${DAY_S[d.getDay()].toLowerCase()} ${dm(iso(d))} в ${hm(d)}`;
  };
  let shownDay = ""; // какой день был на экране — для плавного сдвига при смене дня
  function render() {
    const app = $("app");
    $("who-btn").textContent = S.who ? (allRooms() ? "Кабинеты" : whoName(S.who)) : "Выбрать";
    $("who-btn").title = S.who ? TYPE[S.who.type] + ": " + S.who.v + " — нажмите, чтобы сменить" : "Выбрать группу";
    if (!S.file || !S.weeks.length) {
      /* актуального расписания нет: старое не показываем, пишем, что новое ещё не добавили */
      const wl = weekLabel({ week: S.target || targetWeek() });
      /* учебная часть уже загрузила расписание с публикацией по времени (например, в субботу в 18:00) */
      const soon = ((S.file && S.file.editions) || []).filter((e) => e.week === (S.target || targetWeek()) && e.visibleFrom > now().toISOString()).map((e) => e.visibleFrom).sort()[0];
      app.innerHTML = `<div class="empty waiting"><b>Расписание на ${esc(wl)} ${soon ? "появится " + esc(whenText(soon)) : "ещё не добавили"}</b>${
        S.offline
          ? "Нет интернета. Подключитесь — и расписание обновится."
          : (soon ? "Учебная часть уже загрузила его — в это время оно откроется здесь само." : "Учебная часть пока не опубликовала расписание на эту неделю. Как только его добавят, оно сразу появится здесь.") + `${
              Push.on() ? " Придёт уведомление «Новое расписание»." : Push.can() && S.who ? " Включите уведомления — телефон сообщит, когда расписание появится." : ""
            }`
      }${S.who ? "" : `<div class="foot-actions"><button class="btn blue" id="pick-now">Выбрать группу</button></div>`}</div>${foot()}`;
      if ($("pick-now")) $("pick-now").onclick = () => picker();
      bindFoot();
      return;
    }
    if (!S.who) {
      app.innerHTML = `<div class="empty"><b>Чьё расписание показать?</b>Выберите группу или преподавателя — приложение запомнит выбор.<div class="foot-actions"><button class="btn blue" id="pick-now">Выбрать</button></div></div>${foot()}`;
      $("pick-now").onclick = () => picker();
      bindFoot();
      return;
    }
    const w = week();
    const ch = changes(w);
    const days = stripDays();
    const today = iso(now());
    const my = mine(lessonsOf(w.cur));
    const seenKey = "rasp-seen:" + S.who.type + ":" + S.who.v;
    const fresh = S.who.type !== "r" && w.prev && LS.get(seenKey) !== w.cur.id && mine(lessonsOf(w.prev)).length > 0; // учебная часть изменила расписание, а этот человек ещё не видел
    const shortNew = w.prev ? Pack.shortAdded(w.prev, w.cur) : []; // учебная часть отметила сокращённые дни
    const showBanner = fresh && (ch.length || shortNew.length);
    const showQuiet = fresh && !ch.length && !shortNew.length;
    const line = (x) => {
      const head = `${DAY_S[at(x.l.date).getDay()]} ${dm(x.l.date)}, ${pairName(x.l.period)}${x.l.sub ? ", " + x.l.sub + " подгр." : ""}: `;
      if (x.type === "removed") return `${esc(head)}<b>пара снята</b> — <s>${esc(brief(x.l))}</s>`;
      if (x.type === "new") return `${esc(head)}<b>новая пара</b> — ${esc(brief(x.l))}`;
      return `${esc(head)}${esc(brief(x.l))} <s>было: ${esc(brief(x.old))}</s>`;
    };
    const unknown = !my.length;
    app.innerHTML =
      (S.offline ? '<div class="note">Нет интернета — показано сохранённое расписание.</div>' : "") +
      installNote() +
      pushNote() +
      (showBanner
        ? `<section class="banner" aria-label="Изменения в расписании"><h2>Изменения в расписании</h2><ul>${shortNew
            .map((d) => `<li><b>${DAY_S[at(d).getDay()]} ${dm(d)} — сокращённый день</b>: пары по 1 часу</li>`)
            .join("")}${ch
            .slice(0, 6)
            .map((x) => `<li>${line(x)}</li>`)
            .join("")}</ul>${ch.length > 6 ? `<p class="hint">…и ещё ${ch.length - 6}. Изменённые пары отмечены в расписании.</p>` : ""}<div class="row-actions"><button class="btn" id="seen">Понятно</button></div></section>`
        : showQuiet
          ? `<section class="banner quiet" aria-label="Расписание изменилось"><h2>Расписание изменилось</h2><p>${
              S.who.type === "g" ? "У группы " + esc(S.who.v) : S.who.type === "r" ? "В кабинете " + esc(S.who.v) : "У преподавателя " + esc(S.who.v)
            } на этой неделе ничего не поменялось.</p><div class="row-actions"><button class="btn" id="seen">Понятно</button></div></section>`
          : "") +
      nowBar() +
      `<div class="weekbar"><div class="weeknav">${
        S.weeks.length > 1 ? `<button class="nav-btn" id="wk-prev" aria-label="Прошлая неделя" ${S.wi === 0 ? "disabled" : ""}>‹</button>` : ""
      }<b>${esc(weekLabel(w))}</b>${
        S.weeks.length > 1 ? `<button class="nav-btn" id="wk-next" aria-label="Следующая неделя" ${S.wi === S.weeks.length - 1 ? "disabled" : ""}>›</button>` : ""
      }</div>${allRooms() ? "" : `<div class="seg" role="group" aria-label="Вид">${[
        ["day", "День"],
        ["week", "Неделя"],
      ]
        .map(([m, t]) => `<button data-mode="${m}" aria-pressed="${S.mode === m}">${t}</button>`)
        .join("")}</div>`}</div>` +
      (S.who.type === "r" && !allRooms() ? roomHead(w) : "") +
      `<nav class="days" aria-label="Дни недели">${days
        .map((d) => {
          const n = my.some((l) => l.date === d);
          const c = ch.some((x) => x.l.date === d) || shortNew.includes(d);
          return `<button class="day-btn${d === S.day && S.mode === "day" ? " on" : ""}${n ? "" : " none"}${d === today ? " today" : ""}${c ? " chg" : ""}" data-day="${d}" aria-pressed="${d === S.day && S.mode === "day"}" aria-label="${DAY[at(d).getDay()]}, ${dm(d)}${d === today ? ", сегодня" : ""}${c ? ", есть изменения" : ""}"><b>${DAY_S[at(d).getDay()]}</b><small>${dm(d)}</small></button>`;
        })
        .join("")}</nav>` +
      (S.wi === 0 && w.week > S.target && now().getDay() !== 0 ? `<div class="note">Расписание на ${esc(weekLabel({ week: S.target }))} ещё не добавили. Показана следующая неделя.</div>` : "") +
      (unknown ? `<div class="note">В расписании этой недели нет: ${esc(TYPE[S.who.type].toLowerCase())} «${esc(S.who.v)}». Проверьте выбор — нажмите на название вверху.</div>` : "") +
      `<div id="list">${
        S.mode === "day" || allRooms()
          ? dayTitle(S.day, today) + dayHtml(S.day, w, ch)
          : days
              .filter((d) => my.some((l) => l.date === d) || ch.some((x) => x.l.date === d))
              .map((d) => `<section class="week-day" id="d-${d}">${dayTitle(d, today)}${dayHtml(d, w, ch)}</section>`)
              .join("") || '<div class="free"><b>Пар нет</b>На этой неделе занятий нет.</div>'
      }</div>` +
      foot(w);
    if ($("seen"))
      $("seen").onclick = () => {
        LS.set(seenKey, w.cur.id);
        render();
      };
    if ($("wk-prev")) $("wk-prev").onclick = () => setWeek(S.wi - 1);
    if ($("wk-next")) $("wk-next").onclick = () => setWeek(S.wi + 1);
    app.querySelectorAll("[data-mode]").forEach(
      (b) =>
        (b.onclick = () => {
          S.mode = b.dataset.mode;
          LS.set("rasp-mode", S.mode);
          render();
        }),
    );
    app.querySelectorAll(".day-btn").forEach(
      (b) =>
        (b.onclick = () => {
          S.userPicked = true;
          S.day = b.dataset.day;
          if (S.mode === "week") {
            const el = $("d-" + S.day);
            if (el) return el.scrollIntoView({ behavior: "smooth", block: "start" });
            S.mode = "day";
          }
          render();
        }),
    );
    bindFoot();
    bindInstall();
    /* смена дня — лёгкий сдвиг влево/вправо */
    if (S.mode === "day" && shownDay && shownDay !== S.day && $("list")) $("list").classList.add(S.day > shownDay ? "slide-l" : "slide-r");
    shownDay = S.mode === "day" ? S.day : "";
  }
  const dayTitle = (d, today) =>
    `<div class="day-title"><h2>${d === today ? "Сегодня" : d === addDays(today, 1) ? "Завтра" : DAY[at(d).getDay()][0].toUpperCase() + DAY[at(d).getDay()].slice(1)}</h2><span>${
      d === today || d === addDays(today, 1) ? DAY[at(d).getDay()] + ", " : ""
    }${at(d).getDate()} ${MON[at(d).getMonth()]}</span></div>`;
  function setWeek(i) {
    if (i < 0 || i >= S.weeks.length) return;
    S.userPicked = true;
    S.wi = i;
    S.day = defaultDay();
    render();
  }
  function foot(w) {
    return `<footer class="foot">${w ? `<p>Расписание от ${esc(whenText(w.cur.publishedAt))}</p>` : ""}<div class="foot-actions"><button class="btn" id="refresh">Обновить</button>${
      S.who ? '<button class="btn" id="change-who">Сменить группу</button>' : ""
    }</div>${pushFoot()}<button class="link" id="help-link">Инструкция для iPhone и Android</button><br><button class="link" id="pd-link">Персональные данные</button><br>${
      C.contact ? `<p class="report">Нашли ошибку или проблему? <a href="${esc(reportLink())}">Напишите: ${esc(C.contact)}</a></p>` : ""
    }<button class="link" id="admin-link">Вход для учебной части</button></footer>`;
  }
  /* «Персональные данные»: что сайт хранит и где; ссылка на политику техникума */
  function privacySheet() {
    const pol = C.privacy || C.orgSite || "";
    const li = (b, t) => `<li><b>${b}</b> ${t}</li>`;
    openSheet(
      `<div class="sheet-head"><h2>Персональные данные</h2><button class="x-btn" id="sheet-x" aria-label="Закрыть">×</button></div><div class="pd">` +
        `<p>Сайт показывает расписание ${esc(C.org || "техникума")}. Регистрации нет, имена, телефоны и почта студентов не собираются.</p><ul>` +
        li("Расписание.", "Группы, предметы, кабинеты и преподаватели (фамилия и инициалы) — сведения о педагогическом составе техникум публикует по закону об образовании (ст. 29 273-ФЗ).") +
        li("На вашем телефоне.", "Выбранная группа, преподаватель или кабинет и настройки сайта хранятся только в браузере этого устройства. Стереть — очистить данные сайта в браузере.") +
        li("Счётчик заходов.", "Случайный номер устройства (без имени), тип устройства (iPhone, Android, компьютер) и открыт ли сайт со значка — чтобы считать посещаемость. Также используется Cloudflare Web Analytics, без cookie.") +
        li("Уведомления о заменах.", "Если включить, на сервер уведомлений сохраняется технический адрес браузера для уведомлений и выбранная группа или преподаватель. Уведомления доставляют службы Google и Apple. Выключить — внизу страницы «Выключить», тогда подписка удаляется.") +
        li("Письмо об ошибке.", "Открывает вашу почту; в письме — то, что вы напишете, группа и тип телефона.") +
        `</ul><p>Обработка персональных данных — в соответствии с Политикой обработки персональных данных техникума.</p>${
          pol ? `<div class="actions"><a class="btn blue" href="${esc(pol)}" target="_blank" rel="noopener">${C.privacy ? "Политика обработки персональных данных" : "Официальный сайт техникума"}</a></div>` : ""
        }${C.contact ? `<p class="hint">Вопросы по сайту расписания: <a href="mailto:${esc(C.contact)}">${esc(C.contact)}</a></p>` : ""}</div>`,
    );
    $("sheet-x").onclick = closeSheet;
  }
  /* письмо с ошибкой: тема и подсказка, что написать; группа и версия — чтобы было понятно, где искать */
  function reportLink() {
    const who = S.who ? `${TYPE[S.who.type]}: ${whoName(S.who)}` : "не выбрана";
    const dev = /iphone|ipad/i.test(navigator.userAgent) ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "компьютер";
    const body = `Что не так:\n\n\n---\n${who}\nТелефон: ${dev}${standalone() ? " (со значка)" : ""}\nВерсия сайта: ${C.v}`;
    return `mailto:${C.contact}?subject=${encodeURIComponent("Расписание КузТАГиС: ошибка")}&body=${encodeURIComponent(body)}`;
  }
  function bindFoot() {
    if ($("refresh"))
      $("refresh").onclick = async () => {
        $("refresh").disabled = true;
        await load(true);
        toast(S.offline ? "Нет интернета — показано сохранённое расписание" : "Расписание актуальное");
      };
    if ($("change-who")) $("change-who").onclick = () => picker();
    if ($("admin-link")) $("admin-link").onclick = () => admin();
    if ($("help-link")) $("help-link").onclick = () => help();
    if ($("pd-link")) $("pd-link").onclick = privacySheet;
    bindPush();
  }

  /* ---------- установка на экран ---------- */
  let installEvt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvt = e;
    if (S.who) render();
  });
  window.addEventListener("appinstalled", () => {
    installEvt = null;
    LS.set("rasp-install", "done");
    render();
  });
  const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function installNote() {
    if (standalone() || LS.get("rasp-install")) return "";
    if (installEvt) return '<div class="note install"><p><b>Установите приложение</b> — значок появится на экране телефона.</p><button class="btn blue" id="install">Установить</button><button class="x-btn" id="install-x" aria-label="Скрыть">×</button></div>';
    if (isIos()) return '<div class="note install"><p><b>Добавьте на экран «Домой»:</b> нажмите «Поделиться» внизу Safari, затем «На экран „Домой“».</p><button class="x-btn" id="install-x" aria-label="Скрыть">×</button></div>';
    return "";
  }
  function bindInstall() {
    if ($("install"))
      $("install").onclick = async () => {
        installEvt.prompt();
        await installEvt.userChoice.catch(() => {});
        installEvt = null;
        render();
      };
    if ($("install-x"))
      $("install-x").onclick = () => {
        LS.set("rasp-install", "hidden");
        render();
      };
  }

  /* ---------- лист снизу ---------- */
  let lastFocus = null;
  function openSheet(html) {
    lastFocus = document.activeElement;
    $("sheet").innerHTML = html;
    $("scrim").hidden = false;
    requestAnimationFrame(() => $("scrim").classList.add("open"));
    $("sheet").scrollTop = 0;
    $("sheet").focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
  }
  function closeSheet() {
    $("scrim").classList.remove("open");
    document.body.style.overflow = "";
    setTimeout(() => {
      if (!$("scrim").classList.contains("open")) $("scrim").hidden = true;
    }, 320);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  $("scrim").addEventListener("click", (e) => {
    if (e.target === $("scrim") && S.who) closeSheet();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("scrim").hidden && S.who) closeSheet();
  });

  /* выбор группы / преподавателя / кабинета */
  function picker(type) {
    type = type || (S.who && S.who.type) || "g";
    const all = S.allWeeks.flatMap((w) => lessonsOf(w.cur));
    const sortRu = (a, b) => a.localeCompare(b, "ru", { numeric: true });
    const lists = {
      g: [...new Set(all.flatMap((l) => l.groups))].sort(sortRu),
      t: [...new Set(all.map((l) => l.teacher).filter(Boolean))].sort(sortRu),
      r: [ALLR, ...[...new Set(all.map((l) => l.room).filter(Boolean))].sort(sortRu)],
    };
    const recent = LS.json("rasp-recent", []).filter((x) => lists[x.type] && lists[x.type].includes(x.v));
    const item = (t, v) =>
      `<button class="pick${S.who && S.who.type === t && S.who.v === v ? " on" : ""}${t === "r" && v === ALLR ? " pick-wide" : ""}" data-t="${t}" data-v="${esc(v)}">${
        t === "r" && v === ALLR ? "<b>Все кабинеты</b><small>где свободно и где занято на каждой паре</small>" : esc(v)
      }</button>`;
    openSheet(
      `<div class="sheet-head"><h2>Чьё расписание?</h2><button class="x-btn" id="sheet-x" aria-label="Закрыть">×</button></div><div class="seg" role="group">${Object.entries(TYPE)
        .map(([t, name]) => `<button data-type="${t}" aria-pressed="${t === type}">${name}</button>`)
        .join("")}</div><input class="inp" id="pick-q" type="search" inputmode="search" autocomplete="off" placeholder="${
        type === "g" ? "Поиск: 23-БС" : type === "r" ? "Поиск: 3220" : "Поиск по фамилии"
      }" aria-label="Поиск">${
        recent.length ? `<p class="sub-h">Недавние</p><div class="pick-grid" id="pick-recent">${recent.map((x) => item(x.type, x.v)).join("")}</div><p class="sub-h">Все</p>` : ""
      }<div class="${type === "t" ? "pick-list" : "pick-grid"}" id="pick-all">${lists[type].map((v) => item(type, v)).join("")}</div><p class="hint" id="pick-none" hidden>Ничего не найдено.</p>`,
    );
    if ($("sheet-x"))
      $("sheet-x").onclick = () => {
        if (!S.who) LS.set("rasp-skip-pick", "1"); // закрыли без выбора — больше не открывать само
        closeSheet();
      };
    $("sheet").querySelectorAll("[data-type]").forEach((b) => (b.onclick = () => picker(b.dataset.type)));
    const norm = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/[\s.\-]+/g, "");
    $("pick-q").oninput = () => {
      const q = norm($("pick-q").value);
      let n = 0;
      $("pick-all").querySelectorAll(".pick").forEach((b) => {
        const ok = !q || norm(b.textContent).includes(q);
        b.hidden = !ok;
        n += ok;
      });
      $("pick-none").hidden = n > 0;
    };
    $("sheet").querySelectorAll(".pick").forEach(
      (b) =>
        (b.onclick = () => {
          S.who = { type: b.dataset.t, v: b.dataset.v };
          LS.set("rasp-who", JSON.stringify(S.who));
          LS.set("rasp-recent", JSON.stringify([S.who, ...LS.json("rasp-recent", []).filter((x) => !(x.type === S.who.type && x.v === S.who.v))].slice(0, 4)));
          S.userPicked = false;
          if (Push.on() && S.who.type !== "r") Push.sync();
          compute();
          closeSheet();
          render();
          window.scrollTo(0, 0);
        }),
    );
  }

  /* ---------- инструкция: при первом заходе и по кнопке «?» ---------- */
  const ICON = {
    share: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plus: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    dots: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/></svg>',
  };
  const HELP = {
    ios: {
      name: "iPhone",
      steps: [
        ["Откройте сайт в Safari", "Лучше именно в Safari — из него проще всего добавить расписание на экран «Домой»."],
        [`Нажмите «Поделиться» ${ICON.share}`, "Кнопка внизу экрана. Если её не видно, сначала нажмите «•••» справа от адресной строки."],
        [`Выберите «На экран „Домой“» ${ICON.plus}`, "Пункт может быть ниже — пролистайте список. Затем нажмите «Добавить» вверху справа."],
        ["Откройте «Расписание» со значка", "Значок появится на экране телефона. Дальше открывайте расписание только с него — так работают уведомления."],
        ["Выберите группу", "Или преподавателя. Приложение запомнит выбор, сменить можно кнопкой вверху."],
        ["Включите уведомления", "Нажмите «Уведомления о заменах» и затем «Разрешить»."],
        ["Проверьте", "Внизу нажмите «Проверить» и сверните приложение — через 15 секунд придёт пробное уведомление."],
      ],
      fix: "Настройки → Уведомления → «Расписание»: включите «Допуск уведомлений», «Заблокированный экран», «Центр уведомлений» и «Баннеры». Выключите «Не беспокоить» (Фокусирование). Нужна iOS 16.4 или новее.",
    },
    android: {
      name: "Android",
      steps: [
        ["Откройте сайт в Chrome", "В других браузерах уведомления тоже могут работать, но проверено в Chrome."],
        ["Установите приложение", `Нажмите «Установить» в синей плашке. Если её нет — меню ${ICON.dots} вверху справа → «Добавить на гл. экран» или «Установить приложение».`],
        ["Откройте «Расписание» со значка", "Значок появится на экране телефона, приложение откроется без адресной строки."],
        ["Выберите группу", "Или преподавателя. Приложение запомнит выбор, сменить можно кнопкой вверху."],
        ["Включите уведомления", "Нажмите «Уведомления о заменах» и затем «Разрешить»."],
        ["Проверьте", "Внизу нажмите «Проверить» и сверните приложение — через 15 секунд придёт пробное уведомление."],
      ],
      fix: "Настройки → Приложения → Chrome → Уведомления — включить. Там же «Батарея» → «Без ограничений» (на Xiaomi ещё «Автозапуск»), иначе телефон усыпляет Chrome и уведомления приходят только при открытии.",
    },
    use: {
      name: "Просмотр",
      steps: [
        ["День или неделя", "Переключатель над днями. Дни листаются пальцем влево-вправо."],
        ["Свободные кабинеты", "Нажмите на название вверху → «Кабинет» → «Все кабинеты»: таблица на день — зелёное свободно, серое занято (с номером группы). Можно выбрать одну пару или корпус и открыть любой кабинет."],
        ["Изменения в расписании", "Когда изменения вступят в силу, сверху появится жёлтая плашка, а изменённые пары отмечены «изменено», «новая» или «снята»."],
        ["Когда меняется расписание", "Срочные изменения видно сразу, и сразу приходит уведомление. Обычные изменения появляются вечером в 18:00 вместе с уведомлением."],
        ["Сокращённый день", "Перед праздником учебная часть может отметить сокращённый день: над парами будет «⏱ Сокращённый день», пары по 1 часу, как в субботу."],
        ["Новая неделя", "Прошлое расписание не показывается. Если на новую неделю расписание ещё не добавили, приложение так и напишет — и обновится само, когда его опубликуют."],
        ["Без интернета", "Показывается последнее сохранённое расписание. Обновится само, когда появится интернет."],
      ],
      fix: "",
    },
  };
  function help(tab) {
    tab = tab || (isIos() ? "ios" : "android");
    const h = HELP[tab],
      inst = standalone();
    const first = !LS.get("rasp-help");
    openSheet(
      `<div class="sheet-head"><h2>Как пользоваться</h2><button class="x-btn" id="sheet-x" aria-label="Закрыть">×</button></div><div class="seg" role="group" aria-label="Телефон">${Object.entries(HELP)
        .map(([k, x]) => `<button data-help="${k}" aria-pressed="${k === tab}">${x.name}</button>`)
        .join("")}</div>${
        inst && tab !== "use" ? '<div class="card ok"><p>✓ Приложение уже на экране телефона — осталось выбрать группу и включить уведомления.</p></div>' : ""
      }<ol class="steps">${h.steps
        .map(([t, d], i) => `<li class="${inst && tab !== "use" && i < (tab === "ios" ? 4 : 3) ? "done" : ""}"><span class="step-n">${i + 1}</span><div><b>${t}</b><p>${d}</p></div></li>`)
        .join("")}</ol>${
        h.fix ? `<details class="card"><summary>Уведомления не приходят?</summary><p>${h.fix}</p></details>` : ""
      }<div class="actions"><button class="btn blue" id="help-ok">${S.who ? "Понятно" : "Понятно — выбрать группу"}</button><a class="btn" href="instrukciya.docx" download="Инструкция для студентов - Расписание КузТАГиС.docx">📄 Инструкция в Word</a></div>`,
    );
    $("sheet").querySelectorAll("[data-help]").forEach((b) => (b.onclick = () => help(b.dataset.help)));
    const done = () => {
      LS.set("rasp-help", "seen");
      closeSheet();
      if (!S.who && S.allWeeks.length) setTimeout(() => picker(), 340);
    };
    $("help-ok").onclick = done;
    /* крестик — просто закрыть (например, учебной части на компьютере), группу можно выбрать потом кнопкой «Выбрать» */
    $("sheet-x").onclick = () => {
      LS.set("rasp-help", "seen");
      if (!S.who) LS.set("rasp-skip-pick", "1");
      closeSheet();
    };
    if (first) LS.set("rasp-help", "seen");
  }

  /* ---------- уведомления о заменах (Web Push, сервер — папка push/) ---------- */
  const Push = {
    can: () => !!(C.push && C.pushKey && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && window.isSecureContext),
    state: () => LS.json("rasp-push", null),
    on: () => Push.can() && !!Push.state() && Notification.permission === "granted",
    key: () => {
      const s = C.pushKey.replace(/-/g, "+").replace(/_/g, "/");
      return Uint8Array.from(atob(s + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
    },
    async send(path, body) {
      let r = null;
      try {
        r = await fetch(C.push + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      } catch {}
      /* сервер упал (у Cloudflare без нужных заголовков — iPhone пишет «Load failed») или нет сети */
      if (!r || r.status >= 500) throw Error(navigator.onLine === false ? "нет интернета" : "сервер уведомлений сейчас недоступен. Попробуйте позже");
      if (!r.ok) throw Error("сервер уведомлений ответил " + r.status);
    },
    async sub() {
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, bad) => setTimeout(() => bad(Error("приложение ещё загружается, попробуйте через минуту")), 10000))]);
      const old = await reg.pushManager.getSubscription();
      if (old) return old;
      const opt = { userVisibleOnly: true, applicationServerKey: Push.key() };
      try {
        return await reg.pushManager.subscribe(opt);
      } catch (e) {
        /* «Registration failed - push service error»: служба уведомлений браузера (у Android — Google) не ответила; бывает разово — пробуем ещё раз */
        if (e && e.name === "NotAllowedError") throw e;
        await new Promise((ok) => setTimeout(ok, 1500));
        const again = await reg.pushManager.getSubscription();
        if (again) await again.unsubscribe().catch(() => {});
        return await reg.pushManager.subscribe(opt);
      }
    },
    /* понятное объяснение, почему не включились, по телефону и браузеру */
    why(e) {
      const ua = navigator.userAgent, m = String((e && e.message) || e || "");
      const br = Push.browser();
      if (/push service|Registration failed|AbortError/i.test(m + " " + (e && e.name))) {
        if (/huawei|honor|hmscore/i.test(ua) && br !== "Chrome") return "На телефонах Huawei и Honor без сервисов Google уведомления от сайтов не работают. Расписание при этом работает — просто заходите проверять.";
        if (br !== "Chrome" && /android/i.test(ua)) return `В браузере «${br}» уведомления от сайтов не работают. Откройте этот сайт в Google Chrome и включите уведомления там.`;
        if (/android/i.test(ua)) return "Chrome не смог подключиться к службе уведомлений Google. Проверьте интернет (и выключите VPN, если он есть), что на телефоне работают сервисы Google Play, и попробуйте ещё раз через минуту.";
        return "Браузер не смог подключиться к своей службе уведомлений. Попробуйте ещё раз через минуту или откройте сайт в другом браузере.";
      }
      return m;
    },
    browser() {
      const ua = navigator.userAgent;
      return /YaBrowser|YaApp/i.test(ua) ? "Яндекс Браузер" : /SamsungBrowser/i.test(ua) ? "Samsung Internet" : /HuaweiBrowser/i.test(ua) ? "Huawei Browser" : /MiuiBrowser|XiaoMi/i.test(ua) ? "браузер Xiaomi" : /OPR\/|Opera/i.test(ua) ? "Opera" : /EdgA|Edg\//i.test(ua) ? "Edge" : /Firefox|FxiOS/i.test(ua) ? "Firefox" : /CriOS|Chrome/i.test(ua) ? "Chrome" : /Safari/i.test(ua) ? "Safari" : "другой браузер";
    },
    async enable() {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          toast(perm === "denied" ? "Уведомления запрещены — как включить, написано внизу страницы" : "Уведомления не включены");
          if (perm === "denied") hit("pusherr", Push.browser() + " · запрещены (denied)");
          return render();
        }
        const sub = await Push.sub();
        await Push.send("/sub", { sub: sub.toJSON(), who: S.who });
        LS.set("rasp-push", JSON.stringify({ who: S.who, at: Date.now() }));
        LS.set("rasp-push-fail", null);
        toast("Уведомления включены: " + S.who.v);
      } catch (e) {
        const msg = Push.why(e);
        LS.set("rasp-push-fail", JSON.stringify({ msg, at: Date.now() }));
        toast("Уведомления не включились — почему, написано внизу страницы");
        hit("pusherr", Push.browser() + (/huawei|honor/i.test(navigator.userAgent) ? " · Huawei/Honor" : "") + " · " + String((e && e.message) || e).slice(0, 60));
      }
      render();
    },
    async disable() {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await Push.send("/unsub", { endpoint: sub.endpoint }).catch(() => {});
          await sub.unsubscribe();
        }
      } catch {}
      LS.set("rasp-push", null);
      toast("Уведомления выключены");
      render();
    },
    /* при смене группы и раз в 3 дня — напомнить серверу о подписке */
    async sync() {
      try {
        const sub = await Push.sub();
        await Push.send("/sub", { sub: sub.toJSON(), who: S.who });
        LS.set("rasp-push", JSON.stringify({ who: S.who, at: Date.now() }));
      } catch {}
    },
  };
  function pushFoot() {
    if (!S.who || S.who.type === "r") return "";
    if (isIos() && !standalone()) return '<p class="push-line">Уведомления о заменах на iPhone: добавьте сайт на экран «Домой» и откройте оттуда.</p>';
    if (!Push.can()) return "";
    if (Notification.permission === "denied") return deniedHelp();
    const fail = !Push.on() && LS.json("rasp-push-fail", null);
    if (fail) return `<p class="push-line push-fail">Уведомления о заменах не включились. ${esc(fail.msg)} <button class="link" id="push-on">Попробовать ещё раз</button></p>`;
    if (Push.on()) return `<p class="push-line">Уведомления о заменах включены: ${esc(S.who.v)}. <button class="link" id="push-test">Проверить</button> · <button class="link" id="push-off">Выключить</button></p>`;
    return '<div class="foot-actions"><button class="btn blue" id="push-on">Уведомления о заменах</button></div>';
  }
  /* уведомления запрещены: пошагово, что делать, — для своего браузера */
  function deniedHelp() {
    const br = Push.browser(), android = /android/i.test(navigator.userAgent);
    const url = location.origin + location.pathname;
    const chromeLink = `intent://${url.replace(/^https?:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent("https://play.google.com/store/apps/details?id=com.android.chrome")};end`;
    let steps;
    if (android && br !== "Chrome")
      steps = `<p>В браузере «${esc(br)}» на телефоне уведомления от сайтов часто не работают, даже если в его настройках всё включено. Проще всего — открыть сайт в <b>Google Chrome</b> и нажать там «Уведомления о заменах».</p><div class="actions"><a class="btn blue" href="${esc(chromeLink)}">Открыть в Chrome</a><button class="btn" id="push-copy">Скопировать адрес сайта</button></div>`;
    else if (android)
      steps = `<ol><li>Настройки телефона → Приложения → <b>Chrome</b> → Уведомления → <b>включить</b>.</li><li>В Chrome нажмите значок слева от адреса сайта → <b>Разрешения</b> (или «Настройки сайта») → Уведомления → <b>Разрешить</b>.</li><li>Обновите страницу и нажмите «Уведомления о заменах».</li></ol>`;
    else steps = `<ol><li>Нажмите значок слева от адреса сайта (замочек или настройки).</li><li>Уведомления → <b>Разрешить</b>.</li><li>Обновите страницу и нажмите «Уведомления о заменах».</li></ol>`;
    return `<div class="push-line push-fail push-denied"><p><b>Уведомления о заменах запрещены для этого сайта.</b></p>${steps}<p><button class="link" id="push-reload">Я разрешил(а) — обновить страницу</button></p></div>`;
  }
  function pushNote() {
    if (!S.who || S.who.type === "r" || !Push.can() || Push.on() || Notification.permission === "denied" || LS.get("rasp-push-hint") || LS.get("rasp-push-fail")) return "";
    if (isIos() && !standalone()) return "";
    return `<div class="note install push-note"><p><b>Уведомления о заменах</b> — телефон сообщит, если у ${S.who.type === "g" ? "группы " : ""}${esc(S.who.v)} поменяются пары.</p><button class="btn blue" id="push-on2">Включить</button><button class="x-btn" id="push-x" aria-label="Скрыть">×</button></div>`;
  }
  function bindPush() {
    for (const id of ["push-on", "push-on2"])
      if ($(id))
        $(id).onclick = () => {
          $(id).disabled = true;
          Push.enable();
        };
    if ($("push-off")) $("push-off").onclick = () => Push.disable();
    if ($("push-reload")) $("push-reload").onclick = () => location.reload();
    if ($("push-copy"))
      $("push-copy").onclick = async () => {
        const url = location.origin + location.pathname;
        try {
          await navigator.clipboard.writeText(url);
          toast("Адрес скопирован — вставьте его в адресную строку Chrome");
        } catch {
          toast("Адрес сайта: " + url);
        }
      };
    if ($("push-test"))
      $("push-test").onclick = async () => {
        try {
          const sub = await Push.sub();
          const r = await fetch(C.push + "/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
          if (r.status === 404) {
            await Push.sync();
            return toast("Подписка обновлена — нажмите «Проверить» ещё раз");
          }
          toast(r.ok ? "Пробное уведомление придёт через 15 секунд. Сверните приложение и выключите экран — оно должно появиться как обычное уведомление" : r.status === 429 ? "Проверять можно раз в минуту" : "Сервер уведомлений ответил " + r.status);
        } catch (e) {
          toast("Не получилось: " + (e.message || e));
        }
      };
    if ($("push-x"))
      $("push-x").onclick = () => {
        LS.set("rasp-push-hint", "hidden");
        render();
      };
  }
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data === "rasp-reload") load(true);
    });

  /* вход учебной части: код подгружается только по нажатию */
  let adminLoading = null;
  const script = (src) =>
    new Promise((ok, bad) => {
      const s = document.createElement("script");
      s.src = src + "?v=" + (C.v || "");
      s.onload = ok;
      s.onerror = () => bad(Error("Не удалось загрузить " + src));
      document.head.append(s);
    });
  async function admin() {
    openSheet('<div class="sheet-head"><h2>Учебная часть</h2><button class="x-btn" id="sheet-x" aria-label="Закрыть">×</button></div><p class="hint">Загружаю…</p>');
    $("sheet-x").onclick = closeSheet;
    try {
      if (!window.Admin) {
        adminLoading =
          adminLoading ||
          (async () => {
            for (const f of ["vendor/xlsx.full.min.js", "vendor/exceljs.min.js", "lib/xlsx-compat.js", "lib/rooms.js", "lib/model.js", "lib/reader.js", "js/admin.js"]) await script(f);
          })();
        await adminLoading;
      }
      window.Admin.open({ $, esc, LS, openSheet, closeSheet, toast, reload: () => load(true), state: S, whenText, weekLabel, dm, DAY_S, at, now });
    } catch (e) {
      adminLoading = null;
      $("sheet").querySelector(".hint").textContent = "Не получилось открыть: " + e.message + ". Проверьте интернет и попробуйте ещё раз.";
    }
  }

  /* ---------- мелочи ---------- */
  let toastTimer = null;
  function toast(text) {
    const t = $("toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 3800);
  }
  $("who-btn").onclick = () => (S.allWeeks.length ? picker() : toast("Расписание ещё не опубликовано"));
  $("theme-btn").onclick = () => {
    const dark = document.documentElement.dataset.theme !== "dark";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    LS.set("rasp-theme", dark ? "dark" : "light");
    themeColor();
  };
  const themeColor = () => document.querySelector('meta[name="theme-color"]').setAttribute("content", document.documentElement.dataset.theme === "dark" ? "#161618" : "#ffffff");
  themeColor();
  /* пока человек сам не переключал тему кнопкой — следуем за телефоном, даже если режим поменялся при открытом сайте */
  if (window.matchMedia) {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const follow = () => {
      if (LS.get("rasp-theme")) return;
      document.documentElement.dataset.theme = mq.matches ? "dark" : "light";
      themeColor();
    };
    mq.addEventListener ? mq.addEventListener("change", follow) : mq.addListener && mq.addListener(follow);
  }
  /* листание дней пальцем */
  let tx = 0,
    ty = 0;
  $("app").addEventListener("touchstart", (e) => {
    tx = e.touches[0].clientX;
    ty = e.touches[0].clientY;
  }, { passive: true });
  $("app").addEventListener("touchend", (e) => {
    if (S.mode !== "day" || !e.target.closest("#list")) return;
    const dx = e.changedTouches[0].clientX - tx,
      dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
    const ds = stripDays();
    const i = ds.indexOf(S.day) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < ds.length) {
      S.userPicked = true;
      S.day = ds[i];
      render();
    }
  }, { passive: true });
  /* само обновляется: при открытии, при возврате в приложение и раз в 5 минут */
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      S.userPicked = false;
      load(true);
    }
  });
  setInterval(() => document.visibilityState === "visible" && load(true), 5 * 60 * 1000);
  /* раз в минуту: отметка «идёт сейчас», а в полночь — смена актуальной недели */
  setInterval(() => {
    if (document.visibilityState !== "visible" || !$("scrim").hidden) return;
    compute();
    render();
  }, 60 * 1000);
  /* посещаемость: «зашёл на сайт» (без имени и группы — только случайный номер устройства, платформа и «со значка») */
  let hitAt = 0;
  function hit(ev, info) {
    if (!C.push || (!ev && Date.now() - hitAt < 30 * 60e3) || (/^(localhost|127\.)/.test(location.hostname) && !window.__HIT)) return;
    if (!ev) hitAt = Date.now();
    let id = LS.get("rasp-vid");
    if (!id) LS.set("rasp-vid", (id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4)));
    const ua = navigator.userAgent;
    const p = /android/i.test(ua) ? "android" : isIos() ? "ios" : /windows|macintosh|linux|cros/i.test(ua) ? "pc" : "other";
    const body = JSON.stringify(ev ? { id, p, app: standalone(), ev, info } : { id, p, app: standalone() });
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon(C.push + "/hit", body))) fetch(C.push + "/hit", { method: "POST", body, keepalive: true, mode: "no-cors" }).catch(() => {});
    } catch {}
  }
  hit();
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && (hit(), checkVer()));
  /* вышла новая версия сайта: открытая страница перезагружается сама (если не открыто окно), иначе — подсказка */
  let verAt = Date.now(), verTold = false;
  async function checkVer() {
    if (Date.now() - verAt < 5 * 60e3 || !C.v || C.v === "DEV") return;
    verAt = Date.now();
    try {
      const t = await (await fetch("js/config.js?x=" + Date.now(), { cache: "no-store" })).text();
      const v = (t.match(/v:\s*"(\d+)"/) || [])[1];
      if (!v || v === C.v) return;
      if ($("scrim").hidden) location.reload();
      else if (!verTold) (verTold = true), toast("Сайт обновился — перезагрузите страницу, чтобы увидеть новое");
    } catch {}
  }
  setInterval(() => document.visibilityState === "visible" && checkVer(), 10 * 60e3);
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
  window.Rasp = { load, render, picker, admin, toast, help };
  Promise.all([load(true), window.raspSplash]).then(() => {
    const ps = Push.state();
    if (Push.on() && S.who && (Date.now() - ps.at > 3 * 86400e3 || JSON.stringify(ps.who) !== JSON.stringify(S.who))) Push.sync();
    if (location.hash === "#admin") admin();
    else if (location.hash === "#help" || !LS.get("rasp-help")) help();
    else if (S.allWeeks.length && !S.who && !LS.get("rasp-skip-pick")) picker();
  });
})();
