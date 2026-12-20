import { part, steps, notes, table } from "../../ui/guide";
import { guideDialog } from "../../ui/dialog";
import type { PatienceConfig } from "../../ui/patience";
import { freecellLayout } from "./layout";
import { desk } from "./desk";
import * as F from "./rules";

function rules() {
  guideDialog(
    "여덟 줄을 풀어 무늬별로 모으기",
    part(
      "기본 규칙",
      steps(
        "카드 52장이 모두 펴진 채로 여덟 줄에 깔립니다.",
        "펴진 카드는 <b>숫자가 하나 높고 색이 다른 카드 위</b>나 빈 줄, 빈 프리셀 칸으로 옮길 수 있습니다.",
        "오른쪽 위 모음 자리 네 곳에 무늬별로 <b>A부터 K까지</b> 차례대로 올립니다.",
        "52장을 모두 모음 자리에 올리면 성공입니다. 거의 모든 판을 풀 수 있습니다.",
      ),
    ) +
      part(
        "자리와 카드",
        table(
          ["프리셀 칸", "왼쪽 위 네 칸. 아무 카드나 <b>한 장씩</b> 잠시 놓아 둘 수 있습니다."],
          ["모음 자리", "무늬마다 한 곳씩, A부터 같은 무늬로 쌓습니다. 올린 카드는 내리지 않습니다."],
          ["빈 줄", "아무 카드나, 어떤 묶음이든 놓을 수 있습니다."],
          ["묶음 옮기기", "색을 번갈아 이어진 묶음은 한꺼번에 옮깁니다. 다만 한 장씩 옮겨서 될 만큼만: <b>(빈 프리셀 칸 + 1) × 2<sup>빈 줄 수</sup></b>장까지입니다. 빈 줄로 옮길 때는 그 줄은 세지 않습니다."],
          ["저절로 올리기", "더 이상 줄에서 받침으로 쓰일 일이 없는 카드는 저절로 모음 자리로 올라갑니다."],
          ["두 번 누르기", "카드를 두 번 누르면 모음 자리로, 갈 수 없으면 빈 프리셀 칸으로 보냅니다."],
        ),
      ) +
      part(
        "처음이라면",
        notes(
          "프리셀 칸은 아껴 쓰세요. 칸이 찰수록 한꺼번에 옮길 수 있는 장수가 줄어듭니다.",
          "빈 줄은 프리셀 칸보다 값집니다. 묶음을 옮길 수 있는 장수를 두 배로 늘려 줍니다.",
          "A와 2가 깊이 묻힌 줄부터 풀어 가세요.",
          "막히면 힌트를 누르세요. 끝까지 풀리는 길을 찾아 다음 한 수를 보여 줍니다.",
        ),
      ),
  );
}
export const freecellConfig: PatienceConfig<F.State, void> = {
  id: "freecell",
  title: "프리셀",
  en: "FREECELL",
  setup: () =>
    `<section class="featured"><div class="feature-copy"><h2>프리셀 <span>FreeCell</span></h2><button id="pc-start" class="primary">시작</button></div></section>`,
  read: () => undefined,
  create: (_, random) => F.createGame(F.randomDeal(random)),
  layout: freecellLayout,
  setting: desk,
  foundations: [0, 1, 2, 3].map((suit) => F.FOUNDATION + suit),
  canPick: F.canPick,
  move: F.move,
  refusal: (state, from, index, to) => F.refusal(state, from, index, to) ?? "그곳에는 놓을 수 없습니다.",
  undo: F.undo,
  autoTarget: F.autoTarget,
  hint(state) {
    const m = F.hint(state);
    return m ? { move: m, text: F.hintText(state, m) } : null;
  },
  later: (state) => state.auto,
  won: (state) => state.won,
  moves: (state) => state.moves,
  stuck: F.stuck,
  stats: (state) => [
    ["모은 카드", `${state.piles.slice(F.FOUNDATION, F.COLUMN).reduce((n, cards) => n + cards.length, 0)} / 52`],
  ],
  status: () => "색을 번갈아 내려 쌓고, 무늬별로 A부터 K까지 모으세요.",
  mode: () => "카드 52장 · 여덟 줄",
  rules,
};
