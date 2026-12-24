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

## Client authentication

- [x] Sign up, log in and log out from the match centre. Keep the match visible to guests.
- [x] Show the signed-in name, pending requests, validation errors and API failures.
- [x] Store only the Bearer token in session storage and restore signed-in status after reload.
- [x] Send Bearer credentials on protected HTTP requests only. Clear the session on logout or a 401 for the current token and prompt the user to log in again after expiry.

Verified with Vitest and jsdom, including cancellation, failed login and retry,
public match requests, WebSocket subscription and a late 401 from a previous session.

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

## Client predictions

- [x] Prompt guests to log in and let signed-in fans select a run bucket for the first unstarted over.
- [x] Skip overs started by a wide or no-ball, reset the target at innings changes and stop offering predictions once the final over starts.
- [x] Submit the zero-based over, innings and bucket with Bearer authentication. Block repeat attempts while pending and after a save or conflict.
- [x] Show validation, duplicate, locked-over and expired-session responses. Leave the choice unknown after a reload or duplicate response.

Verified with Vitest and jsdom, including all three buckets, reconnects,
logout, failed requests and a response arriving after the target changes.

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
- [x] Return 422 on a moderation rejection and 503 when Redis cannot enforce the limit.
- [x] Use the local abuse list when Groq configuration is missing or moderation fails.
- [x] Publish approved chat after commit and deliver public fields over `/ws` to the matching fans on each server.
- [x] Exclude rejected and failed inserts from broadcasts. Keep chat live only and preserve ball replay and Redis recovery.
- [ ] Select and configure a production moderation provider.

Verified with Vitest and Supertest against PostgreSQL and Redis using a test
moderation service. Two independent app instances shared the limit, including
under concurrent submissions. WebSocket tests verified delivery on both servers,
match isolation, and ball replay for a later connection without earlier chat.

## Match questions backend

- [x] Accept public questions with a bounded JSON body and return an answer string.
- [x] Use PostgreSQL and the scoreboard's innings rules for score and last-delivery questions.
- [x] Refuse unsupported questions and missing delivery facts before calling Groq.
- [x] Accept only verified answer phrasings and fall back to a SQL-derived answer on provider failure.

Verified with PostgreSQL, Vitest and Supertest using an injected fake and mocked
Groq HTTP responses. Tests covered match isolation, innings changes, illegal
deliveries, malformed input, timeouts, rate limits and invented claims.

## Client chat

- [x] Prompt guests to log in and let signed-in fans send trimmed messages with a Bearer token.
- [x] Count remaining Unicode code points and enforce the 1–500 limit before sending.
- [x] Clear the draft on success, retain it on moderation, rate-limit and availability failures, and return to the guest prompt on session expiry.
- [x] Render live chat from WebSocket events only and ignore duplicate IDs in the retained messages.

Verified with Vitest and jsdom, including an event arriving before the empty
201 response, separate messages with identical text, and reconnects without chat replay.

## Client match questions

- [x] Let guests submit a question or choose a README example without a Bearer token.
- [x] Show the returned answer or refusal and block repeat submissions while waiting.
- [x] Reject empty and overlong questions and retain the question for retry after network or server errors.

Verified with Vitest and jsdom. A guest submitted an unsupported question and
saw the server's refusal in Chrome at 375px and 1440px.

## Live commentary backend

- [x] Publish committed simulator and admin balls independently of asynchronous commentary.
- [x] Generate at most once per inserted ball and restrict model choices to verified delivery facts.
- [x] Fall back locally on missing configuration, provider failures, invalid output and timeouts.
- [x] Forward separate match-scoped commentary frames through Redis, preserving the ball sequence and replaying only balls.

Verified with PostgreSQL, Redis, two HTTP servers, native WebSocket clients,
a delayed fake LLM and mocked Groq responses. Tests covered late lines,
duplicate ball notifications, match isolation and reconnect recovery.

## Client live commentary

- [x] Show the first valid live line beneath its matching delivery by sequence number, including when over labels repeat.
- [x] Buffer early commentary until its ball arrives and keep received lines across reconnects. Only balls advance the replay cursor.
- [x] Keep feed ordering, scores and chat independent of commentary.

Verified with Vitest and jsdom using both arrival orders, duplicate and invalid
lines, feed sorting, interleaved chat and a reconnect with a buffered line.
