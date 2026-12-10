import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { registerRoutes } from "../routes";

describe("ElephantWatch Express API routes", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = express();
    app.use(express.json({ limit: "5mb" }));
    server = await registerRoutes(app);

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("reports online status with seeded demo alerts and nodes", async () => {
    const res = await fetch(`${baseUrl}/api/status`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      status: string;
      alertCount: number;
      nodeCount: number;
    };
    assert.equal(body.status, "online");
    assert.equal(body.alertCount, 5);
    assert.equal(body.nodeCount, 6);
  });

  it("returns seeded nodes and updates an existing node via PATCH", async () => {
    const listRes = await fetch(`${baseUrl}/api/nodes`);
    assert.equal(listRes.status, 200);
    const nodes = (await listRes.json()) as Array<{ id: string; is_active: boolean }>;
    assert.equal(nodes.length, 6);

    const patchRes = await fetch(`${baseUrl}/api/nodes/n3`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: true }),
    });
    assert.equal(patchRes.status, 200);
    const updated = (await patchRes.json()) as { id: string; is_active: boolean };
    assert.equal(updated.id, "n3");
    assert.equal(updated.is_active, true);

    const missingRes = await fetch(`${baseUrl}/api/nodes/unknown-node`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: false }),
    });
    assert.equal(missingRes.status, 404);
  });

  it("accepts POST /api/alerts with 0,0 coordinates from Pi WebSocket alerts", async () => {
    const payload = {
      timestamp: "2026-12-10T09:00:00Z",
      confidence: 0.92,
      image_url: "",
      latitude: 0,
      longitude: 0,
    };

    const res = await fetch(`${baseUrl}/api/alerts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(res.status, 201);
    const created = (await res.json()) as {
      id: string;
      latitude: number;
      longitude: number;
      confidence: number;
    };
    assert.equal(created.latitude, 0);
    assert.equal(created.longitude, 0);
    assert.equal(created.confidence, 0.92);
  });

  it("rejects invalid POST /api/alerts payloads with 400", async () => {
    const badConfidence = await fetch(`${baseUrl}/api/alerts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timestamp: "2026-12-10T09:00:00Z",
        confidence: 1.5,
        latitude: 10,
        longitude: 20,
      }),
    });
    assert.equal(badConfidence.status, 400);

    const badTimestamp = await fetch(`${baseUrl}/api/alerts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timestamp: "not-a-date",
        confidence: 0.8,
        latitude: 10,
        longitude: 20,
      }),
    });
    assert.equal(badTimestamp.status, 400);
  });

  it("clears alerts via DELETE /api/alerts", async () => {
    const delRes = await fetch(`${baseUrl}/api/alerts`, { method: "DELETE" });
    assert.equal(delRes.status, 200);

    const listRes = await fetch(`${baseUrl}/api/alerts`);
    assert.equal(listRes.status, 200);
    const alerts = (await listRes.json()) as unknown[];
    assert.equal(alerts.length, 0);
  });
});
