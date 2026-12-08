<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) {
    respond(405, false, 'এই অনুরোধের পদ্ধতি সমর্থিত নয়।');
}

$user = requireOwner();
$shopId = authorizedShopId($user);

if ($method === 'GET') {
    try {
        $statement = database()->prepare(
            'SELECT balance_date, closing_cash
             FROM cashbook_closing_balances
             WHERE shop_id = :shop_id
             ORDER BY balance_date DESC
             LIMIT 10'
        );
        $statement->execute(['shop_id' => $shopId]);
        $balances = array_map(
            static fn (array $balance): array => [
                'balance_date' => $balance['balance_date'],
                'closing_cash' => (float) $balance['closing_cash'],
            ],
            $statement->fetchAll()
        );

        respond(200, true, 'সংরক্ষিত দিনশেষের নগদ লোড হয়েছে।', [
            'balances' => $balances,
        ]);
    } catch (PDOException $exception) {
        error_log('Cashbook closing balance history failed: ' . $exception->getMessage());
        respond(500, false, 'দিনশেষের নগদের ইতিহাস লোড করা যায়নি।');
    }
}

$input = requestJson();

$balanceDate = trim((string) ($input['balance_date'] ?? ''));
$parsedDate = DateTimeImmutable::createFromFormat('!Y-m-d', $balanceDate);
if (!$parsedDate || $parsedDate->format('Y-m-d') !== $balanceDate) {
    respond(422, false, 'সঠিক তারিখ নির্বাচন করুন।');
}

$closingCash = normalizeBengaliDigits(trim((string) ($input['closing_cash'] ?? '')));
if (!preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $closingCash)) {
    respond(422, false, 'দিনশেষের নগদ ০ বা তার বেশি এবং সর্বোচ্চ ২ দশমিক ঘরে লিখুন।');
}

try {
    $statement = database()->prepare(
        'INSERT INTO cashbook_closing_balances (
            shop_id, balance_date, closing_cash, created_by, updated_by
         ) VALUES (
            :shop_id, :balance_date, :closing_cash, :created_by, :updated_by
         )
         ON DUPLICATE KEY UPDATE
            closing_cash = VALUES(closing_cash),
            updated_by = VALUES(updated_by),
            updated_at = CURRENT_TIMESTAMP'
    );
    $statement->execute([
        'shop_id' => $shopId,
        'balance_date' => $balanceDate,
        'closing_cash' => $closingCash,
        'created_by' => $user['id'],
        'updated_by' => $user['id'],
    ]);

    respond(200, true, 'দিনশেষের নগদ সংরক্ষণ হয়েছে।', [
        'balance' => [
            'balance_date' => $balanceDate,
            'closing_cash' => (float) $closingCash,
        ],
    ]);
} catch (PDOException $exception) {
    error_log('Cashbook closing balance save failed: ' . $exception->getMessage());
    respond(500, false, 'দিনশেষের নগদ সংরক্ষণ করা যায়নি।');
}
