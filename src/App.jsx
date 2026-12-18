import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LEAGUES, fetchAllMatches, fetchStandings, fetchSummary } from './api.js'

const POLL_MS = 45000

function dateParam(offset) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const get = (type) => Number(parts.find((p) => p.type === type).value)
  const base = new Date(Date.UTC(get('year'), get('month') - 1, get('day') + offset))
  return base.toISOString().slice(0, 10).replaceAll('-', '')
}

function Crest({ team, size = 26 }) {
  if (team.badge) return <img className="crest-img" src={team.badge} alt="" width={size} height={size} loading="lazy" />
  return (
    <span className="crest" style={{ background: team.color, width: size, height: size, fontSize: size * 0.32 }}>
      {team.short.slice(0, 3)}
    </span>
  )
}

function StatusCell({ match }) {
  if (match.status === 'in') {
    return (
      <span className="status live">
        <span className="live-dot" />
        {match.statusName === 'STATUS_HALFTIME' ? 'HT' : match.clock || 'Live'}
      </span>
    )
  }
  if (match.status === 'post') return <span className="status ft">FT</span>
  return <span className="status ns">{match.kickoffWib}</span>
}

function MatchRow({ match, onOpen }) {
  const homeWin = match.homeGoals !== null && match.homeGoals > match.awayGoals
  const awayWin = match.awayGoals !== null && match.awayGoals > match.homeGoals
  return (
    <button className="match-row" onClick={() => onOpen(match)}>
      <StatusCell match={match} />
      <span className="teams">
        <span className={homeWin ? 'team winner' : 'team'}>
          <Crest team={match.home} />
          {match.home.name}
        </span>
        <span className={awayWin ? 'team winner' : 'team'}>
          <Crest team={match.away} />
          {match.away.name}
        </span>
      </span>
      <span className="scores">
        <span className={homeWin ? 'score winner' : 'score'}>{match.homeGoals ?? '-'}</span>
        <span className={awayWin ? 'score winner' : 'score'}>{match.awayGoals ?? '-'}</span>
      </span>
      <span className="chevron">›</span>
    </button>
  )
}

function StatBar({ label, values }) {
  const total = values[0] + values[1] || 1
  return (
    <div className="stat-row">
      <span className="stat-val">{values[0]}</span>
      <span className="stat-mid">
        <span className="stat-label">{label}</span>
        <span className="stat-bar">
          <span className="stat-fill home" style={{ width: `${(values[0] / total) * 100}%` }} />
          <span className="stat-fill away" style={{ width: `${(values[1] / total) * 100}%` }} />
        </span>
      </span>
      <span className="stat-val">{values[1]}</span>
    </div>
  )
}

const EVENT_ICONS = { goal: '⚽', yellow: '🟨', red: '🟥', sub: '🔁' }

function MatchDetail({ match, league, onClose }) {
  const [tab, setTab] = useState('ringkasan')
  const [summary, setSummary] = useState(null)
  const [summaryState, setSummaryState] = useState('loading')
  useEffect(() => {
    setTab('ringkasan')
    setSummary(null)
    if (!match) return
    setSummaryState('loading')
    let cancelled = false
    fetchSummary(match.leagueId, match.id, match.home.id)
      .then((data) => { if (!cancelled) { setSummary(data); setSummaryState('ok') } })
      .catch(() => { if (!cancelled) setSummaryState('error') })
    return () => { cancelled = true }
  }, [match])
  if (!match) return null
  const events = summary?.events?.length ? summary.events : match.events
  const scorers = (side) => match.events.filter((e) => e.type === 'goal' && e.side === side)
  const lineups = summary?.lineups || []
  const lineupFor = (team) => lineups.find((l) => l.teamId === team.id)
  return (
    <div className="overlay" onClick={onClose}>
      <div className="detail" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="Tutup">✕</button>
        <div className="detail-league">{league.flag} {league.name} · {league.country}</div>
        <div className="detail-head">
          <div className="detail-team">
            <Crest team={match.home} size={54} />
            <span>{match.home.name}</span>
            <small>{scorers('home').map((e) => `${e.player} ${e.minute}`).join(', ')}</small>
          </div>
          <div className="detail-score">
            <strong>{match.homeGoals ?? '-'} : {match.awayGoals ?? '-'}</strong>
            <span className={match.status === 'in' ? 'live-text' : ''}>
              {match.status === 'in'
                ? `● Live ${match.statusName === 'STATUS_HALFTIME' ? 'HT' : match.clock}`
                : match.status === 'post' ? 'Selesai' : `Kick-off ${match.kickoffFull} WIB`}
            </span>
          </div>
          <div className="detail-team">
            <Crest team={match.away} size={54} />
            <span>{match.away.name}</span>
            <small>{scorers('away').map((e) => `${e.player} ${e.minute}`).join(', ')}</small>
          </div>
        </div>
        {(summary?.venue || match.venue) && (
          <p className="detail-venue">
            🏟 {summary?.venue || match.venue}
            {summary?.attendance ? ` · Penonton ${summary.attendance.toLocaleString('id-ID')}` : ''}
          </p>
        )}
        <div className="detail-tabs">
          {['ringkasan', 'statistik', 'susunan'].map((t) => (
            <button key={t} className={tab === t ? 'dtab active' : 'dtab'} onClick={() => setTab(t)}>
              {t === 'ringkasan' ? 'Ringkasan' : t === 'statistik' ? 'Statistik' : 'Susunan Pemain'}
            </button>
          ))}
        </div>
        {tab === 'ringkasan' && (
          <div className="timeline">
            {events.length === 0 && <p className="empty">{match.status === 'pre' ? 'Pertandingan belum dimulai.' : 'Belum ada kejadian tercatat.'}</p>}
            {events.map((event, i) => (
              <div key={i} className={`event ${event.side}`}>
                <span className="event-min">{event.minute}</span>
                <span className="event-icon">{EVENT_ICONS[event.type]}</span>
                <span>{event.player} <small>({event.side === 'home' ? match.home.short : match.away.short})</small></span>
              </div>
            ))}
          </div>
        )}
        {tab === 'statistik' && (
          <div className="stats">
            {summaryState === 'loading' && <p className="empty">Memuat statistik…</p>}
            {summaryState === 'error' && <p className="empty">Statistik tidak tersedia saat ini.</p>}
            {summaryState === 'ok' && summary.stats.length === 0 && <p className="empty">Statistik tersedia setelah pertandingan dimulai.</p>}
            {summaryState === 'ok' && summary.stats.map((stat) => (
              <StatBar key={stat.label} label={stat.label} values={stat.values} />
            ))}
          </div>
        )}
        {tab === 'susunan' && (
          <>
            {summaryState === 'loading' && <p className="empty">Memuat susunan pemain…</p>}
            {summaryState !== 'loading' && lineups.length === 0 && <p className="empty">Susunan pemain belum tersedia.</p>}
            <div className="lineups">
              {[match.home, match.away].map((team) => {
                const lineup = lineupFor(team)
                if (!lineup) return null
                return (
                  <div key={team.id} className="lineup">
                    <h4><Crest team={team} size={20} /> {team.name}</h4>
                    {lineup.formation && <p className="formation">Formasi {lineup.formation}</p>}
                    {lineup.starters.map((player, i) => (
                      <div key={i} className="player-row"><span>{player.jersey}</span>{player.name}<small>{player.position}</small></div>
                    ))}
                    {lineup.subs.length > 0 && <p className="formation subs-head">Cadangan</p>}
                    {lineup.subs.map((player, i) => (
                      <div key={i} className="player-row sub"><span>{player.jersey}</span>{player.name}<small>{player.position}</small></div>
                    ))}
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Standings({ league }) {
  const [groups, setGroups] = useState([])
  const [state, setState] = useState('loading')
  useEffect(() => {
    setState('loading')
    let cancelled = false
    fetchStandings(league.id)
      .then((data) => { if (!cancelled) { setGroups(data); setState('ok') } })
      .catch(() => { if (!cancelled) setState('error') })
    return () => { cancelled = true }
  }, [league])
  return (
    <section className="card">
      <div className="card-head">
        <h2>{league.flag} Klasemen {league.name}</h2>
        <span className="source-badge">Data ESPN</span>
      </div>
      {state === 'loading' && <p className="empty">Memuat klasemen…</p>}
      {state === 'error' && <p className="empty">Klasemen gagal dimuat. Coba lagi nanti.</p>}
      {state === 'ok' && groups.length === 0 && <p className="empty">Klasemen belum tersedia untuk liga ini.</p>}
      {state === 'ok' && groups.map((group) => (
        <div key={group.name}>
          {groups.length > 1 && <p className="group-name">{group.name}</p>}
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>#</th><th className="left">Tim</th><th>M</th><th>Me</th><th>S</th><th>K</th><th>GM</th><th>GK</th><th>SG</th><th>Poin</th></tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <tr key={row.name}>
                    <td style={row.noteColor ? { boxShadow: `inset 3px 0 0 ${row.noteColor}` } : undefined} title={row.note}>{row.rank}</td>
                    <td className="left team-cell">
                      <Crest team={row} size={22} />
                      {row.name}
                    </td>
                    <td>{row.played}</td><td>{row.win}</td><td>{row.draw}</td><td>{row.lose}</td>
                    <td>{row.gf}</td><td>{row.ga}</td><td>{row.gd}</td>
                    <td className="points">{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </section>
  )
}

export default function App() {
  const [offset, setOffset] = useState(0)
  const [matches, setMatches] = useState([])
  const [loadState, setLoadState] = useState('loading')
  const [failedLeagues, setFailedLeagues] = useState([])
  const [view, setView] = useState('pertandingan')
  const [leagueFilter, setLeagueFilter] = useState('semua')
  const [standingsLeague, setStandingsLeague] = useState(LEAGUES[0])
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [lastRefresh, setLastRefresh] = useState(null)
  const [flash, setFlash] = useState(null)
  const matchesRef = useRef([])

  const load = useCallback(async (nextOffset, silent = false) => {
    if (!silent) setLoadState('loading')
    try {
      const { matches: fresh, failed } = await fetchAllMatches(dateParam(nextOffset))
      const previous = new Map(matchesRef.current.map((m) => [m.id, m]))
      for (const match of fresh) {
        const before = previous.get(match.id)
        if (before && match.status === 'in' && (match.homeGoals > before.homeGoals || match.awayGoals > before.awayGoals)) {
          const scorer = match.events.filter((e) => e.type === 'goal').at(-1)
          setFlash(`⚽ GOL! ${match.home.name} ${match.homeGoals}-${match.awayGoals} ${match.away.name}${scorer ? ` — ${scorer.player} ${scorer.minute}` : ''}`)
          setTimeout(() => setFlash(null), 8000)
        }
      }
      matchesRef.current = fresh
      setMatches(fresh)
      setFailedLeagues(failed)
      setLoadState(failed.length === LEAGUES.length ? 'error' : 'ok')
      setLastRefresh(new Date())
    } catch {
      if (!silent) setLoadState('error')
    }
  }, [])

  useEffect(() => { load(offset) }, [offset, load])

  useEffect(() => {
    const timer = setInterval(() => load(offset, true), POLL_MS)
    return () => clearInterval(timer)
  }, [offset, load])

  const liveCount = matches.filter((m) => m.status === 'in').length
  const visible = useMemo(() => matches.filter((match) => {
    if (leagueFilter === 'live' && match.status !== 'in') return false
    if (leagueFilter !== 'semua' && leagueFilter !== 'live' && match.leagueId !== leagueFilter) return false
    if (query) {
      const q = query.toLowerCase()
      return match.home.name.toLowerCase().includes(q) || match.away.name.toLowerCase().includes(q)
    }
    return true
  }), [matches, leagueFilter, query])

  const selected = matches.find((m) => m.id === selectedId)
  const selectedLeague = selected ? LEAGUES.find((l) => l.id === selected.leagueId) : null
  const dateLabel = new Date(Date.now() + offset * 86400000).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><span className="brand-ball">⚽</span> Skor<span>Live</span></div>
        <div className="search">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari tim…" />
        </div>
        <div className="refresh-info">
          <span className="live-dot" /> {liveCount} live
          {lastRefresh && <> · diperbarui {lastRefresh.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</>}
        </div>
      </header>

      {flash && <div className="goal-flash">{flash}</div>}
      {loadState === 'error' && (
        <div className="error-banner">
          Data pertandingan gagal dimuat dari ESPN. Periksa koneksi lalu
          <button onClick={() => load(offset)}>coba lagi</button>
        </div>
      )}
      {loadState === 'ok' && failedLeagues.length > 0 && (
        <div className="warn-banner">Sebagian liga gagal dimuat: {failedLeagues.join(', ')}.</div>
      )}

      <nav className="tabs">
        <button className={view === 'pertandingan' ? 'tab active' : 'tab'} onClick={() => setView('pertandingan')}>Pertandingan</button>
        <button className={view === 'klasemen' ? 'tab active' : 'tab'} onClick={() => setView('klasemen')}>Klasemen</button>
      </nav>

      {view === 'pertandingan' ? (
        <>
          <div className="date-nav">
            <button onClick={() => { setOffset(offset - 1); setSelectedId(null) }}>‹ Kemarin</button>
            <div className="date-center">
              <strong>{offset === 0 ? 'Hari Ini' : offset === -1 ? 'Kemarin' : offset === 1 ? 'Besok' : dateLabel}</strong>
              <small>{dateLabel}</small>
            </div>
            <button onClick={() => { setOffset(offset + 1); setSelectedId(null) }}>Besok ›</button>
            {offset !== 0 && <button className="today-btn" onClick={() => { setOffset(0); setSelectedId(null) }}>Kembali ke Hari Ini</button>}
          </div>

          <div className="chips">
            <button className={leagueFilter === 'semua' ? 'chip active' : 'chip'} onClick={() => setLeagueFilter('semua')}>Semua Liga</button>
            <button className={leagueFilter === 'live' ? 'chip active live-chip' : 'chip live-chip'} onClick={() => setLeagueFilter('live')}>● Live ({liveCount})</button>
            {LEAGUES.map((league) => (
              <button key={league.id} className={leagueFilter === league.id ? 'chip active' : 'chip'} onClick={() => setLeagueFilter(league.id)}>
                {league.flag} {league.name}
              </button>
            ))}
          </div>

          {loadState === 'loading' && <p className="empty big">Memuat pertandingan…</p>}
          {loadState !== 'loading' && LEAGUES.filter((league) => visible.some((m) => m.leagueId === league.id)).map((league) => (
            <section key={league.id} className="card league-card">
              <div className="card-head">
                <h2>{league.flag} {league.name}</h2>
                <span className="country">{league.country}</span>
              </div>
              {visible.filter((m) => m.leagueId === league.id).map((match) => (
                <MatchRow key={match.id} match={match} onOpen={(m) => setSelectedId(m.id)} />
              ))}
            </section>
          ))}
          {loadState === 'ok' && visible.length === 0 && (
            <p className="empty big">
              {leagueFilter === 'live' ? 'Tidak ada pertandingan live saat ini.' : 'Tidak ada pertandingan pada tanggal ini.'}
            </p>
          )}
        </>
      ) : (
        <>
          <div className="chips">
            {LEAGUES.map((league) => (
              <button key={league.id} className={standingsLeague.id === league.id ? 'chip active' : 'chip'} onClick={() => setStandingsLeague(league)}>
                {league.flag} {league.name}
              </button>
            ))}
          </div>
          <Standings league={standingsLeague} />
        </>
      )}

      <footer>
        SkorLive — skor, jadwal, dan klasemen asli dari API publik ESPN (tidak resmi), diperbarui otomatis tiap 45 detik. Jam kick-off dalam WIB.
      </footer>

      <MatchDetail match={selected} league={selectedLeague} onClose={() => setSelectedId(null)} />
    </div>
  )
}
