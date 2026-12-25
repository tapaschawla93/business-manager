import { formatIstTimestamp } from '@/lib/googleSheet/dates';
import { toUserMessage } from '@/lib/googleSheet/errors';
import { prepareSheetCopy } from '@/lib/googleSheet/copyContext';
import { loadExportData } from '@/lib/googleSheet/loadExport';
import { buildSheetGrids } from '@/lib/googleSheet/mapRows';
import { googleSheetUrl } from '@/lib/googleSheet/parseSheetId';
import { createSheetsClient } from '@/lib/googleSheet/sheetsRest';
import { bearerToken } from '@/lib/googleSheet/userClient';
import { writeOwnedTabs } from '@/lib/googleSheet/writeSheets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ACCESS = 'Checking your sign-in and this business…';
const READ = "Reading this business's sales, expenses, stock, customers, and tags…";
const WRITE = 'Replacing the app tabs in your sheet…';

async function requestedBusinessId(req: Request): Promise<string | null> {
  const text = await req.text();
  if (!text.trim()) return null;
  try {
    const body = JSON.parse(text) as { businessId?: unknown };
    if (typeof body.businessId !== 'string') return null;
    const id = body.businessId.trim();
    if (!id || id.length > 80) return null;
    return id;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const token = bearerToken(req);
  if (!token) {
    return Response.json({ error: 'Sign in again, then try the copy.' }, { status: 401 });
  }
  const requested = await requestedBusinessId(req);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (value: unknown) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      };
      try {
        send({ phase: 'access', message: ACCESS });
        const prepared = await prepareSheetCopy(token, requested);
        send({ phase: 'read', message: READ });
        const data = await loadExportData(prepared.supabase, prepared.businessId);
        const copiedAt = new Date();
        const grids = buildSheetGrids(
          { ...data, businessName: prepared.businessName || data.businessName },
          { copiedAt, businessId: prepared.businessId },
        );
        send({ phase: 'write', message: WRITE });
        await writeOwnedTabs(createSheetsClient(prepared.credentials), prepared.sheetId, grids, prepared.businessId);
        const { error: stampError } = await prepared.supabase
          .from('businesses')
          .update({ google_sheet_copied_at: copiedAt.toISOString() })
          .eq('id', prepared.businessId);
        if (stampError) {
          console.error('google_sheet_copied_at was not saved');
        }
        send({
          phase: 'done',
          sheetUrl: googleSheetUrl(prepared.sheetId),
          copiedAt: copiedAt.toISOString(),
          copiedAtLabel: formatIstTimestamp(copiedAt),
        });
      } catch (error) {
        send({ phase: 'error', message: toUserMessage(error) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
