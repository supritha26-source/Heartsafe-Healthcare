
const $ = (sel) => document.querySelector(sel);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// ---------- emergency steps ----------
async function loadSteps() {
  const { steps, disclaimer } = await api("/api/steps");
  $("#steps").innerHTML = steps.map((s) => `<li>${esc(s)}</li>`).join("");
  $("#disclaimer").textContent = disclaimer;
}

// ---------- contacts ----------
function addContactRow(c = {}) {
  const wrap = document.createElement("div");
  wrap.className = "contact";
  wrap.innerHTML = `
    <input placeholder="Name" value="${esc(c.name)}" data-k="name" maxlength="100" />
    <input placeholder="Phone" value="${esc(c.phone)}" data-k="phone" maxlength="30" />
    <input placeholder="Relation" value="${esc(c.relation)}" data-k="relation" maxlength="50" />
    <button type="button" class="btn" aria-label="Remove contact">✕</button>`;
  wrap.querySelector("button").onclick = () => wrap.remove();
  $("#contacts").appendChild(wrap);
}

function readContacts() {
  return [...document.querySelectorAll("#contacts .contact")].map((row) => ({
    name: row.querySelector('[data-k="name"]').value,
    phone: row.querySelector('[data-k="phone"]').value,
    relation: row.querySelector('[data-k="relation"]').value,
  }));
}

$("#addContact").onclick = () => {
  if (document.querySelectorAll("#contacts .contact").length >= 5) return;
  addContactRow();
};

// ---------- card: load, save, view ----------
async function loadCard() {
  try {
    const card = await api("/api/card");
    const form = $("#cardForm");
    for (const [k, v] of Object.entries(card)) {
      if (form.elements[k] && k !== "emergencyContacts") form.elements[k].value = v ?? "";
    }
    (card.emergencyContacts || []).forEach(addContactRow);
    renderCard(card);
  } catch {
    addContactRow();
  }
}

function renderCard(card) {
  const rows = [
    ["Patient", card.patientName],
    ["Age", card.age],
    ["Blood group", card.bloodGroup],
    ["Heart conditions", card.conditions],
    ["Medications", card.medications],
    ["Allergies", card.allergies],
    ["Doctor", [card.doctorName, card.doctorPhone].filter(Boolean).join(" · ")],
    ["Preferred hospital", card.hospitalPreference],
    ["Notes", card.notes],
  ];
  const contacts = (card.emergencyContacts || [])
    .map((c) => `${esc(c.name)} (${esc(c.relation)}): ${esc(c.phone)}`)
    .join("<br>");
  rows.push(["Emergency contacts", contacts]);

  $("#cardView").innerHTML =
    `<h2>Emergency card</h2><dl>` +
    rows
      .filter(([, v]) => v !== "" && v !== null && v !== undefined)
      .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${k === "Emergency contacts" ? v : esc(v)}</dd>`)
      .join("") +
    `</dl>`;
}

$("#cardForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  const body = Object.fromEntries(new FormData(f).entries());
  body.emergencyContacts = readContacts();
  $("#saveStatus").textContent = "Saving…";
  try {
    const card = await api("/api/card", { method: "PUT", body: JSON.stringify(body) });
    renderCard(card);
    $("#saveStatus").textContent = "Saved ✓";
  } catch (err) {
    $("#saveStatus").textContent = err.message;
  }
};

$("#showCardBtn").onclick = async () => {
  try {
    const card = await api("/api/card");
    renderCard(card);
    $("#cardView").classList.remove("hidden");
    $("#cardView").scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    alert(err.message + ". Fill in the card below first.");
  }
};

// ---------- symptoms + risk flag ----------
function showRisk(risk) {
  const box = $("#riskResult");
  box.className = `result ${risk.level}`;
  box.classList.remove("hidden");
  const reasons = risk.reasons.length
    ? `<ul>${risk.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`
    : "";
  box.innerHTML = `<span class="risk-tag">${esc(risk.level.toUpperCase())}</span><br><strong>${esc(risk.message)}</strong>${reasons}`;

  const alert = $("#alert");
  if (risk.level === "emergency") {
    $("#alertTitle").textContent = "Possible heart attack";
    $("#alertMsg").textContent = "Call emergency services now. Follow the steps below.";
    alert.classList.remove("hidden");
  } else {
    alert.classList.add("hidden");
  }
}

const LEVEL_LABEL = { emergency: "EMERGENCY", watch: "WATCH", none: "NONE" };

function renderLogs(logs, error) {
  const list = $("#logs");
  list.innerHTML = "";
  if (error) {
    list.innerHTML = `<li class="muted">Could not load the log: ${esc(error)}</li>`;
    return;
  }
  if (!logs.length) {
    list.innerHTML = `<li class="muted">No logs yet. Tick symptoms above and press "Check and log".</li>`;
    return;
  }
  list.innerHTML = logs
    .map((l) => {
      const level = (l.risk && l.risk.level) || "none";
      const reasons = l.risk && l.risk.reasons && l.risk.reasons.length
        ? l.risk.reasons.join(", ")
        : "no symptoms ticked";
      return `<li class="log-entry ${esc(level)}">
        <span class="risk-tag">${esc(LEVEL_LABEL[level] || level.toUpperCase())}</span>
        <div><strong>${esc(new Date(l.timestamp).toLocaleString())}</strong></div>
        <div class="muted">${esc(reasons)}</div>
      </li>`;
    })
    .join("");
}

$("#symptomForm").onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target;
  const body = {};
  new FormData(form).forEach((_, k) => (body[k] = true));
  try {
    const entry = await api("/api/symptoms", { method: "POST", body: JSON.stringify(body) });
    showRisk(entry.risk);
    form.reset();
    await loadLogs();
  } catch (err) {
    const box = $("#riskResult");
    box.className = "result watch";
    box.classList.remove("hidden");
    box.textContent = "Could not save this log: " + err.message;
  }
};

async function loadLogs() {
  try {
    renderLogs(await api("/api/symptoms"));
  } catch (err) {
    renderLogs([], err.message);
  }
}

// ---------- boot ----------
loadSteps();
loadCard();
loadLogs();

// ---------- experimental ML assessment ----------
const mlForm = $("#mlForm");

if (mlForm) {
  mlForm.onsubmit = async (e) => {
    e.preventDefault();

    const button = $("#mlSubmit");
    const resultBox = $("#mlResult");

    const formData = new FormData(mlForm);
    const body = {};

    for (const [key, value] of formData.entries()) {
      body[key] = Number(value);
    }

    button.disabled = true;
    button.textContent = "Running model...";

    resultBox.className = "result";
    resultBox.classList.remove("hidden");
    resultBox.textContent = "Running experimental assessment...";

    try {
      const result = await api("/api/ml-predict", {
        method: "POST",
        body: JSON.stringify(body)
      });

      if (!result.success) {
        throw new Error(result.message || "Prediction failed");
      }

      const heading = result.prediction === 1
        ? "Positive classification"
        : "Negative classification";

      resultBox.className = "result";
      resultBox.classList.remove("hidden");

      resultBox.innerHTML = `
        <strong>${esc(heading)}</strong>
        <p>${esc(result.result)}</p>
        <p>${esc(result.disclaimer)}</p>
      `;

    } catch (error) {
      resultBox.className = "result watch";
      resultBox.classList.remove("hidden");
      resultBox.textContent = "ML assessment failed: " + error.message;

    } finally {
      button.disabled = false;
      button.textContent = "Run Experimental ML Assessment";
    }
  };
}
