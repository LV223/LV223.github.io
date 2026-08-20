import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";

// ── Mocks ──────────────────────────────────────────────────────────
// The embed worker (embed.worker.js, all-MiniLM) is created ONLY by
// useSemanticSearch#initModel. Mocking it lets us assert the lazy
// prewarm invariant deterministically: nothing on mount, only when
// prewarmEmbeddings (the chat input focus handler) is invoked.
//
// (The `mock*` prefix is required so jest's hoisted jest.mock factory
// may reference these — the documented jest pattern.)
const mockInitModel = jest.fn(async () => {});
const mockSearch = jest.fn(async () => []);

jest.mock("@/hooks/useSemanticSearch", () => ({
	useSemanticSearch: () => ({
		search: mockSearch,
		initModel: mockInitModel,
		isModelReady: false,
		isModelLoading: false,
		error: null,
	}),
}));

jest.mock("@/lib/searchIndex", () => ({
	defaultSiteContextItems: [],
}));

jest.mock("@/lib/retrieval/retrieve", () => ({
	assembleContext: jest.fn(() => ({ context: "", sources: [] })),
}));

jest.mock("@/lib/retrieval/budget", () => ({
	CONTEXT_BUDGET: { maxDocs: 4, maxChars: 5000 },
}));

jest.mock("@/lib/retrieval/intent", () => ({
	isSmallTalk: () => false,
	isNavigationQuery: () => false,
	isOwnerIdentityQuery: () => false,
}));

jest.mock("@/lib/retrieval/keyword", () => ({
	keywordSearch: () => [],
}));

import { WebLLMProvider, useWebLLM } from "../WebLLMContext";

/** Exposes the provider's lazy prewarm callback through the real hook. */
function FocusProbe() {
	const { prewarmEmbeddings } = useWebLLM();
	return <button onClick={() => prewarmEmbeddings()}>focus chat input</button>;
}

afterEach(() => {
	jest.clearAllMocks();
	delete (global as any).Worker;
});

describe("WebLLMProvider — lazy embedding prewarm", () => {
	it("creates NO embed worker on mount (prewarm is lazy, not eager)", async () => {
		const WorkerSpy = jest.fn();
		(global as any).Worker = WorkerSpy;

		await act(async () => {
			render(
				<WebLLMProvider>
					<div>mounted</div>
				</WebLLMProvider>,
			);
		});

		// Mount effects have settled (device-profile detection + WebGPU check).
		// The site-content embed model (all-MiniLM, embed.worker.js) must NOT be
		// initialized on page load — that was the regression we removed. The
		// LLM worker (webllm.worker.js) is also lazy (only via loadModel), so
		// no Worker of any kind may be constructed here.
		expect(mockInitModel).not.toHaveBeenCalled();
		expect(WorkerSpy).not.toHaveBeenCalled();

		// Sanity: the provider rendered its tree.
		expect(screen.getByText("mounted")).toBeInTheDocument();
	});

	it("prewarmEmbeddings (chat input focus) is what triggers the embed model", async () => {
		await act(async () => {
			render(
				<WebLLMProvider>
					<FocusProbe />
				</WebLLMProvider>,
			);
		});

		// Still lazy after mount + effects.
		expect(mockInitModel).not.toHaveBeenCalled();

		// The chat input's onFocus handler calls prewarmEmbeddings — this is
		// the ONLY path that should initialize the embed model.
		fireEvent.click(screen.getByRole("button", { name: "focus chat input" }));

		// The click handler calls prewarmEmbeddings synchronously (act-wrapped),
		// so the mock records the call immediately — no waitFor needed.
		expect(mockInitModel).toHaveBeenCalledTimes(1);
	});
});
