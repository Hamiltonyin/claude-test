// 听力电台：学习页入口 → 今日新词列表 → ▶ 依次放「泰语 → 中文 → 停顿」→ 自动下一个；暂停/继续、下一个；锁屏信息（Media Session）；歌词列表
import { chromium, devices } from 'playwright'
import { spawn } from 'child_process'
import assert from 'assert'
const port = Number(process.env.E2E_PORT) || 7600 + Math.floor(Math.random() * 90)
const srv = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore', detached: true })
await new Promise(r => setTimeout(r, 2500))
const b = await chromium.launch()
const page = await (await b.newContext({ ...devices['iPhone 14'] })).newPage()
const errors = []; page.on('pageerror', e => errors.push(String(e)))
const got = []; page.on('request', r => { const m = r.url().match(/\/(audio|sfx)\/([^/?]+\.mp3)/); if (m && r.resourceType() === 'media') got.push(m[2]) })
let bad = 0; const ok = (n) => console.log('✓', n)
try {
  await page.goto(`http://localhost:${port}/`); await page.waitForSelector('[data-testid=tab-cats]'); await page.tap('[data-testid=tab-cats]')
  await page.tap('[data-testid=open-radio]'); await page.waitForSelector('[data-testid=rd-now]')
  const n = await page.locator('[data-testid=rd-item]').count(); assert(n >= 10, 'items ' + n); ok(`学习页「听力电台」→ 今日新词 ${n} 个`)
  const th1 = (await page.textContent('[data-testid=rd-th]')).trim()
  await page.selectOption('[data-testid=rd-reps]', '1')
  got.length = 0
  await page.tap('[data-testid=rd-play]')
  for (let i = 0; i < 60 && !(await page.textContent('[data-testid=rd-count]')).startsWith('2 /'); i++) await page.waitForTimeout(250)
  const seq = got.slice(0, 3); assert(seq.length >= 3 && /^[^_]+\.mp3$/.test(seq[0]) && seq[1] === seq[0].replace('.mp3', '_zh.mp3') && seq[2] === 'gap.mp3', got.join(', '))
  ok('第一个：泰语 → 中文 → 停顿（' + seq.join(' → ') + '）')
  assert((await page.textContent('[data-testid=rd-count]')).startsWith('2 /')); assert.notEqual((await page.textContent('[data-testid=rd-th]')).trim(), th1); ok('放完自动接下一个')
  const meta = await page.evaluate(() => navigator.mediaSession?.metadata?.title)
  assert.equal(meta, (await page.textContent('[data-testid=rd-th]')).trim()); ok('锁屏/耳机显示当前词：' + meta)
  await page.tap('[data-testid=rd-play]'); await page.waitForTimeout(300)
  assert(await page.evaluate(() => [...document.querySelectorAll('audio')].length === 0)); // 用的是 JS 里的同一个 Audio，不在 DOM 里
  const paused = await page.getAttribute('[data-testid=rd-play]', 'aria-label'); assert.equal(paused, '播放'); ok('点 ⏸ 暂停')
  const c0 = await page.textContent('[data-testid=rd-count]')
  await page.tap('[data-testid=rd-next]'); await page.waitForTimeout(400)
  assert.notEqual((await page.textContent('[data-testid=rd-count]')).split(' ·')[0], c0.split(' ·')[0]); assert.equal(await page.getAttribute('[data-testid=rd-play]', 'aria-label'), '暂停'); ok('点 ⏭ 跳到下一个并继续放')
  await page.tap('[data-testid=rd-src-song]'); await page.waitForSelector('[data-testid=rd-song-bai-klai-klai]'); await page.tap('[data-testid=rd-song-bai-klai-klai]'); await page.waitForTimeout(300)
  assert.equal(await page.locator('[data-testid=rd-item]').count(), 7); assert.equal((await page.textContent('[data-testid=rd-th]')).trim(), 'ไม่รู้สนุกไหม'); ok('歌词：《ไปไกลๆ》7 句，换列表后停下从头开始')
  assert.equal(await page.getAttribute('[data-testid=rd-play]', 'aria-label'), '播放')
  got.length = 0; await page.tap('[data-testid=rd-play]'); for (let i = 0; i < 20 && !got.length; i++) await page.waitForTimeout(200)
  assert.equal(got[0], 'lyr-bai-klai-klai-01.mp3', got.join()); ok('歌词放的是每句的录音：' + got[0])
  await page.tap('[data-testid=rd-play]')
  await page.goto(`http://localhost:${port}/`); await page.waitForSelector('[data-testid=tab-cats]'); await page.tap('[data-testid=tab-cats]'); await page.tap('[data-testid=open-radio]'); await page.waitForSelector('[data-testid=rd-now]')
  assert.equal(await page.getAttribute('[data-testid=rd-src-song]', 'class'), 'on'); assert.equal(await page.inputValue('[data-testid=rd-reps]'), '1'); ok('记住上次选的列表和设置')
  assert(errors.length === 0, errors.join('\n')); ok('无页面错误')
} catch (e) { bad++; console.error('✗', e.message); await page.screenshot({ path: '/tmp/radio-fail.png' }) }
await b.close(); try { process.kill(-srv.pid) } catch {}; process.exit(bad ? 1 : 0)
