/** Player-facing highlights, newest first. */
export interface UpdateDay {
  date: string;
  items: string[];
}

export const UPDATES: UpdateDay[] = [
  {
    date: "2026-12-17",
    items: [
      "게임 중 뒤로 가기를 누르면 일시정지 메뉴가 열립니다.",
      "요트 다이스는 고른 순서대로 왼쪽부터 주사위를 보관하고, 도둑잡기는 조커까지 패를 섞습니다.",
      "금화 쟁탈전의 공격 간격은 0.6초입니다. 검에 맞으면 착지 후 0.5초까지 무적입니다.",
      "두더지 잡기·인형뽑기·농구는 오락실로 옮기고, 물 나누기·인디언 포커 배경은 간결하게 바꿨습니다.",
      "인디언 포커가 돌아왔습니다. 첫 화면에서 재즈 트리오의 ‘Windows on the Square’를 들을 수 있습니다.",
    ],
  },
  {
    date: "2026-11",
    items: [
      "낚시·배드민턴·축구 등 새 게임과 포켓볼 나인볼 규칙을 추가했습니다.",
      "같은 와이파이에서 방장의 QR 코드로 게임에 참가할 수 있습니다.",
    ],
  },
];
