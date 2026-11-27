import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();
const envPath = path.join(rootDir, '.env');

function loadEnv(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    vars[key] = val;
  }
  return vars;
}

const env = { ...loadEnv(envPath), ...process.env };
const supabaseUrl = env.VITE_SUPABASE_URL?.replace(/\/$/, '');
const supabaseKey = env.VITE_SUPABASE_ANON_KEY;
const projectId = env.VITE_PROJECT_ID || supabaseUrl?.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env');
  process.exit(1);
}

const REQUIRED_TABLES = [
  'profiles',
  'crops',
  'livestock',
  'inventory',
  'equipment',
  'financial_records',
  'products',
  'orders',
  'alerts',
  'farm_logs',
  'crop_plans',
  'irrigation_schedules',
  'diagnoses',
  'government_schemes',
  'crop_encyclopedia',
  'farm_mapping',
];

async function checkTables() {
  const missing = [];
  for (const table of REQUIRED_TABLES) {
    const res = await fetch(`${supabaseUrl}/rest/v1/${table}?limit=1`, {
      headers: { apikey: supabaseKey },
    });
    if (res.status === 404) {
      missing.push(table);
    }
  }
  return missing;
}

async function main() {
  console.log(`Checking Supabase project: ${supabaseUrl}`);
  let missing = await checkTables();

  if (missing.length === 0) {
    console.log(`All ${REQUIRED_TABLES.length} SmartFarm tables are live and reachable!`);
    return;
  }

  console.log(`Missing tables (${missing.length}): ${missing.join(', ')}`);

  if (env.SUPABASE_ACCESS_TOKEN && projectId) {
    console.log('SUPABASE_ACCESS_TOKEN detected. Attempting automated migration push via Supabase CLI...');
    try {
      execSync(`npx --yes supabase link --project-ref ${projectId}`, { stdio: 'inherit' });
      execSync('npx --yes supabase db push', { stdio: 'inherit' });
      execSync('npx --yes supabase functions deploy plant-predict crops-recommend irrigation-calculation', {
        stdio: 'inherit',
      });
      missing = await checkTables();
      if (missing.length === 0) {
        console.log('Automated Supabase setup completed successfully!');
        return;
      }
    } catch (err) {
      console.error('Automated CLI migration failed:', err.message);
    }
  }

  console.log('\nAction required to initialize your Supabase database:');
  console.log(`1. Open https://supabase.com/dashboard/project/${projectId || '_'}/sql/new`);
  console.log('2. Paste the contents of: supabase/FULL_SETUP_ALL_IN_ONE.sql');
  console.log('3. Click Run, then re-run: npm run setup:supabase');
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
