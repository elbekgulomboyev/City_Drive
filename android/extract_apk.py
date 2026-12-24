"""Reassemble and verify the exact published Android release without a network."""
from pathlib import Path
import hashlib
import json

root = Path(__file__).resolve().parent.parent
directory = root / "download"
release = json.loads((directory / "release.json").read_text(encoding="utf-8"))
chunks = []
for part in release["parts"]:
    data = (directory / part["path"]).read_bytes()
    assert len(data) == part["size"]
    assert hashlib.sha256(data).hexdigest() == part["sha256"]
    chunks.append(data)
apk = b"".join(chunks)
assert len(apk) == release["size"]
assert hashlib.sha256(apk).hexdigest() == release["sha256"]
path = root / "android" / release["name"]
path.write_bytes(apk)
print(f"{path}: {len(apk):,} bytes; SHA-256 verified")
