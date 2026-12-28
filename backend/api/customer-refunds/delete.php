<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';
require_once dirname(__DIR__) . '/delete-audit.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'কাস্টমার রিফান্ড মুছতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
if ($user['role'] !== 'owner') {
    respond(403, false, 'কাস্টমার রিফান্ড মুছার অনুমতি শুধু অ্যাডমিনের আছে।');
}
$shopId = authorizedShopId($user);
$input = requestJson();
$refundId = filter_var($input['refund_id'] ?? null, FILTER_VALIDATE_INT);
if ($refundId === false || $refundId === null || $refundId < 1) {
    respond(422, false, 'সঠিক কাস্টমার রিফান্ড নির্বাচন করুন।');
}
$reason = validatedDeletionReason($input);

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
        respond(409, false, 'এই রিফান্ডের পরে কাস্টমারের অন্য লেনদেন আছে; বকেয়ার হিসাব নিরাপদ রাখতে এটি মুছা যাবে না।');
    }

    $restoredBalance = round((float) $customer['current_balance'] - (float) $refund['refund_amount'], 2);
    $balanceUpdate = $pdo->prepare(
        'UPDATE customers SET current_balance = :current_balance
         WHERE id = :customer_id AND shop_id = :shop_id'
    );
    $balanceUpdate->execute([
        'current_balance' => $restoredBalance,
        'customer_id' => $refund['customer_id'],
        'shop_id' => $shopId,
    ]);
    recordDeletionAudit(
        $pdo,
        $shopId,
        $user,
        'customer_refund',
        (int) $refundId,
        'কাস্টমার রিফান্ড #' . $refundId,
        $reason
    );
    $delete = $pdo->prepare('DELETE FROM customer_refunds WHERE id = :id AND shop_id = :shop_id');
    $delete->execute(['id' => $refundId, 'shop_id' => $shopId]);
    $pdo->commit();
    respond(200, true, 'কাস্টমার রিফান্ড মুছে ফেলা হয়েছে।');
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Customer refund delete failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'কাস্টমার রিফান্ড মুছে ফেলা যায়নি।');
}
