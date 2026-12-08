-- Run once on existing databases before deploying the stock-transfer module.
CREATE TABLE IF NOT EXISTS shop_stock_transfers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source_shop_id BIGINT UNSIGNED NOT NULL,
  destination_shop_id BIGINT UNSIGNED NOT NULL,
  transfer_date DATE NOT NULL,
  notes VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_shop_stock_transfers_source_date (source_shop_id, transfer_date),
  KEY idx_shop_stock_transfers_destination_date (destination_shop_id, transfer_date),
  CONSTRAINT fk_shop_stock_transfers_source_shop
    FOREIGN KEY (source_shop_id) REFERENCES shops (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_shop_stock_transfers_destination_shop
    FOREIGN KEY (destination_shop_id) REFERENCES shops (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_shop_stock_transfers_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shop_stock_transfer_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  transfer_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  destination_product_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(12, 3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_shop_stock_transfer_items_transfer (transfer_id),
  KEY idx_shop_stock_transfer_items_product (product_id),
  KEY idx_shop_stock_transfer_items_destination_product (destination_product_id),
  CONSTRAINT fk_shop_stock_transfer_items_transfer
    FOREIGN KEY (transfer_id) REFERENCES shop_stock_transfers (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_shop_stock_transfer_items_product
    FOREIGN KEY (product_id) REFERENCES products (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_shop_stock_transfer_items_destination_product
    FOREIGN KEY (destination_product_id) REFERENCES products (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE stock_cost_layers
  ADD COLUMN shop_transfer_item_id BIGINT UNSIGNED NULL AFTER transfer_item_id,
  ADD KEY idx_stock_cost_layers_shop_transfer_item (shop_transfer_item_id),
  ADD CONSTRAINT fk_stock_cost_layers_shop_transfer_item
    FOREIGN KEY (shop_transfer_item_id) REFERENCES shop_stock_transfer_items (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;
