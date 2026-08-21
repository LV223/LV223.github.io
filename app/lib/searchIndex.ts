import allPosts from "@/lib/posts";
import apps from "@/lib/apps";

export interface SearchItem {
	id: string;
	title: string;
	description?: string;
	content?: string;
	href: string;
	type: "page" | "post" | "app" | "movie" | "book" | "project" | "external";
	tags?: string[];
	priority?: number;
	icon?: string;
}

const appEntries = Object.entries(apps).filter(
	([name, app]) => name !== "Past" && app.description.trim().length > 0,
);

function formatLinks(links?: Record<string, string>) {
	if (!links || Object.keys(links).length === 0) return "No links listed.";
	return Object.entries(links)
		.map(([label, href]) => `${label}: ${href}`)
		.join("; ");
}

function getPrimaryAppHref(links?: Record<string, string>) {
	const firstInternalLink = Object.values(links || {}).find((href) =>
		href.startsWith("/"),
	);
	const firstRelativeContextLink = Object.values(links || {}).find((href) =>
		href.startsWith("context/"),
	);

	return (
		firstInternalLink ||
		(firstRelativeContextLink ? `/${firstRelativeContextLink}` : "/")
	);
}

function tokenize(text: string) {
	return text
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.split(/\s+/)
		.filter(Boolean);
}

// Static search index built at runtime
export const searchIndex: SearchItem[] = [
	// Main pages
	{
		id: "home",
		title: "Home",
		description: "LV223 — semi-habitable moon in the Zeta Reticuli system",
		content:
			"LV223 is a semi-habitable moon in the Zeta Reticuli system with writing, apps, and builds.",
		href: "/",
		type: "page",
		priority: 10,
		icon: "🏠",
	},
	{
		id: "context",
		title: "Context",
		description: "LV223 context posts and notes",
		content:
			"The Context section contains essays, notes, app writeups, AI and mechanistic interpretability resources, startup thinking, product notes, and personal writing.",
		href: "/context",
		type: "page",
		priority: 10,
		icon: "📝",
		tags: ["context", "posts", "writing", "notes", "essays"],
	},
	// Context posts
	...allPosts.map((post) => ({
		id: `post-${post._meta.path}`,
		title: post.title,
		description: post.summary,
		content: post.content,
		href: `/context/${post._meta.path}`,
		type: "post" as const,
		priority: 4,
		icon: "📰",
		tags: [
			post._meta.path,
			...post._meta.path.split("-"),
			...tokenize(post.title),
			...tokenize(post.summary),
		],
	})),

	// Apps
	...appEntries.map(([name, app]) => ({
		id: `app-${name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-|-$/g, "")}`,
		title: name,
		description: app.description,
		content: `App/project: ${name}
Description: ${app.description}
Links: ${formatLinks(app.links)}`,
		href: getPrimaryAppHref(app.links),
		type: "app" as const,
		priority: 8,
		icon: "🧩",
		tags: [
			"app",
			"apps",
			"project",
			"projects",
			...name
				.toLowerCase()
				.split(/[^a-z0-9]+/)
				.filter(Boolean),
		],
	})),
];

export const defaultSiteContextItems = searchIndex.filter((item) =>
	[
		"home",
		"context",
		"post-air",
		"post-craft",
		"app-air-intelligence",
		"app-horus",
	].includes(item.id),
);

