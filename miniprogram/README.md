# 《永不消逝的电波》微信小程序端 (`miniprogram/`)

原生微信小程序实现（TypeScript + WXML + WXSS），与 Web 端共享核心业务契约与 `backend/knowledge_base/` 史料库。

## 零成本展示模式（默认开箱即用）

默认情况下，`config.ts` 中 `ENABLE_REMOTE_API: false`，小程序 **无需云服务器、无需域名、无需 LLM API Key** 即可完整运行：
- 4 大历史关卡（龙冈侦听 / 黔北行军 / 延安抗扰 / 上海隐蔽）+ 自由发报 + 中文四码电报本
- 微信 `WebAudioContext` 短波 CW 合成引擎（带无 `OscillatorNode` 设备的 PCM 降级兼容）+ Canvas 2D 示波器
- 内置 25 篇核验史料（支持检索、分类与通关卡片点亮）
- 本地智能教官诊断 + 本地史料问答与防幻觉拒答护栏

## 你需要对接的配置项

1. **填写真实 AppID**：打开 [project.config.json](./project.config.json)，将 `"appid": "touristappid"` 替换为你申请的微信小程序 AppID（仅在微信开发者工具本地预览时也可先使用测试号）。
2. **微信开发者工具导入**：在 Windows/macOS 的微信开发者工具中点击「导入项目」，项目目录选择仓库内的 `miniprogram/` 目录即可自动编译 TypeScript 并预览。
3. **（可选）对接 FastAPI 后端开启在线 LLM**：
   - 打开 [config.ts](./config.ts)，设置 `API_BASE_URL` 与 `ENABLE_REMOTE_API: true`。
   - 课堂临时演示时可用局域网地址或内网穿透（在微信开发者工具与体验版中勾选「不校验合法域名」即可）。
   - 如需正式上线使用远端接口，需在微信公众平台配置 HTTPS `request` 合法域名。
4. **同步知识库**：如果修改了 `backend/knowledge_base/*.json`，在 `miniprogram/` 目录执行：
   ```bash
   pnpm run sync-kb
   ```

## 本地校验与单测

```bash
cd miniprogram
pnpm install
pnpm run typecheck
pnpm test
```
