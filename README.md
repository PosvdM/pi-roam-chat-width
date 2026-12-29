# 聊天区域宽度

在 [Pi Roam](https://www.npmjs.com/package/@earendil-works/pi-roam) 中按比例加宽聊天记录和输入框。宽度按聊天面板计算，打开文件或终端分屏后会随面板收窄。侧边栏、字号和页面缩放不变。

点击右上角的用户名，打开「偏好设置 → 外观 → 聊天区域宽度」。拖动滑块或输入 30 到 100 之间的整数，调整立即生效。默认值为 55%。

![聊天区域宽度设置，包含滑块、百分比输入框和常用预设](https://raw.githubusercontent.com/PosvdM/pi-roam-chat-width/main/docs/settings.png)

## 效果对比

同一段对话，聊天面板宽度相同。上图是 Pi Roam 的原始宽度，下图设为 75%。

![原始宽度下的路线对比表和输入框](https://raw.githubusercontent.com/PosvdM/pi-roam-chat-width/main/docs/original.png)

![设为 75% 后，表格和输入框一起加宽](https://raw.githubusercontent.com/PosvdM/pi-roam-chat-width/main/docs/wide.png)

加宽后，回复正文、列表和引用会用满各自的可用宽度。你发出的短消息仍靠右显示，长消息气泡最宽占聊天栏的 85%。

聊天栏不会比原始布局更窄。在手机或较窄的分屏中，调整比例可能看不到变化。100% 仍保留两侧内边距。

## 安装

需要 Pi Roam 1.12.0 或更高的 1.x 版本。插件 ID 为 `posvdm.chatwidth`，无需其他第三方插件。

```sh
pi-roam plugin install npm:pi-roam-chat-width
```

如果 Pi Roam 找不到 npm，或 Windows 提示没有创建符号链接的权限，可从 [npm 软件包页面](https://www.npmjs.com/package/pi-roam-chat-width) 下载压缩包，或在装有 npm 的终端运行 `npm pack pi-roam-chat-width`。将压缩包内 `package/` 的内容解压到 `~/.config/pi/plugins/pi-roam-chat-width/`，确保 `plugin.json` 就在这个目录下。无需在里面运行 `npm install`。Pi Roam 已经启动时，运行 `pi-roam apply` 加载插件。

只用一种方式安装。手动更新时，先把旧目录移到插件目录之外，再解压新版本。

## 预设和保存位置

「原始宽度」恢复 Pi Roam 的默认布局。百分比预设默认为 55%、75% 和 100%。点「＋」可以保存当前比例或输入新值，按 Esc 取消添加。预设按数值从小到大排列。

点铅笔图标进入编辑模式，再点预设内的「×」立即删除。删除预设不改变当前宽度。点「完成」或按 Esc 退出编辑，已删除的预设不会恢复。

宽度和预设按用户保存在当前浏览器，不会同步到其他设备。清除站点数据会恢复默认值。

## 开发

需要 Node.js 26.15.1 或更高版本，以及 Chrome 或 Chromium。

```sh
npm ci --ignore-scripts
npm run check
npm test
```

页面测试使用独立浏览器、临时 Pi Roam 实例和模拟模型，不访问日常会话。布局兼容性、测试环境和发布流程见[维护说明](https://github.com/PosvdM/pi-roam-chat-width/blob/main/docs/maintenance.md)。

## 许可证

[AGPL-3.0-or-later](https://github.com/PosvdM/pi-roam-chat-width/blob/main/LICENSE)
