import mergeMetadata from "@/lib/mergeMetadata";
import { notFound } from "next/navigation";
import CustomMDX from "@/components/CustomMDX";
import TableOfContents from "@/components/TableOfContents";
import { ArticleView } from "@/components/ArticleView";
import allPosts from "@/lib/posts";
import "./code.css";

export const generateStaticParams = () => {
	return allPosts.map((post) => ({ slug: post._meta.path }));
};

export default async function Post({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	const post = allPosts.find((post) => post._meta.path === slug);
	if (!post) notFound();

	return (
		<>
			<TableOfContents />
			<ArticleView title={post.title}>
				<CustomMDX code={post.mdx} />
			</ArticleView>
		</>
	);
}

export async function generateMetadata({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	const post = allPosts.find((post) => post._meta.path === slug);

	if (!post) return mergeMetadata();

	return mergeMetadata({
		title: post.title,
		description: post.summary,
		image: post.cover,
		imageAlt: post.coverAlt,
		pathname: `/context/${slug}`,
	});
}
