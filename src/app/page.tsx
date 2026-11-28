import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";

export const dynamic = "force-dynamic";

// mistermock: a private company mailbox has no marketing page. Signed-in users go to
// the inbox (which restores their last-used mailbox), everyone else to sign-in.
// Upstream's landing page lives in home-*.tsx and utils.ts, unused here.
export default async function HomePage() {
	// A session lookup failure must not break the home URL; treat it as signed out.
	const user = await getCurrentUser(getEnv()).catch(() => null);
	redirect(user && !user.disabled ? "/inbox" : "/login");
}
