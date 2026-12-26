import { useEffect, useMemo, useState } from 'react'
import { AppProvider, useApp } from './store'
import Home, { type HomeView } from './views/Home'
import Library, { WordSheet } from './views/Library'
import Stats from './views/Stats'
import Me from './views/Me'
import Practice, { type PracticeKind } from './views/Practice'
import Study, { type StudyMode } from './views/Study'
import { weakWords } from './lib/srs'
import Categories from './views/Categories'
import DayPicker from './views/DayPicker'
import Dialogues from './views/Dialogues'
import Vowels from './views/Vowels'
import Tones from './views/Tones'
import Lyrics from './views/Lyrics'
import Roots from './views/Roots'
import Pictures from './views/Pictures'
import Tiktok from './views/Tiktok'
import Radio from './views/Radio'
import { applyUpdate } from './lib/update'
import Patterns from './views/Patterns'

type Tab = 'home' | 'cats' | 'library' | 'stats' | 'me'
interface StudyState { title: string; ids: string[]; mode: StudyMode; startIdx?: number }

const icons: Record<Tab, string> = {
  home: 'M12 3 3 10v10h6v-6h6v6h6V10z',
  cats: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z',
  library: 'M4 4h16v4H4zm0 6h16v4H4zm0 6h16v4H4z',
  stats: 'M5 20V10h3v10zm5.5 0V4h3v16zM16 20v-7h3v7z',
  me: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4 0-8 2-8 5v3h16v-3c0-3-4-5-8-5z',
}
const labels: Record<Tab, string> = { home: '首页', cats: '学习', library: '词库', stats: '统计', me: '我的' }

function Shell() {
  const { ready, error, session, progress, words, lessons, wordMap, parkedSet, skipSet } = useApp()
  const legacy = useMemo(() => { try { return new URLSearchParams(location.search).get('home') === 'full' } catch { return false } }, [])   // ?home=full：旧版整页首页，仅供自动化测试使用
  const [tab, setTab] = useState<Tab>('home')
  const [study, setStudy] = useState<StudyState | null>(null)
  const [picking, setPicking] = useState(false)
  const [dlg, setDlg] = useState(false)
  const [vow, setVow] = useState(false)
  const [tonePg, setTonePg] = useState(false)
  const [lyr, setLyr] = useState(false)
  const [roots, setRoots] = useState(false)
  const [pics, setPics] = useState(false)
  const [tt, setTt] = useState(false)
  const [fb, setFb] = useState(false)
  const [radio, setRadio] = useState(false)
  const [hasUpdate, setHasUpdate] = useState<string | boolean>(false)
  useEffect(() => { const f = (e: Event) => setHasUpdate((e as CustomEvent<string>).detail || true); window.addEventListener('thai30-update', f); return () => window.removeEventListener('thai30-update', f) }, [])
  const [pats, setPats] = useState(false)
  const [detail, setDetail] = useState<string | null>(null)
  const [practice, setPractice] = useState<PracticeKind | null>(null)
  const [libMine, setLibMine] = useState(false)
  const [libQuery, setLibQuery] = useState('')
  const [libNonce, setLibNonce] = useState(0)
  const startToday = () => session && setStudy({ title: '今天学习', ids: session.newIds, mode: 'today' })
  const startReview = () => session && setStudy({ title: '今日复习', ids: session.reviewIds, mode: 'review' })
  const startCatchup = (title: string, ids: string[]) => setStudy({ title, ids, mode: 'catchup' })
  const startWeak = () => setStudy({ title: '重点复习', ids: weakWords(progress, skipSet).map(p => p.wordId), mode: 'weak' })
  const startTheme = (t: string) => {
    const ids = words.filter(w => w.theme === t).sort((a, b) => ((progress.get(a.id)?.level ?? 0) || 0.5) - ((progress.get(b.id)?.level ?? 0) || 0.5)).map(w => w.id)
    setStudy({ title: t, ids, mode: 'theme' })
  }
  useMemo(() => lessons, [lessons])
  if (error) return <div className="center"><div><h2>数据库打开失败</h2><p className="sub">{error}</p><p className="sub">请确认未处于无痕模式，且存储空间足够；然后刷新重试。</p><button className="btn" onClick={() => location.reload()}>刷新</button></div></div>
  if (!ready) return <div className="center"><div className="sub">加载中…</div></div>
  return (
    <div className="app">
      {hasUpdate && <button className="updbar" onClick={() => void applyUpdate(typeof hasUpdate === 'string' ? hasUpdate : undefined)} data-testid="update-bar">✨ 有新版本 · 点这里更新</button>}
      <div className="scroll">
        {tab === 'home' && <Home view={legacy ? 'full' : 'search'} onStudy={m => m === 'today' ? startToday() : m === 'review' ? startReview() : startWeak()} onLibrary={() => setTab('library')} onTheme={startTheme} onCatchup={startCatchup} onMoreRecords={() => setTab('stats')} onPickDay={() => setPicking(true)} onPractice={setPractice} onDialogues={() => setDlg(true)} onVowels={() => setVow(true)} onTones={() => setTonePg(true)} onLyrics={() => setLyr(true)} onRoots={() => setRoots(true)} onPictures={() => setPics(true)} onPatterns={() => setPats(true)} onTiktok={() => setTt(true)} onFacebook={() => setFb(true)} onRadio={() => setRadio(true)} onStudyIds={(title, ids) => setStudy({ title, ids, mode: 'free' })} onSearch={q => { setLibQuery(q); setLibNonce(n => n + 1); setTab('library') }} onMine={() => { setLibMine(true); setTab('library') }} />}
        {tab === 'cats' && <>
          {!legacy && <Home view="learn" onStudy={m => m === 'today' ? startToday() : m === 'review' ? startReview() : startWeak()} onLibrary={() => setTab('library')} onTheme={startTheme} onCatchup={startCatchup} onMoreRecords={() => setTab('stats')} onPickDay={() => setPicking(true)} onPractice={setPractice} onDialogues={() => setDlg(true)} onVowels={() => setVow(true)} onTones={() => setTonePg(true)} onLyrics={() => setLyr(true)} onRoots={() => setRoots(true)} onPictures={() => setPics(true)} onPatterns={() => setPats(true)} onTiktok={() => setTt(true)} onFacebook={() => setFb(true)} onRadio={() => setRadio(true)} onStudyIds={(title, ids) => setStudy({ title, ids, mode: 'free' })} onSearch={q => { setLibQuery(q); setLibNonce(n => n + 1); setTab('library') }} onMine={() => { setLibMine(true); setTab('library') }} />}
          <Categories onStudy={(title, ids, mode) => setStudy({ title, ids, mode })} />
        </>}
        {tab === 'library' && <Library key={libNonce} initialQuery={libQuery} onQueryUsed={() => setLibQuery('')} startMine={libMine} onMineShown={() => setLibMine(false)} onStudy={(title, ids, mode, startIdx) => setStudy({ title, ids, mode, startIdx })} />}
        {tab === 'stats' && <>
          {!legacy && <Home view="progress" onStudy={m => m === 'today' ? startToday() : m === 'review' ? startReview() : startWeak()} onLibrary={() => setTab('library')} onTheme={startTheme} onCatchup={startCatchup} onMoreRecords={() => setTab('stats')} onPickDay={() => setPicking(true)} onPractice={setPractice} onDialogues={() => setDlg(true)} onVowels={() => setVow(true)} onTones={() => setTonePg(true)} onLyrics={() => setLyr(true)} onRoots={() => setRoots(true)} onPictures={() => setPics(true)} onPatterns={() => setPats(true)} onTiktok={() => setTt(true)} onFacebook={() => setFb(true)} onRadio={() => setRadio(true)} onStudyIds={(title, ids) => setStudy({ title, ids, mode: 'free' })} onSearch={q => { setLibQuery(q); setLibNonce(n => n + 1); setTab('library') }} onMine={() => { setLibMine(true); setTab('library') }} />}
          <Stats onCatchup={startCatchup} />
        </>}
        {tab === 'me' && <Me />}
      </div>
      <nav className="tabbar">
        {(Object.keys(icons) as Tab[]).map(t => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)} data-testid={'tab-' + t}>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d={icons[t]} /></svg>{labels[t]}
          </button>))}
      </nav>
      {picking && <DayPicker onClose={() => setPicking(false)} onStudy={(title, ids) => setStudy({ title, ids, mode: 'day' })} />}
      {dlg && <Dialogues onClose={() => setDlg(false)} />}
      {vow && <Vowels onClose={() => setVow(false)} />}
      {tonePg && <Tones onClose={() => setTonePg(false)} />}
      {lyr && <Lyrics onClose={() => setLyr(false)} />}
      {roots && <Roots onClose={() => setRoots(false)} />}
      {pics && <Pictures onClose={() => setPics(false)} />}
      {tt && <Tiktok onClose={() => setTt(false)} onLyrics={() => { setTt(false); setLyr(true) }} />}
      {fb && <Tiktok site="facebook" onClose={() => setFb(false)} />}
      {radio && <Radio onClose={() => setRadio(false)} />}
      {pats && <Patterns onClose={() => setPats(false)} />}
      {practice && <Practice key={practice} kind={practice} onClose={() => setPractice(null)} />}
      {study && <Study key={study.title + study.ids.length + (study.startIdx ?? '')} {...study} onClose={() => setStudy(null)} onDetail={study.mode === 'free' ? setDetail : undefined} />}
      {detail && wordMap.get(detail) && <WordSheet word={wordMap.get(detail)!} onClose={() => setDetail(null)} />}
    </div>
  )
}
export default function App() { return <AppProvider><Shell /></AppProvider> }
