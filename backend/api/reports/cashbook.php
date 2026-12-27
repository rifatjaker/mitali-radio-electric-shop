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
        'SELECT source_type, direction, head, reference,
                SUM(CASE WHEN entry_date >= :current_period_from THEN amount ELSE 0 END) AS amount,
                SUM(
                    CASE WHEN entry_date < :opening_period_from
                               AND (:has_opening_seed = 0 OR entry_date > :opening_seed_date)
                         THEN CASE WHEN direction = \'income\' THEN amount ELSE -amount END
                         ELSE 0
                    END
                ) AS opening_delta
         FROM (
            SELECT s.sale_date AS entry_date, \'standard\' AS source_type, \'income\' AS direction,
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

            SELECT s.sale_date AS entry_date, \'standard\' AS source_type, \'expense\' AS direction,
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

            SELECT DATE(cp.created_at) AS entry_date, \'standard\' AS source_type, \'income\' AS direction,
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

            SELECT cr.refund_date AS entry_date, \'standard\' AS source_type, \'expense\' AS direction,
                   \'কাস্টমারকে নগদ ফেরত\' AS head,
                   CONCAT(\'রিফান্ড #\', cr.id) AS reference,
                   CONCAT(c.customer_name,
                       CASE WHEN cr.note IS NULL OR cr.note = \'\' THEN \'\'
                            ELSE CONCAT(\' · \', cr.note) END) AS details,
                   cr.refund_amount AS amount,
                   NULL AS bank_name, NULL AS account_name
            FROM customer_refunds cr
            INNER JOIN customers c ON c.id = cr.customer_id
            WHERE cr.shop_id = :customer_refund_shop_id
              AND cr.refund_date < :customer_refund_date_to_exclusive
              AND cr.payment_method = \'cash\'

            UNION ALL

            SELECT DATE(sp.created_at) AS entry_date, \'standard\' AS source_type, \'expense\' AS direction,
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

            SELECT oat.entry_date AS entry_date, \'other\' AS source_type, oat.direction AS direction,
                   oah.head_name AS head,
                   COALESCE(NULLIF(oat.reference, \'\'), CONCAT(\'অন্যান্য হিসাব #\', oat.id)) AS reference,
                   COALESCE(oat.note, \'\') AS details,
                   oat.amount AS amount,
                   NULL AS bank_name, NULL AS account_name
            FROM other_account_transactions oat
            INNER JOIN other_account_heads oah ON oah.id = oat.head_id
            WHERE oat.shop_id = :other_account_shop_id
              AND oat.entry_date < :other_account_date_to_exclusive

            UNION ALL

            SELECT bt.transaction_date AS entry_date, \'standard\' AS source_type,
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
         GROUP BY source_type, direction, head, reference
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
        'customer_refund_shop_id' => $shopId,
        'customer_refund_date_to_exclusive' => $dateToExclusive,
        'supplier_shop_id' => $shopId,
        'supplier_date_to_exclusive' => $dateToExclusive . ' 00:00:00',
        'other_account_shop_id' => $shopId,
        'other_account_date_to_exclusive' => $dateToExclusive,
        'bank_shop_id' => $shopId,
        'bank_date_to_exclusive' => $dateToExclusive,
    ]);
    $entries = $statement->fetchAll();
    $incomeHeads = [];
    $expenseHeads = [];
    $income = 0.0;
    $expense = 0.0;
    $openingBalance = $openingSeed === null ? 0.0 : (float) $openingSeed['closing_cash'];
    $mergedHeads = [];
    foreach ($entries as $entry) {
        $openingBalance += (float) $entry['opening_delta'];
        $amount = (float) $entry['amount'];
        if ($amount <= 0) {
            continue;
        }

        $key = $entry['direction'] . "\0" . $entry['head'];
        if (!isset($mergedHeads[$key])) {
            $mergedHeads[$key] = [
                'head' => $entry['head'],
                'direction' => $entry['direction'],
                'amount' => 0.0,
                'references' => [],
            ];
        }
        $mergedHeads[$key]['amount'] += $amount;
        if ($entry['source_type'] === 'other' && trim((string) $entry['reference']) !== '') {
            $reference = trim((string) $entry['reference']);
            if (!in_array($reference, $mergedHeads[$key]['references'], true)) {
                $mergedHeads[$key]['references'][] = $reference;
            }
        }
    }
    foreach ($mergedHeads as $head) {
        $head['amount'] = round((float) $head['amount'], 2);
        $direction = $head['direction'];
        if ($head['references']) {
            $head['references'] = array_values($head['references']);
        } else {
            unset($head['references']);
        }
        unset($head['direction']);
        if ($direction === 'income') {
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
    $totalIncome = round($openingBalance + $income, 2);
    $netChange = round($income - $expense, 2);
    $closingBalance = round($openingBalance + $netChange, 2);

    respond(200, true, 'ক্যাশবুক রিপোর্ট তৈরি হয়েছে।', [
        'date' => $singleDate ? $dateFrom : null,
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'opening_cash_balance' => $openingBalance,
        'manual_closing_cash' => $closingSeed,
        'income_heads' => $incomeHeads,
        'expense_heads' => $expenseHeads,
        'summary' => [
            'income' => $totalIncome,
            'expense' => $expense,
            'net_change' => $netChange,
            'closing_cash' => $closingBalance,
        ],
    ]);
} catch (PDOException $exception) {
    error_log('Cash book report failed: ' . $exception->getMessage());
    respond(500, false, 'ক্যাশবুক রিপোর্ট তৈরি করা যায়নি।');
}
