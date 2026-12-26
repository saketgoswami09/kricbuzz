# Repository Guidelines

## Krikbuzz Live

Krikbuzz Live is a real-time cricket match centre. Keep match `demo` live continuously. Its simulator must loop forever and emit at least one ball every three seconds. Every connected fan must receive each ball within one second.

## Stack

Package manager: npm. Use only this.

Use Node.js, TypeScript, Express, and native `ws` for the server. Socket.IO is excluded. Use PostgreSQL with Drizzle for persistence and Redis for pub/sub and rate limiting. Build the client with React, Vite, and Tailwind. Test with Vitest and Supertest.

## API Contract

Ask before changing this contract. Match-scoped HTTP routes below use the prefix `/api/matches/:id`.

| Endpoint | Contract |
| --- | --- |
| `GET /api/health` | Return `{"status":"ok"}`. |
| `POST /api/auth/signup` | Accept `{email,password,name}`. |
| `POST /api/auth/login` | Accept `{email,password}`. |
| `GET /api/matches` | List matches. |
| `GET …/balls?since=<seq>` | Return `{"balls":[...]}` containing every ball after `seq`. |
| `WS /ws?matchId=<id>&since=<seq>` | Send each ball as JSON with `"type":"ball"` and integer `seq`. Send approved, committed chat for the subscribed match as `{"type":"chat","message":{"id":"...","userId":"...","name":"...","text":"...","createdAt":"..."}}`. Send live commentary as `{"type":"commentary","seq":123,"text":"..."}` using the persisted ball's sequence. Chat and commentary are live only and never replayed. Only ball frames advance the `since` cursor. |
| `POST …/predictions` | Accept `{innings,over,bucket}`. `over` is 0-indexed (first over is `0`). Allowed buckets are `"0-5"`, `"6-10"`, and `"11+"`. |
| `GET …/leaderboard` | Return the match leaderboard. |
| `POST …/chat` | Accept `{text}`. Limit to five messages per ten seconds. Return HTTP 422 for abusive text. |
| `POST …/ask` | Accept `{question}` and return `{"answer":"..."}`. |
| `POST …/simulate` | Require the admin role on the server. |
| `GET …/push` | Return `{"publicKey":"..."}` for Web Push, or 503 when unconfigured. |
| `POST …/push`, `DELETE …/push` | Accept the browser's PushSubscription JSON to enable or disable wicket alerts for this match. Return 204. |

Both auth endpoints return `{"token":"...","user":{...}}`. Use Bearer authentication.

## Match Invariants

- Exclude wides and no-balls from the legal delivery count when computing overs.
- Store `balls.over` as 0-indexed in the database; the first over is `0`. The predictions API also accepts a 0-indexed `over`, as chosen by the user.
- `computeScore` takes balls from one innings only and uses each row's `isLegal` value to count legal deliveries.
- For the current score model, a wicket on a no-ball counts only for `run_out`; a `caught` dismissal on a no-ball does not count.
- `hit_wicket` on a wide is not counted (simplification).
- No-ball penalty and byes are merged into `extrasRuns` (known simplification).
- Assign consecutive, increasing sequence numbers per match. Never reuse or skip a number.
- Compute the scoreboard from the balls table. Never store it separately.
- On reconnect, the client sends its last sequence number. Replay every subsequent ball in order before switching to live delivery, without duplicates or gaps.
- Publish the ball immediately after commit. Only the writer schedules asynchronous commentary from the inserted row. Ball broadcasts must never wait for commentary. Match lines by `seq` because they can finish out of order.
- Retrieve facts from SQL. The LLM may only phrase those facts. Refuse questions the data cannot answer.
- Enforce fan and admin roles on the server only.

## Working Rules

Write tests first, then implement. Run tests after every change. Keep commits small and use conventional prefixes such as `feat:`, `fix:`, `test:`, and `docs:`. If a task conflicts with this guide, stop and ask.
