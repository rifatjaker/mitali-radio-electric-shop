<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'পেন্ডিং মেমো সংরক্ষণ করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'sales');
$shopId = authorizedShopId($user);
$body = requestJson();
$payload = $body['payload'] ?? null;
if (!is_array($payload)) {
    respond(422, false, 'পেন্ডিং মেমোর ডাটা সঠিক নয়।');
}
$title = trim((string) ($body['title'] ?? 'পেন্ডিং বিক্রয়'));
if ($title === '') {
    $title = 'পেন্ডিং বিক্রয়';
}
$title = function_exists('mb_substr') ? mb_substr($title, 0, 255) : substr($title, 0, 255);
$payloadJson = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if ($payloadJson === false) {
    respond(422, false, 'পেন্ডিং মেমোর ডাটা সঠিকভাবে সংরক্ষণ করা যায়নি।');
}

try {
    $pdo = database();
    ensureSaleDraftsTable($pdo);
    $draftId = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
    if ($draftId !== false && $draftId !== null && $draftId > 0) {
        $statement = $pdo->prepare(
            'UPDATE sale_drafts SET title = :title, payload = :payload
             WHERE id = :id AND shop_id = :shop_id'
        );
        $statement->execute([
            'title' => $title,
            'payload' => $payloadJson,
            'id' => $draftId,
            'shop_id' => $shopId,
        ]);
    } else {
        $statement = $pdo->prepare(
            'INSERT INTO sale_drafts (shop_id, title, payload, created_by)
             VALUES (:shop_id, :title, :payload, :created_by)'
        );
        $statement->execute([
            'shop_id' => $shopId,
            'title' => $title,
            'payload' => $payloadJson,
            'created_by' => $user['id'],
        ]);
        $draftId = (int) $pdo->lastInsertId();
    }
    respond(200, true, 'পেন্ডিং মেমো সংরক্ষণ করা হয়েছে।', ['draft_id' => $draftId]);
} catch (Throwable $exception) {
    error_log('Sale draft create failed: ' . $exception->getMessage());
    respond(500, false, 'পেন্ডিং মেমো সংরক্ষণ করা যায়নি।');
}
