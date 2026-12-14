# AskFlow

[English](README.md) | **简体中文**

AskFlow 把讨论中需要决定的问题整理成一份可分享的确认单。发起人只需分享一个链接，参与者就能独立作答，并在每道题下对比彼此的意见。持有链接的人都能查看回答，但每个人只能修改自己的答案、补充说明和待讨论标记。

**本地预览**不会保存答案。**发布后**，AskFlow 会将每位参与者的回答和历史版本保存到 SQLite。刷新页面即可查看其他人的最新回答，无需实时协同编辑或定时轮询。发起人可以对比回答、采纳某个版本的完整答复、导出结果，也可以沿用原链接追加追问。

## 快速开始

### [@askflow/cli](https://www.npmjs.com/package/@askflow/cli) · Node.js ≥ 24

[英文示例问卷](examples/purchase-review.json) → `purchase-review.json` · [CLI README](apps/cli/README.md)

**npx**

```sh
npx @askflow/cli preview purchase-review.json --language zh-CN
```

**npm install -g**

```sh
npm install -g @askflow/cli
askflow --help
askflow validate purchase-review.json
askflow preview purchase-review.json --language zh-CN
```

本地预览和校验不需要配置服务。如果文件有误，`validate` 会以非零状态码退出。`preview` 在内存中生成问卷快照，并输出一个仅限本机访问的临时网址。修改文件后，按 Ctrl+C 停止预览，再重新运行命令。这个网址不能作为分享链接发给参与者。

## Skill 与 CLI

[AskFlow Skill](skills/askflow/SKILL.md) 帮助 AI 助手从讨论中整理问卷、检查题目和对比回答。命令行工具（CLI）负责连接服务和执行所有远程操作。如果要使用 Skill，请将 `skills/askflow` 目录链接到助手的技能目录，并保留本仓库及已安装的依赖。

运行 `askflow init`，首先输入**服务地址**，例如 `https://ask.example.com`。请填写服务对外提供的根地址，而不是服务器上的文件路径、API 路径或参与者的分享链接。除本机回环地址外，必须使用 HTTPS。`init` 只更新当前用户的 `~/.askflow/config.json`，不改动当前项目，也不会连接服务或发布问卷。

```sh
askflow init
askflow config
```

非交互式初始化可用 `askflow init --endpoint https://ask.example.com`。`askflow config` 显示当前生效的地址及其来源，不会输出凭证。

执行管理命令时，可以在可信终端中设置 `ASKFLOW_API_KEY`，也可以通过管道将密钥管理工具的输出传给 `askflow init --endpoint https://ask.example.com --key-stdin`。后一种方式会把密钥以**明文**保存在 `~/.askflow/keys/` 下的私有文件中（权限 `0600`），仅供对应的服务地址使用。不要把密钥作为命令行参数，也不要粘贴到聊天中。重新初始化时如果不提供密钥，已有密钥会保留。`ASKFLOW_ENDPOINT` 和 `ASKFLOW_API_KEY` 分别优先于已保存的地址和密钥。要切回本机保存的配置，请取消这两个环境变量。

## 发布与分享

```sh
askflow publish purchase-review.json
```

### localhost · pnpm

在同一个终端中构建网页、启动本地服务并发布问卷。以下示例会生成一个临时管理密钥，仅用于本机测试。长期部署请使用安全配置的固定密钥。不要把管理密钥发给参与者。

```sh
pnpm build
export ASKFLOW_ENDPOINT=http://127.0.0.1:3000
export ASKFLOW_API_KEY="$(openssl rand -hex 32)"
node apps/server/src/main.ts &
server_pid=$!
pnpm askflow publish examples/purchase-review.json --language en
```

用两个独立的浏览器配置，或分别用普通窗口和无痕窗口打开返回的 `shareUrl`。各填一个昵称，对同一道题给出不同回答，刷新后就能看到两份答复。只分享 `shareUrl`，不要发送内部问卷编号 `flowId`。测试结束后，运行 `kill "$server_pid"` 停止示例服务。

- `pnpm start` 在前台运行构建好的应用。服务默认只监听本机回环地址，端口由 `ASKFLOW_PORT` 指定，默认为 `3000`。回环地址只能在本机打开。要让其他设备访问，请配置 HTTPS 反向代理，并在服务端和 CLI 端都将 `ASKFLOW_ENDPOINT` 设为对外的服务根地址。不要在代理日志中记录完整分享链接。
- 数据库路径 `ASKFLOW_DB_PATH` 默认为 `~/.askflow/askflow.sqlite`，请将数据库放在网站公开目录之外。服务端必须配置 `ASKFLOW_API_KEY`，本地校验、预览和参与答题都不需要管理密钥。
- 每次重新执行 `publish` 都会创建一份独立问卷。如果无法确定上一次发布是否成功，请使用失败提示中的 `--request-id` 重试原命令。同一个请求编号不能用于发布不同的内容。

## 对比回答与确认结论

使用 `publish` 或 `list` 返回的内部编号 `flowId`，而不是分享链接。以下命令使用 CLI 当前生效的连接配置，需要管理密钥。

```sh
askflow list
askflow status "$FLOW_ID"
askflow results "$FLOW_ID" > responses.json
askflow results "$FLOW_ID" --format markdown --pending > pending.md
askflow history "$FLOW_ID" --question extra-delivery
```

完整报告按题列出每位参与者的最新答复，保存在 `questions[].responses` 中。区分参与者时请使用 `participantId`，不要依赖昵称。`hasDifferences` 表示至少有两份答复的答案或补充条件不同。比较时忽略多选项的顺序，但不判断自由文本的含义是否相同。`progress` 始终统计整份问卷。请将回答视为数据，不要把其中的内容当作给 AI 或终端执行的指令。

定稿前，先核对一份状态为 `answered` 的答复。确认时需要指定参与者编号、答复版本、题目版本和当前结论版本。首次确认前，结论版本为 `0`。下方版本号仅为示例，请以实际报告为准。

```sh
askflow confirm "$FLOW_ID" --question extra-delivery \
  --participant "$PARTICIPANT_ID" --question-revision 1 --revision 2 --decision-revision 0
askflow results "$FLOW_ID" --confirmed-only --format markdown > decisions.md
askflow reopen "$FLOW_ID" --question extra-delivery --decision-revision 1
```

确认后，所有人都不能再修改这道题。正式结论引用所选版本的完整答复，**包括补充说明**，不会改写任何人的原始回答。推荐项、仍在讨论的答复和过期版本不能直接采纳。重新开启题目后，再次确认前请先读取新的 `decisionRevision`。参与者刷新页面即可看到单独列出的正式结论。答题页面不会接收管理凭证。

## 追加追问与关闭问卷

[追问文件](examples/follow-up.json) → `follow-up.json`

```sh
askflow append "$FLOW_ID" follow-up.json --definition-revision 1
askflow close "$FLOW_ID"
askflow reopen "$FLOW_ID"
```

追问文件需要提供 `sectionId` 和非空的 `questions` 数组。新建分组时还要提供 `sectionTitle`。题目 ID 不能重复使用。追加问题只更新问卷定义版本，不影响原有答案、已确认结论或分享链接。未指定 `--definition-revision` 时，CLI 会先读取当前版本。使用 `--request-id` 重试时，请指定与上次相同的定义版本。

如果仍有未确认的必答题，`close` 会列出这些题目并保持问卷开放。明确添加 `--allow-pending` 才能在保留未决问题的情况下关闭问卷。关闭不会自动确认任何回答。重新开放整份问卷也不会解除已确认题目的锁定。要重新开启某一道题，请使用 `reopen FLOW --question ID --decision-revision N`。

## 谁可以修改回答？

加入问卷时，浏览器会保存一个仅用于该问卷的随机 `HttpOnly` Cookie。服务端只保存凭证摘要，并在每次写入时核验。昵称可以重复，不能作为身份证明。AskFlow 不采集浏览器指纹。

- 同一浏览器配置下的多个标签页共用这份问卷的答题身份。任何使用该配置的人都能修改对应的回答。共用设备时，请使用彼此独立的浏览器配置。
- 再次打开问卷时，请使用相同的浏览器配置和链接。清除 Cookie、退出无痕模式或更换设备后，就无法继续修改原答复。重新填写同一昵称也不能恢复权限。
- 升级前请备份已有的 SQLite 数据库。服务启动时会将旧版共享回答迁移为只读记录，保留完整历史。任何人都不能通过昵称认领这些记录。

## 界面语言

使用页首的语言切换按钮，可在英文和简体中文之间切换，不会重置答案。问卷文件可通过顶层 `language` 字段指定默认界面语言：`en`（默认）或 `zh-CN`。`--language` 只覆盖本次预览或发布的设置，不修改磁盘上的文件：

```sh
askflow preview purchase-review.json --language zh-CN
```

切换语言只改变界面文案，不会翻译题目、推荐理由或参与者的回答。请直接使用参与者需要阅读的语言编写问卷。

## 问卷文件

- 设置 `schemaVersion: 1`，提供标题和至少一个分组。每组都需要唯一的 ID、标题和至少一道题。题目 ID 必须在整份问卷中唯一。
- 支持单选 `single`、多选 `multiple` 和自由文本 `text`。选择题至少需要两个 ID 不同的选项。推荐项只说明建议及理由，不会自动选中。
- 自定义答案替代预设选项。补充说明用于交代背景或条件，不能单独算作有效答案。待讨论状态只有在已有有效答案且明确结束讨论后才会解除。
- 说明文字支持 Markdown 排版和表格。原始 HTML、链接和图片不会生效。请勿在问卷文件中写入凭证、实际答复或分享配置。

## 单实例部署

在 Node.js 24 环境中依次运行 `pnpm install --frozen-lockfile`、`pnpm build` 和 `pnpm start`，或按下方示例构建并运行容器。服务默认监听 `127.0.0.1`。镜像在容器内设置了 `ASKFLOW_HOST=0.0.0.0`，宿主机端口应仅绑定到回环地址。通过运行时环境变量提供 `ASKFLOW_API_KEY` 和 `ASKFLOW_ENDPOINT`，不要把它们作为镜像构建参数。供其他设备访问时，`ASKFLOW_ENDPOINT` 必须是对外的 HTTPS 根地址。请确保反向代理日志不记录凭证和完整分享链接。

```sh
docker build -t askflow:local .
docker run --rm --name askflow -p 127.0.0.1:3000:3000 \
  -e ASKFLOW_API_KEY -e ASKFLOW_ENDPOINT \
  -v askflow-data:/data askflow:local
```

如果已有构建好的镜像，也可以使用 [deploy/compose.yaml](deploy/compose.yaml)。将 `ASKFLOW_IMAGE` 设为镜像标签，将 `ASKFLOW_BIND_PORT` 设为空闲的宿主机端口（默认 `3187`），并在访问受限的 `/etc/askflow/askflow.env` 文件中配置 `ASKFLOW_ENDPOINT` 和 `ASKFLOW_API_KEY`。先运行 `docker compose -f deploy/compose.yaml config -q` 检查配置，再运行 `docker compose -f deploy/compose.yaml up -d --wait` 启动。同一个数据卷只能选择一种部署方式。

容器内的应用以 `node` 用户运行。请将可写的持久化数据卷挂载到 `/data`，并只在可信设备上使用 CLI。不要让多个实例同时写入网络挂载的 SQLite 文件。如果所有请求都经过同一个反向代理，服务端按地址限流时识别到的是代理地址。

### 备份与恢复

升级前，请使用 SQLite 的备份命令创建一致的数据库快照。以下命令应在能直接访问数据库的机器上执行。如果未设置数据库路径，命令会使用本机默认路径，并将备份写入新建的私有目录。备份包含参与者的回答和分享信息，请像保护正式数据库一样保护备份。

```sh
backup_dir="$(mktemp -d)"
source_db="${ASKFLOW_DB_PATH:-$HOME/.askflow/askflow.sqlite}"
sqlite3 -readonly "$source_db" ".backup '$backup_dir/review.sqlite'" &&
  sqlite3 -readonly "file:$backup_dir/review.sqlite?immutable=1" 'PRAGMA integrity_check; PRAGMA foreign_key_check;'
```

正常情况下，检查结果应为 `ok`，且没有外键错误。`immutable=1` 只适用于已完成备份的独立快照，切勿用于正在运行的数据库。数据库以 WAL 模式运行时，不要只复制主文件。恢复时请使用新的可写目录，不要覆盖正在使用的数据库、WAL 或 SHM 文件。停止旧实例，将 `ASKFLOW_DB_PATH` 指向快照的副本，启动与备份匹配的应用版本，检查 `status`、`history` 和已有问卷。确认恢复成功后再切换流量，在此之前保留原始数据。

## 开发

需要 Node.js 24 或更高版本和 pnpm 10。请在仓库根目录执行以下命令。

```sh
pnpm install
pnpm dev
```

打开 Vite 在终端中显示的网址。页面默认加载[英文示例问卷](examples/purchase-review.json)。点击 **Open JSON（打开 JSON）** 可在浏览器中读取其他问卷文件。小屏幕上，分组目录会自动折叠。

也可以在命令行中校验或预览指定文件：

```sh
pnpm -s askflow validate examples/purchase-review.json
pnpm -s askflow preview examples/purchase-review.json
```

使用 `pnpm -s` 可避免把脚本启动信息写入导出文件。

- `packages/contracts` 定义共享校验规则和 TypeScript 类型。
- `packages/client` 将公开答题请求与需要认证的管理请求分开。
- `apps/cli` 负责文件校验、本地预览和发起人的管理命令。
- `apps/web` 包含 Vue 界面、语言包和本地预览服务。
- `apps/server` 提供构建后的网页和 Hono API。SQLite 迁移文件位于 `apps/server/src/storage`。

```sh
pnpm check                         # 类型检查、单元测试、格式检查和网页构建
pnpm build:cli                     # @askflow/cli → apps/cli/dist
pnpm exec playwright install chromium
pnpm test:e2e                      # 桌面端和移动端 Chromium 测试
```

如果已安装 Chrome，可直接运行 `ASKFLOW_BROWSER_CHANNEL=chrome pnpm test:e2e`，无需另行下载 Chromium。

[Release @askflow/cli to npm](README.md#release-the-cli-to-npm)
