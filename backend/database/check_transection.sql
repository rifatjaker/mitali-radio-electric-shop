SET @from_date = '2026-11-01';
SET @to_date   = '2026-12-01';

SELECT 'sales' AS transaction_type, COUNT(*) AS rows_found
FROM sales WHERE sale_date >= @from_date AND sale_date < @to_date
UNION ALL
SELECT 'purchases', COUNT(*)
FROM purchase_bills WHERE purchase_date >= @from_date AND purchase_date < @to_date
UNION ALL
SELECT 'customer payments', COUNT(*)
FROM customer_payments WHERE created_at >= @from_date AND created_at < @to_date
UNION ALL
SELECT 'supplier payments', COUNT(*)
FROM supplier_payments WHERE created_at >= @from_date AND created_at < @to_date
UNION ALL
SELECT 'customer returns', COUNT(*)
FROM sale_returns WHERE return_date >= @from_date AND return_date < @to_date
UNION ALL
SELECT 'supplier returns', COUNT(*)
FROM supplier_returns WHERE return_date >= @from_date AND return_date < @to_date
UNION ALL
SELECT 'stock adjustments', COUNT(*)
FROM stock_adjustments WHERE adjustment_date >= @from_date AND adjustment_date < @to_date
UNION ALL
SELECT 'warehouse transfers', COUNT(*)
FROM warehouse_stock_transfers WHERE transfer_date >= @from_date AND transfer_date < @to_date;


# ====================================
START TRANSACTION;

DELETE FROM delete_audit_logs;
DELETE FROM quotation_items;
DELETE FROM quotations;

DELETE FROM sale_cost_allocations;
DELETE FROM sale_returns;
DELETE FROM sale_items;
DELETE FROM sales;

DELETE FROM supplier_return_items;
DELETE FROM supplier_returns;

DELETE FROM stock_cost_layers;
DELETE FROM purchase_items;
DELETE FROM purchase_bills;

DELETE FROM warehouse_stock_transfer_items;
DELETE FROM warehouse_stock_transfers;
DELETE FROM stock_adjustments;

DELETE FROM customer_payments;
DELETE FROM supplier_payments;
DELETE FROM warehouse_stock;

UPDATE products
SET current_stock = 0;

UPDATE customers
SET current_balance = COALESCE(opening_balance, 0);

COMMIT;