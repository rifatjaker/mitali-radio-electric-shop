<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'লাভ-ক্ষতি রিপোর্ট দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'reports');
$shopId = authorizedShopId($user);

function profitLossDate(string $value, string $label): string
{
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    if (!$date || $date->format('Y-m-d') !== $value || $value > date('Y-m-d')) {
        respond(422, false, "{$label} সঠিক অতীত/আজকের তারিখ দিন।");
    }
    return $value;
}

$today = date('Y-m-d');
$dateFrom = profitLossDate((string) ($_GET['date_from'] ?? date('Y-m-01')), 'শুরুর');
$dateTo = profitLossDate((string) ($_GET['date_to'] ?? $today), 'শেষের');
if ($dateFrom > $dateTo) {
    respond(422, false, 'শুরুর তারিখ শেষের তারিখের পরে হতে পারবে না।');
}

$saleSource = trim((string) ($_GET['sale_source'] ?? ''));
if ($saleSource !== '' && !in_array($saleSource, ['shop', 'warehouse'], true)) {
    respond(422, false, 'বিক্রয়ের স্থান সঠিক নয়।');
}
$reportType = trim((string) ($_GET['report_type'] ?? 'memo'));
if (!in_array($reportType, ['memo', 'product', 'customer'], true)) {
    respond(422, false, 'রিপোর্টের ধরন সঠিক নয়।');
}

try {
    $pdo = database();
    $statement = $pdo->prepare(
        'SELECT s.id, s.sale_date, s.invoice_number,
                COALESCE(s.customer_name, c.customer_name, \'ওয়াক-ইন কাস্টমার\') AS customer_name,
                s.sale_source, s.subtotal, s.labor_cost, s.delivery_cost,
                s.discount_amount, s.special_discount_amount,
                COALESCE(returned.return_amount, 0) AS return_amount,
                COALESCE(costs.cost_amount, 0) AS cost_amount,
                COALESCE(costs.returned_cost, 0) AS returned_cost,
                COALESCE(item_counts.un_costed_items, 0) AS un_costed_items
         FROM sales s
         LEFT JOIN (
             SELECT original_sale.shop_id, original_item.sale_id,
                    SUM(sr.line_total) AS return_amount
             FROM sale_returns sr
             INNER JOIN sale_items original_item ON original_item.id = sr.original_sale_item_id
             INNER JOIN sales original_sale ON original_sale.id = original_item.sale_id
             WHERE original_sale.shop_id = :return_shop_id
             GROUP BY original_sale.shop_id, original_item.sale_id
         ) returned ON returned.shop_id = s.shop_id AND returned.sale_id = s.id
         LEFT JOIN (
             SELECT cost_sale.shop_id, cost_item.sale_id,
                    SUM(sca.cost_total) AS cost_amount,
                    SUM(sca.returned_quantity * sca.unit_cost) AS returned_cost
             FROM sale_cost_allocations sca
             INNER JOIN sale_items cost_item ON cost_item.id = sca.sale_item_id
             INNER JOIN sales cost_sale ON cost_sale.id = cost_item.sale_id
             WHERE cost_sale.shop_id = :cost_shop_id
             GROUP BY cost_sale.shop_id, cost_item.sale_id
         ) costs ON costs.shop_id = s.shop_id AND costs.sale_id = s.id
         LEFT JOIN (
             SELECT si.sale_id,
                    SUM(CASE WHEN COALESCE(item_costs.cost_quantity, 0) + 0.000001 < si.quantity
                        THEN 1 ELSE 0 END) AS un_costed_items
             FROM sale_items si
             LEFT JOIN (
                 SELECT sale_item_id, SUM(quantity) AS cost_quantity
                 FROM sale_cost_allocations
                 GROUP BY sale_item_id
             ) item_costs ON item_costs.sale_item_id = si.id
             GROUP BY si.sale_id
         ) item_counts ON item_counts.sale_id = s.id
         LEFT JOIN customers c ON c.id = s.customer_id
         WHERE s.shop_id = :shop_id
           AND s.sale_date BETWEEN :date_from AND :date_to
           AND (:sale_source_filter = \'\' OR s.sale_source = :sale_source_match)
           AND EXISTS (SELECT 1 FROM sale_items report_items WHERE report_items.sale_id = s.id)
         ORDER BY s.sale_date DESC, s.id DESC
         LIMIT 5001'
    );
    $statement->execute([
        'return_shop_id' => $shopId,
        'cost_shop_id' => $shopId,
        'shop_id' => $shopId,
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'sale_source_filter' => $saleSource,
        'sale_source_match' => $saleSource,
    ]);

    $limit = 5000;
    $sales = $statement->fetchAll();
    $truncated = count($sales) > $limit;
    if ($truncated) {
        $sales = array_slice($sales, 0, $limit);
    }

    $rows = [];
    foreach ($sales as $sale) {
        $salesAmount = round(
            (float) $sale['subtotal'] + (float) $sale['labor_cost'] + (float) $sale['delivery_cost'],
            2
        );
        $discountAmount = round(
            (float) $sale['discount_amount'] + (float) $sale['special_discount_amount'],
            2
        );
        $returnAmount = round((float) $sale['return_amount'], 2);
        $netSales = round($salesAmount - $discountAmount - $returnAmount, 2);
        $costOfGoodsSold = round((float) $sale['cost_amount'] - (float) $sale['returned_cost'], 2);
        $grossProfit = round($netSales - $costOfGoodsSold, 2);
        $unCostedItems = (int) $sale['un_costed_items'];

        $rows[] = [
            'id' => (int) $sale['id'],
            'sale_date' => $sale['sale_date'],
            'invoice_number' => $sale['invoice_number'] ?: 'বিক্রয় #' . $sale['id'],
            'customer_name' => $sale['customer_name'],
            'sale_source' => $sale['sale_source'],
            'sales' => $salesAmount,
            'discount' => $discountAmount,
            'returns' => $returnAmount,
            'net_sales' => $netSales,
            'cost_of_goods_sold' => $costOfGoodsSold,
            'gross_profit' => $grossProfit,
            'un_costed_items' => $unCostedItems,
        ];
    }

    $summaryStatement = $pdo->prepare(
        'SELECT COUNT(*) AS bill_count,
                COALESCE(SUM(s.subtotal + s.labor_cost + s.delivery_cost), 0) AS sales,
                COALESCE(SUM(s.discount_amount + s.special_discount_amount), 0) AS discount,
                COALESCE(SUM(COALESCE(returned.return_amount, 0)), 0) AS returns,
                COALESCE(SUM(COALESCE(costs.cost_amount, 0)), 0) AS gross_cost,
                COALESCE(SUM(COALESCE(costs.returned_cost, 0)), 0) AS returned_cost,
                COALESCE(SUM(COALESCE(item_counts.un_costed_items, 0)), 0) AS un_costed_items
         FROM sales s
         LEFT JOIN (
             SELECT original_sale.shop_id, original_item.sale_id,
                    SUM(sr.line_total) AS return_amount
             FROM sale_returns sr
             INNER JOIN sale_items original_item ON original_item.id = sr.original_sale_item_id
             INNER JOIN sales original_sale ON original_sale.id = original_item.sale_id
             WHERE original_sale.shop_id = :summary_return_shop_id
             GROUP BY original_sale.shop_id, original_item.sale_id
         ) returned ON returned.shop_id = s.shop_id AND returned.sale_id = s.id
         LEFT JOIN (
             SELECT cost_sale.shop_id, cost_item.sale_id,
                    SUM(sca.cost_total) AS cost_amount,
                    SUM(sca.returned_quantity * sca.unit_cost) AS returned_cost,
                    COUNT(DISTINCT sca.sale_item_id) AS costed_item_count
             FROM sale_cost_allocations sca
             INNER JOIN sale_items cost_item ON cost_item.id = sca.sale_item_id
             INNER JOIN sales cost_sale ON cost_sale.id = cost_item.sale_id
             WHERE cost_sale.shop_id = :summary_cost_shop_id
             GROUP BY cost_sale.shop_id, cost_item.sale_id
         ) costs ON costs.shop_id = s.shop_id AND costs.sale_id = s.id
         LEFT JOIN (
             SELECT si.sale_id,
                    SUM(CASE WHEN COALESCE(item_costs.cost_quantity, 0) + 0.000001 < si.quantity
                        THEN 1 ELSE 0 END) AS un_costed_items
             FROM sale_items si
             LEFT JOIN (
                 SELECT sale_item_id, SUM(quantity) AS cost_quantity
                 FROM sale_cost_allocations
                 GROUP BY sale_item_id
             ) item_costs ON item_costs.sale_item_id = si.id
             GROUP BY si.sale_id
         ) item_counts ON item_counts.sale_id = s.id
         WHERE s.shop_id = :summary_shop_id
           AND s.sale_date BETWEEN :summary_date_from AND :summary_date_to
           AND (:summary_source_filter = \'\' OR s.sale_source = :summary_source_match)
           AND EXISTS (SELECT 1 FROM sale_items report_items WHERE report_items.sale_id = s.id)'
    );
    $summaryStatement->execute([
        'summary_return_shop_id' => $shopId,
        'summary_cost_shop_id' => $shopId,
        'summary_shop_id' => $shopId,
        'summary_date_from' => $dateFrom,
        'summary_date_to' => $dateTo,
        'summary_source_filter' => $saleSource,
        'summary_source_match' => $saleSource,
    ]);
    $summaryRow = $summaryStatement->fetch();
    $summarySales = (float) $summaryRow['sales'];
    $summaryDiscount = (float) $summaryRow['discount'];
    $summaryReturns = (float) $summaryRow['returns'];
    $summaryCost = (float) $summaryRow['gross_cost'] - (float) $summaryRow['returned_cost'];
    $summaryNetSales = $summarySales - $summaryDiscount - $summaryReturns;
    $summary = [
        'bill_count' => (int) $summaryRow['bill_count'],
        'sales' => round($summarySales, 2),
        'discount' => round($summaryDiscount, 2),
        'returns' => round($summaryReturns, 2),
        'net_sales' => round($summaryNetSales, 2),
        'cost_of_goods_sold' => round($summaryCost, 2),
        'gross_profit' => round($summaryNetSales - $summaryCost, 2),
        'un_costed_items' => (int) $summaryRow['un_costed_items'],
    ];
    $groupCount = $summary['bill_count'];

    if ($reportType !== 'memo') {
        $groupKey = $reportType === 'product'
            ? 'p.id'
            : 'CASE WHEN s.customer_id IS NULL
                   THEN CONCAT(\'walkin:\', COALESCE(s.customer_name, c.customer_name, \'ওয়াক-ইন কাস্টমার\'))
                   ELSE CONCAT(\'customer:\', s.customer_id) END';
        $groupLabel = $reportType === 'product'
            ? 'p.product_name'
            : 'MAX(COALESCE(s.customer_name, c.customer_name, \'ওয়াক-ইন কাস্টমার\'))';
        $groupBy = $reportType === 'product'
            ? 'p.id, p.product_name'
            : $groupKey;
        $groupStatement = $pdo->prepare(
            "SELECT {$groupKey} AS group_key, {$groupLabel} AS label,
                    COUNT(DISTINCT s.id) AS bill_count,
                    SUM(si.quantity) AS quantity,
                    SUM(COALESCE(returned.returned_quantity, 0)) AS returned_quantity,
                    SUM(si.line_total + CASE WHEN s.subtotal > 0
                        THEN (s.labor_cost + s.delivery_cost) * si.line_total / s.subtotal
                        ELSE 0 END) AS sales,
                    SUM(CASE WHEN s.subtotal > 0
                        THEN (s.discount_amount + s.special_discount_amount) * si.line_total / s.subtotal
                        ELSE 0 END) AS discount,
                    SUM(COALESCE(returned.return_amount, 0)) AS returns,
                    SUM(COALESCE(costs.cost_amount, 0)) AS gross_cost,
                    SUM(COALESCE(costs.returned_cost, 0)) AS returned_cost,
                    SUM(CASE WHEN COALESCE(costs.cost_quantity, 0) + 0.000001 < si.quantity
                        THEN 1 ELSE 0 END) AS un_costed_items
             FROM sales s
             INNER JOIN sale_items si ON si.sale_id = s.id
             LEFT JOIN products p ON p.id = si.product_id
             LEFT JOIN customers c ON c.id = s.customer_id
             LEFT JOIN (
                 SELECT original_sale.shop_id, sr.original_sale_item_id,
                        SUM(sr.line_total) AS return_amount,
                        SUM(sr.quantity) AS returned_quantity
                 FROM sale_returns sr
                 INNER JOIN sale_items original_item ON original_item.id = sr.original_sale_item_id
                 INNER JOIN sales original_sale ON original_sale.id = original_item.sale_id
                 WHERE original_sale.shop_id = :group_return_shop_id
                 GROUP BY original_sale.shop_id, sr.original_sale_item_id
             ) returned ON returned.shop_id = s.shop_id AND returned.original_sale_item_id = si.id
             LEFT JOIN (
                 SELECT cost_sale.shop_id, cost_item.id AS sale_item_id,
                        SUM(sca.cost_total) AS cost_amount,
                        SUM(sca.returned_quantity * sca.unit_cost) AS returned_cost,
                        SUM(sca.quantity) AS cost_quantity
                 FROM sale_cost_allocations sca
                 INNER JOIN sale_items cost_item ON cost_item.id = sca.sale_item_id
                 INNER JOIN sales cost_sale ON cost_sale.id = cost_item.sale_id
                 WHERE cost_sale.shop_id = :group_cost_shop_id
                 GROUP BY cost_sale.shop_id, cost_item.id
             ) costs ON costs.shop_id = s.shop_id AND costs.sale_item_id = si.id
             WHERE s.shop_id = :group_shop_id
               AND s.sale_date BETWEEN :group_date_from AND :group_date_to
               AND (:group_source_filter = '' OR s.sale_source = :group_source_match)
             GROUP BY {$groupBy}
             ORDER BY sales DESC, label
             LIMIT 5001"
        );
        $groupStatement->execute([
            'group_return_shop_id' => $shopId,
            'group_cost_shop_id' => $shopId,
            'group_shop_id' => $shopId,
            'group_date_from' => $dateFrom,
            'group_date_to' => $dateTo,
            'group_source_filter' => $saleSource,
            'group_source_match' => $saleSource,
        ]);
        $groups = $groupStatement->fetchAll();
        $groupCount = count($groups);
        $truncated = count($groups) > $limit;
        if ($truncated) {
            $groups = array_slice($groups, 0, $limit);
        }
        $rows = [];
        foreach ($groups as $group) {
            $salesAmount = (float) $group['sales'];
            $discountAmount = (float) $group['discount'];
            $returnAmount = (float) $group['returns'];
            $costOfGoodsSold = (float) $group['gross_cost'] - (float) $group['returned_cost'];
            $row = [
                'id' => (string) $group['group_key'],
                'label' => $group['label'],
                'bill_count' => (int) $group['bill_count'],
                'sales' => round($salesAmount, 2),
                'discount' => round($discountAmount, 2),
                'returns' => round($returnAmount, 2),
                'net_sales' => round($salesAmount - $discountAmount - $returnAmount, 2),
                'cost_of_goods_sold' => round($costOfGoodsSold, 2),
                'gross_profit' => round($salesAmount - $discountAmount - $returnAmount - $costOfGoodsSold, 2),
                'un_costed_items' => (int) $group['un_costed_items'],
            ];
            if ($reportType === 'product') {
                $row['quantity'] = (float) $group['quantity'];
                $row['returned_quantity'] = (float) $group['returned_quantity'];
            }
            $rows[] = $row;
        }
    }

    respond(200, true, 'লাভ-ক্ষতি রিপোর্ট তৈরি হয়েছে।', [
        'report_type' => $reportType,
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'sale_source' => $saleSource,
        'rows' => $rows,
        'group_count' => $groupCount,
        'summary' => $summary,
        'limit' => $limit,
        'truncated' => $truncated,
    ]);
} catch (PDOException $exception) {
    error_log('Profit and loss report failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'লাভ-ক্ষতি রিপোর্ট তৈরি করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
