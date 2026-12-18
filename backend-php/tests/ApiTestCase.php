<?php

declare(strict_types=1);

namespace Tests;

use App\App;
use App\Config;
use App\Database;
use App\Http\Request;
use App\Http\Response;
use PHPUnit\Framework\TestCase;

/**
 * Runs requests through the real application with an in-memory SQLite
 * database and a fake ML service.
 */
abstract class ApiTestCase extends TestCase
{
    protected FakeMlClient $ml;
    protected App $app;

    protected function setUp(): void
    {
        $this->ml = new FakeMlClient();
        $config = new Config(':memory:', 'http://ml.test', ['http://localhost:4200'], 24);
        $this->app = new App($config, Database::connect(':memory:'), $this->ml);
    }

    /**
     * @param array<string, mixed>|null  $json
     * @param array<string, string>      $headers
     * @param array<string, mixed>       $query
     */
    protected function call(string $method, string $path, ?array $json = null, array $headers = [], array $query = []): Response
    {
        $body = $json === null ? '' : (string) json_encode($json, JSON_PRESERVE_ZERO_FRACTION);

        return $this->app->handle(new Request($method, $path, $headers, $body, $query));
    }

    protected function registerAndLogin(string $email = 'student@example.com'): string
    {
        $this->call('POST', '/api/auth/register', ['name' => 'Test Student', 'email' => $email, 'password' => 'secret123']);
        $login = $this->call('POST', '/api/auth/login', ['email' => $email, 'password' => 'secret123']);
        self::assertSame(200, $login->status);
        $token = $login->data['token'] ?? null;
        self::assertIsString($token);

        return $token;
    }

    /**
     * @return array<string, string>
     */
    protected static function bearer(string $token): array
    {
        return ['Authorization' => 'Bearer ' . $token];
    }

    /**
     * @return array<string, mixed>
     */
    protected static function samplePayload(): array
    {
        return [
            'Source' => 'Source2', 'State' => 'PA', 'Hour' => 17, 'Day_of_Week' => 1,
            'Temperature(F)' => 36.0, 'Humidity(%)' => 59.0, 'Visibility(mi)' => 10.0, 'Wind_Speed(mph)' => 9.0,
            'Weather_Condition' => 'Fair', 'Crossing' => false, 'Junction' => true, 'Traffic_Signal' => false,
        ];
    }
}
