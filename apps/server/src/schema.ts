import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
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
  team1: text("team1").default("Mumbai Mariners").notNull(),
  team2: text("team2").default("Delhi Falcons").notNull(),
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
  nonStriker: text("non_striker"),
  freeHit: boolean("free_hit").default(false).notNull(),
  bowler: text("bowler").notNull(),
  runsBat: integer("runs_bat").notNull(),
  extrasType: extrasTypeEnum("extras_type").notNull(),
  extrasRuns: integer("extras_runs").notNull(),
  isLegal: boolean("is_legal").notNull(),
  isWicket: boolean("is_wicket").notNull(),
  wicketType: wicketTypeEnum("wicket_type"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
}, table => [
  uniqueIndex("balls_match_id_seq_unique").on(table.matchId, table.seq),
  index("balls_match_over_idx").on(table.matchId, table.innings, table.over, table.seq)
]);

export const wicketSubscriptions = pgTable("wicket_subscriptions", {
  matchId: text("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  auth: text("auth").notNull(),
  p256dh: text("p256dh").notNull()
}, table => [primaryKey({ columns: [table.matchId, table.endpoint] })]);

export const chatMessages = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  matchId: text("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
}, table => [
  check("chat_messages_text_length", sql`char_length(${table.text}) between 1 and 500`),
  index("chat_messages_match_id_idx").on(table.matchId),
  index("chat_messages_user_id_idx").on(table.userId)
]);

export const predictionBucket = pgEnum("prediction_bucket", ["0-5", "6-10", "11+"]);

export const predictions = pgTable("predictions", {
  matchId: text("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  innings: integer("innings").notNull(),
  over: integer("over").notNull(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  bucket: predictionBucket("bucket").notNull()
}, table => [
  primaryKey({ columns: [table.matchId, table.innings, table.over, table.userId] }),
  check("predictions_innings_positive", sql`${table.innings} > 0`),
  check("predictions_over_nonnegative", sql`${table.over} >= 0`)
]);
