<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\HttpException;
use App\Http\Request;
use App\Http\Response;
use App\Repository\TokenRepository;
use App\Repository\UserRepository;

/**
 * User registration, login (bearer token), logout and profile.
 */
final class AuthController
{
    public function __construct(
        private readonly UserRepository $users,
        private readonly TokenRepository $tokens,
        private readonly Authenticator $auth,
        private readonly int $tokenTtlHours,
    ) {
    }

    public function register(Request $request): Response
    {
        $data = $request->json() ?? throw new HttpException(400, 'Expected a JSON object');
        $name = trim(is_string($data['name'] ?? null) ? $data['name'] : '');
        $email = trim(is_string($data['email'] ?? null) ? $data['email'] : '');
        $password = is_string($data['password'] ?? null) ? $data['password'] : '';

        $errors = [];
        if (mb_strlen($name) < 2 || mb_strlen($name) > 100) {
            $errors['name'] = 'must be 2-100 characters';
        }
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            $errors['email'] = 'must be a valid email address';
        }
        if (strlen($password) < 8) {
            $errors['password'] = 'must be at least 8 characters';
        }
        if ($errors !== []) {
            throw new HttpException(422, 'Validation failed', ['fields' => $errors]);
        }
        if ($this->users->findByEmail($email) !== null) {
            throw new HttpException(409, 'Email is already registered');
        }

        $id = $this->users->create($name, $email, $password);
        $user = $this->users->findById($id);
        assert($user !== null);

        return Response::json(Authenticator::publicUser($user), 201);
    }

    public function login(Request $request): Response
    {
        $data = $request->json() ?? throw new HttpException(400, 'Expected a JSON object');
        $email = is_string($data['email'] ?? null) ? trim($data['email']) : '';
        $password = is_string($data['password'] ?? null) ? $data['password'] : '';

        $user = $this->users->findByEmail($email);
        if ($user === null || !password_verify($password, $user['password_hash'])) {
            throw new HttpException(401, 'Invalid email or password');
        }

        $token = $this->tokens->issue($user['id'], $this->tokenTtlHours);

        return Response::json([
            'token' => $token['token'],
            'token_type' => 'Bearer',
            'expires_at' => $token['expires_at'],
            'user' => Authenticator::publicUser($user),
        ]);
    }

    public function logout(Request $request): Response
    {
        $this->auth->requireUser($request);
        $this->tokens->revoke((string) $request->bearerToken());

        return Response::noContent();
    }

    public function me(Request $request): Response
    {
        return Response::json(Authenticator::publicUser($this->auth->requireUser($request)));
    }
}
