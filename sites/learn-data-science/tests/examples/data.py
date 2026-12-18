import pandas as pd

df = pd.DataFrame({
    "name": ["Ana", "Bo", "Cy", "Di"],
    "age": [34, 29, None, 41],
    "city": ["Lund", "Kiruna", "Lund", "Visby"],
    "size": ["M", "S", "L", "M"],
    "joined": ["2024-01-15", "2023-11-02", "2024-03-20", "2022-06-30"],
})

# Tell pandas what the columns really are: a date and an ordered category.
df["joined"] = pd.to_datetime(df["joined"])
df["size"] = pd.Categorical(df["size"], categories=["S", "M", "L"], ordered=True)

print("Rows and columns:", df.shape)
print()
print("Missing values per column:")
print(df.isna().sum())
print()
print("Largest size:", df["size"].max())
print("First to join:", df["joined"].min().date())
print("Mean age (missing value skipped):", round(df["age"].mean(), 1))
