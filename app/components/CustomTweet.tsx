"use client";

import dynamic from "next/dynamic";
import { TweetSkeleton } from "react-tweet";

const Tweet = dynamic(
	() => import("react-tweet").then((mod) => mod.Tweet),
	{ ssr: false, loading: () => <TweetSkeleton /> },
);

export default function CustomTweet({ id }: { id: string }) {
	return (
		<div className="not-prose -mx-4 flex justify-center sm:-mx-8">
			<div className="w-full max-w-[550px]">
				<Tweet id={id} />
			</div>
		</div>
	);
}
