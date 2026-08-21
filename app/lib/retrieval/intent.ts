const SMALL_TALK_RE =
	/^(hi|hello|hey|whats?up|sup|hey there|hello there|hi there|howdy|good (morning|afternoon|evening)|thanks|thank you|thx|ty|yo|hiya|greetings|cool|nice|ok|okay|sure|yes|no|lol|lmao|haha|hahaha|hmm|awesome|great|cheers|welcome|np|no problem|sure thing)$/i;

const NAVIGATION_RE =
	/(what (sections|pages|areas)|sections (on|of)|navigate|site ?map|site structure|who (are|is) you|about (you|the site|this site)|your (name|background|bio|work|experience)|contact|how (do|can) i|where (can|do) i|list (the|your)|show me (the|your))/i;

/**
 * True for greetings / small-talk. Real short queries such as "ai safety"
 * are intentionally NOT treated as small-talk (they are not in the lexicon),
 * so they still go through full retrieval — fixing the old `length < 10` bug.
 */
export function isSmallTalk(query: string): boolean {
	const q = query.trim();
	if (!q) return true;
	if (!SMALL_TALK_RE.test(q)) return false;
	const tokens = q.split(/\s+/).filter(Boolean);
	return tokens.length <= 3 || q.length < 22;
}

export function isNavigationQuery(query: string): boolean {
	return NAVIGATION_RE.test(query);
}

const OWNER_NAME_RE = /lv223|mother|mu-th-ur|weyland|prometheus|engineer/i;

const OWNER_IDENTITY_CUE_RE =
	/(who|what|tell|about|describe|bio|background|info|know|owner|your|introduce|profile|work|experience|is|are)/i;

/**
 * Topic words that signal the user wants specific enumerated content rather
 * than a brief identity summary. Queries containing these alongside the owner's
 * name should go through full retrieval so the model surfaces the detailed list.
 */
const OWNER_TOPIC_EXCLUSIONS =
	/\b(apps?|projects?|posts?|essays?|books?|movies?|papers?|articles?|built|created|wrote)\b/i;

// ── Owner-identity detection ───────────────────────────────────────

/**
 * True when the query is specifically about the site (LV223) by name. The
 * generic NAVIGATION_RE only matches "who is you" / "about you", so
 * explicit-name questions like "who is lv223?" are routed to the
 * always-present [Site Identity] context instead (same handling as small-talk).
 *
 * Queries that ask about a content category (apps, posts, etc.) are
 * excluded — they need full retrieval to surface the enumerated list rather
 * than just the brief identity summary.
 */
export function isOwnerIdentityQuery(query: string): boolean {
	const q = query.trim().toLowerCase();
	if (!q) return false;
	if (!OWNER_NAME_RE.test(q)) return false;
	// If the user asks about a specific content category (apps, posts, etc.),
	// route to full retrieval instead of identity-only context.
	if (OWNER_TOPIC_EXCLUSIONS.test(q)) return false;
	return OWNER_IDENTITY_CUE_RE.test(q);
}
