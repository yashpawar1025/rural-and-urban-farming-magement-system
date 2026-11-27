import { supabase, isSupabaseConfigured } from './supabase';
import {
  fastApiCreate,
  fastApiDelete,
  fastApiGetAlerts,
  fastApiGetCollection,
  fastApiGetCropEncyclopedia,
  fastApiGetDashboardStats,
  fastApiGetDiagnoses,
  fastApiGetGovernmentSchemes,
  fastApiGetProfile,
  fastApiGetUnreadAlertCount,
  fastApiMarkAlertAsRead,
  fastApiUpdate,
  fastApiUpdateProfile,
  fastApiCreateDiagnosis,
  isFastApiPrimary,
} from './fastapi';
import type {
  Alert,
  Crop,
  CropEncyclopedia,
  CropPlan,
  DashboardStats,
  Diagnosis,
  Equipment,
  FarmLog,
  FarmMapping,
  FinancialRecord,
  GovernmentScheme,
  IrrigationSchedule,
  Livestock,
  Order,
  Profile,
  Product,
} from '@/types/types';
import { DEMO_RURAL_INVENTORY } from '@/lib/demoInventoryData';

export { isFastApiPrimary as isFastApiConfigured };

const DEMO_CROPS_KEY = 'smartfarm_demo_crops';
const DEMO_FARM_LOGS_KEY = 'smartfarm_demo_farm_logs';
const DEMO_DIAGNOSES_KEY = 'smartfarm_demo_diagnoses';
const DEMO_LIVESTOCK_KEY = 'smartfarm_demo_livestock';
const DEMO_INVENTORY_KEY = 'smartfarm_demo_inventory';
const DEMO_EQUIPMENT_KEY = 'smartfarm_demo_equipment';
const DEMO_FINANCIAL_KEY = 'smartfarm_demo_financial';
const DEMO_ORDERS_KEY = 'smartfarm_demo_orders';
const DEMO_MAPPING_KEY = 'smartfarm_demo_mapping';
const DEMO_CROP_PLANS_KEY = 'smartfarm_demo_crop_plans';
const DEMO_IRRIGATION_KEY = 'smartfarm_demo_irrigation';
const DEMO_PRODUCTS_KEY = 'smartfarm_demo_products';
const DEMO_ALERTS_KEY = 'smartfarm_demo_alerts';

function isDemoOwner(ownerId?: string | null) {
  return ownerId === 'demo-user' || localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured;
}

function shouldUseFastApi() {
  return isFastApiPrimary;
}

async function runAutomationSafe(task: () => Promise<unknown>) {
  try {
    await task();
  } catch (err) {
    console.warn('Background farm automation skipped:', err);
  }
}

function makeLocalId(prefix: string) {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const createDemoDate = (daysFromToday: number) => {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  return date.toISOString().split('T')[0];
};

function getDaysUntilDate(dateString?: string | null): number | null {
  if (!dateString) return null;
  const target = new Date(dateString).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}

function getDemoCrops(ownerId: string): Crop[] {
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_CROPS_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((crop) => crop.owner_id === ownerId) as Crop[];
  } catch {
    return [];
  }
}

function saveDemoCrops(ownerId: string, crops: Crop[]) {
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_CROPS_KEY) || '[]');
    const allCrops = Array.isArray(stored)
      ? stored.filter((crop) => crop.owner_id !== ownerId)
      : [];
    localStorage.setItem(DEMO_CROPS_KEY, JSON.stringify([...allCrops, ...crops]));
  } catch {
    // Ignore storage failures.
  }
}

function getDemoFarmLogs(ownerId: string): FarmLog[] {
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_FARM_LOGS_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored
      .filter((log) => log.owner_id === ownerId)
      .sort((a, b) => b.log_date.localeCompare(a.log_date)) as FarmLog[];
  } catch {
    return [];
  }
}

function saveDemoFarmLogs(ownerId: string, logs: FarmLog[]) {
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_FARM_LOGS_KEY) || '[]');
    const allLogs = Array.isArray(stored)
      ? stored.filter((log) => log.owner_id !== ownerId)
      : [];
    localStorage.setItem(DEMO_FARM_LOGS_KEY, JSON.stringify([...allLogs, ...logs]));
  } catch {
    // Ignore storage failures.
  }
}

function getDemoDiagnoses(ownerId: string): Diagnosis[] {
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_DIAGNOSES_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored
      .filter((diagnosis) => diagnosis.owner_id === ownerId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at)) as Diagnosis[];
  } catch {
    return [];
  }
}

function saveDemoDiagnoses(ownerId: string, diagnoses: Diagnosis[]) {
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_DIAGNOSES_KEY) || '[]');
    const allDiagnoses = Array.isArray(stored)
      ? stored.filter((diagnosis) => diagnosis.owner_id !== ownerId)
      : [];
    localStorage.setItem(DEMO_DIAGNOSES_KEY, JSON.stringify([...diagnoses, ...allDiagnoses]));
  } catch {
    // Ignore storage failures.
  }
}

function getSeedLivestock(ownerId: string): Livestock[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo-cattle-001',
      owner_id: ownerId,
      animal_type: 'Cattle',
      breed: 'Holstein Friesian',
      count: 12,
      date_acquired: createDemoDate(-520),
      weight: 520,
      condition_notes: 'Healthy milking herd. Provide mineral supplements and monitor hoof condition weekly.',
      last_vet_visit: createDemoDate(-18),
      next_vaccination_date: createDemoDate(6),
      image_url: 'https://images.unsplash.com/photo-1500595046743-cd271d694d30?w=600',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-goat-001',
      owner_id: ownerId,
      animal_type: 'Goat',
      breed: 'Jamunapari',
      count: 18,
      date_acquired: createDemoDate(-310),
      weight: 38,
      condition_notes: 'Good appetite and active movement. Check for ticks and deworm at scheduled intervals.',
      last_vet_visit: createDemoDate(-42),
      next_vaccination_date: createDemoDate(14),
      image_url: 'https://images.unsplash.com/photo-1524024973431-2ad916746881?w=600',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-poultry-001',
      owner_id: ownerId,
      animal_type: 'Poultry',
      breed: 'Rhode Island Red',
      count: 85,
      date_acquired: createDemoDate(-95),
      weight: 2,
      condition_notes: 'Stable egg production. Maintain dry litter and fresh drinking water throughout the day.',
      last_vet_visit: createDemoDate(-12),
      next_vaccination_date: createDemoDate(28),
      image_url: 'https://images.unsplash.com/photo-1548550023-2bdb3c5beed7?w=600',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-sheep-001',
      owner_id: ownerId,
      animal_type: 'Sheep',
      breed: 'Dorper',
      count: 24,
      date_acquired: createDemoDate(-220),
      weight: 58,
      condition_notes: 'Good body condition. Schedule hoof trimming and parasite check before the next grazing cycle.',
      last_vet_visit: createDemoDate(-65),
      next_vaccination_date: createDemoDate(21),
      image_url: 'https://images.unsplash.com/photo-1484557985045-edf25e08da73?w=600',
      created_at: now,
      updated_at: now,
    },
  ];
}

function getDemoLivestock(ownerId: string): Livestock[] {
  try {
    const raw = localStorage.getItem(DEMO_LIVESTOCK_KEY);
    if (!raw) {
      const seed = getSeedLivestock(ownerId);
      localStorage.setItem(DEMO_LIVESTOCK_KEY, JSON.stringify(seed));
      return seed;
    }
    const stored = JSON.parse(raw);
    if (!Array.isArray(stored)) return getSeedLivestock(ownerId);
    return stored.filter((item) => item.owner_id === ownerId) as Livestock[];
  } catch {
    return getSeedLivestock(ownerId);
  }
}

function saveDemoLivestock(ownerId: string, livestock: Livestock[]) {
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_LIVESTOCK_KEY) || '[]');
    const others = Array.isArray(stored)
      ? stored.filter((item) => item.owner_id !== ownerId)
      : [];
    localStorage.setItem(DEMO_LIVESTOCK_KEY, JSON.stringify([...others, ...livestock]));
  } catch {
    // Ignore storage failures.
  }
}

function getDemoAlerts(userId: string): Alert[] {
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_ALERTS_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((a) => a.user_id === userId && !a.is_read) as Alert[];
  } catch {
    return [];
  }
}

function saveDemoAlert(alert: Omit<Alert, 'id' | 'created_at'>) {
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_ALERTS_KEY) || '[]');
    const list = Array.isArray(stored) ? stored : [];
    const created: Alert = {
      ...alert,
      id: makeLocalId('alert'),
      created_at: new Date().toISOString(),
    };
    localStorage.setItem(DEMO_ALERTS_KEY, JSON.stringify([created, ...list]));
  } catch {
    // Ignore storage failures.
  }
}

const supabaseDb = {
  getProfile: async (userId: string) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (error) throw error;
    return data as Profile | null;
  },
  updateProfile: async (userId: string, updates: Partial<Profile>) => {
    const { data, error } = await supabase
      .from('profiles')
      .upsert({ id: userId, ...updates }, { onConflict: 'id' })
      .select()
      .maybeSingle();
    if (error) throw error;
    return data as Profile;
  },
  getRows: async <T>(table: string, userId: string, column = 'owner_id', selectQuery = '*') => {
    const { data, error } = await supabase
      .from(table)
      .select(selectQuery)
      .eq(column, userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return Array.isArray(data) ? (data as T[]) : [];
  },
  getRowsWithOrder: async <T>(table: string, orderBy: string, ascending = true) => {
    const { data, error } = await supabase.from(table).select('*').order(orderBy, { ascending });
    if (error) throw error;
    return Array.isArray(data) ? (data as T[]) : [];
  },
  createRow: async <T>(table: string, row: unknown, selectQuery = '*') => {
    const { data, error } = await supabase.from(table).insert(row as any).select(selectQuery).maybeSingle();
    if (error) throw error;
    return data as T;
  },
  updateRow: async <T>(table: string, id: string, updates: unknown, selectQuery = '*') => {
    const { data, error } = await supabase.from(table).update(updates as any).eq('id', id).select(selectQuery).maybeSingle();
    if (error) throw error;
    return data as T;
  },
  deleteRow: async (table: string, id: string) => {
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) throw error;
  },
};

export async function createAlert(alert: Omit<Alert, 'id' | 'created_at'>): Promise<Alert | null> {
  if (isDemoOwner(alert.user_id)) {
    saveDemoAlert(alert);
    return null;
  }
  if (shouldUseFastApi()) {
    return fastApiCreate<Alert>('/api/table/alerts', alert);
  }
  return supabaseDb.createRow<Alert>('alerts', alert);
}

export async function getProfile(userId: string) {
  if (isDemoOwner(userId)) {
    try {
      const saved = JSON.parse(localStorage.getItem('smartfarm_profile') || 'null');
      const now = new Date().toISOString();
      return {
        id: userId,
        username: saved?.username || 'Demo Farmer',
        email: null,
        gmail_id: saved?.gmail_id || null,
        phone: null,
        role: 'user',
        farm_type: saved?.farm_type || 'both',
        location: saved?.location || 'Local Demo',
        created_at: now,
        updated_at: now,
      } as Profile;
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiGetProfile(userId);
  return supabaseDb.getProfile(userId);
}

export async function updateProfile(userId: string, updates: Partial<Profile>) {
  if (isDemoOwner(userId)) {
    const saved = JSON.parse(localStorage.getItem('smartfarm_profile') || '{}');
    localStorage.setItem('smartfarm_profile', JSON.stringify({ ...saved, ...updates }));
    return {
      id: userId,
      username: updates.username || saved.username || 'Demo Farmer',
      email: updates.email ?? null,
      gmail_id: updates.gmail_id ?? saved.gmail_id ?? null,
      phone: updates.phone ?? null,
      role: updates.role || 'user',
      farm_type: updates.farm_type || saved.farm_type || 'both',
      location: updates.location ?? saved.location ?? 'Local Demo',
      created_at: saved.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as Profile;
  }
  if (shouldUseFastApi()) return fastApiUpdateProfile(userId, updates);
  return supabaseDb.updateProfile(userId, updates);
}

export async function getCrops(userId: string) {
  if (isDemoOwner(userId)) return getDemoCrops(userId);
  if (shouldUseFastApi()) return fastApiGetCollection<Crop>('/api/table/crops', userId);
  return supabaseDb.getRows<Crop>('crops', userId, 'owner_id');
}

export async function createCrop(crop: Omit<Crop, 'id' | 'created_at' | 'updated_at'>) {
  if (isDemoOwner(crop.owner_id)) {
    const now = new Date().toISOString();
    const plantingDate = crop.planting_date || now.split('T')[0];
    const createdCrop: Crop = {
      ...crop,
      planting_date: plantingDate,
      id: makeLocalId('crop'),
      actual_harvest_date: null,
      actual_yield: null,
      created_at: now,
      updated_at: now,
    };
    const crops = getDemoCrops(crop.owner_id);
    saveDemoCrops(crop.owner_id, [...crops, createdCrop]);

    const logs = getDemoFarmLogs(crop.owner_id);
    const alreadyLogged = logs.some(
      (log) => log.activity_type === 'Planting' && log.description.includes(`"${crop.name}"`)
    );
    if (!alreadyLogged) {
      const farmLog: FarmLog = {
        id: makeLocalId('log'),
        owner_id: crop.owner_id,
        log_date: plantingDate,
        activity_type: 'Planting',
        description: `Planted "${crop.name}"${crop.field_assigned ? ` in ${crop.field_assigned}` : ''}`,
        cost: 0,
        created_at: now,
        updated_at: now,
      };
      saveDemoFarmLogs(crop.owner_id, [farmLog, ...logs]);
    }
    return createdCrop;
  }

  const createdCrop = shouldUseFastApi()
    ? await fastApiCreate<Crop>('/api/table/crops', crop)
    : await supabaseDb.createRow<Crop>('crops', crop);

  const plantingDate = crop.planting_date || new Date().toISOString().split('T')[0];
  await runAutomationSafe(() =>
    createFarmLog({
      owner_id: crop.owner_id,
      log_date: plantingDate,
      activity_type: 'Planting',
      description: `Planted "${crop.name}"${crop.field_assigned ? ` in ${crop.field_assigned}` : ''}`,
      cost: 0,
    })
  );

  return createdCrop;
}

export async function updateCrop(cropId: string, updates: Partial<Crop>) {
  if (isDemoOwner(updates.owner_id)) {
    try {
      const rawStored = localStorage.getItem(DEMO_CROPS_KEY);
      if (rawStored) {
        const stored = JSON.parse(rawStored);
        if (Array.isArray(stored)) {
          const index = stored.findIndex((crop) => crop.id === cropId);
          if (index >= 0) {
            const updated = { ...stored[index], ...updates, updated_at: new Date().toISOString() } as Crop;
            stored[index] = updated;
            localStorage.setItem(DEMO_CROPS_KEY, JSON.stringify(stored));
            return updated;
          }
        }
      }
    } catch {
      // Ignore storage errors.
    }
  }
  if (shouldUseFastApi()) return fastApiUpdate<Crop>(`/api/table/crops/${cropId}`, updates);
  return supabaseDb.updateRow<Crop>('crops', cropId, updates);
}

export async function deleteCrop(cropId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const rawStored = localStorage.getItem(DEMO_CROPS_KEY);
      if (rawStored) {
        const stored = JSON.parse(rawStored);
        if (Array.isArray(stored) && stored.some((crop) => crop.id === cropId)) {
          localStorage.setItem(DEMO_CROPS_KEY, JSON.stringify(stored.filter((crop) => crop.id !== cropId)));
          return;
        }
      }
    } catch {
      // Ignore storage errors.
    }
  }
  if (shouldUseFastApi()) return fastApiDelete(`/api/table/crops/${cropId}`);
  return supabaseDb.deleteRow('crops', cropId);
}

export async function getLivestock(userId: string) {
  if (isDemoOwner(userId)) return getDemoLivestock(userId);
  if (shouldUseFastApi()) return fastApiGetCollection<Livestock>('/api/table/livestock', userId);
  return supabaseDb.getRows<Livestock>('livestock', userId, 'owner_id');
}

export async function createLivestock(livestock: Omit<Livestock, 'id' | 'created_at' | 'updated_at'>) {
  const estimatedUnitCost: Record<string, number> = {
    Cattle: 850,
    Goat: 180,
    Poultry: 25,
    Sheep: 220,
    Buffalo: 950,
    Pig: 300,
    Rabbit: 35,
    Duck: 30,
    Horse: 1200,
  };
  const estimatedCost = Number(livestock.count) * (estimatedUnitCost[livestock.animal_type] || 100);
  const today = new Date().toISOString().split('T')[0];

  if (isDemoOwner(livestock.owner_id)) {
    const now = new Date().toISOString();
    const created: Livestock = {
      ...livestock,
      id: makeLocalId('livestock'),
      created_at: now,
      updated_at: now,
    };
    saveDemoLivestock(livestock.owner_id, [...getDemoLivestock(livestock.owner_id), created]);
    await runAutomationSafe(() =>
      createFarmLog({
        owner_id: livestock.owner_id,
        log_date: today,
        activity_type: 'Livestock',
        description: `Added ${livestock.count} ${livestock.animal_type}${livestock.breed ? ` (${livestock.breed})` : ''} to livestock.`,
        cost: estimatedCost,
      })
    );
    await runAutomationSafe(() =>
      createFinancialRecord({
        owner_id: livestock.owner_id,
        record_type: 'expense',
        amount: estimatedCost,
        category: 'Livestock',
        description: `Estimated purchase cost for ${livestock.count} ${livestock.animal_type}${livestock.breed ? ` (${livestock.breed})` : ''}`,
        record_date: today,
      })
    );
    return created;
  }

  const created = shouldUseFastApi()
    ? await fastApiCreate<Livestock>('/api/table/livestock', livestock)
    : await supabaseDb.createRow<Livestock>('livestock', livestock);

  await runAutomationSafe(() =>
    createFarmLog({
      owner_id: livestock.owner_id,
      log_date: today,
      activity_type: 'Livestock',
      description: `Added ${livestock.count} ${livestock.animal_type}${livestock.breed ? ` (${livestock.breed})` : ''} to livestock.`,
      cost: 0,
    })
  );

  const daysUntilVaccination = getDaysUntilDate(livestock.next_vaccination_date);
  if (daysUntilVaccination !== null && daysUntilVaccination <= 7) {
    await runAutomationSafe(() =>
      createAlert({
        user_id: livestock.owner_id,
        alert_type: 'maintenance_due',
        title: `Vaccination due: ${livestock.animal_type}`,
        message: `${livestock.count} ${livestock.animal_type} vaccination scheduled for ${livestock.next_vaccination_date}.`,
        is_read: false,
      })
    );
  }

  return created;
}

export async function updateLivestock(livestockId: string, updates: Partial<Livestock>) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const stored = JSON.parse(localStorage.getItem(DEMO_LIVESTOCK_KEY) || '[]');
      if (Array.isArray(stored)) {
        const index = stored.findIndex((item) => item.id === livestockId);
        if (index >= 0) {
          const updated = { ...stored[index], ...updates, updated_at: new Date().toISOString() } as Livestock;
          stored[index] = updated;
          localStorage.setItem(DEMO_LIVESTOCK_KEY, JSON.stringify(stored));
          return updated;
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiUpdate<Livestock>(`/api/table/livestock/${livestockId}`, updates);
  return supabaseDb.updateRow<Livestock>('livestock', livestockId, updates);
}

export async function deleteLivestock(livestockId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const stored = JSON.parse(localStorage.getItem(DEMO_LIVESTOCK_KEY) || '[]');
      if (Array.isArray(stored) && stored.some((item) => item.id === livestockId)) {
        localStorage.setItem(DEMO_LIVESTOCK_KEY, JSON.stringify(stored.filter((item) => item.id !== livestockId)));
        return;
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiDelete(`/api/table/livestock/${livestockId}`);
  return supabaseDb.deleteRow('livestock', livestockId);
}

export async function getInventory(userId: string) {
  if (isDemoOwner(userId)) {
    try {
      const raw = localStorage.getItem(DEMO_INVENTORY_KEY);
      if (!raw) {
        const seed = DEMO_RURAL_INVENTORY.map((item) => ({
          ...item,
          owner_id: userId,
        }));
        localStorage.setItem(DEMO_INVENTORY_KEY, JSON.stringify(seed));
        return seed;
      }
      const stored = JSON.parse(raw);
      if (Array.isArray(stored)) {
        const owned = stored.filter((item) => item.owner_id === userId);
        if (owned.length > 0) return owned;
      }
    } catch {
      // Return seed inventory.
    }
    return DEMO_RURAL_INVENTORY.map((item) => ({ ...item, owner_id: userId }));
  }
  if (shouldUseFastApi()) return fastApiGetCollection<any>('/api/table/inventory', userId);
  return supabaseDb.getRows<any>('inventory', userId, 'owner_id');
}

export async function createInventoryItem(item: Omit<any, 'id' | 'created_at' | 'updated_at'>) {
  const today = new Date().toISOString().split('T')[0];
  const unitRates: Record<string, number> = {
    Seeds: 18,
    Fertilizers: 12,
    Pesticides: 16,
    Tools: 95,
    Feed: 8,
    Other: 10,
  };

  if (isDemoOwner(item.owner_id)) {
    const now = new Date().toISOString();
    const created = {
      ...item,
      id: makeLocalId('inventory'),
      created_at: now,
      updated_at: now,
    };
    const existing = await getInventory(item.owner_id);
    const othersRaw = JSON.parse(localStorage.getItem(DEMO_INVENTORY_KEY) || '[]');
    const others = Array.isArray(othersRaw)
      ? othersRaw.filter((entry) => entry.owner_id !== item.owner_id)
      : [];
    localStorage.setItem(DEMO_INVENTORY_KEY, JSON.stringify([...others, ...existing, created]));

    await runAutomationSafe(() =>
      createFarmLog({
        owner_id: item.owner_id,
        log_date: today,
        activity_type: 'Inventory',
        description: `Added ${item.quantity} ${item.unit} of ${item.item_name} (${item.category}).`,
        cost: 0,
      })
    );
    await runAutomationSafe(() =>
      createFinancialRecord({
        owner_id: item.owner_id,
        record_type: 'expense',
        amount: Number(item.quantity) * (unitRates[item.category] || 10),
        category: item.category,
        description: `Inventory purchase: ${item.quantity} ${item.unit} ${item.item_name}`,
        record_date: today,
      })
    );
    if (Number(item.quantity) <= Number(item.reorder_threshold)) {
      await runAutomationSafe(() =>
        createAlert({
          user_id: item.owner_id,
          alert_type: 'low_stock',
          title: `Low stock: ${item.item_name}`,
          message: `Only ${item.quantity} ${item.unit} remaining (threshold: ${item.reorder_threshold}).`,
          is_read: false,
        })
      );
    }
    return created;
  }

  const created = shouldUseFastApi()
    ? await fastApiCreate('/api/table/inventory', item)
    : await supabaseDb.createRow<any>('inventory', item);

  await runAutomationSafe(() =>
    createFarmLog({
      owner_id: item.owner_id,
      log_date: today,
      activity_type: 'Inventory',
      description: `Added ${item.quantity} ${item.unit} of ${item.item_name} (${item.category}).`,
      cost: 0,
    })
  );

  if (Number(item.quantity) <= Number(item.reorder_threshold)) {
    await runAutomationSafe(() =>
      createAlert({
        user_id: item.owner_id,
        alert_type: 'low_stock',
        title: `Low stock: ${item.item_name}`,
        message: `Only ${item.quantity} ${item.unit} remaining (threshold: ${item.reorder_threshold}).`,
        is_read: false,
      })
    );
  }

  return created;
}

export async function updateInventoryItem(itemId: string, updates: Partial<any>) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_INVENTORY_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored)) {
          const index = stored.findIndex((item) => item.id === itemId);
          if (index >= 0) {
            const updated = { ...stored[index], ...updates, updated_at: new Date().toISOString() };
            stored[index] = updated;
            localStorage.setItem(DEMO_INVENTORY_KEY, JSON.stringify(stored));
            if (Number(updated.quantity) <= Number(updated.reorder_threshold)) {
              await runAutomationSafe(() =>
                createAlert({
                  user_id: updated.owner_id,
                  alert_type: 'low_stock',
                  title: `Low stock: ${updated.item_name}`,
                  message: `Only ${updated.quantity} ${updated.unit} remaining (threshold: ${updated.reorder_threshold}).`,
                  is_read: false,
                })
              );
            }
            return updated;
          }
        }
      }
    } catch {
      // Fall through.
    }
  }

  const updated = shouldUseFastApi()
    ? await fastApiUpdate<any>(`/api/table/inventory/${itemId}`, updates)
    : await supabaseDb.updateRow<any>('inventory', itemId, updates);

  if (
    updated?.owner_id &&
    Number(updated.quantity) <= Number(updated.reorder_threshold)
  ) {
    await runAutomationSafe(() =>
      createAlert({
        user_id: updated.owner_id,
        alert_type: 'low_stock',
        title: `Low stock: ${updated.item_name}`,
        message: `Only ${updated.quantity} ${updated.unit} remaining (threshold: ${updated.reorder_threshold}).`,
        is_read: false,
      })
    );
  }

  return updated;
}

export async function deleteInventoryItem(itemId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_INVENTORY_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored) && stored.some((item) => item.id === itemId)) {
          localStorage.setItem(DEMO_INVENTORY_KEY, JSON.stringify(stored.filter((item) => item.id !== itemId)));
          return;
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiDelete(`/api/table/inventory/${itemId}`);
  return supabaseDb.deleteRow('inventory', itemId);
}

export async function getEquipment(userId: string) {
  if (isDemoOwner(userId)) {
    try {
      const raw = localStorage.getItem(DEMO_EQUIPMENT_KEY);
      if (!raw) {
        const now = new Date();
        const seed: Equipment[] = [
          { id: 'demo-equipment-1', owner_id: userId, name: 'Main Field Tractor', equipment_type: 'Tractor', purchase_date: createDemoDate(-620), last_maintenance_date: createDemoDate(-24), next_maintenance_date: createDemoDate(-3), condition: 'Good', notes: 'Hydraulic inspection completed. Watch engine oil level.', created_at: now.toISOString(), updated_at: now.toISOString() },
          { id: 'demo-equipment-2', owner_id: userId, name: 'Rotary Tiller', equipment_type: 'Tillage', purchase_date: createDemoDate(-450), last_maintenance_date: createDemoDate(-35), next_maintenance_date: createDemoDate(8), condition: 'Excellent', notes: 'Replace worn blades after the next field pass.', created_at: now.toISOString(), updated_at: now.toISOString() },
          { id: 'demo-equipment-3', owner_id: userId, name: 'Crop Sprayer', equipment_type: 'Sprayer', purchase_date: createDemoDate(-280), last_maintenance_date: createDemoDate(-55), next_maintenance_date: createDemoDate(5), condition: 'Fair', notes: 'Clean nozzle line and check pump pressure before use.', created_at: now.toISOString(), updated_at: now.toISOString() },
          { id: 'demo-equipment-4', owner_id: userId, name: 'Greenhouse Irrigation Pump', equipment_type: 'Irrigation', purchase_date: createDemoDate(-190), last_maintenance_date: createDemoDate(-15), next_maintenance_date: createDemoDate(25), condition: 'Good', notes: 'Check filter screen and pressure regulator monthly.', created_at: now.toISOString(), updated_at: now.toISOString() },
          { id: 'demo-equipment-5', owner_id: userId, name: 'Combine Harvester', equipment_type: 'Harvester', purchase_date: createDemoDate(-900), last_maintenance_date: createDemoDate(-72), next_maintenance_date: createDemoDate(12), condition: 'Needs Service', notes: 'Inspect belts, cutter bar, and grain conveyor before harvest.', created_at: now.toISOString(), updated_at: now.toISOString() },
          { id: 'demo-equipment-6', owner_id: userId, name: 'Seed Drill', equipment_type: 'Seeder', purchase_date: createDemoDate(-360), last_maintenance_date: createDemoDate(-20), next_maintenance_date: createDemoDate(45), condition: 'Excellent', notes: 'Lubricate chain and calibrate spacing for the next sowing.', created_at: now.toISOString(), updated_at: now.toISOString() },
        ];
        localStorage.setItem(DEMO_EQUIPMENT_KEY, JSON.stringify(seed));
        return seed;
      }
      const stored = JSON.parse(raw);
      if (Array.isArray(stored)) {
        const owned = stored.filter((item) => item.owner_id === userId);
        if (owned.length > 0) return owned;
      }
    } catch {
      return [];
    }
    return [];
  }
  if (shouldUseFastApi()) return fastApiGetCollection<Equipment>('/api/table/equipment', userId);
  return supabaseDb.getRows<Equipment>('equipment', userId, 'owner_id');
}

export async function createEquipment(equipment: Omit<Equipment, 'id' | 'created_at' | 'updated_at'>) {
  const today = new Date().toISOString().split('T')[0];

  if (isDemoOwner(equipment.owner_id)) {
    const now = new Date().toISOString();
    const created: Equipment = {
      ...equipment,
      id: makeLocalId('equipment'),
      created_at: now,
      updated_at: now,
    };
    const existing = await getEquipment(equipment.owner_id);
    localStorage.setItem(DEMO_EQUIPMENT_KEY, JSON.stringify([...existing, created]));
    await runAutomationSafe(() =>
      createFarmLog({
        owner_id: equipment.owner_id,
        log_date: today,
        activity_type: 'Maintenance',
        description: `Added ${equipment.name} (${equipment.equipment_type}) to equipment records.`,
        cost: 0,
      })
    );
    return created;
  }

  const created = shouldUseFastApi()
    ? await fastApiCreate<Equipment>('/api/table/equipment', equipment)
    : await supabaseDb.createRow<Equipment>('equipment', equipment);

  await runAutomationSafe(() =>
    createFarmLog({
      owner_id: equipment.owner_id,
      log_date: today,
      activity_type: 'Maintenance',
      description: `Added ${equipment.name} (${equipment.equipment_type}) to equipment records.`,
      cost: 0,
    })
  );

  const daysUntilService = getDaysUntilDate(equipment.next_maintenance_date);
  if (daysUntilService !== null && daysUntilService <= 14) {
    await runAutomationSafe(() =>
      createAlert({
        user_id: equipment.owner_id,
        alert_type: 'maintenance_due',
        title: `Maintenance ${daysUntilService < 0 ? 'overdue' : 'due soon'}: ${equipment.name}`,
        message: `Scheduled maintenance date: ${equipment.next_maintenance_date}.`,
        is_read: false,
      })
    );
  }

  return created;
}

export async function updateEquipment(equipmentId: string, updates: Partial<Equipment>) {
  const today = new Date().toISOString().split('T')[0];

  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_EQUIPMENT_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored)) {
          const index = stored.findIndex((item) => item.id === equipmentId);
          if (index >= 0) {
            const updated = { ...stored[index], ...updates, updated_at: new Date().toISOString() } as Equipment;
            stored[index] = updated;
            localStorage.setItem(DEMO_EQUIPMENT_KEY, JSON.stringify(stored));
            if (updates.last_maintenance_date) {
              await runAutomationSafe(() =>
                createFarmLog({
                  owner_id: updated.owner_id,
                  log_date: today,
                  activity_type: 'Maintenance',
                  description: `Maintenance completed for ${updated.name}. Next service: ${updated.next_maintenance_date || 'Not scheduled'}.`,
                  cost: 0,
                })
              );
            }
            return updated;
          }
        }
      }
    } catch {
      // Fall through.
    }
  }

  const updated = shouldUseFastApi()
    ? await fastApiUpdate<Equipment>(`/api/table/equipment/${equipmentId}`, updates)
    : await supabaseDb.updateRow<Equipment>('equipment', equipmentId, updates);

  if (updates.last_maintenance_date && updated?.owner_id) {
    await runAutomationSafe(() =>
      createFarmLog({
        owner_id: updated.owner_id,
        log_date: today,
        activity_type: 'Maintenance',
        description: `Maintenance completed for ${updated.name}. Next service: ${updated.next_maintenance_date || 'Not scheduled'}.`,
        cost: 0,
      })
    );
  }

  return updated;
}

export async function deleteEquipment(equipmentId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_EQUIPMENT_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored) && stored.some((item) => item.id === equipmentId)) {
          localStorage.setItem(DEMO_EQUIPMENT_KEY, JSON.stringify(stored.filter((item) => item.id !== equipmentId)));
          return;
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiDelete(`/api/table/equipment/${equipmentId}`);
  return supabaseDb.deleteRow('equipment', equipmentId);
}

export async function getFinancialRecords(userId: string) {
  if (isDemoOwner(userId)) {
    try {
      const raw = localStorage.getItem(DEMO_FINANCIAL_KEY);
      if (!raw) {
        const now = new Date();
        const seed: FinancialRecord[] = [];
        for (let offset = 5; offset >= 0; offset--) {
          const date = new Date(now.getFullYear(), now.getMonth() - offset, 15);
          const dateString = date.toISOString().split('T')[0];
          const index = 5 - offset;
          seed.push(
            {
              id: `demo-income-${index}`,
              owner_id: userId,
              record_type: 'income',
              amount: [8200, 9100, 9800, 11200, 12600, 13950][index],
              category: 'Crop Sales',
              description: 'Monthly crop and produce sales',
              record_date: dateString,
              created_at: date.toISOString(),
              updated_at: date.toISOString(),
            },
            {
              id: `demo-expense-${index}`,
              owner_id: userId,
              record_type: 'expense',
              amount: [5600, 5900, 6200, 6800, 7100, 7350][index],
              category: 'Farm Operations',
              description: 'Seeds, fertilizer, irrigation, labor, and maintenance',
              record_date: dateString,
              created_at: date.toISOString(),
              updated_at: date.toISOString(),
            }
          );
        }
        localStorage.setItem(DEMO_FINANCIAL_KEY, JSON.stringify(seed));
        return seed;
      }
      const stored = JSON.parse(raw);
      if (Array.isArray(stored)) {
        return stored
          .filter((record) => record.owner_id === userId)
          .sort((a, b) => b.record_date.localeCompare(a.record_date)) as FinancialRecord[];
      }
    } catch {
      return [];
    }
  }
  if (shouldUseFastApi()) return fastApiGetCollection<FinancialRecord>('/api/table/financial_records', userId);
  return supabaseDb.getRows<FinancialRecord>('financial_records', userId, 'owner_id');
}

export async function createFinancialRecord(record: Omit<FinancialRecord, 'id' | 'created_at' | 'updated_at'>) {
  if (isDemoOwner(record.owner_id)) {
    const now = new Date().toISOString();
    const created: FinancialRecord = {
      ...record,
      id: makeLocalId('financial'),
      created_at: now,
      updated_at: now,
    };
    const existing = await getFinancialRecords(record.owner_id);
    const raw = JSON.parse(localStorage.getItem(DEMO_FINANCIAL_KEY) || '[]');
    const others = Array.isArray(raw)
      ? raw.filter((item) => item.owner_id !== record.owner_id)
      : [];
    localStorage.setItem(DEMO_FINANCIAL_KEY, JSON.stringify([...others, ...existing, created]));
    await runAutomationSafe(() =>
      createFarmLog({
        owner_id: record.owner_id,
        log_date: record.record_date,
        activity_type: record.record_type === 'income' ? 'Sales' : 'Expense',
        description: `${record.record_type === 'income' ? 'Income' : 'Expense'} recorded: ${record.category}. ${record.description || ''}`.trim(),
        cost: record.record_type === 'expense' ? Number(record.amount) : 0,
      })
    );
    return created;
  }

  const created = shouldUseFastApi()
    ? await fastApiCreate<FinancialRecord>('/api/table/financial_records', record)
    : await supabaseDb.createRow<FinancialRecord>('financial_records', record);

  await runAutomationSafe(() =>
    createFarmLog({
      owner_id: record.owner_id,
      log_date: record.record_date,
      activity_type: record.record_type === 'income' ? 'Sales' : 'Expense',
      description: `${record.record_type === 'income' ? 'Income' : 'Expense'} recorded: ${record.category}. ${record.description || ''}`.trim(),
      cost: record.record_type === 'expense' ? Number(record.amount) : 0,
    })
  );

  return created;
}

export async function updateFinancialRecord(recordId: string, updates: Partial<FinancialRecord>) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_FINANCIAL_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored)) {
          const index = stored.findIndex((record) => record.id === recordId);
          if (index >= 0) {
            const updated = { ...stored[index], ...updates, updated_at: new Date().toISOString() } as FinancialRecord;
            stored[index] = updated;
            localStorage.setItem(DEMO_FINANCIAL_KEY, JSON.stringify(stored));
            return updated;
          }
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiUpdate<FinancialRecord>(`/api/table/financial_records/${recordId}`, updates);
  return supabaseDb.updateRow<FinancialRecord>('financial_records', recordId, updates);
}

export async function deleteFinancialRecord(recordId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_FINANCIAL_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored) && stored.some((record) => record.id === recordId)) {
          localStorage.setItem(DEMO_FINANCIAL_KEY, JSON.stringify(stored.filter((record) => record.id !== recordId)));
          return;
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiDelete(`/api/table/financial_records/${recordId}`);
  return supabaseDb.deleteRow('financial_records', recordId);
}

export async function getProducts(userId?: string) {
  if (userId && isDemoOwner(userId)) {
    try {
      const raw = localStorage.getItem(DEMO_PRODUCTS_KEY);
      if (!raw) {
        const now = new Date().toISOString();
        const seed: Product[] = [
          { id: 'demo-product-1', owner_id: userId, name: 'Organic Tomatoes', description: 'Fresh vine-ripened tomatoes', price: 25, quantity_available: 200, image_url: null, created_at: now, updated_at: now },
          { id: 'demo-product-2', owner_id: userId, name: 'Hydroponic Lettuce', description: 'Clean leafy lettuce bundle', price: 23, quantity_available: 150, image_url: null, created_at: now, updated_at: now },
          { id: 'demo-product-3', owner_id: userId, name: 'Fresh Basil', description: 'Aromatic culinary herbs', price: 12, quantity_available: 80, image_url: null, created_at: now, updated_at: now },
        ];
        localStorage.setItem(DEMO_PRODUCTS_KEY, JSON.stringify(seed));
        return seed;
      }
      const stored = JSON.parse(raw);
      if (Array.isArray(stored)) return stored.filter((product) => product.owner_id === userId) as Product[];
    } catch {
      return [];
    }
  }
  if (shouldUseFastApi()) {
    return fastApiGetCollection<Product>('/api/table/products', userId || '');
  }
  if (userId) return supabaseDb.getRows<Product>('products', userId, 'owner_id');
  return supabaseDb.getRowsWithOrder<Product>('products', 'created_at', false);
}

export async function createProduct(product: Omit<Product, 'id' | 'created_at' | 'updated_at'>) {
  if (isDemoOwner(product.owner_id)) {
    const now = new Date().toISOString();
    const created: Product = {
      ...product,
      id: makeLocalId('product'),
      created_at: now,
      updated_at: now,
    };
    const existing = await getProducts(product.owner_id);
    localStorage.setItem(DEMO_PRODUCTS_KEY, JSON.stringify([...existing, created]));
    return created;
  }
  if (shouldUseFastApi()) return fastApiCreate<Product>('/api/table/products', product);
  return supabaseDb.createRow<Product>('products', product);
}

export async function updateProduct(productId: string, updates: Partial<Product>) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const stored = JSON.parse(localStorage.getItem(DEMO_PRODUCTS_KEY) || '[]');
      if (Array.isArray(stored)) {
        const index = stored.findIndex((p) => p.id === productId);
        if (index >= 0) {
          const updated = { ...stored[index], ...updates, updated_at: new Date().toISOString() } as Product;
          stored[index] = updated;
          localStorage.setItem(DEMO_PRODUCTS_KEY, JSON.stringify(stored));
          return updated;
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiUpdate<Product>(`/api/table/products/${productId}`, updates);
  return supabaseDb.updateRow<Product>('products', productId, updates);
}

export async function deleteProduct(productId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const stored = JSON.parse(localStorage.getItem(DEMO_PRODUCTS_KEY) || '[]');
      if (Array.isArray(stored) && stored.some((p) => p.id === productId)) {
        localStorage.setItem(DEMO_PRODUCTS_KEY, JSON.stringify(stored.filter((p) => p.id !== productId)));
        return;
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiDelete(`/api/table/products/${productId}`);
  return supabaseDb.deleteRow('products', productId);
}

export async function getOrders(userId: string) {
  if (isDemoOwner(userId)) {
    try {
      const raw = localStorage.getItem(DEMO_ORDERS_KEY);
      if (!raw) {
        const now = new Date();
        const seed: Order[] = [
          { id: 'demo-order-1001', product_id: 'demo-product-1', seller_id: userId, buyer_name: 'Green Valley Market', buyer_contact: '+91 98765 43210', quantity: 25, total_amount: 625, status: 'pending', payment_status: 'unpaid', order_date: createDemoDate(-1), created_at: createDemoDate(-1), updated_at: now.toISOString(), product: { id: 'demo-product-1', owner_id: userId, name: 'Organic Tomatoes', description: 'Fresh farm tomatoes', price: 25, quantity_available: 200, image_url: null, created_at: now.toISOString(), updated_at: now.toISOString() } },
          { id: 'demo-order-1002', product_id: 'demo-product-2', seller_id: userId, buyer_name: 'Fresh Basket Retail', buyer_contact: 'freshbasket@example.com', quantity: 40, total_amount: 920, status: 'confirmed', payment_status: 'paid', order_date: createDemoDate(-3), created_at: createDemoDate(-3), updated_at: now.toISOString(), product: { id: 'demo-product-2', owner_id: userId, name: 'Fresh Lettuce', description: 'Hydroponic lettuce', price: 23, quantity_available: 150, image_url: null, created_at: now.toISOString(), updated_at: now.toISOString() } },
          { id: 'demo-order-1003', product_id: 'demo-product-3', seller_id: userId, buyer_name: 'Agro Supply Hub', buyer_contact: '+91 97654 32109', quantity: 60, total_amount: 1080, status: 'shipped', payment_status: 'paid', order_date: createDemoDate(-5), created_at: createDemoDate(-5), updated_at: now.toISOString(), product: { id: 'demo-product-3', owner_id: userId, name: 'Premium Rice', description: 'Quality rice stock', price: 18, quantity_available: 500, image_url: null, created_at: now.toISOString(), updated_at: now.toISOString() } },
          { id: 'demo-order-1004', product_id: 'demo-product-4', seller_id: userId, buyer_name: 'City Kitchen', buyer_contact: '+91 96543 21098', quantity: 20, total_amount: 480, status: 'delivered', payment_status: 'paid', order_date: createDemoDate(-8), created_at: createDemoDate(-8), updated_at: now.toISOString(), product: { id: 'demo-product-4', owner_id: userId, name: 'Fresh Potatoes', description: 'Washed potatoes', price: 24, quantity_available: 300, image_url: null, created_at: now.toISOString(), updated_at: now.toISOString() } },
        ];
        localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify(seed));
        return seed;
      }
      const stored = JSON.parse(raw);
      if (Array.isArray(stored)) {
        return stored
          .filter((order) => order.seller_id === userId)
          .sort((a, b) => b.order_date.localeCompare(a.order_date)) as Order[];
      }
    } catch {
      return [];
    }
  }
  if (shouldUseFastApi()) return fastApiGetCollection<Order>('/api/table/orders', userId, 'seller_id');
  return supabaseDb.getRows<Order>('orders', userId, 'seller_id', '*, product:products(*)');
}

export async function createOrder(order: Omit<Order, 'id' | 'created_at' | 'updated_at'>) {
  if (isDemoOwner(order.seller_id)) {
    const now = new Date().toISOString();
    const created: Order = {
      ...order,
      id: makeLocalId('order'),
      created_at: now,
      updated_at: now,
    };
    const existing = await getOrders(order.seller_id);
    localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify([created, ...existing]));
    await runAutomationSafe(() =>
      createFarmLog({
        owner_id: order.seller_id,
        log_date: order.order_date,
        activity_type: 'Sales',
        description: `Order received from ${order.buyer_name}: ${order.quantity} units of ${order.product?.name || 'product'}, $${Number(order.total_amount).toFixed(2)}.`,
        cost: 0,
      })
    );
    if (order.payment_status === 'paid') {
      await runAutomationSafe(() =>
        createFinancialRecord({
          owner_id: order.seller_id,
          record_type: 'income',
          amount: Number(order.total_amount),
          category: 'Marketplace Sales',
          description: `Paid order ${created.id.slice(0, 8)} from ${order.buyer_name}`,
          record_date: order.order_date,
        })
      );
    }
    return created;
  }

  // Strip virtual relation field before writing to SQL table.
  const { product: _product, ...dbPayload } = order;
  const created = shouldUseFastApi()
    ? await fastApiCreate<Order>('/api/table/orders', dbPayload)
    : await supabaseDb.createRow<Order>('orders', dbPayload, '*, product:products(*)');

  await runAutomationSafe(() =>
    createFarmLog({
      owner_id: order.seller_id,
      log_date: order.order_date,
      activity_type: 'Sales',
      description: `Order received from ${order.buyer_name}: ${order.quantity} units of ${order.product?.name || created.product?.name || 'product'}, $${Number(order.total_amount).toFixed(2)}.`,
      cost: 0,
    })
  );

  if (order.payment_status === 'paid') {
    await runAutomationSafe(() =>
      createFinancialRecord({
        owner_id: order.seller_id,
        record_type: 'income',
        amount: Number(order.total_amount),
        category: 'Marketplace Sales',
        description: `Paid order ${created.id.slice(0, 8)} from ${order.buyer_name}`,
        record_date: order.order_date,
      })
    );
  }

  return created;
}

export async function updateOrder(orderId: string, updates: Partial<Order>) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_ORDERS_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored)) {
          const index = stored.findIndex((order) => order.id === orderId);
          if (index >= 0) {
            const previous = stored[index] as Order;
            const updated = { ...previous, ...updates, updated_at: new Date().toISOString() } as Order;
            stored[index] = updated;
            localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify(stored));
            if (previous.payment_status !== 'paid' && updated.payment_status === 'paid') {
              await runAutomationSafe(() =>
                createFinancialRecord({
                  owner_id: updated.seller_id,
                  record_type: 'income',
                  amount: Number(updated.total_amount),
                  category: 'Marketplace Sales',
                  description: `Payment received for order ${updated.id.slice(0, 8)}`,
                  record_date: new Date().toISOString().split('T')[0],
                })
              );
            }
            return updated;
          }
        }
      }
    } catch {
      // Fall through.
    }
  }

  const { product: _product, ...dbUpdates } = updates;
  let previousPaymentStatus: string | undefined;
  if (!shouldUseFastApi() && updates.payment_status === 'paid') {
    try {
      const { data } = await supabase
        .from('orders')
        .select('payment_status')
        .eq('id', orderId)
        .maybeSingle();
      previousPaymentStatus = data?.payment_status;
    } catch {
      // Ignore check failure.
    }
  }

  const updated = shouldUseFastApi()
    ? await fastApiUpdate<Order>(`/api/table/orders/${orderId}`, dbUpdates)
    : await supabaseDb.updateRow<Order>('orders', orderId, dbUpdates, '*, product:products(*)');

  if (previousPaymentStatus !== 'paid' && updated?.payment_status === 'paid') {
    await runAutomationSafe(() =>
      createFinancialRecord({
        owner_id: updated.seller_id,
        record_type: 'income',
        amount: Number(updated.total_amount),
        category: 'Marketplace Sales',
        description: `Payment received for order ${updated.id.slice(0, 8)}`,
        record_date: new Date().toISOString().split('T')[0],
      })
    );
  }

  return updated;
}

export async function deleteOrder(orderId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_ORDERS_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored) && stored.some((order) => order.id === orderId)) {
          localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify(stored.filter((order) => order.id !== orderId)));
          return;
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiDelete(`/api/table/orders/${orderId}`);
  return supabaseDb.deleteRow('orders', orderId);
}

export async function getAlerts(userId: string) {
  if (isDemoOwner(userId)) return getDemoAlerts(userId);
  if (shouldUseFastApi()) return fastApiGetAlerts(userId);
  const { data, error } = await supabase
    .from('alerts')
    .select('*')
    .eq('user_id', userId)
    .eq('is_read', false)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return Array.isArray(data) ? (data as Alert[]) : [];
}

export async function markAlertAsRead(alertId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const stored = JSON.parse(localStorage.getItem(DEMO_ALERTS_KEY) || '[]');
      if (Array.isArray(stored)) {
        const next = stored.map((a) => (a.id === alertId ? { ...a, is_read: true } : a));
        localStorage.setItem(DEMO_ALERTS_KEY, JSON.stringify(next));
      }
      return;
    } catch {
      return;
    }
  }
  if (shouldUseFastApi()) return fastApiMarkAlertAsRead(alertId);
  return supabaseDb.updateRow<Alert>('alerts', alertId, { is_read: true });
}

export async function getUnreadAlertCount(userId: string) {
  if (isDemoOwner(userId)) return getDemoAlerts(userId).length;
  if (shouldUseFastApi()) return fastApiGetUnreadAlertCount(userId);
  const alerts = await getAlerts(userId);
  return alerts.filter((alert) => !alert.is_read).length;
}

export async function getFarmLogs(userId: string) {
  if (isDemoOwner(userId)) return getDemoFarmLogs(userId);
  if (shouldUseFastApi()) return fastApiGetCollection<FarmLog>('/api/table/farm_logs', userId);
  return supabaseDb.getRows<FarmLog>('farm_logs', userId, 'owner_id');
}

export async function createFarmLog(log: Omit<FarmLog, 'id' | 'created_at' | 'updated_at'>) {
  if (isDemoOwner(log.owner_id)) {
    const now = new Date().toISOString();
    const createdLog: FarmLog = {
      ...log,
      id: makeLocalId('log'),
      created_at: now,
      updated_at: now,
    };
    saveDemoFarmLogs(log.owner_id, [createdLog, ...getDemoFarmLogs(log.owner_id)]);
    return createdLog;
  }
  if (shouldUseFastApi()) return fastApiCreate<FarmLog>('/api/table/farm_logs', log);
  return supabaseDb.createRow<FarmLog>('farm_logs', log);
}

export async function updateFarmLog(logId: string, updates: Partial<FarmLog>) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const stored = JSON.parse(localStorage.getItem(DEMO_FARM_LOGS_KEY) || '[]');
      if (Array.isArray(stored)) {
        const index = stored.findIndex((log) => log.id === logId);
        if (index >= 0) {
          const updated = { ...stored[index], ...updates, updated_at: new Date().toISOString() } as FarmLog;
          stored[index] = updated;
          localStorage.setItem(DEMO_FARM_LOGS_KEY, JSON.stringify(stored));
          return updated;
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiUpdate<FarmLog>(`/api/table/farm_logs/${logId}`, updates);
  return supabaseDb.updateRow<FarmLog>('farm_logs', logId, updates);
}

export async function deleteFarmLog(logId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const stored = JSON.parse(localStorage.getItem(DEMO_FARM_LOGS_KEY) || '[]');
      if (Array.isArray(stored) && stored.some((log) => log.id === logId)) {
        localStorage.setItem(DEMO_FARM_LOGS_KEY, JSON.stringify(stored.filter((log) => log.id !== logId)));
        return;
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiDelete(`/api/table/farm_logs/${logId}`);
  return supabaseDb.deleteRow('farm_logs', logId);
}

export async function getCropPlans(userId: string) {
  if (isDemoOwner(userId)) {
    try {
      const stored = JSON.parse(localStorage.getItem(DEMO_CROP_PLANS_KEY) || '[]');
      if (Array.isArray(stored)) return stored.filter((plan) => plan.owner_id === userId) as CropPlan[];
    } catch {
      return [];
    }
  }
  if (shouldUseFastApi()) return fastApiGetCollection<CropPlan>('/api/table/crop_plans', userId);
  return supabaseDb.getRows<CropPlan>('crop_plans', userId, 'owner_id');
}

export async function createCropPlan(plan: Omit<CropPlan, 'id' | 'created_at'>) {
  if (isDemoOwner(plan.owner_id)) {
    const created: CropPlan = {
      ...plan,
      id: makeLocalId('crop-plan'),
      created_at: new Date().toISOString(),
    };
    const raw = JSON.parse(localStorage.getItem(DEMO_CROP_PLANS_KEY) || '[]');
    const stored = Array.isArray(raw) ? raw.filter((item) => item.owner_id !== plan.owner_id) : [];
    localStorage.setItem(DEMO_CROP_PLANS_KEY, JSON.stringify([...stored, created]));
    return created;
  }
  if (shouldUseFastApi()) return fastApiCreate<CropPlan>('/api/table/crop_plans', plan);
  return supabaseDb.createRow<CropPlan>('crop_plans', plan);
}

export async function getIrrigationSchedules(userId: string) {
  if (isDemoOwner(userId)) {
    try {
      const raw = localStorage.getItem(DEMO_IRRIGATION_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored)) return stored.filter((item) => item.owner_id === userId) as IrrigationSchedule[];
      }
      const now = new Date().toISOString();
      const seed: IrrigationSchedule[] = [
        { id: 'demo-irrigation-1', owner_id: userId, plant_name: 'Tomatoes', zone: 'Zone A', watering_days: ['Mon', 'Wed', 'Fri'], watering_time: '06:30', daily_water_usage: 18, created_at: now, updated_at: now },
        { id: 'demo-irrigation-2', owner_id: userId, plant_name: 'Leafy Greens', zone: 'Zone B', watering_days: ['Tue', 'Thu', 'Sat'], watering_time: '07:00', daily_water_usage: 12, created_at: now, updated_at: now },
      ];
      localStorage.setItem(DEMO_IRRIGATION_KEY, JSON.stringify(seed));
      return seed;
    } catch {
      return [];
    }
  }
  if (shouldUseFastApi()) return fastApiGetCollection<IrrigationSchedule>('/api/table/irrigation_schedules', userId);
  return supabaseDb.getRows<IrrigationSchedule>('irrigation_schedules', userId, 'owner_id');
}

export async function createIrrigationSchedule(schedule: Omit<IrrigationSchedule, 'id' | 'created_at' | 'updated_at'>) {
  if (isDemoOwner(schedule.owner_id)) {
    const now = new Date().toISOString();
    const created: IrrigationSchedule = {
      ...schedule,
      id: makeLocalId('irrigation'),
      created_at: now,
      updated_at: now,
    };
    const existing = await getIrrigationSchedules(schedule.owner_id);
    localStorage.setItem(DEMO_IRRIGATION_KEY, JSON.stringify([...existing, created]));
    return created;
  }

  const created = shouldUseFastApi()
    ? await fastApiCreate<IrrigationSchedule>('/api/table/irrigation_schedules', schedule)
    : await supabaseDb.createRow<IrrigationSchedule>('irrigation_schedules', schedule);

  await runAutomationSafe(() =>
    createFarmLog({
      owner_id: schedule.owner_id,
      log_date: new Date().toISOString().split('T')[0],
      activity_type: 'Irrigation',
      description: `Scheduled irrigation for ${schedule.plant_name} (${schedule.daily_water_usage}L/day at ${schedule.watering_time}).`,
      cost: 0,
    })
  );

  return created;
}

export async function updateIrrigationSchedule(scheduleId: string, updates: Partial<IrrigationSchedule>) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_IRRIGATION_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored)) {
          const index = stored.findIndex((item) => item.id === scheduleId);
          if (index >= 0) {
            const updated = { ...stored[index], ...updates, updated_at: new Date().toISOString() } as IrrigationSchedule;
            stored[index] = updated;
            localStorage.setItem(DEMO_IRRIGATION_KEY, JSON.stringify(stored));
            return updated;
          }
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiUpdate<IrrigationSchedule>(`/api/table/irrigation_schedules/${scheduleId}`, updates);
  return supabaseDb.updateRow<IrrigationSchedule>('irrigation_schedules', scheduleId, updates);
}

export async function deleteIrrigationSchedule(scheduleId: string) {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(DEMO_IRRIGATION_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored) && stored.some((item) => item.id === scheduleId)) {
          localStorage.setItem(DEMO_IRRIGATION_KEY, JSON.stringify(stored.filter((item) => item.id !== scheduleId)));
          return;
        }
      }
    } catch {
      // Fall through.
    }
  }
  if (shouldUseFastApi()) return fastApiDelete(`/api/table/irrigation_schedules/${scheduleId}`);
  return supabaseDb.deleteRow('irrigation_schedules', scheduleId);
}

export async function getDiagnoses(userId: string) {
  if (isDemoOwner(userId)) return getDemoDiagnoses(userId);
  if (shouldUseFastApi()) return fastApiGetDiagnoses(userId);
  return supabaseDb.getRows<Diagnosis>('diagnoses', userId, 'owner_id');
}

export async function createDiagnosis(diagnosis: Omit<Diagnosis, 'id' | 'created_at'>) {
  const symptomsText = diagnosis.symptoms?.length
    ? diagnosis.symptoms.join(', ')
    : 'No symptoms provided';
  const confidenceText = diagnosis.confidence_score !== null
    ? `${Math.round(diagnosis.confidence_score * 100)}% confidence`
    : 'Confidence unavailable';
  const treatmentText = (diagnosis.treatment_suggestions || 'No treatment specified').replace(/[.\s]+$/, '');

  if (isDemoOwner(diagnosis.owner_id)) {
    const now = new Date().toISOString();
    const createdDiagnosis: Diagnosis = {
      ...diagnosis,
      id: makeLocalId('diagnosis'),
      created_at: now,
    };
    saveDemoDiagnoses(diagnosis.owner_id, [createdDiagnosis, ...getDemoDiagnoses(diagnosis.owner_id)]);

    await runAutomationSafe(() =>
      createFarmLog({
        owner_id: diagnosis.owner_id,
        log_date: diagnosis.diagnosis_date,
        activity_type: 'Pest Control',
        description: `Plant diagnosis: ${diagnosis.diagnosis_result || 'Unknown disease'}; Plant: ${diagnosis.plant_name || 'Unknown'}; Symptoms: ${symptomsText}; ${confidenceText}. Treatment: ${treatmentText}.`,
        cost: 0,
      })
    );
    return createdDiagnosis;
  }

  const created = shouldUseFastApi()
    ? await fastApiCreateDiagnosis(diagnosis)
    : await supabaseDb.createRow<Diagnosis>('diagnoses', diagnosis);

  await runAutomationSafe(() =>
    createFarmLog({
      owner_id: diagnosis.owner_id,
      log_date: diagnosis.diagnosis_date,
      activity_type: 'Pest Control',
      description: `Plant diagnosis: ${diagnosis.diagnosis_result || 'Unknown disease'}; Plant: ${diagnosis.plant_name || 'Unknown'}; Symptoms: ${symptomsText}; ${confidenceText}. Treatment: ${treatmentText}.`,
      cost: 0,
    })
  );

  const resultLabel = (diagnosis.diagnosis_result || '').toLowerCase();
  if (resultLabel && !resultLabel.includes('healthy') && !resultLabel.includes('unknown')) {
    await runAutomationSafe(() =>
      createAlert({
        user_id: diagnosis.owner_id,
        alert_type: 'disease_detected',
        title: `Disease detected: ${diagnosis.diagnosis_result}`,
        message: `${diagnosis.plant_name || 'Crop'} requires attention (${confidenceText}).`,
        is_read: false,
      })
    );
  }

  return created;
}

function getBuiltinSchemes(): GovernmentScheme[] {
  const now = new Date().toISOString();
  return [
    { id: 'scheme-pmkisan', scheme_name: 'PM-KISAN (Pradhan Mantri Kisan Samman Nidhi)', scheme_type: 'subsidy', description: 'Direct income support of ₹6,000 per year to eligible farmer families in three instalments.', eligibility: 'Landholding farmer families meeting PM-KISAN beneficiary conditions.', application_deadline: null, link: 'https://pmkisan.gov.in/', created_at: now },
    { id: 'scheme-pmfby', scheme_name: 'Pradhan Mantri Fasal Bima Yojana (PMFBY)', scheme_type: 'insurance', description: 'Affordable crop insurance against natural calamities, pests and diseases.', eligibility: 'Farmers cultivating notified crops; tenant/sharecropper coverage may apply through the state process.', application_deadline: null, link: 'https://pmfby.gov.in/', created_at: now },
    { id: 'scheme-kcc', scheme_name: 'Kisan Credit Card (KCC)', scheme_type: 'loan', description: 'Timely and flexible institutional credit for crop cultivation and allied agricultural needs.', eligibility: 'Farmers, tenant farmers, sharecroppers and eligible allied-sector producers.', application_deadline: null, link: 'https://pmkisan.gov.in/KisanCreditCard.aspx', created_at: now },
    { id: 'scheme-enam', scheme_name: 'eNAM - National Agriculture Market', scheme_type: 'subsidy', description: 'Online trading platform for farmers to access transparent national agricultural markets.', eligibility: 'Registered farmers and traders with an eNAM-linked APMC or direct state registration.', application_deadline: null, link: 'https://enam.gov.in/', created_at: now },
    { id: 'scheme-shc', scheme_name: 'Soil Health Card Scheme', scheme_type: 'subsidy', description: 'Periodic soil testing and crop-wise nutrient recommendations for better input management.', eligibility: 'Farmers enrolled through the state agriculture department or soil testing programme.', application_deadline: null, link: 'https://soilhealth.dac.gov.in/', created_at: now },
    { id: 'scheme-pmvf', scheme_name: 'PM Kusum - Solar Pump and Solar Energy', scheme_type: 'subsidy', description: 'Support for standalone solar pumps, solarizing existing pumps and grid-connected renewable agriculture power.', eligibility: 'Eligible farmers and farmer groups under state implementation guidelines.', application_deadline: null, link: 'https://pmkusum.mnre.gov.in/', created_at: now },
    { id: 'scheme-pmaa', scheme_name: 'PMMSY - Fisheries and Aquaculture', scheme_type: 'subsidy', description: 'Central support for sustainable fisheries, aquaculture, infrastructure and entrepreneur development.', eligibility: 'Fishers, fish farmers, cooperatives, entrepreneurs and eligible institutions.', application_deadline: null, link: 'https://pmmsy.dof.gov.in/', created_at: now },
    { id: 'scheme-pmagr', scheme_name: 'PM Krishi Sinchayee Yojana - Per Drop More Crop', scheme_type: 'subsidy', description: 'Micro-irrigation and water-use efficiency support for farms and horticulture crops.', eligibility: 'Eligible farmers receiving assistance through state/UT implementation agencies.', application_deadline: null, link: 'https://pmksy.gov.in/', created_at: now },
    { id: 'scheme-pmmod', scheme_name: 'PM Formalisation of Micro Food Processing Enterprises', scheme_type: 'subsidy', description: 'Credit-linked support, training and technical assistance for small food-processing units.', eligibility: 'Existing micro food-processing units and eligible self-help group enterprises.', application_deadline: null, link: 'https://pmfme.mofpi.gov.in/', created_at: now },
    { id: 'scheme-mgnrega', scheme_name: 'MGNREGA for Rural Livelihood and Farm Assets', scheme_type: 'subsidy', description: 'Guaranteed rural work and community assets including water, soil and farm-support works.', eligibility: 'Adult rural household members who register and apply for work.', application_deadline: null, link: 'https://nrega.nic.in/', created_at: now },
    { id: 'scheme-aif', scheme_name: 'Agriculture Infrastructure Fund (AIF)', scheme_type: 'loan', description: 'Medium-to-long-term financing for post-harvest infrastructure and community farm assets.', eligibility: 'Farmers, FPOs, cooperatives, startups and agri-enterpreneurs under AIF rules.', application_deadline: null, link: 'https://agriinfra.dac.gov.in/', created_at: now },
    { id: 'scheme-pashudhan', scheme_name: 'National Livestock Mission', scheme_type: 'subsidy', description: 'Support for livestock entrepreneurship, breed development, feed and fodder systems.', eligibility: 'Eligible farmers, entrepreneurs and livestock organizations under state guidelines.', application_deadline: null, link: 'https://dahd.gov.in/nlm', created_at: now },
  ];
}

export async function getGovernmentSchemes(): Promise<GovernmentScheme[]> {
  if (localStorage.getItem('smartfarm_demo_mode') === 'true' || !isSupabaseConfigured) {
    return getBuiltinSchemes();
  }
  try {
    const rows = shouldUseFastApi()
      ? await fastApiGetGovernmentSchemes()
      : await supabaseDb.getRowsWithOrder<GovernmentScheme>('government_schemes', 'scheme_name', true);
    return rows.length > 0 ? rows : getBuiltinSchemes();
  } catch (error) {
    console.warn('Using built-in government schemes fallback:', error);
    return getBuiltinSchemes();
  }
}

export async function getCropEncyclopedia(): Promise<CropEncyclopedia[]> {
  if (shouldUseFastApi()) {
    return fastApiGetCropEncyclopedia();
  }
  if (!isSupabaseConfigured) {
    return [];
  }
  try {
    return await supabaseDb.getRowsWithOrder<CropEncyclopedia>('crop_encyclopedia', 'name', true);
  } catch (error) {
    console.warn('Crop encyclopedia query failed:', error);
    return [];
  }
}

export async function getFarmMapping(userId: string) {
  if (isDemoOwner(userId)) {
    try {
      const raw = localStorage.getItem(DEMO_MAPPING_KEY);
      if (!raw) {
        const seed: FarmMapping[] = [];
        const pattern = ['Wheat', 'Wheat', 'Corn', 'Fallow', 'Vegetables', 'Vegetables'];
        for (let row = 0; row < 6; row++) {
          for (let col = 0; col < 6; col++) {
            const now = new Date().toISOString();
            seed.push({
              id: `demo-map-${row}-${col}`,
              owner_id: userId,
              grid_position: `${row}-${col}`,
              crop_assigned: row === 5 && col > 3 ? 'Fallow' : pattern[(row + col) % pattern.length],
              crop_color: null,
              created_at: now,
              updated_at: now,
            });
          }
        }
        localStorage.setItem(DEMO_MAPPING_KEY, JSON.stringify(seed));
        return seed;
      }
      const stored = JSON.parse(raw);
      if (Array.isArray(stored)) {
        return stored.filter((row) => row.owner_id === userId) as FarmMapping[];
      }
    } catch {
      return [];
    }
  }
  if (shouldUseFastApi()) return fastApiGetCollection<FarmMapping>('/api/table/farm_mapping', userId);
  return supabaseDb.getRows<FarmMapping>('farm_mapping', userId, 'owner_id');
}

export async function upsertFarmMapping(mapping: Omit<FarmMapping, 'id' | 'created_at' | 'updated_at'>) {
  if (isDemoOwner(mapping.owner_id)) {
    const now = new Date().toISOString();
    const existing = await getFarmMapping(mapping.owner_id);
    const index = existing.findIndex((row) => row.grid_position === mapping.grid_position);
    const record: FarmMapping = index >= 0
      ? { ...existing[index], ...mapping, updated_at: now }
      : {
          ...mapping,
          id: `demo-map-${mapping.grid_position}-${Date.now()}`,
          created_at: now,
          updated_at: now,
        };
    const updated = index >= 0
      ? existing.map((row) => (row.grid_position === mapping.grid_position ? record : row))
      : [...existing, record];
    localStorage.setItem(DEMO_MAPPING_KEY, JSON.stringify(updated));
    await runAutomationSafe(() =>
      createFarmLog({
        owner_id: mapping.owner_id,
        log_date: now.split('T')[0],
        activity_type: 'Field Mapping',
        description: `Assigned ${mapping.crop_assigned || 'Fallow'} to field plot ${mapping.grid_position}.`,
        cost: 0,
      })
    );
    return record;
  }

  if (shouldUseFastApi()) {
    return fastApiCreate<FarmMapping>('/api/table/farm_mapping/upsert', {
      ...mapping,
      __conflict__: 'owner_id,grid_position',
    });
  }

  const { data, error } = await supabase
    .from('farm_mapping')
    .upsert(mapping as any, { onConflict: 'owner_id,grid_position' })
    .select()
    .maybeSingle();
  if (error) throw error;

  await runAutomationSafe(() =>
    createFarmLog({
      owner_id: mapping.owner_id,
      log_date: new Date().toISOString().split('T')[0],
      activity_type: 'Field Mapping',
      description: `Assigned ${mapping.crop_assigned || 'Fallow'} to field plot ${mapping.grid_position}.`,
      cost: 0,
    })
  );

  return data as FarmMapping;
}

export async function batchUpsertFarmMapping(
  mappings: Array<Omit<FarmMapping, 'id' | 'created_at' | 'updated_at'>>
) {
  if (!mappings.length) return [];
  const ownerId = mappings[0].owner_id;
  if (isDemoOwner(ownerId) || shouldUseFastApi()) {
    const results: FarmMapping[] = [];
    for (const m of mappings) {
      results.push(await upsertFarmMapping(m));
    }
    return results;
  }
  const { data, error } = await supabase
    .from('farm_mapping')
    .upsert(mappings as any, { onConflict: 'owner_id,grid_position' })
    .select();
  if (error) throw error;
  return (data || []) as FarmMapping[];
}

export async function getDashboardStats(userId: string, farmType: 'rural' | 'urban'): Promise<DashboardStats> {
  if (shouldUseFastApi() && !isDemoOwner(userId)) {
    return fastApiGetDashboardStats(userId, farmType);
  }

  const [crops, financialRecords, orders, irrigation] = await Promise.all([
    getCrops(userId),
    getFinancialRecords(userId),
    getOrders(userId),
    farmType === 'urban' ? getIrrigationSchedules(userId) : Promise.resolve([]),
  ]);

  const totalRevenue = financialRecords
    .filter((record) => record.record_type === 'income')
    .reduce((sum, record) => sum + Number(record.amount), 0);
  const totalExpenses = financialRecords
    .filter((record) => record.record_type === 'expense')
    .reduce((sum, record) => sum + Number(record.amount), 0);
  const pendingOrders = orders.filter((order) => order.status === 'pending').length;

  if (farmType === 'rural') {
    return {
      total_crop_area: crops.length * 2.5,
      active_crops: crops.length,
      total_revenue: totalRevenue,
      total_expenses: totalExpenses,
      water_usage: 0,
      pending_orders: pendingOrders,
    };
  }

  return {
    active_crops: 0,
    active_plants: crops.length,
    water_usage: irrigation.reduce((sum, item) => sum + Number(item.daily_water_usage), 0),
    total_revenue: totalRevenue,
    total_expenses: totalExpenses,
    pending_orders: pendingOrders,
  };
}
