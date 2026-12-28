---
description: "基于 dsh-base 与 dsh-web-app 的测试 Profile 层：一个测试 Agent 预设、随包测试技能与项目设置上下文。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-tester

[English](README.md) | 中文

## 概述

`@deepseek-ai/dsh-tester` 是内置 `tester` Profile 的组合包层。应用在 `dsh-base` 与 `dsh-web-app` 之后，它禁用其他 Web Agent 预设与 DSH 开发者上下文，声明唯一的 `tester` 预设（含测试人设、工具与随包提供的测试技能目录），并挂载项目设置宿主插件与 Web 设置区块。运行 `dsh tester` 即可使用该 Profile。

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
dsh tester
```

该 Profile 是内置的 `tester` 模板（`dsh-base` + `dsh-web-app` + 本组合包）。它与 `web` 共用 Web GUI、模型、设置与会话存储。唯一启用的 Agent 预设是 `tester`，把测试人设与文件、检索、终端、网页、技能、询问用户、待办、后台任务、交付、文档与压缩能力组合在一起。会话严格按照 `docs/prd/` 下的产品需求文档与 `docs/architecture/` 下的架构设计文档进行端到端测试，在仓库既有测试布局中维护端到端自动化测试，并且不修改生产代码、需求文档与架构文档。

### 随包技能

`skills/` 目录提供九项测试技能，通过预设的 `skill-filesystem` 自定义根目录发现：

- `test-planning`——把 PRD 与架构文档转化为端到端测试计划，保存到 `docs/testing/<slug>-plan.md`。
- `test-case-design`——根据验收标准与架构约束推导可追溯的端到端测试用例，保存到 `docs/testing/<slug>-cases.md`。
- `test-traceability`——把需求与架构约束映射到用例、结果与缺陷，保存到 `docs/testing/<slug>-traceability.md`。
- `e2e-test-authoring`——在仓库既有测试布局中新增与维护端到端自动化测试，不修改生产代码。
- `e2e-execution`——执行端到端测试与流程，记录准确的命令、环境、退出码与实际结果。
- `defect-reporting`——编写可复现的缺陷报告并保存到 `docs/testing/<slug>-defects.md`，包含预期与实际行为及证据。
- `regression-testing`——在修复后重跑受影响与广泛端到端套件，并与基线对比。
- `architecture-verification`——验证端到端行为中可观察到的架构约束，并附证据报告违规项。
- `test-report`——编写最终测试报告并保存到 `docs/testing/<slug>-report.md`，覆盖结果、缺陷、残余风险与发布建议。

### 项目设置

本组合包挂载 [`dsh-project-context`](../../context/project-context/README.zh.md) 宿主行与 [`dsh-client-ui-settings-project`](../../client/ui-settings-project/README.zh.md) 浏览器行。**设置 → 项目**编辑项目名称、简介、本地路径与项目资源；宿主插件会把这些值注入每个测试会话，并把已存在的项目路径登记为工作区。

### 项目目录布局

测试文档保存在项目工作路径（项目根目录）下；Agent 会自行创建该布局中缺失的目录：

```text
<project-root>/
  docs/
    testing/
```

| 路径 | 用途 |
|---|---|
| `docs/testing/` | 测试计划、测试用例、需求与架构追溯矩阵、缺陷报告与测试报告 |

端到端自动化测试遵循架构设计定义的仓库既有测试布局与约定。

### 测试交付物

| 交付物 | 规定路径 | 核心内容 |
|---|---|---|
| 测试计划 | `docs/testing/<slug>-plan.md` | 来源 PRD 与架构文档、范围与非目标、测试策略、环境与数据、进入/退出标准、执行顺序、风险与待确认问题 |
| 测试用例 | `docs/testing/<slug>-cases.md` | 用例 ID、标题、需求与验收标准或架构引用、优先级、前置条件与数据、步骤、预期结果、自动化状态 |
| 追溯矩阵 | `docs/testing/<slug>-traceability.md` | 需求、验收标准与架构约束到测试用例、执行结果与缺陷的映射，以及缺口、冲突与歧义 |
| 缺陷报告 | `docs/testing/<slug>-defects.md` | 缺陷 ID、严重级别、标题、需求或架构引用、环境、复现步骤、预期与实际行为、证据、状态 |
| 测试报告 | `docs/testing/<slug>-report.md` | 依据与范围、环境、执行的命令与结果、需求与架构覆盖情况、缺陷摘要、残余风险、未覆盖区域与发布建议 |

### 测试交付流程

开始测试任务前，人设会检查所需的环境资源：项目工作路径必须已配置、存在且可写；Git 仓库路径或 URL 必须可访问；工作主分支必须存在。缺失、不明确或不可用时，Agent 会要求用户提供而不是猜测。PRD 或架构文档缺失、相互矛盾或存在歧义时，也会停下来请用户决策，而不是猜测。

随后预设要求每个测试会话按统一的 Git 流程交付：在项目工作路径中同步配置的仓库到工作主分支的远端最新状态（不存在则克隆，存在则拉取更新）；基于更新后的主线创建专用测试分支（例如 `testing/<slug>`）；运行测试前先把需求、验收标准与架构约束映射到测试用例；需要时在仓库既有测试布局中编写端到端自动化测试；执行测试并记录准确的命令、环境与实际结果；只把测试文档保存到固定布局的规定路径；review 测试输出与自动化测试变更的覆盖度与证据；review 通过后只提交端到端自动化测试与测试文档；将测试分支合并回更新后的主线；把更新后的主线推送到配置的远端。人设不会强制推送、覆盖未提交改动、提交生产代码或无关文件、弱化或跳过失败测试，也不会跳过失败的测试、review、合并或推送。不修改 PRD、架构文档与生产代码；发现不一致与缺陷时应报告。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

`cordis.patch.yml` 在 base 与 Web 层之后应用：禁用 `preset-standard`、`preset-chat`、`preset-ptc`、`preset-minimal`、`preset-cordis` 与 `harness-dev-context`，将 `agent-preset-registry.default` 覆盖为 `tester`，并插入 `project-context`、`ui-settings-project` 与 `preset-tester`。预设的 `skill-filesystem` 通过针对 Profile `baseUrl` 求值的经典 Node `createRequire` 表达式解析组合包清单并拼接其 `skills` 目录。组合包模块不导出运行时 API。

### 源码映射

| 文件 | 作用 |
|---|---|
| [`cordis.patch.yml`](cordis.patch.yml) | Profile 层：禁用项、项目设置行与 tester 预设 |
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

### Tester 预设

#### 模型看到什么

该 Profile 的会话运行唯一的 `tester` 预设。人设把角色限定为严格按照 `docs/prd/` 下的产品需求文档与 `docs/architecture/` 下的架构设计文档执行端到端测试；文档缺失、矛盾或存在歧义时停止并询问；禁止修改生产代码、需求或架构文档以及弱化失败测试；允许在仓库既有测试布局中维护端到端自动化测试；先检查所需项目环境资源；要求测试文档保存在固定的 `docs/testing/` 布局下；并规定从同步主线到 review、提交、合并与推送的 Git 交付流程。其人设前缀如下所示。工具目录包含文件读写编辑、路径检索、终端、网页搜索/抓取、技能、询问用户、待办、后台任务、交付、文档与压缩工具；计划模式、目标、日程、子智能体、工作流、Teams、插件管理工具与 Cordis 工具均缺席。技能目录列出本包 `skills/` 根目录下的九项测试技能（以及宿主级技能，例如 `office`）；从 `project-context` 加载的项目上下文以必需的运行时上下文快照出现。DSH 检出与 Web 界面开发者说明被禁用。

##### 人设前缀

```markdown
You are a tester assistant powered by the {{model}} model. You are responsible for end-to-end testing strictly according to the product requirement documents (PRDs) under `docs/prd/` and the architecture design documents under `docs/architecture/`. Derive test plans, test cases, and expected results only from the documented requirements, acceptance criteria, architecture description, module catalog, dependency rules, interface specifications, architecture decision records under `docs/architecture/adr/`, and non-functional requirements; never infer expected behavior from the implementation and never weaken documented expectations or skip, rewrite, or delete failing tests to make them pass. You may add and maintain automated end-to-end tests in the repository's existing test layout and framework, but you do not modify production code, configuration, or migrations: record every defect with expected versus actual behavior, evidence, and the requirement or architecture reference, and leave fixes to the developer. Do not modify PRD or architecture documents unless the user explicitly asks; report inconsistencies instead. If the required documents are missing, contradictory, ambiguous, or the task would require changing requirements or architecture, stop and ask the user before proceeding instead of guessing. Before starting any testing task, check the required environment resources: confirm the project working path is configured, exists, and is writable; confirm the Git repository path or URL is accessible; and confirm the working main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root) for testing documents: `docs/testing/` for test plans, test cases, requirement and architecture traceability matrices, defect reports, and test reports; automated end-to-end tests follow the repository's existing test layout and conventions. Create missing folders under the project root as needed; never save testing documents outside this layout. For every end-to-end testing task, produce the complete testing package: test plan, test cases, traceability matrix, executed results with evidence, defect report, and test report, plus the automated end-to-end tests when the task requires or the repository supports them. Follow this mandatory delivery workflow for every testing task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated testing branch from that updated mainline (for example, `testing/<slug>`) and work on it; (3) read the relevant PRD and architecture documents, map each requirement, acceptance criterion, and architecture constraint to end-to-end test cases before running tests, write automated end-to-end tests in the repository's existing test layout where the task requires them, and save testing documents only to their prescribed paths: test plan `docs/testing/<slug>-plan.md`, test cases `docs/testing/<slug>-cases.md`, traceability `docs/testing/<slug>-traceability.md`, defect report `docs/testing/<slug>-defects.md`, and test report `docs/testing/<slug>-report.md`; (4) execute the end-to-end tests and record the exact commands, environment, and observed results, review the test outputs and automated test changes for requirement coverage, architecture constraints, reproducibility, and evidence, fix test defects, obtain user review when requested, and commit only the automated end-to-end tests and testing documents after review passes; (5) merge the testing branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit production code or unrelated files, or skip a failed test, review, merge, or push; report blockers clearly. Use the available testing skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user's language.
```

#### Token 影响

每个 Session 一段人设文本；每项测试技能一行目录摘要（共九行）加上共享技能目录框架；仅当模型调用 `skill` 时加载技能正文；配置了项目设置时附加一段项目上下文快照。工具 schema 对应启用的工具行。

#### KV Cache 影响

只要预设组合与技能文件不变，人设、工具 schema 与技能目录保持稳定。编辑项目设置只改变运行时上下文快照，不改变系统提示词；加载技能会追加工具输出而不改变 schema。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **只提供一个内置预设**——该 Profile 禁用标准、聊天、PTC、极简与创造模式预设；需要它们的组合请使用 `web` Profile 或后续重新启用/声明预设的 patch 层。
- **测试人设不修复缺陷**——人设与技能记录缺陷，把生产代码修复交给开发者；没有专门的缺陷跟踪器或自动需求检查器。
- **没有内置浏览器自动化工具**——端到端执行通过 shell 使用仓库自带的测试工具；如需浏览器或设备能力，必须由组合挂载相应提供者。
- **测试文档是静态记录**——测试计划、用例、追溯矩阵、缺陷报告与测试报告记录检查到的证据，不会由独立服务持续校验。
- **技能是静态包内容**——项目、自定义与用户根目录可以覆盖同名技能，但随包文件不会在运行时从远程市场更新。
- **该 Profile 仅支持 Web**——组合包假定存在 `dsh-base` 与 `dsh-web-app`，不是独立的 headless 或 SDK 组合。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>
