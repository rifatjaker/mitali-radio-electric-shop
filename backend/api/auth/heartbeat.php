<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, false, 'সেশন সচল রাখতে POST অনুরোধ পাঠান।');
}

$user = authenticatedUser();
$token = bearerToken();
if ($token === null) {
    respond(401, false, 'আপনার লগইন সেশন পাওয়া যায়নি। আবার লগইন করুন।');
}
$claims = decodeToken($token);
if ($claims === null) {
    respond(401, false, 'আপনার লগইন সেশনের মেয়াদ শেষ হয়েছে। আবার লগইন করুন।');
}

$refreshedToken = null;
if ((int) $claims['exp'] <= time() + 300) {
    $refreshedToken = createToken($user);
}
$activeToken = $refreshedToken ?? $token;

try {
    $pdo = database();
    $pdo->beginTransaction();
    $cleanupPresence = $pdo->prepare(
        'DELETE FROM user_presence_sessions WHERE last_seen_at < CURRENT_DATE()'
    );
    $cleanupPresence->execute();
    $statement = $pdo->prepare(
        'INSERT INTO user_presence_sessions (token_hash, user_id, last_seen_at)
         VALUES (:token_hash, :user_id, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), last_seen_at = CURRENT_TIMESTAMP'
    );
    $statement->execute([
        'token_hash' => hash('sha256', $activeToken),
        'user_id' => $user['id'],
    ]);
    if ($refreshedToken !== null) {
        $deleteOldSession = $pdo->prepare(
            'DELETE FROM user_presence_sessions WHERE token_hash = :token_hash AND user_id = :user_id'
        );
        $deleteOldSession->execute([
            'token_hash' => hash('sha256', $token),
            'user_id' => $user['id'],
        ]);
    }
    $pdo->commit();
    respond(200, true, 'সেশন সচল রাখা হয়েছে।', ['token' => $refreshedToken]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if (isset($pdo)) {
        recordUserSessionStatus(
            $pdo,
            (int) $user['id'],
            'heartbeat_error',
            'সেশন সচল রাখার অনুরোধ সার্ভারে ব্যর্থ হয়েছে।',
            '/auth/heartbeat.php',
            500
        );
    }
    error_log('User presence heartbeat failed: ' . $exception->getMessage());
    respond(500, false, 'সেশন সচল রাখা যায়নি। ডেটাবেজ সেটিংস পরীক্ষা করুন।');
}
