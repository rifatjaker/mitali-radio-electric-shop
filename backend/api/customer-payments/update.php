<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'বাকি আদায় হালনাগাদ করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
if ($user['role'] !== 'owner') {
    respond(403, false, 'বাকি আদায় সম্পাদনার অনুমতি শুধু অ্যাডমিনের আছে।');
}
$shopId = authorizedShopId($user);
$input = requestJson();
$paymentId = filter_var($input['payment_id'] ?? null, FILTER_VALIDATE_INT);
$paymentAmount = normalizeBengaliDigits(trim((string) ($input['payment_amount'] ?? '')));
$discountAmount = normalizeBengaliDigits(trim((string) ($input['discount_amount'] ?? '0')));
$paymentMethod = (string) ($input['payment_method'] ?? '');
$bankAccountId = null;
$note = trim((string) ($input['note'] ?? ''));

if (!$paymentId || $paymentId < 1) respond(422, false, 'সঠিক আদায় রেকর্ড নির্বাচন করুন।');
if (!preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $paymentAmount) || (float) $paymentAmount <= 0) {
    respond(422, false, 'আদায়ের পরিমাণ শূন্যের বেশি এবং সর্বোচ্চ ২ দশমিক ঘরে লিখুন।');
}
if ($discountAmount === '') $discountAmount = '0';
if (!preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $discountAmount)) {
    respond(422, false, 'বিশেষ ছাড়ের পরিমাণ শূন্য বা সর্বোচ্চ ২ দশমিক ঘরে লিখুন।');
}
if (!in_array($paymentMethod, ['cash', 'bank'], true)) respond(422, false, 'আদায়ের মাধ্যম নির্বাচন করুন।');
if ($paymentMethod === 'bank') {
    $bankAccountId = filter_var($input['bank_account_id'] ?? null, FILTER_VALIDATE_INT);
    if (!$bankAccountId || $bankAccountId < 1) respond(422, false, 'ব্যাংক পেমেন্টের জন্য ব্যাংক হিসাব নির্বাচন করুন।');
}
if ((function_exists('mb_strlen') ? mb_strlen($note, 'UTF-8') : strlen($note)) > 500
    || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $note)) {
    respond(422, false, 'নোট ৫০০ অক্ষরের মধ্যে লিখুন।');
}

$newPayment = round((float) $paymentAmount, 2);
$newDiscount = round((float) $discountAmount, 2);

try {
    $pdo = database();
    $pdo->beginTransaction();
    $paymentQuery = $pdo->prepare(
        'SELECT * FROM customer_payments
         WHERE id = :id AND shop_id = :shop_id FOR UPDATE'
    );
    $paymentQuery->execute(['id' => $paymentId, 'shop_id' => $shopId]);
    $payment = $paymentQuery->fetch();
    if (!$payment) {
        $pdo->rollBack();
        respond(404, false, 'বাকি আদায় রেকর্ড পাওয়া যায়নি।');
    }

    $customerQuery = $pdo->prepare(
        'SELECT COALESCE(current_balance, 0) AS current_balance, updated_at FROM customers
         WHERE id = :customer_id AND shop_id = :shop_id FOR UPDATE'
    );
    $customerQuery->execute(['customer_id' => $payment['customer_id'], 'shop_id' => $shopId]);
    $customer = $customerQuery->fetch();
    if (!$customer) {
        $pdo->rollBack();
        respond(404, false, 'আদায়ের কাস্টমার পাওয়া যায়নি।');
    }

    $laterActivity = $pdo->prepare(
        'SELECT 1
         FROM (
             SELECT s.created_at AS activity_at
             FROM sales s
             WHERE s.shop_id = :sales_shop_id AND s.customer_id = :sales_customer_id
             UNION ALL
             SELECT cp2.created_at AS activity_at
             FROM customer_payments cp2
             WHERE cp2.shop_id = :payments_shop_id AND cp2.customer_id = :payments_customer_id
               AND cp2.id <> :payment_id
             UNION ALL
             SELECT cr.created_at AS activity_at
             FROM customer_refunds cr
             WHERE cr.shop_id = :refunds_shop_id AND cr.customer_id = :refunds_customer_id
         ) later_activity
         WHERE later_activity.activity_at >= :payment_created_at
         LIMIT 1'
    );
    $laterActivity->execute([
        'sales_shop_id' => $shopId,
        'sales_customer_id' => $payment['customer_id'],
        'payments_shop_id' => $shopId,
        'payments_customer_id' => $payment['customer_id'],
        'payment_id' => $paymentId,
        'refunds_shop_id' => $shopId,
        'refunds_customer_id' => $payment['customer_id'],
        'payment_created_at' => $payment['created_at'],
    ]);
    if ($laterActivity->fetchColumn() || $customer['updated_at'] > $payment['updated_at']) {
        $pdo->rollBack();
        respond(409, false, 'এই আদায়ের পরে কাস্টমারের অন্য লেনদেন আছে; বকেয়ার হিসাব নিরাপদ রাখতে এটি সম্পাদনা করা যাবে না।');
    }

    $oldEffect = (float) $payment['payment_amount'] + (float) $payment['discount_amount'];
    $newEffect = $newPayment + $newDiscount;
    $previousDue = round((float) $customer['current_balance'] + $oldEffect, 2);
    if ($newEffect > $previousDue + 0.001) {
        $pdo->rollBack();
        respond(422, false, 'আদায় ও ছাড়ের মোট পূর্বের বকেয়ার বেশি হতে পারবে না।');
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

    $currentDue = round($previousDue - $newEffect, 2);
    $balanceUpdate = $pdo->prepare(
        'UPDATE customers SET current_balance = :current_due
         WHERE id = :customer_id AND shop_id = :shop_id'
    );
    $balanceUpdate->execute([
        'current_due' => $currentDue,
        'customer_id' => $payment['customer_id'],
        'shop_id' => $shopId,
    ]);
    $updatePayment = $pdo->prepare(
        'UPDATE customer_payments
         SET payment_amount = :payment_amount, discount_amount = :discount_amount,
             previous_due = :previous_due, current_due = :current_due,
             payment_method = :payment_method, bank_account_id = :bank_account_id, note = :note
         WHERE id = :id AND shop_id = :shop_id'
    );
    $updatePayment->execute([
        'payment_amount' => $newPayment,
        'discount_amount' => $newDiscount,
        'previous_due' => $previousDue,
        'current_due' => $currentDue,
        'payment_method' => $paymentMethod,
        'bank_account_id' => $bankAccountId,
        'note' => $note !== '' ? $note : null,
        'id' => $paymentId,
        'shop_id' => $shopId,
    ]);
    $pdo->commit();
    respond(200, true, 'বাকি আদায় হালনাগাদ হয়েছে।');
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Customer payment update failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'বাকি আদায় হালনাগাদ করা যায়নি।');
}
