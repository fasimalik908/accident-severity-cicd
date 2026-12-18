<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\HttpException;
use App\Http\Request;
use App\Http\Response;
use App\Ml\MlClient;
use App\Ml\MlUnavailableException;
use App\Repository\RecordRepository;

/**
 * Forwards the 12 at-onset input features to the ML service and stores the
 * result as a prediction record owned by the logged-in user.
 */
final class PredictionController
{
    public function __construct(
        private readonly MlClient $ml,
        private readonly RecordRepository $records,
        private readonly Authenticator $auth,
    ) {
    }

    public function predict(Request $request): Response
    {
        $user = $this->auth->requireUser($request);
        $input = $request->json() ?? throw new HttpException(400, 'Expected a JSON object');

        try {
            $result = $this->ml->request('POST', '/predict', $input);
        } catch (MlUnavailableException) {
            throw new HttpException(503, 'ML service unavailable');
        }

        if ($result->status === 400) {
            // Validation errors from the model schema are passed through unchanged.
            return Response::json($result->body, 400);
        }
        if ($result->status !== 200 || !isset($result->body['prediction'], $result->body['label'])) {
            throw new HttpException(502, 'ML service returned an unexpected response');
        }

        $body = $result->body;
        $classes = array_map('intval', is_array($body['classes'] ?? null) ? array_values($body['classes']) : []);
        $probabilities = array_map('floatval', is_array($body['probabilities'] ?? null) ? array_values($body['probabilities']) : []);
        $saved = $this->records->create(
            $user['id'],
            $input,
            (int) $body['prediction'],
            (string) $body['label'],
            $classes,
            $probabilities,
            (string) ($body['model_version'] ?? 'unknown'),
        );

        return Response::json(['record_id' => $saved['id'], 'created_at' => $saved['created_at']] + $body, 201);
    }
}
