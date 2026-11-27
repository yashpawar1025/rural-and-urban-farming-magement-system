const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const CROP_CATALOG = [
  { name: 'Lettuce', seasons: ['spring', 'fall', 'winter'], soils: ['loamy', 'silty', 'sandy'], minSpace: 1, expected_yield_per_sqm: 3.0, care_difficulty: 'Easy', description: 'Fast-growing leafy green, ideal for small urban beds and balconies.' },
  { name: 'Spinach', seasons: ['spring', 'fall', 'winter'], soils: ['loamy', 'silty', 'clay'], minSpace: 1, expected_yield_per_sqm: 2.5, care_difficulty: 'Easy', description: 'Nutrient-rich leafy green thriving in cool to mild temperatures.' },
  { name: 'Cherry Tomatoes', seasons: ['spring', 'summer'], soils: ['loamy', 'sandy'], minSpace: 2, expected_yield_per_sqm: 5.0, care_difficulty: 'Medium', description: 'High-yield fruiting vine suited for sunny patios and containers.' },
  { name: 'Herbs (Basil, Mint)', seasons: ['spring', 'summer', 'fall'], soils: ['loamy', 'sandy', 'silty'], minSpace: 0.5, expected_yield_per_sqm: 2.0, care_difficulty: 'Easy', description: 'Low-maintenance aromatic culinary herbs with continuous harvest.' },
  { name: 'Radish', seasons: ['spring', 'fall', 'winter'], soils: ['sandy', 'loamy'], minSpace: 1, expected_yield_per_sqm: 3.2, care_difficulty: 'Easy', description: 'Quick 25-day root harvest perfect for loose, well-drained soil.' },
  { name: 'Bell Peppers', seasons: ['summer', 'spring'], soils: ['loamy', 'sandy'], minSpace: 4, expected_yield_per_sqm: 4.0, care_difficulty: 'Medium', description: 'Productive warm-season pepper crop needing full sun.' },
  { name: 'Zucchini', seasons: ['summer', 'spring'], soils: ['loamy', 'silty'], minSpace: 6, expected_yield_per_sqm: 6.0, care_difficulty: 'Medium', description: 'Prolific warm-season squash for larger garden beds.' },
];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { location, season, soil_type, available_space } = await req.json();

    if (!location || !season || !soil_type || !available_space) {
      return new Response(
        JSON.stringify({ error: 'All fields are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const s = String(season).toLowerCase();
    const soil = String(soil_type).toLowerCase();
    const space = Number(available_space) || 1;

    const scored = CROP_CATALOG
      .map((crop) => {
        let score = 0;
        if (crop.seasons.includes(s)) score += 3;
        if (crop.soils.includes(soil)) score += 2;
        if (space >= crop.minSpace) score += 2;
        return { score, crop };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map(({ crop }) => ({
        name: crop.name,
        expected_yield_per_sqm: crop.expected_yield_per_sqm,
        care_difficulty: crop.care_difficulty,
        description: crop.description,
      }));

    return new Response(
      JSON.stringify({ recommended_crops: scored }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
