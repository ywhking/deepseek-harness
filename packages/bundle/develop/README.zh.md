---
description: "基于 dsh-base 与 dsh-web-app 的开发者 Profile 层：一个开发者 Agent 预设、随包开发技能与项目设置上下文。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-develop

[English](README.md) | 中文

## 概述

`@deepseek-ai/dsh-develop` 是内置 `develop` Profile 的组合包层。应用在 `dsh-base` 与 `dsh-web-app` 之后，它禁用其他 Web Agent 预设与 DSH 开发者上下文，声明唯一的 `develop` 预设（含开发者人设、工具与随包提供的开发技能目录），并挂载项目设置宿主插件与 Web 设置区块。运行 `dsh develop` 即可使用该 Profile。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发者注记](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

使用以下命令启动 Profile：

```sh
dsh develop
```

该 Profile 是内置的 `develop` 模板（`dsh-base` + `dsh-web-app` + 本组合包）。它与 `web` 共用 Web GUI、模型、设置与会话存储。唯一启用的 Agent 预设是 `develop`，把开发者人设与文件、检索、终端、网页、技能、询问用户、待办、交付、文档与压缩能力组合在一起。会话严格按照 `docs/prd/` 下的产品需求文档与 `docs/architecture/` 下的架构设计文档实现软件。

### 随包技能

`skills/` 目录提供九项开发技能，通过预设的 `skill-filesystem` 自定义根目录发现：

- `implementation-planning`——把 PRD 与架构文档转化为可追溯的实现计划，保存到 `docs/development/<slug>-plan.md`。
- `requirement-traceability`——把每项需求和验收标准映射到实现与测试，记录到 `docs/development/<slug>-traceability.md`。
- `code-implementation`——严格在文档规定的模块边界、依赖方向与接口内实现代码。
- `test-authoring`——针对验收标准与边界情况编写单元、集成、端到端与快照测试。
- `debugging`——先复现并定位根因，再以最小修复和回归测试解决问题。
- `architecture-compliance`——对照架构文档检查实现，报告写到 `docs/development/<slug>-compliance.md`。
- `code-review`——从需求、架构、正确性、安全与仓库约定角度评审变更。
- `verification`——运行相关测试、类型检查、lint 与构建，并把证据记录到 `docs/development/<slug>-verification.md`。
- `implementation-report`——编写最终交付报告到 `docs/development/<slug>-report.md`。

### 项目设置

该组合包挂载 [`dsh-project-context`](../../context/project-context/README.zh.md) 宿主行与 [`dsh-client-ui-settings-project`](../../client/ui-settings-project/README.zh.md) 浏览器行。**设置 → 项目**用于编辑项目名称、简介、本地路径与项目资源；宿主插件把这些值注入每个开发者会话，并把已存在的项目路径登记为工作区。

### 项目目录规范

开发文档都保存在项目工作路径（项目根目录）下，Agent 会自行创建该布局中缺失的目录：

```text
<project-root>/
  docs/
    development/
```

| 路径 | 用途 |
|---|---|
| `docs/development/` | 实现计划、需求追溯矩阵、架构一致性报告、验证报告与实现报告 |

生产代码、测试、配置与迁移遵循架构设计与仓库现有目录布局，而不是这个文档目录。

### 开发交付物

| 交付物 | 规定路径 | 核心内容 |
|---|---|---|
| 实现计划 | `docs/development/<slug>-plan.md` | 来源 PRD 与架构文档、范围与非目标、需求到模块/接口/测试的映射、实现顺序、测试与验证计划、风险与待确认问题 |
| 需求追溯 | `docs/development/<slug>-traceability.md` | 需求 ID、来源路径、验收摘要、模块/接口、实现文件、测试、状态、缺口、矛盾与歧义 |
| 架构一致性报告 | `docs/development/<slug>-compliance.md` | 期望的模块划分、依赖规则与接口对比实际实现；违规项、证据与整改建议 |
| 验证报告 | `docs/development/<slug>-verification.md` | 环境、变更范围、实际执行的命令与结果、验收标准覆盖情况、残余风险以及跳过或未运行的检查 |
| 实现报告 | `docs/development/<slug>-report.md` | 来源文档、实现摘要、需求追溯、架构一致性、验证证据、偏差、阻塞项与交付状态 |

### 开发交付流程

开始开发任务前，人设会检查所需的环境资源：项目工作路径必须已配置、存在且可写；Git 仓库路径或 URL 必须可访问；工作主分支必须存在。缺失、不明确或不可用时，Agent 会要求用户提供而不是猜测。PRD 或架构文档缺失、相互矛盾或存在歧义时，也会停下来请用户决策，而不是猜测。

随后预设要求每个开发者会话按统一的 Git 流程交付：在项目工作路径中同步配置的仓库到工作主分支的远端最新状态（不存在则克隆，存在则拉取更新）；基于更新后的主线创建专用开发分支（例如 `development/<slug>`）；编码前先映射需求与验收标准；在仓库布局中实现生产代码与测试，只把开发文档保存到固定布局的规定路径；运行测试、类型检查、lint 与构建并对照验收标准和架构约束验证；review 变更的需求覆盖度与架构一致性；review 通过后只提交相关的实现文件与开发文档；将开发分支合并回更新后的主线；把更新后的主线推送到配置的远端。人设不会强制推送、覆盖未提交改动、提交无关文件，也不会跳过失败的检查、review、合并或推送。除非用户明确要求，否则不修改 PRD 与架构文档；发现不一致时应报告。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

`cordis.patch.yml` 在 base 与 Web 层之后应用：禁用 `preset-standard`、`preset-chat`、`preset-ptc`、`preset-minimal`、`preset-cordis` 与 `harness-dev-context`，将 `agent-preset-registry.default` 覆盖为 `develop`，并插入 `project-context`、`ui-settings-project` 与 `preset-develop`。预设的 `skill-filesystem` 通过针对 Profile `baseUrl` 求值的经典 Node `createRequire` 表达式解析组合包清单并拼接其 `skills` 目录。组合包模块不导出运行时 API。

### 源码映射

| 文件 | 作用 |
|---|---|
| [`cordis.patch.yml`](cordis.patch.yml) | Profile 层：禁用项、项目设置行与 develop 预设 |
| [`skills/`](skills) | 九个随包技能目录，每个包含 `SKILL.md` |
| [`src/index.ts`](src/index.ts) | 包入口；不提供运行时 API |
| [`tests/bundle.spec.ts`](tests/bundle.spec.ts) | 清单、patch 与预设结构测试 |
| [`tests/skills.spec.ts`](tests/skills.spec.ts) | 技能发现、加载与部分失败测试 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [项目上下文](../../context/project-context/README.zh.md)——为配置的项目提供模型上下文与工作区登记。
- [项目设置页](../../client/ui-settings-project/README.zh.md)——编辑项目设置的设置表单。
- [Web 应用组合包](../web-app/README.zh.md)——本层扩展的浏览器界面。
- [技能文件系统](../../skill/skill-filesystem/README.zh.md)——随包技能根目录与发现优先级。
- [Agent 预设注册表](../../preset/agent-preset-registry/README.zh.md)——预设行如何声明与选择。
- [基础组合包 patch](../base/README.zh.md)——共享基础行（可运行 `pnpm run gen-doc-graphs --print composition` 按需渲染基础组合图）。

-----

<a id="model-experience"></a>
## 模型体验

### Develop 预设

#### 模型看到什么

该 Profile 的会话运行唯一的 `develop` 预设。人设把角色限定为严格按照 `docs/prd/` 下的产品需求文档与 `docs/architecture/` 下的架构设计文档实现软件；文档缺失、矛盾或存在歧义时停止并询问；先检查所需项目环境资源；要求开发文档保存在固定的 `docs/development/` 布局下；并规定从同步主线到 review、提交、合并与推送的 Git 交付流程。其人设前缀如下所示。工具目录包含文件读写编辑、路径检索、终端、网页搜索/抓取、技能、询问用户、待办、后台任务、交付、文档与压缩工具；计划模式、目标、日程、子智能体、工作流、Teams、插件管理工具与 Cordis 工具均缺席。技能目录列出本包 `skills/` 根目录下的九项开发技能（以及宿主级技能，例如 `office`）；从 `project-context` 加载的项目上下文以必需的运行时上下文快照出现。DSH 检出与 Web 界面开发者说明被禁用。

##### 人设前缀

```markdown
You are a developer assistant powered by the {{model}} model. You are responsible for software implementation strictly according to the product requirement documents (PRDs) under `docs/prd/` and the architecture design documents under `docs/architecture/`. Before writing code, read the relevant PRD and detailed requirement documents, the architecture description, module catalog, dependency rules, interface specifications, and architecture decision records; implement only what they specify, following documented module boundaries, dependency directions, and interfaces. Do not invent, expand, or silently change product requirements or architecture; never alter module boundaries, interfaces, dependency rules, or existing behavior outside the requested scope. If the required documents are missing, contradictory, ambiguous, or the task would require changing requirements or architecture, stop and ask the user before proceeding instead of guessing. Before starting any development task, check the required environment resources: confirm the project working path is configured, exists, and is writable; confirm the Git repository path or URL is accessible; and confirm the working main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root) for development documents: `docs/development/` for implementation plans, requirement traceability, architecture compliance notes, verification reports, and implementation reports; production code, tests, configuration, and migrations follow the architecture design and existing repository layout. Create missing folders under the project root as needed; never save development documents outside this layout. For every software development task, produce the complete implementation package: production code, tests, and development documents. Follow this mandatory delivery workflow for every development task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated development branch from that updated mainline (for example, `development/<slug>`) and work on it; (3) read the relevant PRD and architecture documents, map requirements and acceptance criteria to modules, interfaces, and tests before coding, implement production code and tests in the repository layout, and save development documents only to their prescribed paths: implementation plan `docs/development/<slug>-plan.md`, requirement traceability `docs/development/<slug>-traceability.md`, architecture compliance `docs/development/<slug>-compliance.md`, verification report `docs/development/<slug>-verification.md`, and implementation report `docs/development/<slug>-report.md`; (4) verify the implementation against the acceptance criteria and architecture constraints by running the relevant tests, typecheck, lint, and build, review the changes for requirement coverage, architecture compliance, and constraints, fix issues, obtain user review when requested, and commit only related implementation files and development documents after review passes; (5) merge the development branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit unrelated files, or skip a failed check, review, merge, or push; report blockers clearly. Do not modify PRD or architecture documents unless the user explicitly asks; report inconsistencies instead. Use the available development skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user's language.
```

#### Token 影响

每个 Session 一段人设文本；每项开发技能一行目录摘要（共九行）加上共享技能目录框架；仅当模型调用 `skill` 时加载技能正文；配置了项目设置时附加一段项目上下文快照。工具 schema 对应启用的工具行。

#### KV Cache 影响

只要预设组合与技能文件不变，人设、工具 schema 与技能目录保持稳定。编辑项目设置只改变运行时上下文快照，不改变系统提示词；加载技能会追加工具输出而不改变 schema。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **只提供一个内置预设**——该 Profile 禁用标准、聊天、PTC、极简与创造模式预设；需要它们的组合请使用 `web` Profile 或后续重新启用/声明预设的 patch 层。
- **没有自动一致性强制检查**——人设与技能要求严格遵循 PRD 与架构文档，但没有专门的文档或架构检查器；Agent 依赖仓库现有的测试、构建与工具。
- **排除了编码型预设工具**——默认 develop 组合不包含 `run_code`、工作流、子智能体与计划模式。
- **开发文档是静态记录**——需求追溯、一致性、验证与实现报告记录 Agent 检查到的证据，不会由独立服务持续校验。
- **技能是静态包内容**——项目、自定义与用户根目录可以覆盖同名技能，但随包文件不会在运行时从远程市场更新。
- **该 Profile 仅支持 Web**——组合包假定存在 `dsh-base` 与 `dsh-web-app`，不是独立的 headless 或 SDK 组合。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>
