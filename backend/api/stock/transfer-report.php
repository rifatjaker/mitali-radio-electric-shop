<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    respond(405, false, 'স্টক ট্রান্সফার রিপোর্ট দেখতে GET অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'reports');
$shopId = authorizedShopId($user);

function transferReportDate(string $value, string $label): string
{
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    if (!$date || $date->format('Y-m-d') !== $value || $value > date('Y-m-d')) {
        respond(422, false, "{$label} সঠিক অতীত/আজকের তারিখ দিন।");
    }
    return $value;
}

$dateFrom = transferReportDate((string) ($_GET['date_from'] ?? date('Y-m-d')), 'শুরুর');
$dateTo = transferReportDate((string) ($_GET['date_to'] ?? date('Y-m-d')), 'শেষের');
if ($dateFrom > $dateTo) {
    respond(422, false, 'শুরুর তারিখ শেষের তারিখের পরে হতে পারবে না।');
}

$transferType = (string) ($_GET['transfer_type'] ?? 'all');
if (!in_array($transferType, ['all', 'warehouse', 'shop'], true)) {
    respond(422, false, 'সঠিক ট্রান্সফারের ধরন নির্বাচন করুন।');
}
$search = trim((string) ($_GET['search'] ?? ''));
if ((function_exists('mb_strlen') ? mb_strlen($search, 'UTF-8') : strlen($search)) > 120) {
    respond(422, false, 'পণ্য খোঁজার লেখা ১২০ অক্ষরের মধ্যে লিখুন।');
}

try {
    $queries = [];
    $parameters = [];

    if ($transferType !== 'shop') {
        $warehouseQuery = '
            SELECT wst.id AS transfer_id, wst.transfer_date, \'warehouse\' AS transfer_type,
                   CONCAT(\'গুদাম · \', w.warehouse_name) AS source_location,
                   destination_shop.shop_name AS destination_location,
                   p.product_name, p.product_code, p.unit, wsti.quantity, wst.notes,
                   wsti.id AS transfer_item_id
            FROM warehouse_stock_transfers wst
            INNER JOIN warehouse_stock_transfer_items wsti ON wsti.transfer_id = wst.id
            INNER JOIN warehouses w ON w.id = wst.warehouse_id
            INNER JOIN shops destination_shop ON destination_shop.id = wst.shop_id
            INNER JOIN products p ON p.id = wsti.product_id
            WHERE wst.shop_id = :warehouse_shop_id
              AND wst.transfer_date BETWEEN :warehouse_date_from AND :warehouse_date_to';
        $parameters += [
            'warehouse_shop_id' => $shopId,
            'warehouse_date_from' => $dateFrom,
            'warehouse_date_to' => $dateTo,
        ];
        if ($search !== '') {
            $warehouseQuery .= '
              AND (p.product_name LIKE :warehouse_product_name
                   OR COALESCE(p.product_code, \'\') LIKE :warehouse_product_code
                   OR COALESCE(wst.notes, \'\') LIKE :warehouse_notes)';
            $searchPattern = '%' . $search . '%';
            $parameters += [
                'warehouse_product_name' => $searchPattern,
                'warehouse_product_code' => $searchPattern,
                'warehouse_notes' => $searchPattern,
            ];
        }
        $queries[] = $warehouseQuery;
    }

    if ($transferType !== 'warehouse') {
        $shopQuery = '
            SELECT sst.id AS transfer_id, sst.transfer_date, \'shop\' AS transfer_type,
                   source_shop.shop_name AS source_location,
                   destination_shop.shop_name AS destination_location,
                   p.product_name,
                   COALESCE(NULLIF(p.product_code, \'\'), dp.product_code) AS product_code,
                   COALESCE(NULLIF(p.unit, \'\'), dp.unit) AS unit,
                   ssti.quantity, sst.notes, ssti.id AS transfer_item_id
            FROM shop_stock_transfers sst
            INNER JOIN shop_stock_transfer_items ssti ON ssti.transfer_id = sst.id
            INNER JOIN shops source_shop ON source_shop.id = sst.source_shop_id
            INNER JOIN shops destination_shop ON destination_shop.id = sst.destination_shop_id
            INNER JOIN products p ON p.id = ssti.product_id
            INNER JOIN products dp ON dp.id = ssti.destination_product_id
            WHERE (sst.source_shop_id = :shop_source_id
                   OR sst.destination_shop_id = :shop_destination_id)
              AND sst.transfer_date BETWEEN :shop_date_from AND :shop_date_to';
        $parameters += [
            'shop_source_id' => $shopId,
            'shop_destination_id' => $shopId,
            'shop_date_from' => $dateFrom,
            'shop_date_to' => $dateTo,
        ];
        if ($search !== '') {
            $shopQuery .= '
              AND (p.product_name LIKE :shop_source_name
                   OR COALESCE(p.product_code, \'\') LIKE :shop_source_code
                   OR dp.product_name LIKE :shop_destination_name
                   OR COALESCE(dp.product_code, \'\') LIKE :shop_destination_code
                   OR COALESCE(sst.notes, \'\') LIKE :shop_notes)';
            $searchPattern = '%' . $search . '%';
            $parameters += [
                'shop_source_name' => $searchPattern,
                'shop_source_code' => $searchPattern,
                'shop_destination_name' => $searchPattern,
                'shop_destination_code' => $searchPattern,
                'shop_notes' => $searchPattern,
            ];
        }
        $queries[] = $shopQuery;
    }

    $statement = database()->prepare(
        'SELECT * FROM (' . implode(' UNION ALL ', $queries) . ')
         AS transfer_rows
         ORDER BY transfer_date DESC, transfer_id DESC, transfer_item_id ASC'
    );
    $statement->execute($parameters);
    $rows = $statement->fetchAll();
    foreach ($rows as &$row) {
        $row['transfer_id'] = (int) $row['transfer_id'];
        $row['transfer_item_id'] = (int) $row['transfer_item_id'];
        $row['quantity'] = (float) $row['quantity'];
    }
    unset($row);

    respond(200, true, 'স্টক ট্রান্সফার রিপোর্ট তৈরি হয়েছে।', [
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'transfer_type' => $transferType,
        'rows' => $rows,
    ]);
} catch (PDOException $exception) {
    error_log('Stock transfer report generation failed: ' . $exception->getMessage());
    respond(500, false, 'স্টক ট্রান্সফার রিপোর্ট তৈরি করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
