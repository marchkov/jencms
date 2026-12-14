<?php

declare(strict_types=1);

use App\Template\Template;

define('BASE_PATH', dirname(__DIR__));
$_SERVER['REQUEST_URI'] = '/sample';
require BASE_PATH . '/src/Support/helpers.php';
require BASE_PATH . '/src/Support/autoload.php';

$config = require BASE_PATH . '/settings.php';
$template = new Template(BASE_PATH . '/public/themes/default/main.tpl', $config);
$html = $template->render([
    'title' => 'Sample',
    'content' => '<p>Hello</p><img class="content-image content-image--wrap-left" src="/uploads/a.jpg" alt="Sample">',
]);

if (! str_contains($html, 'assets/content.css')) {
    throw new RuntimeException('Shared content stylesheet was not added to the page.');
}

if (! str_contains($html, 'class="content-flow"')) {
    throw new RuntimeException('Page content was not wrapped for float containment.');
}

if (! str_contains($html, 'content-image--wrap-left')) {
    throw new RuntimeException('Image wrap markup was changed during rendering.');
}

echo "PASS shared content flow rendering\n";
