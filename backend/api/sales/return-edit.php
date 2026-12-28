<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';
require_once dirname(__DIR__) . '/delete-audit.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'কাস্টমার রিটার্ন পরিবর্তন করতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
requirePermission($user, 'sales');
$body = requestJson();
$action = (string) ($body['action'] ?? '');
if (!in_array($action, ['update', 'delete'], true)) {
    respond(422, false, 'রিটার্ন সম্পাদনা বা মুছার কাজ নির্বাচন করুন।');
}
if ($action === 'update' && !userHasPermission($user, 'can_edit')) {
    respond(403, false, 'কাস্টমার রিটার্ন সম্পাদনার অনুমতি আপনার অ্যাকাউন্টে নেই।');
}
if ($action === 'delete' && !userHasPermission($user, 'can_delete')) {
    respond(403, false, 'কাস্টমার রিটার্ন মুছার অনুমতি আপনার অ্যাকাউন্টে নেই।');
}

$shopId = authorizedShopId($user);
$returnId = filter_var($body['return_id'] ?? null, FILTER_VALIDATE_INT);
if ($returnId === false || $returnId === null || $returnId < 1) {
    respond(422, false, 'সঠিক কাস্টমার রিটার্ন নির্বাচন করুন।');
}

$quantity = null;
$returnDate = null;
if ($action === 'update') {
    $quantity = normalizeBengaliDigits(trim((string) ($body['quantity'] ?? '')));
    if (!preg_match('/^\d{1,9}(?:\.\d{1,3})?$/', $quantity) || (float) $quantity <= 0) {
        respond(422, false, 'ফেরত পরিমাণ শূন্যের বেশি এবং সর্বোচ্চ ৩ দশমিক ঘরে লিখুন।');
    }
    $returnDate = trim((string) ($body['return_date'] ?? ''));
    $parsedDate = DateTimeImmutable::createFromFormat('!Y-m-d', $returnDate);
    if (!$parsedDate || $parsedDate->format('Y-m-d') !== $returnDate || $returnDate > date('Y-m-d')) {
        respond(422, false, 'সঠিক অতীত/আজকের রিটার্নের তারিখ দিন।');
    }
}
$reason = $action === 'delete' ? validatedDeletionReason($body) : null;

function salesReturnMutationFail(PDO $pdo, int $status, string $message): void
{
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    respond($status, false, $message);
}

try {
    $pdo = database();
    $pdo->beginTransaction();
    $returnQuery = $pdo->prepare(
        'SELECT sr.id, sr.sale_id, sr.original_sale_item_id, sr.return_date,
                sr.quantity, sr.unit_price, sr.line_total,
                return_sale.shop_id, return_sale.customer_id, return_sale.invoice_number,
                return_sale.created_at, return_sale.subtotal, return_sale.labor_cost,
                return_sale.delivery_cost, return_sale.vat_amount, return_sale.discount_amount,
                return_sale.special_discount_amount, return_sale.previous_due_amount,
                return_sale.net_amount, return_sale.payment_method, return_sale.payment_received,
                original_sale.sale_source, original_sale.warehouse_id,
                original_item.product_id, original_item.quantity AS original_quantity,
                original_item.line_total AS original_line_total,
                p.product_name
         FROM sale_returns sr
         INNER JOIN sales return_sale ON return_sale.id = sr.sale_id
         INNER JOIN sale_items original_item ON original_item.id = sr.original_sale_item_id
         INNER JOIN sales original_sale ON original_sale.id = original_item.sale_id
         INNER JOIN products p ON p.id = original_item.product_id
         WHERE sr.id = :return_id AND return_sale.shop_id = :shop_id
         FOR UPDATE'
    );
    $returnQuery->execute(['return_id' => $returnId, 'shop_id' => $shopId]);
    $return = $returnQuery->fetch();
    if (!$return) {
        salesReturnMutationFail($pdo, 404, 'কাস্টমার রিটার্নটি পাওয়া যায়নি।');
    }

    $itemReturnsQuery = $pdo->prepare(
        'SELECT id, quantity, line_total
         FROM sale_returns
         WHERE original_sale_item_id = :item_id
         ORDER BY id
         FOR UPDATE'
    );
    $itemReturnsQuery->execute(['item_id' => $return['original_sale_item_id']]);
    $itemReturns = $itemReturnsQuery->fetchAll();

    $allocationQuery = $pdo->prepare(
        'SELECT id, stock_cost_layer_id, quantity, returned_quantity
         FROM sale_cost_allocations
         WHERE sale_item_id = :item_id
         ORDER BY id DESC
         FOR UPDATE'
    );
    $allocationQuery->execute(['item_id' => $return['original_sale_item_id']]);
    $allocations = $allocationQuery->fetchAll();
    if ($allocations === []) {
        salesReturnMutationFail(
            $pdo,
            409,
            'এই পুরোনো বিক্রয়ের FIFO কস্ট-তথ্য নেই; স্টক হিসাব নিরাপদ রাখতে রিটার্ন সম্পাদনা/মুছা বন্ধ।'
        );
    }

    $distributionFor = static function (array $returnRows, array $costAllocations): ?array {
        $assigned = [];
        foreach ($costAllocations as $allocation) {
            $assigned[(int) $allocation['id']] = 0.0;
        }
        foreach ($returnRows as $returnRow) {
            $quantityLeft = (float) $returnRow['quantity'];
            foreach ($costAllocations as $allocation) {
                $allocationId = (int) $allocation['id'];
                $available = (float) $allocation['quantity'] - $assigned[$allocationId];
                if ($available <= 0.000001) {
                    continue;
                }
                $allocated = min($quantityLeft, $available);
                $assigned[$allocationId] += $allocated;
                $quantityLeft -= $allocated;
                if ($quantityLeft <= 0.000001) {
                    break;
                }
            }
            if ($quantityLeft > 0.000001) {
                return null;
            }
        }
        return $assigned;
    };

    $oldDistribution = $distributionFor($itemReturns, $allocations);
    if ($oldDistribution === null) {
        salesReturnMutationFail($pdo, 409, 'রিটার্নের পরিমাণ FIFO কস্ট-তথ্যের সাথে মেলে না; পরিবর্তন করা যায়নি।');
    }
    foreach ($allocations as $allocation) {
        $allocationId = (int) $allocation['id'];
        if (abs($oldDistribution[$allocationId] - (float) $allocation['returned_quantity']) > 0.000001) {
            salesReturnMutationFail($pdo, 409, 'FIFO কস্ট-তথ্য ও রিটার্নের হিসাব মেলে না; পরিবর্তন করা যায়নি।');
        }
    }

    $oldQuantity = (float) $return['quantity'];
    $newQuantity = $action === 'delete' ? 0.0 : (float) $quantity;
    $otherQuantity = 0.0;
    $otherAmount = 0.0;
    $updatedItemReturns = [];
    foreach ($itemReturns as $itemReturn) {
        if ((int) $itemReturn['id'] === (int) $returnId) {
            if ($action === 'update') {
                $updatedItemReturns[] = [
                    'id' => (int) $itemReturn['id'],
                    'quantity' => $newQuantity,
                ];
            }
            continue;
        }
        $otherQuantity += (float) $itemReturn['quantity'];
        $otherAmount += (float) $itemReturn['line_total'];
        $updatedItemReturns[] = [
            'id' => (int) $itemReturn['id'],
            'quantity' => (float) $itemReturn['quantity'],
        ];
    }

    $remainingQuantity = (float) $return['original_quantity'] - $otherQuantity;
    if ($newQuantity > $remainingQuantity + 0.000001) {
        salesReturnMutationFail($pdo, 409, 'ফেরত পরিমাণ অবশিষ্ট বিক্রয় পরিমাণের বেশি হতে পারবে না।');
    }
    $newLineTotal = 0.0;
    if ($action === 'update') {
        $remainingAmount = (float) $return['original_line_total'] - $otherAmount;
        if ($remainingQuantity <= 0.000001 || $remainingAmount < -0.005) {
            salesReturnMutationFail($pdo, 409, 'আগের ফেরতের হিসাব মূল বিক্রয় পণ্যের সাথে মেলে না; পরিবর্তন করা যায়নি।');
        }
        $newLineTotal = $newQuantity >= $remainingQuantity - 0.000001
            ? round($remainingAmount, 2)
            : round($remainingAmount * $newQuantity / $remainingQuantity, 2);
    }

    $newDistribution = $distributionFor($updatedItemReturns, $allocations);
    if ($newDistribution === null) {
        salesReturnMutationFail($pdo, 409, 'নতুন ফেরত পরিমাণ FIFO কস্ট-তথ্যের সাথে মেলে না।');
    }

    $layerQuery = $pdo->prepare(
        'SELECT remaining_quantity FROM stock_cost_layers WHERE id = :id FOR UPDATE'
    );
    $layerUpdate = $pdo->prepare(
        'UPDATE stock_cost_layers
         SET remaining_quantity = remaining_quantity + :quantity
         WHERE id = :id AND remaining_quantity + :minimum_change >= 0'
    );
    $allocationUpdate = $pdo->prepare(
        'UPDATE sale_cost_allocations SET returned_quantity = :quantity WHERE id = :id'
    );
    foreach ($allocations as $allocation) {
        $allocationId = (int) $allocation['id'];
        $change = $newDistribution[$allocationId] - (float) $allocation['returned_quantity'];
        if (abs($change) <= 0.000001) {
            continue;
        }
        $layerQuery->execute(['id' => $allocation['stock_cost_layer_id']]);
        $layerRemaining = $layerQuery->fetchColumn();
        if ($layerRemaining === false || (float) $layerRemaining + $change < -0.000001) {
            salesReturnMutationFail($pdo, 409, 'ফেরত পণ্যের FIFO স্টক পরবর্তী লেনদেনে ব্যবহৃত হয়েছে; পরিবর্তন করা যায়নি।');
        }
        $layerUpdate->execute([
            'quantity' => $change,
            'id' => $allocation['stock_cost_layer_id'],
            'minimum_change' => $change,
        ]);
        if ($layerUpdate->rowCount() !== 1) {
            salesReturnMutationFail($pdo, 409, 'FIFO স্টকের পরিমাণ নিরাপদে পরিবর্তন করা যায়নি।');
        }
        $allocationUpdate->execute([
            'quantity' => $newDistribution[$allocationId],
            'id' => $allocationId,
        ]);
    }

    $stockChange = $newQuantity - $oldQuantity;
    if (abs($stockChange) > 0.000001 && $return['sale_source'] === 'shop') {
        $productQuery = $pdo->prepare(
            'SELECT current_stock FROM products WHERE id = :product_id AND shop_id = :shop_id FOR UPDATE'
        );
        $productQuery->execute(['product_id' => $return['product_id'], 'shop_id' => $shopId]);
        $currentStock = $productQuery->fetchColumn();
        if ($currentStock === false || (float) $currentStock + $stockChange < -0.000001) {
            salesReturnMutationFail($pdo, 409, 'ফেরত পণ্য ইতিমধ্যে বিক্রি/ব্যবহৃত হয়েছে; পরিমাণ কমানো বা মুছা যাবে না।');
        }
        $stockUpdate = $pdo->prepare(
            'UPDATE products SET current_stock = current_stock + :change
             WHERE id = :product_id AND shop_id = :shop_id'
        );
        $stockUpdate->execute([
            'change' => $stockChange,
            'product_id' => $return['product_id'],
            'shop_id' => $shopId,
        ]);
    } elseif (abs($stockChange) > 0.000001) {
        $warehouseQuery = $pdo->prepare(
            'SELECT quantity FROM warehouse_stock
             WHERE warehouse_id = :warehouse_id AND product_id = :product_id
             FOR UPDATE'
        );
        $warehouseQuery->execute([
            'warehouse_id' => $return['warehouse_id'],
            'product_id' => $return['product_id'],
        ]);
        $warehouseStock = $warehouseQuery->fetchColumn();
        if ($warehouseStock === false) {
            if ($stockChange < 0) {
                salesReturnMutationFail($pdo, 409, 'ফেরত পণ্য গুদামের স্টকে নেই; পরিমাণ কমানো বা মুছা যাবে না।');
            }
            $warehouseInsert = $pdo->prepare(
                'INSERT INTO warehouse_stock (warehouse_id, product_id, quantity)
                 VALUES (:warehouse_id, :product_id, :quantity)'
            );
            $warehouseInsert->execute([
                'warehouse_id' => $return['warehouse_id'],
                'product_id' => $return['product_id'],
                'quantity' => $stockChange,
            ]);
        } else {
            if ((float) $warehouseStock + $stockChange < -0.000001) {
                salesReturnMutationFail($pdo, 409, 'ফেরত পণ্য ইতিমধ্যে বিক্রি/ব্যবহৃত হয়েছে; পরিমাণ কমানো বা মুছা যাবে না।');
            }
            $warehouseUpdate = $pdo->prepare(
                'UPDATE warehouse_stock SET quantity = quantity + :change
                 WHERE warehouse_id = :warehouse_id AND product_id = :product_id'
            );
            $warehouseUpdate->execute([
                'change' => $stockChange,
                'warehouse_id' => $return['warehouse_id'],
                'product_id' => $return['product_id'],
            ]);
        }
    }

    $parentReturnsQuery = $pdo->prepare(
        'SELECT id, line_total FROM sale_returns WHERE sale_id = :sale_id FOR UPDATE'
    );
    $parentReturnsQuery->execute(['sale_id' => $return['sale_id']]);
    $parentReturns = $parentReturnsQuery->fetchAll();
    $oldParentReturnAmount = 0.0;
    foreach ($parentReturns as $parentReturn) {
        $oldParentReturnAmount += (float) $parentReturn['line_total'];
    }
    $newParentReturnAmount = $oldParentReturnAmount - (float) $return['line_total'] + $newLineTotal;
    $grossAmount = round(
        (float) $return['subtotal'] + (float) $return['labor_cost']
        + (float) $return['delivery_cost'] + (float) $return['vat_amount']
        - (float) $return['discount_amount'],
        2
    );
    $invoiceAmount = round(
        $grossAmount - $newParentReturnAmount - (float) $return['special_discount_amount'],
        2
    );
    $previousDue = (float) $return['previous_due_amount'];
    $paymentReceived = (float) $return['payment_received'];
    if ($return['customer_id'] === null) {
        if (($invoiceAmount >= 0 && abs($paymentReceived - $invoiceAmount) > 0.005)
            || ($invoiceAmount < 0 && $paymentReceived > 0.005)) {
            salesReturnMutationFail(
                $pdo,
                409,
                'এই রিটার্ন পরিবর্তনে ওয়াক-ইন বিলের জমার হিসাব বদলাবে; আগে বিলটি ঠিক করুন।'
            );
        }
        $presentDue = 0.0;
        $netAmount = 0.0;
        $cashRefundAmount = max(0.0, round(-$invoiceAmount, 2));
    } else {
        if ($return['payment_method'] === 'credit' && $paymentReceived !== 0.0) {
            salesReturnMutationFail($pdo, 409, 'বাকি পেমেন্টে জমার পরিমাণ শূন্য রাখতে হবে।');
        }
        if ($return['payment_method'] !== 'credit'
            && $paymentReceived > max(0.0, $previousDue + $invoiceAmount)) {
            salesReturnMutationFail($pdo, 409, 'নতুন বিলের তুলনায় জমার পরিমাণ বেশি; আগে পেমেন্ট হিসাব ঠিক করুন।');
        }
        if ($return['payment_method'] !== 'credit' && $paymentReceived === 0.0
            && $previousDue + $invoiceAmount > 0) {
            salesReturnMutationFail($pdo, 409, 'জমা না থাকলে পেমেন্ট পদ্ধতি “বাকিতে” হতে হবে।');
        }
        $presentDue = round(
            $previousDue + $grossAmount - $newParentReturnAmount - $paymentReceived,
            2
        );
        $netAmount = round($presentDue - (float) $return['special_discount_amount'], 2);
        $cashRefundAmount = 0.0;
    }

    if ($action === 'update') {
        $returnUpdate = $pdo->prepare(
            'UPDATE sale_returns
             SET return_date = :return_date, quantity = :quantity, line_total = :line_total
             WHERE id = :return_id'
        );
        $returnUpdate->execute([
            'return_date' => $returnDate,
            'quantity' => $newQuantity,
            'line_total' => $newLineTotal,
            'return_id' => $returnId,
        ]);
    } else {
        $returnDelete = $pdo->prepare('DELETE FROM sale_returns WHERE id = :return_id');
        $returnDelete->execute(['return_id' => $returnId]);
    }

    $saleUpdate = $pdo->prepare(
        'UPDATE sales
         SET sales_return_amount = :return_amount, net_amount = :net_amount,
             present_due = :present_due, cash_refund_amount = :cash_refund
         WHERE id = :sale_id AND shop_id = :shop_id'
    );
    $saleUpdate->execute([
        'return_amount' => round($newParentReturnAmount, 2),
        'net_amount' => $netAmount,
        'present_due' => $presentDue,
        'cash_refund' => $cashRefundAmount,
        'sale_id' => $return['sale_id'],
        'shop_id' => $shopId,
    ]);

    if ($return['customer_id'] !== null) {
        $customerLock = $pdo->prepare(
            'SELECT current_balance FROM customers WHERE id = :customer_id AND shop_id = :shop_id FOR UPDATE'
        );
        $customerLock->execute(['customer_id' => $return['customer_id'], 'shop_id' => $shopId]);
        $currentBalance = $customerLock->fetchColumn();
        if ($currentBalance === false) {
            salesReturnMutationFail($pdo, 409, 'কাস্টমারের বকেয়া হিসাব পাওয়া যায়নি।');
        }
        $laterActivity = $pdo->prepare(
            'SELECT 1 FROM (
                 SELECT created_at AS activity_at
                 FROM sales
                 WHERE shop_id = :shop_id AND customer_id = :customer_id
                   AND id <> :sale_id AND created_at > :created_at
                 UNION ALL
                 SELECT created_at AS activity_at
                 FROM customer_refunds
                 WHERE shop_id = :refund_shop_id AND customer_id = :refund_customer_id
                   AND created_at >= :refund_created_at
             ) later_activity
             LIMIT 1'
        );
        $laterActivity->execute([
            'shop_id' => $shopId,
            'customer_id' => $return['customer_id'],
            'sale_id' => $return['sale_id'],
            'created_at' => $return['created_at'],
            'refund_shop_id' => $shopId,
            'refund_customer_id' => $return['customer_id'],
            'refund_created_at' => $return['created_at'],
        ]);
        if ($laterActivity->fetchColumn()) {
            salesReturnMutationFail(
                $pdo,
                409,
                'এই কাস্টমারের পরবর্তী বিক্রয়/টাকা ফেরত আছে; বকেয়ার হিসাব নিরাপদ রাখতে রিটার্ন পরিবর্তন বন্ধ।'
            );
        }
        $balanceUpdate = $pdo->prepare(
            'UPDATE customers SET current_balance = :current_balance
             WHERE id = :customer_id AND shop_id = :shop_id'
        );
        $balanceUpdate->execute([
            'current_balance' => (float) $currentBalance + $netAmount - (float) $return['net_amount'],
            'customer_id' => $return['customer_id'],
            'shop_id' => $shopId,
        ]);
    }

    $saleItemsQuery = $pdo->prepare('SELECT id FROM sale_items WHERE sale_id = :sale_id FOR UPDATE');
    $saleItemsQuery->execute(['sale_id' => $return['sale_id']]);
    $hasSaleItems = $saleItemsQuery->fetchColumn() !== false;
    $remainingParentReturnsQuery = $pdo->prepare(
        'SELECT id FROM sale_returns WHERE sale_id = :sale_id LIMIT 1 FOR UPDATE'
    );
    $remainingParentReturnsQuery->execute(['sale_id' => $return['sale_id']]);
    $hasParentReturns = $remainingParentReturnsQuery->fetchColumn() !== false;
    $deletedParentSale = false;
    if ($action === 'delete' && !$hasSaleItems && !$hasParentReturns) {
        if ($return['customer_id'] !== null) {
            $removeSaleBalance = $pdo->prepare(
                'UPDATE customers SET current_balance = current_balance - (:net_amount - :previous_due)
                 WHERE id = :customer_id AND shop_id = :shop_id'
            );
            $removeSaleBalance->execute([
                'net_amount' => $netAmount,
                'previous_due' => $previousDue,
                'customer_id' => $return['customer_id'],
                'shop_id' => $shopId,
            ]);
        }
        $saleLabel = trim((string) ($return['invoice_number'] ?? ''));
        if ($saleLabel === '') {
            $saleLabel = 'রিটার্ন বিল #' . $return['sale_id'];
        }
        recordDeletionAudit($pdo, $shopId, $user, 'sale', (int) $return['sale_id'], $saleLabel, $reason);
        $saleDelete = $pdo->prepare('DELETE FROM sales WHERE id = :sale_id AND shop_id = :shop_id');
        $saleDelete->execute(['sale_id' => $return['sale_id'], 'shop_id' => $shopId]);
        $deletedParentSale = true;
    }

    if ($action === 'delete') {
        $returnLabel = 'কাস্টমার রিটার্ন #' . $returnId . ' · ' . $return['product_name'];
        recordDeletionAudit($pdo, $shopId, $user, 'sale_return', (int) $returnId, $returnLabel, $reason);
    }

    $pdo->commit();
    $message = $action === 'update' ? 'কাস্টমার রিটার্ন সম্পাদনা হয়েছে।' : 'কাস্টমার রিটার্ন মুছে ফেলা হয়েছে।';
    if ($deletedParentSale) {
        $message .= ' খালি রিটার্ন বিলটিও মুছে ফেলা হয়েছে।';
    }
    respond(200, true, $message, [
        'return_id' => (int) $returnId,
        'return_sale_id' => (int) $return['sale_id'],
        'sale_deleted' => $deletedParentSale,
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Customer return mutation failed for user ' . $user['id'] . ': ' . $exception->getMessage());
    respond(500, false, 'কাস্টমার রিটার্ন পরিবর্তন করা যায়নি। সার্ভার সেটিংস পরীক্ষা করুন।');
}
