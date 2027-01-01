/**
 * ffmpeg 小工具：取 HLS 视频、给 sharp 解不开的 AVIF 兜底。
 * ffmpeg 是可选依赖，没装时 run() 返回 missing=true，调用方自行降级。
 */
import { execFile } from 'child_process'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

const TMP_DIR = path.join(process.cwd(), 'temp')

export function runFfmpeg (args, { bin = 'ffmpeg', timeoutMs = 60000 } = {}) {
  return new Promise((resolve) => {
    const done = (err, out = '') => resolve({ ok: !err, missing: err?.code === 'ENOENT', killed: !!err?.killed, out: String(out || err?.message || '') })
    try {
      execFile(bin, args, { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
        (err, stdout, stderr) => done(err, stderr || stdout))
    } catch (err) { done(err) }
  })
}

/** 建一个临时目录，用完调 dropDir 删掉 */
export function makeDir (prefix) {
  const dir = path.join(TMP_DIR, `${prefix}_${crypto.randomUUID()}`)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function dropDir (dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
}

export function isAvif (buf) {
  return buf?.length > 12 && buf.toString('latin1', 4, 8) === 'ftyp' && /avi[fs]/.test(buf.toString('latin1', 8, 32))
}

/** AVIF → JPEG；失败返回 null */
export async function avifToJpeg (buf, bin) {
  const dir = makeDir('avif')
  try {
    const src = path.join(dir, 'in.avif')
    const out = path.join(dir, 'out.jpg')
    fs.writeFileSync(src, buf)
    const r = await runFfmpeg(['-v', 'error', '-y', '-i', src, '-frames:v', '1', '-q:v', '3', out], { bin, timeoutMs: 20000 })
    return r.ok && fs.existsSync(out) ? fs.readFileSync(out) : null
  } catch { return null } finally { dropDir(dir) }
}
