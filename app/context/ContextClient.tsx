"use client";

import allPosts from "@/lib/posts";
import { PostCard } from "@/components/PostCard";

export default function ContextClient() {
	return (
		<>
			{/* Mobile-first container: edge-to-edge on mobile, centered on desktop */}
			<div className="w-full px-0 sm:px-4 lg:max-w-5xl">
				{/* CRT directory screen */}
				<div className="retro-screen-panel">
					<div className="retro-screen-panel__head px-3 py-2">
						<span className="retro-post-card__led" aria-hidden="true" />
						<span className="retro-screen-panel__title">
							~/context — directory listing
						</span>
						<span className="font-mono text-[10px] tracking-widest text-[var(--term-fg)] opacity-50">
							{allPosts.length} entries
						</span>
					</div>

					{/* Post Grid */}
					<div className="relative z-[3] grid grid-cols-1 gap-3 p-3 sm:gap-4 sm:p-4 md:grid-cols-2 lg:grid-cols-3">
						{allPosts.map((post) => (
							<PostCard key={post._meta.path} post={post} />
						))}
					</div>
				</div>
			</div>
		</>
	);
}