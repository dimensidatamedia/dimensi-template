<?php
declare(strict_types=1);

$headerPath = __DIR__ . '/../partial/header.php';
if (!is_file($headerPath)) {
    fwrite(STDERR, "FAIL: adminpanel/partial/header.php tidak ditemukan.\n");
    exit(1);
}

$header = file_get_contents($headerPath);
if ($header === false) {
    fwrite(STDERR, "FAIL: metadata header tidak dapat dibaca.\n");
    exit(1);
}

$checks = [
    'Bahasa dokumen Indonesia' => '<html lang="id">',
    'Charset UTF-8' => '<meta charset="UTF-8">',
    'Deskripsi Dimensi Data Media' => '<meta name="description" content="Panel administrasi Dimensi Data Media',
    'Keywords Dimensi Data Media' => '<meta name="keywords" content="Dimensi Data Media',
    'Author Dimensi Data Media' => '<meta name="author" content="Dimensi Data Media">',
    'Judul halaman bermerek' => '<title>Dimensi Data Media | Admin Panel</title>',
    'Open Graph site name' => '<meta property="og:site_name" content="Dimensi Data Media">',
];

$failed = false;
foreach ($checks as $label => $expected) {
    if (str_contains($header, $expected)) {
        echo "PASS: {$label}\n";
    } else {
        fwrite(STDERR, "FAIL: {$label}\n");
        $failed = true;
    }
}

exit($failed ? 1 : 0);
