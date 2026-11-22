<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'বকেয়া/পাওনা রিপোর্ট দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'reports');
$shopId = authorizedShopId($user);
$type = trim((string) ($_GET['type'] ?? ''));
if (!in_array($type, ['customer', 'supplier'], true)) {
    respond(422, false, 'কাস্টমার বকেয়া অথবা সাপ্লায়ার পাওনা নির্বাচন করুন।');
}

try {
    $pdo = database();
    if ($type === 'customer') {
        $statement = $pdo->prepare(
            'SELECT id, customer_name AS name, mobile_number, address,
                    ROUND(COALESCE(current_balance, 0), 2) AS due
             FROM customers
             WHERE shop_id = :shop_id AND COALESCE(current_balance, 0) > 0
             ORDER BY current_balance DESC, customer_name, id
             LIMIT 5001'
        );
        $statement->execute(['shop_id' => $shopId]);
        $title = 'কাস্টমার বকেয়া তালিকা';
    } else {
        $statement = $pdo->prepare(
            'SELECT id, name, mobile_number, address, ROUND(current_due, 2) AS due
             FROM (
                 SELECT s.id, s.supplier_name AS name, s.mobile_number, s.address,
                        COALESCE(s.previous_balance, 0)
                            + COALESCE(purchase_totals.amount, 0)
                            - COALESCE(return_totals.amount, 0)
                            - COALESCE(payment_totals.amount, 0) AS current_due
                 FROM suppliers s
                 LEFT JOIN (
                     SELECT supplier_id, SUM(total_amount) AS amount
                     FROM purchase_bills
                     WHERE shop_id = :purchase_shop_id
                     GROUP BY supplier_id
                 ) purchase_totals ON purchase_totals.supplier_id = s.id
                 LEFT JOIN (
                     SELECT sr.supplier_id, SUM(sri.line_total) AS amount
                     FROM supplier_returns sr
                     INNER JOIN supplier_return_items sri ON sri.supplier_return_id = sr.id
                     WHERE sr.shop_id = :return_shop_id
                     GROUP BY sr.supplier_id
                 ) return_totals ON return_totals.supplier_id = s.id
                 LEFT JOIN (
                     SELECT supplier_id, SUM(payment_amount) AS amount
                     FROM supplier_payments
                     WHERE shop_id = :payment_shop_id
                     GROUP BY supplier_id
                 ) payment_totals ON payment_totals.supplier_id = s.id
                 WHERE s.shop_id = :shop_id
             ) supplier_balances
             WHERE current_due > 0
             ORDER BY current_due DESC, name, id
             LIMIT 5001'
        );
        $statement->execute([
            'purchase_shop_id' => $shopId,
            'return_shop_id' => $shopId,
            'payment_shop_id' => $shopId,
            'shop_id' => $shopId,
        ]);
        $title = 'মহাজন পাওনা তালিকা';
    }

    $limit = 5000;
    $records = $statement->fetchAll();
    $truncated = count($records) > $limit;
    if ($truncated) {
        $records = array_slice($records, 0, $limit);
    }

    $totalDue = 0.0;
    foreach ($records as &$record) {
        $record['id'] = (int) $record['id'];
        $record['due'] = round((float) $record['due'], 2);
        $totalDue += $record['due'];
    }
    unset($record);

    respond(200, true, "{$title} তৈরি হয়েছে।", [
        'type' => $type,
        'title' => $title,
        'rows' => $records,
        'summary' => [
            'record_count' => count($records),
            'total_due' => round($totalDue, 2),
        ],
        'limit' => $limit,
        'truncated' => $truncated,
        'generated_at' => date('Y-m-d H:i:s'),
    ]);
} catch (PDOException $exception) {
    error_log('Outstanding balances report failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'বকেয়া/পাওনা রিপোর্ট তৈরি করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
