import {
	isSmallTalk,
	isNavigationQuery,
	isOwnerIdentityQuery,
} from "@/lib/retrieval/intent";

describe("intent detection", () => {
	describe("isSmallTalk", () => {
		it("treats greetings as small-talk", () => {
			expect(isSmallTalk("hi")).toBe(true);
			expect(isSmallTalk("hello there")).toBe(true);
			expect(isSmallTalk("thanks")).toBe(true);
			expect(isSmallTalk("")).toBe(true);
		});

		it("does NOT treat real short queries as small-talk", () => {
			// Regression: the old `length < 10` check wrongly skipped these.
			expect(isSmallTalk("ai safety")).toBe(false);
			expect(isSmallTalk("horus drone")).toBe(false);
		});

		it("treats longer non-lexicon sentences as not small-talk", () => {
			expect(isSmallTalk("what is mechanistic interpretability?")).toBe(false);
		});
	});

	describe("isNavigationQuery", () => {
		it("detects navigation / about-site questions", () => {
			expect(isNavigationQuery("who are you")).toBe(true);
			expect(isNavigationQuery("what sections are on the site")).toBe(true);
			expect(isNavigationQuery("how can I contact the site")).toBe(true);
		});

		it("does not flag content questions as navigation", () => {
			expect(isNavigationQuery("tell me about ai safety")).toBe(false);
			expect(isNavigationQuery("what apps has LV223 built?")).toBe(false);
		});
	});

	describe("isOwnerIdentityQuery", () => {
		it("routes explicit-name owner questions to identity context", () => {
			expect(isOwnerIdentityQuery("hi who is lv223?")).toBe(true);
			expect(isOwnerIdentityQuery("tell me about LV223")).toBe(true);
			expect(isOwnerIdentityQuery("lv223 background")).toBe(true);
		});

		it("does not misfire on content/recommendation mentions of the name", () => {
			expect(isOwnerIdentityQuery("I love lv223's blog posts")).toBe(false);
			expect(isOwnerIdentityQuery("what apps has LV223 built?")).toBe(false);
		});

		it("does not flag queries without the owner name", () => {
			expect(isOwnerIdentityQuery("who is neel nanda?")).toBe(false);
		});
	});
});
