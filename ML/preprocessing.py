
def preprocess_patient_data(data):

    cleaned_data = {}

    # Clean patient name
    cleaned_data["name"] = str(
        data.get("name", "Unknown")
    ).strip()

    # Validate age
    try:
        age = int(data.get("age"))

        if age < 0 or age > 120:
            raise ValueError

    except (ValueError, TypeError):
        raise ValueError("Please enter a valid age.")

    cleaned_data["age"] = age

    # Validate health information
    fields = [
        "diabetes",
        "high_bp",
        "heart_history",
        "smoking"
    ]

    for field in fields:

        value = str(
            data.get(field, "no")
        ).strip().lower()

        if value not in ["yes", "no"]:
            raise ValueError(
                f"Invalid value for {field}. Use yes or no."
            )

        cleaned_data[field] = value == "yes"

    # Standardise symptoms
    symptoms = data.get("symptoms", [])

    if not isinstance(symptoms, list):
        raise ValueError("Symptoms must be a list.")

    symptom_aliases = {
        "chest pain": "chest_discomfort",
        "chest discomfort": "chest_discomfort",
        "breathing difficulty": "breathlessness",
        "difficulty breathing": "breathlessness",
        "shortness of breath": "breathlessness",
        "cold sweating": "cold_sweating",
        "sweating": "cold_sweating",
        "fainting": "fainting",
        "nausea": "nausea"
    }

    allowed_symptoms = {
        "chest_discomfort",
        "breathlessness",
        "cold_sweating",
        "fainting",
        "nausea"
    }

    cleaned_data["symptoms"] = []

    for symptom in symptoms:

        symptom = str(symptom).strip().lower()

        symptom = symptom_aliases.get(
            symptom, symptom
        )

        if symptom not in allowed_symptoms:
            raise ValueError(
                f"Unknown symptom: {symptom}"
            )

        if symptom not in cleaned_data["symptoms"]:
            cleaned_data["symptoms"].append(symptom)

    return cleaned_data

