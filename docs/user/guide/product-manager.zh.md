# 使用产品经理 Profile

[English](product-manager.md) | 中文

`dsh product-manager` 启动与 `dsh web` 相同的 Web GUI，但只提供一个产品经理 Agent 预设。Agent 仅负责产品设计，不负责产品实现：以用户为中心分析需求，解决用户真实问题，编写产品需求文档（PRD），并生成让流程清晰易用的可交互界面原型。它拥有文件、检索、终端、网页搜索/抓取、技能、询问用户、待办、后台任务、交付与文档工具；编码型预设被禁用。

## 启动 Profile

```sh
dsh product-manager
```

模型与凭据配置使用与 Web Profile 相同的**设置 → 模型**页面。该 Profile 只保存一份项目配置，由其中所有会话共享；需要另一套项目配置时请使用其他 Profile。

## 配置项目

打开**设置 → 项目**：

- **项目名称**会出现在模型上下文中，并在依据项目路径新建工作区时用作工作区标题。
- **项目简介**向助手提供简短的产品、用户与目标背景。
- **项目路径**是宿主上的绝对目录。部署组合了原生目录选择器时，**选择目录**按钮会打开它；只提供应用内浏览的部署会隐藏该按钮，请手动输入路径。已存在的目录会加入工作区，便于会话在该目录中运行；资源中的相对路径以该路径为基准。
- **项目资源**包含资源类型（代码仓库、产品文档、设计稿、需求看板、数据看板、用户反馈、沟通协作、调研资料或其他）、名称、地址与可选备注，最多添加 50 条；长度与数量上限会在页面内校验。
- **保存**应用暂存的修改；**放弃更改**恢复宿主值。非法路径或空白资源名称/地址会阻止保存并显示行内提示。

项目设置保存在当前 Profile 的设置文档中，无需重启即可作用于已有与后续会话。修改或清空项目路径不会删除工作区。资源条目只包含链接、路径与备注；私有系统的凭据仍放在连接器、MCP 配置或凭据存储中。

## 环境检查

开始项目任务前，预设会检查所需的环境资源；缺失或不可用时，会要求你提供：

1. **项目工作路径**——必须已配置、存在且可写。缺失或不可用时，请先在任务开始前提供该路径。
2. **Git 仓库路径与工作主分支**——仓库 URL 或本地路径必须可访问，工作主分支必须存在。缺失或不明确时请提供。
3. **项目下的输出路径**——确认项目工作路径后，Agent 可以自行创建固定项目目录布局中缺失的目录。

## 项目目录规范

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

## 设计交付物

完整的项目设计任务在项目根目录下提供四类交付物：

| 交付物 | 规定路径 | 核心内容 |
|---|---|---|
| 产品需求文档（PRD） | `docs/prd/<slug>.md`、`docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>.md`、`docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/<sub-requirement-id>-<sub-requirement-slug>.md` | 主 PRD 包含产品概述、用户故事、第一层需求、依赖关系、细分文档索引、功能需求与非功能需求（性能、可靠性、安全性、可维护性、可测试性）；规模较大的第一层需求拆分为第二层细分文档，只有仍过于庞大时才拆分为第三层文档，包含交互与异常流程、数据模型与验收标准 |
| 原型图与交互说明 | `prototypes/<slug>/index.html`、`prototypes/<slug>/interaction-spec.md` | 线框图或高保真原型，覆盖主要页面、跳转关系、组件状态以及空数据、错误、无权限等边界情况；交互说明记录页面、状态与跳转行为 |
| 业务/用户流程图 | `docs/flows/<slug>-flows.md` | 用 Mermaid 图形化展示任务路径、角色分工、系统逻辑与异常或权限分支，并附说明与文字走查 |
| 功能清单 | `docs/prd/<slug>-feature-list.md` | 页面/操作级表格，包含功能名称、说明、优先级、依赖项与验收备注，可直接用于开发排期 |

PRD 一般采用两层结构，最多三层：第一层主 PRD（`docs/prd/<slug>.md`）以概要方式描述第一层需求，记录依赖关系并索引 `docs/prd/<slug>-requirements/` 下的第二层细分文档；规模较大的第一层需求拆分为独立的第二层文档，只有第二层仍过于庞大时才拆分为 `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/` 下的第三层文档。规模较小的需求直接保留在主 PRD 中，层级绝不超过三层。第一层主 PRD 同时包含功能需求与非功能需求；非功能需求覆盖性能、可靠性、安全性、可维护性、可测试性及其他相关质量属性。

## 设计交付流程

对于项目交付物，产品经理预设遵循统一的 Git 流程：

1. 在项目工作路径中，如果配置的 Git 仓库尚不存在则先克隆；如果已存在则拉取并把工作主分支更新到远端最新状态。流程不会丢弃未提交的工作或覆盖本地改动。
2. 基于更新后的主线创建专用的产品设计分支，例如 `product/<slug>`，并在该分支上工作。
3. 按需创建固定项目目录布局中的缺失目录，只把输出保存到设计交付物中规定的路径（其他需求文档保存在 `docs/prd/` 下）。
4. 从以用户为中心的质量、需求覆盖度与约束等角度 review 输出；修复问题并在需要时等待用户 review，通过后只提交设计产出。
5. 将设计分支合并回更新后的主线。
6. 将更新后的主线推送到配置的远端。流程禁止强制推送、提交无关文件或生产代码，也不会跳过失败的 review、合并或推送；遇到阻塞会明确报告。

## 使用随包技能

产品经理预设内置十一项技能：`requirement-analysis`、`prd-writing`、`user-stories`、`prototype`、`user-research`、`competitive-analysis`、`prioritization`、`metrics-and-experiments`、`roadmap-planning`、`feedback-synthesis` 与 `ux-review`。任务匹配技能描述时，Agent 会通过 `skill` 工具加载；也可以直接输入斜杠命令，例如 `/requirement-analysis` 或 `/prd-writing`。

典型产出保存在会话工作目录下：

- PRD：`docs/prd/<slug>.md`
- 细分需求文档：第二层 `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>.md`，以及仅在仍需要时拆分的第三层 `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/<sub-requirement-id>-<sub-requirement-slug>.md`
- 用户故事：`docs/prd/<slug>-stories.md`
- 交互原型与交互说明：`prototypes/<slug>/index.html` 与 `prototypes/<slug>/interaction-spec.md`，可在同目录使用经典 `styles.css` 与 `app.js`
- 流程图：`docs/flows/<slug>-flows.md`
- 功能清单：`docs/prd/<slug>-feature-list.md`
- 需求简报、调研、指标、路线图、优先级与评审文档：`docs/prd/` 下带对应后缀的文件

Agent 会对最终文件调用 `present`；交付卡片与正文中的文件提及可在右侧边栏文档预览中打开。启用 Coding Tools（默认开启）时，交互原型会在沙箱预览中运行；关闭 Coding Tools 后，静态 HTML 布局与内联样式仍可查看。原型不需要服务器、构建步骤或网络资源。

## 继续使用

- [配置模型](./providers.zh.md)
- [使用 Web UI](./index.zh.md)
- [技能文件系统参考](../../../packages/skill/skill-filesystem/README.zh.md)
- [产品经理组合包参考](../../../packages/bundle/product-manager/README.zh.md)
