<?php

declare(strict_types=1);

namespace Tests;

final class AuthTest extends ApiTestCase
{
    public function testRegisterCreatesUserWithoutExposingPassword(): void
    {
        $res = $this->call('POST', '/api/auth/register', ['name' => 'Ali', 'email' => 'Ali@Example.com', 'password' => 'secret123']);

        self::assertSame(201, $res->status);
        self::assertSame('ali@example.com', $res->data['email'] ?? null);
        self::assertArrayNotHasKey('password_hash', $res->data ?? []);
    }

    public function testRegisterRejectsInvalidInput(): void
    {
        $res = $this->call('POST', '/api/auth/register', ['name' => 'A', 'email' => 'not-an-email', 'password' => 'short']);

        self::assertSame(422, $res->status);
        self::assertSame(['name', 'email', 'password'], array_keys((array) ($res->data['fields'] ?? [])));
    }

    public function testRegisterRejectsDuplicateEmail(): void
    {
        $user = ['name' => 'Ali', 'email' => 'ali@example.com', 'password' => 'secret123'];
        $this->call('POST', '/api/auth/register', $user);

        self::assertSame(409, $this->call('POST', '/api/auth/register', $user)->status);
    }

    public function testLoginReturnsBearerToken(): void
    {
        $token = $this->registerAndLogin();
        $me = $this->call('GET', '/api/auth/me', null, self::bearer($token));

        self::assertSame(64, strlen($token));
        self::assertSame(200, $me->status);
        self::assertSame('student@example.com', $me->data['email'] ?? null);
    }

    public function testLoginRejectsWrongPassword(): void
    {
        $this->registerAndLogin();
        $res = $this->call('POST', '/api/auth/login', ['email' => 'student@example.com', 'password' => 'wrong-password']);

        self::assertSame(401, $res->status);
    }

    public function testLogoutRevokesToken(): void
    {
        $token = $this->registerAndLogin();

        self::assertSame(204, $this->call('POST', '/api/auth/logout', null, self::bearer($token))->status);
        self::assertSame(401, $this->call('GET', '/api/auth/me', null, self::bearer($token))->status);
    }

    public function testInvalidJsonBodyIsRejected(): void
    {
        $res = $this->app->handle(new \App\Http\Request('POST', '/api/auth/login', [], '{not json'));

        self::assertSame(400, $res->status);
    }
}
