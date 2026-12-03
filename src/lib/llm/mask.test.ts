import { describe, expect, it } from "vitest";
import { MASK, maskPersonalInfo } from "./mask";

describe("maskPersonalInfo", () => {
  it("이메일을 가린다", () => {
    expect(
      maskPersonalInfo("연락처: hong.gildong+cv@example.co.kr 입니다"),
    ).toBe(`연락처: ${MASK.email} 입니다`);
  });

  it.each([
    "010-1234-5678",
    "010 1234 5678",
    "01012345678",
    "(010) 1234-5678",
    "02-123-4567",
    "031-1234-5678",
    "070-1234-5678",
    "+82 10-1234-5678",
  ])("전화번호 %s를 가린다", (phone) => {
    expect(maskPersonalInfo(`Tel. ${phone} (평일)`)).toBe(
      `Tel. ${MASK.phone} (평일)`,
    );
  });

  it("연도·기간·숫자는 건드리지 않는다", () => {
    const text =
      "2019-2023 재직, 매출 1,234,000원, 버전 1.20.3, 사번 1012345678";
    expect(maskPersonalInfo(text)).toBe(text);
  });

  it("알려준 이름만 가린다", () => {
    expect(
      maskPersonalInfo("홍길동 / 프론트엔드 개발자, 팀장 김철수", {
        names: ["홍길동"],
      }),
    ).toBe(`${MASK.name} / 프론트엔드 개발자, 팀장 김철수`);
  });

  it("긴 이름부터 가린다", () => {
    expect(
      maskPersonalInfo("홍길동 (길동)", { names: ["길동", "홍길동"] }),
    ).toBe(`${MASK.name} (${MASK.name})`);
  });

  it("빈 이름·1글자 이름·정규식 특수문자는 안전하게 처리한다", () => {
    expect(maskPersonalInfo("김 과장", { names: ["", null, "김"] })).toBe(
      "김 과장",
    );
    expect(maskPersonalInfo("J.Kim 작성", { names: ["J.Kim"] })).toBe(
      `${MASK.name} 작성`,
    );
    expect(maskPersonalInfo("JxKim 작성", { names: ["J.Kim"] })).toBe(
      "JxKim 작성",
    );
  });
});
