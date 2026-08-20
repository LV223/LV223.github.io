import { pipeline } from "https://esm.run/@xenova/transformers@2.17.2";

let extractor = null;

self.onmessage = async (event) => {
	const { type, texts, id } = event.data;

	try {
		if (type === "load") {
			extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
			self.postMessage({ type: "ready", id });
			return;
		}

		if (type === "embed" && texts) {
			if (!extractor) {
				self.postMessage({ type: "error", error: "Model not loaded", id });
				return;
			}
			const embeddings = [];
			for (const text of texts) {
				const result = await extractor(text.slice(0, 512), {
					pooling: "mean",
					normalize: true,
				});
				embeddings.push(Array.from(result.data));
			}
			self.postMessage({ type: "result", embeddings, id });
		}
	} catch (err) {
		self.postMessage({ type: "error", error: err.message, id });
	}
};
