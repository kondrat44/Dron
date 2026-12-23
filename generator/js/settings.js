/* Настройки генератора: звонки, графики групп, нагрузка, экзамены и консультации, копия настроек, выгрузка. */
window.Settings = (X) => {
  const { S, $, esc, pl, openSheet, closeSheet, head, toast, addD, num, mon, weekLabel, DAY } = X;
  const YEAR0 = "2026-08-31", wkDate = (i) => addD(YEAR0, 7 * i), wkIdx = (w) => Gen.weekIndex(w);
  const short = (w) => `${num(w)} ${mon(w)}${w.slice(0, 4) === "2026" ? "" : " " + w.slice(0, 4)}`;
  const span = (i, n) => { const a = wkDate(i), b = addD(wkDate(i + n - 1), 5); return `${num(a)} ${mon(a)} – ${num(b)} ${mon(b)}`; };
  const wn = (n) => `${n} ${pl(n, "неделя", "недели", "недель")}`;
  const low = (s) => s.toLowerCase().replace(/ё/g, "е");
  const srt = (a) => a.sort((x, y) => x.localeCompare(y, "ru", { numeric: true }));
  const teachers = () => srt(Object.keys(X.B().teachers).filter((t) => t !== "Вакансия"));
  const groups = () => srt(Object.keys(X.B0().groups).filter((g) => !X.B0().groups[g].zaochka));
  const list = (id, a) => `<datalist id="${id}">${a.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`;
  const field = (id, label, html) => `<label class="fld" for="${id}"><span>${label}</span>${html}</label>`;
  const inp = (id, o = "") => `<input class="inp" id="${id}" autocomplete="off" ${o}>`;
  const sel = (id, a, v) => `<select class="inp" id="${id}">${a.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v) ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
  const back = (f) => { const b = $("bk"); if (b) b.onclick = f; };
  const BACK = '<button class="link bk" id="bk">‹ Назад</button>';
  const redo = () => { X.saveEd(); X.render(); };
  const stale = () => (S.w ? " Чтобы применить к этой неделе, составьте её заново." : "");

  /* ---------- список настроек ---------- */
  function main() {
    const e = S.ed, nG = Object.keys(e.grafik).length, nA = Object.keys(e.assign).length + e.add.length;
    const it = (id, b, s) => `<button class="mode" id="${id}"><b>${b}</b><small>${s}</small></button>`;
    openSheet(head("Настройки") + `<div class="modes two">${it("m-bell", "Звонки", e.bells ? "Время изменено" : "Обычное время")}${it("m-gr", "Графики групп", nG ? `Изменено: ${nG} ${pl(nG, "группа", "группы", "групп")}` : "Практика, каникулы, сессия")}${it("m-load", "Нагрузка", nA ? `Изменений: ${nA}` : "Передать или поправить часы")}${it("m-copy", "Копия настроек", "Перенести на другой компьютер")}</div>` +
      `<div class="tog"><label><input type="checkbox" id="t-sat"${e.satFree !== false ? " checked" : ""}><span><b>1 курс без суббот</b><small>Суббота занимается, только если иначе не помещается</small></span></label><label><input type="checkbox" id="t-min"${e.min2 !== false ? " checked" : ""}><span><b>Не меньше 2 пар в день</b><small>Кроме дней, где только экзамен, консультация или классный час</small></span></label></div>`);
    $("m-bell").onclick = bells; $("m-gr").onclick = () => graf(); $("m-load").onclick = () => load(); $("m-copy").onclick = copy;
    $("t-sat").onchange = (x) => { e.satFree = x.target.checked; redo(); toast("Сохранено." + stale()); };
    $("t-min").onchange = (x) => { e.min2 = x.target.checked; redo(); toast("Сохранено." + stale()); };
  }

  /* ---------- звонки ---------- */
  function bells() {
    const b = JSON.parse(JSON.stringify(S.ed.bells || X.BELL)), T = { mon: "Понедельник", wk: "Вторник – пятница", sat: "Суббота" };
    let k = "mon";
    const draw = () => {
      openSheet(BACK + head("Звонки") + `<div class="tog"><label><input type="checkbox" id="talk"${X.wset().talk !== false ? " checked" : ""}><span><b>Разговоры о важном ${weekLabel(S.week)}</b><small>Без них понедельник идёт по времени вторника – пятницы</small></span></label></div><div class="seg">${Object.entries(T).map(([q, t]) => `<button data-k="${q}" aria-pressed="${q === k}">${t}</button>`).join("")}</div><div class="bells">${b[k].map((x, i) => { const [f, t] = x.split(" "); return `<b>${i + 1}</b><input class="inp" type="time" data-i="${i}" data-e="0" value="${f}" aria-label="${i + 1} пара, начало"><input class="inp" type="time" data-i="${i}" data-e="1" value="${t}" aria-label="${i + 1} пара, конец">`; }).join("")}</div><p class="hint">Время попадает в этот генератор и в Excel старого формата. На сайте расписания для студентов звонки пока остаются прежними.</p><div class="actions"><button class="btn blue" id="ok">Сохранить</button><button class="btn" id="def">Вернуть обычное время</button></div>`);
      back(main);
      $("talk").onchange = (e) => { X.wset().talk = e.target.checked; X.saveSet(); X.render(); };
      $("sheet").querySelectorAll("[data-k]").forEach((x) => (x.onclick = () => { k = x.dataset.k; draw(); }));
      $("sheet").querySelectorAll("[data-i]").forEach((x) => (x.onchange = () => { const v = b[k][+x.dataset.i].split(" "); v[+x.dataset.e] = x.value; b[k][+x.dataset.i] = v.join(" "); }));
      $("ok").onclick = () => {
        for (const q in b) { let p = ""; for (const [i, x] of b[q].entries()) { const [f, t] = x.split(" "); if (!f || !t || f >= t || f < p) return toast(`${T[q]}, ${i + 1} пара: проверьте время`); p = t; } }
        S.ed.bells = JSON.stringify(b) === JSON.stringify(X.BELL) ? null : b; redo(); toast("Звонки сохранены"); main();
      };
      $("def").onclick = () => { S.ed.bells = null; redo(); toast("Возвращено обычное время"); main(); };
    };
    draw();
  }

  /* ---------- графики ---------- */
  const KIND = { T: "Теория", UP: "Учебная практика", PP: "Производственная практика", S: "Аттестация", K: "Каникулы", G: "ГИА" };
  const norm = (c) => (c === "TU" ? "TU" : c === "T?" ? "T" : c), KN = (c) => (c === "TU" ? "Теория и практика вместе" : KIND[c] || c);
  const FIXED = new Set(["K", "S", "G"]);
  const runs = (c) => { const o = []; c.forEach((x, i) => { x = norm(x); const l = o[o.length - 1]; l && l.c === x ? l.n++ : o.push({ c: x, i, n: 1 }); }); return o; };
  /* поставить период c длиной n с недели i; old - где он был раньше (убираем и сдвигаем остальное) */
  function shift(codes, c, i, n, old) {
    const a = codes.slice();
    if (FIXED.has(c)) { if (old) for (let k = old.i; k < old.i + old.n; k++) a[k] = "T"; for (let k = i; k < i + n && k < a.length; k++) a[k] = c; return a; }
    /* каникулы, аттестация и ГИА остаются на месте, двигаются только теория и практика; внутри своего семестра или между ними */
    const pos = a.map((x, k) => k).filter((k) => !FIXED.has(norm(a[k])));
    let seq = pos.map((k) => a[k]);
    if (old) seq = seq.filter((_, q) => !(pos[q] >= old.i && pos[q] < old.i + old.n));
    let at = pos.findIndex((k) => k >= i); if (at < 0) at = pos.length; at = Math.min(at, seq.length);
    if (old) seq.splice(at, 0, ...Array(n).fill(c)); else seq.splice(at, n, ...Array(n).fill(c));
    while (seq.length > pos.length) { let k = seq.findIndex((x, q) => q >= at + n && x[0] === "T"); if (k < 0) k = seq.findIndex((x) => x[0] === "T"); if (k < 0) k = seq.length - 1; seq.splice(k, 1); }
    while (seq.length < pos.length) seq.splice(at + n, 0, "T");
    pos.forEach((k, q) => (a[k] = seq[q])); return a;
  }
  function graf(pick = [], q = "") {
    const all = groups();
    openSheet(BACK + head("Графики групп") + `<p class="hint">Выберите одну или несколько групп с одинаковым графиком.</p>${inp("q", 'placeholder="Например, 23 или СЭЗ" aria-label="Поиск группы"')}<div class="pick-grid" id="opts"></div><div class="actions sticky"><button class="btn blue" id="ok">Дальше</button></div>`);
    back(main); $("q").value = q; const P = new Set(pick);
    const draw = () => { const f = all.filter((g) => low(g).includes(low($("q").value.trim()))); $("opts").innerHTML = f.map((g) => `<button class="pick${P.has(g) ? " on" : ""}" data-v="${esc(g)}" aria-pressed="${P.has(g)}">${esc(g)}${S.ed.grafik[g] ? "<small>изменён</small>" : ""}</button>`).join("") || '<p class="hint">Такой группы нет.</p>'; $("opts").querySelectorAll(".pick").forEach((b) => (b.onclick = () => { const v = b.dataset.v; P.has(v) ? P.delete(v) : P.add(v); draw(); })); $("ok").disabled = !P.size; $("ok").textContent = P.size ? `Дальше: ${P.size} ${pl(P.size, "группа", "группы", "групп")}` : "Дальше"; };
    $("q").oninput = draw; draw(); $("ok").onclick = () => periods([...P]);
  }
  const code = (g) => X.B().groups[g].grafik || Array(52).fill("T");
  function periods(G) {
    const R = runs(code(G[0])), ch = G.some((g) => S.ed.grafik[g]);
    const diff = G.filter((g) => JSON.stringify(runs(code(g)).filter((r) => r.c === "PP")) !== JSON.stringify(R.filter((r) => r.c === "PP")));
    openSheet(BACK + head(G.length > 3 ? `${G.length} ${pl(G.length, "группа", "группы", "групп")}` : G.join(", ")) + (G.length > 1 ? `<p class="hint">Показан график ${esc(G[0])}.${diff.length ? ` У ${esc(diff.join(", "))} он отличается.` : ""} Изменения применятся ко всем выбранным.</p>` : "") + `<p class="hint">Нажмите на период, чтобы перенести его.</p><div class="pick-list">${R.map((r, k) => `<button class="pick per k-${r.c[0]}" data-r="${k}"${r.c === "T" ? " disabled" : ""}><b>${esc(KN(r.c))}</b><small>${span(r.i, r.n)}, ${wn(r.n)}</small></button>`).join("")}</div><div class="actions sticky"><button class="btn blue" id="add">Добавить период</button>${ch ? '<button class="btn" id="undo-g">Вернуть как было</button>' : ""}</div>`);
    back(() => graf(G)); $("add").onclick = () => period(G, null);
    if (ch) $("undo-g").onclick = () => { G.forEach((g) => delete S.ed.grafik[g]); redo(); toast("График возвращён." + stale()); periods(G); };
    $("sheet").querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => period(G, R[+b.dataset.r])));
  }
  function period(G, r) {
    const weeks = Array.from({ length: 44 }, (_, i) => [i, "с " + short(wkDate(i))]);
    openSheet(BACK + head(r ? "Перенести период" : "Добавить период") + (r ? `<div class="card"><h3>${esc(KN(r.c))}</h3><p>Сейчас: ${span(r.i, r.n)}, ${wn(r.n)}</p></div>` : field("kind", "Что будет", sel("kind", Object.entries(KIND), "UP"))) + field("from", "Начало", sel("from", weeks, r ? r.i : Math.max(0, wkIdx(S.week)))) + field("len", "Сколько недель", inp("len", `type="number" min="1" max="20" inputmode="numeric" value="${r ? r.n : 1}"`)) + `<p class="hint" id="pv"></p><div class="actions sticky"><button class="btn blue" id="ok">Сохранить</button></div>`);
    back(() => periods(G));
    const get = () => [r ? r.c : $("kind").value, +$("from").value, Math.max(1, Math.min(20, Math.round(+$("len").value) || 1))];
    const pv = () => { const [c, i, n] = get(); $("pv").textContent = `Будет: ${span(i, n)}. ${FIXED.has(c) ? "Остальной график не сдвинется." : r ? "Теория сдвинется на освободившееся место, каникулы и аттестация останутся." : "Эти недели заменятся."}`; };
    ["from", "len", "kind"].forEach((k) => $(k) && ($(k).oninput = pv)); pv();
    $("ok").onclick = () => {
      const [c, i, n] = get();
      for (const g of G) { let old = null; if (r) { const m = runs(code(g)).filter((x) => x.c === r.c); old = m.sort((a, b) => Math.abs(a.i - r.i) - Math.abs(b.i - r.i))[0] || null; } S.ed.grafik[g] = shift(code(g), c, i, n, old); }
      redo(); toast("График сохранён." + stale()); periods(G);
    };
  }

  /* ---------- нагрузка ---------- */
  function load(q = "") {
    openSheet(BACK + head("Нагрузка") + `${inp("q", 'placeholder="Фамилия преподавателя" aria-label="Фамилия преподавателя"')}<div class="pick-list" id="opts"></div>`);
    back(main); const T = teachers(), sum = {}; for (const a of X.B().assign) if (a.kind !== "PP") sum[a.teacher] = (sum[a.teacher] || 0) + a.h1 + a.h2;
    const draw = () => { $("opts").innerHTML = ["Вакансия", ...T].filter((t) => low(t).includes(low($("q").value.trim()))).map((t) => `<button class="pick" data-v="${esc(t)}">${esc(t)}<small>${Math.round(sum[t] || 0)} часов за год</small></button>`).join("") || '<p class="hint">Такого преподавателя нет.</p>'; $("opts").querySelectorAll(".pick").forEach((b) => (b.onclick = () => teacher(b.dataset.v))); };
    $("q").value = q; $("q").oninput = draw; draw();
  }
  const trText = (a) => (a.tr || []).map((x) => `${x.to} с ${short(x.from)}${x.till ? " по " + short(addD(x.till, 5)) : ""}`).join("; ");
  const cd = (a) => { const m = /^\s*((?:МДК|УП)[\s.]*[\d.]+\d)/i.exec(a.subject_full || ""); return m && !a.subject.startsWith(m[1]) ? m[1].replace(/^(МДК|УП)[\s.]*/i, "$1 ") + " " : ""; };
  function teacher(t) {
    const A = X.B().assign.filter((a) => a.teacher === t || (a.tr || []).some((x) => x.to === t)).sort((a, b) => a.group.localeCompare(b.group, "ru", { numeric: true }) || a.subject.localeCompare(b.subject, "ru"));
    openSheet(BACK + head(t) + (A.length ? `<div class="tog"><label><input type="checkbox" id="all"><span><b>Выбрать всё</b></span></label></div><div class="rows">${A.map((a) => `<div class="lr"><input type="checkbox" data-c="${a.id}" aria-label="Выбрать ${esc(a.group)}, ${esc(a.subject)}"><button data-e="${a.id}"><b>${esc(a.group)}</b> ${esc(cd(a) + a.subject)}<small>1 семестр ${Math.round(a.h1)} ч, 2 семестр ${Math.round(a.h2)} ч${a.tr ? `<br>${a.teacher === t ? "Передано: " : `Передано от ${esc(a.teacher)}: `}${esc(trText(a))}` : ""}</small></button></div>`).join("")}</div>` : '<p class="hint">Нагрузки нет.</p>') + `<div class="actions sticky"><button class="btn blue" id="give" disabled>Передать</button><button class="btn" id="new">Добавить предмет</button></div>`);
    back(() => load()); const C = [...$("sheet").querySelectorAll("[data-c]")], P = () => C.filter((c) => c.checked).map((c) => c.dataset.c);
    const up = () => { const n = P().length; $("give").disabled = !n; $("give").textContent = n ? `Передать: ${n} ${pl(n, "предмет", "предмета", "предметов")}` : "Передать"; if ($("all")) $("all").checked = n && n === C.length; };
    C.forEach((c) => (c.onchange = up)); if ($("all")) $("all").onchange = (e) => { C.forEach((c) => (c.checked = e.target.checked)); up(); };
    $("give").onclick = () => give(t, P()); $("new").onclick = () => add(t);
    $("sheet").querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => row(t, A.find((a) => a.id === b.dataset.e))));
  }
  function give(t, ids) {
    const i0 = Math.max(0, wkIdx(S.week)), W = Array.from({ length: 44 - i0 }, (_, i) => [wkDate(i0 + i), short(wkDate(i0 + i))]);
    openSheet(BACK + head("Передать часы") + `<div class="card"><h3>${esc(t)}</h3><p>${ids.length} ${pl(ids.length, "предмет", "предмета", "предметов")}</p></div>` + field("to", "Кому", inp("to", 'list="tl" placeholder="Фамилия И. О."') + list("tl", ["Вакансия", ...teachers()])) + field("from", "С недели", sel("from", W, S.week)) + field("till", "До", sel("till", [["", "Насовсем"], ...W.map(([w]) => [w, "по " + short(addD(w, 5)) + " включительно"])], "")) + `<p class="hint">Всё, что проведено до этой недели, остаётся за прежним преподавателем.</p><div class="actions sticky"><button class="btn blue" id="ok">Передать</button></div>`);
    back(() => teacher(t));
    $("ok").onclick = () => {
      let to = $("to").value.trim().replace(/\s+/g, " "); const from = $("from").value, till = $("till").value;
      const known = ["Вакансия", ...teachers()].filter((x) => low(x).replace(/[\s.]/g, "") === low(to).replace(/[\s.]/g, "")); if (known[0]) to = known[0];
      if (!known[0] && !/^[А-ЯЁ][а-яё-]+ [А-ЯЁ]\. ?[А-ЯЁ]\.$/.test(to)) return toast("Напишите преподавателя так: Иванов И. И.");
      if (to === t) return toast("Выберите другого преподавателя"); if (till && till < from) return toast("Конец раньше начала");
      const cur = X.B().assign;
      for (const id of ids) { const a = cur.find((x) => x.id === id), e = (S.ed.assign[id] ??= {}); e.tr = [...(a.tr || []).filter((x) => x.from !== from), { to, from, ...(till ? { till } : {}) }].sort((x, y) => x.from.localeCompare(y.from)); }
      redo(); toast(`Часы переданы: ${to}` + stale()); teacher(t);
    };
  }
  function row(t, a) {
    const own = a.id[0] === "n";
    openSheet(BACK + head(a.group) + `<div class="card"><h3>${esc(a.subject)}</h3><p>${esc(a.teacher)}${a.tr ? "<br>Передано: " + esc(trText(a)) : ""}</p></div><div class="two-f">${field("h1", "1 семестр, часов", inp("h1", `type="number" min="0" max="999" inputmode="numeric" value="${Math.round(a.h1)}"`))}${field("h2", "2 семестр, часов", inp("h2", `type="number" min="0" max="999" inputmode="numeric" value="${Math.round(a.h2)}"`))}</div><div class="actions sticky"><button class="btn blue" id="ok">Сохранить</button>${a.tr ? '<button class="btn" id="notr">Отменить передачу</button>' : ""}<button class="btn danger" id="del">Убрать предмет</button></div>`);
    back(() => teacher(t)); const e = () => (S.ed.assign[a.id] ??= {});
    $("ok").onclick = () => { const h1 = +$("h1").value, h2 = +$("h2").value; if (!(h1 >= 0 && h2 >= 0)) return toast("Проверьте часы"); e().h1 = h1; e().h2 = h2; redo(); toast("Часы сохранены." + stale()); teacher(t); };
    if ($("notr")) $("notr").onclick = () => { delete e().tr; redo(); toast("Передача отменена." + stale()); teacher(t); };
    $("del").onclick = () => { if (own) { S.ed.add = S.ed.add.filter((x) => x.id !== a.id); delete S.ed.assign[a.id]; } else e().off = true; redo(); toast("Предмет убран." + stale()); teacher(t); };
  }
  function add(t) {
    openSheet(BACK + head("Добавить предмет") + `<p class="hint">${esc(t)}</p>` + field("g", "Группа", inp("g", 'list="gl"') + list("gl", groups())) + field("s", "Предмет", inp("s", 'list="sl"') + '<datalist id="sl"></datalist>') + field("kind", "Вид", sel("kind", [["THEORY", "Обычные пары"], ["UP", "Учебная практика"]], "THEORY")) + `<div class="two-f">${field("h1", "1 семестр, часов", inp("h1", 'type="number" min="0" inputmode="numeric" value="0"'))}${field("h2", "2 семестр, часов", inp("h2", 'type="number" min="0" inputmode="numeric" value="0"'))}</div><div class="actions sticky"><button class="btn blue" id="ok">Добавить</button></div>`);
    back(() => teacher(t)); $("g").oninput = () => ($("sl").innerHTML = subs($("g").value.trim().toUpperCase()).map((x) => `<option value="${esc(x)}">`).join(""));
    $("ok").onclick = () => { const g = $("g").value.trim().toUpperCase(), s = $("s").value.trim(), h1 = +$("h1").value, h2 = +$("h2").value; if (!X.B0().groups[g]) return toast("Выберите группу из списка"); if (!s) return toast("Напишите предмет"); if (!(h1 + h2 > 0)) return toast("Укажите часы"); S.ed.add.push({ id: "n" + Date.now(), group: g, teacher: t, subject: s, kind: $("kind").value, h1, h2 }); redo(); toast("Предмет добавлен." + stale()); teacher(t); };
  }
  const subs = (g) => [...new Set(X.B().assign.filter((a) => a.group === g && a.kind !== "PP").map((a) => a.subject))];

  /* ---------- экзамены, консультации, классные часы ---------- */
  const when = (f) => (f.day == null ? "любой день" : DAY[f.day].toLowerCase()) + ", " + (f.pair ? f.pair + (f.len > 1 ? "-" + (f.pair + f.len - 1) : "") + " пара" : "любая пара");
  function extra() {
    const F = X.wset().fixed || [];
    openSheet(head("Экзамены, консультации, классные часы") + `<p class="hint">Неделя ${esc(weekLabel(S.week))}. Они остаются на месте, даже если составить расписание заново.</p>` + (F.length ? `<div class="rows">${F.map((f) => `<div class="lr"><div><b>${esc(f.group)}</b> ${esc(f.subject)}<small>${esc(f.teacher)}, ${when(f)}</small></div><button class="link" data-d="${f.id}" aria-label="Убрать ${esc(f.group)}, ${esc(f.subject)}">Убрать</button></div>`).join("")}</div>` : "") + `<div class="actions sticky"><button class="btn blue" id="add">Добавить</button></div>`);
    $("add").onclick = () => extraForm(); $("sheet").querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { X.dropFix(b.dataset.d); extra(); }));
  }
  function extraForm(type = "Экзамен", v = {}) {
    const cl = type === "Классный час";
    openSheet(BACK + head("Добавить занятие") + `<div class="seg wide">${["Экзамен", "Консультация", "Классный час"].map((t) => `<button data-t="${t}" aria-pressed="${t === type}">${t}</button>`).join("")}</div>` +
      field("g", "Группа", inp("g", `list="gl" value="${esc(v.g || (S.who && S.who.type === "g" ? S.who.v : ""))}"`) + list("gl", groups())) + (cl ? "" : field("s", "Предмет", inp("s", 'list="sl"') + '<datalist id="sl"></datalist>')) + field("t", cl ? "Классный руководитель" : "Преподаватель", inp("t", 'list="tl"') + list("tl", teachers())) +
      `<div class="two-f">${field("d", "День", sel("d", [["", "Любой"], ...DAY.map((n, i) => [i, n])], ""))}${field("p", "Пара", sel("p", [["", "Любая"], ...[1, 2, 3, 4, 5].map((i) => [i, i + " пара"])], ""))}${field("n", "Сколько пар", sel("n", [[1, "1"], [2, "2"], [3, "3"]], 1))}${field("r", "Кабинет", inp("r", 'list="rl" placeholder="Подобрать"') + list("rl", Object.keys(X.B().rooms).filter((r) => !X.B().rooms[r].gym)))}</div><div class="actions sticky"><button class="btn blue" id="ok">Добавить</button></div>`);
    back(extra); $("sheet").querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => extraForm(b.dataset.t, { g: $("g").value })));
    const fill = () => { if ($("sl")) $("sl").innerHTML = subs($("g").value.trim().toUpperCase()).map((x) => `<option value="${esc(x)}">`).join(""); }; $("g").oninput = fill; fill();
    if ($("s")) $("s").onchange = () => { const a = X.B().assign.find((a) => a.group === $("g").value.trim().toUpperCase() && a.subject === $("s").value); if (a && !$("t").value) $("t").value = Gen.who(a, S.week); };
    $("ok").onclick = () => {
      const g = $("g").value.trim().toUpperCase(), s = cl ? "" : $("s").value.trim(), t = $("t").value.trim(), r = $("r").value.trim(), day = $("d").value === "" ? null : +$("d").value, pair = +$("p").value || 0, len = +$("n").value;
      if (!X.B0().groups[g]) return toast("Выберите группу из списка"); if (!cl && !s) return toast("Укажите предмет"); if (!X.B().teachers[t]) return toast("Выберите преподавателя из списка"); if (r && !X.B().rooms[r]) return toast("Такого кабинета нет в списке"); if (pair && pair + len > 6) return toast("Столько пар не помещается: в дне 5 пар");
      const f = { id: "f" + Date.now(), type, group: g, subject: cl ? "Классный час" : `${type}: ${s}`, teacher: t, day, pair, len, room: r };
      const m = X.addFix(f); toast(m); extra();
    };
  }

  /* ---------- копия настроек ---------- */
  function copy() {
    openSheet(BACK + head("Копия настроек") + `<p class="hint">Настройки и расписания хранятся в этом браузере. Чтобы работать на другом компьютере, скачайте копию здесь и загрузите её там.</p><div class="actions"><button class="btn blue" id="dl">Скачать копию</button><label class="btn">Загрузить копию<input type="file" id="ul" accept=".json,application/json" hidden></label></div><div id="cf"></div>`);
    back(main);
    $("dl").onclick = () => X.save(new Blob([JSON.stringify({ app: "gen", v: 1, at: new Date().toISOString(), ed: S.ed, set: S.set, weeks: X.weeks() })], { type: "application/json" }), `Копия генератора ${new Date().toLocaleDateString("ru")}.json`);
    $("ul").onchange = async (e) => {
      let d; try { d = JSON.parse(await e.target.files[0].text()); } catch {} e.target.value = "";
      if (!d || d.app !== "gen" || !d.ed) return toast("Это не копия генератора");
      $("cf").innerHTML = `<div class="card warn"><h3>Заменить настройки?</h3><p>Копия от ${new Date(d.at).toLocaleString("ru", { dateStyle: "short", timeStyle: "short" })}. Настройки и расписания в этом браузере будут заменены.</p><div class="actions"><button class="btn blue" id="yes">Заменить</button></div></div>`;
      $("yes").onclick = () => { X.restore(d); toast("Копия загружена"); closeSheet(); };
    };
  }

  /* ---------- выгрузка ---------- */
  function exporter(fmt = "new") {
    openSheet(head("Скачать Excel") + `<div class="seg wide">${[["new", "Новый формат"], ["old", "Старый формат"]].map(([k, t]) => `<button data-f="${k}" aria-pressed="${k === fmt}">${t}</button>`).join("")}</div><p class="hint">${fmt === "new" ? "Файл для сайта расписания. На сайт загружайте «Весь техникум»." : "Отделение на одном листе, группы в столбцах, без преподавателей."}</p><div class="pick-list">${[["", "Весь техникум"], ...Object.entries(Excel.DEP).map(([k, d]) => [k, d.name])].map(([k, t]) => `<button class="pick" data-x="${k}">${esc(t)}</button>`).join("")}</div>`);
    $("sheet").querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => exporter(b.dataset.f)));
    $("sheet").querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => { b.disabled = true; const t = b.textContent; b.textContent = "Готовлю файл…"; await X.excel(fmt, b.dataset.x); b.disabled = false; b.textContent = t; }));
  }
  return { main, extra, exporter, shift, runs };
};
