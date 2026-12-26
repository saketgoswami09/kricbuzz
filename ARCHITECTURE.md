# Krikbuzz Live architecture

The web service owns HTTP requests and WebSocket connections. A separate
simulator targets one delivery every 2.75 seconds for `demo`. Both processes
share PostgreSQL and Redis. Only the web service needs a public address.

```mermaid
flowchart LR
  Fan[React client] <-->|HTTP and WebSocket| Web[Express and ws]
  Sim[Demo simulator] --> Writer[Shared ball writer]
  Web -->|Admin tick| Writer
  Writer -->|Transaction| DB[(PostgreSQL)]
  Writer -->|After commit| Redis[(Redis)]
  Writer -->|Async| Line[Commentary]
  Writer -->|Committed wicket| Push[Web Push sender]
  Push -->|Encrypted alert| Provider[Browser push service]
  Provider --> Worker[Service worker]
  Worker -->|Notification click| Fan
  Line --> Redis
  Line -->|Line selection| AI[Groq]
  Web -->|Ask and moderation| AI
  Web <-->|Queries and writes| DB
  Web -->|Rate limits and approved chat| Redis
  Redis -->|Match events| Web
```

## Data model

The [Drizzle schema](apps/server/src/schema.ts) defines seven tables.

| Table | Identity and purpose |
| --- | --- |
| `users` | UUID, unique normalized email, display name, salted password hash and role. |
| `sessions` | Token digest, user ID and expiry. Protected requests check the current user role. |
| `matches` | Text ID, teams, status and current innings. Innings increase across demo loops. |
| `balls` | Unique pair of match ID and sequence. Stores innings, zero-based over, players, runs, extras, legality and dismissal details. |
| `predictions` | One bucket per match, innings, zero-based over and user. Points derive from completed overs. |
| `chat_messages` | Message ID, match ID, user ID, approved text and timestamp. Live delivery has no history feed. |
| `wicket_subscriptions` | Match ID and browser endpoint form the primary key. The auth secret and public encryption key belong to the device. |

## From delivery to scoreboard

The [writer](apps/server/src/simulatorRunner.ts) locks the match row in a
transaction. It recovers play from saved balls and assigns the next sequence
within that match. A rollback leaves the number available for the next
successful insert. The serial table ID plays no part in replay. Prediction
submissions take the same match lock, so even an opening wide locks predictions
on that over before a later submission can succeed.

After commit the writer publishes the match ID and sequence to Redis,
then schedules commentary independently. Each web server reads committed
balls and shares reads among fans at the same cursor. The scoreboard comes
from one innings of balls. Runs include extras and only legal deliveries
advance the over. Six legal deliveries settle a prediction.

## How reconnect works

The client sends its last ball sequence to `/ws?matchId=demo&since=42`.
The [hub](apps/server/src/ballHub.ts) registers the socket before reading
rows after 42 in sequence order, up to 256 per page. If ball 46 arrives
while 43–45 are loading, the hub remembers 46 and reads again. Only one
read per socket runs at a time. It sends consecutive balls and ignores
duplicate notifications. Chat and commentary never advance the cursor.

Redis has no replay log. A batched database check every 400 ms detects
missed ball notifications, including the last one before a disconnect.
Chat and commentary can be lost during outages. The UI matches late
commentary to the ball by sequence.

## Background wicket alerts

Only the transaction writer schedules [push delivery](apps/server/src/push.ts)
after publishing a scored wicket. Redis fan-out and reconnects cannot
schedule a second alert. The worker tags notifications by match and sequence.
PostgreSQL stores subscriptions independently of login sessions. The API
accepts only recognized HTTPS push hosts. Both writers use the same VAPID
identity, and provider responses 404 and 410 retire expired devices.

Delivery is best effort. Each wicket uses batches of 16 requests with a
60-second provider TTL. A writer restart can lose pending sends. A larger
audience would warrant a durable job queue with per-device deduplication.

## AI boundaries

[Ask](apps/server/src/ask.ts) maps supported questions to stored facts.
For example, the top scorer query sums batting runs without extras and
includes ties. The server constructs candidate answers and checks the
model's entire response against them. Unsupported questions get a refusal.
Provider failure uses verified wording for supported questions.

[Commentary](apps/server/src/commentary.ts) follows the same selection
pattern. The simulator caches a choice index per outcome for up to 24 hours
and budgets 80 selections per window per process. Every delivery supplies
its own facts. A slow model can delay a line without delaying the ball.

## Trade-offs

- **100,000 fans.** The first likely pressure is socket memory and outbound
  bandwidth on each web server. A 1 KB frame sent to 100,000 fans requires
  roughly 100 MB in a single burst. Measure write queues, event-loop delay
  and tail delivery latency. Spread sockets across instances and share
  serialized frames. Stagger reconnects to protect PostgreSQL from many
  simultaneous replay queries. The [50-client run](README.md#feature-status)
  does not establish capacity at this scale.
- **Durability.** Reading committed rows makes recovery straightforward.
  Polling adds database load and long histories make full replay expensive.
  Database outages stall new deliveries.
- **Moderation.** Redis enforces five submissions per fan per ten seconds
  across instances. A limiter failure returns 503. Groq failure leaves
  only local filtering, which can miss contextual harassment.
