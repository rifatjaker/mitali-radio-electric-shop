-- Run once on existing databases before deploying the Other Accounts module.
CREATE TABLE IF NOT EXISTS other_account_heads (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  shop_id BIGINT UNSIGNED NOT NULL,
  direction ENUM('income', 'expense') NOT NULL,
  head_name VARCHAR(120) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_other_account_heads (shop_id, direction, head_name),
  KEY idx_other_account_heads_shop (shop_id, direction, is_active),
  CONSTRAINT fk_other_account_heads_shop FOREIGN KEY (shop_id) REFERENCES shops (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_other_account_heads_created_by FOREIGN KEY (created_by) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS other_account_head_references (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  head_id BIGINT UNSIGNED NOT NULL,
  reference_name VARCHAR(160) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_other_account_head_reference (head_id, reference_name),
  KEY idx_other_account_head_references_head (head_id, is_active),
  CONSTRAINT fk_other_account_head_references_head FOREIGN KEY (head_id) REFERENCES other_account_heads (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS other_account_transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  shop_id BIGINT UNSIGNED NOT NULL,
  head_id BIGINT UNSIGNED NOT NULL,
  direction ENUM('income', 'expense') NOT NULL,
  entry_date DATE NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  reference VARCHAR(160) NULL,
  note VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_other_account_transactions_shop_date (shop_id, entry_date, id),
  KEY idx_other_account_transactions_head (head_id),
  CONSTRAINT fk_other_account_transactions_shop FOREIGN KEY (shop_id) REFERENCES shops (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_other_account_transactions_head FOREIGN KEY (head_id) REFERENCES other_account_heads (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_other_account_transactions_created_by FOREIGN KEY (created_by) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
