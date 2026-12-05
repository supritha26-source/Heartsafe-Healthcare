/* Emergency SOS screen: one screen with call 112, emergency info, contacts, and location sharing.
   Opens from the big SOS button or from the link #sos (so a home-screen shortcut can open it directly). */
(function () {
  const $ = (s) => document.querySelector(s);
  const screen = $("#sosScreen");
  let card = null;
  let extras = { conditions: [], meds: [] };
  let here = null; // { lat, lon, acc }

  async function load() {
    try {
      const r = await fetch("/api/card");
      card = r.ok ? await r.json() : null;
    } catch (e) { card = null; }
    try {
      const r = await fetch("/api/extras");
      if (r.ok) extras = Object.assign({ conditions: [], meds: [] }, await r.json());
    } catch (e) { /* keep defaults */ }
  }

  function field(dl, label, value) {
    if (!value) return;
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    dl.append(dt, dd);
  }

  function renderInfo() {
    const box = $("#sosInfo");
    box.innerHTML = "";
    if (!card) {
      box.textContent = "No emergency card saved yet. Fill in the Emergency card tab first.";
      return;
    }
    const conds = extras.conditions || [];
    const dl = document.createElement("dl");
    dl.className = "sos-dl";
    field(dl, "Patient", card.patientName);
    field(dl, "Age", card.age ? String(card.age) : "");
    field(dl, "Blood group", card.bloodGroup);
    field(dl, "Diabetes", conds.includes("Diabetes") ? "YES" : "Not recorded");
    field(dl, "Heart conditions", card.conditions);
    field(dl, "Other conditions", conds.filter((c) => c !== "Diabetes").concat(extras.otherCond ? [extras.otherCond] : []).join(", "));
    field(dl, "Medicines", [card.medications]
      .concat((extras.meds || []).map((m) => [m.name, m.dose].filter(Boolean).join(" ")))
      .filter(Boolean).join(", "));
    field(dl, "Allergies", card.allergies);
    field(dl, "Doctor", [card.doctorName, card.doctorPhone].filter(Boolean).join(" · "));
    box.appendChild(dl);
  }

  const digitsOnly = (p) => String(p || "").replace(/[^\d+]/g, "");
  function whatsappNumber(p) {
    const d = digitsOnly(p).replace(/^\+/, "");
    return d.length === 10 ? "91" + d : d; // Indian 10-digit numbers get the +91 code
  }

  function message() {
    const name = card ? card.patientName : "Patient";
    const loc = here
      ? "Location: https://maps.google.com/?q=" + here.lat.toFixed(6) + "," + here.lon.toFixed(6)
      : "Location not shared yet.";
    return "EMERGENCY: " + name + " may need urgent help. " + loc + " Sent from HeartSafe.";
  }

  function linkBtn(text, href, cls) {
    const a = document.createElement("a");
    a.className = "sos-btn " + (cls || "");
    a.href = href;
    if (href.startsWith("http")) { a.target = "_blank"; a.rel = "noopener"; }
    a.textContent = text;
    return a;
  }

  function renderContacts() {
    const box = $("#sosContacts");
    box.innerHTML = "";
    const list = ((card && card.emergencyContacts) || []).filter((c) => c.phone);
    if (!list.length) {
      box.textContent = "No emergency contacts saved yet.";
      $("#sosNotify").innerHTML = "";
      return;
    }
    const body = encodeURIComponent(message());
    list.forEach((c) => {
      const wrap = document.createElement("div");
      wrap.className = "sos-contact";
      const who = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = c.name + (c.relation ? " (" + c.relation + ")" : "");
      const num = document.createElement("div");
      num.className = "muted";
      num.textContent = c.phone;
      who.append(strong, num);
      const row = document.createElement("div");
      row.className = "sos-actions";
      row.append(
        linkBtn("Call", "tel:" + digitsOnly(c.phone), "sos-call-small"),
        linkBtn("SMS", "sms:" + digitsOnly(c.phone) + "?body=" + body),
        linkBtn("WhatsApp", "https://wa.me/" + whatsappNumber(c.phone) + "?text=" + body)
      );
      wrap.append(who, row);
      box.appendChild(wrap);
    });

    // Notify every caregiver in one message (works on Android; iPhones may ask for one number at a time)
    const notify = $("#sosNotify");
    notify.innerHTML = "";
    const all = list.map((c) => digitsOnly(c.phone)).join(",");
    notify.appendChild(linkBtn("Message all caregivers", "sms:" + all + "?body=" + body, "sos-notify"));
  }

  function setLoc(msg) { $("#sosLocStatus").textContent = msg; }

  $("#sosLocate").addEventListener("click", () => {
    if (!navigator.geolocation) {
      setLoc("Location is not available on this device. Send the message without it.");
      return;
    }
    setLoc("Getting location... allow the permission prompt if it appears.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        here = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy };
        setLoc("Location found (within about " + Math.round(here.acc) + " m). Now send it to your contacts.");
        renderContacts();
      },
      (err) => setLoc(err.code === 1
        ? "Location permission denied. Allow it in browser settings, or send without location."
        : "Could not get location. Try again outside or send without location."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });

  async function open() {
    screen.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    screen.scrollTop = 0;
    try { history.replaceState(null, "", "#sos"); } catch (e) { /* ignore */ }
    await load();
    renderInfo();
    renderContacts();
  }

  function close() {
    screen.classList.add("hidden");
    document.body.style.overflow = "";
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ }
  }

  $("#sosOpen").addEventListener("click", open);
  $("#sosClose").addEventListener("click", close);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !screen.classList.contains("hidden")) close(); });
  window.addEventListener("hashchange", () => { if (location.hash === "#sos") open(); else if (!screen.classList.contains("hidden")) close(); });
  if (location.hash === "#sos") open();
})();
