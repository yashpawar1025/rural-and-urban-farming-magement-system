import { useEffect, useState } from 'react';
import { GlassCard } from '@/components/common/GlassCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LocateFixed, RefreshCcw, Search, CloudRain } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Sun, Droplets } from 'lucide-react';

export default function UrbanWeather() {
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [locationName, setLocationName] = useState('Selected urban location');
  const [currentWeather, setCurrentWeather] = useState({
    temperature: 0,
    humidity: 0,
    uvIndex: 0,
    rainfall: 0,
    condition: 'Loading',
  });
  const [forecast, setForecast] = useState<Array<{ day: string; temp: number; condition: string; rainfall: number }>>([]);

  const loadWeather = async (latitude = 28.6139, longitude = 77.209) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        latitude: String(latitude),
        longitude: String(longitude),
        current: 'temperature_2m,relative_humidity_2m,rain,weather_code',
        daily: 'weather_code,temperature_2m_max,precipitation_sum,precipitation_probability_max,uv_index_max',
        timezone: 'auto',
        forecast_days: '3',
      });
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Weather API returned ${response.status}`);
      const data = await response.json();
      const codeLabel = (code: number) =>
        code === 0 ? 'Clear' : code <= 3 ? 'Partly Cloudy' : code <= 48 ? 'Fog' :
        code <= 67 ? 'Rain' : code <= 82 ? 'Rain Showers' : 'Thunderstorm';
      setCurrentWeather({
        temperature: data.current.temperature_2m,
        humidity: data.current.relative_humidity_2m,
        uvIndex: data.daily.uv_index_max?.[0] ?? 0,
        rainfall: data.current.rain ?? 0,
        condition: codeLabel(data.current.weather_code),
      });
      setForecast(data.daily.time.map((date: string, index: number) => ({
        day: new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
        temp: data.daily.temperature_2m_max[index],
        condition: codeLabel(data.daily.weather_code[index]),
        rainfall: data.daily.precipitation_sum[index] ?? 0,
      })));
    } catch (error) {
      console.error('Urban live weather failed:', error);
      toast.error('Unable to load live weather');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWeather();
    const interval = window.setInterval(() => loadWeather(), 10 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, []);

  const searchLocation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!search.trim()) return;
    try {
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(search.trim())}&count=1&language=en&format=json`);
      const data = await response.json();
      const location = data.results?.[0];
      if (!location) {
        toast.error('Location not found');
        return;
      }
      const name = [location.name, location.admin1, location.country].filter(Boolean).join(', ');
      setLocationName(name);
      await loadWeather(location.latitude, location.longitude);
      toast.success(`Weather loaded for ${name}`);
    } catch {
      toast.error('Could not search location');
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        setLocationName('My Current Location');
        await loadWeather(position.coords.latitude, position.coords.longitude);
        toast.success('Weather updated from your location');
      },
      () => toast.error('Location access denied'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const wateringRecommendation = forecast[1]?.rainfall > 5
    ? 'Skip watering tomorrow - rain expected'
    : 'Water as scheduled - no significant rain expected';

  return (
    <div className="p-6 space-y-6">
      <div className="gradient-animate rounded-3xl p-8 text-white">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">Live Urban Weather</h1>
            <p className="text-white/90">{locationName} · Refreshes every 10 minutes</p>
          </div>
          <form onSubmit={searchLocation} className="flex w-full max-w-md gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input className="bg-white pl-9 text-slate-900" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search city" />
            </div>
            <Button type="submit" variant="secondary">Search</Button>
          </form>
        </div>
        <div className="mt-4 flex gap-2">
          <Button size="sm" variant="secondary" onClick={useCurrentLocation}><LocateFixed className="mr-2 h-4 w-4" />Use Location</Button>
          <Button size="sm" variant="secondary" onClick={() => loadWeather()} disabled={loading}><RefreshCcw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh</Button>
        </div>
      </div>

      <GlassCard title="Current Weather" description="Local conditions">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div className="text-center">
            <Sun className="h-12 w-12 mx-auto text-yellow-500" />
            <p className="text-3xl font-bold mt-2">{currentWeather.temperature}°C</p>
            <p className="text-sm text-muted-foreground">{currentWeather.condition}</p>
          </div>
          <div className="text-center">
            <Droplets className="h-12 w-12 mx-auto text-blue-500" />
            <p className="text-3xl font-bold mt-2">{currentWeather.humidity}%</p>
            <p className="text-sm text-muted-foreground">Humidity</p>
          </div>
          <div className="text-center">
            <Sun className="h-12 w-12 mx-auto text-orange-500" />
            <p className="text-3xl font-bold mt-2">{currentWeather.uvIndex}</p>
            <p className="text-sm text-muted-foreground">UV Index</p>
          </div>
          <div className="text-center">
            <CloudRain className="h-12 w-12 mx-auto text-blue-500" />
            <p className="text-3xl font-bold mt-2">{currentWeather.rainfall.toFixed(1)}mm</p>
            <p className="text-sm text-muted-foreground">Rainfall</p>
          </div>
        </div>
      </GlassCard>

      <GlassCard title="3-Day Forecast" description="Weather predictions">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {forecast.map((day, index) => (
            <div key={index} className="p-4 bg-accent rounded-lg text-center hover-lift">
              <p className="font-semibold mb-2">{day.day}</p>
              {day.condition.includes('Rain') ? (
                <Droplets className="h-12 w-12 mx-auto text-blue-500" />
              ) : (
                <Sun className="h-12 w-12 mx-auto text-yellow-500" />
              )}
              <p className="text-2xl font-bold mt-2">{day.temp}°C</p>
              <p className="text-sm text-muted-foreground mt-1">{day.condition}</p>
              {day.rainfall > 0 && (
                <Badge variant="outline" className="mt-2">{day.rainfall}mm rain</Badge>
              )}
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard title="Watering Recommendation" description="Based on weather forecast" className="border-l-4 border-l-primary">
        <div className="flex items-start gap-3">
          <Droplets className="h-6 w-6 text-primary flex-shrink-0 mt-1" />
          <div>
            <p className="font-semibold mb-2">{wateringRecommendation}</p>
            <p className="text-sm text-muted-foreground">
              Adjust your irrigation schedule based on upcoming weather conditions to save water and optimize plant health.
            </p>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
