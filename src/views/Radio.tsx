import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../store'
import { ColorRoman } from '../ui'
import { audioElement, playFile, playUrl, prefetchAudio, stopAudio } from '../lib/audio'
import { weakWords } from '../lib/srs'

/** 听力电台：像听播客一样，把一组词/句子/歌词排成播放列表，一直自动往下放。
 *  只放录好的 mp3（同一个 <audio> 元素接着换），所以锁屏、切到别的 App 也能继续听；锁屏上有暂停/上一个/下一个。
 *  每一项：泰语 N 遍 →（中文）→（例句）→ 0.8 秒停顿。没有录音的一步自动跳过。 */
type Src = 'today' | 'weak' | 'sent' | 'song'
interface Item { key: string; th: string; roman: string; zh: string; audio: string; zhAudio?: string; ex?: { th: string; zh: string; audio: string } }
interface Song { id: string; title: string; emoji: string; items: { n?: number; th?: string; roman?: string; zh?: string; clip?: string }[] }
type Step = { kind: 'th' | 'zh' | 'ex' | 'gap'; rep?: number; url?: string; id?: string; suffix?: string }

const pref = <V,>(k: string, d: V): V => { try { const v = localStorage.getItem('thai30-radio-' + k); return v === null ? d : JSON.parse(v) } catch { return d } }
const save = (k: string, v: unknown) => { try { localStorage.setItem('thai30-radio-' + k, JSON.stringify(v)) } catch { /* 无痕模式 */ } }
const GAP = `${import.meta.env.BASE_URL}sfx/gap.mp3`
const SRC_NAME: Record<Src, string> = { today: '今日新词', weak: '重点复习', sent: '句子', song: '歌词' }

let songsCache: Promise<Song[]> | null = null
const loadSongs = () => (songsCache ??= fetch(`${import.meta.env.BASE_URL}content/lyrics.json`).then(r => r.ok ? r.json() : []).catch(() => { songsCache = null; return [] }))

export default function Radio({ onClose }: { onClose: () => void }) {
  const { words, sentences, wordMap, session, progress, skipSet } = useApp()
  const [src, setSrc] = useState<Src>(() => pref('src', 'today'))
  const [songs, setSongs] = useState<Song[]>([])
  const [songId, setSongId] = useState<string>(() => pref('song', ''))
  const [reps, setReps] = useState<number>(() => pref('reps', 2))
  const [withZh, setWithZh] = useState<boolean>(() => pref('zh', true))
  const [withEx, setWithEx] = useState<boolean>(() => pref('ex', false))
  const [loop, setLoop] = useState<boolean>(() => pref('loop', true))
  const [idx, setIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState<Step | null>(null)
  const tok = useRef(0)
  useEffect(() => { void loadSongs().then(setSongs) }, [])
  useEffect(() => { save('src', src); save('song', songId); save('reps', reps); save('zh', withZh); save('ex', withEx); save('loop', loop) }, [src, songId, reps, withZh, withEx, loop])

  // 播放列表
  const list = useMemo<Item[]>(() => {
    const fromWord = (id: string): Item | null => {
      const w = wordMap.get(id); if (!w) return null
      return { key: w.id, th: w.thai, roman: w.roman, zh: w.zh, audio: w.id, zhAudio: w.id, ex: w.exTh ? { th: w.exTh, zh: w.exZh ?? '', audio: w.id } : undefined }
    }
    if (src === 'today') return (session?.newIds ?? []).map(fromWord).filter((x): x is Item => !!x)
    if (src === 'weak') return weakWords(progress, skipSet).map(p => fromWord(p.wordId)).filter((x): x is Item => !!x).slice(0, 40)
    if (src === 'sent') return sentences.slice(-40).reverse().map(s => fromWord(s.id)).filter((x): x is Item => !!x)   // 最近加的 40 句
    const song = songs.find(s => s.id === songId) ?? songs[0]
    return (song?.items ?? []).filter(it => it.th && it.clip).map(it => ({ key: it.clip!, th: it.th!, roman: (it.roman ?? '').replace(/\s*｜\s*/g, '  '), zh: it.zh ?? '', audio: it.clip! }))
  }, [src, songId, songs, session, progress, skipSet, sentences, wordMap])
  void words
  const cur = list[Math.min(idx, Math.max(0, list.length - 1))]

  const stepsOf = (it: Item): Step[] => {
    const s: Step[] = []
    for (let r = 1; r <= reps; r++) s.push({ kind: 'th', rep: r, id: it.audio })
    if (withZh && it.zhAudio) s.push({ kind: 'zh', id: it.zhAudio, suffix: '_zh' })
    if (withEx && it.ex) s.push({ kind: 'ex', id: it.ex.audio, suffix: '_ex' })
    s.push({ kind: 'gap', url: GAP })
    return s
  }

  // 锁屏/耳机上的控制和显示
  const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined
  const showMeta = (it: Item) => {
    if (!ms || typeof MediaMetadata === 'undefined') return
    try { ms.metadata = new MediaMetadata({ title: it.th, artist: it.zh, album: '泰语听力电台 · ' + SRC_NAME[src], artwork: [{ src: `${import.meta.env.BASE_URL}icons/icon-512.png`, sizes: '512x512', type: 'image/png' }] }) } catch { /* 旧浏览器 */ }
  }

  // 从第 from 项开始一直往下放（iOS：第一次必须由点击触发，之后同一个 <audio> 接着换音频，锁屏也不停）
  const run = (from: number) => {
    if (!list.length) return
    const my = ++tok.current
    setPlaying(true)
    void (async () => {
      let i = from
      while (tok.current === my) {
        if (i >= list.length) { if (!loop) break; i = 0 }
        const it = list[i]; setIdx(i); showMeta(it)
        prefetchAudio([list[i + 1]?.audio, list[i + 1]?.zhAudio && list[i + 1].zhAudio + '_zh'].filter(Boolean) as string[])
        for (const st of stepsOf(it)) {
          if (tok.current !== my) return
          setStep(st)
          try { await (st.url ? playUrl(st.url) : playFile(st.id!, false, st.suffix ?? '')) } catch { /* 这一步没有录音：跳过 */ }
        }
        i++
      }
      if (tok.current === my) { setPlaying(false); setStep(null) }
    })()
  }
  const pause = () => { audioElement().pause(); setPlaying(false) }
  const resume = () => { const a = audioElement(); if (a.src && step) { void a.play().catch(() => run(idx)); setPlaying(true) } else run(idx) }
  const toggle = () => (playing ? pause() : resume())
  const jump = (i: number) => { const n = list.length; if (!n) return; run(((i % n) + n) % n) }
  const stop = () => { tok.current++; stopAudio(); setPlaying(false); setStep(null) }

  useEffect(() => {
    if (!ms) return
    const h: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ['play', () => resume()], ['pause', () => pause()], ['nexttrack', () => jump(idx + 1)], ['previoustrack', () => jump(idx - 1)],
    ]
    for (const [a, f] of h) { try { ms.setActionHandler(a, f) } catch { /* 不支持 */ } }
    return () => { for (const [a] of h) { try { ms.setActionHandler(a, null) } catch { /* 不支持 */ } } }
  })
  useEffect(() => { if (ms) ms.playbackState = playing ? 'playing' : 'paused' }, [playing, ms])
  useEffect(() => () => { tok.current++; stopAudio() }, [])
  // 换了播放列表：停下来，从头开始
  useEffect(() => { stop(); setIdx(0) }, [src, songId])   // eslint-disable-line react-hooks/exhaustive-deps

  const stepLabel = step?.kind === 'th' ? `泰语 ${step.rep}/${reps}` : step?.kind === 'zh' ? '中文' : step?.kind === 'ex' ? '例句' : step?.kind === 'gap' ? '…' : ''
  const song = songs.find(s => s.id === songId) ?? songs[0]
  return (
    <div className="study dlgpage radio" role="dialog" aria-label="听力电台">
      <div className="sthead">
        <button className="close" onClick={onClose}>‹</button>
        <div className="prog"><b className="dtitle">🎧 听力电台</b></div>
      </div>
      <div className="rdsrc" role="tablist">
        {(Object.keys(SRC_NAME) as Src[]).map(k => <button key={k} className={src === k ? 'on' : ''} onClick={() => setSrc(k)} data-testid={'rd-src-' + k}>{SRC_NAME[k]}</button>)}
      </div>
      {src === 'song' && <div className="rdsongs">{songs.map(s => <button key={s.id} className={(song?.id === s.id ? 'on' : '')} onClick={() => setSongId(s.id)} data-testid={'rd-song-' + s.id}>{s.emoji} {s.title.replace(/（[^）]*）/g, '')}</button>)}</div>}
      <div className="rdnow" data-testid="rd-now">
        {cur ? <>
          <div className="rdcount" data-testid="rd-count">{Math.min(idx, list.length - 1) + 1} / {list.length}{stepLabel && <em> · {stepLabel}</em>}</div>
          <div className={'th rdth' + (step?.kind === 'ex' ? ' dim' : '')} lang="th" data-testid="rd-th">{cur.th}</div>
          <ColorRoman roman={cur.roman} className="rdrom" />
          <div className={'rdzh' + (step?.kind === 'zh' ? ' hl' : '')} data-testid="rd-zh">{cur.zh}</div>
          {withEx && cur.ex && <div className={'rdex' + (step?.kind === 'ex' ? ' hl' : '')}><span lang="th">{cur.ex.th}</span><small>{cur.ex.zh}</small></div>}
        </> : <p className="sub">{src === 'today' ? '今天没有新词。换「重点复习」或「句子」试试。' : src === 'weak' ? '还没有陌生或不熟悉的词。' : '这里还没有内容。'}</p>}
      </div>
      <div className="rdctl">
        <button onClick={() => jump(idx - 1)} disabled={!list.length} aria-label="上一个" data-testid="rd-prev">⏮</button>
        <button className="rdplay" onClick={toggle} disabled={!list.length} aria-label={playing ? '暂停' : '播放'} data-testid="rd-play">{playing ? '⏸' : '▶'}</button>
        <button onClick={() => jump(idx + 1)} disabled={!list.length} aria-label="下一个" data-testid="rd-next">⏭</button>
      </div>
      <div className="rdopts">
        <label>泰语 <select value={reps} onChange={e => setReps(Number(e.target.value))} data-testid="rd-reps"><option value={1}>1 遍</option><option value={2}>2 遍</option><option value={3}>3 遍</option></select></label>
        {src !== 'song' && <label><input type="checkbox" checked={withZh} onChange={e => setWithZh(e.target.checked)} data-testid="rd-zh-on" /> 读中文</label>}
        {src !== 'song' && <label><input type="checkbox" checked={withEx} onChange={e => setWithEx(e.target.checked)} data-testid="rd-ex-on" /> 读例句</label>}
        <label><input type="checkbox" checked={loop} onChange={e => setLoop(e.target.checked)} data-testid="rd-loop" /> 🔁 循环</label>
      </div>
      <ol className="rdlist">
        {list.map((it, i) => <li key={it.key + i} className={i === idx ? 'on' : ''} onClick={() => jump(i)} data-testid="rd-item"><span lang="th">{it.th}</span><small>{it.zh}</small></li>)}
      </ol>
    </div>)
}
