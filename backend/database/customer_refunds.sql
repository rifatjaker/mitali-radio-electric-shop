-- Run once on existing databases before deploying customer refunds.
CREATE TABLE IF NOT EXISTS customer_refunds (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  shop_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  refund_date DATE NOT NULL,
  refund_amount DECIMAL(12, 2) NOT NULL,
  previous_balance DECIMAL(12, 2) NOT NULL,
  current_balance DECIMAL(12, 2) NOT NULL,
  payment_method ENUM('cash', 'bank') NOT NULL,
  bank_account_id BIGINT UNSIGNED NULL,
  note VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_customer_refunds_shop_date (shop_id, refund_date, id),
  KEY idx_customer_refunds_customer (customer_id),
  KEY idx_customer_refunds_bank_account (bank_account_id),
  CONSTRAINT fk_customer_refunds_shop
    FOREIGN KEY (shop_id) REFERENCES shops (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_customer_refunds_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_customer_refunds_bank_account
    FOREIGN KEY (bank_account_id) REFERENCES bank_accounts (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_customer_refunds_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
