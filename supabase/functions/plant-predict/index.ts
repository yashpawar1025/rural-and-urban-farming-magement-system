const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const DISEASE_RULES = [
  {
    keywords: ['white', 'powder', 'mildew', 'dust'],
    disease: 'Powdery Mildew',
    confidence: 0.89,
    severity: 'medium',
    treatment: 'Spray with neem oil or sulfur-based fungicide. Improve air circulation and avoid overhead watering.',
    prevention: 'Space plants properly and water early in the morning at soil level.',
  },
  {
    keywords: ['blight', 'dark', 'lesion', 'brown', 'spot', 'necrosis'],
    disease: 'Early / Leaf Blight',
    confidence: 0.87,
    severity: 'high',
    treatment: 'Apply copper-based fungicide, prune affected lower leaves, and sanitize pruning tools.',
    prevention: 'Use mulch to prevent soil splash and practice 2-3 year crop rotation.',
  },
  {
    keywords: ['bacterial', 'ooze', 'water-soaked', 'canker', 'margin'],
    disease: 'Bacterial Leaf Spot',
    confidence: 0.90,
    severity: 'high',
    treatment: 'Remove heavily infected leaves, apply copper bactericide, and keep foliage dry.',
    prevention: 'Use certified disease-free seeds and avoid working among wet plants.',
  },
  {
    keywords: ['yellow', 'chlorosis', 'pale', 'curl', 'stunt', 'wilt'],
    disease: 'Nutrient Deficiency / Root Stress',
    confidence: 0.82,
    severity: 'medium',
    treatment: 'Check soil moisture and pH; apply balanced NPK 10-10-10 or chelated iron/magnesium if chlorosis persists.',
    prevention: 'Maintain consistent irrigation and test soil nutrients before each season.',
  },
];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { image_url, plant_name, symptoms } = await req.json();

    if (!image_url && (!Array.isArray(symptoms) || symptoms.length === 0)) {
      return new Response(
        JSON.stringify({ error: 'image_url or symptoms are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const symptomBlob = [
      String(plant_name || ''),
      ...(Array.isArray(symptoms) ? symptoms.map(String) : []),
    ]
      .join(' ')
      .toLowerCase();

    let bestRule = DISEASE_RULES[0];
    let bestScore = 0;

    for (const rule of DISEASE_RULES) {
      const score = rule.keywords.reduce(
        (acc, kw) => (symptomBlob.includes(kw) ? acc + 1 : acc),
        0
      );
      if (score > bestScore) {
        bestScore = score;
        bestRule = rule;
      }
    }

    if (bestScore === 0) {
      return new Response(
        JSON.stringify({
          disease: `${plant_name ? `${plant_name} ` : ''}Leaf Stress Inspection`,
          confidence: 0.74,
          severity: 'low',
          treatment: 'Isolate affected leaves, inspect undersides for pests, and adjust watering schedule.',
          prevention: 'Maintain airflow, balanced fertilization, and weekly leaf checks.',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        disease: bestRule.disease,
        confidence: bestRule.confidence,
        severity: bestRule.severity,
        treatment: bestRule.treatment,
        prevention: bestRule.prevention,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
