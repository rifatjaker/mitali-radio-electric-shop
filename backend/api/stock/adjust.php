<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'স্টক সমন্বয় করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'purchase');
$shopId = authorizedShopId($user);
$body = requestJson();

$productId = filter_var($body['product_id'] ?? null, FILTER_VALIDATE_INT);
if ($productId === false || $productId === null || $productId < 1) {
    respond(422, false, 'সঠিক পণ্য নির্বাচন করুন।');
}

$adjustmentType = (string) ($body['adjustment_type'] ?? '');
if (!in_array($adjustmentType, ['correction_in', 'correction_out'], true)) {
    respond(422, false, 'স্টক বাড়ানো বা কমানো নির্বাচন করুন।');
}

$quantity = trim((string) ($body['quantity'] ?? ''));
if (!preg_match('/^\d{1,9}(?:\.\d{1,3})?$/', $quantity) || (float) $quantity <= 0) {
    respond(422, false, 'সমন্বয়ের পরিমাণ শূন্যের বেশি এবং সর্বোচ্চ ৩ দশমিক ঘরে লিখুন।');
}

$adjustmentDate = trim((string) ($body['adjustment_date'] ?? date('Y-m-d')));
$parsedDate = DateTimeImmutable::createFromFormat('!Y-m-d', $adjustmentDate);
if (!$parsedDate || $parsedDate->format('Y-m-d') !== $adjustmentDate
    || $adjustmentDate > date('Y-m-d')) {
    respond(422, false, 'সঠিক সমন্বয়ের তারিখ লিখুন।');
}

$notes = trim((string) ($body['notes'] ?? ''));
if ($notes === '') {
    respond(422, false, 'স্টক সমন্বয়ের কারণ লিখুন।');
}
if ((function_exists('mb_strlen') ? mb_strlen($notes, 'UTF-8') : strlen($notes)) > 500) {
    respond(422, false, 'কারণ/নোট ৫০০ অক্ষরের মধ্যে লিখুন।');
}

$unitCost = null;
if ($adjustmentType === 'correction_in') {
    $unitCost = trim((string) ($body['unit_cost'] ?? ''));
    if (!preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $unitCost)) {
        respond(422, false, 'বাড়তি স্টকের প্রতি ইউনিট ক্রয়মূল্য সঠিকভাবে লিখুন।');
    }
}

try {
    $pdo = database();
    $pdo->beginTransaction();

    $productQuery = $pdo->prepare(
        'SELECT current_stock FROM products
         WHERE id = :id AND shop_id = :shop_id
         FOR UPDATE'
    );
    $productQuery->execute(['id' => $productId, 'shop_id' => $shopId]);
    $product = $productQuery->fetch();
    if (!$product) {
        $pdo->rollBack();
        respond(422, false, 'নির্বাচিত পণ্য এই দোকানের নয়।');
    }

    if ($adjustmentType === 'correction_out') {
        if ((float) $product['current_stock'] + 0.000001 < (float) $quantity) {
            $pdo->rollBack();
            respond(409, false, 'কমাতে চাওয়া পরিমাণ বর্তমান দোকান স্টকের চেয়ে বেশি।');
        }

        $layerQuery = $pdo->prepare(
            'SELECT id, remaining_quantity
             FROM stock_cost_layers
             WHERE shop_id = :shop_id AND product_id = :product_id
               AND location_type = \'shop\' AND remaining_quantity > 0
             ORDER BY received_date, id
             FOR UPDATE'
        );
        $layerQuery->execute(['shop_id' => $shopId, 'product_id' => $productId]);
        $layers = $layerQuery->fetchAll();
        $quantityLeft = (float) $quantity;
        $layerUpdate = $pdo->prepare(
            'UPDATE stock_cost_layers
             SET remaining_quantity = remaining_quantity - :quantity
             WHERE id = :id AND remaining_quantity >= :minimum_quantity'
        );
        foreach ($layers as $layer) {
            if ($quantityLeft <= 0.000001) {
                break;
            }
            $used = min($quantityLeft, (float) $layer['remaining_quantity']);
            $layerUpdate->execute([
                'quantity' => $used,
                'minimum_quantity' => $used,
                'id' => $layer['id'],
            ]);
            if ($layerUpdate->rowCount() !== 1) {
                $pdo->rollBack();
                respond(409, false, 'স্টকের ক্রয়-দর হিসাব আপডেট করা যায়নি; আবার চেষ্টা করুন।');
            }
            $quantityLeft -= $used;
        }
        if ($quantityLeft > 0.000001) {
            $pdo->rollBack();
            respond(409, false, 'স্টকের ক্রয়-দর হিসাব বর্তমান স্টকের সাথে মিলছে না; স্টক কস্টিং যাচাই করুন।');
        }
    } else {
        $layerInsert = $pdo->prepare(
            'INSERT INTO stock_cost_layers (
                shop_id, product_id, source_type, location_type, received_date,
                initial_quantity, remaining_quantity, unit_cost
             ) VALUES (
                :shop_id, :product_id, \'adjustment\', \'shop\', :received_date,
                :quantity, :remaining_quantity, :unit_cost
             )'
        );
        $layerInsert->execute([
            'shop_id' => $shopId,
            'product_id' => $productId,
            'received_date' => $adjustmentDate,
            'quantity' => $quantity,
            'remaining_quantity' => $quantity,
            'unit_cost' => $unitCost,
        ]);
    }

    $insert = $pdo->prepare(
        'INSERT INTO stock_adjustments (
            shop_id, product_id, adjustment_type, adjustment_date, quantity,
            unit_cost, notes, created_by
         ) VALUES (
            :shop_id, :product_id, :adjustment_type, :adjustment_date, :quantity,
            :unit_cost, :notes, :created_by
         )'
    );
    $insert->execute([
        'shop_id' => $shopId,
        'product_id' => $productId,
        'adjustment_type' => $adjustmentType,
        'adjustment_date' => $adjustmentDate,
        'quantity' => $quantity,
        'unit_cost' => $unitCost,
        'notes' => $notes,
        'created_by' => $user['id'],
    ]);

    $stockOperator = $adjustmentType === 'correction_in' ? '+' : '-';
    $update = $pdo->prepare(
        "UPDATE products SET current_stock = current_stock {$stockOperator} :quantity
         WHERE id = :id AND shop_id = :shop_id"
    );
    $update->execute([
        'quantity' => $quantity,
        'id' => $productId,
        'shop_id' => $shopId,
    ]);

    $pdo->commit();
    $message = $adjustmentType === 'correction_in'
        ? 'স্টক বাড়ানোর সমন্বয় সংরক্ষিত হয়েছে।'
        : 'স্টক কমানোর সমন্বয় সংরক্ষিত হয়েছে।';
    respond(201, true, $message);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Stock correction failed: ' . $exception->getMessage());
    respond(500, false, 'স্টক সমন্বয় সংরক্ষণ করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
