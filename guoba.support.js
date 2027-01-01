/**
 * 锅巴面板（Guoba-Plugin）支持
 * https://github.com/guoba-yunzai/guoba-plugin
 *
 * 配置分层与插件本体一致：config/default.yaml（随仓库、只读）+ config/config.yaml（用户覆盖）。
 * 面板读的是两者合并后的结果；保存只写 config.yaml，且只写「config.yaml 里已有的字段」
 * 或「与默认值不同的字段」，其余继续跟随 default.yaml。
 *
 * 各功能文件在加载时就把配置读进常量，所以保存后会对改动涉及的功能做一次热重载
 * （与 TRSS 改代码后的热更新同一机制），新配置与定时任务随即生效，无需重启。
 *
 * ⚠ 本插件没有 index.js，Yunzai 会把根目录每个 .js 都当插件加载，对每个导出 `new` 一下。
 *   所以这里的导出一律写成箭头函数（没有 prototype，loader 会直接跳过），不要改成 function 声明。
 */
import _ from 'lodash'
import schedule from 'node-schedule'
import Config from './config/config.js'

const PLUGIN = 'Huitian-mini'

/** 配置段 → 读它的功能文件（热重载用） */
const SECTION_FILES = {
  daily: 'Huitian-mini-daily.js',
  moyu: 'Huitian-mini-moyu.js',
  mys_cos: 'Huitian-mys-cos.js',
  woc: 'Huitian-woc-reborn.js',
  xjj: 'Huitian-xjj.js',
  xjj_r18: 'Huitian-xjj-r18.js',
  mjx: 'Huitian-mjx.js'
}

const RELOAD_TIP = '保存后该功能自动热重载并生效，无需重启（内存里的去重 / 冷却记录会清零）'

/* ======================= schema 小工具 ======================= */
// 每个字段带一个内部 kind，决定读写时怎么转换；发给前端前会剥掉

const tab = label => ({ component: 'SOFT_GROUP_BEGIN', label })
const divider = label => ({ component: 'Divider', label })

const sw = (field, label, help = '') => ({ field, label, bottomHelpMessage: help, component: 'Switch', kind: 'bool' })
const str = (field, label, help = '', placeholder = '') => ({
  field, label, bottomHelpMessage: help, component: 'Input', kind: 'str', componentProps: { placeholder }
})
const num = (field, label, help = '', props = {}) => ({
  field, label, bottomHelpMessage: help, component: 'InputNumber', kind: 'num', componentProps: { min: 0, ...props }
})
const cron = (field, label, help = '') => ({
  field, label, component: 'EasyCron', kind: 'cron',
  bottomHelpMessage: [help, '保存后定时任务立即按新时间重排'].filter(Boolean).join('。'),
  componentProps: { placeholder: '秒 分 时 日 月 周，如 0 30 9 * * *' }
})
const sel = (field, label, options, help = '') => ({
  field, label, bottomHelpMessage: help, component: 'Select', kind: 'str',
  componentProps: { options: options.map(o => (typeof o === 'string' ? { label: o, value: o } : o)) }
})
const tags = (field, label, help = '', kind = 'strList', placeholder = '回车添加') => ({
  field, label, bottomHelpMessage: help, component: 'GTags', kind,
  componentProps: { placeholder, allowAdd: true, allowDel: true }
})
const numTags = (field, label, help = '') => tags(field, label, help, 'numList', '输入数字后回车')
const lines = (field, label, help = '') => ({
  field, label, bottomHelpMessage: help, component: 'InputTextArea', kind: 'lines',
  componentProps: { placeholder: '一行一个', autoSize: { minRows: 3, maxRows: 12 } }
})
const RECALL_HELP = '只撤机器人自己发的提示和图片 / 视频；QQ 限制：超过 120 秒的只有机器人是群管理 / 群主才撤得回，私聊撤不回'
const recall = (sec, label = '定时撤回', prefix = 'RECALL_', help = '开启后本功能发出的消息会在下面设定的秒数后自动撤回') => [
  sw(`${sec}.${prefix}ENABLE`, label, help),
  num(`${sec}.${prefix}DELAY`, '撤回延时(秒)', RECALL_HELP, { min: 1, max: 3600 })
]
const groups = (field, label = '推送群') => tags(field, label, '推送目标群号，回车添加；留空则不注册定时任务', 'strList', '请输入群号')

const PICK_ORDER = [
  { label: '随机 (random)', value: 'random' },
  { label: '按原顺序 (order)', value: 'order' },
  { label: '倒序 (reverse)', value: 'reverse' }
]
const WOC_SOURCES = ['main', 'coserlab', 'mikagogo', '4khd', '4kup', 'coserslove']
const weights = (field, label, help) => ({
  field, label, bottomHelpMessage: help, component: 'GSubForm', kind: 'weights',
  componentProps: {
    multiple: true,
    modalProps: { title: label, width: 520 },
    schemas: [
      { field: 'source', label: '图源', component: 'Select', required: true, componentProps: { options: WOC_SOURCES.map(v => ({ label: v, value: v })) } },
      { field: 'weight', label: '权重', component: 'InputNumber', required: true, componentProps: { min: 0, placeholder: '0 = 只兜底' } }
    ]
  }
})

/* ======================= 配置项 ======================= */

const SCHEMAS = [
  /* ---------------- 每日早报 ---------------- */
  tab('每日早报'),
  divider('每日早报推送'),
  sw('daily.isAutoPush', '定时推送'),
  cron('daily.time', '推送时间', '默认每天 09:30'),
  groups('daily.groupList'),

  /* ---------------- 摸鱼日历 ---------------- */
  tab('摸鱼日历'),
  divider('摸鱼日历推送'),
  sw('moyu.isAutoPush', '定时推送'),
  cron('moyu.time', '推送时间', '默认每天 09:00'),
  groups('moyu.groupList'),

  /* ---------------- 米游社 COS ---------------- */
  tab('米游社 COS'),
  divider('定时推送'),
  cron('mys_cos.AUTO_CRON', '推送时间', '默认每天 12:08:30'),
  {
    field: 'mys_cos.POSTLIST',
    label: '推送目标',
    bottomHelpMessage: '定时推送发往哪些群 / 好友；留空则不注册定时任务',
    component: 'GSubForm',
    kind: 'postlist',
    componentProps: {
      multiple: true,
      modalProps: { title: '推送目标', width: 520 },
      schemas: [
        { field: 'id', label: '群号 / QQ 号', component: 'Input', required: true },
        {
          field: 'type', label: '类型', component: 'Select', required: true,
          componentProps: { options: [{ label: '群聊', value: 'group' }, { label: '私聊', value: 'private' }] }
        }
      ]
    }
  },
  divider('发送方式'),
  sel('mys_cos.SEND_MODE_DEFAULT', '默认发送方式', [
    { label: '合并转发 (forward-icqq)', value: 'forward-icqq' },
    { label: '合并转发 (forward-onebot)', value: 'forward-onebot' },
    { label: '自动选择 (forward-auto)', value: 'forward-auto' },
    { label: '逐张单发 (plain)', value: 'plain' }
  ]),
  sw('mys_cos.ALLOW_CMD_SWITCH_MODE', '允许指令切换发送方式', '开启后指令里可带 ob / icqq / auto / plain 临时指定'),
  sw('mys_cos.SEND_REHASH', '被拦截时改哈希重投', '发送被 QQ 按图片 MD5 拦下时，改哈希（像素不变）重投一次'),
  num('mys_cos.MAX_TOTAL', '每次最多张数', '', { min: 1 }),
  num('mys_cos.BATCH_SIZE', '每批张数', '每条合并转发 / 每批发送的图片数', { min: 1 }),
  num('mys_cos.DELAY_MS', '批间隔(毫秒)', '', { step: 100 }),
  sw('mys_cos.HEADER_IN_EACH_BATCH', '每批都带标题'),
  sw('mys_cos.SIZE_TIPS', '提示原图大小'),
  num('mys_cos.SIZE_MB_TIP', '大图提示阈值(MB)'),
  divider('下载'),
  num('mys_cos.API_TIMEOUT_MS', '帖子列表超时(毫秒)', '单次超时，失败自动重试 3 次', { step: 1000 }),
  num('mys_cos.IMG_TIMEOUT_MS', '单张图片超时(毫秒)', '', { step: 1000 }),
  num('mys_cos.IMG_CONCURRENCY', '下载并发', '同时处理几张图', { min: 1 }),
  divider('Sharp 压缩'),
  sw('mys_cos.SHARP_ENABLE', '启用 Sharp 压缩', '未安装 sharp 时自动跳过'),
  sel('mys_cos.SHARP_OUTPUT_FORMAT', '输出格式', ['webp', 'jpeg']),
  num('mys_cos.SHARP_QUALITY_START', '起始质量', '', { min: 1, max: 100 }),
  num('mys_cos.SHARP_QUALITY_MIN', '最低质量', '体积超限时逐档降质，最低到这里', { min: 1, max: 100 }),
  num('mys_cos.SHARP_MAX_WIDTH', '最大宽度(px)'),
  num('mys_cos.SHARP_MAX_HEIGHT', '最大高度(px)'),
  sw('mys_cos.SHARP_CROP_TO_RATIO', '裁成固定比例'),
  num('mys_cos.SHARP_TARGET_RATIO', '目标宽高比', '宽 / 高，0.75 即 3:4', { step: 0.05, max: 10 }),
  sel('mys_cos.SHARP_POSITION', '裁剪重心', ['attention', 'entropy', 'centre', 'top', 'bottom', 'left', 'right'], 'attention / entropy 为智能识别主体'),
  num('mys_cos.SHARP_MAX_BYTES', '单张体积上限(字节)', '默认 1677722 ≈ 1.6MB', { step: 102400 }),
  sw('mys_cos.SHARP_PROGRESSIVE_JPG', '渐进式 JPEG'),

  /* ---------------- 卧槽图片 ---------------- */
  tab('卧槽图片 (woc)'),
  divider('发送'),
  sw('woc.SEND_REHASH', '被拦截时改哈希重投', '发送被 QQ 按图片 MD5 拦下时，改哈希（像素不变）重投一次'),
  num('woc.MAX_TOTAL', '每次最多张数', '', { min: 1 }),
  num('woc.BATCH_SIZE', '每批张数', '', { min: 1 }),
  num('woc.DELAY_MS', '批间隔(毫秒)', '', { step: 100 }),
  sw('woc.PREFER_ICQQ_FORWARD', '优先 icqq 合并转发'),
  sw('woc.FORCE_BASE64', '强制 Base64 发送', '图床风控严时打开，由机器人下载后再发'),
  sw('woc.USE_SHARP', '启用 Sharp 压缩'),
  num('woc.JPEG_WIDTH', 'JPEG 宽度(px)'),
  num('woc.JPEG_QUALITY', 'JPEG 质量', '', { min: 1, max: 100 }),
  sw('woc.FAIL_LINK_ONLY_WHEN_EMPTY', '全失败时才发降级链接', '已发出图片就不再刷链接'),
  divider('定时撤回'),
  ...recall('woc'),
  ...recall('woc', 'R18 轮次定时撤回', 'RECALL_R18_', '掷中 R18 的那一次按这两项撤回，不看上面的普通设置'),
  divider('下载与重试'),
  num('woc.FETCH_TIMEOUT_MS', '下载超时(毫秒)', '', { step: 1000 }),
  num('woc.API_TIMEOUT_MS', '图源接口超时(毫秒)', '超时即切下一个源', { step: 1000 }),
  num('woc.DOWNLOAD_RETRY', '单张重试次数', '只对 429 / 408 / 5xx / 超时重试；404、403 直接放弃'),
  num('woc.DOWNLOAD_RETRY_DELAY_MS', '重试基础退避(毫秒)', '指数增长 + 抖动；服务端给了 Retry-After 优先听它的', { step: 100 }),
  num('woc.DOWNLOAD_GAP_MS', '图间隔(毫秒)', '全局默认；各源可单独覆盖', { step: 50 }),
  num('woc.REFILL_BUDGET', '单次最多下载尝试', '死链会一直换下一张，这是安全上限', { min: 1 }),
  num('woc.GROUP_RETRY', '整组死链时换组次数'),
  num('woc.POOL_REBUILD', '整池失效时重抓次数'),
  num('woc.DEAD_STREAK', '连续死链判整组失效', '', { min: 1 }),
  num('woc.LIMIT_STREAK', '连续限流才放弃', '', { min: 1 }),
  sw('woc.DROP_DEAD_IMAGES', '剔除死链', '404 / 410 直接剔除，不再降级发链接'),
  numTags('woc.DEAD_STATUS', '视为永久失效的状态码', '429 / 超时不算'),
  sw('woc.BYPASS_PHOTON', '绕过 Photon 图片代理', '还原成源站直链，避开代理永久 429'),
  divider('R18'),
  sw('woc.R18_ENABLE', 'R18 总开关', '关闭时各源只用非 R18 分类'),
  sw('woc.R18_PRIVATE_ONLY', 'R18 仅私聊', '开启后群聊自动降级为非 R18'),
  num('woc.R18_RATE', 'R18 出图概率', '0~1，允许 R18 的场合每次按此概率出 R18；0 等于关闭', { step: 0.05, max: 1 }),
  sel('woc.R18_PICK_ORDER', 'R18 组内取图顺序', PICK_ORDER),
  sel('woc.PICK_ORDER', '普通组内取图顺序', PICK_ORDER),
  divider('图源选取'),
  {
    field: 'woc.SOURCE_ORDER',
    label: '候选图源',
    bottomHelpMessage: '不勾选即不用该源；「按顺序」时按这里的先后依次尝试',
    component: 'Select',
    kind: 'strList',
    componentProps: { mode: 'multiple', options: WOC_SOURCES.map(v => ({ label: v, value: v })) }
  },
  sel('woc.SOURCE_PICK', '选源方式', [{ label: '随机 (random)', value: 'random' }, { label: '按顺序 (order)', value: 'order' }]),
  sw('woc.FALLBACK_ENABLE', '源挂了换下一个', '关闭则只试随机挑中的一个'),
  num('woc.SOURCE_FAIL_COOLDOWN', '失败源冷却(秒)', '冷却期内排到最后，全挂时仍兜底；0 = 不冷却', { step: 60 }),
  weights('woc.SOURCE_WEIGHTS', '选源权重', '数字越大越容易抽中，未列出的为 1；0 = 平时不抽，只兜底'),
  weights('woc.SOURCE_WEIGHTS_R18', 'R18 选源权重', 'R18 轮次优先用这组权重'),
  divider('main 源'),
  str('woc.SNZ_BASE', '接口地址'),
  num('woc.SNZ_DOWNLOAD_GAP_MS', '图间隔(毫秒)', '', { step: 50 }),
  divider('coserlab 源'),
  sw('woc.COSERLAB_ENABLE', '启用'),
  str('woc.COSERLAB_BASE', '接口地址'),
  numTags('woc.COSERLAB_CATEGORIES', '分类 ID', '每次随机取一个'),
  str('woc.COSERLAB_REFERER', 'Referer'),
  num('woc.COSERLAB_POSTS_PER_PAGE', '每页帖子数', '', { min: 1 }),
  num('woc.COSERLAB_DOWNLOAD_GAP_MS', '图间隔(毫秒)', '', { step: 50 }),
  sw('woc.COSERLAB_FULL_SIZE', '取原图', '去掉 -scaled 后缀'),
  divider('mikagogo 源'),
  sw('woc.MIKAGOGO_ENABLE', '启用', '还需在「候选图源」里勾选才会用到'),
  str('woc.MIKAGOGO_BASE', '接口地址'),
  num('woc.MIKAGOGO_CATEGORY', '分类 ID'),
  num('woc.MIKAGOGO_POSTS_PER_PAGE', '每页帖子数', '', { min: 1 }),
  num('woc.MIKAGOGO_DOWNLOAD_GAP_MS', '图间隔(毫秒)', '', { step: 50 }),
  divider('4khd 源'),
  sw('woc.KHD_ENABLE', '启用'),
  tags('woc.KHD_BASES', '接口地址', '主地址被挡时依次换下一个'),
  numTags('woc.KHD_CATEGORIES', '分类 ID（普通）'),
  numTags('woc.KHD_CATEGORIES_R18', '分类 ID（R18）', 'R18 开启时才并入'),
  str('woc.KHD_REFERER', 'Referer'),
  num('woc.KHD_POSTS_PER_PAGE', '每页帖子数', '', { min: 1 }),
  num('woc.KHD_DOWNLOAD_GAP_MS', '图间隔(毫秒)', '', { step: 50 }),
  str('woc.KHD_IMG_SIZE', '取图尺寸', 's0 = 原图'),
  divider('4kup 源'),
  sw('woc.KUP_ENABLE', '启用'),
  str('woc.KUP_BASE', '接口地址'),
  numTags('woc.KUP_CATEGORIES', '分类 ID（普通）'),
  numTags('woc.KUP_CATEGORIES_R18', '分类 ID（R18）', 'R18 开启时才并入'),
  numTags('woc.KUP_EXCLUDE_CATEGORIES', '排除的分类 ID', '接口层直接排掉（如 AI 图分类）'),
  str('woc.KUP_REFERER', 'Referer'),
  num('woc.KUP_POSTS_PER_PAGE', '每页帖子数', '', { min: 1 }),
  num('woc.KUP_DOWNLOAD_GAP_MS', '图间隔(毫秒)', '', { step: 50 }),
  str('woc.KUP_IMG_SIZE', '取图尺寸', 's0 = 原图'),
  num('woc.KUP_MAX_AGE_DAYS', '帖子最大天数', '更早的帖子图已被清；0 = 不限'),
  divider('coserslove 源（仅 R18）'),
  sw('woc.COSERSLOVE_ENABLE', '启用', '站点没有分级，只在 R18 轮次使用；#woc视频 也来自这里'),
  str('woc.COSERSLOVE_BASE', '站点地址'),
  tags('woc.COSERSLOVE_CATEGORIES', '分类', '分类页网址里的拼音，每次随机取一个'),
  tags('woc.COSERSLOVE_BLOCK_TAGS', '跳过的标签', '标签页网址里的拼音；带这些标签的图集和视频不要'),
  num('woc.COSERSLOVE_ALBUMS', '每次抓几组', '', { min: 1 }),
  sel('woc.COSERSLOVE_IMG_SIZE', '取图尺寸', [{ label: '800 宽 (md)', value: 'md' }, { label: '1200 宽 (lg)', value: 'lg' }, { label: '1920 宽 (xl)', value: 'xl' }]),
  num('woc.COSERSLOVE_DOWNLOAD_GAP_MS', '图间隔(毫秒)', '', { step: 50 }),
  divider('#woc视频'),
  sw('woc.VIDEO_ENABLE', '启用', '需要 ffmpeg，并打开 R18 总开关'),
  sw('woc.VIDEO_PRIVATE_ONLY', '仅私聊', '关闭后跟随「R18 仅私聊」'),
  num('woc.VIDEO_MAX_SECONDS', '最长时长(秒)', '', { min: 10, step: 10 }),
  num('woc.VIDEO_MAX_BYTES', '体积上限(字节)', '超过就降清晰度，还超就换一条', { step: 1048576 }),
  num('woc.VIDEO_HEIGHT', '清晰度上限', '480 / 720 / 1080', { min: 240 }),
  sw('woc.VIDEO_H264', '转成 H.264', '关掉出片更快，但部分设备会黑屏'),
  num('woc.VIDEO_TIMEOUT_MS', '单步超时(毫秒)', '', { step: 1000 }),
  str('woc.FFMPEG_PATH', 'ffmpeg 路径'),

  /* ---------------- 小姐姐 ---------------- */
  tab('小姐姐 (xjj)'),
  divider('发送'),
  sw('xjj.SEND_REHASH', '被拦截时改哈希重投', '发送被 QQ 按图片 MD5 拦下时，改哈希（像素不变）重投一次'),
  num('xjj.IMG_COUNT_MIN', '每次最少张数', '', { min: 1 }),
  num('xjj.IMG_COUNT_MAX', '每次最多张数', '', { min: 1 }),
  num('xjj.BATCH_SIZE', '每批张数', '', { min: 1 }),
  sw('xjj.USE_SHARP', '启用 Sharp 压缩'),
  num('xjj.SHARP_QUALITY', '压缩质量', '', { min: 1, max: 100 }),
  num('xjj.SHARP_WIDTH', '压缩宽度(px)'),
  divider('定时撤回'),
  ...recall('xjj'),
  divider('下载'),
  num('xjj.FETCH_TIMEOUT', '接口超时(毫秒)', '', { step: 1000 }),
  num('xjj.DOWNLOAD_TIMEOUT', '下载超时(毫秒)', '', { step: 1000 }),
  num('xjj.SOURCE_COOLDOWN_MIN', '失败图源冷却(分钟)', '连续失败翻倍，最长 6 小时；冷却中的只在其它源全挂时兜底'),
  tags('xjj.DISABLED_SOURCES', '停用的图片源', '自己网络连不上的源，写 xxapi / imgapi / 3650000，或单个如 yujn:tui.php'),
  num('xjj.VIDEO_MAX_TRIES', '视频死链最多换几条', '', { min: 1 }),

  /* ---------------- 小姐姐 R18 ---------------- */
  tab('小姐姐 R18'),
  divider('开关与指令'),
  sw('xjj_r18.ENABLE', '启用'),
  str('xjj_r18.CMD_PREFIX', '指令前缀', '如 r18xjj → #r18xjj（图片）、#r18xjjpro（视频）', 'r18xjj'),
  sw('xjj_r18.PRIVATE_ONLY', '仅私聊'),
  sw('xjj_r18.GROUP_SILENT', '群里静默', '仅私聊时，群里完全不接话；关闭则回一句提示'),
  sw('xjj_r18.SEND_REHASH', '被拦截时改哈希重投'),
  str('xjj_r18.BASE_URL', '图源地址'),
  divider('定时撤回'),
  ...recall('xjj_r18'),
  divider('图片'),
  num('xjj_r18.IMG_COUNT_MIN', '每次最少张数', '', { min: 1 }),
  num('xjj_r18.IMG_COUNT_MAX', '每次最多张数', '', { min: 1 }),
  num('xjj_r18.BATCH_SIZE', '每批张数', '同时也是下载并发', { min: 1 }),
  num('xjj_r18.DELAY_MS', '批间隔(毫秒)', '', { step: 100 }),
  sel('xjj_r18.PICK_ORDER', '取图顺序', PICK_ORDER),
  sw('xjj_r18.USE_SHARP', '启用 Sharp 压缩'),
  num('xjj_r18.SHARP_QUALITY', '压缩质量', '', { min: 1, max: 100 }),
  num('xjj_r18.SHARP_WIDTH', '压缩宽度(px)'),
  num('xjj_r18.SHARP_MAX_BYTES', '单张体积上限(字节)', '超过就再压一档', { step: 102400 }),
  divider('下载'),
  num('xjj_r18.FETCH_TIMEOUT', '页面超时(毫秒)', '', { step: 1000 }),
  num('xjj_r18.DOWNLOAD_TIMEOUT', '下载超时(毫秒)', '', { step: 1000 }),
  num('xjj_r18.DOWNLOAD_RETRY', '重试次数', '仅对 429 / 408 / 5xx / 超时重试'),
  num('xjj_r18.DOWNLOAD_GAP_MS', '图间隔(毫秒)', '', { step: 50 }),
  num('xjj_r18.REFILL_BUDGET', '单次最多下载尝试', '', { min: 1 }),
  divider('目录索引'),
  num('xjj_r18.INDEX_TTL_HOURS', '索引缓存(小时)'),
  num('xjj_r18.INDEX_MAX_MONTHS', '只索引最近几个月', '0 = 全部'),
  num('xjj_r18.INDEX_CONCURRENCY', '索引并发', '', { min: 1 }),
  num('xjj_r18.INDEX_GAP_MS', '索引间隔(毫秒)', '', { step: 50 }),
  num('xjj_r18.SET_MEDIA_TTL_MIN', '套图缓存(分钟)'),
  num('xjj_r18.SET_CACHE_MAX', '套图缓存上限'),
  divider('视频'),
  sw('xjj_r18.VIDEO_ENABLE', '启用视频'),
  sw('xjj_r18.VIDEO_SYNTH', '合成幻灯片视频', '需要 ffmpeg；缺失时静默降级'),
  num('xjj_r18.VIDEO_NATIVE_RATE', '原生视频占比', '0~1：0.5 = 一半一半；1 = 只发原生；0 = 只合成', { step: 0.1, max: 1 }),
  num('xjj_r18.VIDEO_SYNTH_IMAGES', '合成用图张数', '', { min: 1 }),
  num('xjj_r18.VIDEO_SEC_PER_IMG', '每张停留(秒)', '', { min: 1 }),
  num('xjj_r18.VIDEO_WIDTH', '视频宽(px)'),
  num('xjj_r18.VIDEO_HEIGHT', '视频高(px)'),
  num('xjj_r18.VIDEO_FPS', '帧率', '', { min: 1, max: 60 }),
  sel('xjj_r18.VIDEO_PRESET', '编码速度', ['veryfast', 'superfast', 'ultrafast'], '越快画质越糊'),
  str('xjj_r18.FFMPEG_PATH', 'ffmpeg 路径', '', 'ffmpeg'),
  sw('xjj_r18.FFMPEG_QUIET', 'ffmpeg 静默'),
  num('xjj_r18.VIDEO_TIMEOUT_MS', '视频超时(毫秒)', '', { step: 1000 }),
  num('xjj_r18.MAX_VIDEO_BYTES', '视频体积上限(字节)', '', { step: 1048576 }),
  num('xjj_r18.VIDEO_PREFER_BYTES', '视频首选体积(字节)', '', { step: 1048576 }),
  lines('xjj_r18.VIDEO_SEEDS', '静态视频种子', '站点视频路径，一行一个'),

  /* ---------------- 买家秀 ---------------- */
  tab('买家秀 (mjx)'),
  divider('发送'),
  sw('mjx.SEND_REHASH', '被拦截时改哈希重投'),
  num('mjx.MAX_IMAGES', '一组最多张数', '通常整帖发完', { min: 1 }),
  num('mjx.BATCH_SIZE', '每条合并转发张数', '超出分条发', { min: 1 }),
  num('mjx.DELAY_MS', '分条间隔(毫秒)', '', { step: 100 }),
  num('mjx.RECENT_SIZE', '去重记忆条数', '每个群 / 私聊记住最近发过的多少帖，优先发没发过的'),
  num('mjx.PICK_PAGES', '找新帖最多翻几页', '', { min: 1 }),
  num('mjx.MAX_TRIES', '换帖次数上限', '帖子没图或下不动时最多换几个', { min: 1 }),
  divider('定时撤回'),
  ...recall('mjx'),
  divider('下载与压缩'),
  str('mjx.BASE_URL', '图源地址'),
  num('mjx.FETCH_TIMEOUT', '页面超时(毫秒)', '', { step: 1000 }),
  num('mjx.DOWNLOAD_TIMEOUT', '下载超时(毫秒)', '', { step: 1000 }),
  num('mjx.CONCURRENCY', '下载并发', '', { min: 1 }),
  num('mjx.CACHE_HOURS', '列表缓存(小时)'),
  sw('mjx.USE_SHARP', '启用 Sharp 压缩'),
  num('mjx.SHARP_MAX_BYTES', '压缩阈值(字节)', '原图超过这么大才压缩', { step: 102400 }),
  num('mjx.SHARP_QUALITY', '压缩质量', '', { min: 1, max: 100 }),
  num('mjx.SHARP_WIDTH', '压缩宽度(px)')
]

const FIELDS = SCHEMAS.filter(s => s.field)
// 发给前端的 schema 不带内部 kind；每个分组第一个字段的说明后补上热重载提示
const PUBLIC_SCHEMAS = []
let tipPending = false
for (const { kind, ...s } of SCHEMAS) {
  if (s.component === 'SOFT_GROUP_BEGIN') tipPending = true
  else if (s.field && tipPending) {
    s.bottomHelpMessage = [s.bottomHelpMessage, RELOAD_TIP].filter(Boolean).join('。')
    tipPending = false
  }
  PUBLIC_SCHEMAS.push(s)
}

/* ======================= 读写转换 ======================= */

/** node-schedule 认 `?`，锅巴的 EasyCron 不认，展示时换成等价的 `*` */
const quartzToGuoba = v => String(v ?? '').trim().split(/\s+/).filter(Boolean)
  .map(p => (p === '?' ? '*' : p)).join(' ')

function cronValid (expr) {
  const spec = expr.split(/\s+/).slice(0, 6).join(' ')
  try {
    const job = schedule.scheduleJob(spec, () => {})
    if (!job) return false
    job.cancel()
    return true
  } catch { return false }
}

/** 存储值 → 表单值 */
function toForm (kind, v) {
  switch (kind) {
    case 'cron': return quartzToGuoba(v)
    case 'strList': return (Array.isArray(v) ? v : []).map(String)
    case 'numList': return (Array.isArray(v) ? v : []).map(String)
    case 'lines': return (Array.isArray(v) ? v : []).join('\n')
    case 'postlist': return Object.entries(v || {}).map(([id, type]) => ({ id: String(id), type }))
    case 'weights': return Object.entries(v || {}).map(([source, weight]) => ({ source, weight }))
    default: return v
  }
}

/** 表单值 → 存储值；返回 { value } 或 { error } 或 {}（跳过） */
function fromForm (kind, raw, field) {
  switch (kind) {
    case 'bool': return { value: raw === true || raw === 'true' }
    case 'num': {
      if (raw === '' || raw == null) return {}
      const n = Number(raw)
      return Number.isFinite(n) ? { value: n } : { error: `${field} 不是数字：${raw}` }
    }
    case 'cron': return { value: String(raw ?? '').trim() }
    case 'str': return { value: raw == null ? '' : String(raw).trim() }
    case 'strList': {
      const list = Array.isArray(raw) ? raw : String(raw ?? '').split(/[,，\s]+/)
      return { value: [...new Set(list.map(v => String(v).trim()).filter(Boolean))] }
    }
    case 'numList': {
      const list = (Array.isArray(raw) ? raw : String(raw ?? '').split(/[,，\s]+/)).map(v => String(v).trim()).filter(Boolean)
      const bad = list.filter(v => !Number.isFinite(Number(v)))
      if (bad.length) return { error: `${field} 只能填数字：${bad.join('、')}` }
      return { value: [...new Set(list.map(Number))] }
    }
    case 'lines': {
      const list = Array.isArray(raw) ? raw : String(raw ?? '').split(/\r?\n/)
      return { value: list.map(v => String(v).trim()).filter(Boolean) }
    }
    case 'postlist': {
      const out = {}
      for (const row of Array.isArray(raw) ? raw : []) {
        const id = String(row?.id ?? '').trim()
        if (!id) continue
        if (!['group', 'private'].includes(row?.type)) return { error: `推送目标 ${id} 的类型必须是群聊或私聊` }
        out[id] = row.type
      }
      return { value: out }
    }
    case 'weights': {
      const out = {}
      for (const row of Array.isArray(raw) ? raw : []) {
        if (!row?.source) continue
        const w = Number(row.weight)
        if (!Number.isFinite(w) || w < 0) return { error: `${field} 里 ${row.source} 的权重必须是非负数` }
        out[row.source] = w
      }
      return { value: out }
    }
    default: return { value: raw }
  }
}

/** 锅巴提交的是 { 'daily.time': '...' } 这种扁平键，也兼容嵌套对象 */
function submitted (data, field) {
  if (Object.prototype.hasOwnProperty.call(data, field)) return { has: true, value: data[field] }
  const value = _.get(data, field)
  return { has: value !== undefined, value }
}

/** 比较时把 POSTLIST 这类对象的键统一成字符串（YAML 里数字键解析出来也是字符串，这里只是保险） */
const same = (a, b) => _.isEqual(JSON.parse(JSON.stringify(a ?? null)), JSON.parse(JSON.stringify(b ?? null)))

export const getConfigData = () => {
  const merged = Config.get()
  const out = {}
  for (const { field, kind } of FIELDS) _.set(out, field, toForm(kind, _.get(merged, field)))
  return out
}

/** 把面板提交的数据算成要写进 config.yaml 的条目；有错误时返回 errors，不写盘 */
export const planUpdate = (data = {}) => {
  const def = Config.defaults()
  const user = Config.raw()
  const merged = Config.get()
  const entries = []
  const errors = []

  for (const { field, kind } of FIELDS) {
    const { has, value: raw } = submitted(data, field)
    if (!has) continue
    const r = fromForm(kind, raw, field)
    if (r.error) { errors.push(r.error); continue }
    if (!('value' in r)) continue
    let value = r.value

    if (kind === 'cron') {
      const current = _.get(merged, field)
      if (value === quartzToGuoba(current)) value = current // 没改：保留原写法（含 ?）
      else if (!value) { errors.push(`${field} 不能为空`); continue }
      else if (!cronValid(value)) { errors.push(`${field} 不是有效的 cron：${value}`); continue }
    }

    const inUser = _.has(user, field)
    if (inUser && same(_.get(user, field), value)) continue
    if (!inUser && same(_.get(def, field), value)) continue // 等于默认值且原本没覆盖：不写，继续跟随默认
    entries.push([field.split('.'), value, { dropComment: kind === 'cron' }])
  }

  // 跨字段检查
  const next = _.cloneDeep(merged)
  for (const [k, v] of entries) _.set(next, k, v)
  for (const sec of ['xjj', 'xjj_r18']) {
    if (Number(next[sec]?.IMG_COUNT_MIN) > Number(next[sec]?.IMG_COUNT_MAX)) errors.push(`${sec} 每次最少张数不能大于最多张数`)
  }
  if (!next.woc?.SOURCE_ORDER?.length) errors.push('woc 候选图源至少保留一个')
  if (!String(next.xjj_r18?.CMD_PREFIX ?? '').trim()) errors.push('xjj_r18 指令前缀不能为空')
  for (const [sec, prefix] of [['woc', 'RECALL_'], ['woc', 'RECALL_R18_'], ['xjj', 'RECALL_'], ['xjj_r18', 'RECALL_'], ['mjx', 'RECALL_']]) {
    const on = next[sec]?.[`${prefix}ENABLE`]
    const delay = Number(next[sec]?.[`${prefix}DELAY`])
    if (on && !(delay >= 1)) errors.push(`${sec}.${prefix}DELAY 开启撤回时延时至少 1 秒`)
  }

  return { entries, errors }
}

/** 热重载改动涉及的功能文件（TRSS 热更新同款：重新 import + 重建定时任务） */
async function reloadSections (sections) {
  const files = [...new Set(sections)].map(s => SECTION_FILES[s]).filter(Boolean)
  if (!files.length) return { ok: [], failed: [] }
  let loader
  try { ({ default: loader } = await import('../../lib/plugins/loader.js')) } catch {}
  if (typeof loader?.changePlugin !== 'function') return { ok: [], failed: files, unsupported: true }
  const ok = []; const failed = []
  for (const f of files) {
    try { await loader.changePlugin(`${PLUGIN}/${f}`); ok.push(f) } catch (err) {
      failed.push(f)
      logger.error(`[${PLUGIN}] 热重载 ${f} 失败: ${err?.message || err}`)
    }
  }
  logger.mark(`[${PLUGIN}] 锅巴保存后已热重载：${ok.join('、') || '无'}`)
  return { ok, failed }
}

export const supportGuoba = () => ({
  pluginInfo: {
    name: PLUGIN,
    title: '回天 mini',
    author: '@OriginSXC',
    authorLink: 'https://github.com/OriginSXC',
    link: 'https://github.com/OriginSXC/Huitian-mini',
    isV3: true,
    isV2: false,
    showInMenu: 'auto',
    description: '早报 / 摸鱼日历 / 米游社 COS / 图片类小功能合集，支持定时推送',
    icon: 'mdi:image-multiple-outline',
    iconColor: '#e07a5f'
  },
  configInfo: {
    schemas: PUBLIC_SCHEMAS,
    getConfigData,
    async setConfigData (data, { Result }) {
      try {
        const { entries, errors } = planUpdate(data)
        if (errors.length) return Result.error(`保存失败：${errors.join('；')}`)
        if (!entries.length) return Result.ok({}, '配置无变化')
        Config.update(entries)
        const r = await reloadSections(entries.map(([k]) => k[0]))
        if (r.unsupported) return Result.ok({}, '保存成功，当前框架不支持热重载，重启后生效')
        if (r.failed.length) return Result.ok({}, `保存成功，但 ${r.failed.join('、')} 热重载失败，请重启后生效`)
        return Result.ok({}, '保存成功，已即时生效')
      } catch (err) {
        logger.error(`[${PLUGIN}] 锅巴保存配置失败: ${err.stack || err.message}`)
        return Result.error(`保存失败：${err.message}`)
      }
    }
  }
})
