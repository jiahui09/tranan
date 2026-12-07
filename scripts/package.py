"""Create reproducible store-upload ZIPs using only the Python standard library."""

import hashlib
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    files = [ROOT / "LICENSE", ROOT / "THIRD_PARTY_NOTICES.md"]
    for folder in ("src", "icons"):
        files.extend(sorted(path for path in (ROOT / folder).rglob("*") if path.is_file()))
    DIST.mkdir(exist_ok=True)
    checksums = []
    for target in ("chrome-edge", "firefox"):
        config = json.loads(json.dumps(manifest))
        if target == "chrome-edge":
            config.pop("browser_specific_settings", None)
            config["background"].pop("scripts", None)
        else:
            config.pop("minimum_chrome_version", None)
            config["background"].pop("service_worker", None)
        contents = {
            "manifest.json": (json.dumps(config, ensure_ascii=False, indent=2) + "\n").encode(),
            **{path.relative_to(ROOT).as_posix(): path.read_bytes() for path in files},
        }
        output = DIST / f"cloud-window-dictionary-{version}-{target}.zip"
        with ZipFile(output, "w", compression=ZIP_DEFLATED) as archive:
            for name, data in sorted(contents.items()):
                info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
                info.compress_type = ZIP_DEFLATED
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data)
        with ZipFile(output) as archive:
            assert archive.testzip() is None
            assert "manifest.json" in archive.namelist()
        digest = hashlib.sha256(output.read_bytes()).hexdigest()
        checksums.append(f"{digest}  {output.name}\n")
        print(f"{output.relative_to(ROOT)} ({output.stat().st_size} bytes)")
    (DIST / "SHA256SUMS").write_text("".join(checksums), encoding="utf-8")


if __name__ == "__main__":
    main()
