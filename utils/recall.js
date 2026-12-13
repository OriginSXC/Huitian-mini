/**
 * 定时撤回：把本次指令里机器人发出的消息（提示语、合并转发、单图、视频）
 * 在设定秒数后撤回。
 *
 * 用法：插件确定要接这条指令后调一次 armRecall(e, 秒数, 标签)，
 * 之后照常 e.reply；直接走 ctx.sendMsg 的地方改用 ctxOf(e) 取会话对象。
 *
 * 只撤机器人自己发的消息，不动用户的指令消息。
 * QQ 限制：普通成员 / 私聊只能撤回 2 分钟内的消息，超过 2 分钟要机器人是群管理或群主。
 * 计时器在内存里，机器人重启会丢掉尚未到点的撤回。
 */

const armed = new WeakMap()

/** 配置里的开关 + 秒数 → 实际撤回秒数；关闭或秒数无效时为 0 */
export function recallSeconds (enable, delay) {
  const sec = Number(delay)
  return enable && Number.isFinite(sec) && sec > 0 ? sec : 0
}

/** 从各种适配器的发送回执里取出 message_id（可能是单个、数组或嵌在 data 里） */
export function messageIds (res) {
  const out = []
  const walk = (r, depth) => {
    if (r == null || depth > 3) return
    if (Array.isArray(r)) { for (const i of r) walk(i, depth + 1); return }
    if (typeof r !== 'object') return
    const id = r.message_id
    if (Array.isArray(id)) out.push(...id.filter(v => v != null && v !== ''))
    else if (id != null && id !== '') out.push(id)
    else if (r.data) walk(r.data, depth + 1)
  }
  walk(res, 0)
  return [...new Set(out)]
}

/**
 * 给本次指令挂上定时撤回。seconds ≤ 0 或会话不支持撤回时什么都不做。
 * 同一事件只挂一次，重复调用以第一次为准。
 */
export function armRecall (e, seconds, tag = 'Huitian-mini') {
  const sec = Number(seconds)
  if (!e || !(sec > 0) || armed.has(e)) return false
  const target = e.group?.recallMsg ? e.group : (e.friend?.recallMsg ? e.friend : null)
  if (!target || typeof e.reply !== 'function') return false

  const track = (res) => {
    const ids = messageIds(res)
    if (ids.length) setTimeout(() => recallIds(target, ids, tag, sec), sec * 1000)
    return res
  }

  const reply = e.reply
  e.reply = async (...args) => track(await reply.apply(e, args))

  armed.set(e, { track })
  Bot?.logger?.mark?.(`[${tag}] 本次发出的消息将在 ${sec} 秒后撤回`)
  return true
}

/** 取会话对象（群 / 私聊）；挂了撤回时，它的 sendMsg 发出的消息也会被记下 */
export function ctxOf (e) {
  const ctx = e?.group || e?.friend
  const rc = armed.get(e)
  if (!ctx || !rc || typeof ctx.sendMsg !== 'function') return ctx
  const wrapped = Object.create(ctx)
  wrapped.sendMsg = async (...args) => rc.track(await ctx.sendMsg(...args))
  if (typeof ctx.sendForwardMsg === 'function') {
    wrapped.sendForwardMsg = async (...args) => rc.track(await ctx.sendForwardMsg(...args))
  }
  return wrapped
}

async function recallIds (target, ids, tag, sec) {
  let ok = 0
  let lastErr
  for (const id of ids) {
    try {
      const res = await target.recallMsg(id)
      if (res === false || res?.status === 'failed' || (res?.retcode != null && res.retcode !== 0)) {
        lastErr = res?.message || res?.wording || JSON.stringify(res)?.slice(0, 120)
      } else ok++
    } catch (err) {
      lastErr = err?.message || err
    }
  }
  if (ok) Bot?.logger?.mark?.(`[${tag}] 已定时撤回 ${ok} 条消息`)
  if (ok < ids.length) {
    const hint = sec > 120 ? '（超过 2 分钟的消息只有机器人是群管理 / 群主时才撤得回，私聊撤不回）' : ''
    Bot?.logger?.warn?.(`[${tag}] ${ids.length - ok} 条消息撤回失败：${lastErr}${hint}`)
  }
}
