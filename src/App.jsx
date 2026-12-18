import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LEAGUES, fetchAllMatches, fetchStandings, fetchSummary } from './api.js'

const POLL_MS = 45000

function dateParam(offset) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const get = (type) => Number(parts.find((p) => p.type === type).value)
  const base = new Date(Date.UTC(get('year'), get('month') - 1, get('day') + offset))
  return base.toISOString().slice(0, 10).replaceAll('-', '')
}

function pillLabel(offset) {
  if (offset === 0) return 'Hari Ini'
  if (offset === -1) return 'Kemarin'
  if (offset === 1) return 'Besok'
  return new Date(Date.now() + offset * 86400000).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })
}

function Crest({ team, size = 26 }) {
  if (team.badge) return <img className="crest-img" src={team.badge} alt="" width={size} height={size} loading="lazy" />
  return (
    <span className="crest" style={{ background: team.color, width: size, height: size, fontSize: size * 0.32 }}>
      {team.short.slice(0, 3)}
    </span>
  )
}

function LeagueMark({ league, matches, size = 34 }) {
  const logo = matches.find((m) => m.leagueLogo)?.leagueLogo
  if (logo) return <img className="league-logo" src={logo} alt="" width={size} height={size} loading="lazy" />
  return <span className="league-flag" style={{ fontSize: size * 0.72 }}>{league.flag}</span>
}

function StatusBlock({ match }) {
  if (match.status === 'in') {
    return (
      <span className="status-block live">
        <strong>{match.statusName === 'STATUS_HALFTIME' ? 'HT' : match.clock || 'LIVE'}</strong>
        <small>LIVE</small>
      </span>
    )
  }
  if (match.status === 'post') {
    return (
      <span className="status-block ft">
        <strong>FT</strong>
        <small>Selesai</small>
      </span>
    )
  }
  return (
    <span className="status-block ns">
      <strong>{match.kickoffWib}</strong>
      <small>WIB</small>
    </span>
  )
}

function MatchCard({ match, onOpen }) {
  const started = match.status !== 'pre'
  const homeWin = started && match.homeGoals > match.awayGoals
  const awayWin = started && match.awayGoals > match.homeGoals
  return (
    <button className={`match-card ${match.status === 'in' ? 'is-live' : ''}`} onClick={() => onOpen(match)}>
      <StatusBlock match={match} />
      <span className={`card-team ${homeWin ? 'winner' : ''}`}>
        <Crest team={match.home} size={28} />
        <span className="card-team-name">{match.home.name}</span>
      </span>
      <span className={`card-score ${homeWin ? 'winner' : ''}`}>{started ? match.homeGoals : '–'}</span>
      <span className="card-dash">–</span>
      <span className={`card-team ${awayWin ? 'winner' : ''}`}>
        <Crest team={match.away} size={28} />
        <span className="card-team-name">{match.away.name}</span>
      </span>
      <span className={`card-score ${awayWin ? 'winner' : ''}`}>{started ? match.awayGoals : '–'}</span>
    </button>
  )
}

const HERO_STATS = [
  ['possessionPct', 'Penguasaan Bola', '%'],
  ['totalShots', 'Tembakan', ''],
  ['shotsOnTarget', 'Tepat Sasaran', ''],
  ['wonCorners', 'Sepak Pojok', ''],
]

function pickFeatured(matches) {
  if (matches.length === 0) return null
  const live = matches.filter((m) => m.status === 'in')
  if (live.length > 0) {
    return [...live].sort((a, b) => (b.homeGoals + b.awayGoals) - (a.homeGoals + a.awayGoals) || new Date(a.date) - new Date(b.date))[0]
  }
  const finished = matches.filter((m) => m.status === 'post')
  if (finished.length > 0) {
    return [...finished].sort((a, b) => new Date(b.date) - new Date(a.date) || (b.homeGoals + b.awayGoals) - (a.homeGoals + a.awayGoals))[0]
  }
  return [...matches].sort((a, b) => new Date(a.date) - new Date(b.date))[0]
}

function Hero({ match, league, onOpen }) {
  const [summary, setSummary] = useState(null)
  const [summaryDone, setSummaryDone] = useState(false)
  const [ranks, setRanks] = useState({})
  useEffect(() => {
    setSummary(null)
    setSummaryDone(false)
    setRanks({})
    if (!match) return
    let cancelled = false
    if (match.status !== 'pre') {
      fetchSummary(match.leagueId, match.id, match.home.id)
        .then((data) => { if (!cancelled) { setSummary(data); setSummaryDone(true) } })
        .catch(() => { if (!cancelled) setSummaryDone(true) })
    }
    fetchStandings(match.leagueId)
      .then((groups) => {
        if (cancelled) return
        const found = {}
        for (const group of groups) {
          for (const row of group.rows) {
            if (row.name === match.home.name) found.home = row.rank
            if (row.name === match.away.name) found.away = row.rank
          }
        }
        setRanks(found)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [match?.id, match?.status, match?.homeGoals, match?.awayGoals])
  if (!match) return null
  const started = match.status !== 'pre'
  const scorers = (side) => match.events.filter((e) => e.type === 'goal' && e.side === side)
  const strip = HERO_STATS
    .map(([key, label, suffix]) => {
      const stat = summary?.stats.find((s) => s.key === key)
      return stat ? { label, suffix, values: stat.values } : null
    })
    .filter(Boolean)
  return (
    <section className="hero">
      <div className="hero-top">
        <span className="hero-league">
          <LeagueMark league={league} matches={[match]} size={26} />
          {league.name}
        </span>
        {match.venue && <span className="hero-venue">⌖ {match.venue}</span>}
        <span className="hero-tag">
          {match.status === 'in' ? 'Pertandingan Unggulan' : match.status === 'post' ? 'Hasil Terakhir' : 'Pertandingan Berikutnya'}
        </span>
      </div>
      <div className="hero-main">
        <div className="hero-team">
          <Crest team={match.home} size={92} />
          <h2>{match.home.name}</h2>
          {ranks.home ? <span className="hero-rank">Peringkat {ranks.home}</span> : <span className="hero-rank">{match.home.short}</span>}
          <ul className="hero-scorers">
            {scorers('home').map((e, i) => <li key={i}>{e.player} <span>{e.minute}</span></li>)}
          </ul>
        </div>
        <div className="hero-center">
          {match.status === 'in' && (
            <span className="live-badge"><span className="live-dot" /> LIVE <strong>{match.statusName === 'STATUS_HALFTIME' ? 'HT' : match.clock}</strong></span>
          )}
          {match.status === 'post' && <span className="ft-badge">SELESAI · FT</span>}
          {match.status === 'pre' && <span className="kickoff-badge">KICK-OFF {match.kickoffWib} WIB</span>}
          {started ? (
            <div className="hero-score">{match.homeGoals}<span className="hero-dash" />{match.awayGoals}</div>
          ) : (
            <div className="hero-score vs">VS</div>
          )}
          <span className="hero-sub">
            {match.status === 'in'
              ? match.statusName === 'STATUS_HALFTIME' ? 'Jeda Babak Pertama' : 'Sedang Berlangsung'
              : match.status === 'post' ? match.kickoffFull + ' WIB' : match.kickoffFull + ' WIB'}
          </span>
        </div>
        <div className="hero-team">
          <Crest team={match.away} size={92} />
          <h2>{match.away.name}</h2>
          {ranks.away ? <span className="hero-rank">Peringkat {ranks.away}</span> : <span className="hero-rank">{match.away.short}</span>}
          <ul className="hero-scorers">
            {scorers('away').map((e, i) => <li key={i}>{e.player} <span>{e.minute}</span></li>)}
          </ul>
        </div>
      </div>
      <div className="hero-strip">
        {strip.length > 0 ? strip.map((stat) => (
          <div key={stat.label} className="hero-stat">
            <small>{stat.label}</small>
            <strong>{stat.values[0]}{stat.suffix}<span>–</span>{stat.values[1]}{stat.suffix}</strong>
            {stat.suffix === '%' && (
              <span className="possession-bar"><span style={{ width: `${stat.values[0]}%` }} /></span>
            )}
          </div>
        )) : (
          <div className="hero-stat wide">
            <small>{match.status === 'pre' ? 'Jadwal Pertandingan' : 'Statistik Pertandingan'}</small>
            <strong className="hero-stat-text">
              {match.status === 'pre' ? `${match.kickoffFull} WIB` : summaryDone ? 'Statistik tidak tersedia untuk pertandingan ini' : 'Memuat statistik asli…'}
            </strong>
          </div>
        )}
        <button className="hero-cta" onClick={() => onOpen(match)}>Detail Pertandingan ›</button>
      </div>
    </section>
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
            <Crest team={match.home} size={64} />
            <span>{match.home.name}</span>
            <small>{scorers('home').map((e) => `${e.player} ${e.minute}`).join(', ')}</small>
          </div>
          <div className="detail-score">
            <strong>{match.homeGoals ?? '-'}<span>–</span>{match.awayGoals ?? '-'}</strong>
            <span className={match.status === 'in' ? 'live-text' : ''}>
              {match.status === 'in'
                ? `● Live ${match.statusName === 'STATUS_HALFTIME' ? 'HT' : match.clock}`
                : match.status === 'post' ? 'Selesai' : `Kick-off ${match.kickoffFull} WIB`}
            </span>
          </div>
          <div className="detail-team">
            <Crest team={match.away} size={64} />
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
    <section className="card standings-card">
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

  const featured = useMemo(() => pickFeatured(visible), [visible])
  const featuredLeague = featured ? LEAGUES.find((l) => l.id === featured.leagueId) : null
  const selected = matches.find((m) => m.id === selectedId)
  const selectedLeague = selected ? LEAGUES.find((l) => l.id === selected.leagueId) : null
  const dateLabel = new Date(Date.now() + offset * 86400000).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })
  const goDate = (next) => { setOffset(next); setSelectedId(null) }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Skor<span>Live</span></div>
        <nav className="main-nav">
          <button className={view === 'pertandingan' && leagueFilter !== 'live' ? 'nav-link active' : 'nav-link'} onClick={() => { setView('pertandingan'); setLeagueFilter('semua') }}>Skor Langsung</button>
          <button className={view === 'pertandingan' && leagueFilter === 'live' ? 'nav-link active' : 'nav-link'} onClick={() => { setView('pertandingan'); setLeagueFilter('live') }}>Live</button>
          <button className={view === 'klasemen' ? 'nav-link active' : 'nav-link'} onClick={() => setView('klasemen')}>Klasemen</button>
        </nav>
        <div className="header-right">
          <div className="date-pills">
            <button className="pill-arrow" onClick={() => goDate(offset - 1)} aria-label="Hari sebelumnya">‹</button>
            {[offset - 1, offset, offset + 1].map((value) => (
              <button key={value} className={value === offset ? 'date-pill active' : 'date-pill'} onClick={() => goDate(value)}>
                {pillLabel(value)}
              </button>
            ))}
            <button className="pill-arrow" onClick={() => goDate(offset + 1)} aria-label="Hari berikutnya">›</button>
          </div>
          <div className="search">
            <span className="search-icon">⌕</span>
            <input value={query} onChange={(e) => { setQuery(e.target.value); setView('pertandingan') }} placeholder="Cari tim…" />
          </div>
          <button className="live-count" onClick={() => { setView('pertandingan'); setLeagueFilter('live') }}>
            <span className="live-dot" /> {liveCount} LIVE
          </button>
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

      <main className="page">
        {view === 'pertandingan' ? (
          <>
            <div className="page-head">
              <h1>{offset === 0 ? 'Pertandingan Hari Ini' : `Pertandingan ${pillLabel(offset)}`}</h1>
              <span className="page-date">
                {dateLabel}
                {lastRefresh && <> · diperbarui {lastRefresh.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Jakarta' })} WIB</>}
              </span>
            </div>

            {loadState === 'loading' && <p className="empty big">Memuat pertandingan…</p>}
            {loadState !== 'loading' && featured && (
              <Hero match={featured} league={featuredLeague} onOpen={(m) => setSelectedId(m.id)} />
            )}

            <div className="chips">
              <button className={leagueFilter === 'semua' ? 'chip active' : 'chip'} onClick={() => setLeagueFilter('semua')}>Semua Liga</button>
              <button className={leagueFilter === 'live' ? 'chip active live-chip' : 'chip live-chip'} onClick={() => setLeagueFilter('live')}>● Live ({liveCount})</button>
              {LEAGUES.map((league) => (
                <button key={league.id} className={leagueFilter === league.id ? 'chip active' : 'chip'} onClick={() => setLeagueFilter(league.id)}>
                  {league.flag} {league.name}
                </button>
              ))}
            </div>

            <div className="league-grid">
              {loadState !== 'loading' && LEAGUES.filter((league) => visible.some((m) => m.leagueId === league.id)).map((league) => {
                const leagueMatches = visible.filter((m) => m.leagueId === league.id)
                const leagueLive = leagueMatches.filter((m) => m.status === 'in').length
                return (
                  <section key={league.id} className="league-column">
                    <div className="league-head">
                      <LeagueMark league={league} matches={leagueMatches} />
                      <div className="league-title">
                        <h2>{league.name}</h2>
                        <small>{league.country}</small>
                      </div>
                      {leagueLive > 0 && <span className="league-live-badge"><span className="live-dot" /> {leagueLive} LIVE</span>}
                      <button className="view-all" onClick={() => setLeagueFilter(league.id)}>Lihat semua ›</button>
                    </div>
                    <div className="match-list">
                      {leagueMatches.map((match) => (
                        <MatchCard key={match.id} match={match} onOpen={(m) => setSelectedId(m.id)} />
                      ))}
                    </div>
                  </section>
                )
              })}
            </div>
            {loadState === 'ok' && visible.length === 0 && (
              <p className="empty big">
                {leagueFilter === 'live' ? 'Tidak ada pertandingan live saat ini.' : 'Tidak ada pertandingan pada tanggal ini.'}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="page-head">
              <h1>Klasemen Liga</h1>
              <span className="page-date">Posisi dan poin asli dari ESPN</span>
            </div>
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
      </main>

      <footer>
        <span>© SkorLive — Skor Langsung. Data Asli.</span>
        <span className="footer-leagues">Premier League · La Liga · Serie A · Bundesliga · Ligue 1 · Liga Champions · Liga Europa · Super League</span>
        <span>Skor, jadwal, dan klasemen asli dari API publik ESPN (tidak resmi), diperbarui tiap 45 detik. Jam kick-off WIB. <span className="live-dot" /></span>
      </footer>

      <MatchDetail match={selected} league={selectedLeague} onClose={() => setSelectedId(null)} />
    </div>
  )
}
