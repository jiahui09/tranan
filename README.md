# 云窗词典

轻量、无感的即查英语词典浏览器扩展。按一下快捷键，当前网页上就会浮出一个「云窗」输入框；输入英文单词回车，立即获得音标、词性、释义和例句。

## 功能

- 快捷键任意网页呼出，输入框自动聚焦
- 英文单词 → 英英释义（dictionaryapi.dev / Wiktionary）
- 音标、词性、释义、例句、来源署名
- 最近查询记录（本地保存，最多 8 个，可点击重查 / 清空）
- Esc、点击浮层外、再次按快捷键均可关闭
- 页面 CSS 完全隔离（Shadow DOM），不污染也不被污染
- 跟随系统深浅色，支持减少动画偏好
- `chrome://`、新标签页等无法注入的页面，自动打开独立小窗查询
- 快捷键可在浏览器原生设置中自定义

首版不包含发音播放、划词预填、拼写建议、中文释义、单词本和云同步。

## 安装

### Chrome / Edge（推荐版本 121+）

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）
2. 打开右上角「开发者模式」
3. 点击「加载已解压的扩展程序」，选择本仓库根目录
4. 在扩展卡片上点击图钉，把云窗词典固定到工具栏（可选）

### Firefox（推荐版本 142+）

1. 打开 `about:debugging#/runtime/this-firefox`
2. 点击「临时加载附加组件」
3. 选择本仓库的 `manifest.json`
4. 临时加载在 Firefox 重启后失效；长期使用需要签名并安装

> 本项目使用同一份 `manifest.json` 同时声明 `service_worker`（Chrome）与 `scripts`（Firefox）两种后台形式。Chrome 121+ 会忽略 `scripts`，Firefox 会忽略不支持的 `service_worker`。

## 使用

- 默认快捷键：Windows / Linux `Alt+Shift+L`，macOS `Command+Shift+L`（Chrome 无法注册 `Ctrl+Shift+L`，因此改用 `Alt+Shift+L`）
- 也可以点击工具栏上的云窗图标呼出
- 输入英文单词后按 Enter
- 按 Esc 或点击云窗外部关闭
- 再按一次快捷键可以收起云窗

最近查过的词会出现在空状态里。点击某个词即可直接重新查询；查询结果页右下角的「最近查询」可以随时回到这个列表。也可以在设置页清空记录。

## 自定义快捷键

点击云窗右下角的「快捷键设置」，或打开扩展的设置页，点击「修改快捷键」：

- Chrome / Edge：`chrome://extensions/shortcuts`（Edge 也可在 `edge://extensions/shortcuts`）
- Firefox：`about:addons` → 扩展 → 齿轮 → 管理扩展快捷键

如果默认组合与浏览器或其他扩展冲突，请改成自己习惯的按键。浏览器扩展的快捷键只在浏览器窗口处于焦点时生效，无法替代操作系统级全局热键。

## 数据与权限

| 权限 | 用途 |
| --- | --- |
| `activeTab` | 仅在你按快捷键 / 点击图标时临时访问当前标签页 |
| `scripting` | 把云窗 UI 注入当前页面 |
| `storage` | 保存最近查询记录（`storage.local`） |
| `host_permissions` | 仅访问 `https://api.dictionaryapi.dev/*` |

- 不申请「所有网站」常驻权限
- 在你主动呼出之前，扩展不会向任何页面注入内容
- 打开云窗不会发起网络请求，只有按 Enter 查询时才请求词典 API
- 查询的单词会发送给 dictionaryapi.dev；扩展没有自有服务器、账号系统、统计分析或遥测
- 最近查询记录只存在本机浏览器存储中，不上传、不同步
- 所有运行代码均随扩展本地加载，无远程脚本
- Firefox 安装提示会声明：扩展为完成查询，会将你输入的查询词发送到词典 API（`searchTerms`）；这是唯一的外部数据传输

## 释义来源

释义数据来自 [Free Dictionary API](https://dictionaryapi.dev/)，底层内容来自 [Wiktionary](https://en.wiktionary.org/)，按 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) 提供。结果页底部会显示对应来源链接。

## 文件结构

```text
manifest.json
src/
  background.js      # 快捷键/图标路由、页面注入、消息、独立小窗
  dictionary.js      # API 请求、解析、超时与错误映射
  history.js         # 最近查询记录的纯逻辑
  cloud-ui.js        # 共享云窗 UI（Shadow DOM）
  content.js         # 页面注入桥、显示/隐藏
  lookup.html/js/css # 受限页面的独立查询小窗
  options.html/js/css# 快捷键说明、隐私信息、清空记录
icons/
tests/
  dictionary.test.js
  history.test.js
  fixtures/serendipity.json
```

运行时不依赖 npm、没有构建步骤。开发测试使用 Node 内置测试，发布打包使用 Python 3 标准库。

## 开发与测试

要求 Node.js 20+：

```bash
npm test
```

测试覆盖：

- 查询输入清理与长度限制
- API 响应解析、词性中文标签、重复释义合并
- 不安全 URL 过滤
- 404、HTTP 错误、坏 JSON、网络错误、超时
- 最近记录去重、排序与容量限制

修改扩展代码后：

1. Chrome：在 `chrome://extensions` 点击扩展卡片上的刷新按钮
2. Firefox：在 `about:debugging` 点击「重新加载」
3. 已打开页面里的旧云窗需要刷新页面后才会换成新代码

可选：使用 `npx web-ext lint` 检查 Firefox 清单问题。

## 已知限制

- dictionaryapi.dev 是社区免费服务，偶尔可能超时或不可用；UI 会提示重试
- 页面不允许脚本注入时（浏览器内部页、扩展商店等），会自动打开独立小窗
- Firefox 的 API 域名权限可以被用户单独撤销；若查询持续失败，请在 `about:addons` 中恢复该扩展的站点权限
- 仅支持英英释义；音标和例句取决于 Wiktionary 条目质量
- 没有发音音频、划词预填、拼写建议和中文翻译
- Firefox 长期安装需要 AMO 签名；本仓库生成的上传包尚未签名

## 隐私摘要

云窗词典不收集账号、分析或广告数据。唯一的外部网络请求是你主动查询某个单词时，向 dictionaryapi.dev 发送该单词；最近查询记录仅保存在本地。

## 开源许可

原创代码采用 [MIT](LICENSE) 协议。词典数据的许可与代码分开，
参见 [第三方内容声明](THIRD_PARTY_NOTICES.md)。

## 发布打包

需要 Python 3，无需安装依赖：

```bash
npm test
npm run package
```

输出文件（不纳入 Git）：

- `dist/cloud-window-dictionary-0.1.0-chrome-edge.zip`：上传 Chrome Web Store 或 Edge Add-ons。
- `dist/cloud-window-dictionary-0.1.0-firefox.zip`：上传 Firefox AMO，由 AMO 签名。
- `dist/SHA256SUMS`：包的 SHA-256 校验值。

打包脚本仅包含运行文件、图标、许可证和第三方声明；`manifest.json` 位于 ZIP
根目录，并按目标浏览器移除无关后台声明。源码中的通用清单保持不变。
同一份源码重复打包的校验值一致。

上传前仍需在商店后台提供截图、商店文案、公开隐私政策 URL 和发布者信息。
Firefox 扩展 ID 在首次上架后应保持不变。后续更新必须递增 `manifest.json`
与 `package.json` 的版本号后重新打包。
