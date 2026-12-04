# 入画奇航 · 配队计算器

在《崩坏：星穹铁道》国服 4.7.0 的货币战争中，自选队伍，查看指定行动值内的全队伤害、个人伤害和角色面板，并比较同一阵容下的不同配装。单目标模拟可在本机离线运行。

## 下载与使用

在本仓库的 **Releases → Assets** 下载文件名以 `-win-x64.zip` 结尾的压缩包。解压后双击 **入画奇航配队计算器.exe**。适用于 Windows 10/11 x64，需要 Microsoft Edge WebView2 Runtime。如系统提示缺少该组件，可下载微软提供的 Evergreen Runtime x64。[微软下载页](https://developer.microsoft.com/microsoft-edge/webview2/)

1. 点击 **＋ 选角**，在左侧选择要配置的队员。点击已激活的羁绊可查看档位、属性和机制。
2. 设置观察上限，调整装备、改件、星魂、光锥、套装、投资环境、投资策略和主角光环。需要跨战斗层数或指定队友的机制，可在相应角色或羁绊设置中填写。
3. 点击 **复制方案**。各方案共用同一阵容，可以分别调整配置。曲线支持最多八套方案。选择统计对象、查询行动值和对照基准，可读取同一时刻的绝对值、比例与差值。
4. 上次编辑的阵容会保存在当前 Windows 用户下。点击 **导出方案** 可生成可分享的 JSON，使用 **导入** 可恢复。**队员面板与伤害明细** 和 **战斗记录** 支持导出 CSV。

## 计算范围

场景采用可配置速度和抗性的单个无限生命目标，按设定触发受击回能。暴击取期望，持续伤害按施加者归属。敌人扣血、反击与击杀回能未纳入模拟。部分角色专属行为、召唤物及随机效果仍有缺项，可能改变配装排名。单击曲线下的 **查看本队缺项** 可核对当前阵容的计算范围。**战斗记录** 可查逐次事件。

## 从源码构建

构建离线网页需要 Python 3.10 或更高版本，只用标准库。在仓库根目录运行以下命令，然后用浏览器打开 `dist/入画奇航配队计算器.html`。

```powershell
python build.py "dist/入画奇航配队计算器.html"
```

构建 Windows x64 发行包还需 Visual Studio 2022 Build Tools 的“使用 C++ 的桌面开发”工作负载和 Windows SDK。脚本从 NuGet 获取固定版本的 WebView2 SDK 并核对 SHA-256。也可用 `--sdk-package` 指定同版本的本地 nupkg。完成后 `dist/` 中会生成用户 ZIP 和校验文件。

```powershell
python package_release.py
```

运行数据在 `catalog.json`，战斗调度与结算在 `model.js`，光锥和投资分别在 `lightcones.js` 和 `investments.js`。发行包使用相同的引擎和数据。来源及第三方许可见 [THIRD_PARTY.md](THIRD_PARTY.md)，发布步骤见 [PUBLISHING.md](PUBLISHING.md)。

## 核验工作区

顶部「机制核验手册」支持离线全文搜索。在「待校准清单」选优先级、机制或角色，填写实测条件、数值和证据。每条都能打开对应手册；记录保存在本机，可导出完整 Markdown 或导出／导入填写 JSON。填写后需修改并复验模型，才能改变曲线。

本版按 4.7 数据构建。handbook/data.json 保存手册条目快照。如修改模型覆盖范围，可用 Node.js 和 Python 运行 node mechanism_check.js、python make_calibration.py handbook/data.json，再按上文构建。
