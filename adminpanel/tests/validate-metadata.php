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
    'Bahasa dokumen Indonesia' => '/<html\\s+lang=["\\']id["\\']/i',
    'Charset UTF-8' => '/<meta\\s+charset=["\\']UTF-8["\\']/i',
    'Deskripsi Dimensi Data Media' => '/<meta\\s+name=["\\']description["\\'][^>]*Dimensi Data Media/i',
    'Keywords Dimensi Data Media' => '/<meta\\s+name=["\\']keywords["\\'][^>]*Dimensi Data Media/i',
    'Author Dimensi Data Media' => '/<meta\\s+name=["\\']author["\\'][^>]*content=["\\']Dimensi Data Media["\\']/i',
    'Judul halaman bermerek' => '/<title>\\s*Dimensi Data Media \\| Admin Panel\\s*<\\/title>/i',
    'Open Graph site name' => '/<meta\\s+property=["\\']og:site_name["\\'][^>]*content=["\\']Dimensi Data Media["\\']/i',
];

$failed = false;
foreach ($checks as $label => $pattern) {
    if (preg_match($pattern, $header) === 1) {
        echo "PASS: {$label}\n";
    } else {
        fwrite(STDERR, "FAIL: {$label}\n");
        $failed = true;
    }
}

exit($failed ? 1 : 0);
