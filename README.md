# 《永不消逝的电波》（redcomm）

**新民主主义革命红色电台仿真与 AI 沉浸式实训平台（1919—1949）**

本项目结合 Web Audio 物理短波电台仿真、四大历史关卡机制、中文四码电报明码查译以及基于真实史料的 AI 报务教官与防幻觉历史讲解员，带领学习者沉浸式体验中国共产党从“半部电台起家”到西柏坡电波指挥三大战役、上海隐蔽战线坚守电键的峥嵘通信史。

---

## 核心特性

- **Web Audio 物理短波电台仿真**：实时合成 CW 摩斯电码音频、静电底噪与 QSB 信号衰落，还原真实短波电台的听感与发报反馈。
- **四大历史关卡机制**：
  1. **龙冈侦听 · 半部电台起家（1930年12月）** — 只收不发模式（`receive_only`），在噪声与衰落中听音抄录敌军电文代号 `LONG18`。
  2. **黔北行军 · 手摇发电的千里眼（1935年春）** — 能源受限模式（`transmit_power`），需及时手摇发电机蓄电以维持发报，避免中途断电，拍发 `ZUNYI`。
  3. **陕北延安 · 突破封锁的新华电波（1940年12月）** — 调谐抗干扰模式（`transmit_jamming`），旋转旋钮避开干扰频点、越过信噪比门限后拍发呼号 `XNCR`。
  4. **上海阁楼 · 永不消逝的电波（1948年冬）** — 隐蔽战线模式（`transmit_stealth`），应对测向车定位暴露度机制，采用“短促发报、及时停顿冷却”策略拍发 `VICTORY`。
- **中文四码电报明码**：内置标准中文四码电报本，直观体验“汉字 → 四位阿拉伯数字 → 摩斯点划”的革命时期电报编码流程。
- **遥测驱动 AI 报务教官**：采集真实发报/抄报遥测（准确率、点划平均时长、划点比、WPM、易混字符及关卡专属指标），输出量化评分、徽章等级、诊断建议、专项训练词组与历史背景评语。
- **防幻觉 RAG 史料问答**：内置 **25 篇**经核验的 1919—1949 年红色通信史料（覆盖初创探索、反围剿与苏区、长征通信、延安电波、隐蔽战线与通信技术），采用纯 Python 中英文 BM25 检索与 SSE 流式引用输出（`[doc_...]`）；面对超纲提问触发防幻觉拒答护栏。
- **离线兜底规则引擎**：未配置 `LLM_API_KEY`、接口超时或网络异常时，自动无缝切换至本地确定性诊断规则与基于检索史料的引用回答，支持无模型密钥的课堂演示。

---

## 技术栈

| 层级 | 技术选型 |
| --- | --- |
| **前端** | React 18、TypeScript 5.7、Vite 6、Tailwind CSS 4、lucide-react、Web Audio API |
| **后端** | Python 3.12+、FastAPI、Uvicorn、Pydantic v2、pydantic-settings、OpenAI SDK（兼容任意 OpenAI 格式接口）、HTTPX |
| **检索与AI** | 纯 Python 中文/英文 BM25 检索器、SSE 流式对话、JSON 结构化遥测诊断、规则降级引擎 |
| **测试与工具** | `uv`、`pytest` + `pytest-asyncio`、`pnpm`、`Vitest` |

---

## 项目目录结构

```text
redcomm/
├── .env.example                 # 环境变量模板
├── .gitignore
├── README.md
├── backend/                     # FastAPI 后端与 AI / 史料服务
│   ├── pyproject.toml           # uv 项目依赖与 pytest 配置
│   ├── config.py                # 配置加载（读取 .env）
│   ├── models.py                # 前后端 1:1 对齐的 Pydantic 数据契约
│   ├── main.py                  # FastAPI 入口与 API 路由
│   ├── knowledge_base/
│   │   ├── missions.json        # 4 个历史关卡配置
│   │   └── docs.json            # 25 篇 1919—1949 红色通信史料库
│   ├── prompts/
│   │   ├── coach_prompt.txt     # AI 报务教官系统提示词
│   │   └── historian_prompt.txt # AI 历史讲解员防幻觉提示词
│   ├── services/
│   │   ├── retriever.py         # 纯 Python 中英文 BM25 检索器
│   │   ├── fallback_rules.py    # 离线诊断与史料问答兜底规则引擎
│   │   ├── ai_coach.py          # AI 报务教官服务
│   │   └── ai_historian.py      # AI 历史讲解员 SSE 流式服务
│   └── tests/
│       └── test_api.py          # 接口、检索、诊断与 SSE 护栏测试
└── frontend/                    # React + Vite 前端工作台
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── data/                # 电码本、关卡与离线史料
        ├── engines/             # audioEngine / morseCodec / telemetry / threatEngine
        ├── services/api.ts      # 后端 REST & SSE 客户端
        └── types/index.ts       # TypeScript 数据契约
```

---

## 快速启动指南

### 1. 配置环境变量（可选）

将根目录 `.env.example` 复制为 `.env` 并按需填写（**不填 `LLM_API_KEY` 也可完整体验，系统会自动使用离线兜底规则引擎**）：

```bash
cp .env.example .env
```

`.env.example` 字段说明：

```env
LLM_API_KEY=                              # OpenAI 兼容 API 密钥（留空启用本地兜底）
LLM_BASE_URL=https://api.deepseek.com/v1  # 模型接口基地址
LLM_MODEL=deepseek-chat                   # 模型名称
LLM_TIMEOUT_SEC=20                        # LLM 请求超时时间（秒）
BACKEND_HOST=0.0.0.0                      # 后端监听地址
BACKEND_PORT=8000                         # 后端监听端口
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

### 2. 启动后端

```bash
cd backend
uv sync
uv run uvicorn main:app --reload --port 8000
```

启动后可访问 `http://localhost:8000/api/health` 检查状态，或访问 `http://localhost:8000/docs` 查看交互式 OpenAPI 文档。

### 3. 启动前端

新开终端：

```bash
cd frontend
pnpm install
pnpm run dev
```

浏览器打开 `http://localhost:5173` 即可进入实训平台。

### 课堂演示

- 在「历史航线」选择关卡，或点击「开始体验」。首次进入可选择有声或静音。第一关播放来报后输入听到的字符，后三关用空格键或屏幕电键拍发。切换难度会重置当前练习。
- 沉浸体验中，收报纸带保留分组点划。发报时选「新手」可逐拍停顿，点划和目标相符后自动换字。标准档按松键间隔判字，退格可纠错。第三关沉浸模式须先锁定信道。
- 在任务中点击「暂停」、查看本关史料或打开教官时，倒计时和任务消耗暂停，已收到的点划保留，正在播放的来报需重听。
- 「史料馆」的 25 篇材料均可直接阅读。每关点亮 3 篇关联史料，共 12 篇。进度保存在当前浏览器。
- 构建前端时请保留同仓库的 `backend/knowledge_base/`。Vite 会将两份 JSON 打包进前端，后端不可用时仍可练习和阅读。修改知识库后需重新构建才能更新离线内容。
- 首页与关卡插画为 AI 生成的情境示意图，关卡电文用于教学模拟。标题使用 [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng) 的本地字形子集，许可见 [OFL](frontend/public/MaShanZheng-OFL.txt)。

---

## API 接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/health` | 健康检查，返回 `llm_configured`、`docs_count`、`missions_count` |
| `GET` | `/api/missions` | 获取 4 个历史关卡完整配置 |
| `GET` | `/api/docs` | 获取内置红色通信史料列表 |
| `GET` | `/api/docs/{doc_id}` | 按 `doc_id` 获取单篇史料详情（不存在返回 404） |
| `POST` | `/api/ai/diagnose` | 提交发报/抄报遥测，返回结构化诊断结果（含 `source: "llm" \| "fallback"`） |
| `POST` | `/api/ai/chat` | SSE 流式历史问答，依次推送 `citations` → `chunk` → `done` 事件 |

---

## 测试与构建

### 后端测试

```bash
cd backend
uv run pytest -v
```

### 前端测试与构建

```bash
cd frontend
pnpm exec vitest run
pnpm run build
```
