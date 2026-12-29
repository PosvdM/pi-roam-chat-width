# 聊天区域宽度维护说明

## 布局和存储

`web.tsx` 通过 `preferenceView` 把设置放在「外观」组。`width` 和 `presets` 是两个按用户保存在浏览器里的 `pageSlot`。前者用 `null` 表示原始宽度，后者用空数组表示没有百分比预设。`WidthHold` 和设置页分别等宽度和预设的 `pageSlot` 就绪，避免在确认当前用户之前套用默认宽度或显示默认列表。编辑模式只在设置页打开期间有效。

`WidthHold` 在根元素上设置 CSS 类和 `--posvdm-chat-width`，切回原始宽度或卸载时移除。`web.module.css` 用 `cqi` 按所在聊天面板计算宽度。宽度下限和内边距来自 Pi Roam 的聊天栏样式，插件不改全局布局变量。

升级 Pi Roam 时，核对 `pi.transcript` 的 `data-transcript-scroller`、`data-selectable`、`data-main-foot` 和 `pi.coding` 的 `data-coding-start-composer`。如果面板的容器或这些标记改变，可能只有输入框或消息列表的一侧加宽。检查新对话、长对话、文件分屏和窄窗口中的对齐及横向滚动。

Elanor 单独限制段落和气泡的宽度。插件在聊天记录、加载提示和会话摘要中把 `--semantic-dimension-size-max-width-text` 设为 `100%`，让正文、引用、列表和「对话开始」提示按各自的父元素布局。首条消息加载时使用 `data-transcript-handed`，还没有 `data-transcript-scroller`，两个容器需要相同的消息样式。

气泡在 `data-transcript-user` 内通过 `--semantic-dimension-size-max-width-content-small` 限宽。正文每超出原宽 1px，气泡上限增加 2px，直到 Elanor 的 `fit-content(85%)` 起作用。这样面板经过 52rem 断点时，若正文仍是原宽，气泡也不会跳变。加载占位气泡和图片缩略图保留原尺寸。升级后要检查实际换行位置和气泡右边缘，单看外框宽度无法发现内部限宽。

## 检查和测试

按 [README](../README.md#开发) 安装依赖并运行检查。`npm run check` 执行 TypeScript、Biome 和 Pi Roam 插件检查。`npm test` 用 `package.json` 的 `files` 列表创建临时插件目录，避免开发依赖中的内置插件被识别为嵌套插件。Windows 上，`test/links.mjs` 只在检查和测试进程中用目录联接代替目录符号链接。

找不到浏览器时，将 `CHROMIUM_BIN` 设为 Chrome 或 Chromium 可执行文件的绝对路径。`test/width.test.mjs` 检查实际聊天栏和输入框宽度、分屏、窄屏、增删预设、退出编辑模式和刷新保存。

## 发布

同步更新 `package.json`、`package-lock.json` 和 `plugin.json` 的版本号，在 `CHANGELOG.md` 记录变化。运行检查和测试，用 `npm pack --dry-run` 核对包内文件，确认没有测试数据、开发依赖或本机配置。

在通过检查的提交上创建标签为 `v<版本号>` 的 GitHub Release。`.github/workflows/publish.yml` 核对版本并重新运行检查和测试，通过 npm Trusted Publishing 发布。工作流文件名必须与 npm 的绑定一致。发布后用 `npm view pi-roam-chat-width version` 核对正式版，在独立实例中安装并打开偏好设置验证。
