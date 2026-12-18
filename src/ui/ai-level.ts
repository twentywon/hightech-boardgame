import { aiLevels, difficultyLabels, type AILevel } from "../core/ai";

/** The select is also the source for the shared illustrated choice buttons. */
export function levelField(id: string, selected: AILevel = "normal") {
  return `<label id="${id}-field">AI 난이도<select id="${id}">
    ${aiLevels.map(d => `<option value="${d}" ${d === selected ? "selected" : ""}>${difficultyLabels[d]}</option>`).join("")}
  </select></label>`;
}
