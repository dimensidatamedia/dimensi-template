#!/usr/bin/env python3
"""Conservative static audit for the adminpanel tree; read-only."""
from __future__ import annotations
import argparse
import re
from collections import Counter
from pathlib import Path

ROOT = Path("adminpanel")
ASSET_ATTR = re.compile(r"""(?:src|href)\s*=\s*["']([^"'<>]+)["']""", re.I)
CSS_URL = re.compile(r"""url\(\s*(['"]?)(.*?)\1\s*\)""", re.I)
SKIP_PREFIXES = ("http://", "https://", "//", "data:", "blob:", "mailto:", "tel:", "javascript:", "#")

def normalize_asset(raw: str) -> str | None:
    value = raw.strip()
    if not value or value.startswith(SKIP_PREFIXES) or "#{" in value or "$" + "{" in value:
        return None
    value = value.split("?", 1)[0].split("#", 1)[0].strip()
    if not value:
        return None
    value = value.lstrip("/") if value.startswith("/") else value
    if value.startswith("../assets/"):
        value = value[3:]
    if value.startswith("adminpanel/"):
        value = value[len("adminpanel/"):]
    return value if value.startswith("assets/") else None

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report-file", default="adminpanel-audit-report.md")
    parser.add_argument("--summary-file")
    args = parser.parse_args()
    if not ROOT.is_dir():
        raise SystemExit("ERROR: adminpanel/ directory not found")

    files = sorted(p for p in ROOT.rglob("*") if p.is_file())
    counts = Counter(p.suffix.lower() or "[no extension]" for p in files)
    empty_files = [p for p in files if p.stat().st_size == 0]
    missing: dict[str, set[str]] = {}

    def check(source: Path, raw: str, kind: str) -> None:
        rel = normalize_asset(raw)
        if rel and not (ROOT / rel).is_file():
            missing.setdefault(rel, set()).add(f"{source.as_posix()} ({kind})")

    for path in files:
        suffix = path.suffix.lower()
        if suffix not in {".pug", ".php", ".css"}:
            continue
        content = path.read_text(encoding="utf-8", errors="replace")
        if suffix in {".pug", ".php"}:
            for match in ASSET_ATTR.finditer(content):
                check(path, match.group(1), "src/href")
        else:
            for match in CSS_URL.finditer(content):
                check(path, match.group(2), "css url()")

    lines = [
        "# Admin Panel Static Audit", "",
        f"- Scope: {ROOT.as_posix()}/",
        f"- Files scanned: {len(files)}", "",
        "## File inventory", "",
        "| Type | Count |", "|---|---:|",
    ]
    lines.extend(f"| {ext} | {count} |" for ext, count in sorted(counts.items()))
    lines += ["", "## Empty files", "", f"Found {len(empty_files)} empty files."]
    if empty_files:
        lines.extend(f"- {p.as_posix()}" for p in empty_files)
    else:
        lines.append("- None.")
    lines += [
        "", "## Missing static asset references", "",
        f"Found {len(missing)} distinct paths that do not resolve under adminpanel/.", "",
        "Static-path findings are not automatic proof of a user-visible defect. PUG conditionals, runtime-generated URLs, and deployment base paths may affect whether a reference is active.",
    ]
    if missing:
        for path, sources in sorted(missing.items()):
            lines.append(f"- {path}")
            lines.extend(f"  - referenced by {source}" for source in sorted(sources))
    else:
        lines.append("- None.")
    lines += [
        "", "## Scope and limitations", "",
        "- Scans literal src/href attributes in PUG/PHP and literal CSS url() values.",
        "- Does not execute PHP/PUG/JavaScript or verify browser rendering, remote URLs, CDN availability, or dynamic imports.",
        "- JavaScript plugin dependencies and conditional feature flags require separate dependency/runtime analysis.",
        "- Findings are warnings so legacy/demo branches can be reviewed without blocking every CI run.", "",
    ]
    report = "\n".join(lines)
    Path(args.report_file).write_text(report, encoding="utf-8")
    print(report)
    if args.summary_file:
        with Path(args.summary_file).open("a", encoding="utf-8") as summary:
            summary.write(report + "\n")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
