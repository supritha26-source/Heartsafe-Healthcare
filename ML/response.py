
def generate_response(
    health_factors,
    symptom_result,
    ml_result=None
):

    result = {
        "health_factors": health_factors,
        "emergency_alert": symptom_result["emergency_alert"],
        "message": symptom_result["message"]
    }

    # Health summary
    if health_factors:
        result["health_summary"] = (
            "The following health factors were reported: "
            + ", ".join(health_factors)
        )
    else:
        result["health_summary"] = (
            "No listed health factors were reported."
        )

    # Include ML result when available
    if ml_result is not None:
        result["ml_result"] = ml_result

    # Emergency guidance
    if result["emergency_alert"]:
        result["message"] = (
            "Emergency symptoms have been reported. "
            "Contact emergency services immediately. "
            "Do not wait for an ML prediction."
        )

    # Medical disclaimer
    result["disclaimer"] = (
        "This is an educational awareness prototype. "
        "The ML model is not clinically validated and "
        "cannot diagnose or rule out heart disease "
        "or a heart attack."
    )

    return result
