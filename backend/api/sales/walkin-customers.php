<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'ওয়াক-ইন কাস্টমারের নাম খুঁজতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'sales');
$shopId = authorizedShopId($user);
$search = trim((string) ($_GET['search'] ?? ''));
if (strlen($search) > 180) {
    respond(422, false, 'কাস্টমারের নাম ১৮০ অক্ষরের মধ্যে লিখুন।');
}
$listAll = ($_GET['list'] ?? '') === '1';
if ($search === '' && !$listAll) {
    respond(200, true, 'ওয়াক-ইন কাস্টমারের নাম পাওয়া গেছে।', ['names' => []]);
}

try {
    $pdo = database();
    $conditions = [
        'shop_id = :shop_id',
        'customer_id IS NULL',
    ];
    $walkInNameExpression = "COALESCE(NULLIF(TRIM(customer_name), ''), 'ওয়াক-ইন কাস্টমার')";
    $params = ['shop_id' => $shopId];
    if ($listAll) {
        $conditions[] = 'EXISTS (SELECT 1 FROM sale_items WHERE sale_items.sale_id = sales.id)';
    }
    if ($search !== '') {
        $conditions[] = $walkInNameExpression . ' LIKE :search';
        $params['search'] = '%' . $search . '%';
    }
    $limit = $listAll ? '' : ' LIMIT 10';
    $statement = $pdo->prepare(
        'SELECT ' . $walkInNameExpression . ' AS customer_name
         FROM sales
         WHERE ' . implode(' AND ', $conditions) . '
         GROUP BY ' . $walkInNameExpression . '
         ORDER BY customer_name
         ' . $limit
    );
    $statement->execute($params);
    $names = array_column($statement->fetchAll(), 'customer_name');
    respond(200, true, 'ওয়াক-ইন কাস্টমারের নাম পাওয়া গেছে।', ['names' => $names]);
} catch (PDOException $exception) {
    error_log('Walk-in customer name search failed: ' . $exception->getMessage());
    respond(500, false, 'ওয়াক-ইন কাস্টমারের নাম খোঁজা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
