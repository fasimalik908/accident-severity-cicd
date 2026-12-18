<?php

declare(strict_types=1);

namespace App\Http;

use RuntimeException;

/**
 * Thrown by controllers to return an error response.
 */
final class HttpException extends RuntimeException
{
    /**
     * @param array<string, mixed> $extra
     */
    public function __construct(public readonly int $status, string $message, public readonly array $extra = [])
    {
        parent::__construct($message, $status);
    }
}
