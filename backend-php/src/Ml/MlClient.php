<?php

declare(strict_types=1);

namespace App\Ml;

/**
 * Client for the internal Python ML inference service (ml-service).
 */
interface MlClient
{
    /**
     * Call the ML service.
     *
     * @param array<string, mixed>|null $body
     *
     * @throws MlUnavailableException when the service cannot be reached.
     */
    public function request(string $method, string $path, ?array $body = null): MlResult;
}
