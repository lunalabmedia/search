import type {
  AiSource,
  SafeSearchLevel,
  SearchFilters,
  SearchRegion,
  SubscriptionPlan,
  WebSearchResult,
} from '../types/luna';

function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';
  return configured.replace(/\/+$/, '');
}

function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  if (base) {
    return `${base}${path}`;
  }
  // When running on same-origin dev/full-stack host, use relative /api path
  return path.startsWith('/') ? `.${path}` : path;
}

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  staticUnavailable?: boolean;
}

function isLikelyStaticFallbackResponse(response: Response, contentType: string): boolean {
  if (response.status === 404 || response.status === 405) {
    return contentType.includes('text/html') || !contentType.includes('application/json');
  }
  return contentType.includes('text/html');
}

async function postJson<T>(path: string, body: Record<string, unknown>): Promise<ApiResult<T>> {
  const configuredBase = getApiBaseUrl();
  const isGitHubPages =
    typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');

  // On static GitHub Pages with no backend proxy configured, fail gracefully without issuing a broken fetch
  if (isGitHubPages && !configuredBase) {
    return {
      ok: false,
      staticUnavailable: true,
      error:
        'Live search and AI Mode require a connected Luna Lab Search API server. Set VITE_API_BASE_URL when deploying to GitHub Pages, or open this app from your hosted server.',
    };
  }

  try {
    const response = await fetch(buildApiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const contentType = response.headers.get('content-type') || '';
    if (isLikelyStaticFallbackResponse(response, contentType)) {
      return {
        ok: false,
        staticUnavailable: true,
        error:
          'No live search API endpoint responded at this host. If viewing a static deployment, configure VITE_API_BASE_URL to point to your Luna Lab Search backend.',
      };
    }

    let payload: Record<string, unknown> | null = null;
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        staticUnavailable: !response.ok,
        error: 'Received an unexpected non-JSON response from the search backend.',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        error:
          typeof payload?.error === 'string'
            ? payload.error
            : 'Unable to complete the search request right now.',
      };
    }

    return { ok: true, data: payload as T };
  } catch {
    return {
      ok: false,
      staticUnavailable: true,
      error: configuredBase
        ? `Could not reach the search backend at ${configuredBase}. Verify the server is running and allows this origin in ALLOWED_ORIGINS.`
        : 'Could not reach the search API server. Verify the backend is running.',
    };
  }
}

export interface WebSearchResponse {
  query: string;
  region: SearchRegion;
  safeSearch: SafeSearchLevel;
  results: WebSearchResult[];
  relatedQueries: string[];
  generatedAt: string;
}

export interface AiSearchResponse {
  query: string;
  answer: string;
  sources: AiSource[];
  followUps: string[];
  generatedAt: string;
}

export async function runWebSearch(params: {
  query: string;
  safeSearch: SafeSearchLevel;
  region: SearchRegion;
  filters?: SearchFilters;
}): Promise<ApiResult<WebSearchResponse>> {
  return postJson<WebSearchResponse>('/api/search', {
    query: params.query,
    safeSearch: params.safeSearch,
    region: params.region,
    contentType: params.filters?.contentType ?? 'all',
    timeRange: params.filters?.timeRange ?? 'any',
    siteFilter: params.filters?.siteFilter ?? '',
    deepArchive: params.filters?.deepArchive ?? false,
  });
}

export async function runAiSearch(params: {
  query: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  safeSearch: SafeSearchLevel;
  region: SearchRegion;
  plan: SubscriptionPlan;
  deepArchive?: boolean;
}): Promise<ApiResult<AiSearchResponse>> {
  return postJson<AiSearchResponse>('/api/ai-search', {
    query: params.query,
    history: params.history,
    safeSearch: params.safeSearch,
    region: params.region,
    plan: params.plan,
    deepArchive: Boolean(params.deepArchive),
  });
}
