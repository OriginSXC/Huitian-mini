import plugin from '../../lib/plugins/plugin.js'
import fetch from 'node-fetch'
import https from 'https'
import Config from './config/config.js'
import { senderOf } from './utils/botcompat.js'
import { rehashNodes, looksLikeQQBlock, replyOrThrow } from './utils/qq-rehash.js'

// ====== 读取 YAML 配置 ======
const cfg = Config.get('mjx')
const SEND_REHASH      = cfg.SEND_REHASH ?? true
const BASE_URL         = String(cfg.BASE_URL || 'https://ikmjx.com').replace(/\/+$/, '')
const USE_SHARP        = cfg.USE_SHARP ?? true
const SHARP_QUALITY    = cfg.SHARP_QUALITY || 80
const SHARP_WIDTH      = cfg.SHARP_WIDTH || 1080
const SHARP_MAX_BYTES  = cfg.SHARP_MAX_BYTES || 1638400  // 原图超过这么大才压缩
const FETCH_TIMEOUT    = cfg.FETCH_TIMEOUT || 10000
const DOWNLOAD_TIMEOUT = cfg.DOWNLOAD_TIMEOUT || 20000
const MAX_TRIES        = cfg.MAX_TRIES || 3          // 一次指令最多换几个帖子
const MAX_IMAGES       = cfg.MAX_IMAGES || 10        // 一组最多发几张（站点每帖 3~9 张）
const CONCURRENCY      = cfg.CONCURRENCY || 3        // 同时下载几张
const BATCH_SIZE       = cfg.BATCH_SIZE || 10        // 每条合并转发几张，超出分条发
const DELAY_MS         = cfg.DELAY_MS || 1000        // 分条发送间隔
const CACHE_HOURS      = cfg.CACHE_HOURS || 6        // 分类列表 / 页数缓存多久
// ===========================================

// 站点导航抓不到时用的兜底分类（ThinkCMF 的 term id）
const FALLBACK_CATEGORIES = [
  { id: 1, name: '美胸秀' },
  { id: 2, name: '美腿秀' },
  { id: 3, name: '制服秀' }
]

// 别换成完整的 Chrome UA：站点挂在 Cloudflare 后面，浏览器 UA 却不带 client hints / JS
// 会被当成伪装浏览器，直接 403「Just a moment...」挑战页；短 UA 反而放行
const UA = 'Mozilla/5.0'
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 4 })

async function getSegment() {
  if (global.segment) return global.segment
  try { const m = await import('icqq'); return m.segment } catch {}
  const m = await import('oicq'); return m.segment
}

let sharpLib
async function loadSharp() {
  if (!USE_SHARP) return null
  if (sharpLib === undefined) {
    try { sharpLib = (await import('sharp')).default }
    catch { sharpLib = null; Bot?.logger?.warn?.('[mjx] 未找到 sharp，图片将不压缩直接发送') }
  }
  return sharpLib
}

const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min
const pickOne = (arr) => arr[randInt(0, arr.length - 1)]
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

// 限并发 map，结果顺序与输入一致
async function mapLimit(list, limit, fn) {
  const out = new Array(list.length)
  let next = 0
  const worker = async () => { while (next < list.length) { const i = next++; out[i] = await fn(list[i], i) } }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), list.length) }, worker))
  return out
}

function errText(err) {
  if (err instanceof Error) return err.message
  try { return JSON.stringify(err) } catch { return String(err) }
}

const decodeHtml = (s) => String(s || '')
  .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim()

async function request(url, timeoutMs) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      agent: url.startsWith('https:') ? httpsAgent : undefined,
      headers: { 'User-Agent': UA, Referer: `${BASE_URL}/` }
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res
  } finally { clearTimeout(t) }
}

const fetchHtml = async (url) => (await request(url, FETCH_TIMEOUT)).text()

// 按文件头认图片：站点出错时返回的是 HTML，原样发出去 QQ 会报错
function isImageBuffer(buf) {
  if (!buf || buf.length < 1024) return false
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true
  if (buf.readUInt32BE(0) === 0x89504e47) return true
  if (buf.toString('ascii', 0, 3) === 'GIF') return true
  return buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP'
}

async function downloadImage(url) {
  let buffer = Buffer.from(await (await request(url, DOWNLOAD_TIMEOUT)).arrayBuffer())
  if (!isImageBuffer(buffer)) throw new Error('返回的不是图片')
  // 站点原图基本是 1080 宽上下、几十到两百 KB 的 JPEG，再压一遍只省一两成、小图还会降质，
  // 所以只在原图过大时才动 sharp，平时原样发
  const sharp = buffer.length > SHARP_MAX_BYTES ? await loadSharp() : null
  if (sharp) {
    try {
      buffer = await sharp(buffer).rotate().resize({ width: SHARP_WIDTH, withoutEnlargement: true }).jpeg({ quality: SHARP_QUALITY }).toBuffer()
    } catch {}
  }
  return `base64://${buffer.toString('base64')}`
}

// ================= 站点解析（ThinkCMF） =================
// 分类：首页导航 <a href="/list/{id}.html">名称</a>
// 列表：/list/{id}/p/{n}.html，每页 10 帖，页码越界会落到最后一页
// 帖子：/article/{aid}/cid/{id}.html，标题在 <h1>，正文原图是 data/upload/portal/ 下的完整地址
//       （列表和「相关推荐」用的是 timthumb 缩略图，正则不会匹配到）
const cache = { categories: null, categoriesAt: 0, maxPage: new Map() }
const fresh = (at) => Date.now() - at < CACHE_HOURS * 3600e3

async function getCategories() {
  if (cache.categories && fresh(cache.categoriesAt)) return cache.categories
  try {
    const html = await fetchHtml(`${BASE_URL}/`)
    const list = []
    for (const m of html.matchAll(/<a href="\/list\/(\d+)\.html"[^>]*>([^<]+)<\/a>/g)) {
      const id = Number(m[1]); const name = decodeHtml(m[2])
      if (name && !list.some(c => c.id === id)) list.push({ id, name })
    }
    if (list.length) {
      cache.categories = list
      cache.categoriesAt = Date.now()
      return list
    }
  } catch (err) {
    Bot?.logger?.warn?.(`[mjx] 分类导航获取失败（${errText(err)}），使用内置分类`)
  }
  return cache.categories || FALLBACK_CATEGORIES
}

// 「#mjx 美腿」「#mjx 美腿秀」「#mjx 2」都能认
function matchCategory(categories, input) {
  const q = input.replace(/\s+/g, '').toLowerCase()
  if (!q) return null
  return categories.find(c => String(c.id) === q)
    || categories.find(c => c.name.toLowerCase() === q)
    || categories.find(c => c.name.replace(/秀$/, '').toLowerCase() === q)
    || categories.find(c => c.name.toLowerCase().includes(q))
    || null
}

const parseArticles = (html, cid) =>
  [...new Set([...html.matchAll(new RegExp(`/article/(\\d+)/cid/${cid}\\.html`, 'g'))].map(m => m[1]))]

const parseMaxPage = (html, cid) =>
  Math.max(1, ...[...html.matchAll(new RegExp(`/list/${cid}/p/(\\d+)\\.html`, 'g'))].map(m => Number(m[1])))

// 随机挑一个帖子：先随机页、再随机帖
async function pickArticle(cid) {
  const known = cache.maxPage.get(cid)
  let maxPage = known && fresh(known.at) ? known.pages : 0
  let firstHtml = null
  if (!maxPage) {
    firstHtml = await fetchHtml(`${BASE_URL}/list/${cid}.html`)
    maxPage = parseMaxPage(firstHtml, cid)
    cache.maxPage.set(cid, { pages: maxPage, at: Date.now() })
  }
  const page = randInt(1, maxPage)
  const html = page === 1 && firstHtml ? firstHtml : await fetchHtml(`${BASE_URL}/list/${cid}/p/${page}.html`)
  const ids = parseArticles(html, cid)
  if (!ids.length) throw new Error(`第 ${page} 页没有帖子`)
  return pickOne(ids)
}

async function readArticle(aid, cid) {
  const html = await fetchHtml(`${BASE_URL}/article/${aid}/cid/${cid}.html`)
  const title = decodeHtml(html.match(/<h1>([^<]*)<\/h1>/)?.[1]) ||
    decodeHtml(html.match(/<title>([^<]*)<\/title>/)?.[1]).replace(/-爱看买家秀$/, '')
  const images = [...new Set([...html.matchAll(/src="(https?:\/\/[^"]+\/data\/upload\/portal\/[^"]+\.(?:jpe?g|png|gif|webp))"/gi)].map(m => m[1]))]
  return { title, images }
}

// 拿一整帖：帖子没图 / 一张都下不动就换下一个帖子；下到几张算几张
async function fetchPost(category) {
  let lastErr = null
  for (let i = 0; i < MAX_TRIES; i++) {
    try {
      const aid = await pickArticle(category.id)
      const { title, images } = await readArticle(aid, category.id)
      if (!images.length) throw new Error(`帖子 ${aid} 没有图片`)
      const got = await mapLimit(images.slice(0, MAX_IMAGES), CONCURRENCY, async (url) => {
        try { return await downloadImage(url) } catch (err) {
          Bot?.logger?.warn?.(`[mjx] 帖子 ${aid} 有图下载失败：${errText(err)}`)
          return null
        }
      })
      const b64s = got.filter(Boolean)
      if (!b64s.length) throw new Error(`帖子 ${aid} 的 ${images.length} 张图全部下载失败`)
      return { title, images: b64s, total: images.length, aid }
    } catch (err) {
      lastErr = err
      Bot?.logger?.warn?.(`[mjx] [${category.name}] 第 ${i + 1} 次取图失败：${errText(err)}`)
    }
  }
  throw lastErr || new Error('未知错误')
}

// 一批节点：有合并转发就打包，没有就逐条发；失败会抛出，交给外层改哈希重投
async function sendNodes(e, nodes) {
  const ctx = e.group || e.friend
  if (typeof ctx?.makeForwardMsg === 'function') {
    await replyOrThrow(e, await ctx.makeForwardMsg(nodes))
  } else {
    for (const node of nodes) await replyOrThrow(e, node.message)
  }
}

// ================= 防刷屏：同一个群/私聊同时只跑一单 =================
const busy = new Map()
const BUSY_TTL = 60e3
const busyKey = (e) => e.group_id ? `g${e.group_id}` : `u${e.user_id}`

export class mjx extends plugin {
  constructor() {
    super({
      name: '买家秀',
      dsc: '买家秀随机组图（合并转发），支持按分类',
      event: 'message',
      priority: 5000,
      rule: [
        { reg: /^#mjx\s*(分类|列表|帮助)$/i, fnc: 'mjxList' },
        { reg: /^#mjx\s*(.*)$/i, fnc: 'mjx' }
      ]
    })
  }

  async mjxList(e) {
    const categories = await getCategories()
    return e.reply([
      '【买家秀分类】',
      ...categories.map(c => `${c.id}. ${c.name}`),
      '',
      '#mjx —— 随机分类',
      `#mjx 分类名 —— 指定分类，如 #mjx ${categories[0]?.name.replace(/秀$/, '') || '美腿'}`
    ].join('\n'))
  }

  async mjx(e) {
    const arg = (e.msg.match(/^#mjx\s*(.*)$/i)?.[1] || '').trim()
    const categories = await getCategories()

    let category
    if (arg) {
      category = matchCategory(categories, arg)
      if (!category) {
        return e.reply(`没有 [${arg}] 这个分类哦，现有：${categories.map(c => c.name).join(' / ')}\n发送 #mjx分类 查看用法`)
      }
    } else {
      category = pickOne(categories)
    }

    const key = busyKey(e)
    const since = busy.get(key)
    if (since && Date.now() - since < BUSY_TTL) {
      await e.reply('上一组还在挑，稍等一下~')
      return true
    }
    busy.set(key, Date.now())

    try {
      let post
      try { post = await fetchPost(category) } catch {
        return e.reply(`这会儿 [${category.name}] 的图库拥挤或失效了，请稍后再试吧~`)
      }

      const seg = await getSegment()
      const sender = senderOf(e)
      const nickname = `${sender.nickname} ｜ ${category.name}`
      const n = post.images.length
      const header = `【${category.name}】${post.title || ''}`.trim() + `\n共 ${n} 张`
      const imageNodes = post.images.map((b64, idx) => ({
        user_id: sender.uin, nickname, message: [`${idx + 1}/${n}`, seg.image(b64)]
      }))

      for (let i = 0; i < n; i += BATCH_SIZE) {
        const nodes = imageNodes.slice(i, i + BATCH_SIZE)
        if (i === 0) nodes.unshift({ user_id: sender.uin, nickname, message: header })
        try {
          await sendNodes(e, nodes)
        } catch (err) {
          // QQ 按图片 MD5 做风控缓存，改哈希（像素不变）后重投一次，再不行才逐条降级
          let sent = false
          if (SEND_REHASH && looksLikeQQBlock(err)) {
            try {
              await sendNodes(e, rehashNodes(nodes))
              Bot?.logger?.mark?.(`[mjx] 首投被拦（${errText(err)}），改哈希重投成功`)
              sent = true
            } catch (err2) {
              Bot?.logger?.warn?.(`[mjx] 改哈希重投仍失败：${errText(err2)}`)
            }
          }
          if (!sent) {
            Bot?.logger?.warn?.(`[mjx] 合并转发失败，改逐条发送：${errText(err)}`)
            for (const node of nodes) { try { await e.reply(node.message) } catch {} }
          }
        }
        if (i + BATCH_SIZE < n) await sleep(DELAY_MS)
      }
      return true
    } finally {
      busy.delete(key)
    }
  }
}
