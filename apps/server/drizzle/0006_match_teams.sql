ALTER TABLE "matches" ADD COLUMN "team1" text DEFAULT 'Mumbai Mariners' NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "team2" text DEFAULT 'Delhi Falcons' NOT NULL;
--> statement-breakpoint
-- The original demo recorded the batting position and bowling rotation in the names.
WITH squads AS (
  SELECT ARRAY[
    'Aarav Mehta', 'Rohan Shah', 'Ishan Kale', 'Dev Patel', 'Manav Joshi', 'Yash Desai',
    'Kunal Rao', 'Nikhil Naik', 'Sahil More', 'Aditya Sen', 'Om Bhat'
  ] AS mumbai, ARRAY[
    'Kabir Singh', 'Arjun Khanna', 'Neel Verma', 'Rahul Sethi', 'Sameer Gill', 'Varun Anand',
    'Vikram Rao', 'Ankit Nair', 'Rishi Das', 'Mohit Jain', 'Aman Malik'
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
