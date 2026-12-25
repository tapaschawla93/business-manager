import { NextResponse } from 'next/server';
import { SheetCopyError, toUserMessage } from '@/lib/googleSheet/errors';
import { serviceAccountPublicStatus } from '@/lib/googleSheet/serviceAccount';
import { bearerToken, requireUserClient } from '@/lib/googleSheet/userClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const token = bearerToken(req);
  if (!token) {
    return NextResponse.json({ error: 'Sign in again, then try the copy.' }, { status: 401 });
  }
  try {
    await requireUserClient(token);
  } catch (error) {
    const status = error instanceof SheetCopyError && error.code === 'unauthenticated' ? 401 : 500;
    return NextResponse.json({ error: toUserMessage(error) }, { status });
  }
  const status = serviceAccountPublicStatus(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  return NextResponse.json(status, { headers: { 'Cache-Control': 'no-store' } });
}
