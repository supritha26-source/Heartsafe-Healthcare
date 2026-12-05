const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

// ---------- tiny JSON-file store ----------
function loadStore() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return { card: null, symptomLogs: [] };
  }
}

function saveStore(store) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

// ---------- validation helpers ----------
const str = (v, max = 200) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

function sanitizeCard(body) {
  const contacts = Array.isArray(body.emergencyContacts)
    ? body.emergencyContacts.slice(0, 5).map((c) => ({
        name: str(c && c.name, 100),
        phone: str(c && c.phone, 30),
        relation: str(c && c.relation, 50),
      }))
    : [];

  return {
    patientName: str(body.patientName, 100),
    age: Number.isFinite(Number(body.age)) ? Number(body.age) : null,
    bloodGroup: str(body.bloodGroup, 5),
    conditions: str(body.conditions, 500),
    medications: str(body.medications, 500),
    allergies: str(body.allergies, 300),
    doctorName: str(body.doctorName, 100),
    doctorPhone: str(body.doctorPhone, 30),
    hospitalPreference: str(body.hospitalPreference, 150),
    emergencyContacts: contacts,
    notes: str(body.notes, 500),
    updatedAt: new Date().toISOString(),
  };
}

// ---------- API: emergency card ----------
app.get("/api/card", (req, res) => {
  const { card } = loadStore();
  if (!card) return res.status(404).json({ error: "No emergency card saved yet" });
  res.json(card);
});

app.put("/api/card", (req, res) => {
  const card = sanitizeCard(req.body || {});
  if (!card.patientName) {
    return res.status(400).json({ error: "patientName is required" });
  }
  const store = loadStore();
  store.card = card;
  saveStore(store);
  res.json(card);
});

// ---------- API: emergency steps (static, for caregivers) ----------
const EMERGENCY_STEPS = [
  "Call emergency services immediately (112 in India, or 108 for ambulance).",
  "Keep the person calm, seated or lying down, and loosen tight clothing.",
  "If they are not allergic to aspirin and are conscious, give one aspirin (325 mg) to chew, unless a doctor has said otherwise.",
  "If they stop breathing or become unresponsive, start CPR: firm, fast chest compressions in the centre of the chest.",
  "Use an AED if one is nearby and follow its voice prompts.",
  "Note the time symptoms began and share the emergency card with the paramedics.",
];

app.get("/api/steps", (req, res) => {
  res.json({ steps: EMERGENCY_STEPS, disclaimer: "This is general guidance, not medical advice. Always call emergency services." });
});

// ---------- API: symptom log + calm-mode pre-emergency risk flag ----------
// Rule-based and deliberately conservative. It is a prompt to act, never a diagnosis.
const SYMPTOM_KEYS = ["chestDiscomfort", "shortnessOfBreath", "nausea", "sweating", "armOrJawPain", "dizziness", "fatigue"];

function computeRiskFlag(entry) {
  let score = 0;
  const reasons = [];
  if (entry.chestDiscomfort) { score += 3; reasons.push("chest discomfort or pressure"); }
  if (entry.shortnessOfBreath) { score += 2; reasons.push("shortness of breath"); }
  if (entry.armOrJawPain) { score += 2; reasons.push("pain spreading to arm or jaw"); }
  if (entry.sweating) { score += 1; reasons.push("unusual sweating"); }
  if (entry.nausea) { score += 1; reasons.push("nausea"); }
  if (entry.dizziness) { score += 1; reasons.push("dizziness"); }
  if (entry.fatigue) { score += 1; reasons.push("unusual fatigue"); }

  let level = "none";
  let message = "No warning signs logged.";
  if (score >= 3) {
    level = "emergency";
    message = "Possible heart attack. Call emergency services now and follow the emergency steps.";
  } else if (score >= 1) {
    level = "watch";
    message = "Some warning signs logged. Stay with the person, keep the emergency card ready, and call a doctor. If symptoms worsen, call emergency services.";
  }
  return { level, score, reasons, message };
}

app.post("/api/symptoms", (req, res) => {
  const body = req.body || {};
  const entry = { timestamp: new Date().toISOString() };
  SYMPTOM_KEYS.forEach((k) => (entry[k] = body[k] === true));

  const risk = computeRiskFlag(entry);
  const store = loadStore();
  store.symptomLogs = [{ ...entry, risk }, ...store.symptomLogs].slice(0, 100);
  saveStore(store);

  res.status(201).json({ ...entry, risk });
});

app.get("/api/symptoms", (req, res) => {
  const { symptomLogs } = loadStore();
  res.json(symptomLogs.slice(0, 20));
});

// ---------- health check ----------
app.get("/api/health", (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Heart emergency card running on http://localhost:${PORT}`);
});
