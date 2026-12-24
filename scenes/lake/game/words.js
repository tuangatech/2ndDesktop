// The status line of the lake in the tray (DESIGN.md section 3: "Lake: autumn evening, light rain"): the season, the time of day
// and the weather, in a few words. Pure: a snapshot of `host.world` in, text out.

const SEASONS = { spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' };

/** The time of day in a word, from the world's phase and the local hour. */
export function dayWord(phase, hour) {
  if (phase === 'night') return 'night';
  if (phase === 'dawn') return 'dawn';
  if (phase === 'dusk') return 'dusk';
  if (phase === 'golden') return hour < 12 ? 'morning' : 'evening';
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}

/** The weather in a few words: the kind, and how much of it. */
export function weatherWord(weather) {
  const heavy = weather.precipitation >= 0.5;
  switch (weather.kind) {
    case 'clear':
      return 'clear';
    case 'partly':
      return 'partly cloudy';
    case 'cloudy':
      return 'cloudy';
    case 'fog':
      return 'fog';
    case 'drizzle':
      return 'drizzle';
    case 'rain':
      return heavy ? 'rain' : 'light rain';
    case 'storm':
      return 'storm';
    case 'snow':
      return heavy ? 'snow' : 'light snow';
    default:
      return String(weather.kind ?? 'calm');
  }
}

/**
 * "Lake: autumn evening, light rain" (with ", snow lying" when it lies and none falls).
 * @param {{season: {name: string}, daylight: {phase: string}, local: {hour: number}, weather: object, snowCover: number}} snapshot
 */
export function statusLine(snapshot) {
  const season = SEASONS[snapshot.season.name] ?? snapshot.season.name;
  const lying = snapshot.snowCover >= 0.3 && snapshot.weather.kind !== 'snow' ? ', snow lying' : '';
  return `Lake: ${season} ${dayWord(snapshot.daylight.phase, snapshot.local.hour)}, ${weatherWord(snapshot.weather)}${lying}`;
}
