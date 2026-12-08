import { describe, expect, it } from "vitest";
import {
  appendToWork,
  SUPPLEMENT_MAX_LENGTH,
  supplementSchema,
  WORK_MAX_LENGTH,
} from "./supplement";

const ID = "6f1c2b9e-3a4d-4c5e-8f60-7a8b9c0d1e2f";

describe("appendToWork", () => {
  it("한 일이 비어 있으면 보충 내용만 넣는다", () => {
    expect(appendToWork(null, "Zustand로 로그인 상태 관리")).toBe(
      "Zustand로 로그인 상태 관리",
    );
    expect(appendToWork("  ", "Zustand로 로그인 상태 관리")).toBe(
      "Zustand로 로그인 상태 관리",
    );
  });

  it("기존 내용 뒤에 줄을 바꿔 덧붙이고, 원래 내용은 그대로 둔다", () => {
    expect(appendToWork("React로 화면 구현\n", "  Zustand로 상태 관리 ")).toBe(
      "React로 화면 구현\nZustand로 상태 관리",
    );
  });

  it("합친 길이가 제한을 넘으면 null (잘라서 저장하지 않음)", () => {
    const full = "가".repeat(WORK_MAX_LENGTH - 5);
    expect(appendToWork(full, "12345")).toBeNull(); // 줄바꿈 1자 때문에 1자 초과
    expect(appendToWork(full, "1234")).toHaveLength(WORK_MAX_LENGTH);
  });
});

describe("supplementSchema", () => {
  it("정상 입력은 앞뒤 공백을 지우고 통과", () => {
    expect(
      supplementSchema.parse({ experienceId: ID, text: "  배포 자동화 " }),
    ).toEqual({ experienceId: ID, text: "배포 자동화" });
  });

  it("공백만 입력하면 거부", () => {
    expect(
      supplementSchema.safeParse({ experienceId: ID, text: "   " }).success,
    ).toBe(false);
  });

  it("너무 길거나 경험을 고르지 않으면 거부", () => {
    expect(
      supplementSchema.safeParse({
        experienceId: ID,
        text: "가".repeat(SUPPLEMENT_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
    expect(
      supplementSchema.safeParse({ experienceId: "", text: "배포" }).success,
    ).toBe(false);
  });
});
