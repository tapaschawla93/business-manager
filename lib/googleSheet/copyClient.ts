import { SheetCopyError } from '@/lib/googleSheet/errors';
import { readCopyStream, type CopyDoneEvent, type CopyProgressEvent } from '@/lib/googleSheet/progress';

export async function copyToGoogleSheet(args: {
  accessToken: string;
  onProgress: (event: CopyProgressEvent) => void;
  fetchImpl?: typeof fetch;
}): Promise<CopyDoneEvent> {
  const fetchFn = args.fetchImpl ?? fetch;
  const res = await fetchFn('/api/google-sheet/copy', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${args.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  const contentType = res.headers.get('content-type') ?? '';
  if (!res.ok || contentType.includes('application/json')) {
    const payload = (await res.json().catch(() => null)) as { error?: unknown } | null;
    const message = payload && typeof payload.error === 'string' ? payload.error : 'Sign in again, then try the copy.';
    throw new SheetCopyError(message, 'unauthenticated');
  }
  if (!res.body) {
    throw new SheetCopyError('The copy did not finish. Try again in a minute.', 'google');
  }
  return readCopyStream(res.body, args.onProgress);
}
