import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Container } from "@/components/layout/Container";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { EvidenceQuote } from "@/components/ui/EvidenceQuote";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
  LoadingRegion,
  Skeleton,
  SkeletonText,
} from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Textarea } from "@/components/ui/Textarea";

/**
 * 개발용 컴포넌트 미리보기. 배포 빌드에서는 404가 됩니다.
 * TODO: W4-4 배포 점검 전에 삭제
 */
export const metadata: Metadata = {
  title: "UI 미리보기",
  robots: { index: false },
};

export default function UiPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <Container className="flex flex-col gap-12 py-10 sm:py-14">
      <h1 className="text-title font-semibold">UI 미리보기</h1>

      <PreviewSection title="Button">
        <div className="flex flex-wrap gap-3">
          <Button>주요 버튼</Button>
          <Button variant="secondary">보조 버튼</Button>
          <Button variant="ghost">텍스트 버튼</Button>
          <Button size="sm">작은 버튼</Button>
          <Button loading>분석 중</Button>
          <Button disabled>비활성</Button>
        </div>
      </PreviewSection>

      <PreviewSection title="Input · Textarea · Select">
        <div className="grid gap-5 md:grid-cols-2">
          <Input
            label="경험명"
            placeholder="예: 쇼핑몰 리뉴얼 프로젝트"
            required
          />
          <Input
            label="이메일"
            type="email"
            defaultValue="wrong-email"
            error="이메일 형식이 아니에요."
          />
          <Select label="직군" defaultValue="">
            <option value="" disabled>
              선택하세요
            </option>
            <option value="dev">개발</option>
            <option value="design">디자인</option>
            <option value="marketing">마케팅</option>
          </Select>
          <Input
            label="증빙 링크"
            hint="GitHub, 노션, 배포 주소 등"
            placeholder="https://"
          />
          <div className="md:col-span-2">
            <Textarea
              label="해결 과정"
              placeholder="문제를 어떻게 해결했는지 적어주세요."
            />
          </div>
        </div>
      </PreviewSection>

      <PreviewSection title="StatusBadge · EvidenceQuote">
        <div className="flex flex-wrap gap-2">
          <StatusBadge status="confirmed" />
          <StatusBadge status="needs_check" />
          <StatusBadge status="missing" />
        </div>
        <EvidenceQuote source="공고 원문의 자격 요건">
          React, TypeScript 기반 웹 서비스 개발 경험이 있으신 분
        </EvidenceQuote>
      </PreviewSection>

      <PreviewSection title="Card">
        <Card>
          <p className="font-semibold">카드 제목</p>
          <p className="mt-1 text-sm text-fg-muted">
            얇은 보더로 영역을 구분합니다.
          </p>
        </Card>
      </PreviewSection>

      <PreviewSection title="Skeleton">
        <Card>
          <LoadingRegion>
            <Skeleton className="mb-4 h-5 w-40" />
            <SkeletonText lines={3} />
          </LoadingRegion>
        </Card>
      </PreviewSection>

      <PreviewSection title="EmptyState · ErrorBox">
        <EmptyState
          title="아직 등록한 경험이 없어요"
          description="프로젝트나 업무 경험을 하나 등록하면 공고와 비교할 수 있어요."
          action={<Button>경험 등록하기</Button>}
        />
        <ErrorBox
          title="공고 목록을 불러오지 못했습니다"
          description="잠시 후 다시 시도하거나 검색어를 바꿔보세요."
          action={
            <Button variant="secondary" size="sm">
              다시 시도
            </Button>
          }
        />
      </PreviewSection>
    </Container>
  );
}

function PreviewSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="border-b border-line pb-2 text-base font-semibold text-fg-muted">
        {title}
      </h2>
      {children}
    </section>
  );
}
