"use client";

import Link from "next/link";
import Image from "next/image";
type Post = {
	_meta: { path: string };
	title: string;
	date: Date;
	summary: string;
	cover: string;
	coverAlt: string;
	blurDataURL: string;
	readingTime: number;
	category: string;
};

export function PostCard({ post }: { post: Post }) {
	return (
		<Link
			href={"/context/" + post._meta.path}
			className="retro-post-card group block"
		>
			{/* Cover — the card's "screen" */}
			<div className="retro-post-card__cover aspect-[2/1]">
				<Image
					src={post.cover}
					alt={post.coverAlt}
					fill
					className="object-cover"
					placeholder={post.blurDataURL ? "blur" : undefined}
					blurDataURL={post.blurDataURL}
					sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
				/>
			</div>

			{/* Body */}
			<div className="retro-post-card__body px-3 pb-3 pt-2.5 sm:px-4 sm:pb-4">
				<h2 className="retro-post-card__title text-base font-bold sm:text-lg">
					{post.title}
				</h2>
				{post.summary && (
					<p className="retro-post-card__summary mt-1.5 line-clamp-2 text-sm sm:mt-2">
						{post.summary}
					</p>
				)}

				{/* Meta strip */}
				<div className="retro-post-card__meta mt-2.5 pt-2.5 sm:mt-3 sm:pt-3">
					<span className="retro-post-card__led" aria-hidden="true" />
					<span>{post.category}</span>
					<span className="flex-1" />
					<span>{post.readingTime} min read</span>
				</div>
			</div>
		</Link>
	);
}