import axios from 'axios';
import { isFastApiConfigured } from '@/db/fastapi';

export type FastApiDiagnosis = {
  disease: string;
  confidence: number;
  treatment: string;
  prevention?: string;
  severity?: string;
  fertilizer?: string;
  recovery_advice?: string;
};

type DiagnosePlantPayload = {
  image_url: string;
  plant_name?: string | null;
  symptoms?: string[] | null;
};

const rawFastApiUrl = import.meta.env.VITE_FASTAPI_URL?.trim();
const fastApiBaseUrl = rawFastApiUrl ? rawFastApiUrl.replace(/\/$/, '') : '';

export { isFastApiConfigured };

export async function diagnosePlantWithFastApi(
  payload: DiagnosePlantPayload,
): Promise<FastApiDiagnosis | null> {
  if (!isFastApiConfigured || !fastApiBaseUrl) {
    return null;
  }

  try {
    const response = await axios.post<FastApiDiagnosis>(
      `${fastApiBaseUrl}/api/diagnose`,
      payload,
      { timeout: 5000 }
    );

    return response.data;
  } catch (error) {
    console.warn('FastAPI diagnosis request failed, falling back to the existing flow.', error);
    return null;
  }
}
