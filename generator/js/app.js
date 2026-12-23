/* Генератор расписания: тот же вид, что у сайта расписания для студентов. Данные зашифрованы, ключ - в ссылке после #. */
(() => {
  const $ = (i) => document.getElementById(i), V = "?v=2";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const LS = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } }, json(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } } };
  const DAY = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"], MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const HUE = { 1: 211, 2: 145, 3: 28 }, TYPE = { g: "Группа", t: "Преподаватель", r: "Кабинет" };
  const BELL = { mon: ["09:10 10:40", "10:55 12:25", "12:55 14:25", "14:40 16:10", "16:20 17:50", "18:00 19:30"], wk: ["08:30 10:00", "10:15 11:45", "12:15 13:45", "14:00 15:30", "15:40 17:10", "17:20 18:50"], sat: ["08:30 09:30", "09:40 10:40", "10:50 11:50", "12:00 13:00", "13:10 14:10"] };
  /* понедельник без «Разговоров о важном» идёт по времени обычного дня; пара 0 - сами «Разговоры» */
  const bell = (d, p) => { const b = S.ed.bells || BELL, talk = wset().talk !== false; if (!p) return talk ? ["08:30", b.mon[0].split(" ")[0] > "09:00" ? "09:00" : b.mon[0].split(" ")[0]] : null; const v = b[d === 0 && talk ? "mon" : d === 5 ? "sat" : "wk"][p - 1]; return v ? v.split(" ") : null; };
  const addD = (s, n) => Gen.iso(Gen.utc(s) + n * 864e5), num = (s) => +s.slice(8), mon = (s) => MON[+s.slice(5, 7) - 1];
  const weekLabel = (w) => { const e = addD(w, 5); return mon(w) === mon(e) ? `${num(w)}–${num(e)} ${mon(e)}` : `${num(w)} ${mon(w)} – ${num(e)} ${mon(e)}`; };
  const pl = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);
  let B0, B, U, worker = null;
  const S = { week: "", day: 0, mode: LS.get("gen-mode") === "week" ? "week" : "day", who: LS.json("gen-who", null), set: LS.json("gen-set", {}), ed: { grafik: {}, assign: {}, add: [], ...LS.json("gen-edit", {}) }, w: null, undo: [], prog: 0 };

  /* ---------- окно снизу, как на сайте расписания ---------- */
  let back = null;
  function openSheet(html) { if ($("scrim").hidden) back = document.activeElement; $("sheet").innerHTML = html; $("scrim").hidden = false; requestAnimationFrame(() => $("scrim").classList.add("open")); document.body.style.overflow = "hidden"; $("sheet").scrollTop = 0; $("sheet").focus(); const x = $("sheet-x"); if (x) x.onclick = closeSheet; }
  function closeSheet() { $("scrim").classList.remove("open"); document.body.style.overflow = ""; setTimeout(() => { if (!$("scrim").classList.contains("open")) { $("scrim").hidden = true; if (back && back.isConnected) back.focus(); } }, 300); }
  $("scrim").onclick = (e) => { if (e.target === $("scrim")) closeSheet(); }; // не возвращать false: иначе гаснут клики по галочкам
  addEventListener("keydown", (e) => { if ($("scrim").hidden) return; if (e.key === "Escape") closeSheet(); if (e.key === "Tab") { const f = [...$("sheet").querySelectorAll("button:not(:disabled),input,a")]; if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === $("sheet"))) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } });
  const head = (t) => `<div class="sheet-head"><h2>${esc(t)}</h2><button class="x-btn" id="sheet-x" aria-label="Закрыть">×</button></div>`;
  let tt; const toast = (t) => { $("toast").textContent = t; $("toast").hidden = false; clearTimeout(tt); tt = setTimeout(() => ($("toast").hidden = true), 4000); };
  $("theme-btn").onclick = () => { const h = document.documentElement, d = h.dataset.theme === "dark" ? "light" : "dark"; h.dataset.theme = d; LS.set("rasp-theme", d); };

  /* ---------- данные ---------- */
  async function start() {
    const code = location.hash.slice(1) || LS.get("gen-code") || "";
    try {
      const raw = Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const K = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
      const r = await fetch("base.bin?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) throw Object.assign(Error(), { net: 1 });
      const u = new Uint8Array(await r.arrayBuffer()), z = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, K, u.subarray(12));
      B0 = JSON.parse(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
      B = Gen.apply(B0, S.ed);
    } catch (e) {
      $("app").innerHTML = e.net || e instanceof TypeError ? '<div class="empty"><b>Данные не загрузились</b>Проверьте интернет и обновите страницу.</div>' : '<div class="empty"><b>Нужна полная ссылка</b>Генератор открывается только по ссылке с ключом. Попросите прислать её ещё раз и откройте целиком.</div>';
      $("who-btn").hidden = $("set-btn").hidden = true; return;
    }
    LS.set("gen-code", code); if (location.hash) history.replaceState(null, "", location.pathname);
    const t = new Date(), today = Gen.iso(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())), dow = (new Date(Gen.utc(today)).getUTCDay() + 6) % 7;
    let w = addD(today, 7 - dow); for (let i = 0; i < 6 && !studies(w); i++) w = addD(w, 7);
    setWeek(LS.get("gen-week") >= addD(today, -dow) ? LS.get("gen-week") : w);
  }
  const studies = (w) => Object.values(Gen.demand(B, w).status).some((s) => /теория|практика/.test(s));
  const wset = () => (S.set[S.week] ??= { absent: {}, holidays: [] });
  const saveEd = () => { B = Gen.apply(B0, S.ed); if (!LS.set("gen-edit", JSON.stringify(S.ed))) toast("В браузере нет места, настройка не сохранилась"); };
  const save = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
  const saveSet = () => LS.set("gen-set", JSON.stringify(S.set));
  function setWeek(w) {
    if (worker) return toast("Дождитесь, пока расписание составится");
    S.week = w; LS.set("gen-week", w); S.undo = []; S.w = LS.json("gen-w:" + w, null); if (S.w && !S.who) S.who = { type: "g", v: S.w.lessons.length ? S.w.lessons[0].group : "" }; S.day = 0; render();
  }
  function saveW() {
    if (LS.set("gen-w:" + S.week, JSON.stringify(S.w))) return;
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k.startsWith("gen-w:") && k !== "gen-w:" + S.week) LS.set(k, null); }
    if (!LS.set("gen-w:" + S.week, JSON.stringify(S.w))) toast("В браузере нет места. Скачайте Excel, чтобы не потерять расписание");
  }

  /* ---------- составление ---------- */
  function make() {
    if (worker) return;
    const s = wset(); S.prog = 0; closeSheet(); worker = new Worker("js/worker.js" + V); render();
    worker.onmessage = (e) => {
      if (e.data.p !== undefined) { S.prog = e.data.p; const i = $("bar"); if (i) { i.style.width = Math.round(S.prog * 100) + "%"; $("left").textContent = left(); } return; }
      worker.terminate(); worker = null;
      if (e.data.error) { render(); return toast("Не получилось составить: " + e.data.error); }
      S.w = { ...e.data.done, made: Date.now() }; S.undo = []; if (!S.who) S.who = { type: "g", v: S.w.lessons.length ? S.w.lessons[0].group : "" };
      saveW(); render(); toast("Расписание составлено");
    };
    worker.onerror = () => { worker.terminate(); worker = null; render(); toast("Не получилось составить. Обновите страницу и попробуйте ещё раз"); };
    worker.postMessage({ base: B, monday: S.week, opt: { ms: 60000, absent: s.absent, holidays: s.holidays, fixed: s.fixed || [], satFree: S.ed.satFree, min2: S.ed.min2, seed: (Date.now() % 1e6) + 1 } });
  }
  const left = () => { const n = Math.max(1, Math.round(60 * (1 - S.prog))); return `Осталось около ${n} ${pl(n, "секунды", "секунд", "секунд")}`; };
  const stop = () => { worker.terminate(); worker = null; render(); };

  /* ---------- отрисовка ---------- */
  const mine = (l) => (S.who.type === "g" ? l.group === S.who.v : S.who.type === "t" ? l.teacher === S.who.v : l.label === S.who.v && (!S.who.k || l.korpus === S.who.k));
  function lessonHtml(l) {
    const w = S.who, meta = []; if (w.type !== "g") meta.push(l.group); if (w.type !== "t") meta.push(l.teacher);
    if (w.type !== "r") meta.push(l.label ? (/^\d/.test(l.label) && !/этаж/.test(l.label) ? "ауд. " : "спортзал, ") + l.label + " · корпус " + l.korpus : "кабинет не указан");
    return `<button class="les edit" data-l="${S.w.lessons.indexOf(l)}" style="--h:${HUE[l.korpus] ?? 265}"><h3>${esc(l.subject)}</h3><p>${meta.map(esc).join(" · ")}</p>${l.sub || l.moved || l.type ? `<span class="tags">${l.type ? `<span class="tag new">${esc(l.type)}</span>` : ""}${l.sub ? `<span class="tag sg">${l.sub} подгруппа</span>` : ""}${l.moved ? '<span class="tag ch">Изменено</span>' : ""}</span>` : ""}</button>`;
  }
  function dayHtml(d) {
    const ls = S.w.lessons.filter((l) => l.day === d && mine(l)); if (!ls.length) return `<div class="free"><b>Пар нет</b>${wset().holidays.concat(B.limits["праздники"]).includes(addD(S.week, d)) ? "Праздничный день." : "В этот день занятий нет."}</div>`;
    const by = {}; ls.forEach((l) => (by[l.pair] ??= []).push(l)); const k = Object.keys(by).map(Number), out = [];
    for (let p = Math.min(...k); p <= Math.max(...k); p++) {
      const t = bell(d, p), n = `<div class="num"><b>${p}</b><span>${t[0]}</span><span>${t[1]}</span></div>`;
      if (by[p]) out.push(`<article class="row" aria-label="${p} пара">${n}<div class="body">${by[p].sort((a, b) => a.sub - b.sub).map(lessonHtml).join("")}</div></article>`);
      else if (S.who.type === "g") out.push(`<div class="row gap">${n}<div class="body">Окно</div></div>`);
    }
    return out.join("");
  }
  const title = (d) => `<div class="day-title"><h2>${DAY[d]}</h2><span>${num(addD(S.week, d))} ${mon(addD(S.week, d))}</span></div>`;
  let shown = -1;
  function render() {
    const app = $("app"), s = wset(), nA = Object.values(s.absent).filter((x) => x.length).length, nH = s.holidays.length, nF = (s.fixed || []).length;
    $("set-btn").hidden = !!worker;
    $("who-btn").hidden = !S.w || !!worker; $("who-btn").textContent = S.who ? (S.who.type === "r" && !/этаж/.test(S.who.v) ? "ауд. " : "") + S.who.v : "Выбрать";
    const bar = (seg) => `<div class="weekbar"><div class="weeknav"><button class="nav-btn" id="wk-prev" aria-label="Прошлая неделя">‹</button><b>${esc(weekLabel(S.week))}</b><button class="nav-btn" id="wk-next" aria-label="Следующая неделя">›</button></div>${seg ? `<div class="seg" role="group" aria-label="Вид">${[["day", "День"], ["week", "Неделя"]].map(([m, t]) => `<button data-mode="${m}" aria-pressed="${S.mode === m}">${t}</button>`).join("")}</div>` : ""}</div>`;
    const conds = `<button class="mode" id="abs"><b>Кого не будет</b><small>${nA ? `${nA} ${pl(nA, "преподаватель", "преподавателя", "преподавателей")}` : "Все на месте"}</small></button><button class="mode" id="hol"><b>Праздники</b><small>${nH ? `${nH} ${pl(nH, "день", "дня", "дней")}` : "Обычная неделя"}</small></button><button class="mode" id="ext"><b>Экзамены и другое</b><small>${nF ? `Добавлено: ${nF}` : "Консультации, классные часы"}</small></button>`;
    if (worker) app.innerHTML = bar() + `<div class="prog"><b>Составляю расписание</b><p id="left">${left()}</p><div class="nb-bar"><i id="bar" style="width:${Math.round(S.prog * 100)}%"></i></div><div class="foot-actions"><button class="btn" id="stop">Остановить</button></div></div>`;
    else if (!S.w) {
      const st = studies(S.week);
      app.innerHTML = bar() + (st ? `<div class="empty"><b>Расписания на эту неделю ещё нет</b>Отметьте, кого не будет, и нажмите «Составить». Это займёт около минуты.</div><div class="modes two"><button class="mode blue" id="make"><b>Составить</b><small>На весь техникум</small></button>${conds}</div>` : `<div class="empty"><b>На этой неделе занятий нет</b>По графику у всех групп каникулы или аттестация.</div>`) + foot();
    } else {
      const c = Gen.check(B, S.w), miss = S.w.missing.reduce((a, x) => a + x.n, 0), tile = (id, n, t, k) => `<button class="vt ${k}" id="${id}"><b>${n}</b><span>${t}</span></button>`;
      app.innerHTML = `<div class="stats">${tile("s-bad", c.bad.length, "Накладок", c.bad.length ? "r" : "g")}${tile("s-miss", miss, "Не поставлено", miss ? "a" : "g")}${tile("s-win", c.windows, "Окон", c.windows ? "a" : "g")}${tile("s-wish", c.wish.length, "Не по просьбе", c.wish.length ? "a" : "g")}</div>` +
        `<div class="main-acts"><button class="btn blue" id="xls">Скачать Excel</button><button class="btn" id="ext">Добавить занятие</button>${S.undo.length ? '<button class="btn" id="undo">Отменить правку</button>' : ""}<button class="btn" id="again">Составить заново</button></div>` + bar(true) +
        `<nav class="days" aria-label="Дни недели">${DAY.map((n, d) => `<button class="day-btn${d === S.day && S.mode === "day" ? " on" : ""}${S.w.lessons.some((l) => l.day === d && mine(l)) ? "" : " none"}" data-day="${d}" aria-pressed="${d === S.day && S.mode === "day"}" aria-label="${n}"><b>${Gen.SHORT[d]}</b><small>${addD(S.week, d).slice(8)}.${addD(S.week, d).slice(5, 7)}</small></button>`).join("")}</nav>` +
        (S.w.lessons.some(mine) ? "" : `<div class="note">${esc(TYPE[S.who.type])} «${esc(S.who.v)}»: на этой неделе пар нет.${S.who.type === "g" && S.w.status[S.who.v] ? " По графику: " + esc(S.w.status[S.who.v]) + "." : ""}</div>`) +
        `<div id="list">${S.mode === "day" ? title(S.day) + dayHtml(S.day) : DAY.map((_, d) => `<section class="week-day" id="d-${d}">${title(d)}${dayHtml(d)}</section>`).join("")}</div>` + foot();
      if (S.mode === "day" && shown >= 0 && shown !== S.day) $("list").classList.add(S.day > shown ? "slide-l" : "slide-r"); shown = S.day;
      $("xls").onclick = async () => { await modX(); U.exporter(); }; $("again").onclick = again; if ($("undo")) $("undo").onclick = () => { S.w.lessons = S.undo.pop(); saveW(); render(); };
      $("s-bad").onclick = () => listSheet("Накладки", c.bad, "Накладок нет: преподаватели, группы и кабинеты нигде не пересекаются.");
      $("s-wish").onclick = () => listSheet("Не по просьбе", c.wish, "Все постоянные просьбы преподавателей соблюдены.");
      $("s-win").onclick = () => listSheet("Окна", windows(), "Окон у групп нет.");
      $("s-miss").onclick = () => listSheet("Не поставлено", S.w.missing.slice().sort((x, y) => x.teachers[0].localeCompare(y.teachers[0], "ru") || y.n - x.n).map((m) => `${[...new Set(m.teachers)].join(" и ")}: ${m.group}, ${m.subject.length > 60 ? m.subject.slice(0, 58).trim() + "…" : m.subject} (${m.n} ${pl(m.n, "пара", "пары", "пар")})`), "Все пары недели поставлены.", "У преподавателя не осталось свободных пар в его рабочие дни. Такие пары переносят на другую неделю или отдают другому преподавателю.");
      app.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { S.mode = b.dataset.mode; LS.set("gen-mode", S.mode); render(); }));
      app.querySelectorAll(".day-btn").forEach((b) => (b.onclick = () => { S.day = +b.dataset.day; if (S.mode === "week") return $("d-" + S.day).scrollIntoView({ behavior: "smooth" }); render(); }));
      app.querySelectorAll("[data-l]").forEach((b) => (b.onclick = () => move(S.w.lessons[+b.dataset.l])));
    }
    $("wk-prev").onclick = () => setWeek(addD(S.week, -7)); $("wk-next").onclick = () => setWeek(addD(S.week, 7));
    if ($("make")) $("make").onclick = make; if ($("stop")) $("stop").onclick = stop; if ($("abs")) $("abs").onclick = absent; if ($("hol")) $("hol").onclick = holidays; if ($("ext")) $("ext").onclick = () => U.extra();
    if ($("rules")) $("rules").onclick = rules; if ($("notes")) $("notes").onclick = () => listSheet("Замечания к данным", [...(S.w ? S.w.log : []), ...B.issues], "Замечаний нет.");
  }
  const foot = () => `<footer class="foot"><button class="link" id="rules">Какие правила соблюдаются</button><br><button class="link" id="notes">Замечания к данным</button></footer>`;
  const windows = () => { const m = {}; for (const l of S.w.lessons) ((m[l.group + "|" + l.day] ??= new Set()).add(l.pair)); return Object.entries(m).flatMap(([k, s]) => { const [g, d] = k.split("|"), p = [...s], o = []; for (let i = Math.min(...p); i < Math.max(...p); i++) if (!s.has(i)) o.push(`${g}: ${Gen.SHORT[d]}, ${i} пара`); return o; }); };
  const listSheet = (t, a, none, hint) => openSheet(head(t) + (a.length ? (hint ? `<p class="hint">${esc(hint)}</p>` : "") + `<div class="card"><ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : `<div class="card ok"><p>${esc(none)}</p></div>`));

  /* ---------- выбор группы, преподавателя, кабинета ---------- */
  $("who-btn").onclick = () => picker((S.who || {}).type || "g");
  function picker(type) {
    const L = S.w.lessons, srt = (a) => a.sort((x, y) => x.localeCompare(y, "ru", { numeric: true }));
    const all = type === "g" ? srt(B.order.filter((g) => S.w.status[g] !== undefined || L.some((l) => l.group === g))) : type === "t" ? srt([...new Set(L.map((l) => l.teacher))]) : srt([...new Set(L.filter((l) => l.label).map((l) => l.label + "|" + l.korpus))]);
    openSheet(head("Чьё расписание показать") + `<div class="seg">${Object.entries(TYPE).map(([k, t]) => `<button data-t="${k}" aria-pressed="${k === type}">${t}</button>`).join("")}</div><input class="inp" id="q" placeholder="Поиск" aria-label="Поиск" autocomplete="off"><div id="opts"></div>`);
    const draw = () => {
      const q = $("q").value.trim().toLowerCase().replace(/ё/g, "е"), f = all.filter((x) => x.toLowerCase().replace(/ё/g, "е").includes(q));
      $("opts").innerHTML = f.length ? `<div class="${type === "t" ? "pick-list" : "pick-grid"}">${f.map((x) => { const [v, k] = x.split("|"); return `<button class="pick${S.who && S.who.type === type && S.who.v === v && (type !== "r" || S.who.k === +k) ? " on" : ""}" data-v="${esc(x)}">${esc(v)}${type === "r" ? `<small>корпус ${k}</small>` : ""}</button>`; }).join("")}</div>` : '<p class="hint">Ничего не найдено.</p>';
      $("opts").querySelectorAll(".pick").forEach((b) => (b.onclick = () => { const [v, k] = b.dataset.v.split("|"); S.who = { type, v, ...(type === "r" ? { k: +k } : {}) }; LS.set("gen-who", JSON.stringify(S.who)); closeSheet(); render(); }));
    };
    $("q").oninput = draw; draw(); $("sheet").querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => picker(b.dataset.t)));
  }

  /* ---------- кого не будет и праздники ---------- */
  function absent() {
    const s = wset(), T = Object.keys(B.teachers).filter((t) => t !== "Вакансия").sort((a, b) => a.localeCompare(b, "ru"));
    openSheet(head("Кого не будет") + `<p class="hint">Неделя ${esc(weekLabel(S.week))}. Постоянные ограничения из заявлений уже учтены.</p><input class="inp" id="q" placeholder="Фамилия преподавателя" aria-label="Фамилия преподавателя" autocomplete="off"><div id="opts"></div><div id="abl"></div><div class="actions"><button class="btn blue" id="ok">Готово</button></div>`);
    const list = () => {
      const a = Object.keys(s.absent); saveSet();
      $("abl").innerHTML = a.map((t) => `<div class="abs"><b>${esc(t)}</b><button class="link" data-del="${esc(t)}">Убрать</button><div class="chips">${Gen.SHORT.map((n, d) => `<label class="chip f"><input type="checkbox" data-t="${esc(t)}" value="${d}"${s.absent[t].includes(d) ? " checked" : ""}>${n}</label>`).join("")}</div></div>`).join("");
      $("abl").querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { delete s.absent[b.dataset.del]; list(); }));
      $("abl").querySelectorAll("input").forEach((i) => (i.onchange = () => { const x = s.absent[i.dataset.t], v = +i.value; i.checked ? x.push(v) : x.splice(x.indexOf(v), 1); saveSet(); }));
    };
    $("q").oninput = () => {
      const q = $("q").value.trim().toLowerCase().replace(/ё/g, "е"), f = q ? T.filter((t) => t.toLowerCase().replace(/ё/g, "е").includes(q) && !s.absent[t]).slice(0, 8) : [];
      $("opts").innerHTML = f.length ? `<div class="pick-list">${f.map((t) => `<button class="pick">${esc(t)}</button>`).join("")}</div>` : q ? '<p class="hint">Такого преподавателя нет в списке.</p>' : "";
      $("opts").querySelectorAll(".pick").forEach((b, i) => (b.onclick = () => { s.absent[f[i]] = [0, 1, 2, 3, 4, 5]; $("q").value = ""; $("opts").innerHTML = ""; list(); }));
    };
    list(); $("ok").onclick = () => { for (const t in s.absent) if (!s.absent[t].length) delete s.absent[t]; saveSet(); closeSheet(); render(); if (S.w) again(); };
  }
  function holidays() {
    const s = wset(), fix = B.limits["праздники"];
    openSheet(head("Праздники") + `<p class="hint">Отметьте дни, когда занятий не будет.</p><div class="chips">${DAY.map((n, d) => { const x = addD(S.week, d), f = fix.includes(x); return `<label class="chip f"><input type="checkbox" value="${x}"${f || s.holidays.includes(x) ? " checked" : ""}${f ? " disabled" : ""}>${n}, ${num(x)}</label>`; }).join("")}</div><div class="actions"><button class="btn blue" id="ok">Готово</button></div>`);
    $("ok").onclick = () => { s.holidays = [...$("sheet").querySelectorAll("input:checked:not(:disabled)")].map((i) => i.value); saveSet(); closeSheet(); render(); if (S.w) again(); };
  }
  function again() {
    const s = wset(), nA = Object.keys(s.absent).length, nH = s.holidays.length;
    openSheet(head("Составить заново") + `<p class="hint">Новое расписание заменит нынешнее вместе с вашими правками. Если оно ещё нужно, сначала скачайте Excel.</p><div class="modes"><button class="mode blue" id="mk"><b>Составить</b><small>Около минуты</small></button><button class="mode" id="a2"><b>Кого не будет</b><small>${nA ? `${nA} ${pl(nA, "преподаватель", "преподавателя", "преподавателей")}` : "Все на месте"}</small></button><button class="mode" id="h2"><b>Праздники</b><small>${nH ? `${nH} ${pl(nH, "день", "дня", "дней")}` : "Обычная неделя"}</small></button></div>`);
    $("mk").onclick = make; $("a2").onclick = absent; $("h2").onclick = holidays;
  }

  /* ---------- перенос пары ---------- */
  function move(l) {
    const L = S.w.lessons, set = L.filter((x) => x === l || (l.fix && x.fix === l.fix) || (x.day === l.day && x.pair === l.pair && x.group === l.group && x.sub && l.sub && x.sub !== l.sub && x.teacher !== l.teacher && x.subject === l.subject));
    const base = Gen.check(B, S.w).bad.length, off = set.map((x) => x.pair - l.pair), was = set.map((x) => [x.day, x.pair]), hol = wset().holidays.concat(B.limits["праздники"]), abs = wset().absent;
    const ok = (d, p) => {
      if (off.some((o) => p + o < 1 || p + o > 5) || hol.includes(addD(S.week, d)) || set.some((x) => (abs[x.teacher] || []).includes(d))) return false;
      set.forEach((x, i) => { x.day = d; x.pair = p + off[i]; }); const c = Gen.check(B, S.w), w = c.bad.length; set.forEach((x, i) => { [x.day, x.pair] = was[i]; });
      return w <= base;
    };
    let g = Gen.SHORT.map((n) => `<span>${n}</span>`).join("");
    for (let p = 1; p <= 5; p++) for (let d = 0; d < 6; d++) { const cur = d === l.day && p === l.pair; g += `<button data-d="${d}" data-p="${p}" ${cur ? 'class="cur" disabled' : ok(d, p) ? "" : "disabled"} aria-label="${DAY[d]}, ${p} пара">${p}</button>`; }
    openSheet(head("Перенести пару") + `<div class="card"><h3>${esc(l.subject)}</h3><p>${esc(l.group)} · ${esc([...new Set(set.map((x) => x.teacher))].join(" и "))} · ${esc(l.label || "кабинет не указан")}</p></div><p class="hint">Зелёные места свободны и у группы, и у преподавателя, и в кабинете. Синее - где пара стоит сейчас.</p><div class="slots">${g}</div>${l.fix ? '<div class="actions"><button class="btn danger" id="rmf">Убрать занятие</button></div>' : ""}`);
    if ($("rmf")) $("rmf").onclick = () => { closeSheet(); dropFix(l.fix); };
    $("sheet").querySelectorAll(".slots button:not(:disabled)").forEach((b) => (b.onclick = () => {
      S.undo.push(L.map((x) => ({ ...x }))); set.forEach((x, i) => { x.day = +b.dataset.d; x.pair = +b.dataset.p + off[i]; if (!x.fix) x.moved = true; }); if (l.fix) { const f = (wset().fixed || []).find((f) => f.id === l.fix); if (f) { f.day = +b.dataset.d; f.pair = Math.min(...set.map((x) => x.pair)); saveSet(); } S.undo = []; } S.day = +b.dataset.d; saveW(); closeSheet(); render(); toast(`Перенесено: ${DAY[S.day].toLowerCase()}, ${b.dataset.p} пара`);
    }));
  }

  /* ---------- экзамены, консультации, классные часы ---------- */
  const cost = () => { const c = Gen.check(B, S.w); return c.bad.length * 1e4 + c.wish.length * 300 + c.windows * 100 + c.single * 200; };
  function addFix(f) {
    const s = wset(); (s.fixed ??= []).push(f); saveSet();
    if (!S.w) { render(); return "Добавлено"; }
    const L = S.w.lessons, hol = s.holidays.concat(B.limits["праздники"]), used = (r, d, p) => L.some((l) => l.room === r && l.day === d && l.pair === p), k0 = B.groups[f.group].korpus;
    const own = (B.teachers[f.teacher] || {}).rooms || [], rooms = f.room ? [f.room] : [...own.filter((r) => !B.rooms[r].gym), ...Object.keys(B.rooms).filter((r) => B.rooms[r].korpus === k0 && !B.rooms[r].gym)];
    const was = cost(), old = L.map((x) => ({ ...x })); let best = null;
    for (let d = 0; d < 6; d++) for (let p = 1; p + f.len <= 6; p++) {
      if ((f.day != null && f.day !== d) || (f.pair && f.pair !== p) || hol.includes(addD(S.week, d)) || (s.absent[f.teacher] || []).includes(d)) continue;
      const r = rooms.find((r) => { for (let q = p; q < p + f.len; q++) if (used(r, d, q)) return false; return true; }); if (!r) continue;
      const add = Array.from({ length: f.len }, (_, q) => ({ group: f.group, day: d, pair: p + q, sub: 0, subject: f.subject, teacher: f.teacher, room: r, label: r, korpus: B.rooms[r].korpus, fix: f.id, type: f.type }));
      L.push(...add); const c = cost() - was + p + (L.some((l) => l.group === f.group && l.day === d && l.fix !== f.id) ? 0 : 1500); L.length -= add.length; if (c < 9000 && (!best || c < best.c)) best = { c, add };
    }
    if (!best) { render(); return "Это время занято. Нажмите «Составить заново», и программа освободит место"; }
    S.undo = []; L.push(...best.add); S.day = best.add[0].day; if (S.who && S.who.type === "g") S.who.v = f.group; saveW(); render();
    return `Добавлено: ${DAY[S.day].toLowerCase()}, ${best.add[0].pair} пара`;
  }
  function dropFix(id) { const s = wset(); s.fixed = (s.fixed || []).filter((f) => f.id !== id); saveSet(); if (S.w) { S.w.lessons = S.w.lessons.filter((l) => l.fix !== id); S.undo = []; saveW(); } render(); toast("Занятие убрано"); }

  /* ---------- Excel ---------- */
  const script = (s) => new Promise((ok, no) => { const e = document.createElement("script"); e.src = s; e.onload = ok; e.onerror = () => no(Error("не загрузился модуль Excel")); document.head.append(e); });
  const modX = async () => { if (!window.Excel) await script("js/excel.js" + V); };
  async function excel(fmt, dep) {
    try {
      if (!window.ExcelJS) await script("vendor/exceljs.min.js" + V);
      const b = fmt === "old" ? await Excel.buildOld(B, S.w, dep, bell) : await Excel.build(B, S.w, dep), d = S.week.split("-").reverse().join(".");
      save(new Blob([b], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Расписание на ${d}${dep ? " " + Excel.DEP[dep].name.replace(/,/g, "") : ""}${fmt === "old" ? " (старый формат)" : ""}.xlsx`); toast("Файл скачан");
    } catch (e) { toast("Не получилось сделать файл: " + e.message); }
  }
  const rules = () => openSheet(head("Какие правила соблюдаются") + `<ol class="steps">${[
    ["Никаких накладок", "Преподаватель, группа и кабинет не бывают заняты дважды. Две группы вместе ставятся, только если так делали раньше: один преподаватель, один предмет, один кабинет."],
    ["Сколько пар нужно", "Берётся из поручений и учёта часов и делится на недели теории по графику. Не больше 36 часов в неделю на группу."],
    ["Удобный день", "От 2 до 4 пар, не больше 5, без окон и лишних переходов между корпусами. У 1 курса суббота свободна, если часы помещаются в остальные дни."],
    ["Экзамены, консультации, классные часы", "Стоят там, где вы их поставили. Остальное подстраивается."],
    ["Кабинеты", "Те, в которых преподаватель вёл пары в ноябре и декабре. Если таких данных нет, то по приказу."],
    ["Спортзалы", "В каждом зале до двух групп, третья ставится, только если иначе не выходит."],
    ["Заявления", "Дни, когда преподавателя нет, не занимаются никогда. Просьбы по номерам пар нарушаются, только если иначе пару не поставить."],
    ["Чего нет", "Заочные группы не ставятся. Производственная практика видна только в Excel старого формата."],
  ].map(([a, b], i) => `<li><span class="step-n">${i + 1}</span><div><b>${a}</b><p>${b}</p></div></li>`).join("")}</ol>`);
  const weeks = () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("gen-w:")) o[k.slice(6)] = LS.json(k, null); } return o; };
  const restore = (d) => { for (const w in weeks()) LS.set("gen-w:" + w, null); S.ed = { grafik: {}, assign: {}, add: [], ...d.ed }; S.set = d.set || {}; saveSet(); saveEd(); for (const w in d.weeks || {}) LS.set("gen-w:" + w, JSON.stringify(d.weeks[w])); setWeek(S.week); };
  U = Settings({ S, $, esc, pl, openSheet, closeSheet, head, toast, addD, num, mon, weekLabel, DAY, BELL, B: () => B, B0: () => B0, wset, saveSet, saveEd, render: () => render(), save, weeks, restore, addFix, dropFix, excel });
  $("set-btn").onclick = () => B && U.main();
  start();
})();
