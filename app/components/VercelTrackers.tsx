"use client";

import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";

// NEXT_PUBLIC_* vars are inlined at build time into both the server and client
// bundles, so SSR output and client hydration always agree (a runtime protocol
// check here would cause a hydration mismatch). The desktop build sets
// NEXT_PUBLIC_DESKTOP=1, which keeps the trackers out of the desktop bundle
// entirely — their /_vercel/* scripts only exist on Vercel-hosted sites and
// otherwise 404 on every launch. Web builds keep them.
const IS_DESKTOP_BUILD = process.env.NEXT_PUBLIC_DESKTOP === "1";

export function VercelTrackers() {
	if (IS_DESKTOP_BUILD) return null;

	return (
		<>
			<Analytics />
			<SpeedInsights />
		</>
	);
}
