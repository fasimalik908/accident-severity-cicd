<?php

declare(strict_types=1);

namespace App;

use App\Controller\AuthController;
use App\Controller\Authenticator;
use App\Controller\CatalogController;
use App\Controller\PredictionController;
use App\Controller\RecordController;
use App\Http\HttpException;
use App\Http\Request;
use App\Http\Response;
use App\Http\Router;
use App\Ml\HttpMlClient;
use App\Ml\MlClient;
use App\Repository\RecordRepository;
use App\Repository\TokenRepository;
use App\Repository\UserRepository;
use PDO;
use Throwable;

/**
 * Application kernel: wires repositories and controllers, routes requests
 * and applies CORS headers.
 */
final class App
{
    private Router $router;

    public function __construct(private readonly Config $config, PDO $pdo, MlClient $ml)
    {
        $users = new UserRepository($pdo);
        $tokens = new TokenRepository($pdo);
        $records = new RecordRepository($pdo);
        $auth = new Authenticator($tokens, $users);

        $authController = new AuthController($users, $tokens, $auth, $config->tokenTtlHours);
        $prediction = new PredictionController($ml, $records, $auth);
        $recordController = new RecordController($records, $auth);
        $catalog = new CatalogController($ml, $pdo);

        $r = new Router();
        $r->add('GET', '/api/health', fn () => $catalog->health());
        $r->add('GET', '/api/catalog', fn () => $catalog->catalog());
        $r->add('GET', '/api/catalog/features', fn () => $catalog->features());
        $r->add('POST', '/api/auth/register', fn (Request $q) => $authController->register($q));
        $r->add('POST', '/api/auth/login', fn (Request $q) => $authController->login($q));
        $r->add('POST', '/api/auth/logout', fn (Request $q) => $authController->logout($q));
        $r->add('GET', '/api/auth/me', fn (Request $q) => $authController->me($q));
        $r->add('POST', '/api/predict', fn (Request $q) => $prediction->predict($q));
        $r->add('GET', '/api/records', fn (Request $q) => $recordController->list($q));
        $r->add('GET', '/api/records/{id}', fn (Request $q, array $p) => $recordController->show($q, $p));
        $r->add('DELETE', '/api/records/{id}', fn (Request $q, array $p) => $recordController->delete($q, $p));
        $this->router = $r;
    }

    public static function fromEnvironment(): self
    {
        $config = Config::fromEnvironment();

        return new self($config, Database::connect($config->dbPath), new HttpMlClient($config->mlServiceUrl));
    }

    public function handle(Request $request): Response
    {
        if ($request->method === 'OPTIONS') {
            return $this->withCors($request, Response::noContent());
        }

        try {
            $response = $this->router->dispatch($request);
        } catch (HttpException $e) {
            $response = Response::error($e->status, $e->getMessage(), $e->extra);
        } catch (Throwable $e) {
            error_log('Unhandled error: ' . $e->getMessage());
            $response = Response::error(500, 'Internal server error');
        }

        return $this->withCors($request, $response);
    }

    private function withCors(Request $request, Response $response): Response
    {
        $origin = $request->header('Origin');
        if ($origin === null) {
            return $response;
        }
        $allowed = in_array('*', $this->config->allowedOrigins, true) || in_array($origin, $this->config->allowedOrigins, true);
        if (!$allowed) {
            return $response;
        }

        return $response
            ->withHeader('Access-Control-Allow-Origin', $origin)
            ->withHeader('Vary', 'Origin')
            ->withHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
            ->withHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
            ->withHeader('Access-Control-Max-Age', '600');
    }
}
