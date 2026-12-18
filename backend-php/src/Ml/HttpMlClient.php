<?php

declare(strict_types=1);

namespace App\Ml;

/**
 * cURL implementation of MlClient. The ML service is only reachable on the
 * internal Docker network (ML_SERVICE_URL, e.g. http://ml-service:5000).
 */
final class HttpMlClient implements MlClient
{
    public function __construct(private readonly string $baseUrl, private readonly int $timeoutSeconds = 10)
    {
    }

    public function request(string $method, string $path, ?array $body = null): MlResult
    {
        $ch = curl_init($this->baseUrl . $path);
        $headers = ['Accept: application/json'];
        $options = [
            CURLOPT_CUSTOMREQUEST => strtoupper($method),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => $this->timeoutSeconds,
        ];
        if ($body !== null) {
            $headers[] = 'Content-Type: application/json';
            $options[CURLOPT_POSTFIELDS] = (string) json_encode($body, JSON_PRESERVE_ZERO_FRACTION);
        }
        $options[CURLOPT_HTTPHEADER] = $headers;
        curl_setopt_array($ch, $options);

        $raw = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $error = curl_error($ch);

        if (!is_string($raw) || $status === 0) {
            throw new MlUnavailableException('ML service unreachable: ' . $error);
        }

        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            $decoded = ['error' => 'ML service returned a non-JSON response'];
        }

        /** @var array<string, mixed> $decoded */
        return new MlResult($status, $decoded);
    }
}
