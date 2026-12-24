import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Initialize Gemini client strictly on the server
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('SEARCH_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Parse CORS allowlist from ALLOWED_ORIGINS and APP_URL
function buildAllowedOrigins(): Set<string> {
  const origins = new Set<string>();
  const raw = [process.env.ALLOWED_ORIGINS || '', process.env.APP_URL || ''].join(',');
  for (const item of raw.split(',')) {
    const trimmed = item.trim().replace(/\/+$/, '');
    if (trimmed) {
      origins.add(trimmed);
    }
  }
  // Standard local dev origins
  origins.add('http://localhost:3000');
  origins.add('http://127.0.0.1:3000');
  origins.add('http://localhost:5173');
  return origins;
}

const allowedOrigins = buildAllowedOrigins();

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

interface CitationSource {
  url: string;
  title: string;
  domain: string;
}

function extractCitationsFromInteraction(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): CitationSource[] {
  const byUrl = new Map<string, CitationSource>();
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && isSafeHttpUrl(ann.url)) {
              const domain = getDomain(ann.url);
              if (!byUrl.has(ann.url)) {
                byUrl.set(ann.url, {
                  url: ann.url,
                  title: sanitizeText(ann.title, 140) || domain,
                  domain,
                });
              }
            }
          }
        }
      }
    }
  }
  return Array.from(byUrl.values());
}

const VALID_SAFE_SEARCH = new Set(['strict', 'moderate', 'off']);
const VALID_REGIONS: Record<string, string> = {
  global: 'Global',
  us: 'United States',
  ca: 'Canada',
  gb: 'United Kingdom',
  eu: 'Europe',
  jp: 'Japan',
  au: 'Australia',
};

const VALID_CONTENT_TYPES = new Set(['all', 'docs', 'code', 'research', 'news']);
const VALID_TIME_RANGES = new Set(['any', 'day', 'week', 'month', 'year']);

function mapUpstreamError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'SEARCH_API_KEY_MISSING') {
    return {
      status: 503,
      message:
        'Search service credentials are not configured on the backend server. Configure GEMINI_API_KEY in your server environment.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Search rate limit reached. Please wait a moment and try again.',
    };
  }
  if (msg.includes('403') || msg.includes('401') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 502,
      message: 'Search backend rejected the request credentials. Please check server configuration.',
    };
  }
  return {
    status: 502,
    message: 'Unable to complete the search right now. Please try again in a moment.',
  };
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server calls without an Origin header
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.has(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  })
);

app.use(express.json({ limit: '100kb' }));

// Health endpoint for connectivity verification
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'Luna Lab Search API',
    configured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// Ad-free web search grounded via Gemini Interactions API + google_search
app.post('/api/search', async (req: Request, res: Response) => {
  try {
    const query = sanitizeText(req.body?.query, 500);
    if (!query) {
      res.status(400).json({ error: 'Please enter a search query.' });
      return;
    }

    const rawSafe = sanitizeText(req.body?.safeSearch, 16);
    const safeSearch = VALID_SAFE_SEARCH.has(rawSafe) ? rawSafe : 'moderate';
    const rawRegion = sanitizeText(req.body?.region, 16);
    const regionKey = rawRegion in VALID_REGIONS ? rawRegion : 'global';
    const regionLabel = VALID_REGIONS[regionKey];

    // Optional Studio / advanced workspace filters
    const rawType = sanitizeText(req.body?.contentType, 16);
    const contentType = VALID_CONTENT_TYPES.has(rawType) ? rawType : 'all';
    const rawTime = sanitizeText(req.body?.timeRange, 16);
    const timeRange = VALID_TIME_RANGES.has(rawTime) ? rawTime : 'any';
    const siteFilter = sanitizeText(req.body?.siteFilter, 120).replace(/[^a-zA-Z0-9.\-]/g, '');
    const deepArchive = req.body?.deepArchive === true;

    const filterHints: string[] = [];
    if (contentType !== 'all') filterHints.push(`Content focus: ${contentType}`);
    if (timeRange !== 'any') filterHints.push(`Time window: past ${timeRange}`);
    if (siteFilter) filterHints.push(`Prioritize domain: ${siteFilter}`);
    if (deepArchive) filterHints.push('Include authoritative primary sources, archives, and reference papers.');

    const safeSearchDirective =
      safeSearch === 'strict'
        ? 'Strictly filter out explicit, adult, or unsafe content.'
        : safeSearch === 'moderate'
        ? 'Filter out explicit adult content while keeping general educational topics.'
        : 'Use minimal content filtering.';

    const ai = getGeminiClient();

    const prompt = [
      `Search the live web for the user query: "${query}"`,
      `Region context: ${regionLabel}.`,
      safeSearchDirective,
      ...filterHints,
      'Return 6 to 8 relevant, ad-free, high-trust web results with accurate URLs directly from your web search grounding.',
      'Do not include sponsored links, ads, or fabricated URLs. Keep snippets concise (1 to 2 sentences).',
      'Also return 3 to 4 crisp related follow-up search queries.',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are the indexing and ranking backend for Luna Lab Search, an ad-free, privacy-respecting search engine. Never mention underlying AI vendors or third-party search engine brands. Only output URLs that come from your live web search tool grounding.',
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            results: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  url: { type: 'string' },
                  snippet: { type: 'string' },
                  category: { type: 'string' },
                  publishedLabel: { type: 'string' },
                },
                required: ['title', 'url', 'snippet'],
              },
            },
            relatedQueries: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['results', 'relatedQueries'],
        },
      },
      store: false,
    });

    const citations = extractCitationsFromInteraction(interaction);
    const citationUrlSet = new Set(citations.map((c) => c.url));

    let parsedResults: Array<{
      title: string;
      url: string;
      domain: string;
      snippet: string;
      category?: string;
      publishedLabel?: string;
    }> = [];
    let relatedQueries: string[] = [];

    const rawText = (interaction.output_text ?? '').trim();
    if (rawText) {
      try {
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed?.results)) {
          const seen = new Set<string>();
          for (const item of parsed.results) {
            const url = sanitizeText(item?.url, 1000);
            if (!url || !isSafeHttpUrl(url) || seen.has(url)) continue;
            seen.add(url);
            parsedResults.push({
              title: sanitizeText(item?.title, 180) || getDomain(url),
              url,
              domain: getDomain(url),
              snippet: sanitizeText(item?.snippet, 420),
              category: sanitizeText(item?.category, 40) || undefined,
              publishedLabel: sanitizeText(item?.publishedLabel, 40) || undefined,
            });
          }
        }
        if (Array.isArray(parsed?.relatedQueries)) {
          relatedQueries = parsed.relatedQueries
            .map((q: unknown) => sanitizeText(q, 120))
            .filter(Boolean)
            .slice(0, 4);
        }
      } catch {
        // Fallback strictly to grounded url_citation annotations if JSON parse fails
      }
    }

    // Backfill with any grounded citations not yet in the list
    const existingUrls = new Set(parsedResults.map((r) => r.url));
    for (const cite of citations) {
      if (!existingUrls.has(cite.url) && parsedResults.length < 10) {
        parsedResults.push({
          title: cite.title,
          url: cite.url,
          domain: cite.domain,
          snippet: `Relevant resource from ${cite.domain} matched for "${query}".`,
          category: citationUrlSet.has(cite.url) ? 'Web' : undefined,
        });
      }
    }

    res.json({
      query,
      region: regionKey,
      safeSearch,
      results: parsedResults,
      relatedQueries,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const mapped = mapUpstreamError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// AI Mode multi-turn answer synthesis (Plus, Studio, Family, or admin-granted Plus)
app.post('/api/ai-search', async (req: Request, res: Response) => {
  try {
    const query = sanitizeText(req.body?.query, 500);
    if (!query) {
      res.status(400).json({ error: 'Please enter a question for AI Mode.' });
      return;
    }

    const effectivePlan = sanitizeText(req.body?.plan, 20);
    if (effectivePlan === 'free') {
      res.status(403).json({
        error: 'AI Mode is included with Luna Lab Plus, LuLab Studio, and LuLab Family.',
      });
      return;
    }

    const rawSafe = sanitizeText(req.body?.safeSearch, 16);
    const safeSearch = VALID_SAFE_SEARCH.has(rawSafe) ? rawSafe : 'moderate';
    const rawRegion = sanitizeText(req.body?.region, 16);
    const regionKey = rawRegion in VALID_REGIONS ? rawRegion : 'global';
    const regionLabel = VALID_REGIONS[regionKey];
    const deepArchive = req.body?.deepArchive === true;

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
    const safeHistory: Array<{ role: 'user' | 'assistant'; text: string }> = rawHistory
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; text: string } =>
          typeof m === 'object' &&
          m !== null &&
          ((m as { role?: string }).role === 'user' ||
            (m as { role?: string }).role === 'assistant') &&
          typeof (m as { text?: unknown }).text === 'string'
      )
      .map((m: { role: 'user' | 'assistant'; text: string }) => ({
        role: m.role,
        text: sanitizeText(m.text, 2000),
      }))
      .filter((m: { role: 'user' | 'assistant'; text: string }) => m.text.length > 0);

    const safeSearchDirective =
      safeSearch === 'strict'
        ? 'Strictly keep content safe for all ages.'
        : safeSearch === 'moderate'
        ? 'Keep answers appropriate for general audiences.'
        : 'Answer neutrally without unnecessary omission.';

    const systemInstruction = [
      'You are Luna Lab Search AI Mode, part of Luna Lab Media.',
      'Provide clear, well-structured, accurate answers grounded in live web search.',
      'Use clean Markdown (short headings, bullet points, concise paragraphs, code blocks where helpful).',
      'Never advertise products, never invent URLs, and never name underlying AI vendors or third-party search engines.',
      `Region context: ${regionLabel}. ${safeSearchDirective}`,
      deepArchive ? 'Favor deep technical detail, primary sources, and structured comparisons.' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const conversationParts: string[] = [];
    if (safeHistory.length > 0) {
      conversationParts.push('Previous turns in this session:');
      for (const msg of safeHistory) {
        conversationParts.push(`${msg.role === 'user' ? 'User' : 'Luna Lab AI'}: ${msg.text}`);
      }
      conversationParts.push('');
    }
    conversationParts.push(`Current question: ${query}`);
    conversationParts.push(
      'End your answer cleanly without meta commentary. Do not append raw URL dumps; cited sources are shown separately.'
    );

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: conversationParts.join('\n'),
      system_instruction: systemInstruction,
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: deepArchive ? 'medium' : 'low' },
      store: false,
    });

    const answer = (interaction.output_text ?? '').trim();
    const sources = extractCitationsFromInteraction(interaction);

    if (!answer) {
      res.status(502).json({ error: 'No answer could be generated for that query. Please try rephrasing.' });
      return;
    }

    const followUps = [
      `Summarize key takeaways about ${query.slice(0, 60)}`,
      `Compare alternatives or viewpoints on ${query.slice(0, 50)}`,
      `What should I check next for ${query.slice(0, 55)}?`,
    ];

    res.json({
      query,
      answer,
      sources,
      followUps,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const mapped = mapUpstreamError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Unknown /api/* routes return JSON 404 (never HTML fallback)
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Luna Lab Search server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Luna Lab Search server:', err);
  process.exit(1);
});
