# 构建与发布 v0.3.0

## 准备源码

1. 同步 `main`，确认 `VERSION`、`CHANGELOG.md`、界面和窗口标题的版本一致。公告正文同时用于离线页面和 GitHub Release。
2. 用 Python 3.10+、Node.js 和安装了 Windows SDK 的 Visual Studio 2022 C++ 工具构建。仓库已包含本季配置快照。
3. 在项目根目录执行下列命令，检查模型并生成发行包。桌面测试需要 Python 的 Playwright 包和系统 WebView2 Runtime。

```powershell
node selfcheck.js
node encounter_sweep.js
node mechanism_check.js
python make_calibration.py handbook/data.json
python package_release.py
python desktop/check_release.py dist/HSR-GridFight-Studio-v0.3.0-win-x64.zip --checklist dist/HSR-GridFight-Studio-v0.3.0-calibration-zh-CN.md
Get-FileHash dist/HSR-GridFight-Studio-v0.3.0-win-x64.zip -Algorithm SHA256
```

测试使用独立的临时 WebView2 存档。清单在空白存档中导出，不含填写内容。对照包内版本、公告、校验文件及上面的哈希值。

## 在 GitHub 发布

1. 提交并推送已通过验证的源码，确认远端提交与构建来源相同。个人方案、填写记录和构建产物不随源码提交。
2. 在 **Releases → Draft a new release** 选择该提交，标签用 `v0.3.0`。填写标题、Windows 下载说明和 `CHANGELOG.md` 正文。
3. 添加 `dist` 中的 Windows x64 ZIP、同名 `.zip.sha256` 和独立校准清单 Markdown。核对附件名、大小和哈希后发布，GitHub 会另行生成源码压缩包。
4. 匿名访问版本页并下载附件，确认最新版本、Git 标签与 SHA-256。保留已有历史版本。
