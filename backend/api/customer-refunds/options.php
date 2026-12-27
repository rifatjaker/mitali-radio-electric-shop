<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/setup/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'ফেরতযোগ্য কাস্টমারের তালিকা দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'sales');
$shopId = authorizedShopId($user);

try {
    $statement = database()->prepare(
        'SELECT id, customer_name, mobile_number, address, COALESCE(current_balance, 0) AS current_balance
         FROM customers
         WHERE shop_id = :shop_id AND COALESCE(current_balance, 0) < 0
         ORDER BY customer_name, id'
    );
    $statement->execute(['shop_id' => $shopId]);
    $customers = $statement->fetchAll();
    foreach ($customers as &$customer) {
        $customer['id'] = (int) $customer['id'];
        $customer['current_balance'] = (float) $customer['current_balance'];
    }
    unset($customer);

    respond(200, true, 'ফেরত পাওনা থাকা কাস্টমারের তালিকা পাওয়া গেছে।', ['customers' => $customers]);
} catch (PDOException $exception) {
    error_log('Customer refund options failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'ফেরত পাওনা থাকা কাস্টমারের তালিকা লোড করা যায়নি।');
}
