/* Excel недели в том же виде, что выгрузка учебной части: листы по дням, четыре блока групп, строка предмета и строка преподавателя. */
window.Excel = (() => {
  const DAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"], BL = [2, 8, 14, 20];
  const thin = { style: "thin" }, thick = { style: "thick" };
  const F = { name: "Calibri", size: 11 }, FB = { ...F, bold: true }, FI = { ...F, italic: true };
  /* отделения: как в файлах учебной части */
  const DEP = {
    geo: { name: "Геодезия, землеустройство и кадастр", full: 'Отделения "Геодезии, землеустройства и кадастра"', s: ["Г", "З"], sheets: [["1-ый курс", 1], ["ГеоЗемКад", 2]] },
    arh: { name: "Архитектура и креативные индустрии", full: 'Отделения "Архитектуры и креативных индустрий"', s: ["ДН", "ТФ", "А", "ГД"], sheets: [["1-ый курс Арх.и Диз.", 1], ["Арх.и Диз", 2]] },
    sp: { name: "СП и ППКР", full: 'отделения "Строительство и эксплуатация зданий и сооружений и информационное моделирование в строительстве"', s: ["СП", "С", "ОР", "ОД"], sheets: [["СП,ППКР", 0]] },
    sez: { name: "СЭЗ и ИМС", full: 'отделения "Строительство и эксплуатация зданий и сооружений и информационное моделирование в строительстве"', s: ["ИМС", "СЭЗ", "СЭЗУ"], sheets: [["СЭЗ - 1 КУРС", 1], ["СЭЗ - 2,3,4 КУРС", 2]] },
    dor: { name: "Дороги и БС", full: 'отделения "Строительство и эксплуатация автомобильных дорог, аэродромов и эксплуатация беспилотных авиационных систем"', s: ["Д", "БС"], sheets: [["ДОРОГИ, БС", 0]] },
  };
  const suf = (g) => g.toUpperCase().split("-")[1];
  async function build(B, w, dep) {
    const wb = new ExcelJS.Workbook(), by = {}, order = B.order.filter((g) => !dep || DEP[dep].s.includes(suf(g))), up = new Map(order.map((g) => [g.toUpperCase(), g]));
    for (const l of w.lessons) { if (dep && !DEP[dep].s.includes(suf(l.group))) continue; let g = up.get(l.group.toUpperCase()); if (!g) { g = l.group; order.push(g); up.set(g.toUpperCase(), g); } (by[l.day + "|" + g] ??= []).push(l); }
    const bands = []; for (let i = 0; i < order.length; i += 4) bands.push(order.slice(i, i + 4));
    DAYS.forEach((name, d) => {
      const ws = wb.addWorksheet(name), C = (r, c) => ws.getCell(r, c);
      const bd = (r, c, o) => { C(r, c).border = { ...(C(r, c).border || {}), ...o }; };
      const box = (r1, c1, r2, c2) => { for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const o = {}; if (c === c1) o.left = thick; if (c === c2) o.right = thick; if (r === r1) o.top = thick; if (r === r2) o.bottom = thick; bd(r, c, o); } };
      const set = (r, c, v, font, al) => { const x = C(r, c); x.value = v; x.font = font || F; if (al) x.alignment = al; };
      const mid = { horizontal: "center", vertical: "middle" }, room = (v) => (/^\d+$/.test(v) ? +v : v);
      ws.getColumn(1).width = 24; for (let i = 0; i < 4; i++) [32, 4, 32, 4, 6, 6].forEach((x, j) => (ws.getColumn(2 + 6 * i + j).width = x));
      const dt = new Date(Gen.utc(w.monday) + d * 864e5).toISOString().slice(0, 10).split("-").reverse().join(".");
      ws.mergeCells(1, 1, 1, 25); set(1, 1, "Расписание на " + dt, F, mid);
      ws.mergeCells(2, 1, 3, 1); set(2, 1, "Пара", F, mid);
      for (const c of BL) {
        ws.mergeCells(2, c, 2, c + 3); set(2, c, "Дисциплина", FI); ws.mergeCells(2, c + 4, 2, c + 5); set(2, c + 4, "Ауд.", FI);
        ws.mergeCells(3, c, 3, c + 5); set(3, c, "Преподаватель", FI);
        [1, 2, 3].forEach((v, k) => { ws.mergeCells(4, c + 2 * k, 4, c + 2 * k + 1); set(4, c + 2 * k, v, FI, mid); });
        box(2, c, 4, c + 5);
      }
      box(1, 1, 1, 25); box(2, 1, 4, 1); [1, 2, 3].forEach((r) => (ws.getRow(r).height = 18)); ws.getRow(4).height = 15;
      let r = 5;
      for (const band of bands) {
        band.forEach((g, i) => { ws.mergeCells(r, BL[i], r, BL[i] + 5); set(r, BL[i], g, FB); box(r, BL[i], r, BL[i] + 5); }); box(r, 1, r, 1);
        const max = Math.max(0, ...band.flatMap((g) => (by[d + "|" + g] || []).map((l) => l.pair))); r++;
        for (let p = 1; p <= max; p++, r += 2) {
          ws.mergeCells(r, 1, r + 1, 1); set(r, 1, p, F, mid); box(r, 1, r + 1, 1); ws.getRow(r).height = ws.getRow(r + 1).height = 18;
          band.forEach((g, i) => {
            const c = BL[i], here = (by[d + "|" + g] || []).filter((l) => l.pair === p), all = here.find((l) => !l.sub);
            if (all) {
              ws.mergeCells(r, c, r, c + 3); set(r, c, all.subject, F, { vertical: "top" }); ws.mergeCells(r, c + 4, r, c + 5); set(r, c + 4, room(all.label), F, { horizontal: "right", vertical: "top" });
              ws.mergeCells(r + 1, c, r + 1, c + 5); set(r + 1, c, all.teacher);
            } else for (const l of here) { const x = l.sub === 1 ? c : c + 2; set(r, x, l.subject, F, { vertical: "top" }); set(r, x + 1, room(l.label), F, { horizontal: "right", vertical: "top" }); ws.mergeCells(r + 1, x, r + 1, x + 1); set(r + 1, x, l.teacher); }
            if (!all && here.length) for (const y of [r, r + 1]) bd(y, c + 2, { left: thin });
            box(r, c, r + 1, c + 5);
          });
        }
      }
    });
    return wb.xlsx.writeBuffer();
  }

  /* ---------- старый формат ---------- */
  const AB = [[/^иностранный язык в (пд|проф.*)$/i, "Ин.яз.в ПД"], [/^иностранный язык$/i, "Ин.яз."], [/^физическая\s+культура.*/i, "Физическая культура"], [/^(основы )?безопасност[иь] и? ?защиты родины$/i, "Осн. без. и защиты"], [/^безопасность жизнедеятельности$/i, "БЖ"], [/^введение в специальность$/i, "Введение в спец."], [/^введение в креативные индустрии$/i, "Введение в креат.инд."], [/^городские улицы и дороги$/i, "Город. ул. и дороги"], [/^начертательная геометрия$/i, "Начер.геом."], [/^экологические основы природопользования$/i, "Эколог.осн.природ."], [/^основы геодезии и картографии.*/i, "Основы геодез.и кар."], [/^правовое обеспечение.*/i, "Правовое обесп. ПД"], [/^психология общения.*/i, "Психология общения"], [/^математические методы.*/i, "Мат. методы"], [/^информационные технологии в.*/i, "Инф. тех. в ПД"], [/^основы финансовой грамотности$/i, "Основы фин. грам."]];
  const cutW = (w) => { if (w.length < 8 || /[A-Z\d]/.test(w)) return w; let k = 5; while (k > 3 && /[аеёиоуыэюяйьъ]/i.test(w[k - 1])) k--; return w.slice(0, k) + "."; };
  const abbr = (n) => {
    n = n.replace(/\s+/g, " ").replace(/\.$/, "").trim(); if (/^дуп\.?\s*\d+$/i.test(n)) return "Введение в спец.";
    n = n.replace(/^[А-Яа-я]{1,4}\.\s?\d+\s+/, ""); for (const [r, t] of AB) if (r.test(n)) return t;
    if (n.length <= 26) return n;
    n = n.replace(/["«»]/g, "").replace(/профессиональной деятельности/i, "ПД").split(/[,/(]/)[0].trim(); if (n.length <= 26) return n;
    n = n.split(" ").map(cutW).join(" "); while (n.length > 28 && n.includes(" ")) n = n.slice(0, n.lastIndexOf(" ")); return n.replace(/ (и|в|с|по|на|для|при)$/i, "");
  };
  const mdk = (s) => { const m = /^\s*(МДК|УП|ПП)[\s.]*(\d+)[\s.]*(\d+)/i.exec(s || ""); return m ? `${m[1].toUpperCase()} ${m[2].padStart(2, "0")}.${m[3].padStart(2, "0")}` : ""; };
  const COL = { "Математика": "8EB4E3", "Физическая культура": "376092", "История": "FF0000", "Осн. без. и защиты": "993366", "Физика": "0000FF", "Литература": "9966FF", "Информатика": "008000", "Русский язык": "00B0F0", "Обществознание": "00DAA6", "Химия": "009999", "География": "69B14F", "Введение в спец.": "CCCC00", "Введение в профессию": "21FFFF", "Ин.яз.": "E46C0A", "Ин.яз.в ПД": "E46C0A", "МДК 01.01": "FF6699", "МДК 01.02": "CC0099", "МДК 01.03": "CCCC00", "МДК 01.05": "008800", "МДК 02.01": "9999FF", "МДК 02.02": "A50021", "МДК 02.03": "99FF99", "МДК 02.04": "FF66CC", "МДК 03.01": "9A7666", "МДК 04.02": "99FF99", "МДК 05.01": "A8A258", "МДК 06.01": "A8A258", "Техническая механика": "FF9900", "Инженерная графика": "90CCAF", "Основы философии": "7030A0", "Экономика организации": "333399", "Основы геодез.и кар.": "FF9966", "БЖ": "993366", "Начер.геом.": "008800" };
  const PAL = ["66FFCC", "FC9898", "BBB5E7", "CC99FF", "FF99FF", "14C6C2", "FFCC00", "9495C8", "558ED5", "E6931A", "92D050", "FF7C80", "8A5C6A", "C6D9F1"];
  const color = (n) => { if (COL[n]) return COL[n]; let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PAL[h % PAL.length]; };
  const dark = (c) => { const v = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)); return 0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2] < 135; };
  async function buildOld(B, w, dep, bell) {
    const wb = new ExcelJS.Workbook(), i = Gen.weekIndex(w.monday), sem = i < 19 ? 1 : 2, nw = sem === 1 ? i + 1 : i - 18, y = i < 0 ? 2025 : 2026;
    const date = (d) => new Date(Gen.utc(w.monday) + d * 864e5).toISOString().slice(0, 10).split("-").reverse().join("."), by = {}, full = {};
    for (const a of B.assign) (full[a.group + "|" + a.subject] ??= []).push(a.subject_full);
    for (const l of w.lessons) (by[l.group.toUpperCase() + "|" + l.day + "|" + l.pair] ??= []).push(l);
    const name = (l) => { if (l.type) { const s = abbr(l.subject.replace(/^[^:]+: /, "")); return l.type === "Экзамен" ? "ЭКЗАМЕН " + s : l.type === "Консультация" ? "Конс. " + s : "Классный час"; } return (full[l.group + "|" + l.subject] || []).map(mdk).find(Boolean) || mdk(l.subject) || abbr(l.subject); };
    const room = (l) => (/этаж/.test(l.label) ? l.korpus + " корпус" : l.label);
    const med = { style: "medium" }, TNR = (s, c) => ({ name: "Times New Roman", size: s, ...(c ? { color: { argb: "FF" + c } } : {}) }), AR = (s) => ({ name: "Arial", size: s, bold: true });
    const mid = { horizontal: "center", vertical: "middle" }, gs = Object.keys(B.groups).filter((g) => !B.groups[g].zaochka);
    for (const k of dep ? [dep] : Object.keys(DEP)) for (const [sn, cr] of DEP[k].sheets) {
      const D = DEP[k], g = gs.filter((x) => D.s.includes(suf(x)) && (!cr || (cr === 1) === Gen.isFirst(x, w.monday)) && B.groups[x].grafik && !["вне графика"].includes(w.status[x]))
        .sort((a, b) => D.s.indexOf(suf(a)) - D.s.indexOf(suf(b)) || +b.slice(0, 2) - +a.slice(0, 2) || a.localeCompare(b, "ru", { numeric: true }));
      if (!g.length) continue;
      const ws = wb.addWorksheet(sn), last = 3 + 2 * g.length, pages = Math.ceil(g.length / 6), C = (r, c) => ws.getCell(r, c);
      ws.pageSetup = { paperSize: 9, orientation: "landscape", scale: 68, printTitlesColumn: "A:C", margins: { left: 0.2, right: 0.2, top: 0.2, bottom: 0.2, header: 0, footer: 0 } };
      ws.views = [{ state: "frozen", xSplit: 3, ySplit: 4 }];
      ws.getColumn(1).width = 3; ws.getColumn(2).width = 3; ws.getColumn(3).width = 11; g.forEach((_, j) => { ws.getColumn(4 + 2 * j).width = 22; ws.getColumn(5 + 2 * j).width = 9.7; });
      ws.getRow(1).height = 19; ws.getRow(2).height = 30; ws.getRow(3).height = 13.5; ws.getRow(4).height = 31;
      const ttl = `занятий для студентов ${D.full} на ${sem}-ой семестр ${y}-${y + 1} учебного года ${nw}-я ${nw % 2 ? "нечетная" : "четная"} неделя с ${date(0)}г. по ${date(5)}г.`;
      for (let p = 0; p < pages; p++) {
        const a = 4 + 12 * p, z = Math.min(last, 15 + 12 * p);
        for (const [r, v, f] of [[1, "Р А С П И С А Н И Е", { name: "Calibri", size: 16, bold: true }], [2, ttl, { name: "Calibri", size: 11, bold: true }], [3, "Группы", AR(10)]]) { ws.mergeCells(r, a, r, z); C(r, a).value = v; C(r, a).font = f; C(r, a).alignment = { ...mid, wrapText: true }; }
      }
      ws.mergeCells(3, 1, 4, 1); C(4, 2).value = "пары"; C(4, 2).font = AR(10); C(4, 2).alignment = { ...mid, textRotation: 90 };
      g.forEach((x, j) => { C(4, 4 + 2 * j).value = x.toLowerCase(); C(4, 4 + 2 * j).font = AR(14); C(4, 4 + 2 * j).alignment = mid; });
      let r = 5; const tops = [3, 4];
      DAYS.slice(0, 6).forEach((dn, d) => {
        const r0 = r, first = d ? 1 : 0; tops.push(r0);
        for (let p = first; p <= 6; p++, r++) {
          ws.getRow(r).height = 12.75; C(r, 2).value = p; C(r, 2).font = AR(9); C(r, 2).alignment = mid;
          const t = p ? bell(d, p) : bell(0, 0); C(r, 3).value = t ? t.join("-") : null; C(r, 3).font = { name: "Arial", size: 9 }; C(r, 3).alignment = mid;
          if (p) g.forEach((x, j) => {
            const c = 4 + 2 * j; let ls = by[x.toUpperCase() + "|" + d + "|" + p] || [], n, k2, col = null, h = "center";
            if (!ls.length) { if (w.status[x] === "производственная практика" && p <= 3) { C(r, c).value = "ПП"; C(r, c).font = TNR(10); C(r, c).alignment = mid; } return; }
            const all = ls.find((l) => !l.sub);
            if (all) { n = name(all); k2 = room(all); col = all.type || /^УП|^ПП/.test(n) ? null : color(n); }
            else { const a = ls.find((l) => l.sub === 1), b = ls.find((l) => l.sub === 2); n = (a ? name(a) : "") + "/" + (b ? name(b) : ""); k2 = (a ? room(a) : "") + "/" + (b ? room(b) : ""); col = color(name(a || b)); h = a && b ? "center" : a ? "left" : "right"; }
            for (const [q, v] of [[c, n], [c + 1, k2]]) { const e = C(r, q); e.value = /^\d+$/.test(v) ? +v : v; e.font = TNR(10, col && dark(col) ? "FFFFFF" : "000000"); e.alignment = { horizontal: h, vertical: "middle", shrinkToFit: true }; if (col) e.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + col } }; }
          });
        }
        ws.mergeCells(r0, 1, r - 1, 1); C(r0, 1).value = `${dn.toLowerCase()} ${date(d).slice(0, 5)}`; C(r0, 1).font = TNR(9); C(r0, 1).alignment = { ...mid, textRotation: 90 };
      });
      const end = r - 1;
      for (let q = 3; q <= end; q++) for (let c = 1; c <= last; c++) { const o = { left: c < 4 || c % 2 === 0 ? med : thin, right: c < 4 || c % 2 ? med : thin, top: tops.includes(q) ? med : thin, bottom: q === end || tops.includes(q + 1) ? med : thin }; if (q === 3 && c > 1) { if (c > 2) o.left = undefined; if (c < last) o.right = undefined; } C(q, c).border = o; }
    }
    return wb.xlsx.writeBuffer();
  }
  return { build, buildOld, DEP };
})();
