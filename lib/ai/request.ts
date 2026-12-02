import { providerConnectionError, ScanError } from '../preview/scanError';

const FALLBACK_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite-preview',
  'gemini-3-flash-preview'
];

function buildCandidateUrl(originalUrl: string, model: string): string {
  return originalUrl.replace(/\/models\/[^:/]+:generateContent/u, `/models/${encodeURIComponent(model)}:generateContent`);
}

function stripThinkingConfig(body: BodyInit | null | undefined): BodyInit | null | undefined {
  if (typeof body !== 'string') return body;
  try {
    const parsed = JSON.parse(body) as { generationConfig?: { thinkingConfig?: unknown } };
    if (parsed?.generationConfig && 'thinkingConfig' in parsed.generationConfig) {
      delete parsed.generationConfig.thinkingConfig;
      return JSON.stringify(parsed);
    }
  } catch {
    // Keep original body
  }
  return body;
}

export async function fetchGeminiJson(url: string, options: RequestInit): Promise<unknown> {
  const match = url.match(/\/models\/([^:/]+):generateContent/u);
  const primaryModel = match ? decodeURIComponent(match[1]) : 'gemini-flash-lite-latest';
  const candidates = [...new Set([primaryModel, ...FALLBACK_MODELS])];

  let lastError: ScanError | null = null;

  for (const model of candidates) {
    const targetUrl = buildCandidateUrl(url, model);
    const needsNoThinking = model === 'gemini-flash-lite-latest' || model.startsWith('gemini-3.5-');
    let body = needsNoThinking ? stripThinkingConfig(options.body) : options.body;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(targetUrl, {
          ...options,
          body,
          signal: AbortSignal.timeout(12_000)
        });

        if (response.status === 400 && attempt === 0 && typeof body === 'string' && body.includes('thinkingConfig')) {
          body = stripThinkingConfig(body);
          continue;
        }

        if ([404, 429].includes(response.status) || response.status >= 500) {
          lastError = response.status === 429
            ? new ScanError('The scan service reached its rate limit. Try again in a minute.', 429)
            : new ScanError(`Could not complete the scan right now (${response.status}). Try again shortly.`, 502);
          break; // Move to next fallback model
        }

        if ([400, 401, 403].includes(response.status)) {
          throw new ScanError('The scan request was rejected. Check your API key and project configuration.', 502);
        }

        if (!response.ok) {
          lastError = new ScanError(`Could not complete the scan right now (${response.status}). Try again shortly.`, 502);
          break;
        }

        const payload = await response.json();
        const parts = payload.candidates?.[0]?.content?.parts;
        const text = Array.isArray(parts)
          ? parts.filter((part: { thought?: boolean; text?: string }) => part?.thought !== true && typeof part?.text === 'string').map((part: { text: string }) => part.text).join('')
          : '';
        return JSON.parse(text);
      } catch (error) {
        if (error instanceof ScanError) throw error;
        lastError = providerConnectionError('AI service', error);
        break; // Move to next fallback model on timeout / network error / parse error
      }
    }
  }

  throw lastError ?? new ScanError('Could not complete the scan right now. Try again shortly.', 502);
}
