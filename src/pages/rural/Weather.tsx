import { useEffect, useState } from 'react';
import { GlassCard } from '@/components/common/GlassCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Cloud, CloudRain, Sun, Wind, Droplets, LocateFixed, RefreshCcw, Search, Thermometer, Eye, Gauge } from 'lucide-react';
import { toast } from 'sonner';

type WeatherCode = number;

type ForecastDay = {
  date: string;
  tempMax: number;
  tempMin: number;
  condition: string;
  rainfall: number;
  rainProbability: number;
  windMax: number;
};

type LiveWeather = {
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  rainfall: number;
  windSpeed: number;
  windDirection: number;
  pressure: number;
  visibility: number;
  uvIndex: number;
  condition: string;
  forecast: ForecastDay[];
  locationName: string;
  updatedAt: string;
};

const weatherCodeLabel = (code: WeatherCode) => {
  if (code === 0) return 'Clear';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain Showers';
  if (code <= 86) return 'Snow Showers';
  return 'Thunderstorm';
};

export default function Weather() {
  const [currentWeather, setCurrentWeather] = useState<LiveWeather | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [unit, setUnit] = useState<'celsius' | 'fahrenheit'>(
    (localStorage.getItem('smartfarm_weather_unit') as 'celsius' | 'fahrenheit') || 'celsius'
  );
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('smartfarm_weather_location') || 'null');
      if (saved?.latitude && saved?.longitude) return saved;
    } catch {
      // Use the default location below.
    }
    return { latitude: 28.6139, longitude: 77.209 };
  });

  const getWeatherIcon = (condition: string) => {
    if (condition.includes('Rain')) return <CloudRain className="h-12 w-12 text-blue-500" />;
    if (condition.includes('Sunny')) return <Sun className="h-12 w-12 text-yellow-500" />;
    if (condition.includes('Cloud')) return <Cloud className="h-12 w-12 text-gray-500" />;
    return <Cloud className="h-12 w-12 text-gray-500" />;
  };

  const convertTemperature = (value: number) =>
    unit === 'fahrenheit' ? (value * 9) / 5 + 32 : value;

  const fetchWeather = async (latitude = coordinates.latitude, longitude = coordinates.longitude) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        latitude: String(latitude),
        longitude: String(longitude),
        current:
          'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,visibility',
        daily:
          'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,uv_index_max',
        timezone: 'auto',
        forecast_days: '7',
      });
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Weather API returned ${response.status}`);
      const data = await response.json();
      const current = data.current;
      const locationName =
        localStorage.getItem('smartfarm_weather_location_name') || 'Selected farm location';
      setCurrentWeather({
        temperature: current.temperature_2m,
        apparentTemperature: current.apparent_temperature,
        humidity: current.relative_humidity_2m,
        rainfall: current.rain ?? current.precipitation ?? 0,
        windSpeed: current.wind_speed_10m,
        windDirection: current.wind_direction_10m,
        pressure: current.surface_pressure,
        visibility: current.visibility ? current.visibility / 1000 : 0,
        uvIndex: data.daily.uv_index_max?.[0] ?? 0,
        condition: weatherCodeLabel(current.weather_code),
        forecast: data.daily.time.map((date: string, index: number) => ({
          date,
          tempMax: data.daily.temperature_2m_max[index],
          tempMin: data.daily.temperature_2m_min[index],
          condition: weatherCodeLabel(data.daily.weather_code[index]),
          rainfall: data.daily.precipitation_sum[index] ?? 0,
          rainProbability: data.daily.precipitation_probability_max[index] ?? 0,
          windMax: data.daily.wind_speed_10m_max[index] ?? 0,
        })),
        locationName,
        updatedAt: current.time,
      });
    } catch (error) {
      console.error('Live weather unavailable:', error);
      toast.error('Unable to load live weather');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather();
    const interval = window.setInterval(fetchWeather, 10 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, []);

  const searchLocation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!search.trim()) {
      toast.error('Enter a city or farm location');
      return;
    }
    try {
      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(search.trim())}&count=1&language=en&format=json`
      );
      if (!response.ok) throw new Error(`Location search failed (${response.status})`);
      const data = await response.json();
      const location = data.results?.[0];
      if (!location) {
        toast.error('Location not found');
        return;
      }
      const nextCoordinates = { latitude: location.latitude, longitude: location.longitude };
      const locationName = [location.name, location.admin1, location.country].filter(Boolean).join(', ');
      setCoordinates(nextCoordinates);
      localStorage.setItem('smartfarm_weather_location', JSON.stringify(nextCoordinates));
      localStorage.setItem('smartfarm_weather_location_name', locationName);
      await fetchWeather(location.latitude, location.longitude);
      toast.success(`Weather loaded for ${locationName}`);
    } catch (error) {
      console.error('Location search failed:', error);
      toast.error('Could not search the location');
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by this browser');
      return;
    }
    toast.info('Requesting your current location');
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const nextCoordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setCoordinates(nextCoordinates);
        localStorage.setItem('smartfarm_weather_location', JSON.stringify(nextCoordinates));
        localStorage.setItem('smartfarm_weather_location_name', 'My Current Location');
        await fetchWeather(nextCoordinates.latitude, nextCoordinates.longitude);
        toast.success('Weather updated from your location');
      },
      () => toast.error('Location access denied or unavailable'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const toggleUnit = () => {
    const nextUnit = unit === 'celsius' ? 'fahrenheit' : 'celsius';
    setUnit(nextUnit);
    localStorage.setItem('smartfarm_weather_unit', nextUnit);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="gradient-animate rounded-3xl p-6 text-white md:p-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">Live Farm Weather</h1>
            <p className="text-white/90">
              {currentWeather?.locationName || 'Loading farm location'} · Updates every 10 minutes
            </p>
          </div>
          <form onSubmit={searchLocation} className="flex w-full max-w-xl gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="bg-white pl-9 text-slate-900"
                placeholder="Search city or farm location"
              />
            </div>
            <Button type="submit" variant="secondary">Search</Button>
          </form>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={useCurrentLocation}>
            <LocateFixed className="mr-2 h-4 w-4" /> Use My Location
          </Button>
          <Button size="sm" variant="secondary" onClick={() => fetchWeather()} disabled={loading}>
            <RefreshCcw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button size="sm" variant="secondary" onClick={toggleUnit}>
            °{unit === 'celsius' ? 'C' : 'F'} / °{unit === 'celsius' ? 'F' : 'C'}
          </Button>
        </div>
      </div>

      {loading && !currentWeather ? (
        <GlassCard>
          <div className="h-64 animate-pulse rounded-2xl bg-accent" />
        </GlassCard>
      ) : currentWeather ? (
        <>
          <GlassCard title="Current Weather" description={`Live conditions · Updated ${new Date(currentWeather.updatedAt).toLocaleString()}`}>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-7">
              <div className="text-center">
                {getWeatherIcon(currentWeather.condition)}
                <p className="text-3xl font-bold mt-2">{convertTemperature(currentWeather.temperature).toFixed(1)}°{unit === 'celsius' ? 'C' : 'F'}</p>
                <p className="text-sm text-muted-foreground">{currentWeather.condition}</p>
              </div>
              <div className="text-center">
                <Thermometer className="h-10 w-10 mx-auto text-orange-500" />
                <p className="text-2xl font-bold mt-2">{convertTemperature(currentWeather.apparentTemperature).toFixed(1)}°</p>
                <p className="text-sm text-muted-foreground">Feels Like</p>
              </div>
              <div className="text-center">
                <Droplets className="h-10 w-10 mx-auto text-blue-500" />
                <p className="text-2xl font-bold mt-2">{currentWeather.humidity}%</p>
                <p className="text-sm text-muted-foreground">Humidity</p>
              </div>
              <div className="text-center">
                <CloudRain className="h-10 w-10 mx-auto text-blue-600" />
                <p className="text-2xl font-bold mt-2">{currentWeather.rainfall.toFixed(1)} mm</p>
                <p className="text-sm text-muted-foreground">Current Rain</p>
              </div>
              <div className="text-center">
                <Wind className="h-10 w-10 mx-auto text-gray-500" />
                <p className="text-2xl font-bold mt-2">{currentWeather.windSpeed.toFixed(1)} km/h</p>
                <p className="text-sm text-muted-foreground">Wind</p>
              </div>
              <div className="text-center">
                <Gauge className="h-10 w-10 mx-auto text-violet-500" />
                <p className="text-2xl font-bold mt-2">{currentWeather.pressure.toFixed(0)}</p>
                <p className="text-sm text-muted-foreground">hPa Pressure</p>
              </div>
              <div className="text-center">
                <Eye className="h-10 w-10 mx-auto text-emerald-500" />
                <p className="text-2xl font-bold mt-2">{currentWeather.visibility.toFixed(1)} km</p>
                <p className="text-sm text-muted-foreground">Visibility</p>
              </div>
            </div>
          </GlassCard>

          <GlassCard title="7-Day Farm Forecast" description="Precipitation, temperature, wind, and rain probability">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
              {currentWeather.forecast.map((day) => (
                <div key={day.date} className="rounded-xl bg-accent p-4 text-center hover-lift">
                  <p className="font-semibold">
                    {new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  </p>
                  <div className="flex justify-center py-3">{getWeatherIcon(day.condition)}</div>
                  <p className="text-xl font-bold">{convertTemperature(day.tempMax).toFixed(0)}° / {convertTemperature(day.tempMin).toFixed(0)}°</p>
                  <p className="mt-1 text-xs text-muted-foreground">{day.condition}</p>
                  <Badge variant="outline" className="mt-3 text-xs">
                    {day.rainfall.toFixed(1)} mm · {day.rainProbability}% rain
                  </Badge>
                  <p className="mt-2 text-xs text-muted-foreground">Wind {day.windMax.toFixed(0)} km/h</p>
                </div>
              ))}
            </div>
          </GlassCard>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {currentWeather.forecast.some((day) => day.rainfall >= 10) && (
              <GlassCard className="border-l-4 border-l-blue-500">
                <div className="flex items-start gap-3">
                  <CloudRain className="h-6 w-6 text-blue-600" />
                  <div>
                    <h3 className="font-semibold">Heavy Rain Risk</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Protect sensitive crops, improve drainage, and pause scheduled irrigation when rainfall is forecast.</p>
                  </div>
                </div>
              </GlassCard>
            )}
            {currentWeather.windSpeed >= 25 && (
              <GlassCard className="border-l-4 border-l-amber-500">
                <div className="flex items-start gap-3">
                  <Wind className="h-6 w-6 text-amber-600" />
                  <div>
                    <h3 className="font-semibold">High Wind Advisory</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Secure covers, inspect supports, and avoid spraying chemicals until winds decrease.</p>
                  </div>
                </div>
              </GlassCard>
            )}
            <GlassCard className="border-l-4 border-l-emerald-500">
              <div>
                <h3 className="font-semibold">Irrigation Recommendation</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {currentWeather.forecast[0].rainfall >= 5
                    ? 'Postpone irrigation: measurable rain is forecast today.'
                    : currentWeather.humidity < 45
                      ? 'Consider moderate irrigation because humidity is low.'
                      : 'Maintain the normal irrigation schedule and monitor soil moisture.'}
                </p>
              </div>
            </GlassCard>
          </div>
        </>
      ) : null}
    </div>
  );
}