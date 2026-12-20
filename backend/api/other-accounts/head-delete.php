<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'হেড মুছতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'banking');
$shopId = authorizedShopId($user);
$input = requestJson();
$headId = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
if (!$headId) respond(422, false, 'সঠিক হেড নির্বাচন করুন।');

try {
    $pdo = database();
    $pdo->beginTransaction();
    $head = $pdo->prepare('SELECT id FROM other_account_heads WHERE id = :id AND shop_id = :shop_id');
    $head->execute(['id' => $headId, 'shop_id' => $shopId]);
    if (!$head->fetch()) {
        $pdo->rollBack();
        respond(422, false, 'নির্বাচিত হেডটি পাওয়া যায়নি।');
    }
    $pdo->prepare('UPDATE other_account_heads SET is_active = 0 WHERE id = :id AND shop_id = :shop_id')
        ->execute(['id' => $headId, 'shop_id' => $shopId]);
    $pdo->prepare('UPDATE other_account_head_references SET is_active = 0 WHERE head_id = :head_id')
        ->execute(['head_id' => $headId]);
    $pdo->commit();
    respond(200, true, 'হেড মুছে ফেলা হয়েছে।');
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Other account head delete failed: ' . $exception->getMessage());
    respond(500, false, 'হেড মুছে ফেলা যায়নি।');
}
