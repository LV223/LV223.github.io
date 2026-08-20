import {
	render,
	screen,
	cleanup,
	act,
} from "@testing-library/react";
import "@testing-library/jest-dom";
import fs from "fs";
import path from "path";

// ── Mocks for MDX rendering path ──────────────────────────────────────────

let lastMDXProps: any = null;

jest.mock("@content-collections/mdx/react", () => ({
	MDXContent: (props: any) => {
		lastMDXProps = props;
		return null;
	},
}));

jest.mock("sugar-high", () => ({
	highlight: (code: string) => `<span class="sh">${String(code)}</span>`,
}));

jest.mock("next/link", () => ({
	__esModule: true,
	default: (props: any) => <a {...props} />,
}));

// ── Module under test (imported after mocks) ─────────────────────────────

import { ScrollReveal } from "../ScrollReveal";
import {
	CustomLink,
	CustomCode,
	createHeadingComponent,
	createMDXComponents,
	CustomLink as _CustomLink,
} from "../mdxComponents";
import { ScreenOverlay } from "../ScreenOverlay";

// Route layouts (converted from <main> to <div> in Phase 3.15)
import ContextLayout from "../../context/layout";

// ── Helpers ────────────────────────────────────────────────────────────────

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel: string) => fs.existsSync(path.join(ROOT, rel));

/** Install a controllable IntersectionObserver that lets tests trigger intersection. */
function installControllableIO() {
	let latest: any = { targets: [] };
	class FakeIO {
		cb: any;
		targets: Element[] = [];
		constructor(cb: any) {
			this.cb = cb;
			latest = this;
		}
		observe(el: Element) {
			this.targets.push(el);
		}
		unobserve(el: Element) {
			this.targets = this.targets.filter((t) => t !== el);
		}
		disconnect() {
			this.targets = [];
		}
		trigger(intersecting = true) {
			this.targets.forEach((t) =>
				this.cb([{ isIntersecting: intersecting, target: t }], this),
			);
		}
	}
	(window as any).IntersectionObserver = FakeIO;
	return () => latest;
}

function mockMatchMedia(matches: boolean) {
	(window as any).matchMedia = jest.fn().mockReturnValue({
		matches,
		addEventListener: jest.fn(),
		removeEventListener: jest.fn(),
		addListener: jest.fn(),
		removeListener: jest.fn(),
	});
}

// ═══════════════════════════════════════════════════════════════════════════
// Phase 1.5 — ScrollReveal must be JS-fail / no-JS safe (visible by default)
// and respect reduced motion.
// ═══════════════════════════════════════════════════════════════════════════

describe("ScrollReveal (Phase 1.5 — robustness)", () => {
	let getIO: () => any;
	beforeEach(() => {
		getIO = installControllableIO();
	});
	afterEach(() => cleanup());

	test("reduced motion: content stays visible and observer is never attached", () => {
		mockMatchMedia(true);
		const { container } = render(
			<ScrollReveal>
				<span data-testid="c">hi</span>
			</ScrollReveal>,
		);
		const el = container.firstElementChild as HTMLElement;
		expect(el.style.opacity).toBe("1");
		expect(el.style.transform).toBe("none");
		// Safe path returns before creating/attaching the observer.
		expect(getIO().targets.length).toBe(0);
	});

	test("motion allowed + not yet intersecting: content is hidden after mount", () => {
		mockMatchMedia(false);
		const { container } = render(
			<ScrollReveal>
				<span data-testid="c">hi</span>
			</ScrollReveal>,
		);
		const el = container.firstElementChild as HTMLElement;
		expect(el.style.opacity).toBe("0");
		expect(el.style.transform).toContain("translateY(30px)");
	});

	test("motion allowed + intersecting: content reveals", () => {
		mockMatchMedia(false);
		const { container } = render(
			<ScrollReveal>
				<span data-testid="c">hi</span>
			</ScrollReveal>,
		);
		const el = container.firstElementChild as HTMLElement;
		expect(el.style.opacity).toBe("0");
		act(() => getIO().trigger(true));
		expect(el.style.opacity).toBe("1");
	});

	test("direction prop drives the initial hidden transform", () => {
		mockMatchMedia(false);
		const { container } = render(
			<ScrollReveal direction="left">
				<span data-testid="c">hi</span>
			</ScrollReveal>,
		);
		const el = container.firstElementChild as HTMLElement;
		expect(el.style.transform).toContain("translateX(30px)");
	});
});

// ═══════════════════════════════════════════════════════════════════════════
// Phase 3.11 — MDX renderers unified via createMDXComponents factory.
// ═══════════════════════════════════════════════════════════════════════════

describe("MDX components (Phase 3.11 — shared factory)", () => {
	afterEach(() => cleanup());

	test("CustomLink: internal link uses next/link (no target=_blank)", () => {
		render(
			<CustomLink href="/context/air">
				<span>post</span>
			</CustomLink>,
		);
		const a = screen.getByText("post").closest("a") as HTMLAnchorElement;
		expect(a).toHaveClass("gradient-link");
		expect(a).not.toHaveAttribute("target");
	});

	test("CustomLink: external link opens in new tab", () => {
		render(
			<CustomLink href="https://example.com">
				<span>ext</span>
			</CustomLink>,
		);
		const a = screen.getByText("ext").closest("a") as HTMLAnchorElement;
		expect(a).toHaveAttribute("target", "_blank");
		expect(a).toHaveClass("gradient-link");
	});

	test("CustomLink: hash link stays in-page", () => {
		render(
			<CustomLink href="#section">
				<span>anchor</span>
			</CustomLink>,
		);
		const a = screen.getByText("anchor").closest("a") as HTMLAnchorElement;
		expect(a).not.toHaveAttribute("target");
	});

	test("CustomCode highlights via sugar-high", () => {
		render(<CustomCode>const x = 1;</CustomCode>);
		const code = document.querySelector("code") as HTMLElement;
		expect(code.innerHTML).toBe('<span class="sh">const x = 1;</span>');
	});

	test("createHeadingComponent slugifies heading text into an id + anchor", () => {
		const H2 = createHeadingComponent(2);
		render(<H2>Hello World!</H2>);
		const h2 = document.querySelector("h2") as HTMLElement;
		expect(h2.id).toBe("hello-world");
		const anchor = h2.querySelector("a");
		expect(anchor?.getAttribute("href")).toBe("#hello-world");
		expect(anchor).toHaveAttribute("aria-hidden");
	});

	test("createMDXComponents returns the shared a/code/heading map and merges extras", () => {
		const map = createMDXComponents({ img: () => null });
		expect(map.a).toBe(CustomLink);
		expect(map.code).toBe(CustomCode);
		expect(typeof map.h1).toBe("function");
		expect(typeof map.h6).toBe("function");
		expect(typeof map.img).toBe("function");
	});
});

// ═══════════════════════════════════════════════════════════════════════════
// Phase 1.3 — ScreenOverlay bloom/flicker cost reduced, reduced-motion safe.
// ═══════════════════════════════════════════════════════════════════════════

describe("ScreenOverlay (Phase 1.3 — cheaper bloom / reduced-motion)", () => {
	afterEach(() => cleanup());

	test("external bloom uses the lighter -inset-3 / blur-xl / opacity-40", () => {
		const { container } = render(<ScreenOverlay />);
		const bloom = Array.from(container.querySelectorAll("div")).find((d) =>
			d.className.includes("blur-xl"),
		);
		expect(bloom).toBeTruthy();
		expect(bloom!.className).toContain("-inset-3");
		expect(bloom!.className).toContain("opacity-40");
	});

	test("crt-flicker layer is hidden under reduced motion", () => {
		const { container } = render(<ScreenOverlay />);
		const flicker = container.querySelector(".crt-flicker");
		expect(flicker).toBeInTheDocument();
		expect(flicker!.className).toContain("motion-reduce:hidden");
	});

	test("scanlines + curvature layers present and wrapper is inert", () => {
		const { container } = render(<ScreenOverlay />);
		expect(container.querySelector(".screen-scanlines")).toBeInTheDocument();
		expect(container.querySelector(".screen-curvature")).toBeInTheDocument();
		const wrapper = container.firstElementChild as HTMLElement;
		expect(wrapper.className).toContain("pointer-events-none");
		expect(wrapper).toHaveAttribute("aria-hidden", "true");
	});
});

// ═══════════════════════════════════════════════════════════════════════════
// Phase 3.15 — route layouts no longer render a nested <main id="main">.
// ═══════════════════════════════════════════════════════════════════════════

describe("Route layouts (Phase 3.15 — single main landmark)", () => {
	afterEach(() => cleanup());

	const layouts: Array<[React.ComponentType<{ children: React.ReactNode }>, string]> = [
		[ContextLayout, "Context"],
	];

	test.each(layouts)("%s renders a div (no nested <main>)", (Layout, title) => {
		const { container } = render(
			<Layout>
				<div data-testid="page">child</div>
			</Layout>,
		);
		// No nested main landmark and no duplicate id="main".
		expect(container.querySelector("main")).toBeNull();
		expect(container.querySelector('[id="main"]')).toBeNull();
		// Wrapper is a div carrying the page-width classes.
		const wrapper = container.firstElementChild as HTMLElement;
		expect(wrapper.tagName).toBe("DIV");
		expect(wrapper.className).toContain("mx-auto");
		screen.getByText(title);
		screen.getByTestId("page");
	});

	test("each route layout source file contains no <main element", () => {
		const files = [
			"app/context/layout.tsx",
		];
		for (const f of files) {
			const src = read(f);
			expect(src).not.toMatch(/<main[\s\S]*?>/);
			expect(src).not.toContain('id="main"');
		}
	});

	test("root layout keeps the single id=main landmark exactly once", () => {
		const src = read("app/layout.tsx");
		const matches = src.match(/id="main"/g) || [];
		expect(matches.length).toBe(1);
	});
});

// ═══════════════════════════════════════════════════════════════════════════
// Static guards — tokens, dead CSS removal, deleted modules, light-mode dupes.
// ═══════════════════════════════════════════════════════════════════════════

describe("Design-system static guarantees", () => {
	const css =
		read("app/globals.css") +
		fs
			.readdirSync(path.join(ROOT, "app/styles"))
			.filter((f) => f.endsWith(".css"))
			.sort()
			.map((f) => read(`app/styles/${f}`))
			.join("\n");

	test("Phase 2.6/2.7: brand tokens defined and --link-color resolved", () => {
		expect(css).toMatch(/--brand-purple:\s*#8b5cf6/);
		expect(css).toMatch(/--brand-purple-bright:\s*#a78bfa/);
		expect(css).toMatch(/--brand-cyan:\s*#06b6d4/);
		expect(css).toMatch(/--link-color:\s*var\(--brand-purple-bright\)/);
	});

	test("Phase 1.1/1.4: dead animation utilities + will-change layers removed", () => {
		const deadClasses = [
			"animate-float",
			"animate-breathe",
			"animate-wiggle",
			"animate-typewriter",
			"animate-glitch",
			"animate-matrix-rain",
			"animate-boot-pulse",
			"animate-decode-in",
			"gradient-text",
			"text-glow",
			"terminal-boot-glow",
			"parallax-slow",
			"parallax-medium",
			"parallax-fast",
			"dvd-cover-left",
			"dvd-cover-right",
		];
		for (const dead of deadClasses) {
			// Each dead utility/class must have been removed from the stylesheet.
			expect(css).not.toContain(dead);
		}
	});

	test("Phase 1.2: duplicate .light terminal blocks collapsed (each appears once)", () => {
		expect((css.match(/\.light \.terminal-input\s*\{/g) || []).length).toBe(1);
		expect((css.match(/\.light \.terminal-prompt\s*\{/g) || []).length).toBe(1);
		expect((css.match(/\.light \.terminal-result\.selected\s*\{/g) || []).length).toBe(1);
	});

	test("Phase 3.10: unified .spine--dvd and .spine--book system present", () => {
		expect(css).toContain(".spine--dvd");
		expect(css).toContain(".spine--book");
		expect(css).toContain("--spine-accent-start");
	});

	test("Phase 3.12/3.13/3.16: deleted modules are gone and unreferenced", () => {
		const deleted = [
			"app/components/Navbar.tsx",
			"app/components/Sidebar.tsx",
			"app/components/SidebarLinks.tsx",
			"app/components/MovieMDX.tsx",
			"app/components/SkeuomorphicBorder.tsx",
			"app/components/IconsContent.tsx",
			"app/lib/navData.ts",
		];
		for (const f of deleted) {
			// Each refactored-away module must be physically deleted.
			expect(exists(f)).toBe(false);
		}

		// No remaining imports of the removed modules anywhere in app/.
		const appDir = path.join(ROOT, "app");
		const offenders: string[] = [];
		const walk = (dir: string) => {
			for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
				const full = path.join(dir, entry.name);
				if (entry.isDirectory()) {
					if (entry.name === "node_modules" || entry.name === ".next") continue;
					walk(full);
				} else if (/\.(tsx?|mdx)$/.test(entry.name)) {
					// Strip comments so doc notes (e.g. "MovieMDX" in a comment)
					// don't count as live references.
					let text = fs.readFileSync(full, "utf8");
					text = text
						.replace(/\/\*[\s\S]*?\*\//g, "")
						.replace(/\/\/.*$/gm, "");
					if (
						/(Navbar|Sidebar|SidebarLinks|MovieMDX|SkeuomorphicBorder|IconsContent|navData)/.test(
							text,
						) &&
						!full.includes("DesignSystemOptimization.test.tsx")
					) {
						offenders.push(full);
					}
				}
			}
		};
		walk(appDir);
		expect(offenders).toEqual([]);
	});
});
