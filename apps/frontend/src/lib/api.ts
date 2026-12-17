import { AuthTokens } from '@/types/auth';

const STORAGE_KEY_TOKENS = 'smartai_auth_tokens';
const STORAGE_KEY_INSTITUTION = 'smartai_active_institution_id';

export class ApiError extends Error {
  constructor(
    public message: string,
    public status: number,
    public code?: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Global hook to notify auth context when tokens expire or are revoked
let onAuthExpiredCallback: (() => void) | null = null;

export function registerAuthExpiredHandler(handler: () => void): void {
  onAuthExpiredCallback = handler;
}

export function getStoredTokens(): AuthTokens | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TOKENS);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens: AuthTokens | null): void {
  if (tokens) {
    localStorage.setItem(STORAGE_KEY_TOKENS, JSON.stringify(tokens));
  } else {
    localStorage.removeItem(STORAGE_KEY_TOKENS);
  }
}

export function getStoredInstitutionId(): string | null {
  return localStorage.getItem(STORAGE_KEY_INSTITUTION);
}

export function setStoredInstitutionId(id: string | null): void {
  if (id) {
    localStorage.setItem(STORAGE_KEY_INSTITUTION, id);
  } else {
    localStorage.removeItem(STORAGE_KEY_INSTITUTION);
  }
}

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
// Normalize base URL so it points to /v1
const API_BASE_URL = RAW_API_URL.endsWith('/v1')
  ? RAW_API_URL
  : `${RAW_API_URL.replace(/\/+$/, '')}/v1`;

let isRefreshing = false;
let refreshSubscribers: Array<(newToken: string) => void> = [];

function onTokenRefreshed(newToken: string) {
  refreshSubscribers.forEach((cb) => cb(newToken));
  refreshSubscribers = [];
}

function addRefreshSubscriber(cb: (newToken: string) => void) {
  refreshSubscribers.push(cb);
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  pagination?: PaginationMeta;
  message?: string;
}

export interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
  institutionId?: string;
}

/**
 * Universal API Request Handler (unwraps `data` field when present)
 */
export async function apiRequest<T = unknown>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const raw = await apiRequestEnvelope<T>(endpoint, options);
  return (raw as { data?: T })?.data !== undefined ? (raw as { data: T }).data : (raw as unknown as T);
}

/**
 * Raw API Request Handler preserving `{ success, data, pagination, message }` envelope
 */
export async function apiRequestEnvelope<T = unknown>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiEnvelope<T>> {
  const { skipAuth = false, institutionId, headers = {}, ...fetchOptions } = options;

  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const requestHeaders = new Headers(headers);

  if (!requestHeaders.has('Content-Type') && !(fetchOptions.body instanceof FormData)) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  // Inject Institution Context Header
  const activeInstId = institutionId || getStoredInstitutionId();
  if (activeInstId && !requestHeaders.has('x-institution-id')) {
    requestHeaders.set('x-institution-id', activeInstId);
  }

  // Inject Bearer Authorization
  if (!skipAuth) {
    const tokens = getStoredTokens();
    if (tokens?.accessToken && !requestHeaders.has('Authorization')) {
      requestHeaders.set('Authorization', `Bearer ${tokens.accessToken}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      headers: requestHeaders,
    });
  } catch (err: unknown) {
    throw new ApiError(
      err instanceof Error ? err.message : 'Network request failed. Ensure backend is running.',
      0
    );
  }

  // Handle Token Expiry & Automatic Refresh Rotation (401 Unauthorized)
  if (response.status === 401 && !skipAuth && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
    const tokens = getStoredTokens();
    if (!tokens?.refreshToken) {
      setStoredTokens(null);
      onAuthExpiredCallback?.();
      throw new ApiError('Session expired. Please log in again.', 401);
    }

    if (!isRefreshing) {
      isRefreshing = true;
      try {
        const refreshResponse = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: tokens.refreshToken }),
        });

        const refreshData = await refreshResponse.json();

        if (!refreshResponse.ok || !refreshData.success) {
          throw new Error('Refresh token invalid or revoked');
        }

        const newTokens: AuthTokens = {
          accessToken: refreshData.data.accessToken,
          refreshToken: refreshData.data.refreshToken,
          tokenType: 'Bearer',
          expiresIn: refreshData.data.expiresIn,
        };

        setStoredTokens(newTokens);
        isRefreshing = false;
        onTokenRefreshed(newTokens.accessToken);
      } catch {
        isRefreshing = false;
        setStoredTokens(null);
        onAuthExpiredCallback?.();
        throw new ApiError('Session revoked. Please log in again.', 401);
      }
    }

    // Wait for the active refresh to resolve, then retry request
    const retryAccessToken = await new Promise<string>((resolve) => {
      addRefreshSubscriber((token) => resolve(token));
    });

    requestHeaders.set('Authorization', `Bearer ${retryAccessToken}`);
    const retryResponse = await fetch(url, {
      ...fetchOptions,
      headers: requestHeaders,
    });

    return handleResponse<ApiEnvelope<T>>(retryResponse);
  }

  return handleResponse<ApiEnvelope<T>>(response);
}

async function handleResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type');
  const isJson = contentType && contentType.includes('application/json');

  let data: unknown;
  if (isJson) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const errorBody = data as { message?: string; code?: string; details?: unknown } | null;
    throw new ApiError(
      errorBody?.message || response.statusText || 'Request failed',
      response.status,
      errorBody?.code,
      errorBody?.details
    );
  }

  return data as T;
}
