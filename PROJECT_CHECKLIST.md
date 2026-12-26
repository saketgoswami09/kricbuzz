# Krikbuzz Live

## Navbar Ask match sheet — verification deferred

Move Ask match from the lower-page accordion into the masthead. Its source now
uses a native modal dialog rendered outside the sticky header: a rounded mobile
bottom sheet with a dimmed backdrop, grab-handle treatment, close control,
four suggested-question rows, custom-question input and an arrow submit button.
Desktop uses a centered dialog. The existing HTTP request, validation, pending,
answer/refusal and error handling remain in the Ask component. Closing uses the
native dialog close/Escape path and restores focus to the navigation trigger.

Suggestions use the existing API's supported top-scorer, current run-rate,
current-score and last-batter questions. The mockup's unsupported chase and
next-batter prompts are not added to the server. No server contract changes,
test runs, typechecks, builds, browser checks or service startups were performed.

- [ ] Review the bottom sheet and masthead spacing at narrow mobile sizes.
- [ ] Verify native dialog focus containment, close/Escape and trigger focus return.
- [ ] Verify question submission, answers/refusals, errors and pending-state controls.
- [ ] Run client checks when the user requests final verification.

Source: `apps/web/src/features/ask/AskMatch.tsx`, new
`apps/web/src/features/ask/askMatch.css`, `apps/web/src/app/MatchCentre.tsx`
and `apps/web/src/app/mobile.css`.

## Mobile Figma implementation — verification deferred

The five supplied mobile frames have been applied to the UI source in order:
scorecard, batting leaderboard, chat, commentary/context and the editorial
dashboard. Shared changes add a white mobile section-navigation row, put the
four match tabs directly beneath the score, remove the fixed bottom navigation
on small screens and move the sample fixture disclosure below the match panels.
The existing photos, fonts, account flows, fan standings and predictions remain.

The new batting leaderboard reuses the scorecard's recorded runs and boundary
counts for the displayed innings pair. Balls-faced figures and not-out markers
from the mockups are not supplied or inferred. No server scoring, simulator,
API or WebSocket code is changed by this mobile UI work.

Per the user's explicit request, no tests, typechecks, builds, browser checks or
service startups were run for this change. Earlier verification notes below
describe previous UI versions and do not verify this mobile implementation.

- [ ] Review all five mobile layouts, long names, table wrapping and photo crops.
- [ ] Check keyboard/tab navigation, screen-reader labels and article/account dialogs.
- [ ] Review desktop presentation after the shared component changes.
- [ ] Run focused client tests, typechecks and the production build when requested.

Primary source files: `apps/web/src/app/mobile.css`,
`components/MobileSectionNavigation.tsx`, `features/scorecard/battingCards.ts`,
`features/scorecard/BattingLeaderboard.tsx`, and the existing match tabs,
scorecard, fan leaderboard, chat and commentary components under `apps/web/src`.

## Live navigation, typography and photography

- [x] Open the match centre directly on Live. Remove the Matches tab, match list page and unused list of match IDs from client state. The client still reads `GET /api/matches` to select the requested match.
- [x] Show Live as the only desktop header section. Keep Live, Chat, Ranks and Scorecard in mobile navigation and the four match detail tabs on desktop.
- [x] Keep the live score above the six sample fixtures and results. Fans can expand the sample carousel and browse with arrows, keyboard or swipes.
- [x] Serve Inter locally for commentary and controls, and Barlow Condensed for match titles, scores and story headlines. Use tabular numerals for changing scores.
- [x] Use four supplied JPEGs for the editorial cards. Match images by filename in [the image folder](apps/web/src/assets/images/README.md), with SVG fallbacks for missing artwork, player portraits and team crests.
- [x] Verify the latest web changes with `npm.cmd test --workspace @krikbuzz/web` (137 tests across 13 files) and `npm.cmd run build --workspace @krikbuzz/web` (TypeScript and Vite). The build includes both fonts and all four photos.
- [ ] Review the updated typography, photo crops and navigation in a browser at 320px, 375px and 1440px. Check for clipped text and horizontal overflow.

## Below-match about and sample editorial

- [x] Add the second-reference layout below the match panels and Ask: a lead story, smaller editorial features, an About Krikbuzz Live section and a cricket sidebar.
- [x] Use India and Australia throughout the new mock stories and fixtures, with explicit sample labels and no fabricated live scores, results or dates. The actual demo match keeps its recorded teams and data.
- [x] Provide four complete local sample articles in accessible native dialogs. The cards use the supplied photos with cricket illustrations as fallbacks.
- [x] Connect the community and prediction prompts to the existing login/chat and leaderboard/prediction flows.
- [x] Verify layouts at 320px, 375px and 1440px without horizontal page overflow. Verify article keyboard opening, Escape and focus return, a scrollable narrow-screen dialog, login focus return and prediction navigation.

Verified with all 136 client tests, both workspace typechecks and the production
web build. The new unit coverage checks section placement, mock/live separation,
India/Australia copy, complete article opening/closing without HTTP requests and
community/prediction callbacks. Existing match features remain covered by their
client suites. No server or match-state changes were needed.

This addition changes `apps/web/src/app/MatchCentre.tsx` and adds
`apps/web/src/features/about/{CricketAbout.tsx,StoryCard.tsx,StoryDialog.tsx,sampleStories.ts,cricketAbout.css}`
and `apps/web/test/cricketAbout.test.tsx`.

## Figma reference UI refinement

- [x] Apply the supplied charcoal-and-lime reference to the existing React match centre: real team pairing, two-team score panel, chase equation and match tabs.
- [x] Give the latest matched commentary visual emphasis, retain over grouping and expandable history, and preserve pause/resume, sort, highlights and New commentary controls.
- [x] Keep sample fixtures behind a labeled disclosure and remove their forecast presentation. Keep all sample fixture source data separate from the live match.
- [x] Show cycle-relative 1st/2nd innings labels while retaining internal innings IDs in predictions and replay. Omit unavailable targets and run rates.
- [x] Show recorded last-delivery players and current-over outcomes without inferring the next pair or adding player figures or win probabilities.
- [x] Verify populated layouts at 320px, 375px and 1440px, with no horizontal page overflow. Inspect the browser accessibility tree and check keyboard tab arrows/Home, commentary pause/resume, highlights, over expansion, the sample disclosure and login Escape/focus return.
- [ ] Complete a full assistive-technology screen-reader audit; browser accessibility-tree inspection is not a screen-reader certification.

Verification: all 133 client tests passed, both workspace typechecks passed,
and the production web build passed. The API and existing simulator were run
against the local PostgreSQL/Redis data for browser checks. No server, scoring,
simulator, API contract or WebSocket-format changes were made.

Data limitation: player names on a persisted ball describe that delivery.
They do not reliably expose the next active pair or next bowler. The context
panel therefore says Last delivery and clears player names at innings transitions.

Changed UI files: `app/MatchCentre.tsx`, `app/MatchTabs.tsx`,
`components/Brand.tsx`, `features/scorecard/ScoreCard.tsx`,
`features/scorecard/MatchCarousel.tsx`, new `features/scorecard/MatchContext.tsx`,
`features/scorecard/matchCards.css`, `features/commentary/BallFeed.tsx`,
`features/commentary/CommentaryOver.tsx`, `features/commentary/Delivery.tsx`,
`features/commentary/commentary.css`, `features/predictions/PredictionPanel.tsx`,
`match/presentation.ts` and `styles.css` (all under `apps/web/src`).
Regression coverage lives in `apps/web/test/{MatchCentre,scoreHeader,matchCarousel,commentary,predictions,matchContext}.test.tsx`.

## Project brief status

Reviewed against the repository on 25 December 2026. Checked items identify
implemented functionality; they do not by themselves establish production
availability or a guarantee under all network and failure conditions. The
sections below retain earlier, dated-by-context verification notes.

### Mandatory requirements

- [x] M1: Signup, login, persistent sessions and server-enforced fan/admin roles; the simulation endpoint requires an admin.
- [x] M2: Persist sequenced deliveries and derive runs, wickets, legal overs and run rate from the ball history. The demo simulator schedules ticks every 2.75 seconds and loops through innings.
- [ ] M2 operational: Deploy and supervise the demo, PostgreSQL and Redis, and verify continuous operation and the three-second delivery cadence over an extended run. The simulator is a separate process and outages or slow transactions can interrupt the cadence.
- [x] M3 implementation: Match-scoped WebSocket fan-out and ordered ball replay from the last consecutive sequence; Redis supports multiple servers.
- [ ] M3 live evaluation: Run the 50-client, sub-second and reconnect checks against the deployed live link. The documented one- and two-server results below are loopback measurements, not internet-facing results.
- [x] M4 backend and prediction UI: Enforce one prediction per fan and over, lock on the first delivery, and score completed overs with 10/3/0 points.
- [x] M4 live leaderboard: Keep the initial fetch, refresh after six persisted legal deliveries in the same innings and over, and refresh on WebSocket reconnect even without new replayed balls. Suppress duplicate over refreshes and coalesce overlapping requests without publishing stale responses.
- [x] M5 implementation: Match-scoped live chat, persistent approved messages, Redis rate limiting and moderation with a 422 rejection.
- [ ] M5 production AI: Configure and verify the moderation provider in the deployment. Without it, or on provider failure, moderation falls back to a local word list.
- [x] M6 implementation: Schedule commentary independently after ball commit and answer supported questions using SQL-derived facts, refusing unsupported questions. Provider output is restricted to verified phrasings, with local fallback.
- [ ] M6 production AI: Configure and verify the provider for commentary and questions in the deployed server and simulator. Commentary is live only and can be lost on process or Redis failure; the fallback is not AI-generated.
- [x] M7 implementation: Responsive match UI, loading/empty/error states and accessibility basics are present, with client tests.
- [ ] M7 verification: Audit the current UI with keyboard navigation and a screen reader on mobile and desktop; address any issues found.

### Good to have and bonus

- [x] G1: Redis pub/sub supports two WebSocket servers; prior tests exercised two local processes and cross-server reconnects.
- [ ] G1 production: Verify two-instance operation and recovery in the deployed environment.
- [ ] G2: Generate an AI innings summary with three highlights when an innings ends.
- [ ] Bonus: Wicket push notifications.
- [ ] Bonus: Installable PWA with an offline scorecard. The existing disconnected state retains an already loaded score in memory, but is not an offline PWA.
- [ ] Bonus: Voice input for Ask the match.

### Engineering and evaluation readiness

- [x] Contract and unit test suites, setup and operational documentation, migrations, and delivery test scripts exist.
- [ ] Re-run the full integration suite with PostgreSQL and Redis available, then run the delivery and soak checks in the target environment.
- [ ] Establish a public live link and verify deployment, monitoring, restarts, secrets and HTTPS before evaluation.
- [ ] Prepare the walkthrough of replay, SQL-grounded AI answers and scaling bottlenecks. The supplied brief ends mid-sentence after “what breaks first at”, so its intended scale is unspecified.

The latest web run passed all 137 tests and the production build. The earlier
full workspace run reported 86 server tests passed, 98 failed and 16 skipped
when PostgreSQL refused connections at `127.0.0.1:54321`. Server integration
verification remains open.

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

### Local WebSocket delivery

- [x] All connected clients received each ball within 1,000 ms in two local runs of `npm run test:delivery`.

Each run used one loopback server, 50 native WebSocket clients, PostgreSQL
16.16 and Redis 7.4.12. Of eight simulator ticks per run, six had 50 clients
connected and two had 49. One client reconnected with `since=4`, replayed
5 and 6, then received 7 and 8 live. All 50 clients received sequences 1–8
with zero gaps, duplicates or out-of-order balls in each run.

| Run | Live receipts | Commit acknowledgment to receipt p95 | Live max | Tick start to live receipt max | Reconnect to both replays |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 398 | 14.39 ms | 15.13 ms | 89.61 ms | 3.23 ms |
| 2 | 398 | 5.89 ms | 6.15 ms | 39.51 ms | 3.58 ms |

### Two-server WebSocket delivery

- [x] All 996 live receipts across two runs of `npm run test:delivery:distributed` arrived within 1,000 ms of PostgreSQL commit acknowledgment.

Two local Node.js 26.13.1 server processes shared PostgreSQL 16.16 and Redis
7.4.12. One simulator wrote ten balls per isolated match on a three-second
schedule. Each run had 25 clients per server for balls 1–6, then 24 on A and
25 on B for 7–8. One client resumed on B with `since=6`, replayed 7–8 and
received 9–10 live, bringing B to 26 clients. All 50 received sequences 1–10
exactly once in order in both runs.

| Run | A port | B port | A live p95 / max (246 receipts) | B live p95 / max (252 receipts) | Combined live p95 / max | Reconnect to both replays |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 59596 | 59593 | 4.65 / 4.90 ms | 4.57 / 4.85 ms | 4.60 / 4.90 ms | 4.15 ms |
| 2 | 53423 | 53420 | 14.51 / 16.01 ms | 13.73 / 15.68 ms | 14.26 / 16.01 ms | 3.57 ms |

## M4 predictions and leaderboard backend

- [x] Validate fan sessions, innings, zero-indexed overs and the three run buckets.
- [x] Enforce one prediction per fan, match, innings and over in PostgreSQL.
- [x] Reject submissions after the first persisted delivery, including illegal deliveries.
- [x] Award 10, 3 or 0 points after six legal deliveries using bat runs and extras.
- [x] Rank fans by total points, then ascending user ID, within each match.
- [x] Keep repeated simulator cycles separate and clear predictions on match reset.

Verified with PostgreSQL, Vitest and Supertest, including concurrent submissions
and a first delivery committing while a submission waits for the match lock.

## Client live leaderboard

Verified with 108 focused client tests across leaderboard, match subscription,
MatchCentre, predictions, chat, commentary and auth. Leaderboard cases cover
initial loading, partial history, six legal deliveries, wides and no-balls,
innings/over isolation, duplicate replay, reconnect with and without new balls,
coalesced requests, stale successes and failures, and cleanup while pending.
Both workspace typechecks and the production web build passed. The full suite
was deferred until the feature batch is complete; deployed behavior was not
evaluated in this change.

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

## T20 match structure and sample squads

- [x] Persist both team names and assign the batting and bowling sides for each innings.
- [x] End innings at 120 legal balls or 10 counted wickets and finish a chase immediately on reaching the target.
- [x] Derive both scores, the chase equation, run rates and the result from saved deliveries. Show the completed pair until the next opening delivery.
- [x] Keep the demo live with consecutive ball sequences and unique innings and over identities for predictions.
- [x] Use opposing sample squads, replace dismissed batters and recover player availability after restarts. Reset the lineup for each innings.
- [x] Display both teams and scores, the target, runs and balls remaining, required rate and result on the dashboard.

Verified with 118 focused tests, the full suite of 178 server and 86 web
tests, both workspace typechecks and the production web build. Regression
cases covered ties, wins by runs and wickets, illegal deliveries, a level
score during an active chase, restart recovery and prediction isolation.

Migration `0006_match_teams` preserved the non-player fields of the first
2,872 local demo balls. After switching runners, a check of 2,917 rows across
24 innings confirmed consecutive sequences, squad membership and batting
order. A live WebSocket subscription then received three consecutive balls
with the new names.

## Strike rotation and free hits

- [x] Track both ends using the batting squad and replace a dismissed striker from the remaining order.
- [x] Rotate for odd completed runs and again after six legal deliveries. Exclude the automatic wide or no-ball penalty from rotation.
- [x] Carry a free hit through repeated wides and no-balls, clear it on a legal ball or innings change and count only run-outs on protected deliveries.
- [x] Recover the pair, dismissal history and pending free hit from PostgreSQL, including a legacy no-ball followed by a wide.
- [x] Show the striker, partner and free-hit label in the feed and use the recorded striker and counted wickets in live commentary.

Verified migration `0007_strike_and_free_hit`, 151 focused server tests,
53 focused web tests, both typechecks and the production web build.
Integration tests covered restarts, HTTP history, WebSocket replay, live
commentary and prediction locking. The local demo resumed at sequence 5311
and switched strike after a single at the start of innings 44.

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
- [x] Answer “Who is the top scorer?” with every current innings leader and their batting runs. Refuse when there are no batting runs or a score cannot be verified.
- [x] Refuse unsupported questions and missing delivery facts before calling Groq.
- [x] Accept only verified answer phrasings and fall back to a SQL-derived answer on provider failure.

Verified with PostgreSQL, Vitest and Supertest using an injected fake and mocked
Groq HTTP responses. Tests covered match isolation, innings changes, illegal
deliveries, malformed input, timeouts, rate limits and invented claims.
Top scorer tests covered ties, extras, runs off a no-ball, reused innings
numbers, missing batter names and rejection of an unsupported model claim.

## Client chat

- [x] Prompt guests to log in and let signed-in fans send trimmed messages with a Bearer token.
- [x] Count remaining Unicode code points and enforce the 1–500 limit before sending.
- [x] Clear the draft on success, retain it on moderation, rate-limit and availability failures, and return to the guest prompt on session expiry.
- [x] Render live chat from WebSocket events only and ignore duplicate IDs in the retained messages.

Verified with Vitest and jsdom, including an event arriving before the empty
201 response, separate messages with identical text, and reconnects without chat replay.

## Client match questions

- [x] Let guests submit a question or choose a README example without a Bearer token.
- [x] Submit “Who is the top scorer?” in one click and display the returned answer, verified with Vitest and jsdom.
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

- [x] Match the first valid live line to its delivery by sequence number, including when over labels repeat. Show the players and commentary together without repeating the player names.
- [x] Buffer early commentary until its ball arrives and keep received lines across reconnects. Only balls advance the replay cursor.
- [x] Keep feed ordering, scores and chat independent of commentary.
- [x] Group deliveries by innings and over, with the active over open and earlier overs expandable.
- [x] Highlight the latest matched server line across over changes and show free hits, extras and counted wickets.
- [x] Preserve the reading position away from the live end and offer New commentary in both sort orders.
- [x] Let fans pause and resume manually, see how many deliveries arrived while paused and filter to boundaries and wickets while retaining full over totals.

Verified with Vitest and jsdom using both arrival orders, duplicate and invalid
lines, feed sorting, interleaved chat and a reconnect with a buffered line.
Focused MatchCentre and commentary tests also covered over expansion, delayed
lines across over changes and simulated scrolling. Web typecheck and production build passed.
