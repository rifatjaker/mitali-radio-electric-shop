<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

function setupTableHasColumn(PDO $pdo, string $table, string $column): bool
{
    if (!preg_match('/^[a-zA-Z0-9_]+$/', $table)) {
        throw new InvalidArgumentException('Invalid table name.');
    }

    $tables = $pdo->query('SHOW TABLES');
    foreach ($tables->fetchAll(PDO::FETCH_COLUMN) as $existingTable) {
        if ($existingTable === $table) {
            $columns = $pdo->query("SHOW COLUMNS FROM `{$table}`");
            foreach ($columns->fetchAll(PDO::FETCH_ASSOC) as $existingColumn) {
                if ($existingColumn['Field'] === $column) {
                    return true;
                }
            }
            return false;
        }
    }
    return false;
}

function setupReferenceExists(PDO $pdo, array $tableColumns, string $column, int $recordId): bool
{
    foreach ($tableColumns as $table) {
        if (!setupTableHasColumn($pdo, $table, $column)) {
            continue;
        }
        $statement = $pdo->prepare("SELECT 1 FROM `{$table}` WHERE `{$column}` = :record_id LIMIT 1");
        $statement->execute(['record_id' => $recordId]);
        if ($statement->fetchColumn()) {
            return true;
        }
    }
    return false;
}

function setupReferenceFlags(PDO $pdo, array $tableFlags, array $recordIds): array
{
    $ids = [];
    foreach ($recordIds as $recordId) {
        $id = (int) $recordId;
        if ($id > 0) {
            $ids[$id] = $id;
        }
    }

    $flags = [];
    foreach ($tableFlags as $table => $flagNames) {
        if (!preg_match('/^[a-zA-Z0-9_]+$/', $table)) {
            throw new InvalidArgumentException('Invalid table name.');
        }
        foreach ($flagNames as $flagName) {
            $flags[$flagName] = [];
        }
    }
    if ($ids === []) {
        return $flags;
    }

    $existingTables = array_fill_keys($pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN), true);
    $tablesWithProductId = [];
    foreach (array_keys($tableFlags) as $table) {
        if (!isset($existingTables[$table])) {
            continue;
        }
        $columns = $pdo->query("SHOW COLUMNS FROM `{$table}`")->fetchAll(PDO::FETCH_COLUMN);
        $tablesWithProductId[$table] = in_array('product_id', $columns, true);
    }

    $placeholders = implode(', ', array_fill(0, count($ids), '?'));
    foreach ($tableFlags as $table => $flagNames) {
        if (empty($tablesWithProductId[$table])) {
            continue;
        }
        $statement = $pdo->prepare(
            "SELECT DISTINCT `product_id` FROM `{$table}` WHERE `product_id` IN ({$placeholders})"
        );
        $statement->execute(array_values($ids));
        while (($productId = $statement->fetchColumn()) !== false) {
            foreach ($flagNames as $flagName) {
                $flags[$flagName][(int) $productId] = true;
            }
        }
    }

    return $flags;
}

function setupForeignKeyReferenceExists(PDO $pdo, string $parentTable, int $recordId): bool
{
    $references = [
        'customers' => [
            ['sales', 'customer_id'],
            ['customer_payments', 'customer_id'],
        ],
        'products' => [
            ['purchase_items', 'product_id'],
            ['sale_items', 'product_id'],
            ['supplier_return_items', 'product_id'],
            ['stock_adjustments', 'product_id'],
            ['warehouse_stock', 'product_id'],
            ['warehouse_stock_transfer_items', 'product_id'],
            ['shop_stock_transfer_items', 'product_id'],
            ['shop_stock_transfer_items', 'destination_product_id'],
            ['stock_cost_layers', 'product_id'],
        ],
        'suppliers' => [
            ['purchase_bills', 'supplier_id'],
            ['supplier_returns', 'supplier_id'],
            ['supplier_payments', 'supplier_id'],
        ],
    ];

    foreach ($references[$parentTable] ?? [] as [$table, $column]) {
        if (setupReferenceExists($pdo, [$table], $column, $recordId)) {
            return true;
        }
    }
    return false;
}

function setupCanEdit(array $user): bool
{
    return userHasPermission($user, 'can_edit');
}

function setupCanDelete(array $user): bool
{
    return userHasPermission($user, 'can_delete');
}
