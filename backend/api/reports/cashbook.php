<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'ক্যাশবুক রিপোর্ট দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'reports');
$shopId = authorizedShopId($user);

$singleDate = array_key_exists('date', $_GET);
if ($singleDate) {
    $dateFrom = trim((string) $_GET['date']);
    $parsedFrom = DateTimeImmutable::createFromFormat('!Y-m-d', $dateFrom);
    if (!$parsedFrom || $parsedFrom->format('Y-m-d') !== $dateFrom) {
        respond(422, false, 'সঠিক তারিখ নির্বাচন করুন।');
    }
    $dateTo = $dateFrom;
    $parsedTo = $parsedFrom;
} else {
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
}
$dateToExclusive = $parsedTo->modify('+1 day')->format('Y-m-d');

try {
    $pdo = database();
    $openingSeedStatement = $pdo->prepare(
        'SELECT balance_date, closing_cash
         FROM cashbook_closing_balances
         WHERE shop_id = :shop_id AND balance_date < :balance_date
         ORDER BY balance_date DESC
         LIMIT 1'
    );
    $openingSeedStatement->execute([
        'shop_id' => $shopId,
        'balance_date' => $dateFrom,
    ]);
    $openingSeed = $openingSeedStatement->fetch() ?: null;

    $closingSeedStatement = $pdo->prepare(
        'SELECT closing_cash
         FROM cashbook_closing_balances
         WHERE shop_id = :shop_id AND balance_date = :balance_date
         LIMIT 1'
    );
    $closingSeedStatement->execute([
        'shop_id' => $shopId,
        'balance_date' => $dateTo,
    ]);
    $closingSeed = $closingSeedStatement->fetch();
    $closingSeed = $closingSeed ? (float) $closingSeed['closing_cash'] : null;

    $statement = $pdo->prepare(
        'SELECT direction, head,
                SUM(CASE WHEN entry_date >= :current_period_from THEN amount ELSE 0 END) AS amount,
                SUM(
                    CASE WHEN entry_date < :opening_period_from
                               AND (:has_opening_seed = 0 OR entry_date > :opening_seed_date)
                         THEN CASE WHEN direction = \'income\' THEN amount ELSE -amount END
                         ELSE 0
                    END
                ) AS opening_delta
         FROM (
            SELECT s.sale_date AS entry_date, \'income\' AS direction,
                   \'নগদ বিক্রয়\' AS head,
                   COALESCE(NULLIF(s.invoice_number, \'\'), CONCAT(\'বিক্রয় #\', s.id)) AS reference,
                   COALESCE(s.customer_name, \'\') AS details,
                   s.payment_received AS amount,
                   NULL AS bank_name, NULL AS account_name
            FROM sales s
            WHERE s.shop_id = :sale_shop_id
              AND s.sale_date < :sale_date_to_exclusive
              AND s.payment_method = \'cash\'
              AND s.payment_received > 0

            UNION ALL

            SELECT s.sale_date AS entry_date, \'expense\' AS direction,
                   \'বিক্রয় ফেরতে নগদ ফেরত\' AS head,
                   COALESCE(NULLIF(s.invoice_number, \'\'), CONCAT(\'বিক্রয় #\', s.id)) AS reference,
                   COALESCE(s.customer_name, \'\') AS details,
                   s.cash_refund_amount AS amount,
                   NULL AS bank_name, NULL AS account_name
            FROM sales s
            WHERE s.shop_id = :refund_shop_id
              AND s.sale_date < :refund_date_to_exclusive
              AND s.payment_method = \'cash\'
              AND s.cash_refund_amount > 0

            UNION ALL

            SELECT DATE(cp.created_at) AS entry_date, \'income\' AS direction,
                   \'কাস্টমার বাকি আদায়\' AS head,
                   CONCAT(\'আদায় #\', cp.id) AS reference,
                   c.customer_name AS details,
                   cp.payment_amount AS amount,
                   NULL AS bank_name, NULL AS account_name
            FROM customer_payments cp
            INNER JOIN customers c ON c.id = cp.customer_id
            WHERE cp.shop_id = :customer_shop_id
              AND cp.created_at < :customer_date_to_exclusive
              AND cp.payment_method = \'cash\'

            UNION ALL

            SELECT DATE(sp.created_at) AS entry_date, \'expense\' AS direction,
                   \'সাপ্লায়ার পেমেন্ট\' AS head,
                   CONCAT(\'পেমেন্ট #\', sp.id) AS reference,
                   s.supplier_name AS details,
                   sp.payment_amount AS amount,
                   NULL AS bank_name, NULL AS account_name
            FROM supplier_payments sp
            INNER JOIN suppliers s ON s.id = sp.supplier_id
            WHERE sp.shop_id = :supplier_shop_id
              AND sp.created_at < :supplier_date_to_exclusive
              AND sp.payment_method = \'cash\'

            UNION ALL

            SELECT bt.transaction_date AS entry_date,
                   CASE WHEN bt.transaction_type = \'deposit\' THEN \'expense\' ELSE \'income\' END AS direction,
                   CASE WHEN bt.transaction_type = \'deposit\' THEN \'ব্যাংকে জমা\' ELSE \'ব্যাংক উত্তোলন\' END AS head,
                   CONCAT(\'ব্যাংক লেনদেন #\', bt.id) AS reference,
                   COALESCE(bt.note, \'\') AS details,
                   bt.amount AS amount,
                   ba.bank_name, ba.account_name
            FROM bank_transactions bt
            INNER JOIN bank_accounts ba ON ba.id = bt.bank_account_id
            WHERE bt.shop_id = :bank_shop_id
              AND bt.transaction_date < :bank_date_to_exclusive
         ) AS cashbook_entries
         GROUP BY direction, head
         ORDER BY amount DESC, head ASC'
    );
    $statement->execute([
        'current_period_from' => $dateFrom,
        'opening_period_from' => $dateFrom,
        'has_opening_seed' => $openingSeed === null ? 0 : 1,
        'opening_seed_date' => $openingSeed['balance_date'] ?? $dateFrom,
        'sale_shop_id' => $shopId,
        'sale_date_to_exclusive' => $dateToExclusive,
        'refund_shop_id' => $shopId,
        'refund_date_to_exclusive' => $dateToExclusive,
        'customer_shop_id' => $shopId,
        'customer_date_to_exclusive' => $dateToExclusive . ' 00:00:00',
        'supplier_shop_id' => $shopId,
        'supplier_date_to_exclusive' => $dateToExclusive . ' 00:00:00',
        'bank_shop_id' => $shopId,
        'bank_date_to_exclusive' => $dateToExclusive,
    ]);
    $entries = $statement->fetchAll();
    $incomeHeads = [];
    $expenseHeads = [];
    $income = 0.0;
    $expense = 0.0;
    $openingBalance = $openingSeed === null ? 0.0 : (float) $openingSeed['closing_cash'];
    foreach ($entries as $entry) {
        $openingBalance += (float) $entry['opening_delta'];
        $amount = (float) $entry['amount'];
        if ($amount <= 0) {
            continue;
        }

        $head = [
            'head' => $entry['head'],
            'amount' => $amount,
        ];
        if ($entry['direction'] === 'income') {
            $income += $head['amount'];
            $incomeHeads[] = $head;
        } else {
            $expense += $head['amount'];
            $expenseHeads[] = $head;
        }
    }
    $openingBalance = round($openingBalance, 2);
    $income = round($income, 2);
    $expense = round($expense, 2);
    $closingBalance = $closingSeed ?? round($openingBalance + $income - $expense, 2);

    respond(200, true, 'ক্যাশবুক রিপোর্ট তৈরি হয়েছে।', [
        'date' => $singleDate ? $dateFrom : null,
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'opening_cash_balance' => $openingBalance,
        'manual_closing_cash' => $closingSeed,
        'income_heads' => $incomeHeads,
        'expense_heads' => $expenseHeads,
        'summary' => [
            'income' => $income,
            'expense' => $expense,
            'net_change' => round($income - $expense, 2),
            'closing_cash' => $closingBalance,
        ],
    ]);
} catch (PDOException $exception) {
    error_log('Cash book report failed: ' . $exception->getMessage());
    respond(500, false, 'ক্যাশবুক রিপোর্ট তৈরি করা যায়নি।');
}
