import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import express from "express";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { hashPassword, verifyPassword } from "./password.js";
import { sessions, users } from "./schema.js";

const publicUser = { id: users.id, email: users.email, name: users.name, role: users.role };

function validEmail(email: string) {
  if (email.length > 254) return false;
  const [local, domain, extra] = email.split("@");
  if (!domain || extra !== undefined || local.length > 64) return false;
  if (!local.split(".").every(part => /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+$/.test(part))) return false;
  const labels = domain.split(".");
  return labels.length > 1 && labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

function parseCredentials(body: unknown) {
  if (!body || typeof body !== "object" || !("email" in body) || !("password" in body)) return;
  if (typeof body.email !== "string" || typeof body.password !== "string") return;
  const email = body.email.trim().toLowerCase();
  const password = body.password;
  if (!validEmail(email) || !password.trim() || password.length > 256) return;
  return { email, password };
}

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function issueToken(db: NodePgDatabase, userId: string) {
  const token = randomBytes(32).toString("hex");
  await db.insert(sessions).values({ userId, tokenHash: tokenHash(token) });
  return token;
}

const handleBodyError: ErrorRequestHandler = (error, _req, res, next) => {
  if (error.status === 400 || error.status === 413 || error.status === 415) {
    res.status(error.status).json({ error: "Invalid request body" });
    return;
  }
  next(error);
};

export const jsonBody = [express.json({ limit: "8kb" }), handleBodyError];

export function authRouter(db: NodePgDatabase) {
  const router = express.Router();
  router.use(jsonBody);

  router.post("/signup", async (req, res) => {
    const credentials = parseCredentials(req.body);
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!credentials || credentials.password.length < 8 || !name || name.length > 100 || name.includes("\0")) {
      res.status(400).json({ error: "Invalid email, password or name" });
      return;
    }

    const passwordHash = await hashPassword(credentials.password);
    const result = await db.transaction(async tx => {
      const [user] = await tx.insert(users).values({ email: credentials.email, name, passwordHash })
        .onConflictDoNothing({ target: users.email }).returning(publicUser);
      if (!user) return;
      return { token: await issueToken(tx, user.id), user };
    });
    if (!result) {
      res.status(409).json({ error: "Email already registered" });
      return;
    }
    res.set("Cache-Control", "no-store").status(201).json(result);
  });

  router.post("/login", async (req, res) => {
    const credentials = parseCredentials(req.body);
    if (!credentials) {
      res.status(400).json({ error: "Invalid email or password" });
      return;
    }
    const [account] = await db.select({ user: publicUser, passwordHash: users.passwordHash })
      .from(users).where(eq(users.email, credentials.email));
    if (!await verifyPassword(credentials.password, account?.passwordHash) || !account) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    const token = await issueToken(db, account.user.id);
    res.set("Cache-Control", "no-store").json({ token, user: account.user });
  });

  return router;
}

export function requireAuth(db: NodePgDatabase, role?: typeof users.$inferSelect.role): RequestHandler {
  return async (req, res, next) => {
    const token = /^Bearer +([a-f0-9]{64})$/i.exec(req.get("Authorization") ?? "")?.[1];
    const [user] = token ? await db.select(publicUser).from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, sql`now()`))) : [];
    if (!user) {
      res.set("WWW-Authenticate", "Bearer").status(401).json({ error: "Authentication required" });
      return;
    }
    if (role && user.role !== role) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    res.locals.user = user;
    next();
  };
}
