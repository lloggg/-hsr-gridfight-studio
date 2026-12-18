# 入画奇航 · 配队计算器

在《崩坏：星穹铁道》国服 4.7.0 的货币战争中，自选队伍，比较指定行动值内的全队伤害、个人伤害和角色面板。可离线模拟本季关卡，或在无限生命木桩上比较配装。

[下载 v0.3.0 Windows x64](https://github.com/lloggg/-hsr-gridfight-studio/releases/download/v0.3.0/HSR-GridFight-Studio-v0.3.0-win-x64.zip) · [更新公告](CHANGELOG.md) · [发行附件与校验文件](https://github.com/lloggg/-hsr-gridfight-studio/releases/tag/v0.3.0)

## 下载与使用

在本仓库的 **Releases → Assets** 下载文件名以 `-win-x64.zip` 结尾的压缩包。解压后双击 **入画奇航配队计算器.exe**。适用于 Windows 10/11 x64，需要 Microsoft Edge WebView2 Runtime。如系统提示缺少该组件，可下载微软提供的 Evergreen Runtime x64。[微软下载页](https://developer.microsoft.com/microsoft-edge/webview2/)

1. 点击 **＋ 选角**，在左侧选择要配置的队员。点击已激活的羁绊可查看档位、属性和机制。
2. 设置观察上限，调整装备、改件、星魂、光锥、套装、投资环境、投资策略和主角光环。需要跨战斗层数或指定队友的机制，可在相应角色或羁绊设置中填写。
3. 在 **敌方与关卡** 选择战场、节点和位面系列。点敌人卡片的数值可查看计算公式。旧方案默认沿用木桩，可手动切换为本季关卡。
4. 点击 **复制方案**。各方案共用同一阵容，可以分别调整配置。最多支持八套基础方案，每套可展开五种战前随机结果。选择统计对象、查询行动值和对照基准，可读取同一时刻的绝对值、比例与差值。
5. 上次编辑的阵容会保存在当前 Windows 用户下。点击 **导出方案** 可生成可分享的 JSON，使用 **导入** 可恢复。**队员面板与伤害明细** 和 **战斗记录** 支持导出 CSV。

## 计算范围

关卡模式收录 241 个敌方配置，含同名变体和召唤物。有效队伤等于实际扣血加共有护盾吸收，溢出单列。多套方案都清场时可比较清场时间。若战斗在 0 AV 结束，可用 **展开 0 AV** 和 **逐行动回放** 核对出伤顺序。木桩模式可配置速度、抗性与受击回能。

计算采用期望暴击。部分生命倍率、敌方触发条件、共享生命结算与同刻事件顺序仍有推定，可能影响排名。可用 **战斗记录** 查看逐笔伤害与公式，结合 **机制核验手册** 和 **待校准清单** 判断适用范围。

## 从源码构建

构建离线网页需要 Python 3.10 或更高版本，只用标准库。在仓库根目录运行以下命令，然后用浏览器打开 `dist/入画奇航配队计算器.html`。

```powershell
python build.py "dist/入画奇航配队计算器.html"
```

构建 Windows x64 发行包还需 Visual Studio 2022 Build Tools 的“使用 C++ 的桌面开发”工作负载和 Windows SDK。脚本从 NuGet 获取固定版本的 WebView2 SDK 并核对 SHA-256。也可用 `--sdk-package` 指定同版本的本地 nupkg。完成后 `dist/` 中会生成用户 ZIP 和校验文件。

```powershell
python package_release.py
```

离线构建已包含本季数据快照，无需安装游戏。生成的网页与同目录的手册 HTML 请一起保留。角色与装备在 `catalog.json`，关卡和敌人在 `encounters.json`，敌方核验索引在 `enemy_coverage.json` 与 `enemy_sources.json`。战斗调度与结算见 `model.js`、`turn_order.js` 和 `encounters.js`。顶部的 **更新公告** 由 `CHANGELOG.md` 在构建时生成。来源及第三方许可见 [THIRD_PARTY.md](THIRD_PARTY.md)，发布步骤见 [PUBLISHING.md](PUBLISHING.md)。

## 核验工作区

顶部「机制核验手册」支持离线全文搜索。在「待校准清单」选优先级、机制或角色，填写实测条件、数值和证据。每条都能打开对应手册；记录保存在本机，可导出完整 Markdown 或导出／导入填写 JSON。填写后需修改并复验模型，才能改变曲线。

v0.2.0 已填写但不再列入本版清单的记录保留在 **分类 → v0.2.0 归档**。升级前可分别导出方案和校准记录作备份。

`handbook/data.json` 保存手册条目快照。如修改模型覆盖范围，可用 Node.js 和 Python 运行 `node mechanism_check.js`、`python make_calibration.py handbook/data.json`，再按上文构建。
