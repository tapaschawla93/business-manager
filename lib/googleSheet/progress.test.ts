import { describe, expect, it } from 'vitest';
import { SheetCopyError } from '@/lib/googleSheet/errors';
import { parseCopyEvent, readCopyStream } from '@/lib/googleSheet/progress';

const SHEET = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';

describe('copy progress stream', () => {
  it('reads progress split across chunks and keeps only a docs.google.com link', async () => {
    const lines = [
      JSON.stringify({ phase: 'access', message: 'Checking your sign-in and this business…' }),
      JSON.stringify({ phase: 'read', message: 'Reading this business…' }),
      JSON.stringify({ phase: 'write', message: 'Replacing the app tabs in your sheet…' }),
      JSON.stringify({
        phase: 'done',
        sheetUrl: `https://docs.google.com/spreadsheets/d/${SHEET}/edit?usp=sharing`,
        copiedAt: '2026-12-09T13:34:05.000Z',
        copiedAtLabel: '2026-12-09 19:04:05 IST',
      }),
    ].join('\n');
    const mid = Math.floor(lines.length / 2);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(lines.slice(0, mid)));
        controller.enqueue(new TextEncoder().encode(lines.slice(mid)));
        controller.close();
      },
    });
    const seen: string[] = [];
    const done = await readCopyStream(stream, (event) => seen.push(event.phase));
    expect(seen).toEqual(['access', 'read', 'write']);
    expect(done.sheetUrl).toBe(`https://docs.google.com/spreadsheets/d/${SHEET}/edit`);
    expect(done.copiedAtLabel).toBe('2026-12-09 19:04:05 IST');
  });

  it('surfaces a plain error event', () => {
    expect(() => parseCopyEvent(JSON.stringify({ phase: 'error', message: 'This sheet is not shared with the app.' }))).toThrow(
      SheetCopyError,
    );
    expect(() =>
      parseCopyEvent(JSON.stringify({ phase: 'done', sheetUrl: 'https://evil.example/sheet', copiedAt: 'x', copiedAtLabel: 'y' })),
    ).toThrow(SheetCopyError);
  });
});
