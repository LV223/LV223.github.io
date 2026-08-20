// Pinned to the same version the app bundles (@mlc-ai/web-llm in package.json)
// — an unpinned esm.run import silently drifted before. The app pings for the
// version at load and refuses to proceed on mismatch.
import { WebWorkerMLCEngineHandler } from "https://esm.run/@mlc-ai/web-llm@0.2.84";

const WEBLLM_VERSION = "0.2.84";
const handler = new WebWorkerMLCEngineHandler();

self.onmessage = (msg) => {
	const data = msg.data;
	if (data && data.type === "version-check") {
		self.postMessage({
			type: "version-ok",
			version: WEBLLM_VERSION,
			id: data.id,
		});
		return;
	}
	handler.onmessage(msg);
};
