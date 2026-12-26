-- Preserve custom pairings and all match history, including the active innings.
UPDATE "matches" SET "team1" = 'India', "team2" = 'Australia'
WHERE "id" = 'demo' AND "team1" = 'Mumbai Mariners' AND "team2" = 'Delhi Falcons';
