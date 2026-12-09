// 把一句泰文切成词，每个词带拼音和中文：用来在歌词/对话里「点一个词看意思」。
// 词典来源（优先级从高到低）：content/glossary.txt（人工补的）> 句子逐词解释/词语拆解（parts.json 里的部件）> 词库单词
// 切法：最长匹配；不能把一个字的上下符号/后置元音切开。切不出来的字合成一个「没收录」的块。
import { readFileSync, existsSync } from 'fs'

const COMBINING = /[ัิ-ฺ็-๎]/           // 上下元音、声调符号、ั ็ ์ 等，不能放在词首
const FOLLOW = /[ะาำๅ]/                         // ะ า ำ ๅ：前面的辅音不能和它分开
const LEAD = /[เ-ไ]/                                      // เ แ โ ใ ไ：不能单独留在词尾
export const firstZh = (z) => String(z).split(/[；;]/)[0].replace(/（[^）]*）/g, '').trim() || String(z)

export function buildDict(words, partsJson, glossaryPath = 'content/glossary.txt') {
  const d = new Map(), bad = []
  const add = (th, roman, zh, force, id) => { th = th.trim(); if (!th || !roman || !zh) return; const old = d.get(th); if (force || !old) d.set(th, { roman: roman.trim(), zh: zh.trim(), id: id ?? old?.id }) }
  for (const w of words) if (w.theme !== '句式' && !/\s/.test(w.thai) && w.thai.length <= 14) add(w.thai, w.roman, firstZh(w.zh), false, w.id)
  for (const info of Object.values(partsJson)) for (const p of info.parts ?? []) add(p.th, p.roman, p.zh, true, p.id)
  if (existsSync(glossaryPath)) for (const [i, raw] of readFileSync(glossaryPath, 'utf8').split('\n').entries()) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue
    const [th, roman, zh] = line.split('|').map(x => x?.trim().normalize('NFC'))
    if (!th || !roman || !zh) { bad.push(`glossary.txt:${i + 1} 需要 泰文|拼音|中文`); continue }
    add(th, roman, zh, true)
  }
  return { dict: d, bad }
}

export function segment(text, dict) {
  const maxLen = Math.max(...[...dict.keys()].map(k => k.length))
  const out = []
  // 一个「字」= 辅音 + 后面跟着的上下符号/后置元音（前置元音 เ แ โ ใ ไ 和后面的辅音算一个）
  const clusterEnd = (c, i) => { let j = i + 1; if (LEAD.test(c[i]) && j < c.length) j++; while (j < c.length && (COMBINING.test(c[j]) || FOLLOW.test(c[j]))) j++; return j }
  const okWord = (c, i, s) => { const nx = c[i + s.length] ?? ''; return !COMBINING.test(s[0]) && !COMBINING.test(nx) && !FOLLOW.test(nx) && !LEAD.test(s[s.length - 1]) }
  for (const [ci, chunk] of text.normalize('NFC').split(/\s+/).filter(Boolean).entries()) {
    if (ci > 0) out.push([' ', '', ''])   // 保留原来的空格（泰文用空格断句）
    // 动态规划：先让「没收录的字」最少，再让词数最少（避免 ปลายทาง 被切成 ปลา + ย + ทาง）
    const n = chunk.length, best = Array(n + 1).fill(null); best[0] = { unk: 0, cnt: 0, prev: -1, word: false }
    const better = (a, b) => !b || a.unk < b.unk || (a.unk === b.unk && a.cnt < b.cnt)
    for (let i = 0; i < n; i++) {
      const b = best[i]; if (!b) continue
      if (!/[\u0E00-\u0E7F]/.test(chunk[i])) { let j = i; while (j < n && !/[\u0E00-\u0E7F]/.test(chunk[j])) j++; const c = { unk: b.unk, cnt: b.cnt + 1, prev: i, word: 'other' }; if (better(c, best[j])) best[j] = c; continue }
      for (let L = 1; L <= Math.min(maxLen, n - i); L++) {
        const w = chunk.slice(i, i + L); if (!dict.has(w) || !okWord(chunk, i, w)) continue
        const c = { unk: b.unk, cnt: b.cnt + 1, prev: i, word: true }; if (better(c, best[i + L])) best[i + L] = c
      }
      const j = clusterEnd(chunk, i), c = { unk: b.unk + (j - i), cnt: b.cnt + 1, prev: i, word: false }; if (better(c, best[j])) best[j] = c
    }
    const toks = []; for (let k = n; k > 0; k = best[k].prev) toks.unshift([best[k].prev, k, best[k].word])
    for (const [a, b, w] of toks) {
      const s = chunk.slice(a, b)
      if (w === true) { const e = dict.get(s); out.push(e.id ? [s, e.roman, e.zh, e.id] : [s, e.roman, e.zh]) }   // 第 4 项：有录音的词的音频 id
      else if (!w && out.length && !out[out.length - 1][2] && /[\u0E00-\u0E7F]/.test(out[out.length - 1][0]) && out[out.length - 1][0] !== ' ') out[out.length - 1][0] += s   // 连续没收录的字合成一块
      else out.push([s, '', ''])
    }
  }
  return out
}
