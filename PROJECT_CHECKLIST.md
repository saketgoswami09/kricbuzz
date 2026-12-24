# Krikbuzz Live

## Demo match centre

- [x] Load the demo match and its delivery history over HTTP before subscribing to live balls.
- [x] Display the current innings, score, overs and run rate from deliveries, including at simulator restarts.
- [x] Show the current over and a mobile ball-by-ball feed with sequence numbers, outcomes and players.
- [x] Show loading, empty, retry, disconnected and reconnecting states while retaining the last received score during interruptions.
- [x] Resume from the last consecutive sequence, ignore duplicates and recover missed balls in order.
- [x] Display the match leaderboard in API order with loading, empty and error states independent of live scoring.
- [x] Show live chat on the existing socket, explain the lack of history replay and retain received messages across reconnects.

Client tests verified leaderboard loading and failure during live play, chat
rendering and ball cursor recovery. The production build includes the responsive
panel layout.

Verified with Vitest, both workspace typechecks, the production web build,
mobile and desktop browser checks, and a reconnect against the local simulator.

## M1 authentication and roles

- [x] Persist unique normalized emails, salted password hashes and server-controlled roles in PostgreSQL.
- [x] Return a token and public user fields on signup and login. Assign every signup the fan role.
- [x] Validate Bearer sessions against expiry and the user's current role.
- [x] Document and verify admin promotion, session revocation and demotion through PostgreSQL.
- [x] Restrict simulation to admins and append one ball safely alongside the continuous runner.

Verified with PostgreSQL, Vitest and Supertest, the full workspace test suite
and both workspace typechecks. The README admin SQL was exercised in a
rolled-back transaction.

## Redis live ball delivery

- [x] Publish simulator and admin notifications after commit and subscribe once per server.
- [x] Replay consecutive PostgreSQL rows and handle notifications during replay without duplicates or gaps.
- [x] Recover missed balls on resubscription and through a shared check of active matches.

Verified with two local HTTP servers, native WebSocket clients, PostgreSQL
and Redis. The full Vitest suite and both workspace typechecks passed.

## M4 predictions and leaderboard backend

- [x] Validate fan sessions, innings, zero-indexed overs and the three run buckets.
- [x] Enforce one prediction per fan, match, innings and over in PostgreSQL.
- [x] Reject submissions after the first persisted delivery, including illegal deliveries.
- [x] Award 10, 3 or 0 points after six legal deliveries using bat runs and extras.
- [x] Rank fans by total points, then ascending user ID, within each match.
- [x] Keep repeated simulator cycles separate and clear predictions on match reset.

Verified with PostgreSQL, Vitest and Supertest, including concurrent submissions
and a first delivery committing while a submission waits for the match lock.

## Continuous demo innings

- [x] Increase innings numbers across cycles and restart each innings at over 0.
- [x] Recover the active innings, chase target and next sequence from PostgreSQL.
- [x] Renumber legacy cycles under the match lock while preserving deliveries and first-cycle predictions.
- [x] Lock and score identical over numbers independently in different innings.
- [x] Show the active innings on HTTP load and live updates, including the empty score at a transition.

Verified with simulator, restart, prediction, HTTP and client regression tests.
Recovery preserved all 574 deliveries in a rolled-back copy of the local demo
history. The full suite and both workspace typechecks passed.

## Fan chat backend

- [x] Require a valid fan session and validate the match and message body.
- [x] Store approved text with the match, fan and timestamp in PostgreSQL.
- [x] Enforce five submissions per fan per rolling ten seconds across instances and matches using Redis.
- [x] Return 422 on a moderation rejection and 503 when Redis or moderation is unavailable.
- [x] Publish approved chat after commit and deliver public fields over `/ws` to the matching fans on each server.
- [x] Exclude rejected and failed inserts from broadcasts. Keep chat live only and preserve ball replay and Redis recovery.
- [ ] Select and configure a production moderation provider.

Verified with Vitest and Supertest against PostgreSQL and Redis using a test
moderation service. Two independent app instances shared the limit, including
under concurrent submissions. WebSocket tests verified delivery on both servers,
match isolation, and ball replay for a later connection without earlier chat.
