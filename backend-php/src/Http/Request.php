<?php

declare(strict_types=1);

namespace App\Http;

/**
 * Minimal immutable HTTP request.
 */
final class Request
{
    /** @var array<string, string> */
    private array $headers;

    /**
     * @param array<string, string> $headers
     * @param array<string, mixed>  $query
     */
    public function __construct(
        public readonly string $method,
        public readonly string $path,
        array $headers = [],
        public readonly string $body = '',
        public readonly array $query = [],
    ) {
        $this->headers = array_change_key_case($headers, CASE_LOWER);
    }

    public static function fromGlobals(): self
    {
        $headers = function_exists('getallheaders') ? (getallheaders() ?: []) : [];
        foreach ($_SERVER as $key => $value) {
            if (is_string($value) && str_starts_with((string) $key, 'HTTP_')) {
                $name = str_replace('_', '-', substr((string) $key, 5));
                $headers[$name] ??= $value;
            }
        }
        if (isset($_SERVER['CONTENT_TYPE']) && is_string($_SERVER['CONTENT_TYPE'])) {
            $headers['Content-Type'] ??= $_SERVER['CONTENT_TYPE'];
        }

        $uri = is_string($_SERVER['REQUEST_URI'] ?? null) ? $_SERVER['REQUEST_URI'] : '/';
        $path = parse_url($uri, PHP_URL_PATH);

        return new self(
            method: strtoupper(is_string($_SERVER['REQUEST_METHOD'] ?? null) ? $_SERVER['REQUEST_METHOD'] : 'GET'),
            path: is_string($path) && $path !== '' ? $path : '/',
            headers: array_map('strval', $headers),
            body: (string) file_get_contents('php://input'),
            query: $_GET,
        );
    }

    public function header(string $name): ?string
    {
        return $this->headers[strtolower($name)] ?? null;
    }

    public function bearerToken(): ?string
    {
        $value = $this->header('Authorization');
        if ($value === null || !preg_match('/^Bearer\s+([A-Za-z0-9]+)$/', trim($value), $m)) {
            return null;
        }

        return $m[1];
    }

    /**
     * Decoded JSON object body, or null when the body is not a JSON object.
     *
     * @return array<string, mixed>|null
     */
    public function json(): ?array
    {
        if (trim($this->body) === '') {
            return null;
        }
        $data = json_decode($this->body, true);
        if (!is_array($data) || array_is_list($data) && $data !== []) {
            return null;
        }

        /** @var array<string, mixed> $data */
        return $data;
    }

    public function queryInt(string $name, int $default, int $min, int $max): int
    {
        $value = $this->query[$name] ?? null;
        if (!is_scalar($value) || filter_var($value, FILTER_VALIDATE_INT) === false) {
            return $default;
        }

        return max($min, min($max, (int) $value));
    }
}
