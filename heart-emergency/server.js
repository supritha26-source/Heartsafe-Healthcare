
const express = require("express");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

app.use(express.json({ limit: "2mb" }));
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

  if (!card) {
    return res.status(404).json({
      error: "No emergency card saved yet",
    });
  }

  res.json(card);
});

app.put("/api/card", (req, res) => {
  const card = sanitizeCard(req.body || {});

  if (!card.patientName) {
    return res.status(400).json({
      error: "patientName is required",
    });
  }

  const store = loadStore();
  store.card = card;
  saveStore(store);

  res.json(card);
});

// ---------- API: emergency steps ----------
const EMERGENCY_STEPS = [
  "Call emergency services immediately (112 in India, or 108 for ambulance).",
  "Keep the person calm, seated or lying down, and loosen tight clothing.",
  "Aspirin needs medical verification first: only give it if a doctor or emergency operator advises it, the person is conscious, and they are not allergic to aspirin.",
  "If they stop breathing or become unresponsive, start CPR: firm, fast chest compressions in the centre of the chest.",
  "Use an AED if one is nearby and follow its voice prompts.",
  "Note the time symptoms began and share the emergency card with the paramedics.",
];

app.get("/api/steps", (req, res) => {
  res.json({
    steps: EMERGENCY_STEPS,
    disclaimer: "This is general guidance, not medical advice. Always call emergency services.",
  });
});

// ---------- API: symptom log + calm-mode risk flag ----------
const SYMPTOM_KEYS = [
  "chestDiscomfort",
  "shortnessOfBreath",
  "nausea",
  "sweating",
  "armOrJawPain",
  "dizziness",
  "fatigue",
];

function computeRiskFlag(entry) {
  let score = 0;
  const reasons = [];

  if (entry.chestDiscomfort) {
    score += 3;
    reasons.push("chest discomfort or pressure");
  }

  if (entry.shortnessOfBreath) {
    score += 2;
    reasons.push("shortness of breath");
  }

  if (entry.armOrJawPain) {
    score += 2;
    reasons.push("pain spreading to arm or jaw");
  }

  if (entry.sweating) {
    score += 1;
    reasons.push("unusual sweating");
  }

  if (entry.nausea) {
    score += 1;
    reasons.push("nausea");
  }

  if (entry.dizziness) {
    score += 1;
    reasons.push("dizziness");
  }

  if (entry.fatigue) {
    score += 1;
    reasons.push("unusual fatigue");
  }

  let level = "none";
  let message = "No warning signs logged.";

  if (score >= 3) {
    level = "emergency";
    message =
      "Possible heart attack. Call emergency services now and follow the emergency steps.";
  } else if (score >= 1) {
    level = "watch";
    message =
      "Some warning signs logged. Stay with the person, keep the emergency card ready, and call a doctor. If symptoms worsen, call emergency services.";
  }

  return { level, score, reasons, message };
}

app.post("/api/symptoms", (req, res) => {
  const body = req.body || {};
  const entry = {
    timestamp: new Date().toISOString(),
  };

  SYMPTOM_KEYS.forEach((k) => {
    entry[k] = body[k] === true;
  });

  const risk = computeRiskFlag(entry);
  const store = loadStore();

  store.symptomLogs = [
    { ...entry, risk },
    ...(store.symptomLogs || []),
  ].slice(0, 100);

  saveStore(store);

  res.status(201).json({ ...entry, risk });
});

app.get("/api/symptoms", (req, res) => {
  const { symptomLogs = [] } = loadStore();
  res.json(symptomLogs.slice(0, 20));
});

// ---------- API: experimental ML heart assessment ----------

const ML_SCRIPT = path.join(
  __dirname,
  "..",
  "ML",
  "predict_cli.py"
);

const ML_FEATURES = [
  "age.1",
  "sex",
  "cp",
  "trestbps",
  "chol",
  "fbs",
  "restecg",
  "thalach",
  "exang",
  "oldpeak",
  "slope",
  "ca",
  "thal",
];

const ML_ALLOWED = {
  sex: [0, 1],
  cp: [1, 2, 3, 4],
  fbs: [0, 1],
  restecg: [0, 1, 2],
  exang: [0, 1],
  slope: [1, 2, 3],
  ca: [0, 1, 2, 3],
  thal: [3, 6, 7],
};

app.post("/api/ml-predict", (req, res) => {
  const body = req.body || {};
  const input = {};

  // Check all 13 required model inputs
  for (const feature of ML_FEATURES) {
    const value = body[feature];

    if (
      value === undefined ||
      value === null ||
      value === "" ||
      !Number.isFinite(Number(value))
    ) {
      return res.status(400).json({
        success: false,
        message: `Please provide a valid value for ${feature}.`,
      });
    }

    input[feature] = Number(value);
  }

  // Dataset-based prototype validation
  if (
    !Number.isInteger(input["age.1"]) ||
    input["age.1"] < 29 ||
    input["age.1"] > 77
  ) {
    return res.status(400).json({
      success: false,
      message: "Age must be a whole number from 29 to 77 for this prototype.",
    });
  }

  if (
    !Number.isInteger(input.trestbps) ||
    input.trestbps < 94 ||
    input.trestbps > 200 ||
    !Number.isInteger(input.chol) ||
    input.chol < 126 ||
    input.chol > 564 ||
    !Number.isInteger(input.thalach) ||
    input.thalach < 71 ||
    input.thalach > 202 ||
    input.oldpeak < 0 ||
    input.oldpeak > 6.2
  ) {
    return res.status(400).json({
      success: false,
      message: "One or more measurements are outside the prototype dataset range.",
    });
  }

  // Validate categorical codes
  for (const [feature, allowed] of Object.entries(ML_ALLOWED)) {
    if (!allowed.includes(input[feature])) {
      return res.status(400).json({
        success: false,
        message: `Invalid category code for ${feature}.`,
      });
    }
  }

  // Start Python prediction process
  const python = spawn(
    process.env.PYTHON || "python",
    [ML_SCRIPT],
    {
      cwd: path.join(__dirname, ".."),
    }
  );

  let output = "";
  let errorOutput = "";
  let finished = false;

  const timeout = setTimeout(() => {
    if (finished) return;

    finished = true;
    python.kill();

    res.status(504).json({
      success: false,
      message: "ML prediction timed out.",
    });
  }, 15000);

  python.stdout.on("data", (chunk) => {
    output += chunk.toString();
  });

  python.stderr.on("data", (chunk) => {
    errorOutput += chunk.toString();
  });

  python.on("error", (error) => {
    if (finished) return;

    finished = true;
    clearTimeout(timeout);

    res.status(500).json({
      success: false,
      message: "Could not start Python. Check your Python installation.",
      details: error.message,
    });
  });

  python.on("close", (code) => {
    if (finished) return;

    finished = true;
    clearTimeout(timeout);

    try {
      if (code !== 0) {
        throw new Error(errorOutput || "Python prediction failed.");
      }

      const result = JSON.parse(output);

      if (!result.success) {
        return res.status(400).json(result);
      }

      res.json(result);
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Could not process ML prediction.",
        details: error.message,
      });
    }
  });

  python.stdin.end(JSON.stringify(input));
});

// ---------- API: caregiver extras ----------
const str2 = (v, max) =>
  typeof v === "string" ? v.slice(0, max) : "";

function sanitizeExtras(b) {
  const meds = Array.isArray(b.meds)
    ? b.meds
        .slice(0, 40)
        .map((m) => ({
          id:
            str(m && m.id, 40) ||
            Math.random().toString(36).slice(2, 10),
          name: str(m && m.name, 100),
          dose: str(m && m.dose, 60),
          times: Array.isArray(m && m.times)
            ? m.times
                .filter(
                  (t) =>
                    typeof t === "string" &&
                    /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
                )
                .slice(0, 8)
            : [],
        }))
        .filter((m) => m.name)
    : [];

  const conditions = Array.isArray(b.conditions)
    ? b.conditions
        .filter((c) => typeof c === "string")
        .map((c) => c.slice(0, 60))
        .slice(0, 20)
    : [];

  const rxImage = str2(b.rxImage, 1500000);
  const taken = {};

  if (b.taken && typeof b.taken === "object") {
    Object.keys(b.taken)
      .slice(-14)
      .forEach((day) => {
        if (
          /^\d{4}-\d{2}-\d{2}$/.test(day) &&
          Array.isArray(b.taken[day])
        ) {
          taken[day] = b.taken[day]
            .filter((k) => typeof k === "string")
            .slice(0, 200);
        }
      });
  }

  return {
    conditions,
    otherCond: str(b.otherCond, 200),
    meds,
    rxImage: rxImage.startsWith("data:image/") ? rxImage : "",
    taken,
    updatedAt: new Date().toISOString(),
  };
}

app.get("/api/extras", (req, res) => {
  const { extras } = loadStore();

  res.json(
    extras || {
      conditions: [],
      otherCond: "",
      meds: [],
      rxImage: "",
      taken: {},
    }
  );
});

app.put("/api/extras", (req, res) => {
  const store = loadStore();
  store.extras = sanitizeExtras(req.body || {});
  saveStore(store);

  res.json(store.extras);
});

// ---------- health check ----------
app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

// ---------- start server ----------
app.listen(PORT, () => {
  console.log(
    `Heart emergency card running on http://localhost:${PORT}`
  );
});
