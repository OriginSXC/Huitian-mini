/**
 * 核对 60s 早报。上游偶尔会抓错文章，把几个月前的早报当成今天的，过几个小时才更正，
 * 接口实例和 CDN 镜像还会把错的那份缓存半天。早报来自公众号，同一个号的文章编号只增不减，
 * 今天的编号不比前两天大就是旧文章。
 */

// 跟着 60s 项目仓库走，更正后马上能拿到，不经过会缓存的 CDN
const FRESH = [
  day => `https://raw.githubusercontent.com/vikiboss/60s-static-host/main/static/60s/${day}.json`,
  day => `https://60s-static.viki.moe/60s/${day}.json`
]

/** 短链接里没有编号，返回 null */
function articleOf(d) {
  const link = String(d?.link || d?.url || '').replaceAll('&amp;', '&')
  const biz = /[?&]__biz=([^&#]+)/.exec(link)?.[1]
  const mid = Number(/[?&]mid=(\d+)/.exec(link)?.[1])
  return biz && mid ? { biz, mid } : null
}

function dayBefore(day, n) {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

const known = new Map() // 日期 → 文章编号，以前的日期不会再变

async function articleOn(day, fetchJson) {
  if (known.has(day)) return known.get(day)
  for (const url of FRESH) {
    try {
      const a = articleOf(await fetchJson(url(day), 6000))
      known.set(day, a)
      return a
    } catch { /* 换下一个 */ }
  }
  return null // 查不到就不拿它核对
}

/** 今天的早报是不是旧文章 */
export async function isOldArticle(d, fetchJson) {
  const a = articleOf(d)
  if (!a) return false
  const earlier = await Promise.all([1, 2].map(n => articleOn(dayBefore(d.date.slice(0, 10), n), fetchJson)))
  return earlier.some(b => b && b.biz === a.biz && a.mid <= b.mid)
}

/** 接口给的是旧文章时，找上游更正后的那份；还没更正返回 null */
export async function correctedNews(day, fetchJson) {
  for (const url of FRESH) {
    try {
      const d = await fetchJson(url(day), 6000)
      if (d?.date === day && !(await isOldArticle(d, fetchJson))) return d
    } catch { /* 换下一个 */ }
  }
  return null
}

/** 上游还没更正时，用实时新闻排成文字 */
export async function liveNewsText(day, fetchJson) {
  const { data } = await fetchJson('https://news.topurl.cn/api?count=15')
  const titles = (data?.newsList || []).map(n => n.title).filter(Boolean)
  if (!titles.length) throw new Error('实时新闻返回空')
  return `【今日早报】${day}\n今天的早报图有误，先用实时新闻代替：\n${titles.map((t, i) => `${i + 1}. ${t}`).join('\n')}`
}
