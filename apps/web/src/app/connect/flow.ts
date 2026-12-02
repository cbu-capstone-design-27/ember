// The OAuth round trip GitHub, Jira and Slack share (ADR 0010). Step 1 sends
// an owner or admin of the active organization to the source with our state,
// which a signed cookie ties to this browser, user and organization. Step 2,
// the source's callback, checks that state and their role again, then hands
// the one-time code to the source's own `finish`. github.ts, jira.ts and
// slack.ts hold what differs. GitLab has no round trip: an owner pastes a
// token (../(app)/connect/gitlab). Server only.

import { cookies, headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type pg from "pg";
import type { Membership } from "../../lib/organizations.ts";
import type { ConnectState, RoundTrip } from "../../lib/signed-cookies.ts";
import { appOrigin, backToSettings, connector, cookieSecret, ingestionPool, onMainAddress, type Connector } from "./server.ts";

/** What `finish` gets: a checked callback. */
export interface Callback<Config, State> {
  code: string;
  params: URLSearchParams;
  callbackUrl: string;
  config: Config;
  pool: pg.Pool;
  saved: State;
  userId: string;
  membership: Membership;
  /** Back to Settings with a notice (settings/page.tsx, NOTICES). */
  done: (notice: string, account?: string) => NextResponse;
  /** On to the source's picker, with what it offers in a signed cookie. */
  pick: (offer: object, ttlSeconds: number) => Promise<NextResponse>;
}

export interface ConnectFlow<Config, State extends ConnectState> {
  source: "github" | "jira" | "slack";
  name: string;
  trip: RoundTrip<State>;
  /** The source's app and key ring, or null while any of it is missing (connecting is then unavailable). */
  config: () => Config | null;
  /** Where step 1 sends the browser, and what else the state cookie keeps. */
  start: (config: Config, state: string, callbackUrl: string, params: URLSearchParams) => { url: string; keep?: Omit<State, keyof ConnectState> };
  /** A notice for a callback that isn't an answer to our state: before any check, or once the state didn't match. */
  early?: (params: URLSearchParams) => string | null;
  unmatched?: (params: URLSearchParams) => string | null;
  finish: (callback: Callback<Config, State>) => Promise<NextResponse>;
}

function settingsUrl(request: NextRequest, source: string, notice: string, account?: string): URL {
  const query = new URLSearchParams({ [source]: notice, ...(account ? { account } : {}) });
  return new URL(`/settings?${query}#connections`, appOrigin(request));
}

/** A connect cookie, sent only to the source's own routes. */
function cookieOptions(request: NextRequest, maxAge: number, path: string) {
  return {
    httpOnly: true,
    // The source's redirect back is a top-level GET from another site: Lax still sends the cookie
    sameSite: "lax" as const,
    secure: appOrigin(request).startsWith("https:"),
    path,
    maxAge,
  };
}

/** Step 1: GET /connect/<source>. */
export function startRoute<C, S extends ConnectState>({ source, trip, config: readConfig, start }: ConnectFlow<C, S>) {
  return async function GET(request: NextRequest) {
    const main = onMainAddress(request);
    if (main) return NextResponse.redirect(main);

    const who = await connector(request.headers);
    // Log-in goes back to Settings, not here: it follows `next` with a client-side navigation, which
    // can't follow a route's redirect to another site
    if (!who.ok && who.reason === "signed-out") return NextResponse.redirect(new URL("/login?next=%2Fsettings", appOrigin(request)));
    if (!who.ok) return NextResponse.redirect(settingsUrl(request, source, "forbidden"));
    const config = readConfig();
    if (!config || !ingestionPool()) return NextResponse.redirect(settingsUrl(request, source, "unavailable"));

    const state = trip.newState();
    const { url, keep } = start(config, state, new URL(trip.callbackPath, appOrigin(request)).toString(), request.nextUrl.searchParams);
    const saved = { ...keep, state, organizationId: who.value.membership.id, userId: who.value.userId };
    const response = NextResponse.redirect(url);
    const ttl = trip.stateTtlSeconds;
    response.cookies.set(trip.stateCookie, trip.seal(saved, await cookieSecret(), ttl), cookieOptions(request, ttl, trip.cookiePath));
    return response;
  };
}

/** Step 2: GET /connect/<source>/callback. */
export function callbackRoute<C, S extends ConnectState>(flow: ConnectFlow<C, S>) {
  const { source, trip } = flow;
  return async function GET(request: NextRequest) {
    const params = request.nextUrl.searchParams;
    /** The round trip is over, so its state cookie goes. */
    const leave = (url: URL) => {
      const response = NextResponse.redirect(url);
      response.cookies.set(trip.stateCookie, "", { path: trip.cookiePath, maxAge: 0 });
      return response;
    };
    const done = (notice: string, account?: string) => leave(settingsUrl(request, source, notice, account));

    const early = flow.early?.(params);
    if (early) return done(early);
    // The person declined on the source's page
    if (params.get("error")) return done("cancelled");

    const session = await connector(request.headers);
    if (!session.ok && session.reason === "signed-out") return NextResponse.redirect(new URL("/login?next=/settings", appOrigin(request)));
    const secret = await cookieSecret();
    const saved = session.ok ? trip.matchState(request.cookies.get(trip.stateCookie)?.value, params.get("state"), session.value.userId, secret) : null;
    if (!saved) return done(flow.unmatched?.(params) ?? "expired");

    // Check the role again: it may have changed during the round trip
    const who = await connector(request.headers, saved.organizationId);
    if (!who.ok) return done("forbidden");
    const config = flow.config();
    const pool = ingestionPool();
    if (!config || !pool) return done("unavailable");
    const code = params.get("code");
    if (!code) return done("error");

    const { userId, membership } = who.value;
    const callbackUrl = new URL(trip.callbackPath, appOrigin(request)).toString();
    const pick = async (offer: object, ttl: number) => {
      const response = leave(new URL(`/connect/${source}/pick`, appOrigin(request)));
      const value = trip.seal({ ...offer, organizationId: membership.id, userId }, secret, ttl);
      response.cookies.set(trip.pickCookie, value, cookieOptions(request, ttl, trip.cookiePath));
      return response;
    };
    try {
      return await flow.finish({ code, params, callbackUrl, config, pool, saved, userId, membership, done, pick });
    } catch (error) {
      console.warn(`[connect] ${flow.name} callback for organization ${membership.id} failed: ${(error as Error).message}`);
      return done("error");
    }
  };
}

/** What every picker cookie holds besides the source's own offer. */
export interface PickState {
  organizationId: string;
  userId: string;
}

/** The picker's offer, for its page: null when it expired or is someone else's. */
export async function readPick<P extends PickState>(trip: RoundTrip<ConnectState>, user: { id: string; memberships: Membership[] }) {
  const pick = trip.unseal<P>((await cookies()).get(trip.pickCookie)?.value, await cookieSecret());
  // The organization the round trip started in, which may not be the active one any more
  const organization = pick?.userId === user.id ? user.memberships.find((m) => m.id === pick.organizationId) : undefined;
  return pick && organization ? { pick, organization } : null;
}

/** The picker's offer, for its action: the person it was made for, checked again, or back to Settings. */
export async function pickCaller<P extends PickState>({ source, trip }: { source: string; trip: RoundTrip<ConnectState> }): Promise<
  Connector & { pick: P; pool: pg.Pool; clearPick: () => void }
> {
  const jar = await cookies();
  const pick = trip.unseal<P>(jar.get(trip.pickCookie)?.value, await cookieSecret());
  if (!pick) backToSettings({ [source]: "expired" });
  const who = await connector(await headers(), pick.organizationId);
  if (!who.ok || who.value.userId !== pick.userId) backToSettings({ [source]: "forbidden" });
  const pool = ingestionPool();
  if (!pool) backToSettings({ [source]: "unavailable" });
  return { ...who.value, pick, pool, clearPick: () => jar.set(trip.pickCookie, "", { path: trip.cookiePath, maxAge: 0 }) };
}
