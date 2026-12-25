import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Navigation } from "../src/components/Navigation";

it("renders decorative Lucide icons alongside accessible navigation labels", () => {
  const html = renderToStaticMarkup(<Navigation view="Live" select={() => {}} />);
  expect(html).not.toContain("Matches");
  expect(html).not.toContain("lucide-calendar-days");
  expect(html).toContain("lucide-radio");
  expect(html).toContain('aria-hidden="true"');
  expect(html).toContain(">Live</button>");
});
