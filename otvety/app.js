/* Вопросы учебной части. В репозитории всё лежит зашифрованным (AES-GCM), ключ - в самой ссылке после #. */
(() => {
  const API = "https://api.github.com/repos/kondrat44/Dron", BR = "otvety";
  const $ = (s) => document.querySelector(s), enc = new TextEncoder(), dec = new TextDecoder();
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const LS = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const code = location.hash.slice(1);
  let K, Q, A = {}, files = {}, sentIds = new Set();
  const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  const un64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0));
  const seal = async (u) => { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, K, u)); const o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; };
  const open = async (u) => new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, K, u.subarray(12)));
  const save = () => LS.set("otvety-draft", JSON.stringify(A));
  const done = (q) => { const a = A[q.id] || {}; return !!(a.opt || (a.text || "").trim() || (files[q.id] || []).length); };

  async function gh(path, k, opt = {}) {
    let r;
    try { r = await fetch(API + path, { ...opt, cache: "no-store", headers: { Accept: "application/vnd.github+json", ...(k ? { Authorization: "Bearer " + k } : {}) } }); }
    catch { throw Error("Нет связи. Проверьте интернет и нажмите ещё раз."); }
    if (r.status === 401 || r.status === 403) throw Object.assign(Error("Ключ не подходит. Проверьте, что он скопирован целиком."), { key: 1 });
    return r;
  }
  async function start() {
    try {
      const raw = un64(code.replace(/-/g, "+").replace(/_/g, "/"));
      K = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
      const r = await fetch("q.bin?t=" + Date.now(), { cache: "no-store" });
      Q = JSON.parse(dec.decode(await open(new Uint8Array(await r.arrayBuffer()))));
    } catch { $("#lead").textContent = "Ссылка открыта не полностью. Попросите прислать её ещё раз и откройте целиком."; return; }
    try { A = JSON.parse(LS.get("otvety-draft")) || {}; } catch {}
    try { sentIds = new Set(JSON.parse(LS.get("otvety-sent")) || []); } catch {}
    $("#ttl").textContent = Q.title; $("#lead").textContent = Q.lead;
    Q.items.forEach((q, i) => {
      const s = document.createElement("section"); s.className = "q"; s.id = "q-" + q.id;
      const a = (A[q.id] = A[q.id] || {});
      s.innerHTML = `<div class="st"></div><h2>${i + 1}. ${esc(q.t)}</h2>${q.d ? `<p>${esc(q.d)}</p>` : ""}` +
        (q.o ? `<div role="radiogroup" aria-label="${esc(q.t)}">` + q.o.map((o) => `<label class="opt"><input type="radio" name="${q.id}" value="${esc(o)}"${a.opt === o ? " checked" : ""}><span>${esc(o)}</span></label>`).join("") + "</div>" : "") +
        `<label class="f" for="t-${q.id}">${q.o ? "Уточнение, если нужно" : "Ответ"}</label><textarea id="t-${q.id}">${esc(a.text)}</textarea><ul class="files"></ul><label class="btn">Прикрепить файл<input type="file" multiple></label><button class="clr" data-clr hidden>Убрать ответ</button>`;
      s.addEventListener("change", (e) => {
        if (e.target.type === "radio") a.opt = e.target.value;
        if (e.target.type === "file") {
          for (const f of e.target.files) {
            if (f.size > 20e6) { say("Файл слишком большой", `«${f.name}» больше 20 МБ. Отправьте его отдельно в MAX.`); continue; }
            (files[q.id] = files[q.id] || []).push(f);
          }
          e.target.value = "";
        }
        sentIds.delete(q.id); upd();
      });
      s.querySelector("textarea").addEventListener("input", (e) => { a.text = e.target.value; sentIds.delete(q.id); upd(); });
      s.addEventListener("click", (e) => { if (e.target.closest("[data-clr]")) { delete a.opt; a.text = ""; files[q.id] = []; sentIds.delete(q.id); LS.set("otvety-sent", JSON.stringify([...sentIds])); s.querySelectorAll("input[type=radio]").forEach((r) => (r.checked = false)); s.querySelector("textarea").value = ""; upd(); s.querySelector("textarea").focus({ preventScroll: true }); return; }
        const b = e.target.closest("[data-x]"); if (b) { files[q.id].splice(+b.dataset.x, 1); upd(); } });
      $("#list").append(s);
    });
    $("#bar").hidden = false; upd();
  }
  function upd() {
    save(); let n = 0;
    for (const q of Q.items) {
      const s = $("#q-" + q.id), ok = done(q) || sentIds.has(q.id), st = s.querySelector(".st"); n += ok;
      st.textContent = sentIds.has(q.id) ? "Отправлено" : ok ? "Ответ есть" : "Без ответа"; st.classList.toggle("ok", ok);
      s.querySelector("[data-clr]").hidden = !ok;
      s.querySelector(".files").innerHTML = (files[q.id] || []).map((f, i) => `<li><span>${esc(f.name)}</span><button data-x="${i}" aria-label="Убрать ${esc(f.name)}">Убрать</button></li>`).join("");
    }
    $("#cnt").textContent = `Ответов: ${n} из ${Q.items.length}`;
    $("#send").disabled = !Q.items.some((q) => done(q) && !sentIds.has(q.id));
  }
  function dlg(html) { const d = $("#dlg"); d.innerHTML = html; if (!d.open) d.showModal(); d.onclick = (e) => { if (e.target.closest("[data-close]")) d.close(); }; return d; }
  const say = (t, p) => dlg(`<h2>${esc(t)}</h2><p>${esc(p)}</p><div class="col"><button class="main" data-close>Понятно</button></div>`);

  const answers = () => Q.items.filter(done).map((q) => ({ id: q.id, q: q.t, opt: A[q.id].opt || "", text: (A[q.id].text || "").trim(), files: (files[q.id] || []).map((f) => f.name) }));
  async function put(path, bytes, k) {
    const r = await gh("/contents/" + path, k, { method: "PUT", body: JSON.stringify({ message: "Ответы", branch: BR, content: b64(await seal(bytes)) }) });
    if (!r.ok) throw Error("Не получилось отправить (" + r.status + "). Нажмите ещё раз.");
  }
  async function online(k) {
    dlg(`<h2>Отправляю…</h2><p id="pr">Не закрывайте страницу.</p>`);
    const id = new Date().toISOString().replace(/[:.]/g, "-"), L = answers(); let i = 0;
    const all = Q.items.flatMap((q) => files[q.id] || []);
    for (const a of L) for (const [j, f] of (files[a.id] || []).entries()) {
      $("#pr").textContent = `Файл ${++i} из ${all.length}. Не закрывайте страницу.`;
      const p = `${id}/f${i}.bin`; await put(p, new Uint8Array(await f.arrayBuffer()), k); a.files[j] = { name: f.name, path: p };
    }
    await put(`${id}/answers.bin`, enc.encode(JSON.stringify({ at: new Date().toISOString(), answers: L })), k);
    LS.set("rasp-key", k); L.forEach((a) => sentIds.add(a.id)); files = {};
    LS.set("otvety-sent", JSON.stringify([...sentIds])); upd();
    say("Ответы отправлены", "Спасибо! Можно вернуться позже и дополнить: ссылка останется рабочей.");
  }
  async function asFile() {
    const L = answers();
    for (const a of L) a.files = await Promise.all((files[a.id] || []).map(async (f) => ({ name: f.name, data: b64(new Uint8Array(await f.arrayBuffer())) })));
    const f = new File([JSON.stringify({ at: new Date().toISOString(), answers: L })], "Ответы по расписанию.txt", { type: "text/plain" });
    const u = URL.createObjectURL(f), a = document.createElement("a"); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    const d = dlg(`<h2>Файл с ответами готов</h2><p>Он сохранён в загрузках: «${f.name}». Отправьте его Игорю в MAX.</p><div class="col"><button class="main" id="sh" hidden>Поделиться файлом</button><button data-close>Закрыть</button></div>`);
    if (navigator.canShare && navigator.canShare({ files: [f] })) { const b = d.querySelector("#sh"); b.hidden = false; b.onclick = () => navigator.share({ files: [f] }).catch(() => {}); }
  }
  function choose(msg) {
    const d = dlg(`<h2>Как отправить</h2><p class="${msg ? "err" : ""}">${esc(msg || "Введите ключ учебной части, тот же, что на сайте расписания. На этом устройстве он запомнится.")}</p><div class="col"><label class="f" for="key">Ключ</label><input type="password" id="key" autocomplete="off"><button class="main" id="go">Отправить</button><button id="fl">Ключа нет, сохранить файлом</button><button data-close>Отмена</button></div>`);
    d.querySelector("#go").onclick = () => { const k = d.querySelector("#key").value.trim(); if (k) run(k); };
    d.querySelector("#fl").onclick = asFile;
  }
  async function run(k) { try { await online(k); } catch (e) { if (e.key) choose(e.message); else say("Не отправлено", e.message + " Ответы сохранены на этом устройстве."); } }
  $("#send").onclick = () => { const k = LS.get("rasp-key"); k ? run(k) : choose(); };
  start();
})();
