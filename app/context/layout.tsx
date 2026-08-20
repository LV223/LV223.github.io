import { RetroBreadcrumb } from "@/components/RetroBreadcrumb";

export default function ContextLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<div
			className="mx-auto flex w-full max-w-full grow flex-col items-center pt-16 lg:max-w-5xl xl:max-w-6xl"
		>
			<RetroBreadcrumb title="Context" />
			{children}
		</div>
	);
}
