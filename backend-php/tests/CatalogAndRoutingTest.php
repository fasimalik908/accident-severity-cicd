<?php

declare(strict_types=1);

namespace Tests;

final class CatalogAndRoutingTest extends ApiTestCase
{
    public function testHealthReportsDatabaseAndMlService(): void
    {
        $res = $this->call('GET', '/api/health');

        self::assertSame(200, $res->status);
        self::assertSame('ok', $res->data['database'] ?? null);
        self::assertSame('ok', $res->data['ml_service'] ?? null);
    }

    public function testHealthStillAnswersWhenMlServiceIsDown(): void
    {
        $this->ml->down = true;
        $res = $this->call('GET', '/api/health');

        self::assertSame(200, $res->status);
        self::assertSame('unavailable', $res->data['ml_service'] ?? null);
    }

    public function testCatalogListsSeverityLevelsAndModel(): void
    {
        $res = $this->call('GET', '/api/catalog');

        self::assertSame(200, $res->status);
        self::assertCount(4, (array) ($res->data['severity_levels'] ?? []));
        self::assertSame('1.0', ((array) ($res->data['deployed_model'] ?? []))['model_version'] ?? null);
    }

    public function testFeatureSchemaComesFromMlService(): void
    {
        $res = $this->call('GET', '/api/catalog/features');

        self::assertSame(200, $res->status);
        self::assertSame('/schema', $this->ml->calls[0]['path']);
    }

    public function testUnknownRouteAndWrongMethod(): void
    {
        self::assertSame(404, $this->call('GET', '/api/nope')->status);
        self::assertSame(405, $this->call('DELETE', '/api/health')->status);
    }

    public function testCorsAllowsConfiguredOriginOnly(): void
    {
        $preflight = $this->call('OPTIONS', '/api/predict', null, ['Origin' => 'http://localhost:4200']);
        self::assertSame(204, $preflight->status);
        self::assertSame('http://localhost:4200', $preflight->headers['Access-Control-Allow-Origin'] ?? null);
        self::assertStringContainsString('Authorization', $preflight->headers['Access-Control-Allow-Headers'] ?? '');

        $other = $this->call('GET', '/api/health', null, ['Origin' => 'https://evil.example']);
        self::assertArrayNotHasKey('Access-Control-Allow-Origin', $other->headers);
    }
}
