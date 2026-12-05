
import pandas as pd
import joblib

from pathlib import Path
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier
from sklearn.metrics import accuracy_score, classification_report


# Get project folder
ml_folder = Path(__file__).resolve().parent
project_folder = ml_folder.parent

# Dataset path
dataset_path = project_folder / "heart_dataset.csv"

if not dataset_path.exists():
    raise FileNotFoundError(
        f"Dataset not found at: {dataset_path}"
    )

# Load dataset
df = pd.read_csv(dataset_path)

print("Dataset loaded successfully!")
print("Dataset shape:", df.shape)

# Required medical features
features = [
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

required_columns = features + ["target"]

# Check required columns
missing_columns = [
    col for col in required_columns
    if col not in df.columns
]

if missing_columns:
    raise ValueError(
        f"Missing columns in dataset: {missing_columns}"
    )

# Select required columns
df = df[required_columns].copy()

# Convert columns to numeric
for col in required_columns:
    df[col] = pd.to_numeric(df[col], errors="coerce")

# Remove rows without target
df = df.dropna(subset=["target"])

# Convert target into binary classification
# 0 = Original target is 0
# 1 = Original target is greater than 0
df["target"] = (df["target"] > 0).astype(int)

# Remove records with missing medical features
before_cleaning = len(df)
df = df.dropna(subset=features)
removed_records = before_cleaning - len(df)

print("\nIncomplete records removed:", removed_records)
print("Complete records available:", len(df))

# Separate features and target
X = df[features]
y = df["target"]

print("\nTarget distribution:")
print(y.value_counts())

# Check whether both classes exist
if y.nunique() < 2:
    raise ValueError(
        "Dataset must contain both target classes."
    )

# Split dataset
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42,
    stratify=y
)

# Create Decision Tree model
model = DecisionTreeClassifier(
    max_depth=4,
    min_samples_split=10,
    min_samples_leaf=5,
    random_state=42,
    class_weight="balanced"
)

# Train model
print("\nTraining Decision Tree model...")
model.fit(X_train, y_train)

# Evaluate model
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

# Save model
model_path = ml_folder / "heart_decision_tree.pkl"

joblib.dump(model, model_path)

print("\nModel trained and saved successfully!")
print("Saved location:", model_path)

print("\nTraining completed!")
