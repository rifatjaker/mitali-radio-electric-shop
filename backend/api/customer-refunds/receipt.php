<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'কাস্টমার রিফান্ডের রসিদ দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
if (!userHasPermission($user, 'sales') && !userHasPermission($user, 'overview') && !userHasPermission($user, 'reports')) {
    respond(403, false, 'কাস্টমার রিফান্ডের রসিদ দেখার অনুমতি আপনার অ্যাকাউন্টে নেই।');
}
$shopId = authorizedShopId($user);
$refundId = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
if ($refundId === false || $refundId === null || $refundId < 1) {
    respond(422, false, 'সঠিক কাস্টমার রিফান্ড নির্বাচন করুন।');
}

try {
    $statement = database()->prepare(
        'SELECT cr.id, cr.refund_amount, cr.previous_balance, cr.current_balance,
                cr.payment_method, cr.note, cr.refund_date,
                DATE_FORMAT(cr.created_at, \'%H:%i\') AS refund_time,
                c.customer_name, c.mobile_number AS customer_mobile_number,
                c.address AS customer_address,
                ba.bank_name, ba.account_name, ba.account_number, ba.branch_name,
                u.display_name AS operator_name
         FROM customer_refunds cr
         INNER JOIN customers c ON c.id = cr.customer_id
         LEFT JOIN bank_accounts ba ON ba.id = cr.bank_account_id
         INNER JOIN users u ON u.id = cr.created_by
         WHERE cr.id = :id AND cr.shop_id = :shop_id
         LIMIT 1'
    );
    $statement->execute(['id' => $refundId, 'shop_id' => $shopId]);
    $refund = $statement->fetch();
    if (!$refund) {
        respond(404, false, 'কাস্টমার রিফান্ডের রসিদ পাওয়া যায়নি।');
    }
    $refund['id'] = (int) $refund['id'];
    foreach (['refund_amount', 'previous_balance', 'current_balance'] as $field) {
        $refund[$field] = (float) $refund[$field];
    }
    respond(200, true, 'কাস্টমার রিফান্ডের রসিদ পাওয়া গেছে।', ['refund' => $refund]);
} catch (PDOException $exception) {
    error_log('Customer refund receipt lookup failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'কাস্টমার রিফান্ডের রসিদ লোড করা যায়নি।');
}
