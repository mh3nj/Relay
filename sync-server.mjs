import http from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import dgram from "node:dgram";
import os from "node:os";
import path from "node:path";

const PORT = Number(process.env.SYNC_PORT || 3001);
const UDP_PORT = Number(process.env.SYNC_UDP_PORT || 41234);
const DATA_FILE = path.resolve(process.env.SYNC_DATA || "sync-data.json");
const TOKEN = process.env.SYNC_TOKEN || randomBytes(24).toString("base64url");

let state = {
  revision: 0,
  snapshot: null,
  updatedAt: null,
};

try {
  const raw = await readFile(DATA_FILE, "utf8");
  const parsed = JSON.parse(raw);
  if (parsed && typeof parsed === "object") {
    state = {
      revision: Number(parsed.revision) || 0,
      snapshot: parsed.snapshot ?? null,
      updatedAt: parsed.updatedAt ?? null,
    };
  }
} catch {
  // Start empty.
}

async function save() {
  const tmp = `${DATA_FILE}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2));
  await rename(tmp, DATA_FILE);
}

function localIp() {
  for (const interfaces of Object.values(os.networkInterfaces())) {
    for (const info of interfaces ?? []) {
      if (info.family === "IPv4" && !info.internal) {
        if (
          info.address.startsWith("10.") ||
          info.address.startsWith("192.168.") ||
          /^172\.(1[6-9]|2\d|3\d)\./.test(info.address)
        ) {
          return info.address;
        }
      }
    }
  }
  for (const interfaces of Object.values(os.networkInterfaces())) {
    for (const info of interfaces ?? []) {
      if (info.family === "IPv4" && !info.internal) return info.address;
    }
  }
  return "127.0.0.1";
}

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let data = "";
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > 10 * 1024 * 1024) {
        reject(new Error("snapshot too large"));
        request.destroy();
        return;
      }
      data += chunk;
    });
    request.on("end", () => resolve(data));
    request.on("error", reject);
  });
}

function tokenOk(request) {
  const header = request.headers.authorization ?? "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  const expected = TOKEN;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function validSnapshot(snapshot) {
  return (
    snapshot &&
    typeof snapshot === "object" &&
    snapshot.app === "relay" &&
    snapshot.data &&
    typeof snapshot.data === "object"
  );
}

const server = http.createServer(async (request, response) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");

  if (request.method === "OPTIONS") {
    response.writeHead(204).end();
    return;
  }

  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );

  if (request.method === "GET" && url.pathname === "/health") {
    json(response, 200, { ok: true });
    return;
  }

  if (request.method === "GET" && url.pathname === "/snapshot") {
    if (!tokenOk(request)) {
      json(response, 401, { error: "unauthorized" });
      return;
    }
    json(response, 200, state);
    return;
  }

  if (request.method === "POST" && url.pathname === "/snapshot") {
    if (!tokenOk(request)) {
      json(response, 401, { error: "unauthorized" });
      return;
    }
    let payload;
    try {
      payload = JSON.parse(await readBody(request));
    } catch {
      json(response, 400, { error: "invalid json" });
      return;
    }
    if (!validSnapshot(payload?.snapshot)) {
      json(response, 400, { error: "invalid snapshot" });
      return;
    }
    state = {
      revision: state.revision + 1,
      snapshot: payload.snapshot,
      updatedAt: new Date().toISOString(),
    };
    try {
      await save();
    } catch (error) {
      console.error("Failed to save snapshot:", error);
      json(response, 500, { error: "failed to save" });
      return;
    }
    json(response, 200, state);
    return;
  }

  json(response, 404, { error: "not found" });
});

const udp = dgram.createSocket("udp4");
udp.on("error", (error) => console.error("UDP error:", error));

function broadcast() {
  const message = Buffer.from(
    JSON.stringify({
      type: "relay-sync",
      host: localIp(),
      port: PORT,
      token: TOKEN,
    }),
  );
  udp.send(message, UDP_PORT, "255.255.255.255", (error) => {
    if (error) console.warn("Broadcast failed:", error.message);
  });
}

udp.bind(() => {
  try {
    udp.setBroadcast(true);
  } catch {
    // Some platforms disallow toggling this after bind; best effort.
  }
  broadcast();
  setInterval(broadcast, 2000);
});

server.listen(PORT, "0.0.0.0", () => {
  const ip = localIp();
  console.log("Relay LAN sync server");
  console.log(`  HTTP:  http://${ip}:${PORT}/snapshot`);
  console.log(`  Token: ${TOKEN}`);
  console.log(`  Discovery: UDP port ${UDP_PORT}`);
  console.log(`  Data:   ${DATA_FILE}`);
  console.log("Press Ctrl+C to stop.");
});