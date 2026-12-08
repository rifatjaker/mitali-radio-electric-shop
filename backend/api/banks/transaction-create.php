<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'ব্যাংক লেনদেন সংরক্ষণ করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'banking');
$shopId = authorizedShopId($user);
$transaction = validatedBankTransaction(requestJson());

try {
    $pdo = database();
    $pdo->beginTransaction();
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

    $insert = $pdo->prepare(
        'INSERT INTO bank_transactions (
            shop_id, bank_account_id, transaction_type, transaction_date,
            amount, note, created_by
         ) VALUES (
            :shop_id, :bank_account_id, :transaction_type, :transaction_date,
            :amount, :note, :created_by
         )'
    );
    $insert->execute($transaction + [
        'shop_id' => $shopId,
        'created_by' => $user['id'],
    ]);
    $transactionId = (int) $pdo->lastInsertId();
    $pdo->commit();

    respond(201, true, 'ব্যাংক লেনদেন সংরক্ষণ হয়েছে।', [
        'transaction' => ['id' => $transactionId] + $transaction,
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Bank transaction creation failed: ' . $exception->getMessage());
    respond(500, false, 'ব্যাংক লেনদেন সংরক্ষণ করা যায়নি।');
}
