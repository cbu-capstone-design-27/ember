// EMBER-162: what `ember connect github` reads from the web app. Plain
// functions, no database: the route only feeds them the membership and rows.
// Run: npm test

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { githubConnectStatus, githubConnectUrl } from "../src/lib/cli-connect.ts";
import type { Connection } from "../src/lib/connections.ts";
import type { Membership } from "../src/lib/organizations.ts";

const ORIGIN = "https://ember.example";

function membership(role: string): Membership {
  return { id: "org_1", name: "Kestrel Labs", slug: "kestrel-labs", tenant: "kestrel-labs", role, personal: false };
}

function connection(over: Partial<Connection>): Connection {
  return {
    source: "github",
    accountId: "1001",
    label: "kestrel-labs",
    addedAt: new Date("2026-11-20T10:00:00Z"),
    disconnectedAt: null,
    connectedBy: "user_1",
    ...over,
  };
}

describe("ember connect github status", () => {
  test("an owner with nothing connected gets the link for their organization", () => {
    const status = githubConnectStatus({ membership: membership("owner"), connections: [], available: true, origin: ORIGIN });
    assert.deepEqual(status.organization, { id: "org_1", name: "Kestrel Labs", slug: "kestrel-labs", tenant: "kestrel-labs" });
    assert.equal(status.canConnect, true);
    assert.deepEqual(status.connections, []);
    assert.equal(status.connectUrl, `${ORIGIN}/connect/github?organization=org_1`);
  });

  test("admins can connect; members only see", () => {
    const admin = githubConnectStatus({ membership: membership("admin"), connections: [], available: true, origin: ORIGIN });
    assert.equal(admin.canConnect, true);
    const member = githubConnectStatus({ membership: membership("member"), connections: [connection({})], available: true, origin: ORIGIN });
    assert.equal(member.canConnect, false);
    assert.equal(member.connectUrl, null, "no link for someone GitHub would be sent away from");
    assert.equal(member.connections.length, 1, "members still see what is connected");
  });

  test("a disconnected account, or another source's, is not a connection", () => {
    const status = githubConnectStatus({
      membership: membership("owner"),
      connections: [
        connection({ accountId: "1", disconnectedAt: new Date("2026-11-25T00:00:00Z") }),
        connection({ source: "jira", accountId: "cloud-1" }),
        connection({ accountId: "2", label: "photon-org" }),
      ],
      available: true,
      origin: ORIGIN,
    });
    assert.deepEqual(status.connections, [{ accountId: "2", label: "photon-org", connectedAt: "2026-11-20T10:00:00.000Z" }]);
  });

  test("with no GitHub App or no ingestion database there is no link", () => {
    const status = githubConnectStatus({ membership: membership("owner"), connections: [], available: false, origin: ORIGIN });
    assert.equal(status.available, false);
    assert.equal(status.canConnect, true);
    assert.equal(status.connectUrl, null);
  });

  test("the organization id is escaped in the link", () => {
    assert.equal(githubConnectUrl(ORIGIN, "a b&c"), `${ORIGIN}/connect/github?organization=a%20b%26c`);
  });
});
