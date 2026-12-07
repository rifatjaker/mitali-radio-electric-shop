USE a2techno_mitali_radio_electric;

SET @source_shop_id := 1;
SET @target_shop_2_id := 2;
SET @target_shop_3_id := 3;

-- Confirm these are the intended active shops before running the copy.
SELECT id, shop_name, is_active
FROM shops
WHERE id IN (@source_shop_id, @target_shop_2_id, @target_shop_3_id)
ORDER BY id;

SELECT shop_id, COUNT(*) AS product_count
FROM products
WHERE shop_id IN (@source_shop_id, @target_shop_2_id, @target_shop_3_id)
GROUP BY shop_id
ORDER BY shop_id;

START TRANSACTION;

INSERT INTO products (
    shop_id,
    product_name,
    product_code,
    category,
    brand,
    unit,
    purchase_price,
    sale_price,
    current_stock,
    min_stock,
    tracks_serial_number,
    created_by
)
SELECT
    target_shop.id,
    source_product.product_name,
    source_product.product_code,
    source_product.category,
    source_product.brand,
    source_product.unit,
    source_product.purchase_price,
    source_product.sale_price,
    0,
    source_product.min_stock,
    source_product.tracks_serial_number,
    source_product.created_by
FROM products AS source_product
INNER JOIN shops AS target_shop
    ON target_shop.id IN (@target_shop_2_id, @target_shop_3_id)
   AND target_shop.is_active = 1
WHERE source_product.shop_id = @source_shop_id
  AND (
      source_product.product_code IS NOT NULL
      OR NOT EXISTS (
          SELECT 1
          FROM products AS earlier_product
          WHERE earlier_product.shop_id = source_product.shop_id
            AND earlier_product.product_code IS NULL
            AND earlier_product.id < source_product.id
            AND earlier_product.product_name = source_product.product_name
            AND COALESCE(earlier_product.brand, '') = COALESCE(source_product.brand, '')
            AND COALESCE(earlier_product.unit, '') = COALESCE(source_product.unit, '')
      )
  )
  AND NOT EXISTS (
      SELECT 1
      FROM products AS target_product
      WHERE target_product.shop_id = target_shop.id
        AND (
            (
                source_product.product_code IS NOT NULL
                AND target_product.product_code = source_product.product_code
            )
            OR (
                source_product.product_code IS NULL
                AND target_product.product_name = source_product.product_name
                AND COALESCE(target_product.brand, '') = COALESCE(source_product.brand, '')
                AND COALESCE(target_product.unit, '') = COALESCE(source_product.unit, '')
            )
        )
  );

SET @copied_product_count := ROW_COUNT();

COMMIT;

SELECT @copied_product_count AS copied_product_rows;

SELECT shop_id, COUNT(*) AS product_count
FROM products
WHERE shop_id IN (@source_shop_id, @target_shop_2_id, @target_shop_3_id)
GROUP BY shop_id
ORDER BY shop_id;
