<?php

declare(strict_types=1);

use App\Database\Migrator;
use App\Repositories\AdminPageRepository;

define('BASE_PATH', dirname(__DIR__));
require BASE_PATH . '/src/Support/autoload.php';

$pdo = new PDO('sqlite::memory:');
Migrator::migrate($pdo, BASE_PATH . '/storage/migrations');

$repository = new AdminPageRepository($pdo);
$rawHtml = '<section data-component="hero"><div class="slider"><custom-card data-id="7">Text</custom-card></div></section>';
$now = date('c');
$id = $repository->create([
    'slug' => 'raw-html-test',
    'title' => 'Raw HTML test',
    'content' => $rawHtml,
    'keywords' => '',
    'description' => '',
    'is_published' => 1,
    'sort_order' => 0,
    'created_at' => $now,
    'updated_at' => $now,
]);

$saved = $repository->findById($id);
if (($saved['content'] ?? null) !== $rawHtml) {
    throw new RuntimeException('Raw page HTML was normalized or changed during storage.');
}

$imageHtml = '<p>Before</p><img src="/uploads/photo.jpg" alt="Harbor" data-width="50" data-align="center" data-wrap="left" class="content-image content-image--w-50 content-image--align-center content-image--wrap-left" loading="lazy"><p>After</p>';
$imageId = $repository->create([
    'slug' => 'image-layout-test',
    'title' => 'Image layout test',
    'content' => $imageHtml,
    'keywords' => '',
    'description' => '',
    'is_published' => 1,
    'sort_order' => 0,
    'created_at' => $now,
    'updated_at' => $now,
]);
$savedImage = $repository->findById($imageId);
if (($savedImage['content'] ?? null) !== $imageHtml) {
    throw new RuntimeException('Image layout HTML was changed during storage.');
}

$captionHtml = '<figure class="content-figure content-figure--w-50 content-figure--wrap-left" data-width="50" data-wrap="left"><img src="/uploads/photo.webp" alt="Tramvaj v Brně" loading="lazy"><figcaption>Večer v Brně</figcaption></figure>';
$captionId = $repository->create([
    'slug' => 'image-caption-test',
    'title' => 'Image caption test',
    'content' => $captionHtml,
    'keywords' => '',
    'description' => '',
    'is_published' => 1,
    'sort_order' => 0,
    'created_at' => $now,
    'updated_at' => $now,
]);
$savedCaption = $repository->findById($captionId);
if (($savedCaption['content'] ?? null) !== $captionHtml) {
    throw new RuntimeException('Captioned image HTML was changed during storage.');
}

$customCaptionHtml = '<figure class="content-figure content-figure--w-25" data-width="25"><img class="photo-frame" src="/uploads/photo.webp" alt="Tramvaj v Brně" loading="lazy"><figcaption>Večer v Brně</figcaption></figure>';
$customCaptionId = $repository->create([
    'slug' => 'image-caption-class-test',
    'title' => 'Image caption class test',
    'content' => $customCaptionHtml,
    'keywords' => '',
    'description' => '',
    'is_published' => 1,
    'sort_order' => 0,
    'created_at' => $now,
    'updated_at' => $now,
]);
$savedCustomCaption = $repository->findById($customCaptionId);
if (($savedCustomCaption['content'] ?? null) !== $customCaptionHtml) {
    throw new RuntimeException('Captioned image custom class HTML was changed during storage.');
}

echo "PASS raw page HTML preservation\n";
echo "PASS image layout HTML preservation\n";
echo "PASS captioned image HTML preservation\n";
echo "PASS captioned image custom class preservation\n";
