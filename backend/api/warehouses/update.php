<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'গুদামের তথ্য পরিবর্তন করতে POST অনুরোধ পাঠান।');
}

requireOwner();
$body = requestJson();
$warehouseId = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
if ($warehouseId === false || $warehouseId === null || $warehouseId < 1) {
    respond(422, false, 'সঠিক গুদাম নির্বাচন করুন।');
}
$warehouse = validatedWarehouseDetails($body);
$isActive = filter_var($body['is_active'] ?? true, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
if ($isActive === null) {
    respond(422, false, 'গুদামের সক্রিয়তার स्थिति সঠিক নয়।');
}

try {
    $pdo = database();
    $pdo->beginTransaction();
    $currentQuery = $pdo->prepare(
        'SELECT is_active FROM warehouses WHERE id = :id FOR UPDATE'
    );
    $currentQuery->execute(['id' => $warehouseId]);
    $current = $currentQuery->fetch();
    if (!$current) {
        $pdo->rollBack();
        respond(404, false, 'গুদামটি পাওয়া যায়নি।');
    }
    if ($isActive && !(bool) $current['is_active']) {
        $activeCount = (int) $pdo->query(
            'SELECT COUNT(*) FROM warehouses WHERE is_active = 1'
        )->fetchColumn();
        if ($activeCount >= MAX_WAREHOUSES) {
            $pdo->rollBack();
            respond(409, false, 'সর্বোচ্চ ৬টি গুদাম সক্রিয় রাখা যাবে।');
        }
    }
    $statement = $pdo->prepare(
        'UPDATE warehouses SET warehouse_name = :warehouse_name,
         address = :address, contact_number = :contact_number, is_active = :is_active
         WHERE id = :id'
    );
    $statement->execute($warehouse + ['is_active' => $isActive ? 1 : 0, 'id' => $warehouseId]);
    if ($statement->rowCount() === 0) {
        $check = $pdo->prepare('SELECT id FROM warehouses WHERE id = :id');
        $check->execute(['id' => $warehouseId]);
        if (!$check->fetch()) {
            $pdo->rollBack();
            respond(404, false, 'গুদামটি পাওয়া যায়নি।');
        }
    }
    $pdo->commit();
    respond(200, true, 'গুদামের তথ্য আপডেট হয়েছে।');
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Warehouse update failed: ' . $exception->getMessage());
    respond(500, false, 'গুদামের তথ্য আপডেট করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
