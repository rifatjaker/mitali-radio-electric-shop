<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'পেন্ডিং মেমো দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'sales');
$shopId = authorizedShopId($user);

try {
    $pdo = database();
    ensureSaleDraftsTable($pdo);
    $statement = $pdo->prepare(
        'SELECT id, title, payload, created_at, updated_at
         FROM sale_drafts
         WHERE shop_id = :shop_id
         ORDER BY updated_at DESC'
    );
    $statement->execute(['shop_id' => $shopId]);
    $drafts = array_map(static function (array $draft): array {
        $draft['payload'] = json_decode((string) $draft['payload'], true);
        return $draft;
    }, $statement->fetchAll());
    respond(200, true, 'পেন্ডিং মেমো পাওয়া গেছে।', ['drafts' => $drafts]);
} catch (Throwable $exception) {
    error_log('Sale drafts list failed: ' . $exception->getMessage());
    respond(500, false, 'পেন্ডিং মেমো লোড করা যায়নি।');
}
