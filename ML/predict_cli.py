
import sys
import json

from risk_engine import predict_heart_risk, FEATURES


def main():
    try:
        # Read input sent by the Node.js backend
        data = json.load(sys.stdin)

        # Check whether all required features are provided
        missing = [
            feature for feature in FEATURES
            if feature not in data or data[feature] is None
        ]

        if missing:
            print(json.dumps({
                "success": False,
                "message": "Missing inputs: " + ", ".join(missing)
            }))
            return

        # Convert input values into numbers
        cleaned = {
            feature: float(data[feature])
            for feature in FEATURES
        }

        # Run the trained ML model
        result = predict_heart_risk(cleaned)

        # Send prediction back to Node.js
        print(json.dumps(result))

    except Exception as error:
        print(json.dumps({
            "success": False,
            "message": str(error)
        }))


if __name__ == "__main__":
    main()
