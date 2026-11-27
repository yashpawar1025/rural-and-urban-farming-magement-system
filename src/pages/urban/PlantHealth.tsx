import { useState, useEffect } from 'react';
import { GlassCard } from '@/components/common/GlassCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { supabase, isSupabaseConfigured } from '@/db/supabase';
import { diseaseDatabase } from '@/lib/diseaseData';
import { diagnosePlantWithFastApi } from '@/services/fastapi';
import { toast } from 'sonner';
import { Loader2, Leaf, AlertCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { createDiagnosis, getDiagnoses } from '@/db/api';
import type { Diagnosis } from '@/types/types';

export default function PlantHealth() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [diagnosis, setDiagnosis] = useState<any>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [plantType, setPlantType] = useState('');
  const [availablePlants, setAvailablePlants] = useState<string[]>([]);
  const [history, setHistory] = useState<Diagnosis[]>([]);

  const symptomOptions = [
    'Yellowing leaves',
    'Wilting',
    'Brown spots',
    'Curling leaves',
    'Stunted growth',
    'White powder on leaves',
    'Holes in leaves',
    'Drooping stems',
  ];

  // Load available plant types and diagnosis history
  useEffect(() => {
    const loadPlants = async () => {
      await diseaseDatabase.load();
      const plants = diseaseDatabase.getPlantTypes();
      setAvailablePlants(plants);
    };
    loadPlants();
  }, []);

  useEffect(() => {
    if (user) {
      getDiagnoses(user.id).then(setHistory).catch(() => {});
    }
  }, [user]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setImageFile(e.target.files[0]);
    }
  };

  const generateDemoDiagnosis = () => {
    // Try to get a diagnosis from the disease database based on inputs
    const diagnosis = diseaseDatabase.getDiagnosis(plantType || undefined, symptoms, 0.75);

    if (diagnosis) {
      return {
        disease: diagnosis.disease_name,
        confidence: diagnosis.confidence,
        treatment: diagnosis.treatment,
        prevention: diagnosis.prevention,
        severity: diagnosis.severity,
      };
    }

    // Require evidence rather than guessing randomly.
    return {
      disease: 'Unknown / Needs More Evidence',
      confidence: 0.55,
      treatment: 'Check soil moisture, roots, recent fertilizer use, and isolate the affected plant.',
      prevention: 'Upload a clear lesion image and enter the plant type plus symptoms.',
      severity: 'low',
    };
  };

  const handleDiagnose = async () => {
    if (!imageFile && symptoms.length === 0) {
      toast.error('Please upload an image or select symptoms');
      return;
    }

    setLoading(true);
    try {
      let uploadedImageUrl: string | null = null;
      const demoMode = localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured;

      if (imageFile && user && !demoMode) {
        try {
          const fileExt = imageFile.name.split('.').pop() || 'jpg';
          const fileName = `${user.id}/${Date.now()}.${fileExt}`;
          const { error: uploadError } = await supabase.storage
            .from('avdw5t0e8yrl_plant_images')
            .upload(fileName, imageFile);
          if (!uploadError) {
            const { data: urlData } = supabase.storage
              .from('avdw5t0e8yrl_plant_images')
              .getPublicUrl(fileName);
            uploadedImageUrl = urlData.publicUrl;
          }
        } catch (uploadErr) {
          console.warn('Image upload skipped:', uploadErr);
        }
      }

      let resolvedDiagnosis: any = null;

      const fastApiResult = await diagnosePlantWithFastApi({
        image_url: uploadedImageUrl || 'symptom-analysis',
        plant_name: plantType || null,
        symptoms: symptoms.length ? symptoms : null,
      });

      if (fastApiResult) {
        resolvedDiagnosis = fastApiResult;
        toast.success('Diagnosis complete');
      } else if (!demoMode) {
        try {
          const { data, error } = await supabase.functions.invoke('plant-predict', {
            body: {
              image_url: uploadedImageUrl || 'symptom-analysis',
              plant_name: plantType || null,
              symptoms,
            },
          });

          if (error || !data?.disease) {
            throw error || new Error('No diagnosis result from Edge Function');
          }

          resolvedDiagnosis = data;
          toast.success('Diagnosis complete');
        } catch {
          resolvedDiagnosis = generateDemoDiagnosis();
          toast.success('Diagnosis complete via PlantVillage dataset');
        }
      } else {
        resolvedDiagnosis = generateDemoDiagnosis();
        toast.success('Diagnosis complete via PlantVillage dataset');
      }

      setDiagnosis(resolvedDiagnosis);

      if (user && resolvedDiagnosis) {
        const saved = await createDiagnosis({
          owner_id: user.id,
          plant_name: plantType || 'Urban Plant',
          symptoms: symptoms.length ? symptoms : null,
          image_url: uploadedImageUrl,
          diagnosis_result: resolvedDiagnosis.disease,
          confidence_score: resolvedDiagnosis.confidence,
          treatment_suggestions: resolvedDiagnosis.treatment,
          diagnosis_date: new Date().toISOString().split('T')[0],
        });
        setHistory((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
      }
    } catch (error: any) {
      toast.error(error?.message || 'Diagnosis failed');
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleSymptom = (symptom: string) => {
    setSymptoms(prev =>
      prev.includes(symptom) ? prev.filter(s => s !== symptom) : [...prev, symptom]
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div className="gradient-animate rounded-lg p-8 text-white">
        <h1 className="text-3xl font-bold mb-2">Plant Health Diagnosis</h1>
        <p className="text-white/90">AI-powered plant disease detection</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard title="Diagnosis Input" description="Upload image or select symptoms">
          <div className="space-y-4">
            <div>
              <Label htmlFor="plant-type">Plant Type (Optional)</Label>
              <Select value={plantType} onValueChange={setPlantType}>
                <SelectTrigger id="plant-type">
                  <SelectValue placeholder="Select a plant type..." />
                </SelectTrigger>
                <SelectContent>
                  {availablePlants.length > 0 ? (
                    availablePlants.map((plant) => (
                      <SelectItem key={plant} value={plant}>
                        {plant}
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value="loading" disabled>Loading plants...</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Upload Plant Image (Optional)</Label>
              <Input type="file" accept="image/*" onChange={handleImageUpload} />
              {imageFile && (
                <p className="text-sm text-muted-foreground mt-2">
                  Selected: {imageFile.name}
                </p>
              )}
            </div>

            <div>
              <Label className="mb-3 block">Select Symptoms</Label>
              <div className="space-y-2">
                {symptomOptions.map((symptom) => (
                  <div key={symptom} className="flex items-center space-x-2">
                    <Checkbox
                      id={symptom}
                      checked={symptoms.includes(symptom)}
                      onCheckedChange={() => toggleSymptom(symptom)}
                    />
                    <label htmlFor={symptom} className="text-sm cursor-pointer">
                      {symptom}
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <Button onClick={handleDiagnose} className="w-full" disabled={loading}>
              {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Analyzing...</> : 'Diagnose Plant'}
            </Button>
          </div>
        </GlassCard>

        <GlassCard title="Diagnosis Result" description="AI analysis">
          {diagnosis ? (
            <div className="space-y-4">
              <div className="p-4 bg-accent rounded-lg">
                <div className="flex items-start gap-3 mb-3">
                  <AlertCircle className="h-6 w-6 text-destructive flex-shrink-0 mt-1" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg mb-1">{diagnosis.disease}</h3>
                    <p className="text-sm text-muted-foreground">
                      Confidence: {(diagnosis.confidence * 100).toFixed(1)}%
                    </p>
                    {diagnosis.severity && (
                      <Badge className="mt-2" variant="outline">
                        Severity: {diagnosis.severity.charAt(0).toUpperCase() + diagnosis.severity.slice(1)}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 bg-accent rounded-lg">
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  <Leaf className="h-5 w-5 text-primary" />
                  Treatment Recommendations
                </h4>
                <p className="text-sm">{diagnosis.treatment}</p>
              </div>

              {diagnosis.prevention && (
                <div className="p-4 bg-accent rounded-lg">
                  <h4 className="font-semibold mb-2 flex items-center gap-2">
                    <Leaf className="h-5 w-5 text-emerald-600" />
                    Prevention Tips
                  </h4>
                  <p className="text-sm">{diagnosis.prevention}</p>
                </div>
              )}

              <Button variant="outline" className="w-full" onClick={() => setDiagnosis(null)}>
                New Diagnosis
              </Button>
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <Leaf className="h-16 w-16 mx-auto mb-4 opacity-50" />
              <p>Upload an image or select symptoms to get a diagnosis</p>
            </div>
          )}
        </GlassCard>
      </div>

      <GlassCard title="Diagnosis History" description="Recent analyses">
        {history.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <p>No previous diagnoses yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.slice(0, 6).map((item) => (
              <div key={item.id} className="p-3 bg-accent rounded-lg flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-semibold">{item.diagnosis_result || 'Plant Diagnosis'}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.plant_name || 'Urban Plant'} • {item.diagnosis_date}
                  </p>
                  {item.treatment_suggestions && (
                    <p className="text-xs text-muted-foreground line-clamp-2">{item.treatment_suggestions}</p>
                  )}
                </div>
                {item.confidence_score !== null && (
                  <Badge variant="outline">{Math.round(Number(item.confidence_score) * 100)}%</Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
