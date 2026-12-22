/* Excel недели в том же виде, что выгрузка учебной части: листы по дням, четыре блока групп, строка предмета и строка преподавателя. */
window.Excel = (() => {
  const DAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"], BL = [2, 8, 14, 20];
  const thin = { style: "thin" }, thick = { style: "thick" };
  const F = { name: "Calibri", size: 11 }, FB = { ...F, bold: true }, FI = { ...F, italic: true };
  async function build(B, w) {
    const wb = new ExcelJS.Workbook(), by = {}, order = B.order.slice(), up = new Map(order.map((g) => [g.toUpperCase(), g]));
    for (const l of w.lessons) { let g = up.get(l.group.toUpperCase()); if (!g) { g = l.group; order.push(g); up.set(g.toUpperCase(), g); } (by[l.day + "|" + g] ??= []).push(l); }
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
  return { build };
})();
