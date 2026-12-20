---
description: "按 Profile 保存的项目设置，渲染为持久模型上下文并尽力登记工作区，供产品经理、开发者与测试工程师 Profile 的用户与维护者阅读。"
kind: "package-reference"
---

# @deepseek-ai/dsh-project-context

[English](README.md) | 中文

## 概述

`@deepseek-ai/dsh-project-context` 拥有 `product-manager`、`develop` 与 `tester` Profile 使用的 `project-context` 设置条目。它的可热更新字段保存项目名称、简介、本地路径以及有界的项目资源列表。插件在每次提示词组装时把这些值渲染为必需且不做插值的运行时上下文，并在配置了绝对路径时尽力把该目录登记为工作区。设置修改通过设置服务实时生效，由[项目设置页](../../client/ui-settings-project/README.zh.md)编辑该命名空间。它不注册工具，也不暴露服务。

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

在需要让会话接收项目上下文配置的 Profile 中挂载此插件。[`product-manager`](../../bundle/product-manager/README.zh.md)、[`develop`](../../bundle/develop/README.zh.md) 与 [`tester`](../../bundle/tester/README.zh.md) 组合包以 `project-context` 行挂载它；其他组合也可以直接挂载：

```yaml
- name: '@deepseek-ai/dsh-project-context'
```

| 字段 | 默认值 | 含义 |
|---|---|---|
| `projectName` | 未设置 | 项目显示名称；插件新建工作区时也用作工作区标题 |
| `projectSummary` | 未设置 | 产品、目标用户与目标的简短说明 |
| `projectPath` | 未设置 | 宿主上的绝对目录路径；空值表示清除 |
| `resources` | `[]` | 有序资源列表，最多 50 条，每条含 `kind`、`name`、`location` 和可选 `note` |

资源 `kind` 取 `repository`、`document`、`design`、`tracker`、`analytics`、`feedback`、`communication`、`research` 或 `other`。名称与位置必须包含非空白文本，长度上限分别为 120 与 500；备注上限 500；`projectName` 上限 120，`projectSummary` 上限 2000。非空 `projectPath` 必须匹配 POSIX、盘符或 UNC 绝对路径模式；空字符串表示清除。渲染上下文与资源字段时会去除首尾空白。所有字段均为可热更新字段，可通过设置服务编辑而无需重新挂载插件。

### 模型上下文

插件注册一个名为 `project-context:project` 的必需运行时上下文，位于 `PROJECT_CONTEXT` 顺序，并关闭插值。所有字段为空时不产生内容。配置后文本为：

```text
Project context for this session (configured in Project settings):
Project: <projectName>
Summary: <projectSummary>
Project path: <projectPath>
Resources:
- <Kind label>: <name> — <location> (<note>)
Relative resource locations resolve from the project path (or the session working directory when no project path is configured).
Use these user-configured locations when relevant. Do not claim to have accessed a resource you could not reach with the available tools.
```

缺失的标量字段行和资源区会被省略；相对路径说明仅在存在资源时出现。值按字面插入，因此花括号或 URL 字符不会导致提示词变量插值失败。

### 工作区登记

当组合中包含 `workspaceRegistry` 时，插件等待该服务可用；在 `projectPath` 非空时调用 `workspaceRegistry.create(path, projectName?)`，并在每次修改 `projectPath` 或 `projectName` 的 `loader/volatile-update` 后再次调用。注册表对已存在的工作区忽略 `projectName`，因此修改显示名称永远不会重命名用户手动改过的工作区。路径缺失、不是目录或存储失败只记录警告，不会使插件加载或设置写入失败。修改或清空 `projectPath` 从不删除或归档工作区；仍配置的路径会在下次插件启动或项目设置更新时重新确保存在。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

插件在每次提示词组装与每次工作区登记时读取各 `Volatile` 引用。工作区登记在 promise 尾部串行执行，插件销毁后跳过后续工作；effect 清理器会等待该尾部结束。仅在可选注入 `settings` 服务时调用 `settings.configure({ auto: false }, ctx.fiber)`，因此自定义项目设置页是该条目唯一的生成界面。

### 源码映射

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | 配置 schema、上下文渲染、工作区登记与设置页策略 |
| [`locale/`](locale) | 插件元数据翻译 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [产品经理组合包](../../bundle/product-manager/README.zh.md)——挂载本行的产品经理 Profile 层。
- [开发者组合包](../../bundle/develop/README.zh.md)——挂载本行的开发者 Profile 层。
- [测试工程师组合包](../../bundle/tester/README.zh.md)——挂载本行的测试工程师 Profile 层。
- [项目设置页](../../client/ui-settings-project/README.zh.md)——编辑 `project-context` 命名空间的浏览器表单。
- [设置子系统](../../../docs/subsystems/settings.zh.md)——可热更新字段与带版本号的编辑。
- [工作目录](../../session/working-directory/README.zh.md)——会话工作目录与配置的项目路径之间的关系。
- [生成的配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-project-context)——全部配置字段与 JSDoc。

-----

<a id="model-experience"></a>
## 模型体验

### 项目上下文

#### 模型看到什么

一个名为 `project-context:project` 的必需运行时上下文，以关闭插值的方式追加到持久运行时上下文快照。未配置任何项目设置时不渲染内容。

##### 已配置的项目上下文

```markdown
Project context for this session (configured in Project settings):
Project: <projectName>
Summary: <projectSummary>
Project path: <projectPath>
Resources:
- <Kind label>: <name> — <location> (<note>)
Relative resource locations resolve from the project path (or the session working directory when no project path is configured).
Use these user-configured locations when relevant. Do not claim to have accessed a resource you could not reach with the available tools.
```

#### Token 影响

未配置时为零 token。配置后为一段与简介和资源行数成正比的运行时上下文；每个标量字段一行，每条资源一行。它是快照，因此修改设置会在压缩后追加新快照，而不是改写已有历史。

#### KV Cache 影响

不修改系统提示词；上下文作为前缀之后的运行时上下文快照进入历史，编辑不会重写已缓存系统前缀。后续快照在会话末尾追加新内容。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **每个 Profile 一个项目**——该条目只保存一份项目配置；多个项目需要多个 Profile 或修改设置。
- **不保存密钥**——资源只含名称、位置与备注；私有系统的凭据仍放在连接器、MCP 配置或凭据存储中。
- **工作区登记为尽力而为**——路径缺失、不是目录或注册表错误只记录日志，不会让启动失败，插件也不会创建项目目录或启动会话。
- **不同步标题**——修改 `projectName` 不会改变已存在工作区的标题；如需修改请在 Workspace UI 中重命名。
- **不会抓取链接**——模型只收到配置的位置；只有在拥有相应工具时才能打开它们。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
