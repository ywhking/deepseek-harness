# Use the Web UI

English | [中文](index.zh.md)

Start the Web UI through the [root README](../../../README.md#run); the command prints its URL. This guide begins after that server is running. The `dsh` process uses its invoking directory as the default filesystem location, but a fresh Web UI has no selected workspace until you add one.

## Configure a model

Open **Settings → Models**, enter a [DeepSeek API key](https://platform.deepseek.com/), and save it. The model route becomes usable immediately without restarting the server.

The [model configuration guide](./providers.md) covers other providers and custom OpenAI-compatible endpoints.

## Choose a workspace

Click **Choose workspace**, add the project directory where you started `dsh`, and select it. The session composer remains unavailable until a workspace is selected.

A workspace groups sessions in the sidebar. Adding a folder that is already the main folder of a workspace opens that workspace. Deleting a workspace keeps its folders and its sessions.

## Edit a workspace's folders

A workspace has one or more folders on the computer that runs `dsh`. The first folder is the main folder, where a new session starts; in the workspace-write permission mode the agent may also change files in the other folders.

To change a workspace's name or folders, choose **Edit workspace…** in the workspace's sidebar menu, or the **Edit workspace** button on the first row of the session panel's Environment section, which names the workspace. Add or remove folders, or choose **Set as main folder**; a workspace keeps at least one folder. **Save** changes no session at once: every session of the workspace, existing ones included, takes the new folders when its next turn starts, as the line under the folder list says. When a save is refused, for example because a folder you added no longer exists, the dialog stays open and states the reason. A folder that is missing on that computer, or is not a folder, shows an **Unavailable** tag in place of its path, both in this dialog and in the Environment section. It cannot become the main folder; remove it, or put the folder back.

Below the workspace, the Environment section shows the session's main folder: the folder the session was created in. When the workspace has other folders, the row shows how many, as **+2**; click the row to list them, and click it again to hide them. When one of those folders is unavailable, the count turns yellow and the list opens by itself until you close it. The file tree, `@` file references, and the Git panel show the working folder only.

## Run a task

Start a session and send:

> Summarize this repository and identify its main packages.

The agent can read and edit workspace files, run commands, delegate work, and maintain a plan. The Web UI asks before operations that require approval under the active permission policy.

## Run multiple instances

Every profile launch runs in its own instance: `dsh web` uses the instance name `web` and its Harness home `$DSH_HOME/instances/web`. To run two instances of the same profile side by side, give each a distinct instance name and port:

```sh
dsh web --instance alpha --port 3081
dsh web --instance beta --port 3082
```

Each instance keeps its own Harness home at `$DSH_HOME/instances/<name>`, including its own profiles, plugins, credentials, sessions, settings, logs, and cache. Omitting `--instance`, or passing it without a name, uses the profile name as the instance name. Two Web instances cannot share a port; the default port is 3080 unless `--port` changes it.

## Continue

- [Configure models](./providers.md)
- [Import DeepSeek chats](./deepseek-chat-import.md)
- [Use computer use](./computer-use.md)
- [Use the Product Manager profile](./product-manager.md)
- [Use the Architect profile](./architect.md)
- [Use the Develop profile](./develop.md)
- [Use the Tester profile](./tester.md)
- [Send messages between Sessions](../session-control.md)
- [Use the Python SDK](./python-sdk.md)
- [Publish the Web UI behind a reverse proxy](./public-deployments.md)
- [Uninstall DSH Desktop](./desktop-uninstall-cleanup.md)
- [Use other CLI modes](../../../apps/cli/README.md)
- [Develop a plugin](../develop/basic/index.md)
