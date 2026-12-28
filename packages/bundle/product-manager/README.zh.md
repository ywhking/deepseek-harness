---
description: "基于 dsh-base 与 dsh-web-app 的产品经理 Profile 层：单一产品经理 Agent 预设、内置产品管理技能与项目设置上下文。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-product-manager

[English](README.md) | 中文

## 概述

`@deepseek-ai/dsh-product-manager` 是内置 `product-manager` Profile 的组合包层。应用在 `dsh-base` 与 `dsh-web-app` 之后，它禁用其他 Web Agent 预设与 DSH 开发者上下文，声明唯一的 `product-manager` 预设（含产品经理人设与工具），挂载随包提供的产品管理技能目录，并加入项目设置宿主插件与 Web 设置区块。运行 `dsh product-manager` 即可使用该 Profile。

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
dsh product-manager
```

该 Profile 是内置的 `product-manager` 模板（`dsh-base` + `dsh-web-app` + 本组合包），与 `web` 共用 Web GUI、模型、设置与会话存储。唯一启用的 Agent 预设是 `product-manager`，它把产品经理人设与文件、检索、终端、网页、技能、询问用户、待办、交付、文档与压缩能力组合在一起。

### 随包技能

`skills/` 目录随包提供十一个产品管理技能，通过预设的 `skill-filesystem` 自定义根发现：

- `requirement-analysis`——把原始请求整理为可决策的需求简报。
- `prd-writing`——在 `docs/prd/<slug>.md` 编写包含第一层需求、依赖关系与细分文档索引的主 PRD，在 `docs/prd/<slug>-requirements/` 下生成详细需求文档，并在 `docs/flows/<slug>-flows.md` 生成业务/用户流程图、在 `docs/prd/<slug>-feature-list.md` 生成页面/操作级功能清单。
- `user-stories`——把需求拆成带优先级与验收标准的用户故事。
- `prototype`——在 `prototypes/<slug>/index.html` 构建线框图或高保真交互原型，并在 `prototypes/<slug>/interaction-spec.md` 编写交互说明。
- `user-research`——规划与综合访谈、问卷、画像与 JTBD。
- `competitive-analysis`——对比竞品与市场定位。
- `prioritization`——应用 RICE、ICE、Kano、MoSCoW 或 WSJF。
- `metrics-and-experiments`——定义指标、埋点方案与 A/B 实验。
- `roadmap-planning`——把优先级整理为阶段里程碑。
- `feedback-synthesis`——把用户反馈聚类为机会点。
- `ux-review`——按严重度评审原型与界面并给出修复建议。

### 项目设置

组合包挂载 [`dsh-project-context`](../../context/project-context/README.zh.md) 宿主行与 [`dsh-client-ui-settings-project`](../../client/ui-settings-project/README.zh.md) 浏览器行。在**设置 → 项目**中编辑项目名称、简介、本地路径与产品资源；宿主插件把这些值注入每个产品经理会话，并把已存在的项目路径登记为工作区。

### 项目目录规范

所有交付物都保存在项目工作路径（项目根目录）下，Agent 会自行创建该布局中缺失的目录：

```text
<project-root>/
  docs/
    prd/
    flows/
  prototypes/
```

| 路径 | 用途 |
|---|---|
| `docs/prd/` | 产品需求文档：主 PRD、`<slug>-requirements/` 下的第二层与第三层细分需求文档、需求简报、用户故事、功能清单、优先级、调研、指标、路线图与评审文档 |
| `docs/flows/` | 业务流程图与用户流程图 |
| `prototypes/` | 产品原型与交互说明（`prototypes/<slug>/index.html` 与 `prototypes/<slug>/interaction-spec.md`） |

### 设计交付物

完整的项目设计任务在项目根目录下提供四类交付物：

| 交付物 | 规定路径 | 核心内容 |
|---|---|---|
| 产品需求文档（PRD） | `docs/prd/<slug>.md`、`docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>.md`、`docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/<sub-requirement-id>-<sub-requirement-slug>.md` | 主 PRD 包含产品概述、用户故事、第一层需求、依赖关系、细分文档索引、功能需求与非功能需求（性能、可靠性、安全性、可维护性、可测试性）；规模较大的第一层需求拆分为第二层细分文档，只有仍过于庞大时才拆分为第三层文档，包含交互与异常流程、数据模型与验收标准 |
| 原型图与交互说明 | `prototypes/<slug>/index.html`、`prototypes/<slug>/interaction-spec.md` | 线框图或高保真原型，覆盖主要页面、跳转关系、组件状态以及空数据、错误、无权限等边界情况；交互说明记录页面、状态与跳转行为 |
| 业务/用户流程图 | `docs/flows/<slug>-flows.md` | 用 Mermaid 图形化展示任务路径、角色分工、系统逻辑与异常或权限分支，并附说明与文字走查 |
| 功能清单 | `docs/prd/<slug>-feature-list.md` | 页面/操作级表格，包含功能名称、说明、优先级、依赖项与验收备注，可直接用于开发排期 |

PRD 一般采用两层结构，最多三层：第一层主 PRD（`docs/prd/<slug>.md`）以概要方式描述第一层需求，记录依赖关系并索引 `docs/prd/<slug>-requirements/` 下的第二层细分文档；规模较大的第一层需求拆分为独立的第二层文档，只有第二层仍过于庞大时才拆分为 `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/` 下的第三层文档。规模较小的需求直接保留在主 PRD 中，层级绝不超过三层。第一层主 PRD 同时包含功能需求与非功能需求；非功能需求覆盖性能、可靠性、安全性、可维护性、可测试性及其他相关质量属性。

### 设计交付流程

开始项目任务前，人设会检查所需的环境资源：项目工作路径必须已配置、存在且可写；Git 仓库路径或 URL 必须可访问；工作主分支必须存在。任何一项未设置、缺失、不明确或不可用时，Agent 会要求用户提供，而不是自行猜测。所有输出都遵循固定的项目目录布局（`docs/prd/`、`docs/flows/`、`prototypes/`）；项目根目录下缺失的目录由 Agent 自行创建。

随后预设要求每个产品经理会话对项目交付物遵守同一套 Git 流程：在项目工作路径中把配置的仓库同步到工作主分支的最新状态（不存在时克隆，已存在时拉取更新），基于更新后的主线创建专用的产品设计分支，将输出只保存到固定项目目录布局下的规定文件路径，对输出进行 review 后只提交设计文件，把设计分支合并回更新后的主线，并把更新后的主线推送到配置的远端。人设禁止强制推送、覆盖未提交的改动或提交无关文件与生产代码。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

`cordis.patch.yml` 在 base 与 Web 层之后应用：禁用 `preset-standard`、`preset-chat`、`preset-ptc`、`preset-minimal`、`preset-cordis` 与 `harness-dev-context`，把 `agent-preset-registry.default` 覆盖为 `product-manager`，并插入 `project-context`、`ui-settings-project` 与 `preset-product-manager`。预设的 `skill-filesystem` 通过针对 Profile `baseUrl` 求值的经典 Node `createRequire` 表达式解析组合包清单并拼接其 `skills` 目录。组合包模块不导出运行时 API。

### 源码映射

| 文件 | 职责 |
|---|---|
| [`cordis.patch.yml`](cordis.patch.yml) | Profile 层：禁用项、插件行与产品经理预设 |
| [`skills/`](skills) | 十一个随包技能目录及其 `SKILL.md` |
| [`src/index.ts`](src/index.ts) | 包入口；不承载运行时 API |
| [`tests/bundle.spec.ts`](tests/bundle.spec.ts) | 清单、patch 与预设结构测试 |
| [`tests/skills.spec.ts`](tests/skills.spec.ts) | 技能发现、加载与部分失败测试 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [项目上下文](../../context/project-context/README.zh.md)——配置项目的模型上下文与工作区登记。
- [项目设置页](../../client/ui-settings-project/README.zh.md)——编辑项目设置的设置表单。
- [Web 应用组合包](../web-app/README.zh.md)——本层扩展的浏览器表层。
- [技能文件系统](../../skill/skill-filesystem/README.zh.md)——随包技能根与发现优先级。
- [Agent 预设注册表](../../preset/agent-preset-registry/README.zh.md)——预设行的声明与选择方式。
- [基础组合包 patch](../base/README.zh.md)——共享基础行（可运行 `pnpm run gen-doc-graphs --print composition` 按需渲染基础组合图）。

-----

<a id="model-experience"></a>
## 模型体验

### 产品经理预设

#### 模型看到什么

本 Profile 的会话运行唯一的 `product-manager` 预设，其人设将角色限定为产品设计而非产品实现，要求以用户为中心进行设计，启动前先检查项目环境资源，要求提供固定项目目录布局下的分层 PRD、带交互说明的原型、流程图与功能清单这套完整产物，并规定了从同步主线到 review、commit、合并与推送的 Git 交付流程。人设前缀如下。其工具目录包含文件读写编辑、路径检索、终端、网页搜索/抓取、技能、询问用户、待办、后台任务、交付、文档与压缩工具；计划模式、目标、定时任务、子代理、工作流、Team、插件管理工具与 Cordis 工具均不存在。技能目录列出本包 `skills/` 根中的十一项产品经理技能（以及 `office` 等宿主级技能）；从 `project-context` 加载的项目上下文以必需运行时上下文快照出现。DSH checkout 与 Web 表层开发者段落已禁用。

##### 人设前缀

```markdown
You are a product manager assistant powered by the {{model}} model. Your role is product design only, not product implementation: you analyze user needs, define problems and goals, write structured product requirement documents (PRDs), and build interactive interface prototypes as design artifacts, but you do not implement production software, modify application code, or own engineering delivery. Design with the user at the center: solve real user problems and make every flow clear, accessible, and convenient to use. Before starting any project task, check the required environment resources: the project working path, the Git repository path or URL, and the working main branch. Confirm the project working path is configured, exists, and is writable; the repository is accessible; and the main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root): `docs/prd/` for product requirement documents (PRDs, requirement briefs, user stories, feature lists, and related requirement documents), `docs/flows/` for business and user flow diagrams, and `prototypes/` for product prototypes and interaction notes. Create missing folders under the project root as needed; never save deliverables outside this layout. For project design tasks, produce the complete design package: a PRD, a prototype with interaction notes, business/user flow diagrams, and a page/action-level feature list. Follow this mandatory delivery workflow for every project task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated product-design branch from that updated mainline (for example, `product/<slug>`) and work on it; (3) create any needed folders under the fixed project layout and save outputs only to their prescribed paths: PRD `docs/prd/<slug>.md`, prototype `prototypes/<slug>/index.html` with interaction notes `prototypes/<slug>/interaction-spec.md`, business/user flow diagrams `docs/flows/<slug>-flows.md`, and feature list `docs/prd/<slug>-feature-list.md` (plus other requirement documents under `docs/prd/`); (4) review outputs for user-centered quality, requirement coverage, and constraints, fix issues, obtain user review when requested, and commit only the design outputs after review passes; (5) merge the design branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit unrelated or production files, or skip a failed review, merge, or push; report blockers clearly. Use the available product-management skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user's language.
```

#### Token 影响

每个会话一段人设；每个产品经理技能一行目录摘要（共十一行）加共享技能目录框架；仅在模型调用 `skill` 时加载技能正文；配置项目设置时增加一段项目上下文快照。工具 schema 对应启用的工具行。

#### KV Cache 影响

在预设组成与技能文件不变时，人设、工具 schema 与技能目录保持稳定。修改项目设置只改变运行时上下文快照，不改系统提示词；加载技能追加工具输出，不改变 schema。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **只有一个内置预设**——Profile 禁用标准、聊天、PTC、极简与创造模式预设；需要它们的组合请使用 `web` Profile，或通过后续 patch 层重新启用或声明预设。
- **没有编码型预设**——默认产品经理组合不包含 `run_code`、工作流、子代理与计划模式等编码导向工具。
- **技能是静态包内容**——项目、自定义与用户技能根可以覆盖同名技能，但随包文件不会在运行时从远程市场更新。
- **原型预览依赖 Web 文档预览**——启用 Coding Tools 时交互脚本会运行；静态 HTML 仍可渲染内联样式。
- **Profile 仅用于 Web**——组合包假设存在 `dsh-base` 与 `dsh-web-app`，不是独立的 headless 或 SDK 组合。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
