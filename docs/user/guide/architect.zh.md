# 使用架构师 Profile

[English](architect.md) | 中文

`dsh architect` 启动与 `dsh web` 相同的 Web GUI，但只提供一个架构师 Agent 预设。Agent 负责架构设计与代码结构维护，不负责功能实现：它分析需求与现有代码库，设计模块划分、模块依赖关系与模块接口，编写架构描述文档，评审架构与代码结构，并让代码结构与已记录架构保持一致。代码改动仅限于保持模块边界与接口的结构维护。它拥有文件、检索、终端、网页搜索/抓取、技能、询问用户、待办、后台任务、交付与文档工具；编码型预设被禁用。

## 启动 Profile

```sh
dsh architect
```

模型与凭据配置使用与 Web Profile 相同的**设置 → 模型**页面。该 Profile 没有「设置 → 项目」页面，也不注入项目上下文；会话在会话工作区或用户提供的仓库路径中工作。

## 环境检查

开始架构任务前，预设会检查所需的环境资源；缺失或不可用时，会要求你提供：

1. **项目工作路径或会话工作区**——必须已配置、存在且可写。缺失或不可用时，请先在任务开始前提供该路径。
2. **Git 仓库路径与工作主分支**——仓库 URL 或本地路径必须可访问，工作主分支必须存在。缺失或不明确时请提供。
3. **项目下的输出路径**——确认项目工作路径后，Agent 可以自行创建固定架构目录布局中缺失的目录。

## 架构目录规范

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

## 架构交付物

架构描述文档在系统上下文之外，必须包含模块划分、模块依赖关系与模块接口：

| 交付物 | 规定路径 | 核心内容 |
|---|---|---|
| 架构描述 | `docs/architecture/<slug>.md` | 概述与上下文、目标、约束、质量属性、模块划分（职责、边界、归属与公开接口面）、模块依赖关系（允许与禁止的依赖方向、分层、循环、依赖图）、模块接口（公开操作、输入输出数据、事件、错误、兼容性规则）、运行时与部署视图、数据视图、横切关注点、决策、风险与未决问题 |
| 模块目录 | `docs/architecture/<slug>-modules.md` | 模块 id、名称、职责、边界（拥有与不拥有的内容）、关键数据或状态、公开接口面、依赖、负责人、变更触发条件 |
| 依赖分析 | `docs/architecture/<slug>-dependencies.md` | 基于证据的依赖边、循环、分层与方向违规、扇入与扇出、依赖规则与 Mermaid 依赖图 |
| 接口规范 | `docs/architecture/<slug>-interfaces.md` | 归属模块、消费方、操作、输入输出数据类型、事件、错误模型、生命周期与兼容性或版本规则 |
| 架构评审 | `docs/architecture/<slug>-review.md` | 评审依据、按严重度排列并附证据与建议的发现、优点与未决问题 |
| 一致性报告 | `docs/architecture/<slug>-conformance.md` | 期望与实际模块、依赖边与接口对比；一致性矩阵；带证据的违规；修复选项 |
| 架构决策记录 | `docs/architecture/adr/<nnnn>-<slug>.md` | 上下文、决策、考虑过的选项、后果、状态与引用 |

主架构描述文档必须包含模块划分、模块依赖关系与模块接口；随附文档承载详细目录、分析与签名，并由主文档链接。

## 维护代码结构

架构师负责保持代码结构与已记录架构一致。它会检查实际仓库布局与依赖，应用最小的行为保持结构改动（例如移动、拆分或合并模块以及调整依赖方向），在同一改动中更新架构文档，并用相关测试、类型检查、lint 与构建进行验证。它不实现产品功能，也不把功能改动混入结构改动；如果代码与已记录架构不一致，它会说明哪一方为准，或在修改任一方之前询问用户。

## 架构交付流程

对于交付物与结构改动，架构师预设遵循统一的 Git 流程：

1. 在项目工作路径中，如果配置的 Git 仓库尚不存在则先克隆；如果已存在则拉取并把工作主分支更新到远端最新状态。流程不会丢弃未提交的工作或覆盖本地改动。
2. 基于更新后的主线创建专用的架构分支，例如 `architecture/<slug>`，并在该分支上工作。
3. 按需创建固定架构目录布局中的缺失目录，只把输出保存到架构交付物中规定的路径。
4. 从模块边界、依赖规则、接口兼容性与约束等角度 review 输出与结构改动；修复问题并在需要时等待用户 review，通过后只提交架构交付物与结构改动。
5. 将架构分支合并回更新后的主线。
6. 将更新后的主线推送到配置的远端。流程禁止强制推送、提交无关文件或功能文件，也不会跳过失败的 review、检查、合并或推送；遇到阻塞会明确报告。

## 使用随包技能

架构师预设内置八项技能：`architecture-design`、`module-decomposition`、`dependency-analysis`、`interface-design`、`architecture-review`、`adr-writing`、`code-structure-maintenance` 与 `architecture-conformance`。任务匹配技能描述时，Agent 会通过 `skill` 工具加载；也可以直接输入斜杠命令，例如 `/architecture-design` 或 `/dependency-analysis`。

典型产出保存在会话工作目录下：

- 架构描述：`docs/architecture/<slug>.md`
- 模块目录：`docs/architecture/<slug>-modules.md`
- 依赖分析：`docs/architecture/<slug>-dependencies.md`
- 接口规范：`docs/architecture/<slug>-interfaces.md`
- 架构评审：`docs/architecture/<slug>-review.md`
- 一致性报告：`docs/architecture/<slug>-conformance.md`
- 架构决策记录：`docs/architecture/adr/<nnnn>-<slug>.md`

Agent 会对最终文档调用 `present`；交付卡片与正文中的文件提及可在右侧边栏文档预览中打开。

## 继续使用

- [配置模型](./providers.zh.md)
- [使用 Web UI](./index.zh.md)
- [技能文件系统参考](../../../packages/skill/skill-filesystem/README.zh.md)
- [架构师组合包参考](../../../packages/bundle/architect/README.zh.md)
