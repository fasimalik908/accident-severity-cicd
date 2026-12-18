<?php

declare(strict_types=1);

use App\App;
use App\Http\Request;

require dirname(__DIR__) . '/vendor/autoload.php';

App::fromEnvironment()->handle(Request::fromGlobals())->send();
