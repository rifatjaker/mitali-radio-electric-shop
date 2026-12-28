<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'কাস্টমার রিফান্ড সম্পাদনা করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
if ($user['role'] !== 'owner') {
    respond(403, false, 'কাস্টমার রিফান্ড সম্পাদনার অনুমতি শুধু অ্যাডমিনের আছে।');
}
$shopId = authorizedShopId($user);
$input = requestJson();
$refundId = filter_var($input['refund_id'] ?? null, FILTER_VALIDATE_INT);
$refundAmountInput = normalizeBengaliDigits(trim((string) ($input['refund_amount'] ?? '')));
$paymentMethod = (string) ($input['payment_method'] ?? '');
$bankAccountId = null;
$note = trim((string) ($input['note'] ?? ''));

if ($refundId === false || $refundId === null || $refundId < 1) {
    respond(422, false, 'সঠিক কাস্টমার রিফান্ড নির্বাচন করুন।');
}
if (!preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $refundAmountInput) || (float) $refundAmountInput <= 0) {
    respond(422, false, 'ফেরতের পরিমাণ শূন্যের বেশি এবং সর্বোচ্চ ২ দশমিক ঘরে লিখুন।');
}
if (!in_array($paymentMethod, ['cash', 'bank'], true)) {
    respond(422, false, 'নগদ অথবা ব্যাংক ফেরতের মাধ্যম নির্বাচন করুন।');
}
if ($paymentMethod === 'bank') {
    $bankAccountId = filter_var($input['bank_account_id'] ?? null, FILTER_VALIDATE_INT);
    if ($bankAccountId === false || $bankAccountId === null || $bankAccountId < 1) {
        respond(422, false, 'ব্যাংক ফেরতের জন্য ব্যাংক হিসাব নির্বাচন করুন।');
    }
}
if ((function_exists('mb_strlen') ? mb_strlen($note, 'UTF-8') : strlen($note)) > 500
    || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $note)) {
    respond(422, false, 'নোট ৫০০ অক্ষরের মধ্যে লিখুন।');
}

$refundAmount = round((float) $refundAmountInput, 2);

try {
    $pdo = database();
    $pdo->beginTransaction();
    $refundQuery = $pdo->prepare(
        'SELECT * FROM customer_refunds WHERE id = :id AND shop_id = :shop_id FOR UPDATE'
    );
    $refundQuery->execute(['id' => $refundId, 'shop_id' => $shopId]);
    $refund = $refundQuery->fetch();
    if (!$refund) {
        $pdo->rollBack();
        respond(404, false, 'কাস্টমার রিফান্ড রেকর্ড পাওয়া যায়নি।');
    }

    $customerQuery = $pdo->prepare(
        'SELECT COALESCE(current_balance, 0) AS current_balance
         FROM customers WHERE id = :customer_id AND shop_id = :shop_id FOR UPDATE'
    );
    $customerQuery->execute(['customer_id' => $refund['customer_id'], 'shop_id' => $shopId]);
    $customer = $customerQuery->fetch();
    if (!$customer) {
        $pdo->rollBack();
        respond(404, false, 'রিফান্ডের কাস্টমার পাওয়া যায়নি।');
    }

    $laterActivity = $pdo->prepare(
        'SELECT 1
         FROM (
             SELECT s.created_at AS activity_at
             FROM sales s
             WHERE s.shop_id = :sales_shop_id AND s.customer_id = :sales_customer_id
             UNION ALL
             SELECT cp.created_at AS activity_at
             FROM customer_payments cp
             WHERE cp.shop_id = :payments_shop_id AND cp.customer_id = :payments_customer_id
             UNION ALL
             SELECT cr2.created_at AS activity_at
             FROM customer_refunds cr2
             WHERE cr2.shop_id = :refunds_shop_id AND cr2.customer_id = :refunds_customer_id
               AND cr2.id <> :refund_id
         ) later_activity
         WHERE later_activity.activity_at >= :refund_created_at
         LIMIT 1'
    );
    $laterActivity->execute([
        'sales_shop_id' => $shopId,
        'sales_customer_id' => $refund['customer_id'],
        'payments_shop_id' => $shopId,
        'payments_customer_id' => $refund['customer_id'],
        'refunds_shop_id' => $shopId,
        'refunds_customer_id' => $refund['customer_id'],
        'refund_id' => $refundId,
        'refund_created_at' => $refund['created_at'],
    ]);
    if ($laterActivity->fetchColumn()) {
        $pdo->rollBack();
        respond(409, false, 'এই রিফান্ডের পরে কাস্টমারের অন্য লেনদেন আছে; বকেয়ার হিসাব নিরাপদ রাখতে এটি সম্পাদনা করা যাবে না।');
    }

    $previousBalance = round((float) $customer['current_balance'] - (float) $refund['refund_amount'], 2);
    if ($previousBalance >= 0 || $refundAmount > abs($previousBalance)) {
        $pdo->rollBack();
        respond(422, false, 'ফেরতের পরিমাণ কাস্টমারের ফেরতযোগ্য ক্রেডিটের বেশি হতে পারবে না।');
    }
    if ($paymentMethod === 'bank') {
        $bankQuery = $pdo->prepare(
            'SELECT id FROM bank_accounts WHERE id = :id AND shop_id = :shop_id FOR UPDATE'
        );
        $bankQuery->execute(['id' => $bankAccountId, 'shop_id' => $shopId]);
        if (!$bankQuery->fetch()) {
            $pdo->rollBack();
            respond(422, false, 'নির্বাচিত ব্যাংক হিসাব এই দোকানের নয়।');
        }
    }

    $currentBalance = round($previousBalance + $refundAmount, 2);
    $balanceUpdate = $pdo->prepare(
        'UPDATE customers SET current_balance = :current_balance
         WHERE id = :customer_id AND shop_id = :shop_id'
    );
    $balanceUpdate->execute([
        'current_balance' => $currentBalance,
        'customer_id' => $refund['customer_id'],
        'shop_id' => $shopId,
    ]);
    $update = $pdo->prepare(
        'UPDATE customer_refunds
         SET refund_amount = :refund_amount, previous_balance = :previous_balance,
             current_balance = :current_balance, payment_method = :payment_method,
             bank_account_id = :bank_account_id, note = :note
         WHERE id = :id AND shop_id = :shop_id'
    );
    $update->execute([
        'refund_amount' => $refundAmount,
        'previous_balance' => $previousBalance,
        'current_balance' => $currentBalance,
        'payment_method' => $paymentMethod,
        'bank_account_id' => $bankAccountId,
        'note' => $note !== '' ? $note : null,
        'id' => $refundId,
        'shop_id' => $shopId,
    ]);
    $pdo->commit();
    respond(200, true, 'কাস্টমার রিফান্ড হালনাগাদ হয়েছে।');
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Customer refund update failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'কাস্টমার রিফান্ড হালনাগাদ করা যায়নি।');
}
