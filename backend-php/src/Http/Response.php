<?php

declare(strict_types=1);

namespace App\Http;

/**
 * JSON HTTP response.
 */
final class Response
{
    /** @var array<string, string> */
    public array $headers = ['Content-Type' => 'application/json; charset=utf-8'];

    /**
     * @param array<string, mixed>|null $data
     */
    public function __construct(
        public readonly int $status = 200,
        public readonly ?array $data = null,
    ) {
    }

    /**
     * @param array<string, mixed> $data
     */
    public static function json(array $data, int $status = 200): self
    {
        return new self($status, $data);
    }

    /**
     * @param array<string, mixed> $extra
     */
    public static function error(int $status, string $message, array $extra = []): self
    {
        return new self($status, ['error' => $message] + $extra);
    }

    public static function noContent(): self
    {
        return new self(204, null);
    }

    public function withHeader(string $name, string $value): self
    {
        $clone = clone $this;
        $clone->headers[$name] = $value;

        return $clone;
    }

    public function body(): string
    {
        if ($this->data === null) {
            return '';
        }

        return (string) json_encode($this->data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    }

    public function send(): void
    {
        http_response_code($this->status);
        foreach ($this->headers as $name => $value) {
            header($name . ': ' . $value);
        }
        echo $this->body();
    }
}
