"""Build the standalone x64 desktop application with MSVC and the pinned WebView2 SDK."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

HERE = Path(__file__).resolve().parent
VERSION = "1.0.4370.26"
DIGEST = "1c0dacac84b70109b3fd42f90c53a0ba942abc3a87590d7a4e0ccd86e4a06cf4"
parser = argparse.ArgumentParser()
parser.add_argument("destination", type=Path)
parser.add_argument("--sdk-package", type=Path)
args = parser.parse_args()
with tempfile.TemporaryDirectory() as tmp:
    work = Path(tmp)
    package = args.sdk_package or work/"sdk.zip"
    if not args.sdk_package:
        urllib.request.urlretrieve(f"https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/{VERSION}/microsoft.web.webview2.{VERSION}.nupkg", package)
    if hashlib.sha256(package.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Unexpected WebView2 SDK digest")
    with zipfile.ZipFile(package) as sdk:
        for member in sdk.namelist():
            if member.startswith("build/native/include/") or member.endswith("/x64/WebView2LoaderStatic.lib"):
                sdk.extract(member, work)
    subprocess.run([sys.executable, str(HERE.parent/"build.py"), str(work/"index.html")], check=True)
    shutil.copyfile(work/"入画奇航4.7机制核验手册.html",work/"handbook.html")
    shutil.copyfile(HERE/"app.cpp", work/"app.cpp")
    shutil.copyfile(HERE/"app.ico", work/"app.ico")
    (work/"app.rc").write_text('101 RCDATA "index.html"\n102 ICON "app.ico"\n103 RCDATA "handbook.html"\n', encoding="ascii")
    vswhere = Path(os.environ["ProgramFiles(x86)"])/"Microsoft Visual Studio/Installer/vswhere.exe"
    vs = subprocess.check_output([vswhere, "-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath", "-utf8"], encoding="utf8").strip()
    vcvars = Path(vs)/"VC/Auxiliary/Build/vcvars64.bat"
    if not vcvars.is_file():
        raise RuntimeError("Install Visual Studio Build Tools with Desktop development with C++.")
    (work/"compile.cmd").write_text(f'@call "{vcvars}" >nul\n@if errorlevel 1 exit /b 1\n'
        'rc /nologo app.rc || exit /b 1\n'
        'cl /nologo /std:c++17 /EHsc /O2 /MT /utf-8 /Ibuild\\native\\include app.cpp app.res '
        'build\\native\\x64\\WebView2LoaderStatic.lib user32.lib shell32.lib shlwapi.lib ole32.lib advapi32.lib '
        'version.lib /link /SUBSYSTEM:WINDOWS /OUT:app.exe\n', encoding="mbcs")
    subprocess.run(["cmd.exe", "/d", "/c", "compile.cmd"], cwd=work, check=True)
    args.destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(work/"app.exe", args.destination)
print(args.destination, args.destination.stat().st_size)
