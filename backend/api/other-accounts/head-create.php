<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'হেড সংরক্ষণ করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'banking');
$shopId = authorizedShopId($user);
$input = requestJson();
$headName = trim((string) ($input['head_name'] ?? ''));
$direction = (string) ($input['direction'] ?? '');
$referencesInput = $input['references'] ?? [];
if (!is_array($referencesInput)) {
    $referencesInput = preg_split('/[\r\n,]+/', (string) $referencesInput) ?: [];
}
$references = [];
foreach ($referencesInput as $reference) {
    $reference = trim((string) $reference);
    if ($reference !== '' && mb_strlen($reference) <= 160) {
        $references[$reference] = $reference;
    }
}

if (mb_strlen($headName) < 2 || mb_strlen($headName) > 120) {
    respond(422, false, 'হেডের নাম ২ থেকে ১২০ অক্ষরের মধ্যে লিখুন।');
}
if (!in_array($direction, ['income', 'expense'], true)) {
    respond(422, false, 'জমা বা খরচের দিক নির্বাচন করুন।');
}

try {
    $pdo = database();
    $duplicate = $pdo->prepare(
        'SELECT id FROM other_account_heads
         WHERE shop_id = :shop_id AND direction = :direction AND head_name = :head_name
         LIMIT 1'
    );
    $duplicate->execute(['shop_id' => $shopId, 'direction' => $direction, 'head_name' => $headName]);
    if ($duplicate->fetch()) {
        respond(422, false, 'এই দিকের জন্য একই নামের হেড আগে থেকে আছে।');
    }
    $statement = $pdo->prepare(
        'INSERT INTO other_account_heads (shop_id, direction, head_name, created_by)
         VALUES (:shop_id, :direction, :head_name, :created_by)'
    );
    $statement->execute([
        'shop_id' => $shopId,
        'direction' => $direction,
        'head_name' => $headName,
        'created_by' => $user['id'],
    ]);
    $headId = (int) $pdo->lastInsertId();
    if ($references) {
        $referenceStatement = $pdo->prepare(
            'INSERT INTO other_account_head_references (head_id, reference_name)
             VALUES (:head_id, :reference_name)'
        );
        foreach ($references as $reference) {
            $referenceStatement->execute(['head_id' => $headId, 'reference_name' => $reference]);
        }
    }
    respond(201, true, 'হেড সংরক্ষণ হয়েছে।', ['id' => $headId]);
} catch (PDOException $exception) {
    error_log('Other account head create failed: ' . $exception->getMessage());
    respond(500, false, 'হেড সংরক্ষণ করা যায়নি।');
}
