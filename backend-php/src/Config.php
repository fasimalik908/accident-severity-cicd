<?php

declare(strict_types=1);

namespace App;

/**
 * Runtime configuration, read from environment variables (see .env.example).
 */
final class Config
{
    /**
     * @param list<string> $allowedOrigins
     */
    public function __construct(
        public readonly string $dbPath,
        public readonly string $mlServiceUrl,
        public readonly array $allowedOrigins,
        public readonly int $tokenTtlHours,
    ) {
    }

    public static function fromEnvironment(): self
    {
        $origins = (string) (getenv('ALLOWED_ORIGINS') ?: 'http://localhost:4200,http://127.0.0.1:4200');

        return new self(
            dbPath: (string) (getenv('DB_PATH') ?: dirname(__DIR__) . '/var/app.sqlite'),
            mlServiceUrl: rtrim((string) (getenv('ML_SERVICE_URL') ?: 'http://127.0.0.1:5000'), '/'),
            allowedOrigins: array_values(array_filter(array_map('trim', explode(',', $origins)))),
            tokenTtlHours: max(1, (int) (getenv('TOKEN_TTL_HOURS') ?: 24)),
        );
    }
}
