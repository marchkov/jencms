<?php

declare(strict_types=1);

use App\Controllers\PageController;
use App\Controllers\PostController;
use App\Database\Migrator;
use App\Repositories\PageRepository;
use App\Repositories\PostRepository;
use App\Repositories\SectionRepository;
use App\Template\Template;

define('BASE_PATH', dirname(__DIR__));
$_SERVER['REQUEST_URI'] = '/';
require BASE_PATH . '/src/Support/helpers.php';
require BASE_PATH . '/src/Support/autoload.php';

$config = require BASE_PATH . '/settings.php';
$imageHtml = '<p>Before</p><img src="/uploads/photo.jpg" alt="Harbor" data-width="50" data-align="center" data-wrap="left" class="content-image content-image--w-50 content-image--align-center content-image--wrap-left" loading="lazy"><p>Beside the harbor.</p><img src="/uploads/photo.jpg" alt="Dock" data-width="25" data-wrap="right" class="content-image content-image--w-25 content-image--wrap-right"><h2>After the pictures</h2><p>Full width again.</p>';
$homeHtml = '<div class="home-layout"><section class="hero-slider">Welcome</section><section class="news-cards-section"><p>Placeholder</p></section></div>';

$defaultTemplate = new Template(BASE_PATH . '/public/themes/default/main.tpl', $config);
$defaultRender = $defaultTemplate->render([
    'title' => 'Sample',
    'content' => $homeHtml,
]);
assert_same(1, substr_count($defaultRender, 'assets/content.css'), 'Default theme loaded the shared stylesheet more than once.');
assert_true(str_contains($defaultRender, '[CONTENT_STYLES]') === false, 'The stylesheet token was left unreplaced.');
assert_same('home-layout', first_main_element($defaultRender)->getAttribute('class'), 'The template wrapped custom homepage markup.');
assert_true(! str_contains($defaultRender, 'content-flow'), 'The template added a content-flow wrapper.');

$directory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'jencms-flow-' . bin2hex(random_bytes(4));
mkdir($directory);
try {
    $legacyPath = $directory . DIRECTORY_SEPARATOR . 'legacy.tpl';
    file_put_contents($legacyPath, "<!doctype html><html><head><title>[PAGE_TITLE]</title></head><body><main class=\"site-main\">\n[CONTENT]\n</main></body></html>");
    $legacy = (new Template($legacyPath, $config))->render([
        'title' => 'Legacy',
        'content' => $homeHtml,
    ]);
    assert_same(1, substr_count($legacy, 'assets/content.css'), 'A custom theme without the stylesheet token did not receive it once.');
    assert_same('home-layout', first_main_element($legacy)->getAttribute('class'), 'A custom theme homepage was wrapped.');
    assert_true(stripos($legacy, 'assets/content.css') < stripos($legacy, '</head>'), 'The legacy stylesheet was not placed in the document head.');

    $tokenPath = $directory . DIRECTORY_SEPARATOR . 'token.tpl';
    file_put_contents($tokenPath, "<!doctype html><html><head><title>[PAGE_TITLE]</title>[CONTENT_STYLES]</head><body><main class=\"site-main\">[CONTENT]</main></body></html>");
    $tokenTheme = (new Template($tokenPath, $config))->render([
        'title' => 'Token',
        'content' => $imageHtml,
    ]);
    assert_same(1, substr_count($tokenTheme, 'assets/content.css'), 'A theme stylesheet token was emitted more than once.');
    assert_true(str_contains($tokenTheme, $imageHtml), 'Image attributes were changed while rendering a custom theme.');
    assert_true(! str_contains($tokenTheme, 'content-flow'), 'The template wrapped rich text before a controller asked for it.');

    $linkedPath = $directory . DIRECTORY_SEPARATOR . 'linked.tpl';
    file_put_contents($linkedPath, '<!doctype html><html><head><link rel="stylesheet" href="/assets/content.css"></head><body><main>[CONTENT]</main></body></html>');
    $linked = (new Template($linkedPath, $config))->render([
        'title' => 'Linked',
        'content' => '<section class="panel">Custom</section>',
    ]);
    assert_same(1, substr_count($linked, 'assets/content.css'), 'An existing content stylesheet link was duplicated.');
} finally {
    array_map('unlink', glob($directory . DIRECTORY_SEPARATOR . '*') ?: []);
    rmdir($directory);
}

assert_same('<div class="content-flow">' . $imageHtml . '</div>', wrap_rich_text($imageHtml), 'Rich text wrapping changed the stored HTML.');

$pdo = new PDO('sqlite::memory:');
Migrator::migrate($pdo, BASE_PATH . '/storage/migrations');
$now = date('c');
insert_page($pdo, 'home', 'Home', $homeHtml, $now);
insert_page($pdo, 'about', 'About', $imageHtml, $now);
$sectionId = insert_section($pdo, 'news', $now);
insert_post($pdo, $sectionId, 'harbor-note', 'Harbor note', $imageHtml, $now);

$template = new Template(BASE_PATH . '/public/themes/default/main.tpl', $config);
$pages = new PageController(
    new PageRepository($pdo),
    new SectionRepository($pdo),
    new PostRepository($pdo),
    $template,
    $config
);
$posts = new PostController(new SectionRepository($pdo), new PostRepository($pdo), $template, $config);

$home = capture(static fn () => $pages->showHome());
assert_same(1, substr_count($home, 'assets/content.css'), 'Homepage stylesheet count was not one.');
assert_same('home-layout', first_main_element($home)->getAttribute('class'), 'Homepage structure changed.');
assert_true(! str_contains($home, 'content-flow'), 'Homepage rich-text containment wrapped the custom layout.');
assert_true(str_contains($home, 'news-cards-grid'), 'Homepage news injection stopped working.');

$page = capture(static fn () => $pages->show('about'));
assert_same(1, substr_count($page, 'assets/content.css'), 'Static page stylesheet count was not one.');
assert_same('content-flow', first_main_element($page)->getAttribute('class'), 'Static page body was not contained for wrapping.');
assert_image_markup($page, $imageHtml);

$post = capture(static fn () => $posts->showPost('news', 'harbor-note'));
assert_same(1, substr_count($post, 'assets/content.css'), 'Post stylesheet count was not one.');
assert_same('content-flow', first_main_element($post)->getAttribute('class'), 'Post body was not contained for wrapping.');
assert_image_markup($post, $imageHtml);

$section = capture(static fn () => $posts->showSection('news', 1));
assert_same(1, substr_count($section, 'assets/content.css'), 'Section stylesheet count was not one.');
assert_same('site-container', first_main_element($section)->getAttribute('class'), 'Section listing structure changed.');
assert_true(! str_contains($section, 'content-flow'), 'Section listing was treated as rich text.');

echo "PASS homepage structure stays unchanged\n";
echo "PASS rich text pages and posts contain image wrapping\n";
echo "PASS custom themes keep their structure and one stylesheet\n";

function assert_image_markup(string $html, string $imageHtml): void
{
    assert_true(str_contains($html, $imageHtml), 'Image attributes did not survive rendering.');
    assert_same(1, substr_count($html, 'content-flow'), 'Rich text containment was applied more than once.');
    assert_true(str_contains($html, 'data-width="50"'), 'Width attribute was dropped.');
    assert_true(str_contains($html, 'data-align="center"'), 'Alignment attribute was dropped.');
    assert_true(str_contains($html, 'data-wrap="left"'), 'Left wrap attribute was dropped.');
    assert_true(str_contains($html, 'data-wrap="right"'), 'Right wrap attribute was dropped.');
    assert_true(str_contains($html, '<h2>After the pictures</h2>'), 'The heading after the images was changed.');
}

function assert_same(mixed $expected, mixed $actual, string $message): void
{
    if ($expected !== $actual) {
        throw new RuntimeException($message . ' Expected ' . var_export($expected, true) . ', got ' . var_export($actual, true) . '.');
    }
}

function assert_true(bool $condition, string $message): void
{
    if (! $condition) {
        throw new RuntimeException($message);
    }
}

function first_main_element(string $html): DOMElement
{
    $dom = new DOMDocument();
    $previous = libxml_use_internal_errors(true);
    $dom->loadHTML($html);
    libxml_clear_errors();
    libxml_use_internal_errors($previous);
    $main = $dom->getElementsByTagName('main')->item(0);
    if (! $main instanceof DOMElement) {
        throw new RuntimeException('Rendered page has no main element.');
    }

    foreach ($main->childNodes as $child) {
        if ($child instanceof DOMElement) {
            return $child;
        }
    }

    throw new RuntimeException('Main has no element child.');
}

function capture(callable $callback): string
{
    ob_start();
    try {
        $callback();
    } catch (Throwable $exception) {
        ob_end_clean();
        throw $exception;
    }

    return (string) ob_get_clean();
}

function insert_page(PDO $pdo, string $slug, string $title, string $content, string $now): void
{
    $statement = $pdo->prepare(
        'INSERT INTO pages (slug, title, content, keywords, description, is_published, sort_order, created_at, updated_at)
         VALUES (:slug, :title, :content, "", "", 1, 0, :created_at, :updated_at)'
    );
    $statement->execute([
        'slug' => $slug,
        'title' => $title,
        'content' => $content,
        'created_at' => $now,
        'updated_at' => $now,
    ]);
}

function insert_section(PDO $pdo, string $slug, string $now): int
{
    $statement = $pdo->prepare(
        'INSERT INTO sections (slug, title, description, posts_per_page, is_published, sort_order, created_at, updated_at)
         VALUES (:slug, :title, "", 6, 1, 0, :created_at, :updated_at)'
    );
    $statement->execute([
        'slug' => $slug,
        'title' => $slug,
        'created_at' => $now,
        'updated_at' => $now,
    ]);

    return (int) $pdo->lastInsertId();
}

function insert_post(PDO $pdo, int $sectionId, string $slug, string $title, string $content, string $now): void
{
    $statement = $pdo->prepare(
        'INSERT INTO posts (section_id, category_id, slug, title, excerpt, content, keywords, description, image, is_published, published_at, created_at, updated_at)
         VALUES (:section_id, NULL, :slug, :title, "", :content, "", "", "", 1, :published_at, :created_at, :updated_at)'
    );
    $statement->execute([
        'section_id' => $sectionId,
        'slug' => $slug,
        'title' => $title,
        'content' => $content,
        'published_at' => $now,
        'created_at' => $now,
        'updated_at' => $now,
    ]);
}
