
import pandas as pd
import joblib

from pathlib import Path
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix
)

# Project paths
ml_folder = Path(__file__).resolve().parent
project_folder = ml_folder.parent
dataset_path = project_folder / "heart_dataset.csv"
model_path = ml_folder / "heart_decision_tree.pkl"

# Load dataset
if not dataset_path.exists():
    raise FileNotFoundError(f"Dataset not found: {dataset_path}")

df = pd.read_csv(dataset_path)

FEATURES = [
    "age.1", "sex", "cp", "trestbps", "chol", "fbs",
    "restecg", "thalach", "exang", "oldpeak", "slope", "ca", "thal"
]

required_columns = FEATURES + ["target"]

missing_columns = [
    col for col in required_columns if col not in df.columns
]

if missing_columns:
    raise ValueError(f"Missing columns: {missing_columns}")

df = df[required_columns].copy()

# Convert columns to numeric
for col in required_columns:
    df[col] = pd.to_numeric(df[col], errors="coerce")

# Remove records without a target
df = df.dropna(subset=["target"])

# Convert target into binary classification
df["target"] = (df["target"] > 0).astype(int)

X = df[FEATURES]
y = df["target"]

print("Dataset shape:", df.shape)
print("\nTarget distribution:")
print(y.value_counts())

if y.nunique() != 2:
    raise ValueError("Dataset must contain both target classes.")

# Split data before fitting the imputer
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42,
    stratify=y
)

# Impute missing values and train model
model = Pipeline([
    ("imputer", SimpleImputer(strategy="median")),
    ("classifier", DecisionTreeClassifier(
        max_depth=4,
        min_samples_split=10,
        min_samples_leaf=5,
        class_weight="balanced",
        random_state=42
    ))
])

print("\nTraining Decision Tree model...")

model.fit(X_train, y_train)

# Evaluate
predictions = model.predict(X_test)

accuracy = accuracy_score(y_test, predictions)

print("\n===== MODEL RESULTS =====")
print(f"Accuracy: {accuracy * 100:.2f}%")

print("\nClassification Report:")
print(classification_report(
    y_test,
    predictions,
    zero_division=0
))

print("\nConfusion Matrix:")
print(confusion_matrix(y_test, predictions))

# Save model
joblib.dump(model, model_path)

print("\nModel trained and saved successfully!")
print("Saved location:", model_path)
