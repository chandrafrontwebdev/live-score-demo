const SITE = 'https://site.api.espn.com/apis/site/v2/sports/soccer'
const CORE = 'https://site.api.espn.com/apis/v2/sports/soccer'

export const LEAGUES = [
  { id: 'eng.1', name: 'Premier League', country: 'Inggris', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  { id: 'esp.1', name: 'La Liga', country: 'Spanyol', flag: '🇪🇸' },
  { id: 'ita.1', name: 'Serie A', country: 'Italia', flag: '🇮🇹' },
  { id: 'ger.1', name: 'Bundesliga', country: 'Jerman', flag: '🇩🇪' },
  { id: 'fra.1', name: 'Ligue 1', country: 'Prancis', flag: '🇫🇷' },
  { id: 'uefa.champions', name: 'Liga Champions', country: 'Eropa', flag: '🏆' },
  { id: 'uefa.europa', name: 'Liga Europa', country: 'Eropa', flag: '🟠' },
  { id: 'idn.1', name: 'Super League', country: 'Indonesia', flag: '🇮🇩' },
]

async function getJson(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`ESPN ${res.status}`)
  return res.json()
}

function mapTeam(competitor) {
  const team = competitor.team || {}
  return {
    id: team.id,
    name: team.displayName || team.name || '-',
    short: team.abbreviation || (team.displayName || '').slice(0, 3).toUpperCase(),
    badge: team.logo || null,
    color: team.color ? `#${team.color}` : '#334155',
  }
}

function eventType(text) {
  if (/goal|penalty - scored/i.test(text)) return 'goal'
  if (/yellow card/i.test(text)) return 'yellow'
  if (/red card/i.test(text)) return 'red'
  if (/substitution/i.test(text)) return 'sub'
  return null
}

function mapEvent(event, leagueId, leagueLogo) {
  const competition = event.competitions?.[0] || {}
  const competitors = competition.competitors || []
  const home = competitors.find((c) => c.homeAway === 'home') || competitors[0] || {}
  const away = competitors.find((c) => c.homeAway === 'away') || competitors[1] || {}
  const homeTeam = mapTeam(home)
  const awayTeam = mapTeam(away)
  const state = event.status?.type?.state || 'pre'
  const kickoff = new Date(event.date)
  return {
    id: event.id,
    leagueId,
    leagueLogo: leagueLogo || null,
    date: event.date,
    kickoffWib: kickoff.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }),
    kickoffFull: kickoff.toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }),
    status: state,
    statusName: event.status?.type?.name || '',
    clock: event.status?.displayClock || '',
    home: homeTeam,
    away: awayTeam,
    homeGoals: state === 'pre' ? null : Number(home.score ?? 0),
    awayGoals: state === 'pre' ? null : Number(away.score ?? 0),
    venue: competition.venue?.fullName || '',
    events: (competition.details || []).map((detail) => {
      const type = eventType(detail.type?.text || '')
      if (!type || type === 'sub') return null
      return {
        minute: detail.clock?.displayValue || '',
        type,
        side: detail.team?.id === homeTeam.id ? 'home' : 'away',
        player: detail.athletesInvolved?.[0]?.displayName || '',
      }
    }).filter(Boolean),
  }
}

export async function fetchLeagueMatches(leagueId, yyyymmdd) {
  const data = await getJson(`${SITE}/${leagueId}/scoreboard?dates=${yyyymmdd}&limit=100`)
  const leagueLogo = data.leagues?.[0]?.logos?.[0]?.href || null
  return (data.events || []).map((event) => mapEvent(event, leagueId, leagueLogo))
}

export async function fetchAllMatches(yyyymmdd) {
  const results = await Promise.allSettled(LEAGUES.map((league) => fetchLeagueMatches(league.id, yyyymmdd)))
  const matches = []
  const failed = []
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') matches.push(...result.value)
    else failed.push(LEAGUES[i].name)
  })
  matches.sort((a, b) => new Date(a.date) - new Date(b.date))
  return { matches, failed }
}

function statValue(stats, name) {
  const found = (stats || []).find((s) => s.name === name)
  return found ? found.displayValue : '-'
}

export async function fetchStandings(leagueId) {
  const data = await getJson(`${CORE}/${leagueId}/standings`)
  return (data.children || []).map((child) => ({
    name: child.name,
    rows: (child.standings?.entries || []).map((entry) => ({
      rank: Number(statValue(entry.stats, 'rank')) || 0,
      name: entry.team?.displayName || '-',
      short: entry.team?.abbreviation || '',
      badge: entry.team?.logos?.[0]?.href || null,
      color: entry.team?.color ? `#${entry.team.color}` : '#334155',
      played: statValue(entry.stats, 'gamesPlayed'),
      win: statValue(entry.stats, 'wins'),
      draw: statValue(entry.stats, 'ties'),
      lose: statValue(entry.stats, 'losses'),
      gf: statValue(entry.stats, 'pointsFor'),
      ga: statValue(entry.stats, 'pointsAgainst'),
      gd: statValue(entry.stats, 'pointDifferential'),
      points: statValue(entry.stats, 'points'),
      note: entry.note?.description || '',
      noteColor: entry.note?.color || '',
    })).sort((a, b) => a.rank - b.rank),
  })).filter((group) => group.rows.length > 0)
}

const STAT_LABELS = [
  ['possessionPct', 'Penguasaan Bola %'],
  ['totalShots', 'Tembakan'],
  ['shotsOnTarget', 'Tembakan ke Gawang'],
  ['wonCorners', 'Sepak Pojok'],
  ['foulsCommitted', 'Pelanggaran'],
  ['offsides', 'Offside'],
  ['saves', 'Penyelamatan'],
  ['yellowCards', 'Kartu Kuning'],
  ['redCards', 'Kartu Merah'],
]

export async function fetchSummary(leagueId, eventId, homeId) {
  const data = await getJson(`${SITE}/${leagueId}/summary?event=${eventId}`)
  const teams = data.boxscore?.teams || []
  const homeStats = teams.find((t) => t.team?.id === homeId)?.statistics
  const awayStats = teams.find((t) => t.team?.id !== homeId)?.statistics
  const stats = STAT_LABELS.map(([key, label]) => {
    const home = parseFloat(statValue(homeStats, key))
    const away = parseFloat(statValue(awayStats, key))
    if (Number.isNaN(home) || Number.isNaN(away)) return null
    return { key, label, values: [home, away] }
  }).filter(Boolean)
  const events = (data.keyEvents || []).map((event) => {
    const type = eventType(event.type?.text || '')
    if (!type) return null
    return {
      minute: event.clock?.displayValue || '',
      type,
      side: event.team?.id === homeId ? 'home' : 'away',
      player: event.participants?.[0]?.athlete?.displayName || '',
      text: event.text || '',
    }
  }).filter(Boolean)
  const lineups = (data.rosters || []).map((roster) => ({
    teamId: roster.team?.id,
    name: roster.team?.displayName || '-',
    formation: roster.formation || '',
    starters: (roster.roster || []).filter((p) => p.starter).map((p) => ({
      name: p.athlete?.displayName || '-',
      jersey: p.jersey || '',
      position: p.position?.abbreviation || '',
    })),
    subs: (roster.roster || []).filter((p) => !p.starter).map((p) => ({
      name: p.athlete?.displayName || '-',
      jersey: p.jersey || '',
      position: p.position?.abbreviation || '',
    })),
  }))
  return {
    stats,
    events,
    lineups,
    venue: data.gameInfo?.venue?.fullName || '',
    attendance: data.gameInfo?.attendance || null,
  }
}
