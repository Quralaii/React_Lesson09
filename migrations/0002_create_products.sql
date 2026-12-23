-- Товары, добавленные через форму «Новый товар»: общие для всех устройств.
-- Их остаток, как и у стартовых товаров, лежит в таблице stock.
CREATE TABLE products (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  price REAL NOT NULL CHECK (price >= 0),
  cost REAL NOT NULL CHECK (cost >= 0),
  min_stock INTEGER NOT NULL CHECK (min_stock >= 0),
  expiry_date TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
