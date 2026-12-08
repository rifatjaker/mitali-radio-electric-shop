<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'ব্যাংক লেনদেন দেখতে GET অনুরোধ পাঠান।');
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

$accountId = null;
if (isset($_GET['bank_account_id']) && $_GET['bank_account_id'] !== '') {
    $accountId = filter_var($_GET['bank_account_id'], FILTER_VALIDATE_INT);
    if ($accountId === false || $accountId === null || $accountId < 1) {
        respond(422, false, 'সঠিক ব্যাংক হিসাব নির্বাচন করুন।');
    }
}
$transactionType = trim((string) ($_GET['transaction_type'] ?? ''));
if ($transactionType !== '' && !in_array($transactionType, ['deposit', 'withdrawal'], true)) {
    respond(422, false, 'জমা অথবা উত্তোলন নির্বাচন করুন।');
}

try {
    $sql = 'SELECT bt.id, bt.bank_account_id, bt.transaction_type, bt.transaction_date,
                   bt.amount, bt.note, bt.created_at, ba.bank_name, ba.account_name,
                   ba.account_number, u.display_name AS created_by_name
            FROM bank_transactions bt
            INNER JOIN bank_accounts ba ON ba.id = bt.bank_account_id
            INNER JOIN users u ON u.id = bt.created_by
            WHERE bt.shop_id = :shop_id
              AND bt.transaction_date BETWEEN :date_from AND :date_to';
    $parameters = [
        'shop_id' => $shopId,
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
    ];
    if ($accountId !== null) {
        $sql .= ' AND bt.bank_account_id = :bank_account_id';
        $parameters['bank_account_id'] = $accountId;
    }
    if ($transactionType !== '') {
        $sql .= ' AND bt.transaction_type = :transaction_type';
        $parameters['transaction_type'] = $transactionType;
    }
    $sql .= ' ORDER BY bt.transaction_date DESC, bt.id DESC';

    $statement = database()->prepare($sql);
    $statement->execute($parameters);
    $transactions = $statement->fetchAll();
    foreach ($transactions as &$transaction) {
        $transaction['id'] = (int) $transaction['id'];
        $transaction['bank_account_id'] = (int) $transaction['bank_account_id'];
        $transaction['amount'] = (float) $transaction['amount'];
    }
    unset($transaction);

    respond(200, true, 'ব্যাংক লেনদেন পাওয়া গেছে।', ['transactions' => $transactions]);
} catch (PDOException $exception) {
    error_log('Bank transactions listing failed: ' . $exception->getMessage());
    respond(500, false, 'ব্যাংক লেনদেন লোড করা যায়নি।');
}
