/**
 * Server only. Never import this from a client component.
 * `GOOGLE_SERVICE_ACCOUNT_JSON` is not a NEXT_PUBLIC variable.
 */

export type ServiceAccountCredentials = {
  client_email: string;
  private_key: string;
};

export type ServiceAccountStatus = {
  configured: boolean;
  serviceAccountEmail: string | null;
  message: string | null;
  credentials: ServiceAccountCredentials | null;
};

const NOT_SET_UP = "Google Sheet copy isn't set up yet. Download the Excel file instead.";
const KEY_UNREADABLE =
  "Google Sheet copy isn't set up yet. The server key could not be read. Download the Excel file instead.";

function credentialsFrom(value: Record<string, unknown>): ServiceAccountCredentials | null {
  const email = value.client_email;
  const key = value.private_key;
  if (typeof email !== 'string' || !email.includes('@')) return null;
  if (typeof key !== 'string' || !key.includes('PRIVATE KEY')) return null;
  const privateKey = key.includes('\\n') ? key.replace(/\\n/g, '\n') : key;
  return { client_email: email, private_key: privateKey };
}

function credentialsFromText(text: string): ServiceAccountCredentials | null {
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return credentialsFrom(value as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** Returns the email and private key, or null. Does not throw the raw JSON. */
export function parseServiceAccount(raw: string): ServiceAccountCredentials | null {
  const trimmed = raw.trim().replace(/^\uFEFF/, '');
  const direct = credentialsFromText(trimmed);
  if (direct) return direct;
  try {
    const once = JSON.parse(trimmed) as unknown;
    if (typeof once === 'string') {
      const inner = credentialsFromText(once);
      if (inner) return inner;
    }
  } catch {
    /* not JSON */
  }
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return credentialsFromText(trimmed.slice(1, -1));
  }
  return null;
}

export function readServiceAccount(raw: string | undefined): ServiceAccountStatus {
  if (!raw || !raw.trim()) {
    return { configured: false, serviceAccountEmail: null, message: NOT_SET_UP, credentials: null };
  }
  const credentials = parseServiceAccount(raw);
  if (!credentials) {
    return { configured: false, serviceAccountEmail: null, message: KEY_UNREADABLE, credentials: null };
  }
  return {
    configured: true,
    serviceAccountEmail: credentials.client_email,
    message: null,
    credentials,
  };
}

/** Fields safe to send to the browser. The private key is omitted. */
export function serviceAccountPublicStatus(raw: string | undefined): Omit<ServiceAccountStatus, 'credentials'> {
  const status = readServiceAccount(raw);
  return {
    configured: status.configured,
    serviceAccountEmail: status.serviceAccountEmail,
    message: status.message,
  };
}
