import { IconLoader2 } from "@tabler/icons-react";

export default function Loading() {
	return (
		<div className="retro-loading px-4">
			<IconLoader2 className="retro-loading__spinner h-16 w-16" />
			<span className="retro-loading__text">Loading System...</span>
		</div>
	);
}