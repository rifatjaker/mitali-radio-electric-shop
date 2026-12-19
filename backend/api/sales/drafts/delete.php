<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'পেন্ডিং মেমো মুছতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'sales');
$shopId = authorizedShopId($user);
$body = requestJson();
$cleanAll = (bool) ($body['clean_all'] ?? false);
if ($cleanAll) {
    try {
        $pdo = database();
        ensureSaleDraftsTable($pdo);
        $statement = $pdo->prepare('DELETE FROM sale_drafts WHERE shop_id = :shop_id');
        $statement->execute(['shop_id' => $shopId]);
        respond(200, true, 'সব পেন্ডিং মেমো মুছে ফেলা হয়েছে।');
    } catch (Throwable $exception) {
        error_log('Sale drafts clean failed: ' . $exception->getMessage());
        respond(500, false, 'পেন্ডিং মেমো পরিষ্কার করা যায়নি।');
    }
}
$draftId = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
if ($draftId === false || $draftId === null || $draftId < 1) {
    respond(422, false, 'সঠিক পেন্ডিং মেমো নির্বাচন করুন।');
}

try {
    $pdo = database();
    ensureSaleDraftsTable($pdo);
    $statement = $pdo->prepare('DELETE FROM sale_drafts WHERE id = :id AND shop_id = :shop_id');
    $statement->execute(['id' => $draftId, 'shop_id' => $shopId]);
    respond(200, true, 'পেন্ডিং মেমো মুছে ফেলা হয়েছে।');
} catch (Throwable $exception) {
    error_log('Sale draft delete failed: ' . $exception->getMessage());
    respond(500, false, 'পেন্ডিং মেমো মুছে ফেলা যায়নি।');
}
