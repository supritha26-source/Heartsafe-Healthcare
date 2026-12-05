
import unittest

from preprocessing import preprocess_patient_data
from risk_engine import (
    analyse_health_factors,
    check_reported_symptoms
)
from response import generate_response


class TestCalmMode(unittest.TestCase):

    def setUp(self):
        self.patient = {
            "name": "Test Patient",
            "age": 45,
            "diabetes": "yes",
            "high_bp": "no",
            "heart_history": "yes",
            "smoking": "no",
            "symptoms": ["chest_discomfort"]
        }

    # Test data preprocessing
    def test_preprocessing(self):
        result = preprocess_patient_data(self.patient)

        self.assertEqual(result["age"], 45)
        self.assertTrue(result["diabetes"])
        self.assertFalse(result["high_bp"])

    # Test invalid age
    def test_invalid_age(self):
        self.patient["age"] = 150

        with self.assertRaises(ValueError):
            preprocess_patient_data(self.patient)

    # Test health factors
    def test_health_factors(self):
        cleaned = preprocess_patient_data(self.patient)

        factors = analyse_health_factors(cleaned)

        self.assertIn("Diabetes", factors)
        self.assertNotIn("High blood pressure", factors)

    # Test emergency symptoms
    def test_emergency_symptoms(self):
        cleaned = preprocess_patient_data(self.patient)

        result = check_reported_symptoms(cleaned)

        self.assertTrue(result["emergency_alert"])

    # Test no reported symptoms
    def test_no_reported_symptoms(self):
        self.patient["symptoms"] = []

        cleaned = preprocess_patient_data(self.patient)

        result = check_reported_symptoms(cleaned)

        self.assertFalse(result["emergency_alert"])

    # Test chest pain conversion
    def test_chest_pain_alias(self):
        self.patient["symptoms"] = ["chest pain"]

        cleaned = preprocess_patient_data(self.patient)

        self.assertEqual(
            cleaned["symptoms"],
            ["chest_discomfort"]
        )

    # Test breathing difficulty conversion
    def test_breathing_difficulty_alias(self):
        self.patient["symptoms"] = ["difficulty breathing"]

        cleaned = preprocess_patient_data(self.patient)

        self.assertEqual(
            cleaned["symptoms"],
            ["breathlessness"]
        )

    # Test cold sweating conversion
    def test_cold_sweating_alias(self):
        self.patient["symptoms"] = ["cold sweating"]

        cleaned = preprocess_patient_data(self.patient)

        self.assertEqual(
            cleaned["symptoms"],
            ["cold_sweating"]
        )

    # Test response generation
    def test_response_generation(self):
        cleaned = preprocess_patient_data(self.patient)

        factors = analyse_health_factors(cleaned)
        symptoms = check_reported_symptoms(cleaned)

        result = generate_response(factors, symptoms)

        self.assertIn("health_factors", result)
        self.assertIn("message", result)
        self.assertIn("disclaimer", result)


if __name__ == "__main__":
    unittest.main()
