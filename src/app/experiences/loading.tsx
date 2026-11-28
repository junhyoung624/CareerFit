import { Container } from "@/components/layout/Container";
import {
  LoadingRegion,
  Skeleton,
  SkeletonText,
} from "@/components/ui/Skeleton";

/** 경험 목록을 불러오는 동안: 제목 + 카드 4개 모양 */
export default function Loading() {
  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <LoadingRegion label="경험 목록을 불러오는 중">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-4 w-48" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <div
                key={i}
                className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 sm:p-6"
              >
                <Skeleton className="h-5 w-2/3" />
                <SkeletonText lines={2} />
              </div>
            ))}
          </div>
        </div>
      </LoadingRegion>
    </Container>
  );
}
