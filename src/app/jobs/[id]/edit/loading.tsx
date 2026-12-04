import { Container } from "@/components/layout/Container";
import { LoadingRegion, Skeleton } from "@/components/ui/Skeleton";

/**
 * 수정 화면을 불러오는 동안: 입력칸 모양.
 * 이 파일이 없으면 바깥의 [id]/loading.tsx(상세 모양)가 대신 보입니다.
 */
export default function Loading() {
  return (
    <Container size="narrow" className="flex flex-col gap-6 py-8 sm:py-12">
      <LoadingRegion label="공고를 불러오는 중">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <div className="flex flex-col gap-5 rounded-card border border-line bg-surface p-6 sm:p-8">
            <Skeleton className="h-11 w-full" />
            <div className="grid gap-5 sm:grid-cols-2">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
            <Skeleton className="h-80 w-full" />
          </div>
        </div>
      </LoadingRegion>
    </Container>
  );
}
