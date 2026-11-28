import { Platform } from 'react-native';
import type { components } from './schema';
import { ApiError } from './errors';
export { ApiError } from './errors';

export type Schema = components['schemas'];
export type SessionView = Schema['SessionView'];
export type Credentials = Schema['SessionCreated'];
export type Profile = Schema['Profile'];
export type Plan = Schema['PlanView'];
export type EventKind = Schema['EventRequest']['kind'];
export type RequestBody =
  | Schema['IntakeRequest']
  | Schema['DecisionRequest']
  | Schema['EventRequest']
  | Schema['ReviewRequest']
  | Schema['PreferencesRequest']
  | Schema['CheckinRequest']
  | Schema['RecordEditRequest']
  | Schema['AdjustmentRequest']
  | Schema['ChatRequest']
  | Schema['VisitRequest']
  | Schema['WeeklyRequest']
  | Schema['AssessmentRequest']
  | Schema['GoalRequest']
  | Schema['GoalResumeRequest']
  | Schema['GoalCompletionRequest']
  | Schema['GoalExperienceRequest']
  | Schema['GoalCalendarRequest']
  | Schema['GoalDepartureRequest']
  | Schema['EarthRequest']
  | Schema['SupportReturnRequest'];

export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000');

export async function api<T>(path: string, token?: string, body?: RequestBody): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const response = await fetch(`${API_URL}${path}`, {
      method: body || path === '/api/sessions' ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const data = await response.json();
    if (!response.ok) {
      throw new ApiError(
        response.status,
        data.error?.code ?? 'REQUEST_ERROR',
        data.error?.message ?? '입력 내용을 확인하고 다시 시도해 주세요.',
      );
    }
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      0,
      'CONNECTION_ERROR',
      '서버 연결을 확인해 주세요. 같은 요청으로 다시 시도할 수 있어요.',
    );
  } finally {
    clearTimeout(timer);
  }
}
