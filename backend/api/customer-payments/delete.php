<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';
require_once dirname(__DIR__) . '/delete-audit.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'বাকি আদায় মুছতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
if ($user['role'] !== 'owner') {
    respond(403, false, 'বাকি আদায় মুছার অনুমতি শুধু অ্যাডমিনের আছে।');
}
$shopId = authorizedShopId($user);
$input = requestJson();
$paymentId = filter_var($input['payment_id'] ?? null, FILTER_VALIDATE_INT);
if (!$paymentId || $paymentId < 1) respond(422, false, 'সঠিক আদায় রেকর্ড নির্বাচন করুন।');
$reason = validatedDeletionReason($input);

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
        respond(409, false, 'এই আদায়ের পরে কাস্টমারের অন্য লেনদেন আছে; বকেয়ার হিসাব নিরাপদ রাখতে এটি মুছা যাবে না।');
    }

    $restoredDue = round(
        (float) $customer['current_balance']
        + (float) $payment['payment_amount']
        + (float) $payment['discount_amount'],
        2
    );
    $balanceUpdate = $pdo->prepare(
        'UPDATE customers SET current_balance = :current_due
         WHERE id = :customer_id AND shop_id = :shop_id'
    );
    $balanceUpdate->execute([
        'current_due' => $restoredDue,
        'customer_id' => $payment['customer_id'],
        'shop_id' => $shopId,
    ]);
    recordDeletionAudit(
        $pdo,
        $shopId,
        $user,
        'customer_payment',
        (int) $paymentId,
        'বাকি আদায় #' . $paymentId,
        $reason
    );
    $delete = $pdo->prepare('DELETE FROM customer_payments WHERE id = :id AND shop_id = :shop_id');
    $delete->execute(['id' => $paymentId, 'shop_id' => $shopId]);
    $pdo->commit();
    respond(200, true, 'বাকি আদায় মুছে ফেলা হয়েছে।');
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Customer payment delete failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'বাকি আদায় মুছে ফেলা যায়নি।');
}
