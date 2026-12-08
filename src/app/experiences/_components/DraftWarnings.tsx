import { CircleAlert } from "lucide-react";

/** 후처리가 찾은 확인 사항 (이력서에 없는 숫자·도구, 근거 없음). AI 초안으로 만든 경험의 수정 화면에서 씀 */
export function DraftWarnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  return (
    <div
      role="note"
      className="flex gap-2.5 rounded-control border border-needs-check/25 bg-needs-check-soft p-3 text-sm"
    >
      <CircleAlert
        className="mt-0.5 size-4 shrink-0 text-needs-check"
        aria-hidden
      />
      <ul className="flex flex-col gap-1 text-fg">
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </div>
  );
}
