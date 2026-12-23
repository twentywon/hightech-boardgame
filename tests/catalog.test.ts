import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { games } from "../src/core/catalog";
import { UPDATES } from "../src/core/updates";

it("keeps the complete catalog available and every game ID unique", () => {
  expect(new Set(games.map((g) => g.en)).size).toBe(games.length);
  const titles = games.map((game) => game.name);
  expect(titles).toHaveLength(107);
  expect(titles).toEqual(expect.arrayContaining(["테트리스", "수박게임", "스네이크 게임", "평면축구", "중력축구", "루미큐브", "오목", "리버시", "러시안 룰렛", "인디언 포커", "훌라", "슬롯 카", "인형뽑기"]));
  for (const gone of ["스네이크", "과일 게임", "블록 내리기", "축구", "타일 러미", "블랙잭", "섯다", "세븐 포커", "텍사스 홀덤", "고스톱", "룰렛", "슬롯머신"]) {
    expect(titles).not.toContain(gone);
  }
});

it("has a preview and tabletop miniature for every game in the grid", () => {
  const expected = games.map(g => g.en.toLowerCase().replaceAll(" ", "-") + ".webp").sort();
  for (const folder of ["miniatures", "thumbs"]) {
    const files = readdirSync(`src/assets/${folder}`).filter(f => f.endsWith(".webp"));
    expect(files.sort()).toEqual(expected);
  }
});

for (const [category, label] of [["보드게임", "board"], ["카드게임", "card"], ["주사위게임", "dice"]]) {
  it(`ships a separate film for every ${label} game`, () => {
    const files = readdirSync("src/assets/openings");
    for (const game of games.filter(g => g.category === category)) {
      const id = game.en.toLowerCase().replaceAll(" ", "-");
      expect(files, game.name).toContain(id === "yacht-dice" ? "yacht.mp4" : id + ".mp4");
    }
  });
}

it("pairs every opening with its Korean title artwork", () => {
  const folder = "src/assets/opening-titles";
  const kinds = readdirSync("src/assets/openings").filter(f => f.endsWith(".mp4")).map(f => f.slice(0, -4));
  kinds.push("bowling");
  expect(readdirSync(folder).sort()).toEqual(kinds.map(k => k + ".svg").sort());
  for (const kind of kinds) {
    const id = kind === "yacht" ? "yacht-dice" : kind;
    const game = games.find(g => g.en.toLowerCase().replaceAll(" ", "-") === id);
    const svg = readFileSync(`${folder}/${kind}.svg`, "utf8");
    expect(svg).toContain(`aria-label="${game!.name}"`);
    expect(svg).toMatch(/data-corner="[tb][lr]"/);
  }
});

it("lists the online invitation, pause controls and lobby track in nonempty update entries", () => {
  expect(UPDATES.every((day) => day.items.length > 0 && day.items.every((item) => item.trim()))).toBe(true);
  const history = UPDATES.flatMap((day) => day.items).join(" ");
  expect(history).toMatch(/온라인 멀티[^]*4자리 코드/);
  expect(history).toContain("뒤로 가기를 누르면 일시정지");
  expect(history).toContain("Windows on the Square");
});
