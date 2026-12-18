-- A table of orders: one row per order.
CREATE TABLE orders (
  order_id   INTEGER PRIMARY KEY,
  city       TEXT NOT NULL,
  product    TEXT NOT NULL,
  quantity   INTEGER,
  unit_price REAL NOT NULL
);

INSERT INTO orders VALUES
  (1, 'Lund', 'tea', 2, 45.0),
  (2, 'Umeå', 'coffee', 1, 89.0),
  (3, 'Lund', 'coffee', 3, 89.0),
  (4, 'Visby', 'tea', 1, 45.0),
  (5, 'Umeå', 'tea', NULL, 45.0),
  (6, 'Lund', 'mug', 2, 120.0),
  (7, 'Visby', 'coffee', 2, 89.0);

-- Filter: which orders are worth more than 200?
SELECT order_id, city, quantity * unit_price AS total
FROM orders
WHERE quantity * unit_price > 200
ORDER BY order_id;

-- Group and aggregate: orders and sales per city, largest first.
SELECT city, COUNT(*) AS orders, SUM(quantity * unit_price) AS sales
FROM orders
WHERE quantity IS NOT NULL
GROUP BY city
ORDER BY sales DESC;
