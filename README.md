<div align="center">

# Huitian-mini

轻量级 **Yunzai / TRSS / Miao / NapCat(OneBot v11)** 插件合集  
**早报 · 摸鱼日历 · 米游社 COS · WP 抓图 · 随机图/视频**

[![license](https://img.shields.io/github/license/OriginSXC/Huitian-mini)](./LICENSE)
![node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
[![stars](https://img.shields.io/github/stars/OriginSXC/Huitian-mini?style=flat)](https://github.com/OriginSXC/Huitian-mini/stargazers)
[![issues](https://img.shields.io/github/issues/OriginSXC/Huitian-mini)](https://github.com/OriginSXC/Huitian-mini/issues)
[![gitee](https://img.shields.io/badge/Gitee-%E9%95%9C%E5%83%8F-C71D23?logo=gitee)](https://gitee.com/OriginSXC/Huitian-mini)
![deepseek](https://img.shields.io/badge/AI-DeepSeek-4D6BFE)

**GitHub**：<https://github.com/OriginSXC/Huitian-mini> ｜ **Gitee 镜像**：<https://gitee.com/OriginSXC/Huitian-mini>（更新可能不及时）

</div>

## 功能一览

- ✅ **指令触发 + 定时推送**（node-schedule）
- ✅ **合并转发**（OneBot / icqq），支持分批发送降低风控
- ✅ **可选 sharp 压缩/裁剪**：降低大图体积与发送失败概率
- ✅ **不稳定源站增强**：Base64 强制发送、限并发拉取、keep-alive 等
- ✅ **WOC 多图源容错**：随机选源、挂了自动换源并冷却、死链自动换图换组
- ✅ **R18 档默认只在私聊**：`#r18xjj` 系列群聊静默，缺 ffmpeg 时合成档自动降级、不刷错误日志
- ✅ **定时撤回（可选）**：woc / xjj / mjx / R18 发出的图和提示可在设定秒数后自动撤回，各自独立开关
- ✅ **锅巴面板**：全部配置可在 [锅巴](https://github.com/guoba-yunzai/guoba-plugin) 网页里改，保存即生效，无需重启

## 插件列表

| 插件 | 指令 | 定时推送 | 依赖 | 简述 |
|---|---|---:|---|---|
| 今日早报 | `#今日早报` | ✅（默认 09:30） | `node-fetch` `node-schedule` | 拉取“60s 早报”图片并推送 |
| 摸鱼日历 | `#摸鱼日历` | ✅（默认 09:00） | `node-fetch` `node-schedule` | 拉取摸鱼人日历并推送 |
| 米游社 COS（reborn） | `#cos` / `mys cos`（可加 `ob/icqq/auto/plain`） | ✅（默认 12:08:30） | `node-fetch` `node-schedule` `sharp` | 随机抓取米游社贴子图片，分批合并转发 |
| WOC 抓图（reborn） | `#woc` / `#卧槽`；视频：`#woc视频` / `#wocpro` | ❌ | `sharp` `ffmpeg`（可选） | 多站抓图 → 强制 Base64 → 分批合并转发（优先 icqq）；随机选源、死链自动换图、可选 R18 分档 |
| XJJ 极速增强版 | `#xjj` / `#黑丝`；视频：`#xjjpro` / `#jk视频` 等 | ❌ | `node-fetch` `sharp` | 多接口聚合，支持中英文别名分类（JK/黑丝/美腿/变装/网红系列等）；图源失败自动换源并冷却、视频死链自动换条、同群防并发刷屏 |
| XJJ R18 扩展 | `#r18xjj`；视频：`#r18xjjpro` | ❌ | `node-fetch` `sharp` `ffmpeg`（可选） | 静态目录站（h5ai）抓图，按月份/套图名检索；站点视频与合成幻灯片按 `VIDEO_NATIVE_RATE` 分配（默认一半一半），缺 ffmpeg 自动走原生；默认仅私聊 |
| 买家秀 | `#mjx`；`#mjx 分类名`；`#mjx分类` | ❌ | `node-fetch` `sharp`（可选） | 随机抽一个帖子，整组图（3~9 张）连同帖子标题打包成合并转发；分类从站点导航实时读取（美胸秀/美腿秀/制服秀），分类名可省略「秀」或用序号 |

---

## 安装

在 **云崽根目录** 执行：

```bash
# GitHub（推荐，更新最及时）
git clone https://github.com/OriginSXC/Huitian-mini.git ./plugins/Huitian-mini

# GitHub 加速（连不上 GitHub 时用，内容与 GitHub 同步）
git clone https://gh-proxy.com/https://github.com/OriginSXC/Huitian-mini.git ./plugins/Huitian-mini

# Gitee 镜像（备用，更新可能不及时）
git clone https://gitee.com/OriginSXC/Huitian-mini.git ./plugins/Huitian-mini
```

> **⚠️ Gitee 镜像更新不及时**：Gitee 由 GitHub 自动同步，可能比 GitHub 晚几天，新功能和修复请以 GitHub 为准。网络不好时，建议用上面的 GitHub 加速地址。
>
> 已经从 Gitee 安装的，在云崽根目录执行下面的命令就能换成加速地址，不用重装，配置也不会丢：
>
> ```bash
> git -C ./plugins/Huitian-mini remote set-url origin https://gh-proxy.com/https://github.com/OriginSXC/Huitian-mini.git
> ```
>
> 之后照常更新即可。加速地址由第三方提供，如果失效，可以把 `gh-proxy.com` 换成 `gh-proxy.org`，或换回 GitHub 原地址。

### 安装依赖

推荐直接使用 pnpm 的过滤器功能为插件安装依赖：

```bash
pnpm install --filter=Huitian-mini
```

> 如果运行时报 “缺少 sharp”，说明它们没被装进当前的 `node_modules`，执行上述命令补充安装即可。

### 重启

重启 Bot 后即可。

---

## 配置说明 (全新 YAML 配置)

为了防止 `git pull` 更新代码时产生冲突，并保护您的隐私数据（如推送群号），所有插件已全面升级为 **YAML 配置文件**，**请勿直接修改 JS 源码文件**！

### 如何修改配置？

1. **查看默认配置**：插件的所有默认参数均位于 `config/default.yaml`。**（⚠️ 请勿直接修改此文件，以免后续更新产生代码冲突）**
2. **生成用户配置**：当您首次启动机器人时，系统会自动在 `config/` 目录下生成一个 `config.yaml` 文件。（您也可以手动新建此文件）
3. **自定义覆盖**：打开 `config/config.yaml`，您只需要在里面写入您想要修改的参数即可！未写入的参数将自动使用 `default.yaml` 中的默认值。该文件已被加入 `.gitignore`，绝对不会在您更新或上传代码时被覆盖或泄露。
4. **也可以不手改**：装了锅巴面板的话，直接在网页里改，见下方 [锅巴面板](#锅巴面板可选)。

### `config.yaml` 配置示例：

```yaml
# 每日早报配置
daily:
  time: '0 30 9 * * *'
  groupList: ['12345678', '87654321'] # 填入您的推送群号
  isAutoPush: true

# 米游社Cos配置
mys_cos:
  # 推送目标：群号写 'group'，私聊号写 'private'
  POSTLIST:
    12345678: 'group'
    87654321: 'private' 
  SEND_MODE_DEFAULT: 'forward-icqq' # 合并转发模式，可选 forward-onebot / forward-auto / plain
```

> **常见配置项说明**：
> * **定时推送时间**：`time` / `AUTO_CRON`
> * **定时推送开关**：`isAutoPush`
> * **推送目标**：`groupList` / `POSTLIST`
> * **合并转发模式**：`SEND_MODE_DEFAULT`
> * **Sharp 压缩设置**：`SHARP_ENABLE` / `JPEG_QUALITY` / `SHARP_MAX_BYTES` 等

> **💡 Cron 小贴士**：若 `node-schedule` 不认 `?`（Quartz 风格），请在 `config.yaml` 中把定时表达式从 `0 30 9 * * ?` 改成 `0 30 9 * * *`（把 `?` 替换为 `*` 即可）。

### 锅巴面板（可选）

已安装 [锅巴插件 (Guoba-Plugin)](https://github.com/guoba-yunzai/guoba-plugin) 时，可在锅巴面板 →「插件」→「回天 mini」里查看和修改 `default.yaml` 中的全部配置项，按功能分成 7 个标签页：每日早报 / 摸鱼日历 / 米游社 COS / 卧槽图片 / 小姐姐 / 小姐姐 R18 / 买家秀。

- 面板显示的是 `default.yaml` 与 `config.yaml` 合并后的结果；**保存只写 `config.yaml`**，且只写入你改过的字段，`default.yaml` 永远不动；文件里的注释会保留。
- 保存后，改动涉及的功能会**自动热重载**，新配置和定时推送时间立即生效，无需重启。热重载会清空该功能内存里的记录（如买家秀的去重历史、小姐姐的图源冷却），与重启效果相同。
- 推送目标、选源权重这类「键 → 值」配置在面板里是可增删的列表；分类 ID 填数字标签；视频种子一行一个。
- 填错会直接拒绝保存并提示原因（如无效的 cron、最少张数大于最多张数），不会写坏配置文件。
- 手动编辑 `config.yaml` 后仍需重启机器人生效。
- 安装或更新本插件后，锅巴需重启（或发送 `#锅巴重启`）才会识别到 `guoba.support.js`。

### WOC 抓图的配置要点

WOC 主要从多个 WordPress 站点的公开 REST 接口抓图，**一次 `#woc` 的若干张图来自同一个站的同一篇文章**（整套图集），不会跨站拼凑。

**图源选取**

```yaml
woc:
  SOURCE_ORDER: [main, coserlab, 4khd, 4kup, coserslove]  # 候选图源清单，删掉某项即不用它
  SOURCE_PICK: random          # random=每次随机挑一个（默认）；order=按上面顺序依次试
  FALLBACK_ENABLE: true        # 某个源挂了就换下一个
  SOURCE_FAIL_COOLDOWN: 600    # 抓挂的源冷却 600 秒，期间排到队尾而不是直接丢掉
```

**取图顺序**：图集开头往往最平淡，默认不取前几张。

```yaml
  PICK_ORDER: random           # random=随机 / reverse=倒序 / order=按原顺序
  R18_PICK_ORDER: random       # R18 档单独配
```

**R18 分档（默认全关）**：每个源的分类拆成「非 R18 档」和「R18 档」两组，三层开关递进控制。

```yaml
  R18_ENABLE: false            # 总开关；关闭时各源只用非 R18 分类（cosplay 那档）
  R18_PRIVATE_ONLY: true       # 只在私聊放开，群聊自动降级回非 R18
  R18_RATE: 0.3                # 出图概率。掷中时只从配了 R18 分类的源里挑，
                               # 且只用 R18 分类，所以这就是实打实的出图率
```

> ⚠️ R18 相关分类默认全部关闭。是否开启、在什么场合开启，由使用者自行判断并承担责任。

**`coserslove` 源和 `#woc视频`**：这个源同时有图和视频。站点没有分级标记，普通 cosplay 分类里也混着露骨内容，所以整个源只进 R18 档，`R18_ENABLE` 关着时完全不会用到。带未成年指向标签或标题的图集一律跳过，不可关闭。

```yaml
  COSERSLOVE_CATEGORIES: [cosplay, yuanshen, ...]  # 分类页网址里的拼音，每次随机取一个
  COSERSLOVE_BLOCK_TAGS: []    # 额外要跳过的标签
  VIDEO_PRIVATE_ONLY: true     # #woc视频 默认只在私聊开放；false=跟随 R18_PRIVATE_ONLY
  VIDEO_MAX_SECONDS: 180       # 只挑不超过这个时长的
  VIDEO_MAX_BYTES: 31457280    # 30MB，超过就降清晰度
  VIDEO_H264: true             # HEVC 转 H.264，保证各端能播
```

图和视频都需要系统装有 `ffmpeg`（图片是 AVIF，多数只有 ffmpeg 解得开）。没装时图片自动换别的源，视频会提示发不了。视频一般 5~30 秒出片，按 `RECALL_R18_*` 撤回，不受 `R18_RATE` 影响。

**下载容错**

```yaml
  DOWNLOAD_RETRY: 2            # 只对 429/408/5xx/超时重试；404/403 直接放弃
  DOWNLOAD_GAP_MS: 250         # 图间隔全局默认，各源可用 <前缀>_DOWNLOAD_GAP_MS 覆盖
  DROP_DEAD_IMAGES: true       # 404/410 死链直接剔除并换下一张（链接点开也是 404）
  DEAD_STREAK: 5               # 连续 5 张死链 → 判定整组已被删，立刻换下一组
  GROUP_RETRY: 2               # 整组死链时最多再换几组
  BYPASS_PHOTON: true          # 把 i*.wp.com 图片代理还原成源站直链
```

> **关于 `BYPASS_PHOTON`**：WordPress 的 Photon 图片代理（`i0~i3.wp.com`）会对部分图片**永久**返回 `429`——换节点、等再久都一样，但源站直链是好的。开启后自动还原，实测可把某站的取图成功率从 16/24 提到 24/24。

---

### XJJ R18 扩展（Fantasy Factory）的配置要点

`Huitian-xjj-r18.js` 单独挂 `#r18xjj` / `#r18xjjpro` 前缀，不改动原 `#xjj` 的任何逻辑：`#黑丝`、`#jk`、`#xjjpro` 仍然归原插件，两条命令互不抢占。

图源是公开的静态目录站（h5ai 索引），没有 JSON 接口，插件直接解析目录页表格拿文件列表，不需要任何 API Key 或 Cookie。

**命令**

| 命令 | 作用 |
|---|---|
| `#r18xjj` / `#r18xjj图片` | 随机一套图（3~6 张，合并转发） |
| `#r18xjj 关键词` | 按套图名或月份筛选，如 `#r18xjj 2022.06` |
| `#r18xjjpro` | 视频 |
| `#r18xjjpro 关键词` | 在指定范围内找视频 |
| `#r18xjj列表` | 列出已索引的月份目录 |

**默认只开私聊**

```yaml
xjj_r18:
  CMD_PREFIX: 'r18xjj'      # 主命令前缀
  ENABLE: true
  PRIVATE_ONLY: true        # 群聊不提供服务
  GROUP_SILENT: true        # 群里完全不接话；改成 false 则回一句提示
```

**目录索引**

```yaml
  INDEX_TTL_HOURS: 24       # 索引有效期（小时），过期自动重建
  INDEX_MAX_MONTHS: 0       # 0=索引全部月份；只想要最近的填 N
  INDEX_CONCURRENCY: 3      # 抓目录的并发，别调太高
  INDEX_GAP_MS: 150         # 每个请求之间的间隔
  SET_MEDIA_TTL_MIN: 120    # 单个套图文件列表的内存缓存时间
```

> 首次使用会花十几秒抓一遍目录（几十个请求），之后走 `data/xjj-r18-index.json` 缓存，单次出图稳定在数秒内。索引文件是运行期缓存，已在 `.gitignore` 中排除。

**视频**

```yaml
  VIDEO_ENABLE: true
  VIDEO_SYNTH: true         # 合成档开关；与原生视频按 VIDEO_NATIVE_RATE 分配概率
  VIDEO_SYNTH_IMAGES: 10    # 合成用几张图
  VIDEO_SEC_PER_IMG: 2      # 每张停留秒数
  VIDEO_NATIVE_RATE: 0.5    # 原生视频占比，见下方说明
  VIDEO_FPS: 25
  VIDEO_PRESET: 'veryfast'  # veryfast / superfast / ultrafast，越快画质越糊
  MAX_VIDEO_BYTES: 62914560 # 超过这个体积的视频直接跳过
  VIDEO_PREFER_BYTES: 26214400  # 优先挑这个体积以下的，发得快
  FFMPEG_PATH: 'ffmpeg'
  FFMPEG_QUIET: true        # 没装 ffmpeg 时只记一条 MARK，不刷 WARN / ERROR
```

> **没装 ffmpeg 不会报错**：探测一次后记住结果，合成档自动跳过，站点自带的视频和图片照常发送。需要合成功能时 `apt install ffmpeg` 再重启 Bot 即可。

> **原生和合成各占多少**：`#r18xjjpro` 每次掷一次骰子，`VIDEO_NATIVE_RATE` 就是「发站点自带视频」的概率 —— `0.5` 一半原生一半合成，`1` 只发原生，`0` 只合成。掷中的那一路没东西（站点没这类视频 / 没装 ffmpeg）会自动换另一路兜底，不会空手。<br>
> 合成约 15~25 秒（取决于图片下载速度和 `VIDEO_SYNTH_IMAGES`），原生基本是秒回。

> ⚠️ 该图源为成人向内容，默认只在私聊开放。是否启用、在什么场合启用，由使用者自行判断并承担责任。

### 买家秀（#mjx）的配置要点

`Huitian-mjx.js` 的图源站没有 JSON 接口，插件直接解析网页：随机挑分类 → 随机页 → 随机帖，把这一帖的整组原图（每帖 3~9 张）连同帖子标题打包成一条合并转发发出。

**命令**

| 命令 | 作用 |
|---|---|
| `#mjx` | 随机分类随机一组 |
| `#mjx 分类名` | 指定分类，`美腿` / `美腿秀` / 序号 `2` 都认 |
| `#mjx分类` / `#mjx列表` / `#mjx帮助` | 列出可用分类和用法 |

**几个要点**

- 分类读的是站点首页导航，站点增删分类不用改代码；导航取不到时退回内置的三个分类。分类和各分类页数缓存 `CACHE_HOURS`（默认 6 小时）。
- 每个群 / 私聊会记住最近发过的 `RECENT_SIZE` 帖（默认 60），按帖子和标题双重去重，优先发没发过的；整个分类都发过一轮才会重复。站点有不少「同标题、不同图」的帖子，所以标题也算在内。记录在内存里，重启清零。
- 组里个别图下载失败就跳过，下到几张发几张；一张都没下到才换下一个帖子，最多 `MAX_TRIES` 次（默认 3）。
- 一组最多 `MAX_IMAGES` 张（默认 10，实际每帖不超过 9 张，等于整帖发完），下载并发 `CONCURRENCY`（默认 3）。
- 站点原图多在 1080 宽、200KB 以内，再压一遍只省一两成、小图还会降质，所以**只有原图超过 `SHARP_MAX_BYTES`（默认 1.6MB）才会用 sharp 压缩**，平时原样发。

```yaml
mjx:
  SHARP_MAX_BYTES: 1638400  # 原图超过才压缩
  MAX_TRIES: 3              # 一次指令最多换几个帖子
  MAX_IMAGES: 10            # 一组最多发几张
  CACHE_HOURS: 6            # 分类与页数缓存时长
  RECENT_SIZE: 60           # 每个会话记住最近多少帖，避免重复
```

---

### 发送被平台拦下时（改哈希重投）

图源站扛住了、机器人也发出去了，但平台侧偶尔会把这一批吞掉 —— 回执是空的，或者带个非零
retcode，表现就是那句「本小姐被风控/超时绊了一跤」。平台对图片按 MD5 做风控缓存，同一份字节
反复投会被拦，换账号、换群都不管用。

所有出图 / 发视频的路径都接了 `utils/qq-rehash.js`：首投失败、且判定像平台侧拦截时，把图片
字节改一下再投一次。

> TRSS-Yunzai 的 `e.reply` 发送失败时**不抛异常**，而是返回 `{ error: [...] }`。经 `e.reply` 发送的路径统一走
> `replyOrThrow()`（woc / r18 的 `assertSent()` 也认这个返回值），否则只靠 try/catch 的话重投根本不会触发。改法是往容器里插一段解码器会跳过的元数据，画面像素一个不差：

| 格式 | 改法 | 画质影响 |
| --- | --- | --- |
| JPEG | EOI 前插 COM 注释段 | 无 |
| PNG | IEND 前插 tEXt 块（带正确 CRC） | 无 |
| GIF | trailer 前插注释扩展块 | 无 |
| WEBP | RIFF 尾部追加 chunk 并修正长度 | 无 |
| MP4 | 尾部追加 free box | 无 |

不重编码、不掉画质，只让 MD5 和体积变几十字节。要关就在对应段里写 `SEND_REHASH: false`
（`mys_cos` / `woc` / `xjj` / `xjj_r18` / `mjx` 五段都支持）。改哈希只重投一次，仍失败就走原来的
逐条降级，最后才回那句话。

感知哈希（pHash）那一层这里不处理，那需要真的改像素，属于最后手段。

### 定时撤回（默认关闭）

`woc` / `xjj` / `xjj_r18` / `mjx` 四段各有一组开关，开启后这条指令里机器人发出的消息（提示语、合并转发、
单图、视频）会在设定秒数后自动撤回。只撤机器人自己的消息，不动用户发的指令。

```yaml
mjx:
  RECALL_ENABLE: true   # 开关
  RECALL_DELAY: 60      # 多少秒后撤回

woc:
  RECALL_ENABLE: true       # 普通轮次
  RECALL_DELAY: 60
  RECALL_R18_ENABLE: true   # 掷中 R18 的那一次单独按这两项，不看上面的普通设置
  RECALL_R18_DELAY: 30
```

- 锅巴面板里在对应标签页的「定时撤回」分组，保存即生效。
- QQ 限制：超过 120 秒的消息只有机器人是**群管理 / 群主**才撤得回，私聊撤不回；撤回失败会在日志里给出原因。
- 计时器在内存里，机器人重启会丢掉还没到点的撤回。

## 指令示例

* **早报**：`#今日早报`
* **摸鱼**：`#摸鱼日历`
* **COS**：`#cos` / `#mys cos`
* **指定模式**：`#cos icqq` / `#cos ob` / `#cos auto` / `#cos plain`
* **WOC**：`#woc` / `#卧槽`
* **WOC 视频**：`#woc视频` / `#wocpro`（R18 图源，默认仅私聊，需要 ffmpeg）
* **XJJ 图片**：`#小姐姐` / `#xjj` / `#黑丝` / `#jk` / `#美腿图片`（支持数十种中英分类匹配，混合随机接口）
* **XJJ 视频**：`#小姐姐视频` / `#xjjpro` / `#黑丝视频` / `#鞠婧祎pro` / `#慢摇视频`（聚合多图床与网红分类直连）
* **XJJ-R18 图片**：`#r18xjj` / `#r18xjj 2022.06` / `#r18xjj Calliope`（默认仅私聊，群聊静默不响应）
* **XJJ-R18 视频**：`#r18xjjpro` / `#r18xjjpro 关键词`（原生与合成按 VIDEO_NATIVE_RATE 出片，默认一半一半；群聊静默）
* **买家秀**：`#mjx` / `#mjx 美腿` / `#mjx 制服秀` / `#mjx 3` / `#mjx分类`（整组图 + 帖子标题，合并转发）

## Contributors

- **[OriginSXC](https://github.com/OriginSXC)** —— 项目维护
- **[DeepSeek](https://github.com/deepseek-ai)** —— AI 协作：XJJ R18 扩展的实现、各源取图链路调试与文档撰写

> 提交记录里的贡献者见 [GitHub Contributors](https://github.com/OriginSXC/Huitian-mini/graphs/contributors)。

## 免责声明

* **开源性质**：Huitian-mini 为永久免费项目，基于 **GNU Affero General Public License v3.0** (简称 AGPL v3.0) 协议向公众开放。
* **项目定位**：本项目主要面向 Yunzai-Bot 用户群体，旨在促进内部技术交流与学习。用户在使用过程中应严格遵守 AGPL v3.0 开源协议及当地法律法规。
* **第三方服务**：本项目所引用的第三方 API 均尽力遵循其官方使用准则。开发者不对该等 API 及其内容的合法性、准确性或稳定性作任何形式的担保。用户应自行评估并承担因调用第三方服务而产生的法律及相关风险。
