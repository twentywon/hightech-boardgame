/** The wire carries only the preset index. Keep this order stable across builds. */
export const reactions = [
  { text: "👋", label: "인사" },
  { text: "👍", label: "최고" },
  { text: "👏", label: "박수" },
  { text: "😄", label: "웃음" },
  { text: "안녕하세요!" },
  { text: "멋진 수예요!" },
  { text: "잠시만요" },
  { text: "수고했어요!" },
] as const;
export const reactionDelay = 1600;
export const validReaction = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id >= 0 && id < reactions.length;
