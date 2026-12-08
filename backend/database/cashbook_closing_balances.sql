-- Run once on existing databases before deploying manual cashbook closing balances.
CREATE TABLE IF NOT EXISTS cashbook_closing_balances (
  shop_id BIGINT UNSIGNED NOT NULL,
  balance_date DATE NOT NULL,
  closing_cash DECIMAL(12, 2) NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  updated_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (shop_id, balance_date),
  KEY idx_cashbook_closing_created_by (created_by),
  KEY idx_cashbook_closing_updated_by (updated_by),
  CONSTRAINT fk_cashbook_closing_shop
    FOREIGN KEY (shop_id) REFERENCES shops (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_cashbook_closing_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_cashbook_closing_updated_by
    FOREIGN KEY (updated_by) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
