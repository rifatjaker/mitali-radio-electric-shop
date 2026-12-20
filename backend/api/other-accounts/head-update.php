<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'হেড হালনাগাদ করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'banking');
$shopId = authorizedShopId($user);
$input = requestJson();
$headId = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
$headName = trim((string) ($input['head_name'] ?? ''));
$direction = (string) ($input['direction'] ?? '');
$referencesInput = $input['references'] ?? [];

if (!$headId) respond(422, false, 'সঠিক হেড নির্বাচন করুন।');
if (mb_strlen($headName) < 2 || mb_strlen($headName) > 120) respond(422, false, 'হেডের নাম ২ থেকে ১২০ অক্ষরের মধ্যে লিখুন।');
if (!in_array($direction, ['income', 'expense'], true)) respond(422, false, 'জমা বা খরচের দিক নির্বাচন করুন।');

$references = [];
foreach (is_array($referencesInput) ? $referencesInput : [] as $reference) {
    $reference = trim((string) $reference);
    if ($reference !== '' && mb_strlen($reference) <= 160) $references[$reference] = $reference;
}

try {
    $pdo = database();
    $headStatement = $pdo->prepare('SELECT id FROM other_account_heads WHERE id = :id AND shop_id = :shop_id');
    $headStatement->execute(['id' => $headId, 'shop_id' => $shopId]);
    if (!$headStatement->fetch()) respond(422, false, 'নির্বাচিত হেডটি পাওয়া যায়নি।');

    $duplicate = $pdo->prepare('SELECT id FROM other_account_heads WHERE shop_id = :shop_id AND direction = :direction AND head_name = :head_name AND id <> :id LIMIT 1');
    $duplicate->execute(['shop_id' => $shopId, 'direction' => $direction, 'head_name' => $headName, 'id' => $headId]);
    if ($duplicate->fetch()) respond(422, false, 'এই দিকের জন্য একই নামের হেড আগে থেকে আছে।');

    $pdo->beginTransaction();
    $update = $pdo->prepare('UPDATE other_account_heads SET direction = :direction, head_name = :head_name WHERE id = :id AND shop_id = :shop_id');
    $update->execute(['direction' => $direction, 'head_name' => $headName, 'id' => $headId, 'shop_id' => $shopId]);
    $pdo->prepare('UPDATE other_account_head_references SET is_active = 0 WHERE head_id = :head_id')->execute(['head_id' => $headId]);
    $insert = $pdo->prepare('INSERT INTO other_account_head_references (head_id, reference_name, is_active) VALUES (:head_id, :reference_name, 1) ON DUPLICATE KEY UPDATE is_active = 1');
    foreach ($references as $reference) {
        $insert->execute(['head_id' => $headId, 'reference_name' => $reference]);
    }
    $pdo->commit();
    respond(200, true, 'হেড হালনাগাদ হয়েছে।');
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Other account head update failed: ' . $exception->getMessage());
    respond(500, false, 'হেড হালনাগাদ করা যায়নি।');
}
