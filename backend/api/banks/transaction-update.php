<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'ব্যাংক লেনদেন পরিবর্তন করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'banking');
if (!setupCanEdit($user)) {
    respond(403, false, 'ব্যাংক লেনদেন সম্পাদনার অনুমতি আপনার অ্যাকাউন্টে নেই।');
}
$shopId = authorizedShopId($user);
$body = requestJson();
$transactionId = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
if ($transactionId === false || $transactionId === null || $transactionId < 1) {
    respond(422, false, 'সঠিক ব্যাংক লেনদেন নির্বাচন করুন।');
}
$transaction = validatedBankTransaction($body);

try {
    $pdo = database();
    $pdo->beginTransaction();
    $existing = $pdo->prepare(
        'SELECT id FROM bank_transactions
         WHERE id = :id AND shop_id = :shop_id FOR UPDATE'
    );
    $existing->execute(['id' => $transactionId, 'shop_id' => $shopId]);
    if (!$existing->fetch()) {
        $pdo->rollBack();
        respond(404, false, 'ব্যাংক লেনদেনটি পাওয়া যায়নি।');
    }
    $account = $pdo->prepare(
        'SELECT id FROM bank_accounts
         WHERE id = :id AND shop_id = :shop_id FOR UPDATE'
    );
    $account->execute([
        'id' => $transaction['bank_account_id'],
        'shop_id' => $shopId,
    ]);
    if (!$account->fetch()) {
        $pdo->rollBack();
        respond(422, false, 'নির্বাচিত ব্যাংক হিসাব এই দোকানের নয়।');
    }

    $update = $pdo->prepare(
        'UPDATE bank_transactions SET
            bank_account_id = :bank_account_id,
            transaction_type = :transaction_type,
            transaction_date = :transaction_date,
            amount = :amount,
            note = :note
         WHERE id = :id AND shop_id = :shop_id'
    );
    $update->execute($transaction + [
        'id' => $transactionId,
        'shop_id' => $shopId,
    ]);
    $pdo->commit();
    respond(200, true, 'ব্যাংক লেনদেন আপডেট হয়েছে।');
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Bank transaction update failed: ' . $exception->getMessage());
    respond(500, false, 'ব্যাংক লেনদেন আপডেট করা যায়নি।');
}
