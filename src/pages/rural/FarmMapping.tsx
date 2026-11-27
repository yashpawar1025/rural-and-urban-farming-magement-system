import { useEffect, useMemo, useState } from 'react';
import { GlassCard } from '@/components/common/GlassCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { getFarmMapping, upsertFarmMapping, batchUpsertFarmMapping } from '@/db/api';
import { toast } from 'sonner';
import { Download, RefreshCcw, RotateCcw } from 'lucide-react';

export default function FarmMapping() {
  const { user } = useAuth();
  const [selectedCrop, setSelectedCrop] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const crops = ['Wheat', 'Corn', 'Rice', 'Soybeans', 'Cotton', 'Vegetables', 'Fallow'];
  const gridSize = 6;

  const refreshMapping = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const records = await getFarmMapping(user.id);
      setSelectedCrop(Object.fromEntries(records.map((record) => [
        record.grid_position,
        record.crop_assigned || 'Fallow',
      ])));
    } catch (error) {
      console.error('Failed to load farm mapping:', error);
      toast.error('Could not load the field map');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMapping();
  }, [user]);

  const getCropColor = (crop: string) => {
    const colors: Record<string, string> = {
      'Wheat': 'bg-yellow-200',
      'Corn': 'bg-yellow-400',
      'Rice': 'bg-green-300',
      'Soybeans': 'bg-green-500',
      'Cotton': 'bg-white',
      'Vegetables': 'bg-green-600',
      'Fallow': 'bg-gray-300',
    };
    return colors[crop] || 'bg-gray-200';
  };

  const handleCellClick = async (row: number, col: number, crop: string) => {
    if (!user) return;
    const key = `${row}-${col}`;
    setSaving(key);
    setSelectedCrop((current) => ({ ...current, [key]: crop }));
    try {
      await upsertFarmMapping({
        owner_id: user.id,
        grid_position: key,
        crop_assigned: crop,
        crop_color: getCropColor(crop),
      });
      toast.success(`Plot ${row + 1}-${col + 1} assigned to ${crop}`);
    } catch (error) {
      console.error('Failed to save plot assignment:', error);
      toast.error('Plot assignment could not be saved');
      refreshMapping();
    } finally {
      setSaving(null);
    }
  };

  const allocation = useMemo(() => {
    const counts: Record<string, number> = {};
    Object.values(selectedCrop).forEach((crop) => {
      counts[crop] = (counts[crop] || 0) + 1;
    });
    return counts;
  }, [selectedCrop]);

  const resetMap = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resetRows = [];
      for (let row = 0; row < gridSize; row++) {
        for (let col = 0; col < gridSize; col++) {
          resetRows.push({
            owner_id: user.id,
            grid_position: `${row}-${col}`,
            crop_assigned: 'Fallow',
            crop_color: getCropColor('Fallow'),
          });
        }
      }
      await batchUpsertFarmMapping(resetRows);
      await refreshMapping();
      toast.success('Field map reset to fallow');
    } catch {
      toast.error('Could not reset the field map');
    } finally {
      setLoading(false);
    }
  };

  const exportMap = () => {
    const rows = [['Plot', 'Row', 'Column', 'Crop']];
    for (let row = 0; row < gridSize; row++) {
      for (let col = 0; col < gridSize; col++) {
        rows.push([`${row + 1}-${col + 1}`, String(row + 1), String(col + 1), selectedCrop[`${row}-${col}`] || 'Fallow']);
      }
    }
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `farm-map-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Field map exported');
  };

  return (
    <div className="p-6 space-y-6">
      <div className="gradient-animate rounded-lg p-8 text-white">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">Live Farm Mapping</h1>
            <p className="text-white/90">Assign crops to field plots and track utilization in real time</p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={refreshMapping} disabled={loading}>
              <RefreshCcw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh
            </Button>
            <Button variant="secondary" onClick={resetMap} disabled={loading}>
              <RotateCcw className="mr-2 h-4 w-4" />Reset
            </Button>
            <Button variant="secondary" onClick={exportMap}>
              <Download className="mr-2 h-4 w-4" />Export
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3">
          <GlassCard title="Field Map" description="Click a plot to assign a crop">
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)` }}>
              {Array.from({ length: gridSize * gridSize }).map((_, index) => {
                const row = Math.floor(index / gridSize);
                const col = index % gridSize;
                const key = `${row}-${col}`;
                const crop = selectedCrop[key] || 'Fallow';
                return (
                  <div key={key} className="relative group">
                    <div className={`aspect-square ${getCropColor(crop)} border-2 ${saving === key ? 'border-emerald-700 ring-2 ring-emerald-300' : 'border-border'} rounded-lg cursor-pointer hover:opacity-80 transition-smooth flex items-center justify-center`}>
                      <span className="text-xs font-semibold text-slate-900 opacity-100 md:opacity-0 md:group-hover:opacity-100">{crop}</span>
                    </div>
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-smooth group-hover:opacity-100 focus-within:opacity-100">
                      <select
                        aria-label={`Assign crop to plot ${row + 1}-${col + 1}`}
                        value={crop}
                        onChange={(event) => handleCellClick(row, col, event.target.value)}
                        className="h-full w-full cursor-pointer rounded-lg border-0 bg-transparent text-center text-xs font-semibold text-slate-900 opacity-0 hover:opacity-100 focus:opacity-100"
                      >
                        {crops.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 border-t pt-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Utilized plots</span>
                <Badge>{Object.values(allocation).reduce((sum, count, index) => sum + (Object.keys(allocation)[index] === 'Fallow' ? 0 : count), 0)} / {gridSize * gridSize}</Badge>
              </div>
            </div>
          </GlassCard>
        </div>

        <div>
          <GlassCard title="Legend" description="Crop types">
            <div className="space-y-2">
              {crops.map((crop) => (
                <div key={crop} className="flex items-center gap-3">
                  <div className={`h-6 w-6 ${getCropColor(crop)} border-2 border-border rounded`} />
                  <span className="text-sm">{crop}</span>
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard title="Field Statistics" description="Current allocation" className="mt-6">
            <div className="space-y-2">
              {crops.map((crop) => {
                const count = allocation[crop] || 0;
                if (count === 0 && crop !== 'Fallow') return null;
                return (
                  <div key={crop} className="flex items-center justify-between">
                    <span className="text-sm">{crop}</span>
                    <Badge variant="outline">{count} plots</Badge>
                  </div>
                );
              })}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}