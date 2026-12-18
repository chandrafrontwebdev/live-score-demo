# SkorLive — Live Score

A broadcast-TV-style football live-score web app built with React + Vite.
Near-black theme with a neon green accent, bold condensed typography, a
featured-match hero with a real stats strip, league columns of match cards,
Indonesian UI labels, and real match data.

## Features

- Real fixtures, live scores, and results grouped by league: Premier League,
  La Liga, Serie A, Bundesliga, Ligue 1, Champions League, Europa League, and
  the Indonesian Super League
- Yesterday / today / tomorrow navigation, league filter chips, a "Live only"
  filter, and team search
- Live matches with pulsing indicator and match clock, real team crests, and
  kick-off times in WIB (UTC+7); scores poll every 45 seconds and a goal
  banner flashes when a live score changes
- Match detail view: goal/card/substitution timeline, team statistics with
  comparison bars (possession, shots, corners, fouls, and more), real
  lineups with formations and substitutes, venue and attendance
- Standings tab per league with qualification/relegation zone markers from the
  data source
- Loading, partial-failure, and offline error states with retry

## Data source

All data comes from ESPN's public scoreboard API — the same unofficial JSON
endpoints ESPN's own website uses. No API key is required and CORS is open,
so the browser calls it directly:

- Scoreboard: `https://site.api.espn.com/apis/site/v2/sports/soccer/{league}/scoreboard?dates=YYYYMMDD`
- Standings: `https://site.api.espn.com/apis/v2/sports/soccer/{league}/standings`
- Match summary: `https://site.api.espn.com/apis/site/v2/sports/soccer/{league}/summary?event={id}`

League slugs used: `eng.1`, `esp.1`, `ita.1`, `ger.1`, `fra.1`,
`uefa.champions`, `uefa.europa`, `idn.1`. The mapping layer lives in
`src/api.js`; adding another ESPN league is one entry in its `LEAGUES` list.

Honest note: this is an unofficial, undocumented API. It is free and works
today, but ESPN can change or restrict it at any time, and it is not licensed
for commercial use. For a production product, swap `src/api.js` for a
licensed provider (API-Football, football-data.org, Sportmonks) returning the
same shapes.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The static output in `dist/` deploys anywhere (Vercel, Netlify, GitHub Pages).

## License

MIT
