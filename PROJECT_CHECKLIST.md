# Krikbuzz Live

## Demo match centre

- [x] Load the demo match and its delivery history over HTTP before subscribing to live balls.
- [x] Display the current innings, score, overs and run rate from deliveries, including at simulator restarts.
- [x] Show the current over and a mobile ball-by-ball feed with sequence numbers, outcomes and players.
- [x] Show loading, empty, retry, disconnected and reconnecting states while retaining the last received score during interruptions.
- [x] Resume from the last consecutive sequence, ignore duplicates and recover missed balls in order.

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
