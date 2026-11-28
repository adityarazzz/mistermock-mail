import type { Branding } from "@/lib/branding/types";

export const DEFAULT_BRANDING: Branding = {
	appName: "Mr. Mock Mail",
	hasCustomIcon: false,
	canCustomizeBranding: false,
};

/** mistermock: Corresponding Source of this modified AGPL-3.0 build (AGPL §13), linked from Settings. */
export const SOURCE_CODE_URL = "https://github.com/adityarazzz/mistermock-mail";

export async function fetchBranding(): Promise<Branding> {
	const response = await fetch("/api/branding", { cache: "no-store" });
	if (!response.ok) return DEFAULT_BRANDING;
	return (await response.json()) as Branding;
}
