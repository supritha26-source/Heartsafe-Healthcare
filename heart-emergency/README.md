# Heart Emergency Card

Sudden heart attack emergency card for caregivers, with a calm-mode pre-emergency risk flag.

## What it does

- **Emergency card**: save the patient's heart history, medications, allergies, blood group, doctor and emergency contacts once, then show it fast.
- **Emergency steps**: short, clear first-aid actions (call 112/108, aspirin guidance, CPR).
- **Symptom log and risk flag**: caregiver ticks the symptoms they see. The rule-based flag returns `none`, `watch` or `emergency`. It prompts action. It does not diagnose.

## Stack

- Backend: Node.js + Express, JSON-file storage (`data/store.json`)
- Frontend: plain HTML, CSS and JS (no build step)

## Run it

```bash
cd heart-app
npm install
npm start
# open http://localhost:3000
```

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/card` | Get the saved emergency card (404 if none) |
| PUT | `/api/card` | Save the emergency card (`patientName` required) |
| GET | `/api/steps` | Emergency steps and disclaimer |
| POST | `/api/symptoms` | Log symptoms as `{ chestDiscomfort: true, ... }`, returns the risk flag |
| GET | `/api/symptoms` | Last 20 symptom logs |
| GET | `/api/health` | Health check |

### Example

```bash
curl -X POST localhost:3000/api/symptoms \
  -H "Content-Type: application/json" \
  -d '{"chestDiscomfort": true, "shortnessOfBreath": true}'
```

Response includes `risk.level` = `emergency` and the reasons.

## Risk flag logic

Each symptom has a weight (chest discomfort 3, shortness of breath 2, arm or jaw pain 2, others 1).

- Score ≥ 3 → `emergency`: call emergency services now.
- Score 1–2 → `watch`: stay with the person, call a doctor, escalate if worse.
- Score 0 → `none`.

This is a simple, conservative prompt for action, not a medical tool. Real triage belongs to clinicians and emergency services.

## Before a real demo

- Swap the placeholder data for real-looking sample data.
- Confirm the aspirin step with a doctor or the team's medical advisor before presenting it.
- Add a note in the pitch that the ML part would only feed the calm-mode pre-emergency flag.

## Next steps for the hackathon

- Replace the rule-based flag with a small model trained on public data, keeping the same API shape.
- Add offline caching (service worker) so the card works with no network.
- Add a "share card" button that generates a one-page PDF.
