<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'কাস্টমার রিফান্ড রিপোর্ট দেখতে GET অনুরোধ পাঠান।');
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
    $where = 'cr.shop_id = :shop_id
              AND cr.refund_date BETWEEN :date_from AND :date_to
              AND (:search_empty = \'\' OR c.customer_name LIKE :customer_search
                   OR c.mobile_number LIKE :mobile_search OR COALESCE(cr.note, \'\') LIKE :note_search)';
    $statement = $pdo->prepare(
        'SELECT cr.id, cr.customer_id, cr.refund_amount, cr.previous_balance, cr.current_balance,
                cr.payment_method, cr.bank_account_id, cr.note, cr.refund_date,
                DATE_FORMAT(cr.created_at, \'%H:%i\') AS refund_time,
                c.customer_name, c.mobile_number,
                ba.bank_name, ba.account_name, ba.account_number,
                u.display_name AS operator_name
         FROM customer_refunds cr
         INNER JOIN customers c ON c.id = cr.customer_id
         LEFT JOIN bank_accounts ba ON ba.id = cr.bank_account_id
         INNER JOIN users u ON u.id = cr.created_by
         WHERE ' . $where . '
         ORDER BY cr.refund_date DESC, cr.created_at DESC, cr.id DESC
         LIMIT 5001'
    );
    $parameters = [
        'shop_id' => $shopId,
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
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
                COALESCE(SUM(cr.refund_amount), 0) AS total_refunds
         FROM customer_refunds cr
         INNER JOIN customers c ON c.id = cr.customer_id
         WHERE ' . $where
    );
    $totals->execute($parameters);
    $summary = $totals->fetch();
    foreach ($rows as &$row) {
        $row['id'] = (int) $row['id'];
        $row['customer_id'] = (int) $row['customer_id'];
        $row['refund_amount'] = round((float) $row['refund_amount'], 2);
        $row['previous_balance'] = round((float) $row['previous_balance'], 2);
        $row['current_balance'] = round((float) $row['current_balance'], 2);
        $row['bank_account_id'] = $row['bank_account_id'] === null ? null : (int) $row['bank_account_id'];
    }
    unset($row);

    respond(200, true, 'কাস্টমার রিফান্ড রিপোর্ট তৈরি হয়েছে।', [
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'rows' => $rows,
        'total_count' => (int) $summary['total_count'],
        'total_refunds' => round((float) $summary['total_refunds'], 2),
        'truncated' => $truncated,
        'limit' => 5000,
    ]);
} catch (PDOException $exception) {
    error_log('Customer refunds report failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'কাস্টমার রিফান্ড রিপোর্ট তৈরি করা যায়নি।');
}
