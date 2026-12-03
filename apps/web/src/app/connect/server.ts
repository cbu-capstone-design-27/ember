// What every Connect page, action and route shares (ADR 0010): the app's
// address, the signed-in member who may connect sources, the Postgres pool and
// the key rings. flow.ts adds the OAuth round trip. Server only.

import type { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import type pg from "pg";
import { activeOrganizationId, getAuth } from "../../lib/auth.ts";
import { isPostgresDatabase } from "../../lib/db.ts";
import { activeMembership, canConnectSources, listMemberships, type Membership, type OrgAdapter } from "../../lib/organizations.ts";
import { KEY_RING_ENV, KeyRing, type CredentialKind } from "../../lib/source-credentials.ts";

/**
 * The address a source sends people back to. BETTER_AUTH_URL on the cluster,
 * where the request's own URL is the pod's; the request's origin in dev.
 */
export function appOrigin(request: NextRequest): string {
  return process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL).origin : request.nextUrl.origin;
}

/**
 * The same path on BETTER_AUTH_URL, for a request that came in on one of the
 * other trusted addresses. A source has one callback URL and the session
 * cookie belongs to one host, so the whole round trip runs on the main
 * address. Null when the request is on it already, or on an address we don't know.
 */
export function onMainAddress(request: NextRequest): URL | null {
  if (!process.env.BETTER_AUTH_URL) return null;
  const main = new URL(process.env.BETTER_AUTH_URL);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host || host === main.host) return null;
  const others = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(",").flatMap((origin) => {
    try {
      return [new URL(origin.trim()).host];
    } catch {
      return [];
    }
  });
  if (!others.includes(host)) return null;
  return new URL(request.nextUrl.pathname + request.nextUrl.search, main.origin);
}

/** The ingestion database, or null on SQLite, which has no `installations`. */
export function ingestionPool(): pg.Pool | null {
  const { database } = getAuth().options;
  return isPostgresDatabase(database) ? database.pool : null;
}

/** One kind's key ring, or null while it isn't set or can't be read (logged, without the key). */
export function keyRing(kind: CredentialKind): KeyRing | null {
  try {
    return KeyRing.fromEnv(kind);
  } catch (error) {
    console.warn(`[connect] ${KEY_RING_ENV[kind]} can't be read: ${(error as Error).message}`);
    return null;
  }
}

/** A source's config with the api key ring its credentials are sealed with, or null while either isn't set. */
export function withApiRing<C extends object>(config: C | null): (C & { ring: KeyRing }) | null {
  const ring = config && keyRing("api");
  return ring ? { ...config, ring } : null;
}

/** For a server action: back to Settings, scrolled to Connections, with the query a notice is read from (settings/page.tsx). */
export function backToSettings(query: Record<string, string>): never {
  redirect(`/settings?${new URLSearchParams(query)}#connections`);
}

/** The key the state and picker cookies are signed with: Better Auth's secret. */
export async function cookieSecret(): Promise<string> {
  return (await getAuth().$context).secret;
}

export interface Connector {
  userId: string;
  membership: Membership;
}

/**
 * The signed-in user and their membership in `organizationId` (their active
 * organization when it's not given), or why they can't connect a source.
 */
export async function connector(
  requestHeaders: Headers,
  organizationId?: string,
): Promise<{ ok: true; value: Connector } | { ok: false; reason: "signed-out" | "forbidden" }> {
  const auth = getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return { ok: false, reason: "signed-out" };
  const { adapter } = await auth.$context;
  const memberships = await listMemberships(adapter as unknown as OrgAdapter, session.user.id);
  const membership = organizationId
    ? memberships.find((m) => m.id === organizationId)
    : activeMembership(memberships, activeOrganizationId(session.session));
  if (!membership) return { ok: false, reason: "forbidden" };
  if (!canConnectSources(membership.role)) return { ok: false, reason: "forbidden" };
  return { ok: true, value: { userId: session.user.id, membership } };
}
