<?php

declare(strict_types=1);

namespace App\Ml;

final class MlResult
{
    /**
     * @param array<string, mixed> $body
     */
    public function __construct(public readonly int $status, public readonly array $body)
    {
    }
}
