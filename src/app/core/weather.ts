/** GET /organization-profile/weather (Open-Meteo via Manila API). */
export type Weather = {
  place: string;
  temp: number;
  high: number;
  low: number;
  summary: string;
  code?: number;
  isDay?: boolean;
  precipChance?: number | null;
};

export type WeatherSky =
  | 'clear-day'
  | 'clear-night'
  | 'partly-day'
  | 'partly-night'
  | 'cloudy'
  | 'fog'
  | 'rain'
  | 'snow'
  | 'storm';

export function weatherSky(w: Weather): WeatherSky {
  const c = w.code ?? 0;
  const day = w.isDay !== false;
  if (c === 0) return day ? 'clear-day' : 'clear-night';
  if (c <= 2) return day ? 'partly-day' : 'partly-night';
  if (c === 3) return 'cloudy';
  if (c === 45 || c === 48) return 'fog';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'storm';
  if (c >= 51) return 'rain';
  return 'cloudy';
}

export function weatherIsDay(w: Weather): boolean {
  return w.isDay !== false;
}

/** Daytime skies other than clear blue and storms are light, so text and icons on them go dark. */
export function weatherIsLight(w: Weather): boolean {
  if (!weatherIsDay(w)) return false;
  const s = weatherSky(w);
  return s !== 'clear-day' && s !== 'storm';
}

/** Lucide icon for the square weather tile. */
export function weatherIcon(w: Weather): string {
  const c = w.code ?? 0;
  const day = w.isDay !== false;
  if (c === 0) return day ? 'sun' : 'moon';
  if (c <= 2) return day ? 'cloud-sun' : 'cloud-moon';
  if (c === 3) return 'cloud';
  if (c === 45 || c === 48) return 'cloud-fog';
  if (c >= 51 && c <= 57) return 'cloud-drizzle';
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return 'cloud-rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'cloud-snow';
  if (c >= 95) return 'cloud-lightning';
  return 'cloud';
}

/** Sun/moon behind cloud for partly cloudy skies. */
export function weatherPeek(w: Weather): 'sun' | 'moon' | null {
  const s = weatherSky(w);
  if (s === 'partly-day') return 'sun';
  if (s === 'partly-night') return 'moon';
  return null;
}