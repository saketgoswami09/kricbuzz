# Krikbuzz Live

Krikbuzz Live is a real-time cricket match centre with a continuously looping T20 demo.

[Watch the live demo](https://krikbuzzlive.up.railway.app/) · [Architecture](ARCHITECTURE.md) · [API contract](AGENTS.md#api-contract) · [Wicket alerts](#wicket-alerts)

## Local setup

Use Node.js 26.13.1, npm and Docker Compose. From the repository root with
the default local service settings, run

```sh
npm ci
docker compose up -d --wait postgres redis
npm run db:migrate
```

Migrations create the `demo` match. See [`.env.example`](.env.example) for
the defaults. For Groq, copy the template to a new root `.env` and fill in
`LLM_API_KEY` privately. Only LLM variables load from that file. Set any
database, Redis or port overrides in the process environment.

Start each command in a separate terminal from the root.

1. `npm run dev:server` serves [health](http://localhost:3000/api/health).
2. `npm run simulate` keeps the demo running. Leave this terminal open.
3. `npm run dev` prints the Vite URL, usually http://localhost:5173.
   Vite proxies HTTP and WebSocket requests to port 3000.

## Test logins

Guests can watch and use **Ask match** immediately. There are no seeded
accounts. For a local test, choose **Sign up** for each account below,
choose separate passwords of at least eight characters, then log in with
the same email and password. Use fresh addresses on the public demo.

| Local account | Setup | Expected result |
| --- | --- | --- |
| Fan · `fan@example.test` | Sign up as Test Fan | Can chat and predict. Simulation returns 403. |
| Admin · `admin@example.test` | Sign up as Test Admin, [promote locally](#provision-an-admin) using the returned ID, then log in again | Can POST to `/api/matches/demo/simulate`. Chat and prediction writes return 403. |

Keep admin credentials private. Use the signup API below to get the ID
directly when provisioning the admin.

## Feature status

| Area | Status and limits |
| --- | --- |
| M1 · Auth | Signup, login, expiring Bearer sessions and server-side roles implemented. |
| M2–M3 · Live match | Persisted balls, legal-ball scoring, live WebSockets and ordered replay implemented. A 26 Dec 2026 sample measured 168–414 ms from row timestamp to receipt across 50 clients and 10 deliveries at one location. |
| M4 · Predictions | First delivery locks the over. Completed overs score 10, 3 or 0 points on the leaderboard. |
| M5 · Chat | Live match chat, Redis rate limiting and Groq moderation implemented. Local filtering alone can miss abuse during provider outages. |
| M6 · Commentary and Ask | Each ball schedules a line. The simulator reuses AI wording choices by outcome. Ask supports a limited set of current-innings questions. |
| M7 · UI | Responsive match centre with keyboard support. Full screen-reader and mobile coverage remains unverified. |
| Bonus · Wicket alerts | Opt-in Web Push supports background wicket notifications, including when the match tab is closed. |
| Optional | G1 supports two servers via Redis. G2 innings summaries, offline scorecards and voice questions are outside this release. |

## Wicket alerts

Open the demo in a regular browser window over HTTPS or localhost. Select
**Wicket alerts** beside the live badge and grant notification permission.
You can close the tab. A new wicket triggers a notification with the ball,
bowler, batter and dismissal. Tap it to return to the match. Choose
**Alerts on** to stop alerts for this match on this browser.

Alerts are device-specific and work without login. Browser and OS push
support, permissions and power settings affect delivery. The control is
hidden when the browser lacks the required APIs. Private browsing may
disable push. On iPhone, open the site from the Home Screen.

For a new deployment, run `npm run db:migrate` through migration
`0009_wicket_subscriptions`. Generate one VAPID pair in a private terminal
with `npm exec -- web-push generate-vapid-keys`. Set `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY` and a contact URL or mailto URI in `VAPID_SUBJECT`
in **both** the web and simulator process environments. Keep the same keys
across restarts. Never commit them or put the private key in the web bundle.
Restart both services. Without configuration the push endpoint returns 503
and the match still runs.

`GET /api/matches/:id/push` returns the public key. POST the browser's
subscription JSON to the same route to enable alerts. DELETE with that
same body disables them. Both writes return 204. New registrations are
limited to 30 requests per minute per client IP. Replay never sends alerts.

## AI usage log

| Use | Inputs and checks |
| --- | --- |
| Commentary · `commentary` | Groq selects from verified lines. The writer fills each line from the committed delivery and falls back to a local line on failure. |
| Ask · `answerQuestion` | The server queries PostgreSQL first. It accepts only exact candidate answers and refuses unsupported questions before calling Groq. |
| Chat · `moderateChat` | A local filter runs first. Groq classifies remaining text as allow or block. Only approved messages are saved. |
| 26 Dec 2026 · Codex submission review | Compared server routes with the brief, checked Git history and the live demo in a clean Chrome session, and drafted the setup and architecture notes. |
| 26 Dec 2026 · Codex development | Implemented and tested Web Push subscriptions, wicket dispatch and the scorecard control. Notification text comes directly from the delivery. |

| Workspace | Intended stack |
| --- | --- |
| `apps/server` | Node.js, TypeScript, Express, native `ws`, PostgreSQL with Drizzle, Redis, Vitest, Supertest |
| `apps/web` | React, Vite, Tailwind CSS, Vitest |

## Commands

Use npm from the repository root:

- `npm ci` — install the locked dependencies.
- `npm test` — run both workspaces' tests.
- `npm run test:delivery` — measure live delivery and replay with 50 local WebSocket clients.
- `npm run test:delivery:distributed` — split 50 clients across two local server processes and reconnect across servers.
- `npm run typecheck` — typecheck both workspaces.
- `npm run dev` — start the web development server.
- `npm run dev:server` — start the backend and restart it on source changes.
- `npm run simulate` — start the demo match simulator runner.
- `npm run db:reset-demo` — reset the local demo match after starting PostgreSQL.

## Server setup

Start PostgreSQL and Redis with `docker compose up -d --wait postgres redis`,
then apply the migrations with `npm run db:migrate --workspace @krikbuzz/server`.
From `apps/server`, run `npm run dev` for automatic restarts or `npm start` for a single run.
It listens on port `3000` by default; set `PORT` to override it.
Set `KRIKBUZZ_DATABASE_URL` to use another PostgreSQL database; the default is
`postgres://krikbuzz:krikbuzz@127.0.0.1:54321/krikbuzz`.

Set `KRIKBUZZ_REDIS_URL` on each server and the standalone simulator to use
another Redis service. The default is `redis://127.0.0.1:63791`. Compose
binds both services to loopback. Use the same PostgreSQL database and Redis
service across instances. Run one continuous simulator for the demo match.

## Authentication and roles

Apply the migrations above, including `0002_auth`, before accepting signups.
PostgreSQL stores users and sessions. No signing secret or admin environment
variable is needed. Use HTTPS outside local development and keep credentials,
request bodies and Authorization headers out of logs.

- `POST /api/auth/signup` accepts JSON `{email,password,name}` and returns 201.
  Emails are trimmed and lowercased. Use an ASCII email with a dotted domain,
  a nonblank name of up to 100 characters and a nonblank password of 8–256
  characters. Passwords retain whitespace and are hashed with salted scrypt.
  All new accounts are fans. The server ignores any supplied role.
- `POST /api/auth/login` accepts JSON `{email,password}` and returns 200.
  Both endpoints return `{"token":"...","user":{"id":"...","email":"...","name":"...","role":"fan"}}`
  with the account's current role. Invalid fields return 400, duplicate signup
  returns 409 and invalid credentials return 401.
- Send `Authorization: Bearer <token>` on protected requests. Each login issues
  a random token valid for 24 hours. Only the SHA-256 digest is stored.
  Expired sessions are rejected. Operators can periodically remove old rows
  with `DELETE FROM sessions WHERE expires_at <= now();`.

### Provision an admin

Create a dedicated account through signup and record the returned user ID.
Verify the account holder independently before granting privileges. Signup
does not verify email ownership. In a trusted PostgreSQL session connected to
the server database, replace both example values with the verified account's
UUID and normalized email, then run this statement.

```sql
WITH promoted AS (
  UPDATE users SET role = 'admin'
  WHERE id = '00000000-0000-0000-0000-000000000000'
    AND email = 'operator@example.org'
  RETURNING id, email, role
), revoked AS (
  DELETE FROM sessions USING promoted WHERE sessions.user_id = promoted.id
)
SELECT * FROM promoted;
```

Check that exactly one row was returned. The statement revokes prior sessions
for that account. Log in again to get a fresh token. To remove admin access,
repeat with `SET role = 'fan'`. The server reads the role on each request.

`POST /api/matches/:id/simulate` takes no body. An admin request commits one
ball and returns `{seq,ball}` using the same match row lock as the standalone
runner. Keep `npm run simulate` running for continuous demo play. Missing or
invalid credentials return 401, fans receive 403 and an admin requesting an
unknown match receives 404.

## Predictions and leaderboard

Apply the server migrations through `0004_balls_match_over` before using these routes.

- `POST /api/matches/:id/predictions` requires a fan's Bearer token. Send JSON
  such as `{"innings":1,"over":0,"bucket":"6-10"}`. Innings start at 1 and
  overs start at 0. The buckets are `0-5`, `6-10` and `11+`. A successful
  submission returns 201 with the three submitted fields.
- Invalid fields return 400, missing or invalid sessions return 401 and admins
  receive 403. An unknown match returns 404 on either route. A fan can submit
  once per match, innings and over. A duplicate or any delivery already saved
  for that over, including a wide or no-ball, returns 409.
- `GET /api/matches/:id/leaderboard` is public. It returns an array of
  `{userId,name,points}` ordered by total points descending, then user ID
  ascending. Fans appear after their first completed prediction, including
  those with zero points. An empty leaderboard returns `[]`.

The leaderboard uses persisted deliveries. An over needs six legal balls.
Runs include bat runs and all extras, including the combined no-ball penalty
and byes in `extrasRuns`. An exact bucket earns 10 points, an adjacent bucket
earns 3 and the remaining outcome earns 0. An innings that ends mid-over
leaves that prediction unscored.

Innings numbers increase throughout the match. Each new innings starts at
over 0, so a fan can predict over 0 in innings 1, 3 and 5 independently.
An explicit demo reset clears the match's predictions along with its balls.

## Fan chat

Apply migration `0005_chat_messages` before accepting chat.
`POST /api/matches/:id/chat` requires a fan's Bearer token and JSON
such as `{"text":"Great catch!"}`. The server trims the text and accepts
1–500 Unicode code points. Invalid input returns 400 and a body over 8 KiB
returns 413. Invalid sessions return 401, admins receive 403 and unknown
matches return 404.

Redis allows five submissions per fan in any rolling ten seconds across
matches and server instances. The sixth returns 429. A submission rejected
by moderation uses a slot and returns 422. Approved text is saved in
`chat_messages` with the match ID, authenticated user ID and PostgreSQL
timestamp. Success returns 201 with an empty body.

## Server AI configuration

Set these variables in the repository root's `.env` or the process
environment for `npm run dev:server` and `npm run simulate`. Process variables take
precedence. Use `.env.example` as a reference and keep the key out of Git
and client code. Restart both processes after changing `.env`.

- `LLM_PROVIDER=groq` uses the OpenAI SDK with Groq for chat, match questions and commentary.
- `LLM_BASE_URL` optionally overrides the default `https://api.groq.com/openai/v1`.
  The SDK appends `/chat/completions` to this URL.
- `LLM_API_KEY` holds your private Groq API key.
- `LLM_MODEL=openai/gpt-oss-20b` selects a Groq model that supports the adapter's
  [JSON Object Mode](https://console.groq.com/docs/model/openai/gpt-oss-20b).

If Groq returns a model 404, check the IDs available to your account with
the OpenAI client's `models.list()`. Set `LLM_MODEL` to an available chat model
that supports `response_format: { type: "json_object" }`. Check for a process
override before restarting the server and simulator. Keep `LLM_API_KEY` private.

The server checks a local list of abusive words first. A match always
returns 422. For other messages, Groq receives the chat as JSON data and
must return exactly `{"decision":"allow"}` or `{"decision":"block"}`.
Each attempt has a three-second timeout. The server retries transient
errors, including provider rate limits, once.

Missing or unsupported configuration triggers a startup warning. In that
case, or if Groq fails or returns invalid JSON, the local list decides
whether to accept the message. Blocked messages are never stored or
broadcast. A Redis rate-limit failure returns 503.

After PostgreSQL commits an approved message, the server publishes it on
`krikbuzz:chat`. Each server forwards the event to open `/ws` subscriptions
for that match, including the sender if subscribed. A publish failure leaves
the saved message and empty 201 response intact.

```json
{"type":"chat","message":{"id":"42","userId":"a8ac4684-4618-4b13-befb-270ced19ea27","name":"Asha","text":"Great catch!","createdAt":"2026-12-24T09:47:01.460Z"}}
```

The message ID is a decimal string and `createdAt` is an ISO 8601 UTC timestamp.
Chat is live only. Clients joining later or reconnecting miss earlier messages,
including those published during a Redis disconnect. Only ball frames advance
the `since` cursor.

## Public API and live balls

- `GET /api/health` returns `{"status":"ok"}` without accessing the database.
- `GET /api/matches` returns an array of match rows with the active innings'
  `score` and the two innings' match state. PostgreSQL stores the deliveries
  and the current innings number. Both scores come from the deliveries.
- `GET /api/matches/:id/balls?since=0` returns `{"balls":[...]}` ordered by `seq`,
  containing every ball strictly after the cursor. Omitting `since` defaults to
  `0`; invalid cursors return HTTP 400. Empty or unknown matches return an empty
  balls array.

### Match state

Apply migration `0006_match_teams` before starting the server and simulator.
It adds `team1` and `team2` to `matches` and maps existing demo player
placeholders to the sample squads according to innings and batting or bowling
position. Restart any older simulator after the upgrade. Reload a client that
already holds the old names to see the updated history.

| Field | Meaning |
| --- | --- |
| `id`, `status`, `createdAt`, `currentInnings` | Existing match metadata. The demo stays live and innings numbers increase across cycles. |
| `team1`, `team2` | Persistent names in batting order. The simulated demo uses India and Australia. |
| `battingTeam`, `bowlingTeam` | Teams for the active innings. The sides swap for the chase. |
| `score` | Active innings' `runs`, `wickets`, `legalBalls`, `overs` and `runRate`. |
| `inningsScores` | Two entries in batting order, each with `innings`, `battingTeam`, `bowlingTeam` and `score`. An unplayed innings starts at zero. |
| `target`, `runsNeeded` | First innings total plus one and the remaining runs to reach it. Both are null outside the chase. |
| `ballsRemaining` | Legal deliveries left in the active innings, starting at 120. |
| `currentRunRate`, `requiredRunRate` | Runs per over rounded to two decimals. Current rate is zero before the first legal ball. Required rate is null outside an active chase. |
| `result` | Null during play. A completed cycle returns `{"type":"tie"}` or a win with `winner` and a margin in `runs` or `wickets`. |
| `lastSeq` | Last ball included in the snapshot, or zero for an empty match. |

For example, a chase of 151 at 100/3 after 15 overs needs 51 runs from
30 legal balls. The current rate is 6.67 and the required rate is 10.20.
Wides and no-balls add runs without reducing the number of balls remaining.

The last ball of the chase advances `currentInnings` immediately. Until the
next opening ball, `inningsScores` and `result` show the completed cycle,
while `score` and the prediction target refer to the new innings. The dashboard
uses the HTTP snapshot when `lastSeq` matches its ball cursor and derives
subsequent updates from the ordered feed using the same scoring rules.

### Match questions

Guests can send `POST /api/matches/:id/ask` with a JSON body such as
`{"question":"What's the current score?"}`. The response contains one
string field, `answer`. The server accepts 1–500 Unicode code points after
trimming. Invalid questions return HTTP 400, bodies over 8 KiB return 413
and unknown matches return 404.

Questions use the current innings. Examples include “How many wickets have
fallen?”, “How many overs have been completed?”, “What is the run rate?” and
“Who bowled the last ball?” The endpoint also covers runs, legal deliveries,
innings number, overs bowled and the last delivery's batter, runs and wickets.
It recognizes a limited set of English phrasings. Unsupported questions and
requests for a delivery before the first ball of the innings return HTTP 200
with `{"answer":"I can't answer that from the stored match data."}`.

“Who is the top scorer?” gives the current innings leader's name and batting
run total. PostgreSQL sums runs off the bat for each batter, including runs
off a no-ball. Extras are excluded. The answer names every tied leader and
gives their shared total. The server returns the same refusal if nobody has
scored a batting run or the recorded runs cannot be attributed to a named batter.

The server uses the scoreboard's current innings filter in PostgreSQL and builds
two phrasings from the relevant facts. Groq can select either wording.
The server uses the first wording if configuration is missing, the provider
fails or the model returns anything outside those choices. Unsupported
questions skip Groq entirely.

### Live ball delivery

Start the simulator in a separate terminal with `npm run simulate` using the
same PostgreSQL database. Connect to `ws://localhost:3000/ws?matchId=demo&since=0`
on the HTTP server's port. Each ball frame is a stored ball row with an additional
`"type":"ball"` field. To resume, pass the last consecutive **ball** `seq` as `since`.

Both parameters are required exactly once. Unknown matches and invalid cursors
close with code `1008`. Database failures close with code `1011`.

### Live commentary

Each match subscription can receive a separate WebSocket frame like this one.

```json
{"type":"commentary","seq":123,"text":"Vikram Rao to Aarav Mehta, 2 runs."}
```

Match the line to the ball by `seq`. A line can arrive after later deliveries.
Only ball frames advance the cursor. Commentary is live only, with no stored
history or replay on reconnect. A process crash or Redis outage can lose a
line. Ball recovery still reads PostgreSQL.

The simulator and admin route publish the ball immediately after commit.
Only the writer of the unique match and sequence starts commentary, so
additional servers, repeated notifications and replay never call Groq again.
The writer uses the inserted row and `computeScore` to build short phrasings.
Groq can select one of those exact lines. Missing configuration, an invalid
reply, a provider error or a three-second timeout selects the first verified
line locally. There is no model retry for commentary.

The continuous simulator reuses the selected phrasing by outcome for up to
24 hours. It rebuilds the line with the current ball's players and facts.
Each process allows up to 80 requests per 24-hour window and pauses new
requests for 15 minutes after a failed selection. During a pause or after
the budget runs out, uncached outcomes still get a verified local line.

The writer publishes the line on `krikbuzz:commentary`. Each server forwards
it only to that match's sockets. If a line arrives before its ball finishes
loading, the hub holds it until the ball is sent. Each socket can hold up to
32 such lines and drops further early lines while full.

### Continuous innings and restart recovery

The demo plays consecutive pairs of innings. Each innings ends at 20 overs
or 10 counted wickets. The chase also ends as soon as the target is reached,
including on an illegal delivery. The chasing side wins by wickets remaining.
If the chase ends short, the first side wins by the difference in runs.
Level scores at completion produce a tie. The shared `t20` limits in
`apps/server/src/simulator.ts` govern the runner, match state and prediction UI.

Each side has a fixed sample squad of 11. The first two players open the
innings and the last five bowl in rotation by over. The batters change
ends for odd completed runs and again after the sixth legal delivery.
A single on the last ball therefore leaves the same batter on strike
for the next over. A wide or no-ball includes one automatic penalty run
in `extrasRuns`. Only the runs beyond that penalty contribute to rotation.
Byes and leg-byes count toward rotation.

A no-ball gives the next delivery a free hit. A wide or another no-ball
carries the free hit forward until a legal delivery or the end of the
innings. Only a run-out counts as a wicket on a no-ball or free hit.
The simulator turns a caught outcome on a free hit into a dot ball.
The simplified dismissal model always removes the striker. The next
available batter takes that player's end before any changes of ends.

Apply migration `0007_strike_and_free_hit` before starting the upgraded
server and simulator. HTTP history, WebSocket balls and the admin simulation
response include the existing `batter` (striker) and `bowler` fields plus
`nonStriker` and `freeHit`. Both names describe the pair at delivery time.
The dashboard labels free hits and shows the partner in the feed. Live
commentary identifies free hits and uses the same wicket rules as the score.

Earlier rows retain their original scores and names with `nonStriker: null`
and `freeHit: false`. When resuming from such a row, the runner pairs the
last recorded batter with the next available player and checks for a
pending no-ball through any intervening wides.

The final delivery and the new `currentInnings` commit together. On restart
the runner recovers the score, target, batting pair, dismissed players and
pending free hit from the saved rows. It applies the last delivery's
transition once to recover the next striker. Each innings starts with a
fresh lineup, no free hit and over 0.
The next sequence follows the last saved ball across all cycles.

For older histories with alternating 1 and 2 labels, the first upgraded tick
or a prediction for innings 3 or later numbers each consecutive innings in
sequence order under the match lock. This preserves delivery sequences and
outcomes. Existing predictions for innings 1 and 2 stay with their first
occurrence. A client holding the old labels can reload the history to see
the corrected numbers.

### Redis delivery and recovery

The simulator and admin route publish `{matchId,seq}` on `krikbuzz:balls`
only after the PostgreSQL transaction commits. Each HTTP server has one
dedicated subscriber and a separate publisher. A notification prompts the
hub to fetch committed rows from PostgreSQL. Local fans following the same
match at the same cursor share a live read.

On connection the hub registers the fan before reading pages of up to 256
rows strictly after `since`. Each socket has one read in flight at most.
Notifications during a read record the highest sequence seen. The hub reads
again if that sequence is still ahead after delivery. It advances only through
consecutive rows and ignores old or duplicate notifications.

Redis pub/sub has no replay log. A failed publish leaves the committed tick
successful. After resubscribing, the server checks PostgreSQL for missed
balls. It also checks the latest sequence of all locally followed matches in
one batched query every 400 ms, even while Redis is offline. This recovers
a missed final notification without waiting for another ball. Only fans
behind the database need a catch-up read. A socket with buffered writes
resumes on a later check after draining. PostgreSQL availability, query
latency and network backpressure affect delivery time.

### Local WebSocket delivery test

Run these commands from the repository root with Node.js, npm and Docker
Compose installed. Use the default Compose database for migrations (leave
`KRIKBUZZ_DATABASE_URL` unset). The test connects only to the Compose
loopback ports 54321 and 63791 and ignores URL overrides.

```sh
npm ci
docker compose up -d --wait postgres redis
npm run db:migrate --workspace @krikbuzz/server
npm run test:delivery
```

The command starts one temporary HTTP server with the normal WebSocket hub
and Redis recovery checks. It creates a unique match and ball channel, runs
eight simulator ticks on a three-second schedule with local commentary,
and removes only its own match and balls. No separate simulator or API key
is needed. The writer, server and 50 native `ws` clients share one Node
process and monotonic clock. One client disconnects after ball 4 and
reconnects with `since=4` after ball 6. Expect 398 live receipts and two
replays, then a complete ordered stream of eight balls per client.

Live latency starts at the simulator's first callback after PostgreSQL
acknowledges COMMIT, before Redis publication, and ends on entry to each
client's message handler. The report gives nearest-rank p95 and maximum
across live receipts. `maxTickToReceiveMs` includes the entire transaction
and bounds the time from the database commit itself. Replay timing starts
when the client initiates reconnection. The command exits nonzero for a
receipt over 1,000 ms, a missing, duplicate, unexpected or reordered ball,
or a connection or publication error.

The printed JSON trace path is in the OS temporary directory. Each entry in
`clients` holds one client's ordered sequence numbers and receive times.
Times are milliseconds relative to `timeOrigin`. Loopback timings exclude
WAN and browser delays.

### Two-server WebSocket delivery test

With the same local services and migrations, run `npm run test:delivery:distributed`.
Two Node.js server processes listened on separate loopback ports with independent
PostgreSQL pools and Redis subscriptions. A single simulator and the 50 clients
shared the parent process and clock. Each run used a fresh match and Redis ball
channel with ten simulator ticks scheduled three seconds apart.

Both runs delivered balls 1–6 to 25 clients per server. One client left server A,
missed balls 7–8 while offline and reconnected to B with `since=6`. It received
7–8 in order before 9–10 arrived live. Each run recorded 498 live receipts and
two replays, with zero late, missing, duplicate or reordered balls. Live p95
and maximum were 4.60 and 4.90 ms in run 1 and 14.26 and 16.01 ms in run 2.
The trace records the port for every receipt.

### Integration tests

Start the local services and apply the migrations as above. Run the HTTP,
simulator and WebSocket tests with
`npm test --workspace @krikbuzz/server -- test/app.test.ts test/auth.test.ts test/predictions.test.ts test/simulatorRunner.test.ts test/ballHub.test.ts`.
Run the chat and WebSocket tests with
`npm test --workspace @krikbuzz/server -- test/chat.test.ts test/ballHub.test.ts`.
Run the focused commentary tests with
`npm test --workspace @krikbuzz/server -- test/commentary.test.ts test/llm.test.ts test/ballHub.test.ts test/simulatorRunner.test.ts`.
These tests use unique fan and match IDs, fake model clients and mocked Groq HTTP responses.
Database tests use `TEST_DATABASE_URL`, defaulting to the same local PostgreSQL
database. For a separate test database, set `KRIKBUZZ_DATABASE_URL` to the
test URL when running the migration command. WebSocket tests use
`TEST_REDIS_URL` (default `redis://127.0.0.1:63791`), a unique channel and
unique match IDs. They use two loopback HTTP servers, disconnect only their
own subscriber and leave other Redis data untouched.
See `AGENTS.md` for the full contract and match invariants.
