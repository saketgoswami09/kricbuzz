ALTER TABLE "matches" ADD COLUMN "team1" text DEFAULT 'Mumbai Mariners' NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "team2" text DEFAULT 'Delhi Falcons' NOT NULL;
--> statement-breakpoint
-- The original demo recorded the batting position and bowling rotation in the names.
WITH squads AS (
  SELECT ARRAY[
    'Rohit Sharma', 'Ishan Kishan', 'Suryakumar Yadav', 'Tilak Varma', 'Hardik Pandya', 'Tim David',
    'Nehal Wadhera', 'Piyush Chawla', 'Jasprit Bumrah', 'Gerald Coetzee', 'Akash Madhwal'
  ] AS mumbai, ARRAY[
    'David Warner', 'Prithvi Shaw', 'Mitchell Marsh', 'Rishabh Pant', 'Tristan Stubbs', 'Axar Patel',
    'Abishek Porel', 'Kuldeep Yadav', 'Ishant Sharma', 'Khaleel Ahmed', 'Mukesh Kumar'
  ] AS delhi
)
UPDATE balls SET
  batter = COALESCE(
    (CASE WHEN innings % 2 = 1 THEN mumbai ELSE delhi END)[substring(batter FROM '^Demo Batter ([1-9]|1[01])$')::int],
    batter
  ),
  bowler = COALESCE(
    (CASE WHEN innings % 2 = 1 THEN delhi ELSE mumbai END)[6 + substring(bowler FROM '^Demo Bowler ([1-5])$')::int],
    bowler
  )
FROM squads
WHERE match_id = 'demo' AND (batter LIKE 'Demo Batter %' OR bowler LIKE 'Demo Bowler %');
