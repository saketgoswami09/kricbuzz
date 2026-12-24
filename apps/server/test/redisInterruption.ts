import assert from "node:assert/strict";
import { once } from "node:events";
import { createConnection, createServer, type Socket } from "node:net";
import { redisUrl } from "./deliveryServer.js";

// Cut only this run's Redis connections, including reconnect attempts.
export async function redisProxy() {
  const upstream = new URL(redisUrl);
  const sockets = new Set<Socket>();
  let offline = false;
  const server = createServer(client => {
    if (offline) return client.destroy();
    const redis = createConnection(Number(upstream.port), upstream.hostname);
    sockets.add(client);
    const close = () => {
      sockets.delete(client);
      client.destroy();
      redis.destroy();
    };
    for (const socket of [client, redis]) {
      socket.on("error", close);
      socket.on("close", close);
    }
    client.pipe(redis).pipe(client);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  return {
    url: `redis://127.0.0.1:${address.port}`,
    interrupt() {
      offline = true;
      for (const socket of sockets) socket.destroy();
    },
    restore() { offline = false; },
    close() {
      server.close();
      for (const socket of sockets) socket.destroy();
    }
  };
}
