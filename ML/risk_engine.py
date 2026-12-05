
from pathlib import Path
import joblib
import pandas as pd


# Load trained ML model
MODEL_PATH = (
    Path(__file__).resolve().parent
    / "heart_decision_tree.pkl"
)

model = None

if MODEL_PATH.exists():
    model = joblib.load(MODEL_PATH)


# Features expected by the trained model
FEATURES = [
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
    "thal"
]


def analyse_health_factors(data):
    health_factors = []

    if data.get("diabetes"):
        health_factors.append("Diabetes")

    if data.get("high_bp"):
        health_factors.append("High blood pressure")

    if data.get("heart_history"):
        health_factors.append(
            "Previous or known heart condition"
        )

    if data.get("smoking"):
        health_factors.append("Smoking")

    return health_factors


def check_reported_symptoms(data):
    symptoms = data.get("symptoms", [])

    if symptoms:
        return {
            "emergency_alert": True,
            "message": (
                "Concerning symptoms have been reported. "
                "Contact emergency services immediately. "
                "Do not wait for an ML prediction."
            )
        }

    return {
        "emergency_alert": False,
        "message": (
            "No listed symptoms were reported. "
            "This does not rule out a heart problem."
        )
    }


def predict_heart_risk(data):

    if model is None:
        return {
            "success": False,
            "message": "Trained ML model not found."
        }

    # Check for all required features
    missing_features = [
        feature for feature in FEATURES
        if feature not in data or data[feature] is None
        or str(data[feature]).strip() == ""
    ]

    if missing_features:
        return {
            "success": False,
            "message": (
                "Missing required medical measurements: "
                + ", ".join(missing_features)
            )
        }

    try:
        input_values = [
            float(data[feature])
            for feature in FEATURES
        ]

        input_data = pd.DataFrame(
            [input_values],
            columns=FEATURES
        )

        # Check for invalid numeric values
        if input_data.isnull().any().any():
            raise ValueError("Missing medical measurements.")

        prediction = int(model.predict(input_data)[0])

        return {
            "success": True,
            "prediction": prediction,
            "result": (
                "The experimental model produced a positive "
                "classification."
                if prediction == 1
                else "The experimental model produced a negative "
                "classification."
            ),
            "disclaimer": (
                "This experimental model is not clinically validated "
                "and cannot diagnose or rule out heart disease."
            )
        }

    except (ValueError, TypeError) as error:
        return {
            "success": False,
            "message": f"Invalid medical input: {error}"
        }


def assess_health(data):

    health_factors = analyse_health_factors(data)

    symptoms_result = check_reported_symptoms(data)

    # Emergency symptoms always take priority
    if symptoms_result["emergency_alert"]:
        return {
            "health_factors": health_factors,
            "emergency_alert": True,
            "message": symptoms_result["message"],
            "ml_result": None
        }

    # ML runs only when explicitly requested
    ml_result = None

    if data.get("run_ml") is True:
        ml_result = predict_heart_risk(data)

    return {
        "health_factors": health_factors,
        "emergency_alert": False,
        "message": symptoms_result["message"],
        "ml_result": ml_result
    }
