<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'কাস্টমার রিফান্ড সংরক্ষণ করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'sales');
$shopId = authorizedShopId($user);
$body = requestJson();

$customerId = filter_var($body['customer_id'] ?? null, FILTER_VALIDATE_INT);
if ($customerId === false || $customerId === null || $customerId < 1) {
    respond(422, false, 'কাস্টমার নির্বাচন করুন।');
}
$refundAmountInput = normalizeBengaliDigits(trim((string) ($body['refund_amount'] ?? '')));
if (!preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $refundAmountInput) || (float) $refundAmountInput <= 0) {
    respond(422, false, 'ফেরতের পরিমাণ শূন্যের বেশি এবং সর্বোচ্চ ২ দশমিক ঘরে লিখুন।');
}
$refundAmount = round((float) $refundAmountInput, 2);
$paymentMethod = (string) ($body['payment_method'] ?? '');
if (!in_array($paymentMethod, ['cash', 'bank'], true)) {
    respond(422, false, 'নগদ অথবা ব্যাংক ফেরতের মাধ্যম নির্বাচন করুন।');
}
$bankAccountId = null;
if ($paymentMethod === 'bank') {
    $bankAccountId = filter_var($body['bank_account_id'] ?? null, FILTER_VALIDATE_INT);
    if ($bankAccountId === false || $bankAccountId === null || $bankAccountId < 1) {
        respond(422, false, 'ব্যাংক ফেরতের জন্য ব্যাংক হিসাব নির্বাচন করুন।');
    }
}
$note = trim((string) ($body['note'] ?? ''));
if ((function_exists('mb_strlen') ? mb_strlen($note, 'UTF-8') : strlen($note)) > 500
    || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $note)) {
    respond(422, false, 'নোট ৫০০ অক্ষরের মধ্যে লিখুন।');
}
$note = $note === '' ? null : $note;

try {
    $pdo = database();
    $pdo->beginTransaction();
    $customerQuery = $pdo->prepare(
        'SELECT id, COALESCE(current_balance, 0) AS current_balance
         FROM customers
         WHERE id = :customer_id AND shop_id = :shop_id
         FOR UPDATE'
    );
    $customerQuery->execute(['customer_id' => $customerId, 'shop_id' => $shopId]);
    $customer = $customerQuery->fetch();
    if (!$customer) {
        $pdo->rollBack();
        respond(422, false, 'নির্বাচিত কাস্টমার এই দোকানের নয়।');
    }

    $previousBalance = round((float) $customer['current_balance'], 2);
    if ($previousBalance >= 0) {
        $pdo->rollBack();
        respond(409, false, 'এই কাস্টমারের ফেরতযোগ্য কোনো ক্রেডিট নেই।');
    }
    $availableCredit = round(abs($previousBalance), 2);
    if ($refundAmount > $availableCredit) {
        $pdo->rollBack();
        respond(422, false, 'ফেরতের পরিমাণ কাস্টমারের ফেরতযোগ্য ক্রেডিটের বেশি হতে পারবে না।');
    }

    if ($paymentMethod === 'bank') {
        $bankQuery = $pdo->prepare(
            'SELECT id FROM bank_accounts
             WHERE id = :id AND shop_id = :shop_id
             FOR UPDATE'
        );
        $bankQuery->execute(['id' => $bankAccountId, 'shop_id' => $shopId]);
        if (!$bankQuery->fetch()) {
            $pdo->rollBack();
            respond(422, false, 'নির্বাচিত ব্যাংক হিসাব এই দোকানের নয়।');
        }
    }

    $currentBalance = round($previousBalance + $refundAmount, 2);
    $insert = $pdo->prepare(
        'INSERT INTO customer_refunds (
            shop_id, customer_id, refund_date, refund_amount, previous_balance, current_balance,
            payment_method, bank_account_id, note, created_by
         ) VALUES (
            :shop_id, :customer_id, :refund_date, :refund_amount, :previous_balance, :current_balance,
            :payment_method, :bank_account_id, :note, :created_by
         )'
    );
    $insert->execute([
        'shop_id' => $shopId,
        'customer_id' => $customerId,
        'refund_date' => date('Y-m-d'),
        'refund_amount' => $refundAmount,
        'previous_balance' => $previousBalance,
        'current_balance' => $currentBalance,
        'payment_method' => $paymentMethod,
        'bank_account_id' => $bankAccountId,
        'note' => $note,
        'created_by' => $user['id'],
    ]);
    $refundId = (int) $pdo->lastInsertId();
    $balanceUpdate = $pdo->prepare(
        'UPDATE customers SET current_balance = :current_balance
         WHERE id = :customer_id AND shop_id = :shop_id'
    );
    $balanceUpdate->execute([
        'current_balance' => $currentBalance,
        'customer_id' => $customerId,
        'shop_id' => $shopId,
    ]);
    $pdo->commit();

    respond(201, true, 'কাস্টমারকে টাকা ফেরত সংরক্ষণ হয়েছে।', [
        'refund' => [
            'id' => $refundId,
            'previous_balance' => $previousBalance,
            'refund_amount' => $refundAmount,
            'current_balance' => $currentBalance,
            'payment_method' => $paymentMethod,
            'bank_account_id' => $bankAccountId,
        ],
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Customer refund creation failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'কাস্টমারকে টাকা ফেরত সংরক্ষণ করা যায়নি।');
}
