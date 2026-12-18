import pandas as pd

# Collect: a week of coffee sales at a small café (made-up numbers).
sales = pd.DataFrame({
    "day": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    "weather": ["rain", "sun", "rain", "sun", "sun", "rain"],
    "cups": [120, 180, None, 175, 190, 110],
})

# Clean: Wednesday's count is missing, so leave that day out.
clean = sales.dropna()

# Explore: how many cups are sold on an average rainy or sunny day?
print(clean.groupby("weather")["cups"].mean())
