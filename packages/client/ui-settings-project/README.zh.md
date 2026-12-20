---
description: "dsh Web 客户端的项目设置区块：基于 project-context 命名空间编辑项目名称、简介、本地路径与产品资源列表。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-project

[English](README.md) | 中文

## 概述

使用本浏览器插件在 dsh Web 客户端的设置面板中添加**项目**区块。它编辑 `project-context` Profile 设置，由 [`dsh-project-context`](../../context/project-context/README.zh.md) 宿主插件把项目名称、简介、本地绝对路径与产品资源列表渲染到模型上下文中。表单暂存编辑、校验路径与资源行、以一次带版本号的变更保存，并在组合的目录选择器支持时提供选择目录操作。只有在宿主提供 `project-context` 命名空间时，该区块才出现。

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

在 Web Profile 中把本插件行挂载在宿主 `project-context` 行旁边；[`product-manager`](../../bundle/product-manager/README.zh.md)、[`develop`](../../bundle/develop/README.zh.md) 与 [`tester`](../../bundle/tester/README.zh.md) 组合包会为内置产品经理、开发者与测试工程师 Profile 完成这一挂载。打开**设置 → 项目**即可编辑项目配置。

页面提供：

- **项目名称**与**项目简介**输入框，供模型上下文使用。
- **项目路径**：可手动输入；当组合的目录选择器报告原生能力时，还会显示**选择目录**按钮调用 `remote.directoryPicker.pick()`。取消选择器会保持草稿不变；选择器失败时显示行内提示。只有应用内浏览能力的部署会隐藏该按钮并保留手动输入。
- 字段长度与 50 条资源上限会显示为行内错误，输入框带有对应的 `maxLength` 属性，达到上限时禁用**添加资源**。
- **项目资源**：可重复添加的行，包含资源类型选择器（代码仓库、产品文档、设计稿、需求看板、数据看板、用户反馈、沟通协作、调研资料、其他）、名称、地址、备注与移除操作；**添加资源**会追加一行。
- **保存**把全部暂存修改以第一次编辑时读到的版本号围栏写成一次变更；**放弃更改**恢复宿主值。非法路径或空白资源名称/地址会阻止保存并显示行内提示。

页面遵循共享的设置区块布局与设计 token，控件均有对应标签，操作支持键盘访问。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

宿主半侧是空的 `apply` 行，用于让浏览器半侧被送出。浏览器插件注入 `slots`、`locale`、`remote`、`remote.directoryPicker` 与 `configForms`，注册 `settings.project` 字典，为共享 `project-context` 配置表单创建一个 `ProjectSettingsController`，并通过 `ctx.configForms.whileServed(['project-context'], ...)` 把 `ProjectSection` 条目（`id: 'project'`，order 15）注册到 `settings.section` 清单。控制器维护草稿，按去空白后的值计算路径 op，对资源做结构比较，并在每次保存时调用一次 `scope.mutate(ops, editRevision)`。

### 源码映射

| 文件 | 职责 |
|---|---|
| [`src/client/project-settings-controller.ts`](src/client/project-settings-controller.ts) | 暂存项目设置模型、校验、选择器处理与原子保存 |
| [`src/client/ProjectSection.tsx`](src/client/ProjectSection.tsx) | 项目设置区块组合与可访问控件 |
| [`src/client/index.ts`](src/client/index.ts) | 浏览器插件注册与导出 |
| [`src/client/locales.ts`](src/client/locales.ts) | 语言字典 |
| [`src/index.ts`](src/index.ts) | 空的宿主半侧 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [project-context](../../context/project-context/README.zh.md)——拥有该命名空间并渲染模型上下文的宿主插件。
- [产品经理组合包](../../bundle/product-manager/README.zh.md)——挂载本页面的内置产品经理 Profile。
- [开发者组合包](../../bundle/develop/README.zh.md)——挂载本页面的内置开发者 Profile。
- [测试工程师组合包](../../bundle/tester/README.zh.md)——挂载本页面的内置测试工程师 Profile。
- [ui-settings](../ui-settings/README.zh.md)——共享配置表单与命名空间服务监听。
- [ui-settings-general](../ui-settings-general/README.zh.md)——设置面板外壳与分区导航。
- [ui-primitives](../ui-primitives/README.zh.md)——页面使用的共享控件。

-----

<a id="model-experience"></a>
## 模型体验

无，因为本包是浏览器侧设置界面，不注册任何模型表面。

#### KV Cache 影响

无；本包既不组装也不发送模型提供方请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **每个 Profile 一个项目**——页面编辑单份 `project-context` 配置，不管理多个项目记录。
- **目录选择需要原生选择器**——当组合的选择器报告浏览或未知能力时会隐藏**选择目录**操作；这些部署请手动输入项目路径。
- **没有密钥字段**——资源地址与备注是普通设置值；凭据仍位于连接器、MCP 服务器或凭据存储中。
- **不自动同步标题**——修改项目名称不会重命名已有工作区。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
