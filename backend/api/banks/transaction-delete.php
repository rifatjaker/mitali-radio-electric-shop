<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';
require_once dirname(__DIR__) . '/delete-audit.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'ব্যাংক লেনদেন মুছতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'banking');
if (!setupCanDelete($user)) {
    respond(403, false, 'ব্যাংক লেনদেন মুছে ফেলার অনুমতি আপনার অ্যাকাউন্টে নেই।');
}
$shopId = authorizedShopId($user);
$body = requestJson();
$transactionId = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
if ($transactionId === false || $transactionId === null || $transactionId < 1) {
    respond(422, false, 'সঠিক ব্যাংক লেনদেন নির্বাচন করুন।');
}
$reason = validatedDeletionReason($body);

try {
    $pdo = database();
    $pdo->beginTransaction();
    $lookup = $pdo->prepare(
        'SELECT bt.transaction_type, bt.amount, bt.transaction_date,
                ba.bank_name, ba.account_name
         FROM bank_transactions bt
         INNER JOIN bank_accounts ba ON ba.id = bt.bank_account_id
         WHERE bt.id = :id AND bt.shop_id = :shop_id
         FOR UPDATE'
    );
    $lookup->execute(['id' => $transactionId, 'shop_id' => $shopId]);
    $transaction = $lookup->fetch();
    if (!$transaction) {
        $pdo->rollBack();
        respond(404, false, 'ব্যাংক লেনদেনটি পাওয়া যায়নি।');
    }

    $label = ($transaction['transaction_type'] === 'deposit' ? 'ব্যাংকে জমা' : 'ব্যাংক উত্তোলন')
        . ' · ' . $transaction['bank_name'] . ' · ৳' . $transaction['amount']
        . ' · ' . $transaction['transaction_date'];
    recordDeletionAudit(
        $pdo,
        $shopId,
        $user,
        'bank_transaction',
        (int) $transactionId,
        $label,
        $reason
    );
    $delete = $pdo->prepare(
        'DELETE FROM bank_transactions WHERE id = :id AND shop_id = :shop_id'
    );
    $delete->execute(['id' => $transactionId, 'shop_id' => $shopId]);
    $pdo->commit();
    respond(200, true, 'ব্যাংক লেনদেন মুছে ফেলা হয়েছে।');
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Bank transaction deletion failed: ' . $exception->getMessage());
    respond(500, false, 'ব্যাংক লেনদেন মুছে ফেলা যায়নি।');
}
