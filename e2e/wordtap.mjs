// 逐词：歌词/对话里点泰文的一个词 → 弹出词卡（泰文、拼音、中文、再听一遍），✕ 或再点一次返回；点中文那行照样播放整句
import { chromium, devices } from 'playwright'
import { spawn } from 'child_process'
import assert from 'assert'
const port = Number(process.env.E2E_PORT) || 7500 + Math.floor(Math.random() * 90)
const srv = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore', detached: true })
await new Promise(r => setTimeout(r, 2500))
const b = await chromium.launch()
let bad = 0; const ok = (n) => console.log('✓', n)
const errors = []
const mk = async (mode) => {
  const page = await (await b.newContext({ ...devices['iPhone 14'] })).newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.addInitScript((m) => { try { if (m) localStorage.setItem('thai30-lyr-mode', JSON.stringify(m)) } catch {} ; window.__said = []; const s = window.speechSynthesis; if (s) { const o = s.speak.bind(s); s.speak = (u) => { window.__said.push(u.text); try { o(u) } catch {} } } }, mode)
  const mp3 = []; page.on('request', r => { if (/audio\/[^/]+\.mp3/.test(r.url())) mp3.push(r.url().split('/').pop()) })
  await page.goto(`http://localhost:${port}/`); await page.waitForSelector('[data-testid=tab-cats]'); await page.tap('[data-testid=tab-cats]')
  await page.tap('[data-testid=open-lyrics]'); await page.waitForSelector('[data-testid=lyr-bai-klai-klai]'); await page.tap('[data-testid=lyr-bai-klai-klai]')
  return { page, mp3 }
}
try {
  const { page, mp3 } = await mk(null)
  await page.waitForSelector('[data-testid=wheel-item].on [data-testid=th-words]')
  const words = await page.locator('[data-testid=wheel-item].on [data-testid=tw]').allTextContents()
  assert.deepEqual(words, ['ไม่', 'รู้', 'สนุก', 'ไหม']); ok('中间那句切成词：' + words.join(' / '))
  assert.equal(await page.locator('[data-testid=wheel-item]:not(.on) [data-testid=tw]').count(), 0); ok('只有中间那句可以点词（上下的模糊句不行）')
  mp3.length = 0
  await page.locator('[data-testid=wheel-item].on [data-testid=tw]', { hasText: 'สนุก' }).tap(); await page.waitForSelector('[data-testid=wcard]')
  const card = await page.textContent('[data-testid=wcard]'); assert(card.includes('สนุก') && card.includes('sà-nùk') && card.includes('好玩'), card); ok('点「สนุก」→ 词卡：สนุก sà-nùk 好玩')
  await page.waitForTimeout(400)
  assert(!mp3.some(f => f.startsWith('lyr-')), mp3.join()); ok('点词不会播放整句')
  assert(mp3.length >= 1 || (await page.evaluate(() => window.__said)).includes('สนุก')); ok('点词会读这个词（' + (mp3[0] ?? '系统语音') + '）')
  await page.tap('[data-testid=wcard-close]'); assert.equal(await page.locator('[data-testid=wcard]').count(), 0); ok('点 ✕ 返回')
  await page.locator('[data-testid=wheel-item].on [data-testid=tw]', { hasText: 'ไหม' }).tap(); await page.waitForSelector('[data-testid=wcard]')
  await page.locator('[data-testid=wheel-item].on [data-testid=tw]', { hasText: 'ไหม' }).tap(); assert.equal(await page.locator('[data-testid=wcard]').count(), 0); ok('同一个词再点一次也返回')
  await page.locator('[data-testid=wheel-item].on [data-testid=tw]', { hasText: 'รู้' }).tap(); await page.waitForSelector('[data-testid=wcard]')
  await page.evaluate(() => { document.querySelector('[data-testid=wheel]').scrollTop = 150 }); await page.waitForTimeout(700)
  assert.equal(await page.locator('[data-testid=wcard]').count(), 0); ok('滑到下一句，词卡自动收起')
  // 点拼音：也弹词卡（意思 + 元音），泰文对应的词高亮
  await page.locator('[data-testid=wheel-item].on [data-testid=tap-syl]', { hasText: 'lên' }).tap(); await page.waitForSelector('[data-testid=wcard]')
  const c2 = await page.textContent('[data-testid=wcard]'); assert(c2.includes('เล่น') && c2.includes('玩') && c2.includes('元音'), c2); ok('点拼音 lên → 词卡：เล่น 玩 + 元音')
  assert.equal(await page.textContent('[data-testid=wheel-item].on [data-testid=tw].on'), 'เล่น'); ok('泰文里的「เล่น」同时高亮')
  assert.equal(await page.textContent('[data-testid=wheel-item].on [data-testid=tap-syl].on'), 'lên'); ok('拼音 lên 也高亮')
  await page.locator('[data-testid=wheel-item].on [data-testid=tw]', { hasText: 'ที่อื่น' }).tap(); await page.waitForTimeout(200)
  assert.deepEqual(await page.locator('[data-testid=wheel-item].on [data-testid=tap-syl].on').allTextContents(), ['thîi', 'ɯ̀ɯn']); ok('点泰文「ที่อื่น」→ 拼音 thîi-ɯ̀ɯn 两个音节都高亮')
  // 拖动词卡换位置，记住
  const box = await page.locator('[data-testid=wcard]').boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + 30); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2, box.y - 200, { steps: 6 }); await page.mouse.up()
  const box2 = await page.locator('[data-testid=wcard]').boundingBox(); assert(box2.y < box.y - 150, box.y + ' → ' + box2.y); ok(`词卡可以拖上去（${Math.round(box.y)} → ${Math.round(box2.y)}）`)
  await page.tap('[data-testid=wcard-close]'); await page.locator('[data-testid=wheel-item].on [data-testid=tw]').first().tap(); await page.waitForSelector('[data-testid=wcard]')
  const box3 = await page.locator('[data-testid=wcard]').boundingBox(); assert(Math.abs(box3.y - box2.y) < 5); ok('再打开还在拖过去的位置')
  await page.tap('[data-testid=wcard-close]')
  mp3.length = 0; await page.locator('[data-testid=wheel-item].on .dz').tap(); await page.waitForTimeout(1200)
  assert(mp3.some(f => f.startsWith('lyr-bai-klai-klai')) || (await page.evaluate(() => window.__said.length)) > 0); ok('点中文那行：照样播放整句')
} catch (e) { bad++; console.error('✗', e.message) }
try {
  const { page } = await mk('chat')
  await page.waitForSelector('[data-testid=lyr-line] [data-testid=tw]')
  await page.locator('[data-testid=lyr-line]').nth(5).locator('[data-testid=tw]', { hasText: 'ฝืน' }).tap(); await page.waitForSelector('[data-testid=wcard]')
  assert((await page.textContent('[data-testid=wcard-zh]')).includes('勉强')); ok('列表模式也能点词：ฝืน = 勉强')
  await page.tap('[data-testid=wcard-close]'); assert.equal(await page.locator('[data-testid=wcard]').count(), 0); ok('列表模式点 ✕ 返回')
} catch (e) { bad++; console.error('✗(list)', e.message) }
if (errors.length) { bad++; console.error('页面错误', errors) } else ok('无页面错误')
await b.close(); try { process.kill(-srv.pid) } catch {}; process.exit(bad ? 1 : 0)
