const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const NUMBER = /(?<![\p{L}\p{N}])\+?[\p{Nd}](?:[ \u00a0\u202f.()/-]*[\p{Nd}]){6,18}(?![\p{L}\p{N}])/gu;

export function maskAiText(value) {
  return String(value || '').replace(EMAIL, '[redacted]').replace(NUMBER, '[redacted]');
}

export function restoreAiText(result, original) {
  const safe = maskAiText(original);
  if (safe === original) return result;
  return String(result || '').includes(safe) ? String(result).replace(safe, () => original) : original;
}

export async function requestAiDescription({ text, lang, currentSector, signal }) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 15000);
  try {
    const sector = /^[A-V]$|^ROVGO$/.test(currentSector || '') ? currentSector : undefined;
    const response = await fetch('/api/v1/ai-describe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ text: maskAiText(text), lang, currentSector: sector })
    });
    if (!response.ok) throw new Error(response.status === 429 ? 'rate_limit' : 'unavailable');
    const data = await response.json();
    if (!data || !data.ok) throw new Error('unavailable');
    return data;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
