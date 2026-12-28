---
description: "为 profile 添加可选的 Langfuse 追踪：将智能体轮次、模型生成、工具调用、子智能体和辅助请求记录为嵌套追踪。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-langfuse

[English](README.md) | 中文

## 概述

为 DeepSeek Harness profile 添加可选的 Langfuse 追踪。挂载并提供 Langfuse 项目凭据后，插件会把每个智能体轮次作为一条追踪发送，其中包含模型生成、工具调用、子智能体执行和辅助模型请求，并按 DSH Session 分组。随附 profile 不会选择该插件，在安装或挂载之前不会发送任何数据。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延后工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

### 安装到 profile

从当前源码检出将包作为 profile bundle 安装：

```sh
pnpm dsh plugin --profile web add ./packages/telemetry/langfuse
```

CLI 会将该包添加为 profile bundle 并应用其 `cordis.patch.yml`。该补丁插入一个 `langfuse` 行，其配置读取标准 Langfuse 环境变量：

```yaml
- insert:
    - id: langfuse
      name: '@deepseek-ai/dsh-langfuse'
      config:
        publicKey: !!js process.env.LANGFUSE_PUBLIC_KEY
        secretKey: !!js process.env.LANGFUSE_SECRET_KEY
        baseUrl: !!js process.env.LANGFUSE_BASE_URL ?? 'https://cloud.langfuse.com'
        environment: !!js process.env.LANGFUSE_TRACING_ENVIRONMENT
        release: !!js process.env.LANGFUSE_RELEASE
```

可通过 `pnpm dsh plugin --profile web remove @deepseek-ai/dsh-langfuse` 移除。profile 补丁也可以直接插入同一 `langfuse` 行并给出显式配置值。

### 配置

| 字段 | 默认值 | 含义 |
|---|---|---|
| `publicKey`, `secretKey` | 必填，非空 | Langfuse 项目 API 密钥 |
| `baseUrl` | `https://cloud.langfuse.com` | Langfuse 或自托管 v4 基础 URL；仅支持 HTTP(S) |
| `environment` | 省略 | Langfuse 环境标签 |
| `release` | 省略 | Langfuse 发布标签 |
| `userId` | 省略 | 作为 Langfuse `user.id` 附加到观测上的值 |
| `flushAt` | `512` | 每批导出的最大 span 数 |
| `flushIntervalSeconds` | `5` | 导出未满批次前的延迟 |
| `requestTimeoutSeconds` | `5` | 导出器 HTTP 超时 |
| `shutdownTimeoutMillis` | `5000` | 释放期间排空队列 span 的外部截止时间 |
| `maskPatterns` | `[]` | 应用于采集输入、输出和元数据中字符串的正则表达式来源 |
| `maskReplacement` | `[REDACTED]` | 掩码匹配的替换文本 |
| `maxChars` | 省略 | 可选的单字符串长度上限 |
| `mediaUploadEnabled` | `false` | Langfuse 处理器是否可提取并上传 base64 媒体 |

缺少密钥、`baseUrl` 不是 HTTP(S)、批处理或超时参数非正、身份标签为空白，或掩码模式无法编译，都会在插件加载时失败，并在错误中指明字段。禁用该行或不再挂载插件即可关闭追踪。

### 追踪结构

一条追踪对应一个智能体轮次。根 `agent` 观测对普通 Session 和旁路 Session 命名为 `agent-turn`，对子智能体子 Session 命名为 `subagent-turn:<agentPath>`。每个模型请求或重试是一个 `generation` 观测，普通请求命名为 `generate-response`（辅助调用命名为 `generate-<purpose>`），作为轮次根的子观测。每个模型请求的工具调用是一个以工具名命名的 `tool` 观测，与发起它的生成观测同级。进程内子智能体子项作为嵌套的 `agent` 观测出现在父轮次下；外部子智能体激活出现一次，作为 `subagent-run:<agentPath>` agent 观测。没有打开轮次的辅助请求创建以生成名称为名的独立追踪。观测携带等于根 DSH Session id 的 `session.id`，配置了 `userId` 时携带 `user.id`，并通过元数据记录轮次、步骤、尝试、提供方、Session 血缘和子智能体运行。

### 隐私与掩码

追踪会将提示词、系统指令、模型输出与推理、工具 schema、工具参数和工具结果发送到配置的 Langfuse URL。挂载插件即表示操作者作出披露决定。可配置 `maskPatterns` 与 `maskReplacement` 在导出前掩码匹配字符串，并配置 `maxChars` 限制长字符串；无效模式会在加载时失败。非文本内容块以占位符采集，原始图像和文件字节绝不会被采集；除非启用 `mediaUploadEnabled`，媒体上传保持关闭。凭据仅保存在内存中，绝不会进入观测或日志。

### 本地开发

使用 `langfuse-lite` 作为本地模拟器，并使用占位密钥：

```sh
npx -y langfuse-lite serve
```

```sh
export LANGFUSE_PUBLIC_KEY=pk-lf-local
export LANGFUSE_SECRET_KEY=sk-lf-local
export LANGFUSE_BASE_URL=http://localhost:3000
```

随后正常启动 profile。追踪会出现在 `http://localhost:3000` 的模拟器查看器中，也可以用 `npx -y langfuse-lite observations` 和 `npx -y langfuse-lite tree <traceId>` 检查。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节 — 点击展开</summary>

插件拥有隔离的 OpenTelemetry `NodeTracerProvider` 与 `LangfuseSpanProcessor`；`setLangfuseTracerProvider` 为该 Langfuse 观测选择此提供方，而不安装全局 OTel 提供方。观测使用显式父 span 上下文并直接写入 Langfuse OTel 属性。释放时关闭未结束的观测，在 `shutdownTimeoutMillis` 内排空处理器，并清除隔离提供方。所有监听器均被隔离，因此追踪失败不会改变模型流、工具结果或 Session 事件。

### 源码地图

| 文件 | 作用 |
|---|---|
| [`src/config.ts`](src/config.ts) | Schemastery 配置 schema、规范化与掩码模式编译 |
| [`src/format.ts`](src/format.ts) | 消息、内容块、附件占位符以及推理/工具调用转换 |
| [`src/mapping.ts`](src/mapping.ts) | 轮次结束、完成原因、子智能体停止、异常与 token 用量映射 |
| [`src/mask.ts`](src/mask.ts) | 面向 JSON 与已解码元数据值的掩码和截断钩子 |
| [`src/backend.ts`](src/backend.ts) | 隔离的 Langfuse 提供方、观测句柄、属性与有界关闭 |
| [`src/lineage.ts`](src/lineage.ts) | Session 根分组、子智能体路径、catalog 名称与轮次名称 |
| [`src/controller.ts`](src/controller.ts) | 轮次、生成、工具、内部工具与子智能体的追踪状态机 |
| [`src/wiring.ts`](src/wiring.ts) | Session、LLM、工具与子智能体扩展点的 Cordis 监听器 |
| [`src/index.ts`](src/index.ts) | 拥有后端与控制器生命周期的 Service 入口 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [设计文档](../../../docs/superpowers/specs/2026-12-21-langfuse-tracing-design.md) — 追踪映射、隐私决策与验证计划。
- [Langfuse 最佳实践](https://langfuse.com/docs/observability/best-practices) — 追踪结构遵循的指南。
- [遥测组](../README.zh.md) — 本组共享的上报包。
- [OTel 子系统](../../../docs/subsystems/otel.zh.md) — 由共享 OTel 服务拥有的独立 OTLP 上报通道。

-----

<a id="model-experience"></a>
## 模型体验

无，因为插件只观察现有模型请求和 Session 活动并向外导出追踪，不贡献模型上下文。

#### KV Cache effect

无；插件不修改模型请求或保留的 Session 历史。

## 已知限制与延后工作

<a id="known-limitations-and-deferred-work"></a>

- **尽力投递** — Langfuse 批处理器负责重试与传输；队列已满、网络故障或进程终止可能丢失排队的观测。
- **不重放历史** — 插件挂载前存储的 Session 以及已经开始或已经发生的轮次和调用不会被重建；追踪从挂载后开始的工作开始。
- **外部子智能体内部过程** — 进程外子智能体提供方仅暴露激活输入和最终输出；其内部工具调用不会被追踪。
- **非文本媒体** — 图像和文件附件字节由身份占位符表示，且除非启用媒体上传否则不会上传。
- **操作者负责脱敏** — 除非通过 `maskPatterns`、`maxChars` 或外部 Langfuse 掩码规则移除敏感数据，否则采集内容按原样发送。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

无。

</details>
