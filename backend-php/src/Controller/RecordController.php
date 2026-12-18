<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\HttpException;
use App\Http\Request;
use App\Http\Response;
use App\Repository\RecordRepository;

/**
 * Listing, details and deletion of the logged-in user's prediction records.
 */
final class RecordController
{
    public function __construct(private readonly RecordRepository $records, private readonly Authenticator $auth)
    {
    }

    public function list(Request $request): Response
    {
        $user = $this->auth->requireUser($request);
        $page = $request->queryInt('page', 1, 1, 100000);
        $perPage = $request->queryInt('per_page', 20, 1, 100);
        $result = $this->records->listForUser($user['id'], $page, $perPage);

        return Response::json([
            'items' => $result['items'],
            'page' => $page,
            'per_page' => $perPage,
            'total' => $result['total'],
        ]);
    }

    /**
     * @param array<string, string> $params
     */
    public function show(Request $request, array $params): Response
    {
        $user = $this->auth->requireUser($request);
        $record = $this->records->findForUser((int) $params['id'], $user['id']);
        if ($record === null) {
            throw new HttpException(404, 'Record not found');
        }

        return Response::json($record);
    }

    /**
     * @param array<string, string> $params
     */
    public function delete(Request $request, array $params): Response
    {
        $user = $this->auth->requireUser($request);
        if (!$this->records->deleteForUser((int) $params['id'], $user['id'])) {
            throw new HttpException(404, 'Record not found');
        }

        return Response::noContent();
    }
}
