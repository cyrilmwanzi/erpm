import type {
  ScaceApiErrorPayload,
  ScaceBranchInfo,
  ScaceCheckInInput,
  ScaceCheckInSession,
  ScaceDeviceContext,
  ScaceDeviceInfo,
  ScaceMpesaSimulatorOutcome,
  ScaceMpesaTransaction,
  ScaceOperatorInfo,
} from '@/src/types/pos';

export const DEFAULT_SCACE_API_URL =
  import.meta.env.VITE_SCACE_API_URL?.trim().replace(/\/+$/, '') || 'https://api.scace.io';

export const BROWSER_STORAGE_KEYS = {
  apiBaseUrl: 'scace_pos_api_base_url',
  deviceCredential: 'scace_pos_device_credential',
  browserHardwareId: 'scace_pos_browser_hw_id',
  boundLocationId: 'scace_pos_bound_location_id',
  checkInToken: 'scace_pos_checkin_token',
  connectionMode: 'scace_pos_connection_mode',
} as const;

export class ScaceApiError extends Error implements ScaceApiErrorPayload {
  statusCode: number;
  code: string;
  requestId?: string | null;
  issues?: unknown;

  constructor(payload: ScaceApiErrorPayload) {
    super(payload.message);
    this.name = 'ScaceApiError';
    this.statusCode = payload.statusCode;
    this.code = payload.code;
    this.requestId = payload.requestId ?? null;
    this.issues = payload.issues;
  }
}

export function isScaceApiError(err: unknown): err is ScaceApiError {
  return (
    err instanceof ScaceApiError ||
    (typeof err === 'object' &&
      err !== null &&
      'statusCode' in err &&
      'code' in err &&
      'message' in err)
  );
}

export function normalizeScaceError(err: unknown): ScaceApiError {
  if (err instanceof ScaceApiError) {
    return err;
  }
  if (isScaceApiError(err)) {
    const raw = err as ScaceApiErrorPayload;
    return new ScaceApiError({
      statusCode: Number(raw.statusCode ?? 0),
      code: String(raw.code ?? 'API_ERROR'),
      message: String(raw.message ?? 'Unexpected Scace API error.'),
      requestId: raw.requestId ?? null,
      issues: raw.issues,
    });
  }
  return new ScaceApiError({
    statusCode: 0,
    code: 'NETWORK_ERROR',
    message: err instanceof Error ? err.message : 'Unable to reach Scace API.',
  });
}

export interface ScaceSafeResult<T> {
  ok: boolean;
  data?: T;
  error?: ScaceApiError;
}

export interface ScaceClientOptions {
  baseUrl: string;
  timeoutMs?: number;
  onError?: (error: ScaceApiError) => void;
}

function buildQuery(params?: Record<string, string | number | boolean | null | undefined>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value));
    }
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

export function createScaceClient(options: ScaceClientOptions) {
  let baseUrl = (options.baseUrl || DEFAULT_SCACE_API_URL).trim().replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? 30_000;
  let deviceCredential: string | undefined;
  let checkInToken: string | undefined;
  let boundLocationId: string | undefined;

  const setBaseUrl = (nextUrl: string) => {
    const normalized = nextUrl.trim().replace(/\/+$/, '');
    if (normalized) {
      baseUrl = normalized;
    }
  };

  const getBaseUrl = () => baseUrl;

  const setDeviceCredential = (credential?: string, nextCheckInToken?: string) => {
    deviceCredential = credential?.trim() || undefined;
    if (nextCheckInToken !== undefined) {
      checkInToken = nextCheckInToken?.trim() || undefined;
    }
  };

  const setDeviceCheckInToken = (token?: string) => {
    checkInToken = token?.trim() || undefined;
  };

  const setBoundLocationId = (locationId?: string) => {
    boundLocationId = locationId?.trim() || undefined;
  };

  const getAuthHeaders = (requireDeviceAuth: boolean): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (!requireDeviceAuth) {
      return headers;
    }
    if (!deviceCredential) {
      const missingErr = new ScaceApiError({
        statusCode: 401,
        code: 'DEVICE_NOT_INITIALIZED',
        message: 'Terminal is not paired. Initialize with a setup token or setup code first.',
      });
      options.onError?.(missingErr);
      throw missingErr;
    }
    headers['Authorization'] = `Bearer ${deviceCredential}`;
    if (checkInToken) {
      headers['X-Device-Checkin-Token'] = checkInToken;
    }
    if (boundLocationId) {
      headers['X-Location-Id'] = boundLocationId;
    }
    return headers;
  };

  const request = async <T>(
    method: string,
    path: string,
    opts?: {
      body?: unknown;
      requireDeviceAuth?: boolean;
      responseType?: 'json' | 'text' | 'bytes';
    },
  ): Promise<T> => {
    const requireDeviceAuth = opts?.requireDeviceAuth ?? true;
    const responseType = opts?.responseType ?? 'json';
    const headers: Record<string, string> = {
      ...getAuthHeaders(requireDeviceAuth),
    };

    if (opts?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        const requestId = response.headers.get('x-request-id');
        let rawJson: Record<string, unknown> = {};
        try {
          rawJson = (await response.json()) as Record<string, unknown>;
        } catch {
          rawJson = {};
        }

        const err = new ScaceApiError({
          statusCode: response.status,
          code:
            (typeof rawJson.code === 'string' && rawJson.code) ||
            (response.status === 401
              ? 'UNAUTHORIZED'
              : response.status === 403
                ? 'FORBIDDEN'
                : response.status === 409
                  ? 'CONFLICT'
                  : 'HTTP_ERROR'),
          message:
            (typeof rawJson.message === 'string' && rawJson.message) ||
            `Scace API returned HTTP ${response.status}`,
          requestId,
          issues: rawJson.issues,
        });
        options.onError?.(err);
        throw err;
      }

      if (responseType === 'text') {
        return (await response.text()) as T;
      }
      if (responseType === 'bytes') {
        const buf = await response.arrayBuffer();
        return new Uint8Array(buf) as T;
      }
      if (response.status === 204) {
        return undefined as T;
      }
      return (await response.json()) as T;
    } catch (rawErr) {
      if (rawErr instanceof ScaceApiError) {
        throw rawErr;
      }
      const isAbort = rawErr instanceof DOMException && rawErr.name === 'AbortError';
      const networkErr = new ScaceApiError({
        statusCode: 0,
        code: 'NETWORK_ERROR',
        message: isAbort
          ? `Scace API request timed out after ${Math.round(timeoutMs / 1000)}s.`
          : rawErr instanceof Error
            ? `Scace API request failed: ${rawErr.message}`
            : 'Unable to connect to Scace API.',
      });
      options.onError?.(networkErr);
      throw networkErr;
    } finally {
      clearTimeout(timer);
    }
  };

  const safe = async <T>(promise: Promise<T>): Promise<ScaceSafeResult<T>> => {
    try {
      const data = await promise;
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: normalizeScaceError(err) };
    }
  };

  return {
    setBaseUrl,
    getBaseUrl,
    setDeviceCredential,
    setDeviceCheckInToken,
    setBoundLocationId,
    safe,

    health: {
      check: () => request<{ status?: string; ok?: boolean }>('GET', '/api/v1/health', { requireDeviceAuth: false }),
    },

    devices: {
      initialize: (body: {
        setupToken?: string;
        setupCode?: string;
        deviceIdentifier: string;
        name?: string;
        osVersion?: string;
        appVersion?: string;
        metadata?: Record<string, unknown>;
      }) =>
        request<{
          device: ScaceDeviceInfo;
          credential: string;
          credentialPrefix?: string;
          branch: ScaceBranchInfo;
          workCenter?: { id: string; name?: string } | null;
          requireUserCheckIn: boolean;
          warning?: string;
        }>('POST', '/api/v1/devices/initialize', {
          body,
          requireDeviceAuth: false,
        }),

      getCurrentContext: () =>
        request<ScaceDeviceContext>('GET', '/api/v1/devices/current'),

      checkIn: (body: ScaceCheckInInput) =>
        request<{
          checkInSession: ScaceCheckInSession;
          checkInToken: string;
          expiresAt: string;
          device: ScaceDeviceInfo;
          branch: ScaceBranchInfo;
          workCenter?: { id: string; name?: string } | null;
          operator: ScaceOperatorInfo;
        }>('POST', '/api/v1/devices/check-in', { body }),

      checkOut: (body?: { reason?: string }) =>
        request<Record<string, unknown>>('POST', '/api/v1/devices/check-out', {
          body: { reason: body?.reason ?? 'END_OF_SHIFT' },
        }),
    },

    locations: {
      getLocation: (locationId: string) =>
        request<ScaceBranchInfo>('GET', `/api/v1/locations/${encodeURIComponent(locationId)}`),
    },

    items: {
      listItems: (query?: {
        status?: string;
        includeTemplates?: boolean;
        type?: string;
        parentItemId?: string;
        tag?: string;
        search?: string;
        limit?: number;
        cursor?: string;
      }) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/items${buildQuery({
            status: query?.status ?? 'ACTIVE',
            includeTemplates: query?.includeTemplates ?? false,
            type: query?.type,
            parentItemId: query?.parentItemId,
            tag: query?.tag,
            search: query?.search,
            limit: query?.limit ?? 50,
            cursor: query?.cursor,
          })}`,
        ),

      getItem: (itemId: string) =>
        request<Record<string, unknown>>('GET', `/api/v1/items/${encodeURIComponent(itemId)}`),
    },

    variants: {
      listOptions: (query?: Record<string, string | number | undefined>) =>
        request<Record<string, unknown>>('GET', `/api/v1/variants/options${buildQuery(query)}`),
      listTemplates: (query?: Record<string, string | number | undefined>) =>
        request<Record<string, unknown>>('GET', `/api/v1/variants/templates${buildQuery(query)}`),
      getTemplate: (templateId: string) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/variants/templates/${encodeURIComponent(templateId)}`,
        ),
      resolveByAttributes: (
        templateId: string,
        body: { attributes: Array<{ optionCode: string; valueCode: string }> },
      ) =>
        request<Record<string, unknown>>(
          'POST',
          `/api/v1/variants/templates/${encodeURIComponent(templateId)}/resolve`,
          { body },
        ),
      getVariant: (variantId: string) =>
        request<Record<string, unknown>>('GET', `/api/v1/variants/${encodeURIComponent(variantId)}`),
    },

    addons: {
      listGroups: (query?: Record<string, string | number | undefined>) =>
        request<Record<string, unknown>>('GET', `/api/v1/addons/groups${buildQuery(query)}`),
      getItemAddons: (itemId: string, query?: Record<string, string | number | undefined>) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/addons/items/${encodeURIComponent(itemId)}${buildQuery(query)}`,
        ),
    },

    inventory: {
      listBalances: (query: {
        locationId: string;
        itemId?: string;
        belowReorderPoint?: boolean;
        search?: string;
        limit?: number;
        cursor?: string;
      }) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/inventory/balances${buildQuery({
            locationId: query.locationId,
            itemId: query.itemId,
            belowReorderPoint: query.belowReorderPoint,
            search: query.search,
            limit: query.limit ?? 100,
            cursor: query.cursor,
          })}`,
        ),
    },

    pricing: {
      calculateQuote: (body: Record<string, unknown>) =>
        request<Record<string, unknown>>('POST', '/api/v1/pricing/quote', { body }),
      simulateQuote: (body: Record<string, unknown>) =>
        request<Record<string, unknown>>('POST', '/api/v1/pricing/simulate', { body }),
      getItemPricingOptions: (itemId: string) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/pricing/items/${encodeURIComponent(itemId)}/options`,
        ),
      listPriceBooks: (query?: Record<string, string | boolean | undefined>) =>
        request<Record<string, unknown>>('GET', `/api/v1/pricing/price-books${buildQuery(query)}`),
      listDiscountRules: (query?: Record<string, string | boolean | undefined>) =>
        request<Record<string, unknown>>('GET', `/api/v1/pricing/discounts${buildQuery(query)}`),
    },

    customers: {
      listCustomers: (query?: {
        search?: string;
        status?: string;
        type?: string;
        customerSegment?: string;
        limit?: number;
        cursor?: string;
      }) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/customers${buildQuery({
            status: query?.status ?? 'ACTIVE',
            search: query?.search,
            type: query?.type,
            customerSegment: query?.customerSegment,
            limit: query?.limit ?? 50,
            cursor: query?.cursor,
          })}`,
        ),
      getCustomer: (customerId: string) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/customers/${encodeURIComponent(customerId)}`,
        ),
      createCustomer: (body: Record<string, unknown>) =>
        request<Record<string, unknown>>('POST', '/api/v1/customers', { body }),
      updateCustomer: (customerId: string, body: Record<string, unknown>) =>
        request<Record<string, unknown>>(
          'PATCH',
          `/api/v1/customers/${encodeURIComponent(customerId)}`,
          { body },
        ),
    },

    orders: {
      posCheckout: (body: Record<string, unknown>) =>
        request<Record<string, unknown>>('POST', '/api/v1/orders/pos/checkout', { body }),
      listOrders: (query?: {
        channel?: string;
        status?: string;
        locationId?: string;
        customerId?: string;
        search?: string;
        limit?: number;
        cursor?: string;
      }) =>
        request<Record<string, unknown>>('GET', `/api/v1/orders${buildQuery(query)}`),
      getOrder: (orderId: string) =>
        request<Record<string, unknown>>('GET', `/api/v1/orders/${encodeURIComponent(orderId)}`),
      initiateOrderMpesaStkPush: (orderId: string, body?: Record<string, unknown>) =>
        request<Record<string, unknown>>(
          'POST',
          `/api/v1/orders/${encodeURIComponent(orderId)}/payments/mpesa/stk-push`,
          { body: body ?? {} },
        ),
      cancelOrder: (orderId: string, body?: { reason?: string }) =>
        request<Record<string, unknown>>(
          'POST',
          `/api/v1/orders/${encodeURIComponent(orderId)}/cancel`,
          { body: body ?? { reason: 'POS_OPERATOR_CANCELLED' } },
        ),
    },

    mpesa: {
      getTransaction: (transactionId: string) =>
        request<ScaceMpesaTransaction>(
          'GET',
          `/api/v1/payments/mpesa/transactions/${encodeURIComponent(transactionId)}`,
        ),
      listTransactions: (query?: Record<string, string | number | undefined>) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/payments/mpesa/transactions${buildQuery(query)}`,
        ),
      queryStatus: (transactionId: string) =>
        request<ScaceMpesaTransaction>(
          'POST',
          `/api/v1/payments/mpesa/transactions/${encodeURIComponent(transactionId)}/query-status`,
          { body: {} },
        ),
      simulateStkCallback: (body: {
        transactionId: string;
        outcome: ScaceMpesaSimulatorOutcome;
      }) =>
        request<Record<string, unknown>>(
          'POST',
          '/api/v1/payments/mpesa/simulator/stk-callback',
          { body },
        ),
    },

    receipts: {
      listReceipts: (query?: {
        orderId?: string;
        customerId?: string;
        search?: string;
        limit?: number;
        cursor?: string;
      }) =>
        request<Record<string, unknown>>('GET', `/api/v1/receipts${buildQuery(query)}`),
      getReceipt: (receiptId: string) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/receipts/${encodeURIComponent(receiptId)}`,
        ),
      getReceiptHtml: (receiptId: string) =>
        request<string>('GET', `/api/v1/receipts/${encodeURIComponent(receiptId)}/html`, {
          responseType: 'text',
        }),
      getReceiptPdf: (receiptId: string) =>
        request<Uint8Array>('GET', `/api/v1/receipts/${encodeURIComponent(receiptId)}/pdf`, {
          responseType: 'bytes',
        }),
    },

    workShifts: {
      getMyShiftWorkspace: (query?: { deviceId?: string; locationId?: string }) =>
        request<Record<string, unknown>>(
          'GET',
          `/api/v1/work-shifts/my-workspace${buildQuery(query)}`,
        ),
      clockIn: (body: Record<string, unknown>) =>
        request<Record<string, unknown>>('POST', '/api/v1/work-shifts/attendance/clock-in', {
          body,
        }),
      toggleBreak: (attendanceId: string, body: { action: 'START' | 'END'; notes?: string }) =>
        request<Record<string, unknown>>(
          'POST',
          `/api/v1/work-shifts/attendance/${encodeURIComponent(attendanceId)}/break`,
          { body },
        ),
      clockOut: (
        attendanceId: string,
        body?: { handoverNotes?: string; handoverChecklist?: Array<{ label: string; completed: boolean }> },
      ) =>
        request<Record<string, unknown>>(
          'POST',
          `/api/v1/work-shifts/attendance/${encodeURIComponent(attendanceId)}/clock-out`,
          { body: body ?? {} },
        ),
    },

    reports: {
      getSalesMpesaReport: (query?: {
        from?: string;
        to?: string;
        locationId?: string;
        channel?: string;
      }) =>
        request<Record<string, unknown>>('GET', `/api/v1/reports/sales-mpesa${buildQuery(query)}`),
    },
  };
}

let sessionExpiredListener: ((err: ScaceApiError) => void) | null = null;

export function onScaceSessionExpired(listener: ((err: ScaceApiError) => void) | null) {
  sessionExpiredListener = listener;
}

export function getStoredBrowserApiUrl(): string {
  if (typeof localStorage === 'undefined') return DEFAULT_SCACE_API_URL;
  return (
    localStorage.getItem(BROWSER_STORAGE_KEYS.apiBaseUrl)?.trim().replace(/\/+$/, '') ||
    DEFAULT_SCACE_API_URL
  );
}

export const scaceSdk = createScaceClient({
  baseUrl: getStoredBrowserApiUrl(),
  timeoutMs: 30_000,
  onError: (err) => {
    if (
      err.statusCode === 401 ||
      (err.statusCode === 403 && err.code === 'DEVICE_CHECKIN_REQUIRED')
    ) {
      scaceSdk.setDeviceCheckInToken(undefined);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(BROWSER_STORAGE_KEYS.checkInToken);
      }
      sessionExpiredListener?.(err);
    }
  },
});

export function restoreBrowserDeviceAuth(): boolean {
  if (typeof localStorage === 'undefined') return false;
  const savedUrl = getStoredBrowserApiUrl();
  scaceSdk.setBaseUrl(savedUrl);

  const credential = localStorage.getItem(BROWSER_STORAGE_KEYS.deviceCredential);
  if (!credential) return false;

  const checkInToken =
    typeof sessionStorage !== 'undefined'
      ? (sessionStorage.getItem(BROWSER_STORAGE_KEYS.checkInToken) ?? undefined)
      : undefined;
  const boundLoc = localStorage.getItem(BROWSER_STORAGE_KEYS.boundLocationId) ?? undefined;
  scaceSdk.setDeviceCredential(credential, checkInToken);
  scaceSdk.setBoundLocationId(boundLoc);
  return true;
}

export function getOrCreateBrowserHardwareId(): string {
  if (typeof localStorage === 'undefined') return 'browser:ephemeral';
  let hardwareId = localStorage.getItem(BROWSER_STORAGE_KEYS.browserHardwareId);
  if (!hardwareId) {
    const uuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    hardwareId = `browser:${uuid}`;
    localStorage.setItem(BROWSER_STORAGE_KEYS.browserHardwareId, hardwareId);
  }
  return hardwareId;
}

export function persistBrowserPairing(params: {
  apiBaseUrl: string;
  credential: string;
  locationId?: string | null;
}) {
  const normalizedUrl = params.apiBaseUrl.trim().replace(/\/+$/, '') || DEFAULT_SCACE_API_URL;
  localStorage.setItem(BROWSER_STORAGE_KEYS.apiBaseUrl, normalizedUrl);
  localStorage.setItem(BROWSER_STORAGE_KEYS.deviceCredential, params.credential);
  if (params.locationId) {
    localStorage.setItem(BROWSER_STORAGE_KEYS.boundLocationId, params.locationId);
    scaceSdk.setBoundLocationId(params.locationId);
  }
  scaceSdk.setBaseUrl(normalizedUrl);
  scaceSdk.setDeviceCredential(params.credential, undefined);
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(BROWSER_STORAGE_KEYS.checkInToken);
  }
}

export function persistBrowserCheckInToken(checkInToken: string) {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(BROWSER_STORAGE_KEYS.checkInToken, checkInToken);
  }
  scaceSdk.setDeviceCheckInToken(checkInToken);
}

export function clearBrowserCheckInToken() {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(BROWSER_STORAGE_KEYS.checkInToken);
  }
  scaceSdk.setDeviceCheckInToken(undefined);
}

export function clearBrowserPairing() {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(BROWSER_STORAGE_KEYS.deviceCredential);
    localStorage.removeItem(BROWSER_STORAGE_KEYS.boundLocationId);
  }
  clearBrowserCheckInToken();
  scaceSdk.setDeviceCredential(undefined, undefined);
  scaceSdk.setBoundLocationId(undefined);
}
