// Test setup file
import "@testing-library/jest-dom";

// Mock IntersectionObserver
const mockIntersectionObserver = jest.fn();
mockIntersectionObserver.mockReturnValue({
	observe: () => null,
	unobserve: () => null,
	disconnect: () => null,
});
window.IntersectionObserver = mockIntersectionObserver;

// Mock localStorage (properly stores values)
let localStorageStore = {};
const localStorageMock = {
	getItem: jest.fn((key) => localStorageStore[key] ?? null),
	setItem: jest.fn((key, value) => { localStorageStore[key] = value; }),
	removeItem: jest.fn((key) => { delete localStorageStore[key]; }),
	clear: jest.fn(() => { localStorageStore = {}; }),
};
Object.defineProperty(window, "localStorage", {
	value: localStorageMock,
});

// Mock next/image
jest.mock("next/image", () => ({
	__esModule: true,
	default: ({ fill, priority, unoptimized, ...props }) => {
		return <img {...props} />;
	},
}));

// Mock next/navigation
jest.mock("next/navigation", () => ({
	useRouter: () => ({
		push: jest.fn(),
		back: jest.fn(),
	}),
}));

// Mock next-themes
jest.mock("next-themes", () => ({
	useTheme: () => ({
		resolvedTheme: "dark",
		setTheme: jest.fn(),
	}),
}));

// Mock auto-animate
jest.mock("@formkit/auto-animate", () => ({
	__esModule: true,
	default: () => {},
}));

// Mock ResizeObserver
window.ResizeObserver = jest.fn().mockImplementation(() => ({
	observe: jest.fn(),
	unobserve: jest.fn(),
	disconnect: jest.fn(),
}));
