# Krikbuzz Live

## Demo match centre

- [x] Load the demo match and its delivery history over HTTP before subscribing to live balls.
- [x] Display the current innings, score, overs and run rate from deliveries, including at simulator restarts.
- [x] Show the current over and a mobile ball-by-ball feed with sequence numbers, outcomes and players.
- [x] Show loading, empty, retry, disconnected and reconnecting states while retaining the last received score during interruptions.
- [x] Resume from the last consecutive sequence, ignore duplicates and recover missed balls in order.

Verified with Vitest, both workspace typechecks, the production web build,
mobile and desktop browser checks, and a reconnect against the local simulator.

This checklist covers the demo match centre only. No project-wide task list
or weighting was available to calculate overall progress.
