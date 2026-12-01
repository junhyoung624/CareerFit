"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type RefObject,
} from "react";
import {
  CircleCheck,
  ClipboardPaste,
  FileText,
  Link2,
  RotateCw,
  TriangleAlert,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { Input } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/cn";
import { PASTE_NOTICE } from "@/lib/jobs/notices";
import {
  JOB_TEXT_MAX,
  JOB_TEXT_MIN,
  type JobDraft,
  type JobImportMethod,
  type JobImportNotice,
  type JobPostingFormValues,
} from "@/lib/jobs/schema";
import { importJobFromUrl, saveJobPosting } from "../../actions";
import { JobPdfUpload } from "./JobPdfUpload";

/**
 * 공고 가져오기 화면의 흐름
 *   시작: ① URL (원티드·점핏 등) ② 안 되면 공고 PDF ③ 복사되는 공고는 직접 붙여넣기
 *   확인: [결과 안내 카드] → [다른 방법으로 다시 가져오기 탭] → [제목·회사·본문 확인 폼] → 저장
 *   완료: 저장된 공고 안내 → "다른 공고 가져오기"
 *
 * 세 경로 모두 결과를 같은 모양(JobDraft)으로 만들어 확인 단계에 넘깁니다.
 * 확인 단계에서도 언제든 다른 방법으로 다시 가져올 수 있어서 "처음부터 다시"를 누를 필요가 없습니다.
 */
export function JobImportForm({ userId }: { userId: string }) {
  const [round, setRound] = useState(0);
  return (
    <ImportFlow
      key={round}
      userId={userId}
      onRestart={() => setRound((n) => n + 1)}
    />
  );
}

const EMPTY_VALUES: JobPostingFormValues = {
  source: "paste",
  url: "",
  title: "",
  company: "",
  rawText: "",
};

function ImportFlow({
  userId,
  onRestart,
}: {
  userId: string;
  onRestart: () => void;
}) {
  // version: 초안이 바뀔 때마다 확인 폼·탭을 새로 만들기 위한 key
  const [draft, setDraft] = useState<{ value: JobDraft; version: number }>();
  const [saved, setSaved] = useState<{ title: string }>();
  const [retrying, startRetry] = useTransition();
  // 확인 폼의 "지금 입력된 값"을 다시 가져오기 직전에 읽기 위한 ref
  const formRef = useRef<HTMLFormElement>(null);

  const showDraft = (value: JobDraft) =>
    setDraft((prev) => ({ value, version: (prev?.version ?? 0) + 1 }));

  /** 같은 공고를 다른 방법으로 다시 가져옴(PDF·재시도·직접 입력): 입력해 둔 제목·회사·주소는 유지 */
  const reimport = (next: JobDraft) => {
    const current = readFormValues(formRef.current);
    showDraft(current ? keepEntered(current, next) : next);
  };

  /** URL 탭: 같은 주소면 다시 가져오기, 다른 주소면 다른 공고로 보고 전체를 새 내용으로 */
  const reimportUrl = (next: JobDraft) => {
    const current = readFormValues(formRef.current);
    const sameUrl = current && current.url.trim() === next.values.url.trim();
    showDraft(current && sameUrl ? keepEntered(current, next) : next);
  };

  const pasteDraft = (base: JobPostingFormValues): JobDraft => ({
    notice: PASTE_NOTICE,
    values: { ...base, source: "paste", rawText: "" },
  });

  if (saved) return <SavedPanel title={saved.title} onRestart={onRestart} />;

  // ── 시작 화면 ──
  if (!draft) {
    return (
      <div className="flex flex-col gap-6">
        <UrlForm onDraft={showDraft} />

        <Divider label="URL로 안 되면" />
        <JobPdfUpload userId={userId} onDraft={showDraft} />

        <div className="flex flex-col items-start gap-2 border-t border-line pt-5">
          <p className="text-sm text-fg-muted">복사가 되는 공고라면</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => showDraft(pasteDraft(EMPTY_VALUES))}
          >
            <ClipboardPaste className="size-4" aria-hidden />
            본문 직접 붙여넣기
          </Button>
        </div>
      </div>
    );
  }

  // ── 확인 화면 ──
  const { notice, values } = draft.value;
  const retry = () =>
    startRetry(async () => {
      const result = await importJobFromUrl(values.url);
      if (result.ok) reimport(result.draft);
    });

  return (
    <div className="flex flex-col gap-6">
      <ResultCard
        notice={notice}
        onRetry={notice.retryable && values.url ? retry : undefined}
        retrying={retrying}
      />

      <ImportSwitcher
        key={`switcher-${draft.version}`}
        userId={userId}
        initialMethod={notice.suggest ?? methodOf(values.source)}
        defaultOpen={notice.tone !== "success"}
        currentUrl={values.url}
        onUrlDraft={reimportUrl}
        onPdfDraft={reimport}
        onPaste={() =>
          showDraft(pasteDraft(readFormValues(formRef.current) ?? values))
        }
      />

      <ConfirmForm
        key={`form-${draft.version}`}
        formRef={formRef}
        draft={draft.value}
        onSaved={setSaved}
        onRestart={onRestart}
      />
    </div>
  );
}

const methodOf = (source: JobPostingFormValues["source"]): JobImportMethod =>
  source === "url" ? "url" : source === "pdf" ? "pdf" : "paste";

/** 확인 폼에 지금 입력돼 있는 값 (사용자가 고친 내용 포함) */
function readFormValues(
  form: HTMLFormElement | null,
): JobPostingFormValues | null {
  if (!form) return null;
  const data = new FormData(form);
  const text = (key: string) => {
    const value = data.get(key);
    return typeof value === "string" ? value : "";
  };
  const source = text("source");
  return {
    source: source === "url" || source === "pdf" ? source : "paste",
    url: text("url"),
    title: text("title"),
    company: text("company"),
    rawText: text("rawText"),
  };
}

const KEPT_FIELDS = ["title", "company", "url"] as const;

/**
 * 다시 가져온 결과를 기존 입력과 합침.
 * - 제목·회사명·주소: 입력해 둔 값이 있으면 유지, 비어 있을 때만 새 값으로 채움
 * - 본문: 새로 가져온 본문이 있으면 교체, 없으면(가져오기 실패) 기존 본문 유지
 */
function keepEntered(current: JobPostingFormValues, next: JobDraft): JobDraft {
  const pick = (mine: string, theirs: string) => (mine.trim() ? mine : theirs);
  const hasNewBody = next.values.rawText.trim().length > 0;

  const values: JobPostingFormValues = {
    source: hasNewBody ? next.values.source : current.source,
    title: pick(current.title, next.values.title),
    company: pick(current.company, next.values.company),
    url: pick(current.url, next.values.url),
    rawText: hasNewBody ? next.values.rawText : current.rawText,
  };

  // 새로 가져온 값과 달라서 기존 입력을 유지한 칸이 있으면 알려줌
  const kept = KEPT_FIELDS.some(
    (field) =>
      current[field].trim() &&
      next.values[field].trim() &&
      current[field].trim() !== next.values[field].trim(),
  );
  const notice = kept
    ? {
        ...next.notice,
        points: [
          ...(next.notice.points ?? []),
          "제목·회사명·주소는 입력해 둔 내용을 그대로 뒀어요.",
        ],
      }
    : next.notice;

  return { notice, values };
}

// ── 결과 안내 카드 ──────────────────────────────────────────

const TONES = {
  success: {
    box: "border-confirmed/25 bg-confirmed-soft",
    icon: "text-confirmed",
    Icon: CircleCheck,
  },
  warning: {
    box: "border-needs-check/25 bg-needs-check-soft",
    icon: "text-needs-check",
    Icon: TriangleAlert,
  },
  info: { box: "border-line bg-paper", icon: "text-fg-muted", Icon: Info },
} as const;

function ResultCard({
  notice,
  onRetry,
  retrying,
}: {
  notice: JobImportNotice;
  onRetry?: () => void;
  retrying: boolean;
}) {
  const { box, icon, Icon } = TONES[notice.tone];
  return (
    <section
      role={notice.tone === "warning" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-card border p-4 sm:p-5", box)}
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", icon)} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-semibold text-fg">{notice.title}</h2>
          {notice.description && (
            <p className="text-sm text-fg-muted">{notice.description}</p>
          )}
        </div>

        {notice.points && notice.points.length > 0 && (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-fg-muted">
            {notice.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}

        {notice.steps && notice.steps.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-fg">이렇게 해 보세요</p>
            <ol className="flex flex-col gap-1.5 text-sm text-fg-muted">
              {notice.steps.map((step, index) => (
                <li key={step} className="flex gap-2">
                  <span
                    className="flex size-5 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-semibold text-fg"
                    aria-hidden
                  >
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {onRetry && (
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            loading={retrying}
            onClick={onRetry}
          >
            {!retrying && <RotateCw className="size-4" aria-hidden />}
            같은 주소로 다시 시도
          </Button>
        )}
      </div>
    </section>
  );
}

// ── 다른 방법으로 다시 가져오기 ─────────────────────────────

const METHODS: { id: JobImportMethod; label: string; Icon: typeof Link2 }[] = [
  { id: "url", label: "URL", Icon: Link2 },
  { id: "pdf", label: "PDF", Icon: FileText },
  { id: "paste", label: "직접 입력", Icon: ClipboardPaste },
];

function ImportSwitcher({
  userId,
  initialMethod,
  defaultOpen,
  currentUrl,
  onUrlDraft,
  onPdfDraft,
  onPaste,
}: {
  userId: string;
  initialMethod: JobImportMethod;
  /** 성공했을 땐 접어 두고, 실패했을 땐 펼쳐 둠 */
  defaultOpen: boolean;
  currentUrl: string;
  onUrlDraft: (draft: JobDraft) => void;
  onPdfDraft: (draft: JobDraft) => void;
  onPaste: () => void;
}) {
  const [method, setMethod] = useState(initialMethod);

  return (
    <details
      open={defaultOpen}
      className="group rounded-card border border-line bg-surface"
    >
      <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-fg marker:hidden sm:px-5">
        <span className="inline-flex items-center gap-2">
          <RotateCw className="size-4 text-fg-muted" aria-hidden />
          다른 방법으로 다시 가져오기
          <span className="text-fg-subtle group-open:hidden">(펼치기)</span>
        </span>
      </summary>

      <div className="flex flex-col gap-4 border-t border-line px-4 py-4 sm:px-5">
        <div
          role="tablist"
          aria-label="가져오기 방법"
          className="grid grid-cols-3 gap-1 rounded-control bg-wash p-1"
        >
          {METHODS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={method === id}
              onClick={() => setMethod(id)}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-1.5 rounded-control text-sm transition-colors",
                method === id
                  ? "bg-surface font-medium text-fg shadow-sm"
                  : "text-fg-muted hover:text-fg",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>

        <div role="tabpanel">
          {method === "url" && (
            <UrlForm onDraft={onUrlDraft} initialUrl={currentUrl} />
          )}
          {method === "pdf" && (
            <JobPdfUpload userId={userId} onDraft={onPdfDraft} compact />
          )}
          {method === "paste" && (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-fg-muted">
                본문 칸을 비우고 공고 내용을 직접 붙여넣어요. 제목·회사명·주소는
                그대로 남아요.
              </p>
              <Button variant="secondary" size="sm" onClick={onPaste}>
                <ClipboardPaste className="size-4" aria-hidden />
                본문 칸 비우고 직접 입력하기
              </Button>
            </div>
          )}
        </div>
      </div>
    </details>
  );
}

// ── URL 입력 ────────────────────────────────────────────────

function UrlForm({
  onDraft,
  initialUrl = "",
}: {
  onDraft: (draft: JobDraft) => void;
  initialUrl?: string;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await importJobFromUrl(url);
      if (result.ok) onDraft(result.draft);
      else setError(result.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Input
        label="공고 주소"
        name="url"
        type="url"
        inputMode="url"
        required
        maxLength={2000}
        placeholder="https://"
        hint="원티드·점핏 등 일부 사이트는 주소만으로 가져올 수 있어요."
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        error={error}
      />
      <Button type="submit" loading={pending} className="sm:self-end">
        {pending ? "가져오는 중…" : "공고 가져오기"}
      </Button>
    </form>
  );
}

// ── 확인·저장 폼 ────────────────────────────────────────────

function ConfirmForm({
  formRef,
  draft,
  onSaved,
  onRestart,
}: {
  /** 부모가 "지금 입력된 값"을 읽을 수 있게 form 요소를 연결 */
  formRef: RefObject<HTMLFormElement | null>;
  draft: JobDraft;
  onSaved: (saved: { title: string }) => void;
  onRestart: () => void;
}) {
  const [state, formAction] = useActionState(saveJobPosting, {});
  const saved = state.saved;
  // 저장 성공을 부모에 알림 (렌더 중에 부모 상태를 바꾸면 안 되므로 effect에서)
  useEffect(() => {
    if (saved) onSaved({ title: saved.title });
  }, [saved, onSaved]);

  // 저장 검증 실패로 돌아온 값이 있으면 그걸 우선 (사용자가 고친 내용 유지)
  const values = state.values ?? draft.values;
  const err = (field: keyof JobPostingFormValues) =>
    state.fieldErrors?.[field]?.[0];

  return (
    <form
      ref={formRef}
      action={formAction}
      className="flex flex-col gap-6"
      noValidate
    >
      {state.formError && <ErrorBox title={state.formError} />}

      {/* 검증 실패 후 돌아온 값으로 입력칸을 다시 그리기 위한 key */}
      <div key={JSON.stringify(values)} className="flex flex-col gap-5">
        <input type="hidden" name="source" value={values.source} />
        <Input
          label="공고 제목"
          name="title"
          required
          maxLength={200}
          placeholder="예: 프론트엔드 개발자 (React)"
          hint="목록과 분석 결과에서 공고를 구분하는 이름이에요."
          defaultValue={values.title}
          error={err("title")}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label="회사명"
            name="company"
            maxLength={100}
            defaultValue={values.company}
            error={err("company")}
          />
          <Input
            label="공고 주소"
            name="url"
            type="url"
            inputMode="url"
            maxLength={2000}
            placeholder="https://"
            hint="있으면 나중에 원문으로 바로 갈 수 있어요."
            defaultValue={values.url}
            error={err("url")}
          />
        </div>
        <Textarea
          label="공고 본문"
          name="rawText"
          required
          rows={16}
          maxLength={JOB_TEXT_MAX}
          placeholder="주요 업무, 자격 요건, 우대 사항 등 공고 내용을 붙여넣어 주세요."
          hint={`${JOB_TEXT_MIN}자 이상. 공고와 무관한 글이 섞여 있어도 저장할 수 있어요.`}
          defaultValue={values.rawText}
          error={err("rawText")}
        />
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onRestart}>
          처음부터 다시
        </Button>
        <SubmitButton>저장</SubmitButton>
      </div>
    </form>
  );
}

// ── 기타 ────────────────────────────────────────────────────

function SavedPanel({
  title,
  onRestart,
}: {
  title: string;
  onRestart: () => void;
}) {
  return (
    // 카드는 가로를 꽉 채우고 버튼만 왼쪽 정렬 (items-start면 카드가 글자 폭만큼 좁아짐)
    <div className="flex flex-col gap-4 [&>button]:self-start">
      <ResultCard
        notice={{
          tone: "success",
          title: "공고를 저장했어요",
          description: title,
        }}
        retrying={false}
      />
      <Button variant="secondary" onClick={onRestart}>
        다른 공고 가져오기
      </Button>
    </div>
  );
}

function Divider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-fg-muted">
      <span className="h-px flex-1 bg-line" aria-hidden />
      {label}
      <span className="h-px flex-1 bg-line" aria-hidden />
    </div>
  );
}
