import "./globals.css";
import localFont from "next/font/local";
import { Newsreader } from "next/font/google";
import { VercelTrackers } from "@/components/VercelTrackers";
import mergeMetadata from "@/lib/mergeMetadata";
import { CustomCursor } from "@/components/CustomCursor";
import { ClientLayout } from "@/components/ClientLayout";
import { PageTransition } from "@/components/PageTransition";
import { BootAnimation } from "@/components/BootAnimation";

export const metadata = mergeMetadata();

export const viewport = {
	themeColor: "#8b5cf6",
	initialScale: 1,
	maximumScale: 1,
	// Required on iOS for `env(safe-area-inset-*)` to resolve — without it
	// Safari letterboxes the page and the CRT terminal modal's bottom edge
	// (deck / power button) can sit under the home indicator.
	viewportFit: "cover",
};

const IoskeleyMono = localFont({
	src: [
		{							path: "../public/TTF/IoskeleyMono-Light.woff2",
			weight: "300",
			style: "normal",
		},
		{							path: "../public/TTF/IoskeleyMono-Regular.woff2",
			weight: "400",
			style: "normal",
		},
		{							path: "../public/TTF/IoskeleyMono-Medium.woff2",
			weight: "500",
			style: "normal",
		},
		{							path: "../public/TTF/IoskeleyMono-SemiBold.woff2",
			weight: "600",
			style: "normal",
		},
		{							path: "../public/TTF/IoskeleyMono-Bold.woff2",
			weight: "700",
			style: "normal",
		},
		{							path: "../public/TTF/IoskeleyMono-ExtraBold.woff2",
			weight: "800",
			style: "normal",
		},
		{							path: "../public/TTF/IoskeleyMono-LightItalic.woff2",
			weight: "300",
			style: "italic",
		},
		{							path: "../public/TTF/IoskeleyMono-Italic.woff2",
			weight: "400",
			style: "italic",
		},
		{							path: "../public/TTF/IoskeleyMono-MediumItalic.woff2",
			weight: "500",
			style: "italic",
		},
		{							path: "../public/TTF/IoskeleyMono-SemiBoldItalic.woff2",
			weight: "600",
			style: "italic",
		},
		{							path: "../public/TTF/IoskeleyMono-BoldItalic.woff2",
			weight: "700",
			style: "italic",
		},
		{							path: "../public/TTF/IoskeleyMono-ExtraBoldItalic.woff2",
			weight: "800",
			style: "italic",
		},
	],
	variable: "--font-ioskeley-mono",
	display: "swap",
});

const newsreader = Newsreader({
	subsets: ["latin"],
	weight: ["400", "500"],
	style: ["normal", "italic"],
	variable: "--font-prose",
	display: "swap",
});

export default function RootLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<html
			lang="en"
			className={`dark ${IoskeleyMono.variable} ${newsreader.variable} scroll-smooth [scrollbar-gutter:stable]`}
			style={{ fontFamily: "var(--font-ioskeley-mono), monospace" }}
		>
			<body className="relative flex min-h-screen max-w-full flex-col items-center gap-6 px-3 pb-6 dark:bg-dark-base sm:gap-8 sm:px-4 sm:pb-8 lg:mx-auto lg:max-w-7xl lg:flex-row">
				<ClientLayout>
					<main
						id="main"
						className="relative mx-auto flex w-full max-w-full grow flex-col items-center justify-center px-1 lg:max-w-[60%]"
					>
						<PageTransition>{children}</PageTransition>
					</main>
				</ClientLayout>

				<VercelTrackers />
				<CustomCursor />
				<BootAnimation />
			</body>
		</html>
	);
}
