import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

/**
 * 사용자가 입력한 공고 URL 1건을 "안전하게" 가져옵니다.
 *
 * 왜 그냥 fetch(url)을 하면 안 되나 (SSRF 방지):
 * 사용자가 준 주소를 우리 서버가 대신 열어보기 때문에, 누군가 http://127.0.0.1 이나
 * http://169.254.169.254(클라우드 내부 메타데이터) 같은 주소를 넣으면 서버 내부 정보가 새어 나갈 수 있습니다.
 * 그래서 ① 주소를 실제 IP로 바꿔 내부망이면 막고 ② 리다이렉트도 직접 따라가며 매번 다시 검사합니다.
 *
 * 알려진 한계: 검사할 때와 실제 연결할 때 DNS 응답이 바뀌는 공격(DNS rebinding)은 완전히 막지 못합니다.
 * 응답은 사용자 본인에게만 보여주고, 크기·시간·형식을 제한해 피해 범위를 줄입니다.
 */

const TIMEOUT_MS = 8000;
const MAX_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_REDIRECTS = 3;
// 정체를 숨기지 않는 User-Agent (브라우저인 척하지 않음)
const USER_AGENT =
  "Mozilla/5.0 (compatible; CareerFit/1.0; job posting import on user request)";

export type FetchFailReason =
  | "invalid_url"
  | "blocked_host"
  | "timeout"
  | "http_error"
  | "not_html"
  | "too_large"
  | "network";

export class FetchPageError extends Error {
  readonly reason: FetchFailReason;
  /** http_error일 때 응답 코드 (화면 안내 문구를 고르는 데 사용) */
  readonly status?: number;

  constructor(reason: FetchFailReason, message: string, status?: number) {
    super(message);
    this.name = "FetchPageError";
    this.reason = reason;
    this.status = status;
  }
}

/** 접속하면 안 되는 IP 대역: 내부망·루프백·링크 로컬·멀티캐스트 등 */
const blockList = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blockList.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blockList.addSubnet(network, prefix, "ipv6");
}

function isBlockedIp(address: string) {
  // IPv4를 IPv6 모양으로 감싼 주소(::ffff:127.0.0.1)는 안쪽 IPv4로 검사
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return blockList.check(mapped[1], "ipv4");
  const family = isIP(address);
  if (family === 4) return blockList.check(address, "ipv4");
  if (family === 6) return blockList.check(address, "ipv6");
  return true;
}

async function assertPublicUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchPageError(
      "invalid_url",
      "http/https 주소만 가져올 수 있어요.",
    );
  }
  if (url.username || url.password) {
    throw new FetchPageError(
      "invalid_url",
      "계정 정보가 포함된 주소는 가져올 수 없어요.",
    );
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new FetchPageError(
      "blocked_host",
      "기본 포트(80, 443)가 아닌 주소는 가져올 수 없어요.",
    );
  }

  // URL의 hostname은 IPv6일 때 [::1]처럼 대괄호가 붙어 있음
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = isIP(host)
      ? [host]
      : (await lookup(host, { all: true })).map((entry) => entry.address);
  } catch {
    throw new FetchPageError(
      "network",
      "주소를 찾을 수 없어요. URL을 다시 확인해 주세요.",
    );
  }
  if (addresses.length === 0 || addresses.some(isBlockedIp)) {
    throw new FetchPageError("blocked_host", "이 주소는 가져올 수 없어요.");
  }
}

/** 응답 본문을 MAX_BYTES까지만 읽습니다. (Content-Length를 안 보내는 서버도 있어서 직접 셈) */
async function readLimited(response: Response) {
  const declared = Number(response.headers.get("content-length"));
  if (declared > MAX_BYTES) {
    throw new FetchPageError(
      "too_large",
      "페이지가 너무 커서 가져올 수 없어요.",
    );
  }
  if (!response.body) return new Uint8Array();

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new FetchPageError(
        "too_large",
        "페이지가 너무 커서 가져올 수 없어요.",
      );
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * 문자 인코딩 결정: 응답 헤더 → HTML 앞부분의 <meta charset> → utf-8.
 * 국내 사이트 중에는 아직 euc-kr을 쓰는 곳이 있어서 필요합니다.
 */
function decodeHtml(bytes: Uint8Array, contentType: string) {
  const fromHeader = contentType.match(/charset=["']?([\w-]+)/i)?.[1];
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const fromMeta = head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];

  for (const label of [fromHeader, fromMeta, "utf-8"]) {
    if (!label) continue;
    try {
      return new TextDecoder(label).decode(bytes);
    } catch {
      // 모르는 인코딩 이름이면 다음 후보로
    }
  }
  return new TextDecoder().decode(bytes);
}

export type FetchedPage = { finalUrl: string; html: string };

export async function fetchPublicHtml(rawUrl: string): Promise<FetchedPage> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new FetchPageError("invalid_url", "올바른 주소가 아니에요.");
  }

  const signal = AbortSignal.timeout(TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicUrl(url);

      const response = await fetch(url, {
        redirect: "manual", // 리다이렉트 목적지도 검사해야 해서 직접 따라감
        signal,
        cache: "no-store",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          throw new FetchPageError(
            "http_error",
            "페이지가 다른 곳으로 이동했지만 주소를 알려주지 않았어요.",
          );
        }
        url = new URL(location, url);
        continue;
      }

      if (!response.ok) {
        throw new FetchPageError(
          "http_error",
          response.status === 401 || response.status === 403
            ? "로그인이 필요하거나 외부 접근을 막아둔 페이지예요."
            : response.status === 404
              ? "페이지를 찾을 수 없어요. 마감되었거나 주소가 바뀌었을 수 있어요."
              : `페이지를 열지 못했어요. (HTTP ${response.status})`,
          response.status,
        );
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
        throw new FetchPageError(
          "not_html",
          /pdf/i.test(contentType)
            ? "PDF 파일 공고는 읽을 수 없어요."
            : /image\//i.test(contentType)
              ? "이미지 주소는 읽을 수 없어요."
              : "웹페이지가 아닌 주소예요.",
        );
      }

      const bytes = await readLimited(response);
      return { finalUrl: url.toString(), html: decodeHtml(bytes, contentType) };
    }
    throw new FetchPageError(
      "http_error",
      "페이지 이동(리다이렉트)이 너무 많아요.",
    );
  } catch (error) {
    if (error instanceof FetchPageError) throw error;
    if (signal.aborted) {
      throw new FetchPageError("timeout", "페이지 응답이 너무 늦어요.");
    }
    throw new FetchPageError("network", "페이지에 연결하지 못했어요.");
  }
}
