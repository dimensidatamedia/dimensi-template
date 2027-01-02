<?php
declare(strict_types=1);

/**
 * Validate the shared admin panel branding metadata.
 * This test is intentionally read-only: it reports mismatches and never edits
 * the source template.
 */

$headFile = __DIR__ . '/../partial/head.php';
if (!is_file($headFile)) {
    fwrite(STDERR, "ERROR: metadata source not found: {$headFile}\n");
    exit(2);
}

$html = file_get_contents($headFile);
if ($html === false) {
    fwrite(STDERR, "ERROR: unable to read metadata source: {$headFile}\n");
    exit(2);
}

$checks = [
    'HTML language' => [
        'expected' => 'en',
        'pattern' => '/<html\b[^>]*\blang\s*=\s*["\']([^"\']+)["\']/i',
    ],
    'Title' => [
        'expected' => 'Dimensi',
        'pattern' => '/<title>\s*<\?php\s+echo\s+([\'"])(.*?)\1\s*;\s*\?>\s*<\/title>/is',
    ],
    'Author' => [
        'expected' => 'Aures',
        'pattern' => '/<meta\b[^>]*\bname\s*=\s*["\']author["\'][^>]*\bcontent\s*=\s*["\']([^"\']*)["\']/i',
    ],
    'Description' => [
        'expected' => 'Deskripsi template Dimensi',
        'pattern' => '/<meta\b[^>]*\bname\s*=\s*["\']description["\'][^>]*\bcontent\s*=\s*["\']([^"\']*)["\']/i',
    ],
    'Keywords' => [
        'expected' => 'Kata kunci template Dimensi',
        'pattern' => '/<meta\b[^>]*\bname\s*=\s*["\']keywords["\'][^>]*\bcontent\s*=\s*["\']([^"\']*)["\']/i',
    ],
];

$failed = 0;
foreach ($checks as $label => $check) {
    if (!preg_match($check['pattern'], $html, $matches)) {
        fwrite(STDERR, "FAIL: {$label} metadata not found; expected '{$check['expected']}'.\n");
        $failed++;
        continue;
    }

    $actual = trim(html_entity_decode($matches[count($matches) - 1], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    if ($actual !== $check['expected']) {
        fwrite(STDERR, "FAIL: {$label}: expected '{$check['expected']}', got '{$actual}'.\n");
        $failed++;
        continue;
    }

    fwrite(STDOUT, "PASS: {$label} = '{$actual}'.\n");
}

if ($failed > 0) {
    fwrite(STDERR, "\nMetadata validation failed: {$failed} of " . count($checks) . " checks did not pass.\n");
    exit(1);
}

fwrite(STDOUT, "\nAll " . count($checks) . " metadata checks passed.\n");
