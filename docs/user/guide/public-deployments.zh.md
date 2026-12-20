# 在反向代理之后发布 Web UI

[English](public-deployments.md) | 中文

`dsh --profile web` 在 loopback 端口上提供 GUI，因此其他机器上的浏览器无法访问它，进程也无从得知你实际使用的地址。它前面的反向代理拥有这条外部链路——公开主机名、TLS，以及转发到监听器之前剥离的路径前缀——`--public-url` 则告诉 DSH 浏览器使用的是哪个地址：

```sh
dsh --profile web --public-url https://app.example/ui/ --trusted-host app.example
```

## `--public-url` 公告什么

`--public-url` 接受可带挂载前缀的 `http://` 或 `https://` 根，并把它归一化为以 `/` 结尾。它提供打印与打开的启动 URL、`DSH_WEB_URL`，以及 agent 运行时上下文中的 Web GUI URL。webserver 继续提供 origin-root 路由，且从不了解挂载。`publicUrl` 配置字段发布同样的公告。

## 代理必须做什么

- **保留浏览器可见的 `Host`。** 栅栏把收到的 `Host` 与被接受的 authority 比对，因此代理应原样转发，而不要改写成监听器的地址。
- **剥离挂载前缀。** 监听器应答的是 origin-root 路由，因此对 `/ui/api/...` 的请求必须以 `/api/...` 抵达。
- **转发升级请求。** 页面发出的每个请求与 WebSocket 升级都必须连同其 `Upgrade` 与 `Connection` 头抵达监听器；代理对外提供 HTTPS 时，TLS 在其外部链路上终止。
- **改写 cookie 作用域。** 以明文 HTTP 提供服务的后端签发不带 `Secure` 的 host-only `Path=/` cookie；代理再把 `Path` 改写为挂载（`/ui/`），并仅在其 HTTPS 链路上添加 `Secure`。监听器自身提供 TLS 时 cookie 已带 `Secure`，代理只需改写 `Path`。
- **重定向裸挂载。** `/ui/` 是唯一入口：只有它把启动 token 换成会话 cookie；已持有该 cookie 的浏览器可由它或 `/ui/index.html` 取得文档，因为所提供的文档以自身目录解析 URL。对 `/ui` 的请求必须以 `/ui/` 抵达，而被剥离路径的后端无法重建该外部路径。

## 信任浏览器使用的 authority

栅栏接受 loopback、监听器自身的绑定地址，以及每个由 `--trusted-host` 点名的 authority。浏览器若以其他任何 authority 访问部署，无论代理多么正确，每个 API 调用都会得到 403，因此请用 `--trusted-host` 点名浏览器可见的 authority；用 `--public-url` 公告它只是展示，并不等于接纳。不带端口的条目匹配任意端口，适合每次绑定不同端口的隧道。栅栏只放行请求；打印 URL 中的启动 token 与签名会话 cookie 才完成认证。无论 TLS 在哪里终止都不改变这一切：证书只是向浏览器标识服务器，而不是向服务器标识浏览器。

无论是公告 URL 还是栅栏都不保护监听端口本身，因此请把端口限制在可信代理或网络内。

## 保护外部链路

可以在代理处、监听器本身或两者上终止 TLS；`--public-url` 仍只是公告。面向浏览器的 `http://` 根会明文暴露启动 token。`https://` 代理根保护浏览器到代理这一段；代理与监听器之间是否加密取决于监听器的 TLS 配置。

要在监听器上终止 TLS，请传入 `--tls-cert` 与 `--tls-key`，两者各是相对进程工作目录解析的路径：证书文件包含完整证书链，密钥文件为不带口令的 PEM 私钥。DSH 从不获取、续期或监视证书，且载体只读取一次文件，因此更换文件后需重新加载监听器或重启进程；文件缺失或无效时启动失败，绝不回退到 HTTP。浏览器使用自己的信任库与名称校验，因此证书必须覆盖你所访问的 hostname 或 IP。默认端口仍为 3080。原生 TLS 不需要代理，但代理部署与 `--public-url` 仍分别受支持。TLS 监听器会给会话 cookie 加上 `Secure`；公开部署的浏览器侧链路应保持 HTTPS，才能让浏览器回传这些 cookie。

打印的 URL 携带进程凭据，只应与预期用户分享。

[Web 应用参考](../../../packages/bundle/web-app/README.zh.md#public-deployments)说明 `--public-url`、`--trusted-host` 与 `--tls-cert`/`--tls-key` 命令行选项。在 Web profile 中，`publicUrl` 配置在 `web-runtime` 行，`trustedHosts` 配置在 [Connection 行](../../../packages/client/connection/README.zh.md)，`tls` 配置在 [webserver 行](../../../docs/subsystems/web-server.zh.md#config)。

## 从容器运行 Web GUI

仓库中的 `Dockerfile` 把同一个应用构建成镜像。其默认命令在本容器自身的非 loopback 地址上启动 `dsh web --no-open`，因为监听器拒绝通配地址；Docker 发布的端口与 Kubernetes Pod 网络都能抵达该地址：

```sh
docker build --tag dsh .
docker run --detach --publish 3080:3080 --volume dsh-home:/home/node/.dsh dsh
```

构建过程会安装工作区并编译全部产物，因此需要访问 npm registry 的网络，并读取检出的 Git commit 以标记客户端构建。镜像缓慢或被拦截时，用 `--build-arg APT_MIRROR=<host>` 或 `--build-arg NPM_REGISTRY=<url>` 替换；默认值分别沿用基础镜像的 apt 源与生成 `pnpm-lock.yaml` 的 registry。

镜像在 `web`、`product-manager`、`architect`、`develop` 与 `tester` 这五个 Web profile 中均预置两个固定版本的社区插件：`superpowers-dsh`（默认 `0.5.0`，可用 `--build-arg DSH_SUPERPOWERS_VERSION=<版本>` 覆盖）与 `@lijian-ui/dsh-im-gateway`（默认 `0.3.5`，可用 `--build-arg DSH_IM_GATEWAY_VERSION=<版本>` 覆盖）。当对应实例尚不存在时，入口脚本会把种子实例 home 复制到 `DSH_HOME/instances/<profile>`，因此新挂载的 home 首次启动即在这五个 profile 中都包含两个插件，预置种子的容器无需在运行时安装；已存在的实例不会被改动。基于 Web 模板新建的自定义 profile 会使用启动器的自动插件安装。`@lijian-ui/dsh-im-gateway` 是 DSH peer 范围覆盖 0.2.x 的社区分支，它为 Web GUI 增加 IM 通道设置页。

带 token 的启动 URL 从容器日志读取。镜像名之后的参数会替换默认命令并转发给 `dsh`；Web 调用未指定 `--host` 时会额外补上容器自身地址与 `--no-open`，因此其余监听参数照常传入即可：

```sh
docker run --detach --publish 3080:3080 dsh web --public-url https://app.example/ --trusted-host app.example
docker run --rm dsh --profile headless "summarize this checkout"
```

`DSH_HOME` 下按 `instances/<profile>` 为每个 profile 保存一个实例 home，其中包含各自的 profile、已安装插件、Session 与日志；`DSH_WORKSPACE` 是 agent 的工作目录；`DSH_PORT` 是 Web 监听端口（默认 `3080`），显式的 `--port` 参数优先。前两者是容器内路径，因此可以把宿主机目录挂载到它们上面，而不改变镜像的其他部分：

```sh
docker run --detach --publish 3080:3080 \
  --env DSH_HOME=/dsh --volume "$HOME/dsh-home:/dsh" \
  --env DSH_WORKSPACE=/work --volume "$HOME/projects:/work" \
  dsh web
```

镜像以非特权 `node` 用户（uid 1000）运行；目录缺失或该用户不可写时，入口脚本会给出可操作的错误。若 Linux 宿主用户不是这个 uid，传入 `--user "$(id -u):$(id -g)"`，并把两个目录绑定为该用户所有。容器的工作目录不等同于 Web UI 的 Session workspace：UI 注册的是 Workspace 实体，其首次使用目录为 `<Documents>/deepseek-harness/default-workspace`。打包部署把宿主机工作区挂载到容器 home，因此文件夹选择器从宿主机目录内开始；首次使用时在其中选择或新建 Workspace 即可。

仓库中的 `compose.yaml` 从 `DSH_HOME_DIR`、`DSH_WORKSPACE_DIR` 读取宿主目录，从 `DSH_CONTAINER_HOME`、`DSH_CONTAINER_WORKSPACE` 读取容器内路径：

```sh
DSH_HOME_DIR=$HOME/dsh-home DSH_WORKSPACE_DIR=$HOME/projects DSH_PORT=3081 docker compose up --detach --build
```

`DSH_IMAGE` 选择服务构建或运行的镜像标签（默认 `dsh:local`）。compose 文件监听并发布同一个 `DSH_PORT`；用 `docker run` 时，发布端口与容器端口可以独立选择。请不要把 `DSH_*` 变量写进仓库自己的 `.env`：dsh 会把该文件当作启动环境读取，并拒绝其中的启动类变量。

### 打包部署

仓库根目录的 `build.sh` 构建镜像（标签为 `dsh:<构建日期>`，例如 `dsh:2026.12.06`；`DSH_IMAGE` 可覆盖该标签），保存为带校验和的 gzip 归档，并在 `dist/` 下组装可传输的部署包：

```sh
./build.sh
scp -r dist user@host:/tmp/dsh-bundle
```

在目标机器上，`install.sh <路径>` 校验并加载归档，然后把 compose 文件、Caddyfile 与控制脚本复制到该目录。`config.sh` 以交互方式写入 `.env`（镜像、浏览器使用的公开地址、代理端口、home、工作区均有默认值）；`start.sh` 启动 dsh 与其 Caddy 反向代理并打印公告 URL；`stop.sh` 停止两者并保留数据目录：

```sh
cd /tmp/dsh-bundle
sudo ./install.sh /opt/dsh
cd /opt/dsh
sudo ./config.sh
sudo ./start.sh
sudo ./stop.sh
```

部署包把 `DSH_HOME_DIR` 绑定到 `/dsh`、`DSH_WORKSPACE_DIR` 绑定到 `/home/node`；这两个容器路径是固定的，`.env` 里只出现宿主目录，Web UI 的文件夹选择器从宿主机工作区目录内开始。只有代理发布端口，dsh 通过 `--trusted-host` 接受你配置的公开地址。`Caddyfile` 注释说明了把 `:8080` 换成域名并发布 80/443 以启用自动 HTTPS 的做法。生成的 `dist/README.md` 重复了这些步骤，上文的代理要求对该部署同样成立。

workspace-write 沙箱通过内置的静态 Landlock 启动器运行命令。宿主内核不支持 Landlock、或容器运行时拦截了 Landlock 系统调用时，约束不可用：沙箱以 `SANDBOX_UNAVAILABLE` 失败关闭，而不是在无约束的情况下运行命令。
