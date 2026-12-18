<?php

declare(strict_types=1);

namespace App\Repository;

use PDO;

final class UserRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array{id: int, name: string, email: string, password_hash: string, created_at: string}|null
     */
    public function findByEmail(string $email): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM users WHERE email = ?');
        $stmt->execute([strtolower($email)]);
        $row = $stmt->fetch();

        return is_array($row) ? self::hydrate($row) : null;
    }

    /**
     * @return array{id: int, name: string, email: string, password_hash: string, created_at: string}|null
     */
    public function findById(int $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM users WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();

        return is_array($row) ? self::hydrate($row) : null;
    }

    public function create(string $name, string $email, string $password): int
    {
        $stmt = $this->pdo->prepare('INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)');
        $stmt->execute([$name, strtolower($email), password_hash($password, PASSWORD_DEFAULT), gmdate('c')]);

        return (int) $this->pdo->lastInsertId();
    }

    /**
     * @param array<mixed> $row
     *
     * @return array{id: int, name: string, email: string, password_hash: string, created_at: string}
     */
    private static function hydrate(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
            'email' => (string) $row['email'],
            'password_hash' => (string) $row['password_hash'],
            'created_at' => (string) $row['created_at'],
        ];
    }
}
