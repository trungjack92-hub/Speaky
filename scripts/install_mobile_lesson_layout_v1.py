"""Register the phone stylesheet without requiring an exact index.html diff."""
from pathlib import Path
import re

LINK = b'<link rel="stylesheet" href="mobile-lesson-layout-v1.css?v=1">'
EXISTING = re.compile(
    rb'<link\b[^>]*\bhref\s*=\s*["\'](?:\./)?mobile-lesson-layout-v1\.css(?:\?[^"\']*)?["\'][^>]*>',
    re.I,
)


def install(index: Path) -> bool:
    original = index.read_bytes()
    if len(re.findall(rb'</head\s*>', original, re.I)) != 1:
        raise ValueError("Expected exactly one closing </head>; index.html unchanged")
    cleaned = EXISTING.sub(b'', original)
    # Insert last to preserve every prior stylesheet and script registration.
    updated = re.sub(rb'</head\s*>', lambda match: LINK + match.group(), cleaned, count=1, flags=re.I)
    if updated == original:
        return False
    index.write_bytes(updated)
    return True


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    if not (root / "static/mobile-lesson-layout-v1.css").is_file():
        raise SystemExit("Mobile stylesheet missing; index.html unchanged")
    changed = install(root / "static/index.html")
    print("Speaky Mobile Lesson Layout V1.0: " + ("installed" if changed else "already installed"))
