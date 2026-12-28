<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'কাস্টমার রিটার্ন রিপোর্ট দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'reports');
$shopId = authorizedShopId($user);

function salesReturnsReportDate(string $value, string $label): string
{
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    if (!$date || $date->format('Y-m-d') !== $value || $value > date('Y-m-d')) {
        respond(422, false, "{$label} সঠিক অতীত/আজকের তারিখ দিন।");
    }
    return $value;
}

$today = date('Y-m-d');
$dateFrom = salesReturnsReportDate((string) ($_GET['date_from'] ?? date('Y-m-01')), 'শুরুর');
$dateTo = salesReturnsReportDate((string) ($_GET['date_to'] ?? $today), 'শেষের');
if ($dateFrom > $dateTo) {
    respond(422, false, 'শুরুর তারিখ শেষের তারিখের পরে হতে পারবে না।');
}

$search = trim((string) ($_GET['search'] ?? ''));
if ((function_exists('mb_strlen') ? mb_strlen($search, 'UTF-8') : strlen($search)) > 120) {
    respond(422, false, 'অনুসন্ধানের লেখা ১২০ অক্ষরের মধ্যে লিখুন।');
}

try {
    $pdo = database();
    $statement = $pdo->prepare(
        'SELECT sr.id, sr.sale_id AS return_sale_id, return_sale.invoice_number AS return_invoice_number,
                sr.original_sale_item_id, sr.return_date,
                original_sale.invoice_number AS original_invoice_number,
                COALESCE(
                    return_sale.customer_name,
                    original_sale.customer_name,
                    c.customer_name,
                    \'ওয়াক-ইন কাস্টমার\'
                ) AS customer_name,
                p.product_name, p.unit, sr.quantity, sr.unit_price, sr.line_total,
                original_item.quantity AS original_quantity,
                (
                    SELECT COALESCE(SUM(sca.quantity), 0)
                    FROM sale_cost_allocations sca
                    WHERE sca.sale_item_id = sr.original_sale_item_id
                ) + 0.000001 >= original_item.quantity AS can_manage,
                u.display_name AS operator_name
         FROM sale_returns sr
         INNER JOIN sales return_sale ON return_sale.id = sr.sale_id
         INNER JOIN sale_items original_item ON original_item.id = sr.original_sale_item_id
         INNER JOIN sales original_sale ON original_sale.id = original_item.sale_id
         INNER JOIN products p ON p.id = original_item.product_id
         LEFT JOIN customers c ON c.id = COALESCE(return_sale.customer_id, original_sale.customer_id)
         INNER JOIN users u ON u.id = return_sale.created_by
         WHERE return_sale.shop_id = :shop_id
           AND sr.return_date BETWEEN :date_from AND :date_to
           AND (:search_text = \'\' OR COALESCE(return_sale.invoice_number, \'\') LIKE :return_invoice_search
                OR COALESCE(original_sale.invoice_number, \'\') LIKE :original_invoice_search
                OR COALESCE(return_sale.customer_name, original_sale.customer_name, c.customer_name, \'\') LIKE :customer_search
                OR p.product_name LIKE :product_search)
         ORDER BY sr.return_date DESC, return_sale.created_at DESC, sr.id DESC
         LIMIT 500'
    );
    $pattern = '%' . $search . '%';
    $statement->execute([
        'shop_id' => $shopId,
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'search_text' => $search,
        'return_invoice_search' => $pattern,
        'original_invoice_search' => $pattern,
        'customer_search' => $pattern,
        'product_search' => $pattern,
    ]);
    $rows = $statement->fetchAll();
    foreach ($rows as &$row) {
        $row['id'] = (int) $row['id'];
        $row['return_sale_id'] = (int) $row['return_sale_id'];
        $row['original_sale_item_id'] = (int) $row['original_sale_item_id'];
        $row['can_manage'] = (bool) $row['can_manage'];
        foreach (['quantity', 'unit_price', 'line_total', 'original_quantity'] as $field) {
            $row[$field] = (float) $row[$field];
        }
    }
    unset($row);

    $summaryStatement = $pdo->prepare(
        'SELECT COUNT(*) AS total_count,
                COALESCE(SUM(sr.quantity), 0) AS total_quantity,
                COALESCE(SUM(sr.line_total), 0) AS total_amount
         FROM sale_returns sr
         INNER JOIN sales return_sale ON return_sale.id = sr.sale_id
         INNER JOIN sale_items original_item ON original_item.id = sr.original_sale_item_id
         INNER JOIN sales original_sale ON original_sale.id = original_item.sale_id
         INNER JOIN products p ON p.id = original_item.product_id
         LEFT JOIN customers c ON c.id = COALESCE(return_sale.customer_id, original_sale.customer_id)
         WHERE return_sale.shop_id = :summary_shop_id
           AND sr.return_date BETWEEN :summary_date_from AND :summary_date_to
           AND (:summary_search_text = \'\' OR COALESCE(return_sale.invoice_number, \'\') LIKE :summary_return_invoice_search
                OR COALESCE(original_sale.invoice_number, \'\') LIKE :summary_original_invoice_search
                OR COALESCE(return_sale.customer_name, original_sale.customer_name, c.customer_name, \'\') LIKE :summary_customer_search
                OR p.product_name LIKE :summary_product_search)'
    );
    $summaryStatement->execute([
        'summary_shop_id' => $shopId,
        'summary_date_from' => $dateFrom,
        'summary_date_to' => $dateTo,
        'summary_search_text' => $search,
        'summary_return_invoice_search' => $pattern,
        'summary_original_invoice_search' => $pattern,
        'summary_customer_search' => $pattern,
        'summary_product_search' => $pattern,
    ]);
    $summary = $summaryStatement->fetch();
    $summary['total_count'] = (int) $summary['total_count'];
    $summary['total_quantity'] = (float) $summary['total_quantity'];
    $summary['total_amount'] = (float) $summary['total_amount'];

    respond(200, true, 'কাস্টমার রিটার্ন রিপোর্ট তৈরি হয়েছে।', [
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'rows' => $rows,
        'summary' => $summary,
        'limit' => 500,
        'truncated' => $summary['total_count'] > count($rows),
    ]);
} catch (PDOException $exception) {
    error_log('Customer returns report failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'কাস্টমার রিটার্ন রিপোর্ট তৈরি করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
