# nodeterm 二开版：一个人怎么管一支 agent 队伍

这是 [nodeterm](https://github.com/eneskirca/nodeterm) 的 fork。上游把画布、终端、agent 节点这套东西做好了——你可以把 Claude Code、Codex、Gemini、Grok 摆在一张画布上，让它们各自开节点、互相发消息。我们在这个底座上补了一组东西，针对的是一个具体场景：**一个人带一支 agent 队伍，天天用，出事要能查。**

下面先说我们碰到的问题，再说每一条改了什么、你会在界面上看到什么。**本文件是二开特性的唯一阅读入口**；协议机制与使用样例各有自己的专题文档，不在这里复制一份。

## 从这里继续读

| 想了解什么 | 去哪里 |
|---|---|
| 二开解决的问题与主要能力 | 本文件下文 |
| Agent 如何握手、派单、报完成、重启后恢复 | [画布交流协议](./docs/canvas-protocol.md)（机制与约定的权威正文） |
| 如何组织主管、项目和员工 | [AI 组织样例](./docs/ai-org.md)（可裁剪的实践示例，不是协议） |
| Qoder CLI 如何作为受管 agent 使用 | [Qoder 专题](./docs/qoder-agent.md) |
| nodeterm 通用功能、安装与构建 | [README](./README.md)（上游通用说明） |

协议随仓库版本维护；[安装脚本](./scripts/install-canvas-protocol.sh)把它复制到本机 `~/.nodeterm/canvas-protocol.md`，供各 CLI 读取。机器上的副本是运行时读取位置，更新 fork 后需重新安装才能同步，不是另一份独立规范。

## 我们碰到的问题

把 agent 编成队之后，最难受的不是"它不够聪明"，是**事情悄悄不发生**：

- **重启 App 之后，谁都联系不上谁。** 画布把节点接回来了，但"这个终端是谁开的"这条记录只存在内存里，一重启就没了。于是给任何节点发消息都被拒，唯一的自救办法是把它关掉重开——节点在画布上消失又出现，你摆的位置和名字全乱。
- **消息会人间蒸发。** 发给一个正在干活的节点的消息只排队 5 分钟，而 agent 一个回合经常跑十几二十分钟。到点就丢，发送方什么都收不到。你看到的现象是"对方一直没反应"。
- **确认框比人还多。** 往自己的节点里写一行字也要点一次确认。人不在电脑前的时候，一次派活就卡死在那个框上。
- **你没法确认它到底完成了。** 只能自己去翻列表、看状态，或者傻等——分不清"它还在忙"和"它早就死了"。
- **免费搭车：产物的坑。** 打包产物放错目录却报"已完成"，你换了新包，跑起来还是旧的。

## 改了哪些

### 性能与恢复稳定性（2026-11-03）

本轮修复覆盖上游与本地扩展，不改变纸面颜色、输入语义或IM安全门槛：

| 问题 | 处理 |
|---|---|
| 同session重启CLI后仍记录旧PID | 原生启动更新进程证明；过期异步查询不能覆盖新证明 |
| IM每次查节点归属反复解析全部项目 | 复用WorkspaceStore索引及其失效机制 |
| 纸面dim文字每个单元格重复搜索对比度 | 最多1024项颜色缓存，保持原对比度结果 |
| 一处持续输入反复推迟全队信箱检查 | 200ms合并事件，最长等待1秒触发检查；投递仍受身份、草稿和暂停保护 |
| 合法正文转义后超长导致队首不可读 | 单条完整返回，receipt/ack和历史游标均可推进 |
| 主界面等待所有内置字体下载 | 先显示界面，各终端仅等待自身字体；切换时保留旧字体至新字体就绪 |
| 调音量反复生成整套声音 | 复用引擎，只合成四种终端声音；最终释放时停止后续变体合成 |

合成源代码对照中，单引擎离线渲染从56次降至16次；颜色计算对400组输入的输出一致。它们是隔离负载验证，不代表整页帧率、启动时间或每台电脑都提升相同比例。原生跨机器IME验收仍按输入专项边界处理。

### 纸面 Markdown 编辑器

“Open file…”、文件树和终端文件链接打开 `.md` / `.markdown` / `.mdown` / `.mkd` 时使用独立的 CodeMirror 6 编辑器，其他格式继续使用原编辑器。界面只有编辑/阅读、保存及原有窗口控制；无行号、minimap、侧栏或分屏。遵循已有“打开 Markdown 预览”设置，编辑和阅读共享同一份草稿，切换保留撤销与光标状态。⌘S / Ctrl+S 保存原始 Markdown，不经 HTML 反向转换，保留文件的换行风格。 聚焦文档或其工具栏时，⌘+ / ⌘= 放大、⌘− 缩小、⌘0 恢复全局默认字号（非Mac为Ctrl）；编辑和阅读共用当前窗口的字号，随画布保存，不修改其他窗口或全局字号。正文、纸纹、行距及润墨长度按字号同比变化，页边距继续遵循Paper margins规则；切换字号不重建编辑器，不丢失草稿/撤销。

沿用终端的纸张素材、内置中英文字体、字号与纸纹比例和纸面墨色；当前终端为非纸面主题时用 Linen。编辑和阅读均跟随左侧 Paper margins 开关：关闭时零页边距、全文宽；开启时沿用终端上下/左右留白比例，不另加正文宽度上限。实时切换不重建编辑器或丢弃草稿/撤销。新输入的真实字形有短暂润墨；组合输入期间不加装饰，提交后才润墨，加载、阅读、粘贴和撤销不会重放。可选声音复用全局打字机音效开关/音量及单一引擎，不额外创建每个编辑器的音频上下文。减少动态效果偏好关闭动画。

修改后由用户保存，标题圆点表示未保存；保存失败保留草稿，保存过程中继续输入仍标为未保存。保存前检查文件是否被移除或与加载时不同，发现冲突拒绝覆盖并提示保留/复制草稿；这不是跨进程原子锁，无法排除检查后瞬间发生的外部写入。关闭按钮会确认丢弃草稿；通过其他画布删除入口、应用退出或崩溃的恢复不在此保证内。继承现有本地/SSH文件读写接口及大文件上限；旧接口将读失败返回空字符串的限制仍在。预览沿用 DOMPurify，CodeMirror/解析器 MIT 许可随包分发。Markdown 编辑器按需加载，不拉入 Monaco。

阅读模式支持 `![说明](图片地址)`：HTTP(S)/data 图片，以及按文档目录解析的本地相对路径、绝对路径、`file://` 图片，含中文和URL编码空格；本地图片通过文档同一文件接口读取，适用于本地/SSH/远端文件上下文。普通本地图片链接可点击打开现有图片查看节点；网络链接沿用外部打开方式。源码编辑模式保留Markdown文字。

图片预览仍在最终DOMPurify清理后注入，网络放行仅限图片来源；脚本来源策略保持原样。图片不发送Referer，加载失败有占位说明。每个阅读视图最多2个并发文件读取，重复路径复用、取消旧读、最多64种本地图片/48MiB base64内容；超过已有单文件读取上限或视图预算时提示，关闭视图释放，不建立全局图片缓存。网络图片是否可达仍由网络及图片站权限决定。

### 纸面网格与所有应用的墨迹

纸面内容区默认无留白。左侧工具栏“Fit view”下方的“Paper margins”按钮可随时打开/关闭纸面留白，高亮表示开启，选择自动保存；全局作用于纸面主题的已有终端、卡片终端和设置预览。打开时上下各保留约1.47倍字号的留白（15px字号时22px），左右页边距自适应；外层容器保持无额外padding，避免重复占空间。切换通过既有fit/resize通路更新行列数及PTY，同一终端和session持续运行；普通非纸面主题不受影响。整字符网格取整和滚动条仍按xterm处理。

墨迹从“按键之后寻找回显”改为“解析后比较实际可见网格”。普通shell、自主输出和btop等备用屏幕TUI共用这一入口，不识别应用名字，也不保存尚未显示的输入。按行与字形内容做有序对齐，旧行搬动、行内插入挪动、重画原文或只改颜色不重新落墨；仍在润墨的字移动时保留原计时。正常滚动及滚动缓存裁剪共用这一规则。清除/覆盖会撤旧墨迹，隐藏字符不画，反显控件保留原处理。声音仍由实际键盘操作触发，不让后台刷新不断发声。

墨迹是原文字上方的短暂装饰层，实际终端输出不延迟。最多2048个同时润墨单元，字形印章共享缓存最多256项/4MiB；内容对齐每帧最多250000个动态规划格，超过预算的模糊替换只显示原终端文字并撤去装饰，不把整屏旧内容重新落墨；结束后停止rAF并缩回装饰画布，离屏、减少动态效果或选中文本时避让。它不承诺任意大画面/高频刷屏中每个字符都有完整动画。背景材质同时为近黑涂层保留最低反射，让纯黑应用面板也有深色纸纹，DOM/WebGL共用同一参数；不按程序重写文字内容或整套配色。

验证使用本机真实btop输出流，在无按键、无输入焦点条件下回放，DOM/WebGL都观察到备用屏幕更新和墨迹绘制；运行时确认host/xterm/弹窗wrapper的padding均为0。另用实际Codex工位的只读tmux输出记录回放：旧行移位的3497个错误墨迹标记降为0，仅改样式的误标记也归零；该流包含备用屏幕中的光标定位/清行重画。跨机器/所有第三方TUI并未逐一验收。

### 精简画布工具栏

移除标题栏品牌区及 Sessions 侧栏（含悬停、固定显示与快捷键入口）；画布保留添加、保存、适应视图、锁定、设置和折叠控件。深浅色及玻璃主题下图标使用清晰前景色，短窗口滚动而不压缩按钮。布局回归针对现行工具栏，不再引用已删除的 CanvasPills。

画布锁保留原全部锁定，另有“锁左右、允许上下”和“锁上下、允许左右”两个按钮。三种模式互斥，再次点当前模式解锁；方向锁约束画布滚动、拖动及节点/连线边缘自动平移，不影响终端内滚动、节点编辑、显式缩放与定位。开启Remember the canvas lock时也保存方向模式，旧全锁配置兼容。

### 中文历史滚动时字形破碎（2026-10-31）

当前 xterm WebGL 依赖的字形缓存合并后，新旧页可能具有相同版本号，GPU 因而漏传新页。二开增加缓存页身份校验：只在页身份变化时强制更新纹理，正常帧不额外上传，不定时清缓存。对应上游修复为 xterm.js `dc726a2a`；未来成套升级 xterm/core 与 addon 后应复验并移除兼容层。隔离实机回归：`node scripts/test-webgl-atlas.cjs`，覆盖旧版故障、中文历史滚动、字号变化与渲染器重建。

### 普通终端与 Codex / Qoder 入口统一

普通 Terminal 也可以连接并读取终端输出；在本机启动 Codex/Qoder 后，经验证的 hook 会保存 agent 类型和对话 ID，供重启恢复使用。普通终端不再继承其他 tmux 会话的 agent 环境。macOS/zsh 下的 Codex 入口避免复用带着旧节点环境的默认 daemon；初始化文件由 nodeterm 单独管理，不改用户 dotfile，显式用户 alias/function 仍优先。

本轮已验证两种 CLI × 两种入口的冷恢复、原对话回忆，以及 Qoder 的原地重启和上下文历史读取。其他 shell、远程主机和自定义 CLI 启动方式不套用这份验收结论。当前运行路径与限制见 [Qoder 专题](./docs/qoder-agent.md)。


### 完成结果与通信分开

`report-outcome`记录业务结果并释放显式编排依赖。上游合并后，只有额外指定`--notify-opener`才尝试发出程序生成的结果通知，且不夹带note正文；仍受项目消息开关约束。使用IM的项目经统一信箱交付结果，不重复走这条旧通知路径。失败、崩溃与等待问题的站点监控是另一类状态信号，不能当作消息已读或任务完成。

### 重启之后，关系还在（T198、T187、T190）

这是这个 fork 最主要的一块。

开节点的那一刻，画布把这行记录写到磁盘：**哪个节点，是哪个项目开的，什么时候**。项目用的是本机的编号，不是文件里那个——你把项目目录拷到别处，编号就变了。所以别人伪造一个项目文件说"这个终端是我的"，对不上号，照样被拒。

App 重启后节点被接回来时，画布拿这行记录核对一遍：对得上，所有权直接恢复，**不用关掉重开**。对不上（克隆的项目、被手工 resume 出来的面板），就保持拒绝——**拒绝的时候会给原因**，照着做就行。

另外两处补丁：

- 开它的节点，重启后仍然可以直接给它发消息（以前会被一句"所有权无法证明"顶回来）。
- 对一个"接回来了但还没跑过回合"的节点，它的 opener 发一条消息就能把它叫醒。以前只能排队等，然后过期。

### 消息不再无声丢失（T205）

发给正在干活的节点的消息照样排队、照样不打断它，但**只要对方会话还活着，这条消息就不会过期**——它会在对方空闲下来时送达。

只有对方会话真的死了，消息才作废，而且这时**发送方会收到一条明确回执**。以前这里是静默的：发送方拿到一句"已排队"，然后什么都没有。

### 确认框对齐投递检查（T191、T204）

免确认的范围，跟"能不能投递"用的是同一套检查：本轮能验证的终端，或者你就是它的开节点者——这两种情况直接放行，并且留一条记录（写明了是自动批准）。

真正越界的动作仍然问你：跨项目的目标、改设置，以及未满足自动批准条件的打开项目。写进**自己**面板的操作也仍然问你——那是在改你自己的会话。

「Don't ask again」现在可以**显式选择 project 作用域后持久保存**；默认仍只作用于本次运行。以前它只活在内存里，App 一重启你就又被问一遍。

### 信任状态看得见（T201）

`list` 的每个 agent 节点后面多一句「信任：已证明 / 未证明（原因）」。原因是一句人话：没有持久记录、会话已亡、编号对不上、待再证明、宿主没接线。

**"它为什么发不进去"这个问题，现在有地方可查了。** 读不到账本时整列省略，不会瞎猜。

### 收编旧会话时就能派活（T173、T187 附）

`open-agent --resume <session-id> --prompt '<首单>'`：把磁盘上已有的会话接成新节点，同时把第一个任务写进启动命令。这样节点跑完第一回合就自然进入空闲状态，不会开一个空节点干等着。

以前这条路有个坑：首单太长时会被落成文件，而启动命令里没有对应的读取，任务就被静默丢了——会话恢复得漂漂亮亮，节点停在输入框，什么也没开始。这个坑已经堵上，旧包仍有。

### 顺手修的两个小坑

- 同一个会话被重复收编会被拒绝，并告诉你谁占着——避免一个会话被两个节点同时写坏。
- 打包流程加了自检：产物不在约定路径就**不许报完成**。上面说的"换了新包跑起来还是旧的"，就是没有这一步。

## 怎么用

三步就够：

1. **开节点，把首单随启动命令交出去。** `open-agent --agent grok --prompt '<任务>'`，或者收编旧会话 `--resume <id> --prompt '<任务>'`。
2. **结果经IM交付，显式依赖另报业务结果。** 唤醒只提示有信，正文批读并确认；不轮询列表。
3. **驳回或续派仍经IM。** canvas `write`只用于已授权的维护控制（例如退出），不拿它重新灌入普通消息正文。未启用IM的项目才显式选择旧`send`通道。

想让 agent 自己开下游、挂依赖，用 `--after` / `--after-success`，别教它们写轮询。

## 上游与许可

上游项目：[eneskirca/nodeterm](https://github.com/eneskirca/nodeterm)，许可 BUSL-1.1。本 fork 的改动同样按 BUSL-1.1 发布——自己在内部用没问题；拿去做对外提供的竞品服务，先读一遍上游的许可条款。

我们的改动全部以 `local:` 前缀提交，落在上游某个基线之上。上游继续往前走，我们会跟着合。

## 通用 Agent IM

macOS 默认配置接入独立 Agent IM 后，由本机后台服务统一收发，关闭 nodeterm 仍可使用信箱。画布核验原生绑定并订阅新信事件，继续保护 Codex/Qoder 的草稿和审批界面。工作中通过 hook 给短提醒，空闲时合并唤醒，正文按需批读并显式 ack。尚未迁移的配置保留内置信箱。使用、兼容边界与验收见[团队协作协议](docs/canvas-protocol.md)，目标语义见[特性规格](docs/agent-im-requirements.md)。

当前真实验收为macOS桌面Codex/Qoder（含纯Qoder往返）；其他CLI、远程与Server Edition未验自动通知。旧`agent-mail.json`和`team.mjs`作为兼容路径保留，旧消息不自动迁移。绑定不构成同OS账户安全沙箱；不承诺模型执行恰好一次。

协议更新后运行`sh scripts/install-canvas-protocol.sh install`同步本机副本。回归：`node --no-warnings --test scripts/agent-mail/*.test.mjs`及相关`hook-server.im`/`managed-script.im`/`pty-mail-wake`测试。

### Paper & Ink（2026-11-02）

可选Cotton/Linen/Midnight/Moonlit纸面、内置Maple Mono NF CN中英文字体和人工按键敲击音（默认关闭）。基于Typewriter Nocturne的MIT实现，许可及字体OFL随包分发；不含物理打字机框架，不延迟PTY输入或输出。已有用户可在Terminal设置中切换内置字体，旧配置不会随复制App自动覆盖。

纸纹由原demo shader预生成PNG，运行时共享静态素材；纸纹、字距和留白随字号联动。默认WebGL矩形背景与DOM回退复用主题原始纹理，应用的不透明输入区也有纸质效果；实验共享glyphgrid通道尚未适配。浅色纸面重设16/256色墨色并修正dim对比。英文/中文正式回显有短暂落墨；IME预编辑的视觉反馈仍在研究，不能把选词前拼音当正式终端文字。

标题与标签栏随纸面配色。移除canvas minimap，以及终端标题栏的语音、AI命名、评论、分享、隐藏连接五个按钮。普通主题与终端会话行为保持；DOM/WebGL适配使用受检查的内部接口，升级xterm必须复验。实验性shared glyph渲染器尚未覆盖纸面单元格适配。

### 内置中文终端字体（2026-11-02）
Maple Mono NF CN7.900常规/粗体以WOFF2随包分发，附OFL；独立CSS名称避免被系统同名字体覆盖。纸面预设改用这套字体，已有用户可在Settings→Terminal→Font点击“Use bundled Chinese font”。实测15/30/60px中文与西文宽度2:1，Nerd图标一格；修正大字号落墨模糊/偏移未同比缩放的问题。尚不能将字体统一说成全部中文落墨定位问题已修复。

## Local-only desktop (2026-11-10)

Official donation/announcement feeds, update checks/download/install, telemetry, account/license checkout and refresh, cloud allowance fingerprinting, mobile push/webhooks, standing cloud relay and live-link service clients are removed. Desktop menus/settings no longer expose those official-cloud actions; the build has no official update publish feed or electron-updater dependency. Shared IPC/type contracts return explicit unavailable or empty local responses for compatibility, without network calls or stored entitlement reads. Generic relay/crypto structures shared with local tooling remain; this does not provide an official cloud client.

User-configured SSH, LAN pairing, local notifications and product IM remain separate. Historical cloud credentials/bookmarks are not read for authentication or silently erased. Applications already installed must be rebuilt/replaced to pick up these source changes.

Merged upstream origin/main at 6ec35cb4 (v0.5.1 plus kanban multi-selection and phone session identity fix). Retained fork Qoder/IM input paths while merging upstream chat interruption/suggestion imports. Markdown external refresh is included (35dc91fd).

## Upstream sync — 2026-11-18 (source only)

Merged `origin/main` at `fef36ad9` (76 upstream commits after `6ec35cb4`). The main user-visible changes are bounded/focus-aware activity animation and covered-terminal work, cold scrollback restored into the actual tmux pane plus adoption of legacy SSH tmux sessions, and clearer RAM-panel process attribution/measurement age. Ctrl+Tab project cycling, chat draft carry/queue persistence and reopened-terminal font sizing are included too. “Session memory” here means process RAM, not the fork's agent memory documents.

Live Links retirement now removes its engine, UI and shared wire modules. The fork keeps historical user stores instead of invoking the new destructive cleanup on boot, and keeps official-cloud defaults empty. Paper/ink, Markdown external refresh, product IM/Qoder, unlimited font enlargement and previously cropped controls remain. Conflict checks keep the source free of conflict markers; compatibility assertions were updated for these deliberate fork behaviors.

Validation: typecheck and production build pass; the 225-file targeted run plus corrected-assertion recheck covers 3,621 passing tests and 5 skips, including real private-tmux cold restore and legacy socket adoption. Product IM's separate Node suite passes 25 tests. macOS tests use a short `TMPDIR=/tmp` to stay below Unix socket pathname limits while retaining the test HOME/tmux/tmp sandboxes. This is not a full-repository or live-GUI acceptance claim. Production bundle scan found no official API/relay/update endpoint. No application installation, restart, remote push or release is part of this source merge.

### Local macOS package discovery

`npm run dist` writes local app bundles and installers under `dist.noindex/`, so development packages do not appear alongside the installed app in Spotlight. The signed release workflow and Windows/Linux output paths keep their existing `dist/` contract. `/Applications/nodeterm.app` is the daily installation; repository-root copies and old paper-preview launchers are local artifacts, not additional installations to maintain. Keep rollback bundles under a `.noindex` archive directory, and unregister only their specific former Launch Services paths when retiring them; do not reset the system-wide application database or disable Spotlight globally.
