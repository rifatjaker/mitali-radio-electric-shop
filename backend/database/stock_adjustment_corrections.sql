-- Run once on existing databases before deploying stock correction support.
ALTER TABLE stock_adjustments
  MODIFY adjustment_type ENUM('damage', 'correction_in', 'correction_out') NOT NULL,
  ADD COLUMN unit_cost DECIMAL(12, 2) NULL AFTER quantity;

ALTER TABLE stock_cost_layers
  MODIFY source_type ENUM('opening', 'purchase', 'return', 'transfer', 'adjustment') NOT NULL;
