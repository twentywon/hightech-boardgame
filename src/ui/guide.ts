import { gameGuides } from "./game-guides";

/** Shared markup for game rule descriptions and reference tables. */
export const part = (title: string, body: string) => `<h3>${title}</h3>${body}`;
/** Numbered steps, for what happens in order. */
export const steps = (...items: string[]) => `<ol>${items.map((item) => `<li>${item}</li>`).join("")}</ol>`;
/** Loose points, for advice and remarks. */
export const notes = (...items: string[]) => `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
/** A two-column table: a term and what it means. */
export const table = (...rows: [string, string][]) =>
  `<dl class="piece-moves">${rows.map(([term, text]) => `<dt>${term}</dt><dd>${text}</dd>`).join("")}</dl>`;

/** Only game instructions use this layout. Results, missions and release notes keep their own content. */
export function shownGuide(html: string, game: string) {
  const guide = gameGuides[game];
  if (!guide) return html;

  // Keep the original tables (including scores calculated by a game's rules) behind their headings.
  const sections = new Map(
    [...html.matchAll(/<h3>(.*?)<\/h3>(.*?)(?=<h3>|$)/gs)].map(([, title, body]) => [title, body]),
  );
  const details = (guide.reference ?? []).map((heading) => {
    const body = sections.get(heading);
    return body ? `<details><summary>${heading}</summary>${body}</details>` : "";
  }).join("");

  return `<p class="guide-goal"><b>목표</b>${guide.goal}</p>
    <div class="guide-how">
      <section>${part("기본 규칙", steps(...guide.rules))}</section>
      ${guide.controls?.length ? `<section>${part("조작법", notes(...guide.controls))}</section>` : ""}
    </div>${details}`;
}
