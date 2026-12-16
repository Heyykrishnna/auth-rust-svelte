export class ApiError extends Error {
  public code?: string;

  constructor(
    public status: number,
    message: string,
    public body?: unknown
  ) {
    super(message);
    this.name = 'ApiError';

    if (typeof body === 'object' && body !== null && 'error' in body) {
      const err = (body as { error: unknown }).error;
      if (typeof err === 'object' && err !== null && 'code' in err) {
        this.code = String((err as { code: unknown }).code);
      }
    }
  }
}

export interface RequestOptions {
  body?: unknown;
  token?: string;
  headers?: Record<string, string>;
  customFetch?: typeof fetch;
}

export function resolveApiInternalUrl(): string {
  if (typeof process === 'undefined') return 'http://127.0.0.1:8080';
  return (
    process.env.API_INTERNAL_URL ||
    process.env.PUBLIC_API_BASE_URL ||
    'http://127.0.0.1:8080'
  ).replace(/\/+$/, '');
}

function resolveBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return (process.env.NEXT_PUBLIC_API_BASE_URL || '').replace(/\/+$/, '');
  }

  return resolveApiInternalUrl();
}

function getCsrfTokenFromCookie(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  if (!headers['x-csrf-token']) {
    const csrfToken = getCsrfTokenFromCookie();
    if (csrfToken) {
      headers['x-csrf-token'] = csrfToken;
    }
  }

  const baseUrl = resolveBaseUrl();
  const url =
    path.startsWith('http://') || path.startsWith('https://') ? path : `${baseUrl}${path}`;
  const fetchImpl = options.customFetch ?? fetch;

  const response = await fetchImpl(url, {
    method,
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });

  if (!response.ok) {
    const rawBody = (await response.text()).trim();
    const isHtml = response.headers.get('content-type')?.split(';', 1)[0].trim() === 'text/html';
    let errorBody: unknown;
    if (rawBody && !isHtml) {
      try {
        errorBody = JSON.parse(rawBody);
      } catch {
        errorBody = rawBody;
      }
    }

    let message = `HTTP ${response.status} ${response.statusText}`;
    if (typeof errorBody === 'object' && errorBody !== null) {
      const record = errorBody as Record<string, unknown>;
      if (
        typeof record.error === 'object' &&
        record.error !== null &&
        'message' in (record.error as Record<string, unknown>)
      ) {
        message = String((record.error as Record<string, unknown>).message);
      } else if (typeof record.error === 'string') {
        message = record.error;
      } else if (typeof record.message === 'string') {
        message = record.message;
      }
    } else if (typeof errorBody === 'string' && errorBody.trim().length > 0) {
      message = errorBody;
    }

    throw new ApiError(response.status, message, errorBody);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('POST', path, { body, ...options }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('PUT', path, { body, ...options }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('PATCH', path, { body, ...options }),
  delete: <T>(path: string, options?: RequestOptions) => request<T>('DELETE', path, options)
};
