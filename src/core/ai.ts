/** Engine profiles include legacy levels used by search evaluations and older result records. */
export const difficulties = [
  "beginner",
  "easy",
  "normal",
  "hard",
  "expert",
] as const;
export type Difficulty = (typeof difficulties)[number];
export const difficultyLabels = {
  beginner: "입문",
  easy: "쉬움",
  normal: "보통",
  hard: "어려움",
  expert: "전문가",
} as const;
/** New games expose only these strengths. Older saved choices move to the nearest one. */
export const aiLevels = ["easy", "normal", "hard"] as const;
export type AILevel = (typeof aiLevels)[number];
export const ONLINE_AI = "normal" as const;
export function playingLevel(value: unknown): AILevel {
  if (value === "beginner" || value === "easy") return "easy";
  if (value === "expert" || value === "hard") return "hard";
  return "normal";
}
export type ColorChoice = "black" | "white" | "random";
export interface AIOptions {
  difficulty: Difficulty;
  color: ColorChoice;
}
export const defaultAI: AIOptions = { difficulty: "normal", color: "black" };
export function normalizeAI(value: unknown): AIOptions {
  const s = value as Partial<AIOptions> | null;
  return {
    difficulty: playingLevel(s?.difficulty),
    color:
      s && ["black", "white", "random"].includes(s.color!) ? s.color! : "black",
  };
}
export function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
