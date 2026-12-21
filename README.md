# 全部框选 · Full Marquee

为 Windows 版 Adobe Illustrator 2024 制作的矩形选择工具。按 **Alt + V**，松开按键后拖出矩形。只有完整落在框内的对象才会被选中，贴边、跨边或包围选框的对象都会被排除。

![全部框选 v1.2 中文面板](assets/panel.png)

## 适用环境

- Windows 10 / 11 x64，需有 .NET Framework 4.8。
- Adobe Illustrator 2024（28.x），按 28.7 中文版的画布窗口结构开发，使用 CEP 11。
- 不支持 macOS。其他 Illustrator 版本未经验证。
- v1.2 已通过离线模拟测试，并已在 Adobe Illustrator 2024（28.x）中完成完整流程实测。首次试用仍建议先保存工作。

## 安装

### 1. 下载并解压

下载 **Releases** 中的 `FullMarquee-v1.2.0-Windows-x64.zip`，或在仓库首页选择 **Code → Download ZIP**。完整解压，找到包含 `CSXS` 文件夹的 `com.fullmarquee.illustrator` 目录。安装时只需要复制这个目录。

### 2. 复制到当前用户的扩展目录

保存画稿并退出 Illustrator。按 `Win + R`，粘贴以下路径并回车。

```text
%APPDATA%\Adobe\CEP\extensions
```

如果目录不存在，可以从 `%APPDATA%\Adobe` 开始依次新建 `CEP` 和 `extensions`。将整个 `com.fullmarquee.illustrator` 目录复制进去，确认目录结构如下。

```text
extensions/
└── com.fullmarquee.illustrator/
    ├── CSXS/
    │   └── manifest.xml
    ├── index.html
    ├── panel.css
    ├── panel.js
    ├── Selection.jsx
    ├── Marquee.exe
    └── QuickKey.exe
```

注意不要多套一层解压目录。两个 EXE 和 JSX 都由面板调用，无需双击运行或从「文件 → 脚本」导入。

### 3. 确认本机允许加载未签名 CEP 扩展

本版本为**未签名的本地开发版**。如果已启用 CEP 11 开发模式，跳过此步。否则请先阅读 [Adobe 的未签名扩展调试说明](https://github.com/Adobe-CEP/CEP-Resources/blob/master/CEP_11.x/Documentation/CEP%2011.1%20HTML%20Extension%20Cookbook.md#debugging-unsigned-extensions)。

> 这项设置会允许当前用户的 CEP 11 宿主加载其他未签名扩展，影响范围不限于本插件。请只在信任扩展来源并接受这一影响时使用。受单位管理的电脑请先咨询管理员。插件不会自动修改注册表。

1. 按 `Win + R`，输入 `regedit` 后回车。
2. 找到 `HKEY_CURRENT_USER\Software\Adobe\CSXS.11`。如果没有该项，可在 `Adobe` 下新建名为 `CSXS.11` 的项。
3. 记录 `PlayerDebugMode` 原来的值和是否存在。若不存在，右键新建「字符串值（REG_SZ）」，命名为 `PlayerDebugMode`。
4. 将该字符串的数值数据设为 `1`，关闭注册表编辑器。

### 4. 打开面板

启动 Illustrator，打开一份文档，选择 **窗口 → 扩展功能 → 全部框选**。面板右下角显示 `v1.2` 即为本版。建议将面板停靠在画布一侧并保持打开。

## 使用方法

1. 确认面板中的 **Alt + V** 开关为蓝色。回到画布，按一次 `Alt + V`，再松开两个键。也可以直接单击「开始框选」。
2. 等十字光标出现，按住鼠标左键向任意方向拖动。给目标对象的四边各留一点空隙。
3. 松开左键完成选择。想连续操作，可提前打开「连续框选」。

| 操作 | 效果 |
| --- | --- |
| `Alt + V` | 开始框选，需要保持面板打开 |
| 直接拖框 | 替换原选区。框内没有符合条件的对象时清空选区 |
| 松开鼠标时按住 `Shift` | 加选 |
| 松开鼠标时按住 `Alt` | 从现有选区减去框内对象 |
| `Esc` 或鼠标右键 | 退出框选，保留已经完成的选择 |
| 打开「连续框选」 | 完成一框后继续拖下一框。需要累加时仍要按 `Shift` |

**快速验证**　画两个相邻的矩形，拖框完整包住第一个，只碰到第二个的一部分。松开鼠标后，应只有第一个矩形被选中。

### 边界如何判断

- 普通对象按 Illustrator 返回的可见外框判断，包含描边。路径在框内但描边碰到框线时，也会排除。
- 编组按整体选择，剪切组按蒙版外框判断。
- 跳过锁定、隐藏的对象和图层，以及参考线。框选过程不会创建辅助矩形、解锁对象或保存文档。

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| 菜单中没有「全部框选」 | 检查 Illustrator 版本、目录层级、`CSXS\manifest.xml` 和 CEP 11 加载设置，完全退出后重新启动 Illustrator |
| `Alt + V` 打开了菜单或没有反应 | 保持面板打开，确认开关为蓝色，切回 Illustrator 主窗口。若提示被占用，请解除冲突后再开关一次，或直接点按钮 |
| 想恢复原来的 `Alt + V` | 关闭面板中的同名开关 |
| 刚框选就变成减选 | 启动后先松开 `Alt`，再拖动鼠标 |
| 无法匹配画布 | 切回普通停靠的单文档视图，退出文字编辑和隔离模式，复位视图旋转，停止缩放后重试 |
| 选框组件无法启动 | 检查两个 EXE 是否完整。若系统安全策略阻止运行，请核实来源和文件，或请管理员协助 |

## 更新与卸载

更新前保存工作并退出 Illustrator。将原来的 `com.fullmarquee.illustrator` 目录移到扩展目录之外留作备份，按安装步骤放入新版。卸载时退出 Illustrator，将该插件目录移出 `extensions` 即可。

如果仅为此插件开启了开发模式，卸载后请将 `PlayerDebugMode` 恢复为原值。若原先不存在，只删除这次新增的字符串值，保留其他设置。

## v1.2 更新

拖框期间预读对象边界，松开鼠标后复核可能命中的对象。普通框选批量提交选区，超过 1,000 个的部分逐项补选。预读结果仅供本次拖框使用，快照不可用时回到实时检查。

## 许可证

本项目采用 [MIT 许可证](LICENSE)。

