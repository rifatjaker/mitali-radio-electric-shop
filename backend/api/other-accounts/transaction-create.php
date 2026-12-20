<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'লেনদেন সংরক্ষণ করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'banking');
$shopId = authorizedShopId($user);
$input = requestJson();
$headId = filter_var($input['head_id'] ?? null, FILTER_VALIDATE_INT);
$entryDate = trim((string) ($input['entry_date'] ?? ''));
$amount = normalizeBengaliDigits(trim((string) ($input['amount'] ?? '')));
$reference = trim((string) ($input['reference'] ?? ''));
$note = trim((string) ($input['note'] ?? ''));
$parsedDate = DateTimeImmutable::createFromFormat('!Y-m-d', $entryDate);

if (!$headId || !$parsedDate || $parsedDate->format('Y-m-d') !== $entryDate) {
    respond(422, false, 'হেড ও সঠিক তারিখ নির্বাচন করুন।');
}
if (!preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $amount) || (float) $amount <= 0) {
    respond(422, false, 'সঠিক পরিমাণ লিখুন।');
}
if (mb_strlen($reference) > 160 || mb_strlen($note) > 500) {
    respond(422, false, 'রেফারেন্স সর্বোচ্চ ১৬০ এবং নোট সর্বোচ্চ ৫০০ অক্ষরের মধ্যে রাখুন।');
}

try {
    $pdo = database();
    $headStatement = $pdo->prepare(
        'SELECT id, direction FROM other_account_heads
         WHERE id = :id AND shop_id = :shop_id AND is_active = 1'
    );
    $headStatement->execute(['id' => $headId, 'shop_id' => $shopId]);
    $head = $headStatement->fetch();
    if (!$head) {
        respond(422, false, 'নির্বাচিত হেডটি এই দোকানের নয়।');
    }
    if ($reference !== '') {
        $referenceStatement = $pdo->prepare(
            'SELECT id FROM other_account_head_references
             WHERE head_id = :head_id AND reference_name = :reference_name AND is_active = 1
             LIMIT 1'
        );
        $referenceStatement->execute(['head_id' => $headId, 'reference_name' => $reference]);
        if (!$referenceStatement->fetch()) {
            respond(422, false, 'নির্বাচিত রেফারেন্সটি এই হেডের জন্য সেটআপ করা নেই।');
        }
    }
    $statement = $pdo->prepare(
        'INSERT INTO other_account_transactions
         (shop_id, head_id, direction, entry_date, amount, reference, note, created_by)
         VALUES (:shop_id, :head_id, :direction, :entry_date, :amount, :reference, :note, :created_by)'
    );
    $statement->execute([
        'shop_id' => $shopId,
        'head_id' => $headId,
        'direction' => $head['direction'],
        'entry_date' => $entryDate,
        'amount' => $amount,
        'reference' => $reference !== '' ? $reference : null,
        'note' => $note !== '' ? $note : null,
        'created_by' => $user['id'],
    ]);
    respond(201, true, 'লেনদেন সংরক্ষণ হয়েছে।', ['id' => (int) $pdo->lastInsertId()]);
} catch (PDOException $exception) {
    error_log('Other account transaction create failed: ' . $exception->getMessage());
    respond(500, false, 'লেনদেন সংরক্ষণ করা যায়নি।');
}
