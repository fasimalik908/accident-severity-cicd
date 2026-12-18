<?php

declare(strict_types=1);

namespace App\Repository;

use PDO;

/**
 * Stored prediction results ("records") per user.
 */
final class RecordRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed> $input
     * @param list<int>            $classes
     * @param list<float>          $probabilities
     *
     * @return array<string, mixed>
     */
    public function create(int $userId, array $input, int $prediction, string $label, array $classes, array $probabilities, string $modelVersion): array
    {
        $createdAt = gmdate('c');
        $stmt = $this->pdo->prepare(
            'INSERT INTO prediction_records (user_id, input_json, prediction, label, classes_json, probabilities_json, model_version, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $userId,
            json_encode($input, JSON_PRESERVE_ZERO_FRACTION),
            $prediction,
            $label,
            json_encode($classes),
            json_encode($probabilities, JSON_PRESERVE_ZERO_FRACTION),
            $modelVersion,
            $createdAt,
        ]);

        return ['id' => (int) $this->pdo->lastInsertId(), 'created_at' => $createdAt];
    }

    /**
     * @return array{items: list<array<string, mixed>>, total: int}
     */
    public function listForUser(int $userId, int $page, int $perPage): array
    {
        $count = $this->pdo->prepare('SELECT COUNT(*) FROM prediction_records WHERE user_id = ?');
        $count->execute([$userId]);
        $total = (int) $count->fetchColumn();

        $stmt = $this->pdo->prepare(
            'SELECT id, prediction, label, model_version, created_at FROM prediction_records
             WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?'
        );
        $stmt->bindValue(1, $userId, PDO::PARAM_INT);
        $stmt->bindValue(2, $perPage, PDO::PARAM_INT);
        $stmt->bindValue(3, ($page - 1) * $perPage, PDO::PARAM_INT);
        $stmt->execute();

        $items = [];
        foreach ($stmt->fetchAll() as $row) {
            /** @var array<string, mixed> $row */
            $items[] = [
                'id' => (int) $row['id'],
                'prediction' => (int) $row['prediction'],
                'label' => (string) $row['label'],
                'model_version' => (string) $row['model_version'],
                'created_at' => (string) $row['created_at'],
            ];
        }

        return ['items' => $items, 'total' => $total];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findForUser(int $id, int $userId): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM prediction_records WHERE id = ? AND user_id = ?');
        $stmt->execute([$id, $userId]);
        $row = $stmt->fetch();
        if (!is_array($row)) {
            return null;
        }

        return [
            'id' => (int) $row['id'],
            'input' => json_decode((string) $row['input_json'], true),
            'prediction' => (int) $row['prediction'],
            'label' => (string) $row['label'],
            'classes' => json_decode((string) $row['classes_json'], true),
            'probabilities' => json_decode((string) $row['probabilities_json'], true),
            'model_version' => (string) $row['model_version'],
            'created_at' => (string) $row['created_at'],
        ];
    }

    public function deleteForUser(int $id, int $userId): bool
    {
        $stmt = $this->pdo->prepare('DELETE FROM prediction_records WHERE id = ? AND user_id = ?');
        $stmt->execute([$id, $userId]);

        return $stmt->rowCount() > 0;
    }
}
