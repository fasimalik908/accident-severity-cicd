<?php

declare(strict_types=1);

namespace Tests;

use App\Ml\MlClient;
use App\Ml\MlResult;
use App\Ml\MlUnavailableException;

/**
 * In-memory stand-in for the Python ML service.
 */
final class FakeMlClient implements MlClient
{
    public bool $down = false;

    /** @var list<array{method: string, path: string, body: array<string, mixed>|null}> */
    public array $calls = [];

    public function request(string $method, string $path, ?array $body = null): MlResult
    {
        $this->calls[] = ['method' => $method, 'path' => $path, 'body' => $body];
        if ($this->down) {
            throw new MlUnavailableException('down');
        }

        return match ($path) {
            '/health' => new MlResult(200, ['status' => 'ok', 'features' => 12, 'task' => 'classification', 'model_version' => '1.0']),
            '/schema' => new MlResult(200, ['features' => [['name' => 'Hour', 'kind' => 'number']]]),
            '/predict' => isset($body['Hour'])
                ? new MlResult(200, [
                    'prediction' => 3,
                    'label' => 'Severity 3',
                    'classes' => [1, 2, 3, 4],
                    'probabilities' => [0.01, 0.2, 0.75, 0.04],
                    'task' => 'classification',
                    'model_version' => '1.0',
                    'disclaimer' => 'Research prototype',
                ])
                : new MlResult(400, ['error' => 'Input schema mismatch', 'missing' => ['Hour'], 'extra' => []]),
            default => new MlResult(404, ['error' => 'Not found']),
        };
    }
}
