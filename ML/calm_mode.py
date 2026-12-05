
from preprocessing import preprocess_patient_data
from risk_engine import (
    analyse_health_factors,
    check_reported_symptoms,
    predict_heart_risk
)
from response import generate_response


def calm_mode():

    print("\n===== HEART - CALM MODE =====")
    print("Health Awareness Check-in\n")

    patient_data = {}

    patient_data["name"] = input("Patient name: ")
    patient_data["age"] = input("Patient age: ")

    patient_data["diabetes"] = input("Diabetes? (yes/no): ")
    patient_data["high_bp"] = input("High BP? (yes/no): ")
    patient_data["heart_history"] = input("Heart history? (yes/no): ")
    patient_data["smoking"] = input("Smoking? (yes/no): ")

    print("\nSelect reported symptoms:")
    print("chest_discomfort")
    print("breathlessness")
    print("cold_sweating")
    print("fainting")
    print("nausea")

    symptoms_input = input(
        "\nEnter symptoms separated by commas "
        "(or press Enter for none): "
    )

    if symptoms_input.strip():
        patient_data["symptoms"] = [
            symptom.strip()
            for symptom in symptoms_input.split(",")
        ]
    else:
        patient_data["symptoms"] = []

    try:

        cleaned_data = preprocess_patient_data(
            patient_data
        )

        health_factors = analyse_health_factors(
            cleaned_data
        )

        symptom_result = check_reported_symptoms(
            cleaned_data
        )

        # Do not run an ML assessment without
        # the required clinical measurements.
        ml_result = None

        result = generate_response(
            health_factors,
            symptom_result,
            ml_result
        )

        print("\n===== CALM MODE RESULT =====")
        print("Patient:", cleaned_data["name"])

        print("\n" + result["health_summary"])

        print("\n" + result["message"])

        if result["emergency_alert"]:
            print(
                "\nIMPORTANT: Contact emergency services "
                "immediately. In India, call 112."
            )

        print("\n" + result["disclaimer"])

    except ValueError as error:

        print("\nInput Error:", error)


if __name__ == "__main__":
    calm_mode()
