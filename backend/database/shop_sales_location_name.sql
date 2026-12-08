-- Run once on existing databases before deploying the sales-location setting.
ALTER TABLE shops
  ADD COLUMN sale_location_name VARCHAR(180) NULL AFTER shop_name;

UPDATE shops
SET sale_location_name = shop_name
WHERE sale_location_name IS NULL OR TRIM(sale_location_name) = '';

ALTER TABLE shops
  MODIFY sale_location_name VARCHAR(180) NOT NULL DEFAULT 'দোকান';
