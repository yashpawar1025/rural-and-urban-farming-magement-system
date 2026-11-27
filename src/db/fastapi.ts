import axios from 'axios';
import { isSupabaseConfigured } from './supabase';
import type {
  Alert,
  CropEncyclopedia,
  DashboardStats,
  Diagnosis,
  FarmType,
  GovernmentScheme,
  Profile,
} from '@/types/types';

const rawFastApiUrl = import.meta.env.VITE_FASTAPI_URL?.trim();
const parsedBaseUrl = rawFastApiUrl ? rawFastApiUrl.replace(/\/$/, '') : '';

const isLocalhostUrl = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(parsedBaseUrl);
const isBrowserOnLocalhost =
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1'].includes(window.location.hostname);

// Prevent live deployments from attempting to reach a visitor's localhost:8000.
const baseUrl = isLocalhostUrl && !isBrowserOnLocalhost ? '' : parsedBaseUrl;

export const isFastApiConfigured = Boolean(baseUrl);
export const isFastApiPrimary =
  isFastApiConfigured &&
  (import.meta.env.VITE_BACKEND_MODE === 'fastapi' || !isSupabaseConfigured);

const api = axios.create({
  baseURL: baseUrl,
  timeout: 15000,
});

async function request<T>(
  method: 'get' | 'post' | 'patch' | 'put' | 'delete',
  path: string,
  body?: unknown
) {
  const response = await api.request<T>({ method, url: path, data: body });
  return response.data;
}

export type FastApiUserContext = {
  userId: string;
  farmType?: FarmType;
};

export async function fastApiHealth(): Promise<{ status: string } | null> {
  if (!isFastApiConfigured) return null;

  try {
    return await request('get', '/api/health');
  } catch {
    return null;
  }
}

export async function fastApiGetProfile(userId: string): Promise<Profile | null> {
  if (!isFastApiConfigured) return null;
  return request<Profile | null>('get', `/api/profile/${encodeURIComponent(userId)}`);
}

export async function fastApiUpdateProfile(userId: string, updates: Partial<Profile>): Promise<Profile> {
  return request('put', `/api/profile/${encodeURIComponent(userId)}`, updates);
}

export async function fastApiGetCollection<T>(
  path: string,
  userId: string,
  ownerKey = 'owner_id'
): Promise<T[]> {
  if (!userId) return request<T[]>('get', path);
  return request<T[]>('get', `${path}?${ownerKey}=${encodeURIComponent(userId)}`);
}

export async function fastApiCreate<T>(path: string, payload: unknown): Promise<T> {
  return request<T>('post', path, payload);
}

export async function fastApiUpdate<T>(path: string, payload: unknown): Promise<T> {
  return request<T>('patch', path, payload);
}

export async function fastApiDelete(path: string): Promise<void> {
  await request('delete', path);
}

export async function fastApiGetDashboardStats(
  userId: string,
  farmType: 'rural' | 'urban'
): Promise<DashboardStats> {
  return request<DashboardStats>(
    'get',
    `/api/dashboard-stats/${encodeURIComponent(userId)}/${farmType}`
  );
}

export async function fastApiGetDiagnoses(userId: string): Promise<Diagnosis[]> {
  return request<Diagnosis[]>('get', `/api/diagnoses?user_id=${encodeURIComponent(userId)}`);
}

export async function fastApiCreateDiagnosis(
  diagnosis: Omit<Diagnosis, 'id' | 'created_at'>
): Promise<Diagnosis> {
  return request<Diagnosis>('post', '/api/diagnoses', diagnosis);
}

export async function fastApiGetAlerts(userId: string): Promise<Alert[]> {
  return request<Alert[]>(
    'get',
    `/api/table/alerts?user_id=${encodeURIComponent(userId)}&order_by=created_at&ascending=false`
  );
}

export async function fastApiMarkAlertAsRead(alertId: string): Promise<void> {
  await request('patch', `/api/table/alerts/${encodeURIComponent(alertId)}`, { is_read: true });
}

export async function fastApiGetUnreadAlertCount(userId: string): Promise<number> {
  const data = await request<{ count: number }>(
    'get',
    `/api/alerts/unread-count/${encodeURIComponent(userId)}`
  );
  return data.count;
}

export async function fastApiGetGovernmentSchemes(): Promise<GovernmentScheme[]> {
  return request<GovernmentScheme[]>('get', '/api/government-schemes');
}

export async function fastApiGetCropEncyclopedia(): Promise<CropEncyclopedia[]> {
  return request<CropEncyclopedia[]>('get', '/api/crop-encyclopedia');
}
