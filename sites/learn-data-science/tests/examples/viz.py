import matplotlib

matplotlib.use("Agg")  # draw to a file instead of opening a window
import matplotlib.pyplot as plt

products = ["A", "B", "C", "D"]
satisfied = [82, 84, 85, 87]  # per cent of customers

fig, ax = plt.subplots()
ax.bar(products, satisfied)
ax.set_ylabel("Satisfied customers (%)")
ax.set_ylim(0, 100)  # bars compare lengths, so the axis starts at zero
ax.set_title("Customer satisfaction by product")
fig.savefig("satisfaction.png")

print("y axis from", ax.get_ylim()[0], "to", ax.get_ylim()[1])
print("number of bars:", len(ax.patches))
