export type SampleStory = {
  id: string;
  category: string;
  title: string;
  excerpt: string;
  illustration: "stadium" | "ball" | "bat";
  paragraphs: readonly string[];
};

// Editorial mock content only. Never used by scoring, Ask, or the simulator.
export const sampleStories: readonly SampleStory[] = [
  {
    id: "india-australia", category: "India vs Australia",
    title: "Two teams. A whole world of cricket.",
    excerpt: "The anticipation, the little contests, the conversations that carry on long after stumps. This is why we watch.",
    illustration: "stadium",
    paragraphs: [
      "Before a ball is bowled, a match already has a thousand stories. Fans compare their favourite players, debate the balance of the sides and imagine how the first over might unfold. This sample India vs Australia feature is about that feeling of possibility.",
      "Once play begins, the big picture gives way to smaller contests: a batter finding the gaps, a bowler changing the angle, a captain bringing a fielder a few steps closer. The scoreboard tells us what happened. Following the game ball by ball helps us appreciate how it happened.",
      "That is the idea behind Krikbuzz Live: a place to follow the action, talk cricket and make your own call on the next over. The teams and stories in this editorial section are illustrative; the live demo above has its own recorded match data."
    ]
  },
  {
    id: "middle-overs", category: "The tactical view",
    title: "The quiet art of the middle overs",
    excerpt: "Singles, field changes and the value of keeping the game moving.",
    illustration: "ball",
    paragraphs: [
      "A boundary is easy to notice. A well-judged single can be just as interesting. In the middle overs, batters look for gaps while bowlers adjust their pace and length to make clean scoring harder.",
      "Watch the field between deliveries. A fielder moving back may open a single; one coming into the ring may invite a shot over the top. Each change asks a new question of the batter.",
      "For this sample India vs Australia preview, the invitation is simple: look beyond the highlight. Follow a full over and notice how each delivery sets up the next."
    ]
  },
  {
    id: "new-ball", category: "From the crease",
    title: "A new ball. A fresh conversation.",
    excerpt: "Why the opening exchanges deserve your full attention.",
    illustration: "bat",
    paragraphs: [
      "The opening exchanges are a negotiation. A batter gets a feel for the surface and the bounce; a bowler searches for a length that draws an uncertain response.",
      "A leave, a defensive stroke and a dot ball can all add to that conversation. Watch where the batter meets the ball, and whether the bowler changes the line after a confident shot.",
      "This illustrative India vs Australia story is a viewing guide, not a prediction or a report. The pleasure is in watching the contest develop rather than deciding its outcome before it begins."
    ]
  },
  {
    id: "cover-drive", category: "Cricket, explained",
    title: "There’s a story behind every cover drive",
    excerpt: "Timing, balance and the shot that makes a whole stand lean forward.",
    illustration: "bat",
    paragraphs: [
      "The cover drive is one of cricket’s most recognisable sights: a full delivery, a balanced stride and the ball travelling through the off side. Its appeal lies as much in the timing as in the distance it covers.",
      "The same shot also carries a decision. Is the delivery full enough? Is there room to play it? A batter who waits for the right ball can make the stroke look effortless, even though the judgement behind it is anything but simple.",
      "As you follow this sample India vs Australia editorial, enjoy the technique without mistaking it for a live highlight. Actual deliveries, outcomes and commentary belong to the match centre above."
    ]
  }
];
