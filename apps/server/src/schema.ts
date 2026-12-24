import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["fan", "admin"]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").default("fan").notNull()
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true })
    .default(sql`now() + interval '24 hours'`).notNull()
}, table => [index("sessions_user_id_idx").on(table.userId)]);

export const extrasTypeEnum = pgEnum("extras_type", ["none", "wide", "no_ball", "bye", "leg_bye"]);
export const wicketTypeEnum = pgEnum("wicket_type", [
  "caught", "bowled", "lbw", "run_out", "stumped", "hit_wicket"
]);

export const matches = pgTable("matches", {
  id: text("id").primaryKey(),
  status: text("status").notNull(),
  currentInnings: integer("current_innings").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});

export const balls = pgTable("balls", {
  id: serial("id").primaryKey(),
  matchId: text("match_id").notNull(),
  seq: integer("seq").notNull(),
  innings: integer("innings").notNull(),
  over: integer("over").notNull(),
  ballInOver: integer("ball_in_over").notNull(),
  batter: text("batter").notNull(),
  bowler: text("bowler").notNull(),
  runsBat: integer("runs_bat").notNull(),
  extrasType: extrasTypeEnum("extras_type").notNull(),
  extrasRuns: integer("extras_runs").notNull(),
  isLegal: boolean("is_legal").notNull(),
  isWicket: boolean("is_wicket").notNull(),
  wicketType: wicketTypeEnum("wicket_type"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
}, (table) => [uniqueIndex("balls_match_id_seq_unique").on(table.matchId, table.seq)]);
