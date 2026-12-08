<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'দোকান থেকে দোকানে স্টক নিতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
if ($user['role'] !== 'owner') {
    respond(403, false, 'দোকান থেকে দোকানে স্টক স্থানান্তরের অনুমতি শুধু মালিকের আছে।');
}
requirePermission($user, 'purchase');
$sourceShopId = authorizedShopId($user);
$body = requestJson();

$destinationShopId = filter_var($body['destination_shop_id'] ?? null, FILTER_VALIDATE_INT);
if ($destinationShopId === false || $destinationShopId === null || $destinationShopId < 1
    || $destinationShopId === $sourceShopId) {
    respond(422, false, 'অন্য একটি সক্রিয় গন্তব্য দোকান নির্বাচন করুন।');
}

$transferDate = trim((string) ($body['transfer_date'] ?? date('Y-m-d')));
$parsedDate = DateTimeImmutable::createFromFormat('!Y-m-d', $transferDate);
if (!$parsedDate || $parsedDate->format('Y-m-d') !== $transferDate
    || $transferDate > date('Y-m-d')) {
    respond(422, false, 'স্টক স্থানান্তরের সঠিক তারিখ লিখুন।');
}

$notes = trim((string) ($body['notes'] ?? ''));
if ((function_exists('mb_strlen') ? mb_strlen($notes, 'UTF-8') : strlen($notes)) > 500) {
    respond(422, false, 'নোট ৫০০ অক্ষরের মধ্যে লিখুন।');
}
$notes = $notes === '' ? null : $notes;

$items = $body['items'] ?? null;
if (!is_array($items) || count($items) < 1 || count($items) > 100) {
    respond(422, false, 'স্থানান্তরে ১ থেকে ১০০টি পণ্য যোগ করুন।');
}

$validatedItems = [];
$seenProductIds = [];
foreach ($items as $item) {
    if (!is_array($item)) {
        respond(422, false, 'স্থানান্তরের পণ্যের তথ্য সঠিক নয়।');
    }
    $productId = filter_var($item['product_id'] ?? null, FILTER_VALIDATE_INT);
    $quantity = normalizeBengaliDigits(trim((string) ($item['quantity'] ?? '')));
    if ($productId === false || $productId === null || $productId < 1) {
        respond(422, false, 'প্রতিটি সারিতে পণ্য নির্বাচন করুন।');
    }
    if (isset($seenProductIds[$productId])) {
        respond(422, false, 'একই পণ্য একাধিক সারিতে না দিয়ে পরিমাণ এক সারিতে লিখুন।');
    }
    if (!preg_match('/^\d{1,9}(?:\.\d{1,3})?$/', $quantity) || (float) $quantity <= 0) {
        respond(422, false, 'স্থানান্তরের পরিমাণ শূন্যের বেশি এবং সর্বোচ্চ ৩ দশমিক ঘরে লিখুন।');
    }
    $seenProductIds[$productId] = true;
    $validatedItems[] = [
        'product_id' => (int) $productId,
        'quantity' => $quantity,
    ];
}
usort($validatedItems, static fn(array $left, array $right): int => $left['product_id'] <=> $right['product_id']);

try {
    $pdo = database();
    $pdo->beginTransaction();

    $shopCheck = $pdo->prepare(
        'SELECT id FROM shops
         WHERE id IN (:source_shop_id, :destination_shop_id) AND is_active = 1
         ORDER BY id FOR UPDATE'
    );
    $shopCheck->execute([
        'source_shop_id' => $sourceShopId,
        'destination_shop_id' => $destinationShopId,
    ]);
    if (count($shopCheck->fetchAll()) !== 2) {
        $pdo->rollBack();
        respond(422, false, 'উৎস ও গন্তব্য—দুটি দোকানই সক্রিয় হতে হবে।');
    }

    $sourceProductCheck = $pdo->prepare(
        'SELECT id, product_name, NULLIF(TRIM(product_code), \'\') AS product_code,
                brand, unit, current_stock
         FROM products WHERE id = :id AND shop_id = :shop_id FOR UPDATE'
    );
    $destinationProductCheck = $pdo->prepare(
        'SELECT id FROM products
         WHERE shop_id = :shop_id
           AND (
             (:product_code_present IS NOT NULL AND TRIM(product_code) = :product_code_match)
             OR (
               :product_code_absent IS NULL
               AND product_name = :product_name
               AND COALESCE(brand, \'\') = COALESCE(:brand, \'\')
               AND COALESCE(unit, \'\') = COALESCE(:unit, \'\')
             )
           )
         LIMIT 1 FOR UPDATE'
    );
    $sourceLayersQuery = $pdo->prepare(
        'SELECT id, remaining_quantity, unit_cost, received_date
         FROM stock_cost_layers
         WHERE shop_id = :shop_id AND product_id = :product_id
           AND location_type = \'shop\' AND warehouse_id IS NULL
           AND remaining_quantity > 0
         ORDER BY received_date, id FOR UPDATE'
    );
    $validatedItemsWithLayers = [];
    foreach ($validatedItems as $item) {
        $sourceProductCheck->execute([
            'id' => $item['product_id'],
            'shop_id' => $sourceShopId,
        ]);
        $sourceProduct = $sourceProductCheck->fetch();
        if (!$sourceProduct) {
            $pdo->rollBack();
            respond(422, false, 'স্থানান্তরের একটি পণ্য নির্বাচিত উৎস দোকানের নয়।');
        }
        if ((float) $sourceProduct['current_stock'] + 0.000001 < (float) $item['quantity']) {
            $pdo->rollBack();
            respond(409, false, $sourceProduct['product_name'] . ' পণ্যের দোকান স্টক স্থানান্তরের জন্য যথেষ্ট নয়।');
        }

        $destinationProductCheck->execute([
            'shop_id' => $destinationShopId,
            'product_code_present' => $sourceProduct['product_code'],
            'product_code_match' => $sourceProduct['product_code'],
            'product_code_absent' => $sourceProduct['product_code'],
            'product_name' => $sourceProduct['product_name'],
            'brand' => $sourceProduct['brand'],
            'unit' => $sourceProduct['unit'],
        ]);
        $destinationProductId = $destinationProductCheck->fetchColumn();
        if ($destinationProductId === false) {
            $pdo->rollBack();
            respond(
                409,
                false,
                $sourceProduct['product_name'] . ' পণ্যটি গন্তব্য দোকানে নেই। আগে একই পণ্য কোড দিয়ে, অথবা কোড না থাকলে একই নাম, ব্র্যান্ড ও ইউনিট দিয়ে সেটআপ করুন।'
            );
        }

        $sourceLayersQuery->execute([
            'shop_id' => $sourceShopId,
            'product_id' => $item['product_id'],
        ]);
        $layers = $sourceLayersQuery->fetchAll();
        $availableCostQuantity = array_sum(array_map(
            static fn(array $layer): float => (float) $layer['remaining_quantity'],
            $layers
        ));
        if ($availableCostQuantity + 0.000001 < (float) $item['quantity']) {
            $pdo->rollBack();
            respond(409, false, $sourceProduct['product_name'] . ' পণ্যের FIFO ক্রয়দরের স্টক মিলছে না; স্টক কস্টিং মাইগ্রেশন পরীক্ষা করুন।');
        }
        $validatedItemsWithLayers[] = [
            ...$item,
            'destination_product_id' => (int) $destinationProductId,
            'product_name' => $sourceProduct['product_name'],
            'layers' => $layers,
        ];
    }

    $transferInsert = $pdo->prepare(
        'INSERT INTO shop_stock_transfers (
            source_shop_id, destination_shop_id, transfer_date, notes, created_by
         ) VALUES (
            :source_shop_id, :destination_shop_id, :transfer_date, :notes, :created_by
         )'
    );
    $transferInsert->execute([
        'source_shop_id' => $sourceShopId,
        'destination_shop_id' => $destinationShopId,
        'transfer_date' => $transferDate,
        'notes' => $notes,
        'created_by' => $user['id'],
    ]);
    $transferId = (int) $pdo->lastInsertId();

    $transferItemInsert = $pdo->prepare(
        'INSERT INTO shop_stock_transfer_items (
            transfer_id, product_id, destination_product_id, quantity
         ) VALUES (
            :transfer_id, :product_id, :destination_product_id, :quantity
         )'
    );
    $sourceLayerUpdate = $pdo->prepare(
        'UPDATE stock_cost_layers
         SET remaining_quantity = remaining_quantity - :quantity
         WHERE id = :id AND remaining_quantity >= :minimum_quantity'
    );
    $destinationLayerInsert = $pdo->prepare(
        'INSERT INTO stock_cost_layers (
            shop_id, product_id, source_type, location_type, warehouse_id,
            shop_transfer_item_id, received_date, initial_quantity,
            remaining_quantity, unit_cost
         ) VALUES (
            :shop_id, :product_id, \'transfer\', \'shop\', NULL,
            :shop_transfer_item_id, :received_date, :quantity,
            :remaining_quantity, :unit_cost
         )'
    );
    $sourceStockUpdate = $pdo->prepare(
        'UPDATE products SET current_stock = current_stock - :quantity
         WHERE id = :product_id AND shop_id = :shop_id
           AND current_stock >= :minimum_quantity'
    );
    $destinationStockUpdate = $pdo->prepare(
        'UPDATE products SET current_stock = current_stock + :quantity
         WHERE id = :product_id AND shop_id = :shop_id'
    );

    foreach ($validatedItemsWithLayers as $item) {
        $transferItemInsert->execute([
            'transfer_id' => $transferId,
            'product_id' => $item['product_id'],
            'destination_product_id' => $item['destination_product_id'],
            'quantity' => $item['quantity'],
        ]);
        $transferItemId = (int) $pdo->lastInsertId();
        $quantityLeft = (float) $item['quantity'];
        foreach ($item['layers'] as $layer) {
            if ($quantityLeft <= 0.000001) {
                break;
            }
            $movedQuantity = min($quantityLeft, (float) $layer['remaining_quantity']);
            if ($movedQuantity <= 0) {
                continue;
            }
            $sourceLayerUpdate->execute([
                'quantity' => $movedQuantity,
                'minimum_quantity' => $movedQuantity,
                'id' => $layer['id'],
            ]);
            if ($sourceLayerUpdate->rowCount() !== 1) {
                $pdo->rollBack();
                respond(409, false, 'উৎস দোকানের FIFO স্টক আপডেট করা যায়নি; আবার চেষ্টা করুন।');
            }
            $destinationLayerInsert->execute([
                'shop_id' => $destinationShopId,
                'product_id' => $item['destination_product_id'],
                'shop_transfer_item_id' => $transferItemId,
                'received_date' => $layer['received_date'],
                'quantity' => $movedQuantity,
                'remaining_quantity' => $movedQuantity,
                'unit_cost' => $layer['unit_cost'],
            ]);
            $quantityLeft -= $movedQuantity;
        }
        if ($quantityLeft > 0.000001) {
            $pdo->rollBack();
            respond(409, false, 'স্থানান্তরের FIFO ব্যাচের পরিমাণ মিলছে না।');
        }

        $sourceStockUpdate->execute([
            'quantity' => $item['quantity'],
            'minimum_quantity' => $item['quantity'],
            'product_id' => $item['product_id'],
            'shop_id' => $sourceShopId,
        ]);
        if ($sourceStockUpdate->rowCount() !== 1) {
            $pdo->rollBack();
            respond(409, false, 'উৎস দোকানের স্টক আপডেট করা যায়নি; আবার চেষ্টা করুন।');
        }
        $destinationStockUpdate->execute([
            'quantity' => $item['quantity'],
            'product_id' => $item['destination_product_id'],
            'shop_id' => $destinationShopId,
        ]);
        if ($destinationStockUpdate->rowCount() !== 1) {
            $pdo->rollBack();
            respond(409, false, 'গন্তব্য দোকানের স্টক আপডেট করা যায়নি; আবার চেষ্টা করুন।');
        }
    }

    $pdo->commit();
    respond(201, true, 'দোকান থেকে দোকানে স্টক স্থানান্তর হয়েছে।', [
        'transfer' => [
            'id' => $transferId,
            'source_shop_id' => $sourceShopId,
            'destination_shop_id' => $destinationShopId,
            'transfer_date' => $transferDate,
            'item_count' => count($validatedItemsWithLayers),
        ],
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Shop stock transfer failed: ' . $exception->getMessage());
    respond(500, false, 'দোকান থেকে দোকানে স্টক স্থানান্তর করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
