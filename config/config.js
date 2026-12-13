import fs from 'fs'
import YAML from 'yaml'
import path from 'path'
import _ from 'lodash' // Yunzai 自带 lodash，直接引即可

const pluginName = 'Huitian-mini' // 如果你的文件夹名字不同，请修改这里
const pluginPath = path.join(process.cwd(), 'plugins', pluginName)
const defPath = path.join(pluginPath, 'config', 'default.yaml')
const userPath = path.join(pluginPath, 'config', 'config.yaml')

/** 纯数字串的键按数字写（与手写的 `123456: group` 一致），其余原样 */
const yamlKey = k => (/^\d+$/.test(k) && Number.isSafeInteger(Number(k)) ? Number(k) : k)
const keyOf = pair => String(YAML.isScalar(pair.key) ? pair.key.value : pair.key)

/**
 * 把 value 写到 doc 的 keys 路径上，尽量保留原样式：
 * - 对象：在原映射上逐键增删改，每一项的行尾注释都还在
 * - 其它：换新节点，但沿用原节点的注释、引号风格、flow/block 写法（cron 这类注释写的是旧值，可 dropComment）
 */
function setNode (doc, keys, value, { dropComment = false } = {}) {
  const prev = doc.getIn(keys, true)
  if (_.isPlainObject(value)) {
    const map = YAML.isMap(prev) ? prev : doc.createNode({})
    map.items = map.items.filter(p => Object.prototype.hasOwnProperty.call(value, keyOf(p)))
    for (const [k, v] of Object.entries(value)) {
      const pair = map.items.find(p => keyOf(p) === k)
      if (!pair) map.items.push(doc.createPair(yamlKey(k), v))
      else if (YAML.isScalar(pair.value) && (v === null || typeof v !== 'object')) pair.value.value = v
      else pair.value = doc.createNode(v)
    }
    if (map !== prev) {
      if (prev && !dropComment) { map.comment = prev.comment; map.commentBefore = prev.commentBefore }
      doc.setIn(keys, map)
    }
    return
  }
  const flow = YAML.isCollection(prev)
    ? prev.flow
    : Array.isArray(value) && value.length <= 20 && !value.some(v => v && typeof v === 'object')
  const node = doc.createNode(value, { flow })
  if (prev && !dropComment) {
    node.comment = prev.comment
    node.commentBefore = prev.commentBefore
    node.spaceBefore = prev.spaceBefore
  }
  if (YAML.isScalar(node) && YAML.isScalar(prev) && typeof value === 'string') node.type = prev.type // 沿用原引号风格
  if (YAML.isSeq(node) && YAML.isSeq(prev)) {
    const itemType = prev.items.find(i => YAML.isScalar(i) && typeof i.value === 'string')?.type
    if (itemType) for (const i of node.items) if (YAML.isScalar(i) && typeof i.value === 'string') i.type = itemType
  }
  doc.setIn(keys, node)
}

class Config {
  constructor() {
    this.init()
  }

  // 初始化：检测并自动生成用户配置文件
  init() {
    const configDir = path.join(pluginPath, 'config')
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir)
    }
    // 如果用户配置不存在，而默认配置存在，则复制一份给用户
    if (!fs.existsSync(userPath) && fs.existsSync(defPath)) {
      try {
        fs.copyFileSync(defPath, userPath)
      } catch (err) {
        console.error(`[${pluginName}] 创建默认配置文件失败`, err)
      }
    }
  }

  /**
   * 获取配置参数
   * @param {string} app 模块名，对应 yaml 中的顶层 key (如 'daily', 'mys_cos')
   * @returns {object} 返回合并后的配置对象
   */
  get(app) {
    let defData = {}
    let userData = {}

    try {
      if (fs.existsSync(defPath)) {
        defData = YAML.parse(fs.readFileSync(defPath, 'utf8')) || {}
      }
      if (fs.existsSync(userPath)) {
        userData = YAML.parse(fs.readFileSync(userPath, 'utf8')) || {}
      }
    } catch (e) {
      console.error(`[${pluginName}] YAML 格式解析错误，请检查配置文件:`, e.message)
    }

    // 深合并：以 defData 为基础，userData 中的同名配置会覆盖它。
    // 数组走整体覆盖，不做逐下标合并——否则用户配置 [a, b] 叠在默认 [a, b, c] 上会残留 c，
    // 且用户写 [] 想清空时反而会拿到默认值。
    const config = _.mergeWith({}, defData, userData, (objVal, srcVal) =>
      Array.isArray(srcVal) ? srcVal.slice() : undefined
    )
    
    return app ? (config[app] || {}) : config
  }

  /** 读取 default.yaml 原始对象（只读，永不写回） */
  defaults() {
    if (!fs.existsSync(defPath)) return {}
    try { return YAML.parse(fs.readFileSync(defPath, 'utf8')) || {} }
    catch { return {} }
  }

  /** 读取 config.yaml 原始对象（不与默认值合并） */
  raw() {
    if (!fs.existsSync(userPath)) return {}
    try { return YAML.parse(fs.readFileSync(userPath, 'utf8')) || {} }
    catch { return {} }
  }

  /**
   * 按路径改写用户配置：只写 config.yaml，保留原有注释与没涉及的字段（锅巴面板保存走这里）
   * 不要用 YAML.stringify 整体重写，会丢光注释
   * @param {Array<[string[], any, {dropComment?: boolean}?]>} entries
   *        [[['daily', 'time'], '0 30 9 * * *', { dropComment: true }], ...]
   */
  update(entries) {
    const text = fs.existsSync(userPath) ? fs.readFileSync(userPath, 'utf8') : ''
    const doc = YAML.parseDocument(text)
    if (doc.errors?.length) throw new Error(`config.yaml 解析失败：${doc.errors[0].message}`)
    if (doc.contents == null) doc.contents = doc.createNode({})
    for (const [keys, value, opt] of entries) setNode(doc, keys, value, opt)
    // 列表写成 ['a', 'b']、字符串优先单引号，与手写风格一致；内容没变就不写盘
    const out = doc.toString({ flowCollectionPadding: false, singleQuote: true })
    if (out !== text) fs.writeFileSync(userPath, out)
  }
}

export default new Config()