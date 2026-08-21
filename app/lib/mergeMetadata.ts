import { Metadata } from "next";

export default function mergeMetadata({
	title,
	description,
	image,
	imageAlt,
	pathname,
}: {
	title?: string;
	description?: string;
	image?: string;
	imageAlt?: string;
	pathname?: string;
} = {}) {
	const baseUrl = resolveBaseUrl();
	const resolvedImage = resolveImageUrl(image, baseUrl);
	const resolvedPathname = pathname?.startsWith("/") ? pathname : `/${pathname ?? ""}`;

	const metadata: Metadata = {
		metadataBase: new URL(baseUrl),
		title: title ? `${title} • LV223` : "LV223",
		icons: {
			icon: [
				{
					url: "/favicon-v2.ico",
					sizes: "16x16 32x32",
					type: "image/x-icon",
				},
			],
			shortcut: "/favicon-v2.ico",
			apple: "/favicon-v2.ico",
		},
		manifest: "/site.webmanifest",
		alternates: pathname ? { canonical: resolvedPathname } : undefined,
		openGraph: {
			siteName: "LV223",
			title: title ?? "LV223",
			description: description ?? "semi-habitable moon in the Zeta Reticuli system",
			images: {
				url: resolvedImage,
				alt:
					imageAlt ??
					"Text reading 'LV223' on a blue to purple gradient background.",
			},
		},
		description: description ?? "semi-habitable moon in the Zeta Reticuli system",
		twitter: {
			title: title ?? "LV223",
			card: "summary_large_image",
			images: [
				{
					url: resolvedImage,
					alt:
						imageAlt ??
						"Text reading 'LV223' on a blue to purple gradient background.",
				},
			],
		},
	};

	return metadata;
}

function resolveBaseUrl() {
	const envUrl =
		process.env.NEXT_PUBLIC_BASE_URL ||
		process.env.NEXT_PUBLIC_SITE_URL ||
		(process.env.VERCEL_PROJECT_PRODUCTION_URL
			? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
			: undefined) ||
		"https://lv223.github.io";
	return envUrl.replace(/\/+$/, "");
}

function resolveImageUrl(image: string | undefined, baseUrl: string) {
	const fallback = `${baseUrl}/images/card-image.png`;
	if (!image) return fallback;
	if (/^https?:\/\//.test(image)) return image;
	return `${baseUrl}${image.startsWith("/") ? image : `/${image}`}`;
}
