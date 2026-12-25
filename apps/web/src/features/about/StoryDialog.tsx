import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import type { SampleStory } from "./sampleStories";

export function StoryDialog({ story, close }: { story: SampleStory; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="cricket-story-dialog" aria-labelledby="sample-story-title" onClose={close}>
    <div className="story-dialog-top">
      <p>Sample editorial · India vs Australia</p>
      <button type="button" className="quiet" onClick={() => { dialog.current?.close(); close(); }}>
        <X size={16} aria-hidden="true" /> Close story
      </button>
    </div>
    <article>
      <p className="story-category">{story.category}</p>
      <h2 id="sample-story-title">{story.title}</h2>
      <p className="story-standfirst">{story.excerpt}</p>
      {story.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
    </article>
  </dialog>;
}
