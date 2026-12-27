<?php
declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'ব্যাংক হিসাবের তালিকা দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
if (!userHasPermission($user, 'setup')
    && !userHasPermission($user, 'purchase')
    && !userHasPermission($user, 'sales')
    && !userHasPermission($user, 'banking')) {
    respond(403, false, 'ব্যাংক হিসাবের তালিকা দেখার অনুমতি আপনার অ্যাকাউন্টে নেই।');
}
$shopId = authorizedShopId($user);

try {
    $pdo = database();
    $statement = $pdo->prepare(
        'SELECT ba.id, ba.bank_name, ba.account_name, ba.account_number, ba.branch_name,
                ba.routing_number, ba.mobile_number, ba.opening_balance, ba.note,
                ba.opening_balance
                  + COALESCE((SELECT SUM(cp.payment_amount) FROM customer_payments cp
                              WHERE cp.bank_account_id = ba.id AND cp.shop_id = ba.shop_id
                                AND cp.payment_method = \'bank\'), 0)
                  - COALESCE((SELECT SUM(cr.refund_amount) FROM customer_refunds cr
                              WHERE cr.bank_account_id = ba.id AND cr.shop_id = ba.shop_id
                                AND cr.payment_method = \'bank\'), 0)
                  - COALESCE((SELECT SUM(sp.payment_amount) FROM supplier_payments sp
                              WHERE sp.bank_account_id = ba.id AND sp.shop_id = ba.shop_id
                                AND sp.payment_method = \'bank\'), 0)
                  + COALESCE((SELECT SUM(CASE WHEN bt.transaction_type = \'deposit\'
                                              THEN bt.amount ELSE -bt.amount END)
                              FROM bank_transactions bt
                              WHERE bt.bank_account_id = ba.id AND bt.shop_id = ba.shop_id), 0)
                  AS current_balance,
                EXISTS (
                    SELECT 1 FROM supplier_payments sp
                    WHERE sp.bank_account_id = ba.id AND sp.shop_id = ba.shop_id
                ) OR EXISTS (
                    SELECT 1 FROM customer_payments cp
                    WHERE cp.bank_account_id = ba.id AND cp.shop_id = ba.shop_id
                ) OR EXISTS (
                    SELECT 1 FROM customer_refunds cr
                    WHERE cr.bank_account_id = ba.id AND cr.shop_id = ba.shop_id
                ) OR EXISTS (
                    SELECT 1 FROM bank_transactions bt
                    WHERE bt.bank_account_id = ba.id AND bt.shop_id = ba.shop_id
                ) AS has_transactions
         FROM bank_accounts ba WHERE ba.shop_id = :shop_id
         ORDER BY ba.bank_name, ba.account_name, ba.id'
    );
    $statement->execute(['shop_id' => $shopId]);
    $accounts = $statement->fetchAll();
    foreach ($accounts as &$account) {
        $account['id'] = (int) $account['id'];
        $account['opening_balance'] = (float) $account['opening_balance'];
        $account['current_balance'] = (float) $account['current_balance'];
        $account['has_transactions'] = (bool) $account['has_transactions'];
        $account['can_delete'] = !$account['has_transactions']
            && abs($account['opening_balance']) < 0.005;
    }
    unset($account);

    respond(200, true, 'ব্যাংক হিসাবের তালিকা পাওয়া গেছে।', ['accounts' => $accounts]);
} catch (PDOException $exception) {
    error_log('Bank account listing failed: ' . $exception->getMessage());
    respond(500, false, 'ব্যাংক হিসাবের তালিকা লোড করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
