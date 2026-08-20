import mergeMetadata from "@/lib/mergeMetadata";
import ContextClient from "./ContextClient";

export const metadata = mergeMetadata({
	title: "Context and Notes",
	description: "My thoughts and writings",
});

export default function Page() {
	return <ContextClient />;
}
