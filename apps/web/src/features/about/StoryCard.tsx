import { ArrowUpRight } from "lucide-react";
import stadium from "../../stadium.svg";
import ball from "../../assets/ball.svg";
import bat from "../../assets/bat.svg";
import { imageFor } from "../../assets/images";
import type { SampleStory } from "./sampleStories";

const illustrations = { stadium, ball, bat };

export function StoryCard({ story, variant, open }: {
  story: SampleStory; variant: "lead" | "compact" | "feature";
  open: (story: SampleStory) => void;
}) {
  const photo = imageFor(story.id);
  return <article className={`cricket-story cricket-story--${variant}`} data-art={story.illustration} data-photo={!!photo}>
    <img className="story-art" src={photo ?? illustrations[story.illustration]} alt="" aria-hidden="true"
      width={story.illustration === "stadium" ? 500 : 120}
      height={story.illustration === "stadium" ? 220 : 120} loading="lazy" />
    <button type="button" className="story-open" aria-label={`Read sample story: ${story.title}`} onClick={() => open(story)}>
      <span className="story-category">{story.category}</span>
      <h3>{story.title}</h3>
      {variant !== "compact" && <p>{story.excerpt}</p>}
      <span className="story-byline">Sample story <span>Read story <ArrowUpRight size={14} aria-hidden="true" /></span></span>
    </button>
  </article>;
}
