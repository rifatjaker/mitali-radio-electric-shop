<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'অন্যান্য হিসাবের তথ্য দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'banking');
$shopId = authorizedShopId($user);

try {
    $pdo = database();
    $headsStatement = $pdo->prepare(
        'SELECT id, direction, head_name
         FROM other_account_heads
         WHERE shop_id = :shop_id AND is_active = 1
         ORDER BY direction ASC, head_name ASC'
    );
    $headsStatement->execute(['shop_id' => $shopId]);
    $heads = $headsStatement->fetchAll();
    $headIds = array_column($heads, 'id');
    $referencesByHead = [];
    if ($headIds) {
        $placeholders = implode(',', array_fill(0, count($headIds), '?'));
        $referencesStatement = $pdo->prepare(
            "SELECT head_id, reference_name
             FROM other_account_head_references
             WHERE head_id IN ($placeholders) AND is_active = 1
             ORDER BY reference_name ASC"
        );
        $referencesStatement->execute($headIds);
        foreach ($referencesStatement->fetchAll() as $reference) {
            $referencesByHead[(string) $reference['head_id']][] = $reference['reference_name'];
        }
    }
    foreach ($heads as &$head) {
        $head['references'] = $referencesByHead[(string) $head['id']] ?? [];
    }
    unset($head);

    $transactionsStatement = $pdo->prepare(
        'SELECT oat.id, oat.head_id, oat.direction, oat.entry_date, oat.amount, oat.reference, oat.note,
                oah.head_name
         FROM other_account_transactions oat
         INNER JOIN other_account_heads oah ON oah.id = oat.head_id
         WHERE oat.shop_id = :shop_id
         ORDER BY oat.entry_date DESC, oat.id DESC
         LIMIT 500'
    );
    $transactionsStatement->execute(['shop_id' => $shopId]);

    respond(200, true, 'অন্যান্য হিসাবের তথ্য পাওয়া গেছে।', [
        'heads' => $heads,
        'transactions' => $transactionsStatement->fetchAll(),
    ]);
} catch (PDOException $exception) {
    error_log('Other accounts list failed: ' . $exception->getMessage());
    respond(500, false, 'অন্যান্য হিসাবের তথ্য লোড করা যায়নি।');
}
