# 在 GitHub 发布

## 首次上传

1. 登录 GitHub，新建仓库，可取名为 `hsr-gridfight-studio`。如用 Git 推送已有提交，创建空仓库即可。
2. 本地已初始化 Git 的项目可以在项目根目录运行下面的命令。将仓库地址换成自己仓库页面的 HTTPS 地址。

```powershell
git remote add origin https://github.com/你的账号/hsr-gridfight-studio.git
git push -u origin main
```

如果手上只有源码 ZIP，先解压，进入含 `README.md` 的目录。可以在 GitHub 网页通过 **Add file → Upload files** 上传该目录的内容及子目录，也可以先在此目录执行 `git init -b main`、`git add .`、`git commit -m "Initial public release"`，再按上面的命令推送。源码中的 `.gitignore` 和 `.gitattributes` 也应一同提交。

## 发布玩家下载包

1. 当前首发版本为 `v0.1.0`。使用已构建的 `HSR-GridFight-Studio-v0.1.0-win-x64.zip` 及同名 `.zip.sha256`。重新打包时，在项目根目录运行 `python package_release.py`，两份文件会生成在 `dist/`。
2. 在 GitHub 仓库打开 **Releases → Draft a new release**。选择或创建标签 `v0.1.0`，目标选刚上传的提交。标题可填 **入画奇航配队计算器 v0.1.0**。
3. 将 Windows ZIP 和 SHA-256 文件拖入附件区。可先保存草稿，核对附件后点击 **Publish release**。GitHub 自动提供该标签对应的源码压缩包。
4. 将创建出来的 Release 页面链接发给使用者。他们可以在 **Assets** 下载 Windows 包。

发布说明可以填写以下内容。

> 适配国服 4.7.0「货币战争·入画奇航」。首次打开后点“＋ 选角”开始配队，支持按行动值对比全队伤害、个人伤害和角色面板。Windows 10/11 x64 用户请下载 Assets 中的 win-x64.zip，解压后双击 EXE。模型覆盖范围可在应用内查看。

下一版先更新 `VERSION`，重新构建、验证下载包，再创建与版本号相符的 Git 标签。用户可以用 PowerShell 对照同名校验文件检验下载包。

```powershell
Get-FileHash .\HSR-GridFight-Studio-v0.1.0-win-x64.zip -Algorithm SHA256
```
