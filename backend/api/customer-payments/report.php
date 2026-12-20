<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'বাকি আদায় রিপোর্ট দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'reports');
$shopId = authorizedShopId($user);
$today = date('Y-m-d');
$dateFrom = trim((string) ($_GET['date_from'] ?? date('Y-m-01')));
$dateTo = trim((string) ($_GET['date_to'] ?? $today));
$search = trim((string) ($_GET['search'] ?? ''));
$parsedFrom = DateTimeImmutable::createFromFormat('!Y-m-d', $dateFrom);
$parsedTo = DateTimeImmutable::createFromFormat('!Y-m-d', $dateTo);

if (
    !$parsedFrom || $parsedFrom->format('Y-m-d') !== $dateFrom
    || !$parsedTo || $parsedTo->format('Y-m-d') !== $dateTo
    || $dateFrom > $dateTo
    || (function_exists('mb_strlen') ? mb_strlen($search, 'UTF-8') : strlen($search)) > 120
) {
    respond(422, false, 'সঠিক তারিখ বা অনুসন্ধানের তথ্য দিন।');
}

try {
    $pdo = database();
    $where = 'cp.shop_id = :shop_id
              AND cp.created_at >= :date_from
              AND cp.created_at < DATE_ADD(:date_to, INTERVAL 1 DAY)
              AND (:search_empty = \'\' OR c.customer_name LIKE :customer_search
                   OR c.mobile_number LIKE :mobile_search OR COALESCE(cp.note, \'\') LIKE :note_search)';
    $statement = $pdo->prepare(
        'SELECT cp.id, cp.customer_id, cp.payment_amount, cp.discount_amount,
                cp.previous_due, cp.current_due, cp.payment_method, cp.bank_account_id, cp.note,
                DATE(cp.created_at) AS payment_date,
                DATE_FORMAT(cp.created_at, \'%H:%i\') AS payment_time,
                c.customer_name, c.mobile_number,
                ba.bank_name, ba.account_name, ba.account_number,
                u.display_name AS operator_name
         FROM customer_payments cp
         INNER JOIN customers c ON c.id = cp.customer_id
         LEFT JOIN bank_accounts ba ON ba.id = cp.bank_account_id
         INNER JOIN users u ON u.id = cp.created_by
         WHERE ' . $where . '
         ORDER BY cp.created_at DESC, cp.id DESC
         LIMIT 5001'
    );
    $parameters = [
        'shop_id' => $shopId,
        'date_from' => $dateFrom . ' 00:00:00',
        'date_to' => $dateTo . ' 00:00:00',
        'search_empty' => $search,
        'customer_search' => '%' . $search . '%',
        'mobile_search' => '%' . $search . '%',
        'note_search' => '%' . $search . '%',
    ];
    $statement->execute($parameters);
    $rows = $statement->fetchAll();
    $truncated = count($rows) > 5000;
    if ($truncated) {
        $rows = array_slice($rows, 0, 5000);
    }

    $totals = $pdo->prepare(
        'SELECT COUNT(*) AS total_count,
                COALESCE(SUM(cp.payment_amount), 0) AS total_payments,
                COALESCE(SUM(cp.discount_amount), 0) AS total_discounts
         FROM customer_payments cp
         INNER JOIN customers c ON c.id = cp.customer_id
         WHERE ' . $where
    );
    $totals->execute($parameters);
    $summary = $totals->fetch();
    foreach ($rows as &$row) {
        $row['id'] = (int) $row['id'];
        $row['customer_id'] = (int) $row['customer_id'];
        $row['payment_amount'] = round((float) $row['payment_amount'], 2);
        $row['discount_amount'] = round((float) $row['discount_amount'], 2);
        $row['previous_due'] = $row['previous_due'] === null ? null : (float) $row['previous_due'];
        $row['current_due'] = $row['current_due'] === null ? null : (float) $row['current_due'];
        $row['bank_account_id'] = $row['bank_account_id'] === null ? null : (int) $row['bank_account_id'];
    }
    unset($row);

    respond(200, true, 'বাকি আদায় রিপোর্ট তৈরি হয়েছে।', [
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'rows' => $rows,
        'total_count' => (int) $summary['total_count'],
        'total_payments' => round((float) $summary['total_payments'], 2),
        'total_discounts' => round((float) $summary['total_discounts'], 2),
        'truncated' => $truncated,
        'limit' => 5000,
    ]);
} catch (PDOException $exception) {
    error_log('Customer payments report failed: ' . $exception->getMessage());
    respond(500, false, 'বাকি আদায় রিপোর্ট তৈরি করা যায়নি।');
}
