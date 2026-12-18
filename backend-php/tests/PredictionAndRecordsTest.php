<?php

declare(strict_types=1);

namespace Tests;

final class PredictionAndRecordsTest extends ApiTestCase
{
    public function testPredictRequiresLogin(): void
    {
        self::assertSame(401, $this->call('POST', '/api/predict', self::samplePayload())->status);
        self::assertSame([], $this->ml->calls);
    }

    public function testPredictForwardsToMlServiceAndSavesRecord(): void
    {
        $token = $this->registerAndLogin();
        $res = $this->call('POST', '/api/predict', self::samplePayload(), self::bearer($token));

        self::assertSame(201, $res->status);
        self::assertSame('Severity 3', $res->data['label'] ?? null);
        self::assertSame(1, $res->data['record_id'] ?? null);
        self::assertSame('/predict', $this->ml->calls[0]['path']);
        self::assertSame(self::samplePayload(), $this->ml->calls[0]['body']);

        $detail = $this->call('GET', '/api/records/1', null, self::bearer($token));
        self::assertSame(200, $detail->status);
        self::assertSame(3, $detail->data['prediction'] ?? null);
        self::assertSame(self::samplePayload()['State'], ((array) ($detail->data['input'] ?? []))['State'] ?? null);
        self::assertSame([0.01, 0.2, 0.75, 0.04], $detail->data['probabilities'] ?? null);
    }

    public function testMlValidationErrorIsPassedThroughAndNothingIsSaved(): void
    {
        $token = $this->registerAndLogin();
        $res = $this->call('POST', '/api/predict', ['State' => 'PA'], self::bearer($token));

        self::assertSame(400, $res->status);
        self::assertSame('Input schema mismatch', $res->data['error'] ?? null);
        self::assertSame(0, $this->call('GET', '/api/records', null, self::bearer($token))->data['total'] ?? null);
    }

    public function testMlServiceDownReturns503(): void
    {
        $token = $this->registerAndLogin();
        $this->ml->down = true;

        self::assertSame(503, $this->call('POST', '/api/predict', self::samplePayload(), self::bearer($token))->status);
    }

    public function testRecordsArePaginatedNewestFirst(): void
    {
        $token = $this->registerAndLogin();
        for ($i = 0; $i < 3; $i++) {
            $this->call('POST', '/api/predict', self::samplePayload(), self::bearer($token));
        }
        $res = $this->call('GET', '/api/records', null, self::bearer($token), ['page' => '1', 'per_page' => '2']);

        self::assertSame(200, $res->status);
        self::assertSame(3, $res->data['total'] ?? null);
        $items = (array) ($res->data['items'] ?? []);
        self::assertCount(2, $items);
        self::assertSame(3, ((array) $items[0])['id'] ?? null);
    }

    public function testUsersCannotSeeOrDeleteEachOthersRecords(): void
    {
        $owner = $this->registerAndLogin('owner@example.com');
        $this->call('POST', '/api/predict', self::samplePayload(), self::bearer($owner));
        $other = $this->registerAndLogin('other@example.com');

        self::assertSame(404, $this->call('GET', '/api/records/1', null, self::bearer($other))->status);
        self::assertSame(404, $this->call('DELETE', '/api/records/1', null, self::bearer($other))->status);
        self::assertSame(204, $this->call('DELETE', '/api/records/1', null, self::bearer($owner))->status);
        self::assertSame(404, $this->call('GET', '/api/records/1', null, self::bearer($owner))->status);
    }
}
