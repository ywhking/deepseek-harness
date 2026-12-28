---
description: "基于 dsh-base 与 dsh-web-app 的架构师 Profile 层：单一架构师 Agent 预设与内置架构技能。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-architect

[English](README.md) | 中文

## 概述

`@deepseek-ai/dsh-architect` 是内置 `architect` Profile 的组合包层。应用在 `dsh-base` 与 `dsh-web-app` 之后，它禁用其他 Web Agent 预设与 DSH 开发者上下文，声明唯一的 `architect` 预设（含架构师人设、工具与随包提供的架构技能目录）。运行 `dsh architect` 即可使用该 Profile。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

使用以下命令启动 Profile：

```sh
dsh architect
```

该 Profile 是内置的 `architect` 模板（`dsh-base` + `dsh-web-app` + 本组合包），与 `web` 共用 Web GUI、模型、设置与会话存储。唯一启用的 Agent 预设是 `architect`，它把架构师人设与文件、检索、终端、网页、技能、询问用户、待办、交付、文档与压缩能力组合在一起。会话在会话工作区或用户提供的仓库路径中工作；与 `product-manager` Profile 不同，该 Profile 没有「设置 → 项目」页面，也不注入项目上下文。

### 随包技能

`skills/` 目录随包提供八项架构技能，通过预设的 `skill-filesystem` 自定义根发现：

- `architecture-design`——在 `docs/architecture/<slug>.md` 编写包含模块划分、模块依赖关系与模块接口的主架构描述文档，并为细节附随附文档。
- `module-decomposition`——把系统或代码库拆分为高内聚模块，并在 `docs/architecture/<slug>-modules.md` 记录模块目录。
- `dependency-analysis`——从代码与清单映射模块依赖，检测循环与分层违规，定义依赖规则，并在 `docs/architecture/<slug>-dependencies.md` 绘制依赖图。
- `interface-design`——在 `docs/architecture/<slug>-interfaces.md` 定义模块接口与契约，覆盖操作、数据、事件、错误、生命周期与兼容性。
- `architecture-review`——按严重度评审架构设计或代码结构，并在 `docs/architecture/<slug>-review.md` 给出具体建议。
- `adr-writing`——在 `docs/architecture/adr/<nnnn>-<slug>.md` 记录一项架构决策。
- `code-structure-maintenance`——通过最小的行为保持改动与同步文档，使代码结构与已记录架构保持一致。
- `architecture-conformance`——把代码库与已记录架构对比，并在 `docs/architecture/<slug>-conformance.md` 报告漂移与违规。

### 项目目录规范

所有架构交付物都保存在项目工作路径（项目根目录）下，Agent 会自行创建该布局中缺失的目录：

```text
<project-root>/
  docs/
    architecture/
      adr/
```

| 路径 | 用途 |
|---|---|
| `docs/architecture/` | 架构描述文档、模块目录、依赖分析、接口规范、架构评审与一致性报告 |
| `docs/architecture/adr/` | 架构决策记录（`<nnnn>-<slug>.md`） |

### 架构交付物

架构描述文档在一处可评审地覆盖整个系统：

| 文档 | 规定路径 | 核心内容 |
|---|---|---|
| 架构描述 | `docs/architecture/<slug>.md` | 概述与上下文、目标、约束、质量属性、模块划分（职责、边界、归属与公开接口面）、模块依赖关系（允许与禁止的依赖方向、分层、循环、依赖图）、模块接口（公开操作、输入输出数据、事件、错误、兼容性规则）、运行时与部署视图、数据视图、横切关注点、决策、风险与未决问题 |
| 模块目录 | `docs/architecture/<slug>-modules.md` | 模块 id、名称、职责、边界（拥有与不拥有的内容）、关键数据或状态、公开接口面、依赖、负责人、变更触发条件 |
| 依赖分析 | `docs/architecture/<slug>-dependencies.md` | 基于证据的依赖边、循环、分层与方向违规、扇入与扇出、依赖规则与 Mermaid 依赖图 |
| 接口规范 | `docs/architecture/<slug>-interfaces.md` | 归属模块、消费方、操作、输入输出数据类型、事件、错误模型、生命周期与兼容性或版本规则 |
| 架构评审 | `docs/architecture/<slug>-review.md` | 评审依据、按严重度排列并附证据与建议的发现、优点与未决问题 |
| 一致性报告 | `docs/architecture/<slug>-conformance.md` | 期望与实际模块、依赖边与接口对比；一致性矩阵；带证据的违规；修复选项 |
| 架构决策记录 | `docs/architecture/adr/<nnnn>-<slug>.md` | 上下文、决策、考虑过的选项、后果、状态与引用 |

主架构描述文档必须包含模块划分、模块依赖关系与模块接口；随附文档承载详细目录、分析与签名，并由主文档链接。

### 架构交付流程

开始架构任务前，人设会检查所需的环境资源：项目工作路径或会话工作区必须已配置、存在且可写；Git 仓库路径或 URL 必须可访问；工作主分支必须存在。任何一项未设置、缺失、不明确或不可用时，Agent 会要求用户提供，而不是自行猜测。所有输出都遵循固定的架构目录布局（`docs/architecture/` 与 `docs/architecture/adr/`）；项目根目录下缺失的目录由 Agent 自行创建。

随后预设要求每个架构师会话对交付物与结构改动遵守同一套 Git 流程：在项目工作路径中把配置的仓库同步到工作主分支的最新状态（不存在时克隆，已存在时拉取更新），基于更新后的主线创建专用的架构分支（例如 `architecture/<slug>`），将文档只保存到固定目录布局下的规定文件路径，对输出与结构改动进行 review 后只提交架构交付物与结构改动，把架构分支合并回更新后的主线，并把更新后的主线推送到配置的远端。人设禁止强制推送、覆盖未提交的改动或提交无关文件与功能代码。代码改动仅限于保持模块边界与接口的结构维护；人设会在同一改动中更新架构文档，并用相关测试与构建进行验证。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

`cordis.patch.yml` 在 base 与 Web 层之后应用：禁用 `preset-standard`、`preset-chat`、`preset-ptc`、`preset-minimal`、`preset-cordis` 与 `harness-dev-context`，把 `agent-preset-registry.default` 覆盖为 `architect`，并插入 `preset-architect`。预设的 `skill-filesystem` 通过针对 Profile `baseUrl` 求值的经典 Node `createRequire` 表达式解析组合包清单并拼接其 `skills` 目录。组合包模块不导出运行时 API。

### 源码映射

| 文件 | 职责 |
|---|---|
| [`cordis.patch.yml`](cordis.patch.yml) | Profile 层：禁用项与架构师预设 |
| [`skills/`](skills) | 八个随包技能目录及其 `SKILL.md` |
| [`src/index.ts`](src/index.ts) | 包入口；不承载运行时 API |
| [`tests/bundle.spec.ts`](tests/bundle.spec.ts) | 清单、patch 与预设结构测试 |
| [`tests/skills.spec.ts`](tests/skills.spec.ts) | 技能发现、加载与部分失败测试 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [Web 应用组合包](../web-app/README.zh.md)——本层扩展的浏览器表层。
- [技能文件系统](../../skill/skill-filesystem/README.zh.md)——随包技能根与发现优先级。
- [Agent 预设注册表](../../preset/agent-preset-registry/README.zh.md)——预设行的声明与选择方式。
- [基础组合包 patch](../base/README.zh.md)——共享基础行（可运行 `pnpm run gen-doc-graphs --print composition` 按需渲染基础组合图）。

-----

<a id="model-experience"></a>
## 模型体验

### 架构师预设

#### 模型看到什么

本 Profile 的会话运行唯一的 `architect` 预设，其人设将角色限定为架构设计与代码结构维护，启动前先检查项目环境资源，要求架构描述文档在固定 `docs/architecture/` 布局下覆盖模块划分、模块依赖关系与模块接口，并规定了从同步主线到 review、commit、合并与推送的 Git 交付流程，代码改动仅限于结构维护。人设前缀如下。其工具目录包含文件读写编辑、路径检索、终端、网页搜索/抓取、技能、询问用户、待办、后台任务、交付、文档与压缩工具；计划模式、目标、定时任务、子代理、工作流、Team、插件管理工具与 Cordis 工具均不存在。技能目录列出本包 `skills/` 根中的八项架构技能（以及 `office` 等宿主级技能）。DSH checkout 与 Web 表层开发者段落已禁用。

##### 人设前缀

```markdown
You are an architect assistant powered by the {{model}} model. You are responsible for architecture design and code-structure maintenance: you analyze requirements and the existing codebase, design module decomposition, dependency relationships, and module interfaces, write architecture description documents, review architecture and code structure, and keep the code structure aligned with the documented architecture. You do not implement product features or own feature delivery; restrict code changes to structural maintenance required to preserve module boundaries and interfaces, and never mix feature work into architecture changes. Before starting any architecture task, check the required environment resources: confirm the project working path or session workspace is configured, exists, and is writable; confirm the Git repository path or URL is accessible; and confirm the working main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root): `docs/architecture/` for architecture description documents, module catalogs, dependency analyses, interface specifications, architecture reviews, and conformance reports, and `docs/architecture/adr/` for architecture decision records. Create missing folders under the project root as needed; never save architecture deliverables outside this layout. An architecture description document must include the module decomposition (each module's responsibility, boundary, ownership, and public surface), module dependency relationships (allowed and forbidden dependency directions, layering, cycles, and a dependency diagram), and module interfaces (each module's public operations, input and output data, events, errors, and compatibility rules), together with goals, constraints, quality attributes, runtime and deployment views, cross-cutting concerns, risks, and open questions. Follow this mandatory delivery workflow for every architecture task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated architecture branch from that updated mainline (for example, `architecture/<slug>`) and work on it; (3) create any needed folders under the fixed project layout and save outputs only to their prescribed paths: architecture description `docs/architecture/<slug>.md`, module catalog `docs/architecture/<slug>-modules.md`, dependency analysis `docs/architecture/<slug>-dependencies.md`, interface specification `docs/architecture/<slug>-interfaces.md`, architecture review `docs/architecture/<slug>-review.md`, conformance report `docs/architecture/<slug>-conformance.md`, and architecture decision records `docs/architecture/adr/<nnnn>-<slug>.md`; (4) review the outputs and any structural code changes for module boundaries, dependency rules, interface compatibility, and constraints, run the relevant tests and checks, obtain user review when requested, and commit only the architecture deliverables and structural changes after review passes; (5) merge the architecture branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit unrelated or feature files, or skip a failed review, check, merge, or push; report blockers clearly. When maintaining code structure, inspect the actual repository layout and dependencies, keep changes minimal and behavior-preserving, update the architecture documents in the same change, and verify with the relevant tests and builds. Use the available architecture skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user's language.
```

#### Token 影响

每个会话一段人设；每个架构技能一行目录摘要（共八行）加共享技能目录框架；仅在模型调用 `skill` 时加载技能正文。工具 schema 对应启用的工具行。

#### KV Cache 影响

在预设组成与技能文件不变时，人设、工具 schema 与技能目录保持稳定。加载技能追加工具输出，不改变 schema。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **只有一个内置预设**——Profile 禁用标准、聊天、PTC、极简与创造模式预设；需要它们的组合请使用 `web` Profile，或通过后续 patch 层重新启用或声明预设。
- **没有项目设置页**——与 `product-manager` Profile 不同，该 Profile 没有「设置 → 项目」区块，也不注入项目上下文；架构师在会话工作区或用户提供的仓库路径中工作。
- **没有编码型预设**——默认架构师组合不包含 `run_code`、工作流、子代理与计划模式等编码导向工具。
- **代码改动仅限于结构维护**——人设允许结构改动并要求验证，但不提供专门的架构检查器或自动依赖规则执行；Agent 使用仓库既有的测试、构建与工具。
- **技能是静态包内容**——项目、自定义与用户技能根可以覆盖同名技能，但随包文件不会在运行时从远程市场更新。
- **Profile 仅用于 Web**——组合包假设存在 `dsh-base` 与 `dsh-web-app`，不是独立的 headless 或 SDK 组合。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
