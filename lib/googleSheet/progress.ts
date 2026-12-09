import { SheetCopyError } from '@/lib/googleSheet/errors';
import { safeGoogleSheetUrl } from '@/lib/googleSheet/parseSheetId';

export type CopyProgressEvent = {
  phase: 'access' | 'read' | 'write';
  message: string;
};

export type CopyDoneEvent = {
  phase: 'done';
  sheetUrl: string;
  copiedAt: string;
  copiedAtLabel: string;
};

export type CopyEvent = CopyProgressEvent | CopyDoneEvent | { phase: 'error'; message: string };

const FAIL = 'The copy did not finish. Try again in a minute.';

export function parseCopyEvent(line: string): CopyProgressEvent | CopyDoneEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    throw new SheetCopyError(FAIL, 'google');
  }
  if (!value || typeof value !== 'object') throw new SheetCopyError(FAIL, 'google');
  const record = value as { phase?: unknown; message?: unknown; sheetUrl?: unknown; copiedAt?: unknown; copiedAtLabel?: unknown };
  if (record.phase === 'error') {
    const message = typeof record.message === 'string' && record.message.trim() ? record.message.trim() : FAIL;
    throw new SheetCopyError(message, 'google');
  }
  if (record.phase === 'done') {
    if (typeof record.sheetUrl !== 'string' || typeof record.copiedAt !== 'string' || typeof record.copiedAtLabel !== 'string') {
      throw new SheetCopyError(FAIL, 'google');
    }
    const sheetUrl = safeGoogleSheetUrl(record.sheetUrl);
    if (!sheetUrl) throw new SheetCopyError(FAIL, 'google');
    return { phase: 'done', sheetUrl, copiedAt: record.copiedAt, copiedAtLabel: record.copiedAtLabel };
  }
  if (record.phase === 'access' || record.phase === 'read' || record.phase === 'write') {
    if (typeof record.message !== 'string' || !record.message.trim()) return null;
    return { phase: record.phase, message: record.message };
  }
  throw new SheetCopyError(FAIL, 'google');
}

export async function readCopyStream(
  body: ReadableStream<Uint8Array>,
  onProgress: (event: CopyProgressEvent) => void,
): Promise<CopyDoneEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let done: CopyDoneEvent | null = null;
  const consume = (line: string) => {
    const event = parseCopyEvent(line);
    if (!event) return;
    if (event.phase === 'done') done = event;
    else onProgress(event);
  };
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) consume(line);
  }
  buffer += decoder.decode();
  if (buffer.trim()) consume(buffer);
  if (!done) throw new SheetCopyError(FAIL, 'google');
  return done;
}
