<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'ব্যাংক বিবরণী দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'banking');
$shopId = authorizedShopId($user);

$dateFrom = trim((string) ($_GET['date_from'] ?? ''));
$dateTo = trim((string) ($_GET['date_to'] ?? ''));
$parsedFrom = DateTimeImmutable::createFromFormat('!Y-m-d', $dateFrom);
$parsedTo = DateTimeImmutable::createFromFormat('!Y-m-d', $dateTo);
if (
    !$parsedFrom || $parsedFrom->format('Y-m-d') !== $dateFrom
    || !$parsedTo || $parsedTo->format('Y-m-d') !== $dateTo
    || $dateFrom > $dateTo
) {
    respond(422, false, 'সঠিক তারিখের সীমা নির্বাচন করুন।');
}

$accountId = filter_var($_GET['bank_account_id'] ?? null, FILTER_VALIDATE_INT);
if ($accountId === false || $accountId === null || $accountId < 1) {
    respond(422, false, 'ব্যাংক হিসাব নির্বাচন করুন।');
}
$dateToExclusive = $parsedTo->modify('+1 day')->format('Y-m-d');

try {
    $pdo = database();
    $accountStatement = $pdo->prepare(
        'SELECT ba.id, ba.bank_name, ba.account_name, ba.account_number,
                ba.opening_balance
                  + COALESCE((SELECT SUM(cp.payment_amount)
                              FROM customer_payments cp
                              WHERE cp.shop_id = ba.shop_id
                                AND cp.bank_account_id = ba.id
                                AND cp.payment_method = \'bank\'
                                AND cp.created_at < :customer_date_before), 0)
                  - COALESCE((SELECT SUM(cr.refund_amount)
                              FROM customer_refunds cr
                              WHERE cr.shop_id = ba.shop_id
                                AND cr.bank_account_id = ba.id
                                AND cr.payment_method = \'bank\'
                                AND cr.refund_date < :customer_refund_date_before), 0)
                  - COALESCE((SELECT SUM(sp.payment_amount)
                              FROM supplier_payments sp
                              WHERE sp.shop_id = ba.shop_id
                                AND sp.bank_account_id = ba.id
                                AND sp.payment_method = \'bank\'
                                AND sp.created_at < :supplier_date_before), 0)
                  + COALESCE((SELECT SUM(CASE WHEN bt.transaction_type = \'deposit\'
                                              THEN bt.amount ELSE -bt.amount END)
                              FROM bank_transactions bt
                              WHERE bt.shop_id = ba.shop_id
                                AND bt.bank_account_id = ba.id
                                AND bt.transaction_date < :bank_date_before), 0)
                  AS opening_balance
         FROM bank_accounts ba
         WHERE ba.shop_id = :account_shop_id AND ba.id = :account_id
         LIMIT 1'
    );
    $accountStatement->execute([
        'customer_date_before' => $dateFrom . ' 00:00:00',
        'customer_refund_date_before' => $dateFrom,
        'supplier_date_before' => $dateFrom . ' 00:00:00',
        'bank_date_before' => $dateFrom,
        'account_shop_id' => $shopId,
        'account_id' => $accountId,
    ]);
    $account = $accountStatement->fetch();
    if (!$account) {
        respond(404, false, 'নির্বাচিত ব্যাংক হিসাবটি এই দোকানে পাওয়া যায়নি।');
    }

    $movementStatement = $pdo->prepare(
        'SELECT source_type, id, transaction_date, transaction_type, head, details, amount, created_by_name
         FROM (
            SELECT \'customer_payment\' AS source_type, cp.id, DATE(cp.created_at) AS transaction_date,
                   \'deposit\' AS transaction_type, \'কাস্টমার ব্যাংক আদায়\' AS head,
                   CONCAT(c.customer_name,
                       CASE WHEN cp.note IS NULL OR cp.note = \'\' THEN \'\'
                            ELSE CONCAT(\' · \', cp.note) END) AS details,
                   cp.payment_amount AS amount, u.display_name AS created_by_name, 1 AS source_order
            FROM customer_payments cp
            INNER JOIN customers c ON c.id = cp.customer_id
            INNER JOIN users u ON u.id = cp.created_by
            WHERE cp.shop_id = :customer_shop_id
              AND cp.bank_account_id = :customer_account_id
              AND cp.payment_method = \'bank\'
              AND cp.created_at >= :customer_date_from
              AND cp.created_at < :customer_date_to

            UNION ALL

            SELECT \'supplier_payment\' AS source_type, sp.id, DATE(sp.created_at) AS transaction_date,
                   \'withdrawal\' AS transaction_type, \'সাপ্লায়ার ব্যাংক পেমেন্ট\' AS head,
                   CONCAT(s.supplier_name,
                       CASE WHEN sp.note IS NULL OR sp.note = \'\' THEN \'\'
                            ELSE CONCAT(\' · \', sp.note) END) AS details,
                   sp.payment_amount AS amount, u.display_name AS created_by_name, 2 AS source_order
            FROM supplier_payments sp
            INNER JOIN suppliers s ON s.id = sp.supplier_id
            INNER JOIN users u ON u.id = sp.created_by
            WHERE sp.shop_id = :supplier_shop_id
              AND sp.bank_account_id = :supplier_account_id
              AND sp.payment_method = \'bank\'
              AND sp.created_at >= :supplier_date_from
              AND sp.created_at < :supplier_date_to

            UNION ALL

            SELECT \'customer_refund\' AS source_type, cr.id, cr.refund_date AS transaction_date,
                   \'withdrawal\' AS transaction_type, \'কাস্টমার ব্যাংক রিফান্ড\' AS head,
                   CONCAT(c.customer_name,
                       CASE WHEN cr.note IS NULL OR cr.note = \'\' THEN \'\'
                            ELSE CONCAT(\' · \', cr.note) END) AS details,
                   cr.refund_amount AS amount, u.display_name AS created_by_name, 3 AS source_order
            FROM customer_refunds cr
            INNER JOIN customers c ON c.id = cr.customer_id
            INNER JOIN users u ON u.id = cr.created_by
            WHERE cr.shop_id = :customer_refund_shop_id
              AND cr.bank_account_id = :customer_refund_account_id
              AND cr.payment_method = \'bank\'
              AND cr.refund_date BETWEEN :customer_refund_date_from AND :customer_refund_date_to

            UNION ALL

            SELECT \'bank_transaction\' AS source_type, bt.id, bt.transaction_date,
                   bt.transaction_type,
                   CASE WHEN bt.transaction_type = \'deposit\' THEN \'ব্যাংকে জমা\' ELSE \'ব্যাংক উত্তোলন\' END AS head,
                   COALESCE(bt.note, \'\') AS details,
                   bt.amount, u.display_name AS created_by_name, 4 AS source_order
            FROM bank_transactions bt
            INNER JOIN users u ON u.id = bt.created_by
            WHERE bt.shop_id = :bank_shop_id
              AND bt.bank_account_id = :bank_account_id
              AND bt.transaction_date BETWEEN :bank_date_from AND :bank_date_to
         ) AS bank_movements
         ORDER BY transaction_date ASC, source_order ASC, id ASC'
    );
    $movementStatement->execute([
        'customer_shop_id' => $shopId,
        'customer_account_id' => $accountId,
        'customer_date_from' => $dateFrom . ' 00:00:00',
        'customer_date_to' => $dateToExclusive . ' 00:00:00',
        'customer_refund_shop_id' => $shopId,
        'customer_refund_account_id' => $accountId,
        'customer_refund_date_from' => $dateFrom,
        'customer_refund_date_to' => $dateTo,
        'supplier_shop_id' => $shopId,
        'supplier_account_id' => $accountId,
        'supplier_date_from' => $dateFrom . ' 00:00:00',
        'supplier_date_to' => $dateToExclusive . ' 00:00:00',
        'bank_shop_id' => $shopId,
        'bank_account_id' => $accountId,
        'bank_date_from' => $dateFrom,
        'bank_date_to' => $dateTo,
    ]);

    $openingBalance = round((float) $account['opening_balance'], 2);
    $runningBalance = $openingBalance;
    $totalDeposits = 0.0;
    $totalWithdrawals = 0.0;
    $transactions = [];
    foreach ($movementStatement->fetchAll() as $movement) {
        $amount = (float) $movement['amount'];
        if ($movement['transaction_type'] === 'deposit') {
            $totalDeposits += $amount;
            $runningBalance += $amount;
        } else {
            $totalWithdrawals += $amount;
            $runningBalance -= $amount;
        }

        $transactions[] = [
            'key' => $movement['source_type'] . '-' . $movement['id'],
            'id' => (int) $movement['id'],
            'source_type' => $movement['source_type'],
            'bank_account_id' => (int) $account['id'],
            'transaction_date' => $movement['transaction_date'],
            'transaction_type' => $movement['transaction_type'],
            'head' => $movement['head'],
            'note' => $movement['details'],
            'amount' => round($amount, 2),
            'balance_after' => round($runningBalance, 2),
            'created_by_name' => $movement['created_by_name'],
        ];
    }

    respond(200, true, 'ব্যাংক বিবরণী তৈরি হয়েছে।', [
        'account' => [
            'id' => (int) $account['id'],
            'bank_name' => $account['bank_name'],
            'account_name' => $account['account_name'],
            'account_number' => $account['account_number'],
        ],
        'transactions' => $transactions,
        'summary' => [
            'opening_balance' => $openingBalance,
            'total_deposits' => round($totalDeposits, 2),
            'total_withdrawals' => round($totalWithdrawals, 2),
            'closing_balance' => round($runningBalance, 2),
        ],
    ]);
} catch (PDOException $exception) {
    error_log('Bank statement failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'ব্যাংক বিবরণী তৈরি করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
