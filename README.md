# 手机屏幕 · screen

Aurabot V2（API 3）模块：让她在**鸿蒙手机（HarmonyOS NEXT / 5 / 6 / 7）**上长出一双手——用 `hdc` 开应用、点、滑、打字、按键、看界面文字，还能自己玩一阵、边看边记再回来汇报。

这是原先自用的 V1 `screen 1.2.1` 的 **V2 API 3 移植版**（0.2.0）。底层仍走官方 **hdc**（HarmonyOS Device Connector）以及设备端的 `uitest` / `aa` / `bm` / `power-shell`。

## 需要什么

| | |
|---|---|
| Aurabot | V2，**2.0.0-beta.62** 或更高（API 3） |
| 电脑 | Windows（需要 `hdc.exe`：DevEco Studio / Command Line Tools 自带；配置里留空会自动找 `PATH → HM_SDK_HOME → D:\ohos-sdk\toolchains\toolchains\hdc.exe`） |
| 手机 | 开发者模式 + USB 调试，插上后 `hdc list targets` 能看到设备；首次连接可能要在手机上选「允许调试」 |
| 权限 | 工具只在**主人私聊**（authority ≥ 5）可用 |

手机没连上时 `screen_status` 会如实返回「没连上：hdc 没看到任何设备」，插上线再试即可。

## 安装

把本仓库放到 Aurabot V2 的用户模块目录，文件夹名用 `screen`：

```powershell
$dir = "$env:USERPROFILE\.dsh\plugins-data\aurabot\v2\data\modules\screen"
# 该目录已存在时先备份，再克隆
git clone https://github.com/Flash-Walker/aurabot-screen.git $dir
```

然后在 Aurabot 面板「已安装」→「自己写的」里看到 **手机屏幕（screen）** → 打开开关。
在「去设置」里填 `hdc` 路径（可以留空让它自动找）和 `sn`（多台设备时必须填）。

## 主人私聊里怎么用

直接说人话即可，例如：

- 「看一眼我手机现在什么界面」
- 「把抖音打开」→ 默认用 `aa start` 一条命令拉起，不行才退回点图标 / 搜索
- 「帮我点一下那个搜索框，输入天气」
- 「去玩十分钟手机」→ 她自己去玩，到点回来汇报读到了什么
- 「别玩了」→ 立刻回桌面

也可以用手打指令（只认主人私聊）：

```text
/手机                       看一次（截图）
/手机 状态                   连接 / 型号 / 前台应用 / 自动玩进度
/手机 桌面                   回桌面
/手机 开 抖音                命令打开应用（后缀「像人」= 点图标的人手流程）
/手机 停 抖音                停掉这个应用
/手机 玩 10 抖音             去玩十分钟抖音（后缀「像人」= 演示档）
/手机 玩 30 知乎 读《白夜行》书评   第三段起是这次的任务目标
/手机 停                     停止自动玩
```

## 工具（仅主人私聊）

| 工具 | 干什么 |
|---|---|
| `screen_see` | 截图并发送到当前聊天 |
| `screen_layout` | 把当前界面读成文字清单：`序号. 文字 [可点] @坐标`；可按关键词过滤 |
| `screen_tap` | 点：按文字、清单序号、或比例坐标 |
| `screen_swipe` | 上 / 下 / 左 / 右滑；可连滑、快滑 |
| `screen_type` | 往输入框打字（可先点坐标） |
| `screen_key` | Back / Home / Power / KeyCode |
| `screen_open` | 打开 App（`via` / `mode`: auto / command / human） |
| `screen_app` | `start / stop / restart / state`，走系统命令 |
| `screen_status` | 连接、型号、系统版本、前台应用、自动玩进度 |
| `screen_play` | 自己去玩一段时间，边看边记，到点回来汇报（`mode`: fast / human，`want`: 至少要几条收获） |
| `screen_stop` | 立刻停止并回桌面 |

## 命令优先

能用系统命令就不模拟人手：

| 想干的事 | 命令 |
|---|---|
| 打开 App | `aa start -b <包名> -a <入口>`（入口不知道时从 `bm dump -n <包名>` 查） |
| 关掉 App | `aa force-stop <包名>`（只停本模块这次开过的 App，或主人点名的那个） |
| 回桌面 / 返回 / 亮屏 | `uitest uiInput keyEvent Home\|Back`、`power-shell wakeup` |
| 往输入框打字 | `uitest uiInput inputText x y <文字>`；低版本退回点坐标再输入 |
| 清应用数据 | **不做**（没有安全等价命令） |

默认 `mode: fast` 先走命令，失败才退回点图标 / 搜索；`mode: human` 是演示「像人一样玩手机」的路径。

## 「去玩十分钟手机」怎么跑

主人私聊说「去玩十分钟手机」「去知乎找《白夜行》书评，半小时，多看几篇」这类祈使句时，模块会自己接住这句话（`autoPlay` 默认开）。

1. 先用命令打开 App（失败再退回桌面点图标 / 搜索）。
2. 之后每 `stepMs`（默认 4.5 秒）问一次模型下一步做什么，一次可以给 1~3 个连贯动作。
3. 每 `dumpEvery`（默认 3）个动作读一次控件树：界面文字清单、正文摘录、她已记下的收获。
4. 遇到新内容可以 `note` 记一两句，后面每步都会带给她。
5. 到点回桌面，汇报**记下的内容**（哪一篇、谁的观点、讲了什么），不是「我滑了几下」。

## 红线

- **任何情况都不做**：付款、下单、转账、红包、充值、提现、删除、卸载、注销、退出登录、恢复出厂。
- **对外发言默认关闭**：评论、发消息、关注、点赞、收藏、转发。只有主人这轮明确要求、且设置里「允许她自己在手机上发评论/发消息」为开时才会做。
- 碰到登录 / 验证码 / 人脸 / 指纹就停，不尝试绕过。
- 单次自动玩最长 30 分钟，随时可以 `/手机 停`。

## 设置项

| 键 | 默认 / 说明 |
|---|---|
| `hdc` | 留空自动找 hdc.exe |
| `sn` | 设备 SN，留空取第一台；多台都连着时必须填 |
| `wake` | 操作前先 `power-shell wakeup`（默认开） |
| `preferCommandOpen` | 优先用命令开应用（默认开）；关掉 = human 档 |
| `allowShellLaunch` | 允许用系统命令开应用 |
| `allowForceStop` | 允许 `aa force-stop` 主人点名的应用 |
| `allowPost` | 允许她在手机上发评论 / 发消息（默认关） |
| `stepMs` | 自动玩时两步间隔（默认 4500 ms） |
| `dumpEvery` | 自动玩时每多少个动作读一次屏（默认 3） |
| `playMinutes` | 没说时长时默认玩几分钟（默认 10） |
| `autoPlay` | 主人说「去玩手机」时由模块直接开玩（默认开） |
| `playWant` | 至少记下几条收获才算「读过」（默认 3，0 = 不看收获） |
| `frameLines` | 每帧最多给几行界面文字（默认 28） |
| `frameChars` | 每条文字最多几个字（默认 60） |
| `snippetChars` | 每帧附带的正文摘录字数上限（默认 500） |

旧 V1 的自定义面板（进度 / 最近动作）没有移植；设置请用 V2 的自动配置表单。

## 文件

- `index.mjs`：V2 API 3 适配层（config / 工具 / 指令 / 消息口令 / 发图 / `ctx.ask`·`ctx.think` / 规则）
- `legacy.mjs`：原 V1 `index.mjs` 的逻辑（未改）
- `lib/`：hdc、设备、应用、布局、启动器、自动玩等逻辑（未改）
- `test/unit.test.mjs`：纯逻辑单测 24 项（不碰手机、不碰网络）
- `package.json`、`LICENSE`（MIT）

## 隐私与能力

- 模块通过本机 `hdc.exe` 子进程操作手机，并读写本机的截图 / 控件树临时文件。因此声明 **`process`** 与 **`filesystem`** 能力。
- 模块自身**不发网络请求**；hdc 可通过 USB 或你已连好的无线调试连接设备。截图 / 控件树只留在本机模块数据目录，默认最多留 3 张。
- 给模型的界面文字 / 截图会交给 Aurabot 自己配置的模型；由宿主完成，不是模块直接联网。
- 工具、指令与口令只对**主人私聊**开放。

## 测试

```sh
node --test test/unit.test.mjs
```

## 已知限制

- 只支持一台设备（`sn` 字段有，但多设备逻辑没做全）。
- 控件树是无障碍节点视图；视频画面、画布这类纯图形界面读不到，得靠截图。
- 系统版本不同，`uitest` 的部分能力可能不同；打字会自动退回兼容方式。
- 旧 V1 的 `live-check.mjs` / `live-play.mjs` 真机联调脚本依赖旧 API，未随 V2 移植包提供。

## License

MIT。最初为大肥鱼自用 Aurabot V1 模块，后移植为 V2 API 3。
