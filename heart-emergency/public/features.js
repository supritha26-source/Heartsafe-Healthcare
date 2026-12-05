/* Caregiver profile, prescription photo, medicine reminders, emergency QR (make + read), and tab switching. */
(function () {
  const $ = (s) => document.querySelector(s);
  const EMPTY = { conditions: [], otherCond: "", meds: [], rxImage: "", taken: {} };
  let extras = JSON.parse(JSON.stringify(EMPTY));
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

  // ---------- storage (server or offline shim, same route) ----------
  async function loadExtras() {
    try {
      const r = await fetch("/api/extras");
      if (r.ok) extras = Object.assign(JSON.parse(JSON.stringify(EMPTY)), await r.json());
    } catch (e) { /* keep defaults */ }
  }
  async function saveExtras() {
    try {
      const r = await fetch("/api/extras", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(extras),
      });
      return r.ok;
    } catch (e) { return false; }
  }
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function setStatus(sel, msg, ms) {
    const el = $(sel);
    if (!el) return;
    el.textContent = msg;
    if (ms) setTimeout(() => { if (el.textContent === msg) el.textContent = ""; }, ms);
  }

  // ---------- tabs (static: no movement, just show/hide panes) ----------
  const tabBtns = document.querySelectorAll(".tab-btn");
  function showTab(id) {
    tabBtns.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === id)));
    document.querySelectorAll(".tabpane").forEach((p) => p.classList.toggle("hidden", p.id !== id));
    if (id === "tab-reminders") renderDoses();
  }
  tabBtns.forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  $("#showCardBtn").addEventListener("click", () => showTab("tab-card"));

  // ---------- medical conditions ----------
  const condBoxes = document.querySelectorAll('#condForm input[name="cond"]');
  document.getElementById("condForm").addEventListener("submit", (e) => e.preventDefault());
  function renderConds() {
    condBoxes.forEach((b) => (b.checked = extras.conditions.includes(b.value)));
    $("#otherCond").value = extras.otherCond || "";
  }
  $("#saveCond").addEventListener("click", async () => {
    extras.conditions = [...condBoxes].filter((b) => b.checked).map((b) => b.value);
    extras.otherCond = $("#otherCond").value.trim();
    const ok = await saveExtras();
    setStatus("#condStatus", ok ? "Saved" : "Could not save", 2500);
  });

  // ---------- prescription photo (resized before storing) ----------
  function shrinkImage(file, max, quality) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable image")); };
      img.src = url;
    });
  }
  function renderRx() {
    const has = !!extras.rxImage;
    $("#rxPreview").classList.toggle("hidden", !has);
    $("#rxImg").src = has ? extras.rxImage : "";
  }
  $("#rxFile").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setStatus("#rxStatus", "Processing...");
    try {
      extras.rxImage = await shrinkImage(file, 1000, 0.72);
      renderRx();
      const ok = await saveExtras();
      setStatus("#rxStatus", ok ? "Prescription saved on this device" : "Could not save", 3000);
    } catch (err) {
      setStatus("#rxStatus", "Could not read this file. Try a JPG or PNG photo.", 4000);
    }
    e.target.value = "";
  });
  $("#rxRemove").addEventListener("click", async () => {
    extras.rxImage = "";
    renderRx();
    await saveExtras();
    setStatus("#rxStatus", "Prescription removed", 2500);
  });

  // ---------- medicines ----------
  function renderMeds() {
    const list = $("#medList");
    list.innerHTML = "";
    if (!extras.meds.length) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = "No medicines added yet.";
      list.appendChild(li);
      return;
    }
    extras.meds.forEach((m) => {
      const li = document.createElement("li");
      li.className = "med-item";
      const info = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = m.name;
      const small = document.createElement("div");
      small.className = "small";
      small.textContent = [m.dose, m.times.length ? "at " + m.times.join(", ") : "no times set"]
        .filter(Boolean).join(" · ");
      info.append(name, small);
      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn small-btn";
      del.textContent = "Remove";
      del.addEventListener("click", async () => {
        extras.meds = extras.meds.filter((x) => x.id !== m.id);
        await saveExtras();
        renderMeds();
        renderDoses();
      });
      li.append(info, del);
      list.appendChild(li);
    });
  }
  $("#medForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const name = f["name"].value.trim();
    if (!name) return;
    const times = f["times"].value.split(",").map((t) => t.trim()).filter(Boolean);
    if (times.some((t) => !TIME_RE.test(t))) {
      setStatus("#medStatus", "Use 24-hour times such as 08:00, 20:00", 4000);
      return;
    }
    extras.meds.push({
      id: newId(),
      name: name.slice(0, 100),
      dose: f["dose"].value.trim().slice(0, 60),
      times: [...new Set(times)].slice(0, 8),
    });
    await saveExtras();
    e.target.reset();
    renderMeds();
    checkDue();
    setStatus("#medStatus", "Medicine added", 2500);
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  });

  // ---------- reminders ----------
  const todayKey = () => {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  };
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const takenToday = () => extras.taken[todayKey()] || [];

  function doseList() {
    const out = [];
    extras.meds.forEach((m) => m.times.forEach((t) => out.push({ key: m.id + "@" + t, med: m, time: t })));
    return out.sort((a, b) => toMin(a.time) - toMin(b.time));
  }

  function renderDoses() {
    const list = $("#doseList");
    list.innerHTML = "";
    const doses = doseList();
    if (!doses.length) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = "Add medicines with times in the Medical profile tab to see today's reminders.";
      list.appendChild(li);
      return;
    }
    const done = takenToday();
    const now = nowMin();
    doses.forEach((d) => {
      const isDone = done.includes(d.key);
      const isDue = !isDone && toMin(d.time) <= now;
      const li = document.createElement("li");
      li.className = "dose" + (isDone ? " done" : "") + (isDue ? " due" : "");
      const info = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = d.med.name + (d.med.dose ? " · " + d.med.dose : "");
      const small = document.createElement("div");
      small.className = "small";
      small.textContent = d.time + " · " + (isDone ? "Taken" : isDue ? "Due now" : "Upcoming");
      info.append(name, small);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn " + (isDone ? "" : "primary");
      btn.textContent = isDone ? "Undo" : "Mark taken";
      btn.addEventListener("click", () => setTaken(d.key, !isDone));
      li.append(info, btn);
      list.appendChild(li);
    });
  }

  async function setTaken(key, on) {
    const day = todayKey();
    const set = new Set(extras.taken[day] || []);
    if (on) set.add(key); else set.delete(key);
    extras.taken[day] = [...set];
    await saveExtras();
    renderDoses();
  }

  const notifiedKeys = new Set();
  function showNotice(text) {
    const box = $("#remNotice");
    box.textContent = text;
    box.className = "result watch";
  }
  function checkDue() {
    const now = nowMin();
    const done = takenToday();
    renderDoses();
    doseList()
      .filter((d) => toMin(d.time) <= now && toMin(d.time) > now - 60 && !done.includes(d.key))
      .forEach((d) => {
        const id = todayKey() + "|" + d.key;
        if (notifiedKeys.has(id)) return;
        notifiedKeys.add(id);
        const text = "Time for " + d.med.name + (d.med.dose ? " (" + d.med.dose + ")" : "") + " at " + d.time;
        showNotice(text);
        if ("Notification" in window && Notification.permission === "granted") {
          try { new Notification("Medicine reminder", { body: text }); } catch (e) { /* ignore */ }
        }
      });
  }

  // ---------- QR: build an emergency payload from the card and caregiver data ----------
  const clean = (o) => {
    const out = {};
    Object.keys(o).forEach((k) => {
      const v = o[k];
      if (v === "" || v === null || v === undefined) return;
      if (Array.isArray(v) && !v.length) return;
      out[k] = v;
    });
    return out;
  };

  function buildPayload(card) {
    const conds = extras.conditions.slice();
    if (extras.otherCond) conds.push(extras.otherCond);
    return JSON.stringify(clean({
      app: "HEC",
      name: card.patientName,
      age: card.age,
      blood: card.bloodGroup,
      heart: card.conditions,
      allergies: card.allergies,
      cond: conds,
      meds: extras.meds.map((m) => [m.name, m.dose].filter(Boolean).join(" ")),
      doctor: [card.doctorName, card.doctorPhone].filter(Boolean).join(" "),
      hospital: card.hospitalPreference,
      contacts: (card.emergencyContacts || []).slice(0, 2).map((c) => [c.name, c.phone].filter(Boolean).join(" ")),
    }));
  }

  $("#makeQr").addEventListener("click", async () => {
    setStatus("#qrStatus", "");
    let card = null;
    try {
      const r = await fetch("/api/card");
      if (r.ok) card = await r.json();
    } catch (e) { card = null; }
    if (!card) {
      setStatus("#qrStatus", "Save the emergency card first (Emergency card tab).", 5000);
      return;
    }
    const text = buildPayload(card);
    if (text.length > 2300) {
      setStatus("#qrStatus", "Too much information for one QR code. Shorten the medicines or conditions.", 6000);
      return;
    }
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const url = qr.createDataURL(6, 4);
    $("#qrImg").src = url;
    $("#qrDownload").href = url;
    $("#qrOut").classList.remove("hidden");
    setStatus("#qrStatus", "QR code ready. Download or print it.", 3000);
  });

  // ---------- QR: read from an image or the camera ----------
  function decodeCanvas(source, w, h) {
    const sc = Math.min(1, 1200 / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * sc));
    c.height = Math.max(1, Math.round(h * sc));
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    const code = jsQR(d.data, c.width, c.height, { inversionAttempts: "attemptBoth" });
    return code ? code.data : null;
  }

  function decodeFile(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const text = decodeCanvas(img, img.width, img.height);
        URL.revokeObjectURL(url);
        resolve(text);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable")); };
      img.src = url;
    });
  }

  function showQrResult(text) {
    const box = $("#qrResult");
    box.innerHTML = "";
    box.className = "result none";
    box.classList.remove("hidden");
    let obj = null;
    try { obj = JSON.parse(text); } catch (e) { obj = null; }

    const title = document.createElement("span");
    title.className = "risk-tag";
    title.textContent = obj && obj.app === "HEC" ? "EMERGENCY CARD READ" : "QR CONTENTS";
    box.appendChild(title);

    if (!obj || obj.app !== "HEC") {
      const p = document.createElement("p");
      p.style.wordBreak = "break-word";
      p.textContent = text;
      box.appendChild(p);
      return;
    }
    const join = (v) => (Array.isArray(v) ? v.join(", ") : v);
    const rows = [
      ["Name", obj.name], ["Age", obj.age], ["Blood group", obj.blood],
      ["Heart history", obj.heart], ["Conditions", obj.cond], ["Allergies", obj.allergies],
      ["Medicines", obj.meds], ["Doctor", obj.doctor], ["Hospital", obj.hospital],
      ["Contacts", obj.contacts],
    ].filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length));
    const dl = document.createElement("dl");
    dl.className = "card-view";
    rows.forEach(([k, v]) => {
      const dt = document.createElement("dt");
      dt.textContent = k;
      const dd = document.createElement("dd");
      dd.textContent = join(v);
      dl.append(dt, dd);
    });
    box.appendChild(dl);
  }

  $("#qrFile").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await decodeFile(file);
      if (text) showQrResult(text);
      else {
        const box = $("#qrResult");
        box.innerHTML = "";
        box.className = "result none";
        box.classList.remove("hidden");
        box.textContent = "No QR code found in this image. Try a sharper, closer photo.";
      }
    } catch (err) {
      setStatus("#qrStatus", "Could not read this image.", 4000);
    }
    e.target.value = "";
  });

  let stream = null;
  let rafId = 0;
  function stopCam() {
    cancelAnimationFrame(rafId);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    const v = $("#cam");
    v.srcObject = null;
    v.classList.add("hidden");
    $("#camStop").classList.add("hidden");
  }
  async function startCam() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus("#qrStatus", "Camera is not available here. Upload a photo instead.", 5000);
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    } catch (e) {
      setStatus("#qrStatus", "Camera permission was denied or no camera found.", 5000);
      return;
    }
    const v = $("#cam");
    v.srcObject = stream;
    v.classList.remove("hidden");
    $("#camStop").classList.remove("hidden");
    await v.play().catch(() => {});
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const tick = () => {
      if (!stream) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const sc = Math.min(1, 640 / v.videoWidth);
        c.width = Math.round(v.videoWidth * sc);
        c.height = Math.round(v.videoHeight * sc);
        ctx.drawImage(v, 0, 0, c.width, c.height);
        const d = ctx.getImageData(0, 0, c.width, c.height);
        const code = jsQR(d.data, c.width, c.height, { inversionAttempts: "dontInvert" });
        if (code && code.data) {
          stopCam();
          showQrResult(code.data);
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }
  $("#camBtn").addEventListener("click", () => { if (stream) stopCam(); else startCam(); });
  $("#camStop").addEventListener("click", stopCam);

  // ---------- start ----------
  (async function init() {
    await loadExtras();
    renderConds();
    renderRx();
    renderMeds();
    renderDoses();
    checkDue();
    setInterval(checkDue, 30000);
  })();
})();
