import { redirect } from "next/navigation";

// TREND was removed: the app has two tabs, NEWS and HOOK.
export default function TrendPage() {
  redirect("/news");
}
