// Browser fetch for read-only API calls. The shared host's WordPress now and then answers 502/503/504 for a moment,
// so a GET is retried once after a short pause. Other methods (cart changes, orders) are never repeated.
const RETRY_STATUS = new Set([502, 503, 504]);

function pause(ms: number, signal?: AbortSignal | null) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
    function stop() { clearTimeout(timer); reject(signal?.reason); }
    signal?.addEventListener('abort', stop, { once: true });
  });
}

export async function fetchWithRetry(input: string, init: RequestInit = {}, delay = 400): Promise<Response> {
  if ((init.method ?? 'GET').toUpperCase() !== 'GET') return fetch(input, init);
  try {
    const response = await fetch(input, init);
    if (!RETRY_STATUS.has(response.status)) return response;
  } catch (reason) {
    if (init.signal?.aborted || (reason instanceof DOMException && reason.name === 'AbortError')) throw reason;
  }
  await pause(delay, init.signal);
  return fetch(input, init);
}
