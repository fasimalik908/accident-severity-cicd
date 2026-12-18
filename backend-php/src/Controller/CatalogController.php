<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\HttpException;
use App\Http\Response;
use App\Ml\MlClient;
use App\Ml\MlUnavailableException;
use PDO;

/**
 * Public catalog: severity levels, deployed model and research summary,
 * the input-feature schema, and the service health check.
 */
final class CatalogController
{
    private const SEVERITY_LEVELS = [
        ['level' => 1, 'label' => 'Severity 1', 'meaning' => 'Lowest traffic impact (short delay)'],
        ['level' => 2, 'label' => 'Severity 2', 'meaning' => 'Moderate traffic impact'],
        ['level' => 3, 'label' => 'Severity 3', 'meaning' => 'High traffic impact'],
        ['level' => 4, 'label' => 'Severity 4', 'meaning' => 'Highest traffic impact (long delay)'],
    ];

    public function __construct(private readonly MlClient $ml, private readonly PDO $pdo)
    {
    }

    public function catalog(): Response
    {
        return Response::json([
            'severity_levels' => self::SEVERITY_LEVELS,
            'deployed_model' => $this->mlHealth(),
            'research' => [
                'title' => 'Leakage-Aware, Cost-Sensitive Prediction of Accident Severity at Onset with Temporal Validation',
                'dataset' => 'US-Accidents 2016-2023 (300,000-record random sample, seed 42, equal draws from 7 shards)',
                'base_paper' => 'Alobidan et al., Electronics 2026, 15(6), 1308 (WCFR feature selection)',
                'deployed_model_note' => '12-input at-onset LightGBM model from the course project',
                'paper_results' => [
                    'final_model_macro_f1' => 58.44,
                    'final_model_accuracy' => 87.27,
                    'base_paper_macro_f1' => 54.76,
                ],
            ],
        ]);
    }

    public function features(): Response
    {
        try {
            $result = $this->ml->request('GET', '/schema');
        } catch (MlUnavailableException) {
            throw new HttpException(503, 'ML service unavailable');
        }
        if ($result->status !== 200) {
            throw new HttpException(502, 'ML service returned an unexpected response');
        }

        return Response::json($result->body);
    }

    public function health(): Response
    {
        $database = 'ok';
        try {
            $this->pdo->query('SELECT COUNT(*) FROM users');
        } catch (\Throwable) {
            $database = 'error';
        }
        $ml = $this->mlHealth();

        return Response::json([
            'status' => $database === 'ok' ? 'ok' : 'error',
            'service' => 'backend-php',
            'php_version' => PHP_VERSION,
            'database' => $database,
            'ml_service' => $ml === null ? 'unavailable' : 'ok',
        ], $database === 'ok' ? 200 : 503);
    }

    /**
     * @return array<string, mixed>|null
     */
    private function mlHealth(): ?array
    {
        try {
            $result = $this->ml->request('GET', '/health');
        } catch (MlUnavailableException) {
            return null;
        }

        return $result->status === 200 ? $result->body : null;
    }
}
