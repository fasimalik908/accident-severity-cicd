<?php

declare(strict_types=1);

namespace App\Repository;

use PDO;

/**
 * Opaque bearer tokens. Only a SHA-256 hash of each token is stored.
 */
final class TokenRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array{token: string, expires_at: string}
     */
    public function issue(int $userId, int $ttlHours): array
    {
        $token = bin2hex(random_bytes(32));
        $expiresAt = gmdate('c', time() + $ttlHours * 3600);
        $stmt = $this->pdo->prepare('INSERT INTO api_tokens (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)');
        $stmt->execute([hash('sha256', $token), $userId, $expiresAt, gmdate('c')]);

        return ['token' => $token, 'expires_at' => $expiresAt];
    }

    public function userIdFor(string $token): ?int
    {
        $stmt = $this->pdo->prepare('SELECT user_id, expires_at FROM api_tokens WHERE token_hash = ?');
        $stmt->execute([hash('sha256', $token)]);
        $row = $stmt->fetch();
        if (!is_array($row) || strtotime((string) $row['expires_at']) <= time()) {
            return null;
        }

        return (int) $row['user_id'];
    }

    public function revoke(string $token): void
    {
        $stmt = $this->pdo->prepare('DELETE FROM api_tokens WHERE token_hash = ?');
        $stmt->execute([hash('sha256', $token)]);
    }
}
