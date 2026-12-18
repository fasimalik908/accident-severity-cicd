<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\HttpException;
use App\Http\Request;
use App\Repository\TokenRepository;
use App\Repository\UserRepository;

/**
 * Resolves the user behind an "Authorization: Bearer <token>" header.
 */
final class Authenticator
{
    public function __construct(private readonly TokenRepository $tokens, private readonly UserRepository $users)
    {
    }

    /**
     * @return array{id: int, name: string, email: string, password_hash: string, created_at: string}
     */
    public function requireUser(Request $request): array
    {
        $token = $request->bearerToken();
        $userId = $token !== null ? $this->tokens->userIdFor($token) : null;
        $user = $userId !== null ? $this->users->findById($userId) : null;
        if ($user === null) {
            throw new HttpException(401, 'Authentication required');
        }

        return $user;
    }

    /**
     * @param array{id: int, name: string, email: string, password_hash: string, created_at: string} $user
     *
     * @return array{id: int, name: string, email: string, created_at: string}
     */
    public static function publicUser(array $user): array
    {
        return [
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'created_at' => $user['created_at'],
        ];
    }
}
