---
kind: upgrade-guide
description: "dsh profile 启动现在默认使用位于 $DSH_HOME/instances/<profile>、以 profile 命名的实例。"
---
# CLI profile 启动默认使用以 profile 命名的实例

[English](guide.md) | 中文

## 变更

此前 `dsh <profile>` 与 `dsh --profile <profile>` 直接使用 base Harness home：profile 位于 `$DSH_HOME/profiles/<profile>`，凭据位于 `$DSH_HOME/.credentials.yaml`，会话位于 `$DSH_HOME/sessions`，共享 agents 根目录默认为 `~/.agents`。现在每次 profile 启动都在一个实例中运行；省略 `--instance`，或只写 `--instance` 而不给名称时，使用 profile 名称作为实例名称。启动器把进程的 `DSH_HOME` 指向 `$DSH_HOME/instances/<profile>`，并把 profile、插件、会话、存储、附件、凭据、设置、日志与缓存保留在其中；除非显式设置该变量，否则 `DSH_AGENTS_HOME` 默认为该实例的 `agents/` 目录。此变更影响 `dsh` profile 以及通过 dsh CLI 启动的 SDK。Desktop 应用保留其专用的 `$DSH_HOME/profiles/desktop` 与 base home 数据，且 base home 数据不会自动迁移。

## 迁移

1. 停止正在运行的 DSH 进程。对于除 `desktop` 之外的每个 profile，创建 `$DSH_HOME/instances/<profile>/profiles`，并把 `$DSH_HOME/profiles/<profile>` 移动到 `$DSH_HOME/instances/<profile>/profiles/<profile>`。
2. 将该 profile 需要保留的 home 数据移动到 `$DSH_HOME/instances/<profile>/`：`.credentials.yaml`、`.env`、`cordis.patch.yml`、`AGENTS.md`、`skills/`、`sessions/`、`storages/`、`attachments/` 与 `llm-deepseek/`。多个 profile 需要同一份数据时，请分别复制到每个实例；系统不会自动合并文件。
3. 如果你使用 `~/.agents` 保存用户全局指令或 skill，请将其复制到 `$DSH_HOME/instances/<profile>/agents`，或导出 `DSH_AGENTS_HOME=~/.agents` 显式共享该根目录。
4. 启动你的 profile（例如 `dsh web`），确认其 profile、会话、凭据与设置出现在 `$DSH_HOME/instances/web/` 下。
