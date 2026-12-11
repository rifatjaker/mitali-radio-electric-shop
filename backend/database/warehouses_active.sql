ALTER TABLE warehouses
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER contact_number,
  ADD INDEX idx_warehouses_active_name (is_active, warehouse_name);
