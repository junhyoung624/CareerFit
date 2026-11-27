import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

/**
 * 브라우저("use client" 컴포넌트)용 Supabase 클라이언트.
 * publishable key만 사용하므로 브라우저에 노출돼도 괜찮습니다. 데이터 보호는 RLS가 담당합니다.
 */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
