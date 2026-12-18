import io

import matplotlib

matplotlib.use("Agg")  # draw to a file instead of opening a window
import pandas as pd

# Normally: orders = pd.read_csv("orders.csv"). Here the file is a string,
# so that the example is complete.
csv = io.StringIO("""order_id,city,product,quantity,unit_price
1,Lund,tea,2,45.0
2,Umeå,coffee,1,89.0
3,Lund,coffee,3,89.0
4,Visby,tea,1,45.0
5,Umeå,tea,,45.0
6,Lund,mug,2,120.0
7,Visby,coffee,2,89.0
""")
orders = pd.read_csv(csv)

# Inspect.
print(orders.head(3))
print("rows, columns:", orders.shape)
print("missing quantity:", orders["quantity"].isna().sum())

# Clean: drop the order without a quantity, then add a column.
orders = orders.dropna(subset=["quantity"])
orders["total"] = orders["quantity"] * orders["unit_price"]

# Filter.
big = orders[orders["total"] > 200]
print("orders over 200:", big["order_id"].tolist())

# Group and aggregate.
by_city = orders.groupby("city")["total"].agg(["count", "sum"]).sort_values("sum", ascending=False)
print(by_city)

# Plot.
ax = by_city["sum"].plot.bar(ylabel="Sales (kr)")
ax.figure.savefig("sales-by-city.png")
