"""Build and package the portable Windows app. Only the listed files ship to players."""

import argparse
import hashlib
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EXE = "入画奇航配队计算器.exe"
PLAYER_FILES = {
    "CHANGELOG.md": "更新公告.md",
    "licenses/CurrencyWarsKit-LICENSE.txt": "licenses/CurrencyWarsKit-LICENSE.txt",
    "使用说明.txt": "使用说明.txt",
    "THIRD_PARTY.md": "THIRD_PARTY.md",
    "desktop/WebView2-LICENSE.txt": "licenses/WebView2-LICENSE.txt",
    "licenses/WebView2-NOTICE.txt": "licenses/WebView2-NOTICE.txt",
    "licenses/StarRailRes-LICENSE.txt": "licenses/StarRailRes-LICENSE.txt",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "dist")
    parser.add_argument("--sdk-package", type=Path)
    args = parser.parse_args()
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("VERSION must use the format major.minor.patch")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    name = f"HSR-GridFight-Studio-v{version}-win-x64.zip"
    with tempfile.TemporaryDirectory(dir=output) as tmp:
        work = Path(tmp)
        build = [sys.executable, str(ROOT / "desktop/build_exe.py"), str(work / EXE)]
        if args.sdk_package:
            build.extend(["--sdk-package", str(args.sdk_package.resolve())])
        subprocess.run(build, check=True)
        archive = work / name
        with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as bundle:
            bundle.write(work / EXE, EXE)
            for source, dest in PLAYER_FILES.items():
                bundle.write(ROOT / source, dest)
        with zipfile.ZipFile(archive) as bundle:
            if bundle.testzip() is not None:
                raise RuntimeError("Release archive failed CRC verification")
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        checksum = work / (name + ".sha256")
        checksum.write_text(f"{digest}  {name}\n", encoding="ascii")
        archive.replace(output / name)
        checksum.replace(output / checksum.name)
    print(output / name)
    print(digest)


if __name__ == "__main__":
    main()
