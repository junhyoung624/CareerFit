import { orderedSampleJobs } from "@/lib/jobs/samples";
import { JOB_CATEGORY_LABELS } from "@/types/job-category";
import { SampleJobButtons } from "./SampleJobButtons";

/**
 * 예시 공고 고르기 (서버 컴포넌트).
 * 예시 본문은 서버 전용 파일에 있으므로, 여기서 제목·회사 등 보여줄 값만 골라 버튼에 넘깁니다.
 */
export function SampleJobSection({
  jobCategory,
}: {
  /** 내 직군과 같은 예시를 맨 앞에 */
  jobCategory: string | null;
}) {
  const samples = orderedSampleJobs(jobCategory).map((job) => ({
    id: job.id,
    categoryLabel: JOB_CATEGORY_LABELS[job.category],
    title: job.title,
    company: job.company,
  }));

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium text-fg">예시 공고로 체험하기</p>
        <p className="text-sm text-fg-muted">
          가상의 회사·공고예요. 내 공고에 추가되고, 언제든 지울 수 있어요.
        </p>
      </div>
      <SampleJobButtons samples={samples} />
    </div>
  );
}
