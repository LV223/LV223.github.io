import { createContentCollectionPlugin } from "@content-collections/next";

const withContent = createContentCollectionPlugin({
	configPath: "./app/lib/content.ts",
});

export default withContent({
	images: {
		deviceSizes: [320, 448, 640, 768, 896, 1280, 1600],
		unoptimized: true,
	},
	output: "export",
	webpack: (config, { isServer }) => {
		if (!isServer) {
			config.resolve.fallback = {
				...config.resolve.fallback,
				fs: false,
				path: false,
				url: false,
				"onnxruntime-node": false,
			};
		}
		return config;
	},
	// Note: async headers() removed - not compatible with static export
	// If using custom domain: remove basePath
	// If using GitHub Pages with repo name: uncomment and set to your repo name
	// basePath: "/repo-name",
});
