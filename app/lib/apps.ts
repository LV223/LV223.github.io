import type { Project } from "@/config/types";

export const apps: Record<string, Project> = {
	"Melee-AI": {
		cover: "bro.gif",
		coverAlt: "Melee-AI demo animation",
		description: "Fine-tuning AI from zero to combo-ready in Melee",
		links: {
			"Coming Soon": "",
		},
	},
	"Air Intelligence": {
		cover: "air-ban.png",
		coverAlt: "Quoter's logo, a speech bubble with three dots inside.",
		description: "AirPods as  spatial AI coach",
		links: {
			iOSApp: "/context/air",
		},
	},
	MDECK: {
		cover: "md.png",
		coverAlt: "MiniDisc-inspired MP3 player UI",
		description:
			"A native macOS MP3 player with a retro MiniDisc-inspired aesthetic.",
		links: {
			macOSApp: "https://github.com/allenv0/MDECK#mdeck",
		},
	},
	CoPod: {
		cover: "copod.jpeg",
		coverAlt: "Quoter's logo, a speech bubble with three dots inside.",
		description: "Podcasts That Talk Back",
		links: {
			WebApp: "/context/copod",
		},
	},
	"Logo Designs": {
		cover: "daft.gif",
		coverAlt:
			"A text input that says 'Ask me anything' with a submit button.",
		description: "(2013-now) selected iOS/macOS App logo design",
		links: {},
	},
	Past: {
		description: "",
		noCrop: true,
	},
	Horus: {
		cover: "h.gif",
		coverAlt: "Quoter's logo, a speech bubble with three dots inside.",
		description: "(2025-paused) AI drone project",
		links: {},
	},
	YTTL: {
		cover: "New-yttl.gif",
		coverAlt: "Quoter's logo, a speech bubble with three dots inside.",
		description: "(2025) Perplexity for YouTube lists (Moved to CoPod)",
		links: {
			CoPod: "/context/copod",
		},
	},
	Pensieve: {
		cover: "pensieve.gif",
		coverAlt:
			"A text input that says 'Ask me anything' with a submit button.",
		description: "(2023) OpenAI-CLIP-based photo search on macOS",
		links: {},
	},
	"Miurror iOS": {
		cover: "miudemo.gif",
		coverAlt:
			"A text input that says 'Ask me anything' with a submit button.",
		description:
			"(2022) A messenger app that shows you the facial reactions of your friends in virtual avatars when they read/reply to your message",
		links: {
			"Demo & Deck": "context/miurror",
		},
	},
	"Homie iOS Widget": {
		cover: "homie.jpeg",
		coverAlt:
			"A text input that says 'Ask me anything' with a submit button.",
		description: "(2023) iMessage/Call your homie on iPhone homescreen",
		links: {
			Demo: "https://player.vimeo.com/video/841198005?h=8c9e772448",
		},
	},
	"Pamily (Mobiusbobs)": {
		cover: "pamily.jpeg",
		coverAlt:
			"Most followed vc publication on Medium (beat a16z, Sequoia, Accel, Lightspeed…)",
		description:
			"Tiktok for Pets before Tiktok was a thing. Reached 500M+ views globally. Funded by YouTube cofounder. (failed)",
		links: {
			Giphy: "https://giphy.com/pamily",
		},
	},
	"7 Ventures": {
		cover: "77.png",
		coverAlt:
			"Most followed vc publication on Medium (beat a16z, Sequoia, Accel, Lightspeed…)",
		description:
			"(2020 sold) 7V was the most followed vc publication on Medium (beat a16z, Sequoia, Accel, Lightspeed…)",
		links: {},
	},
	"Brains (IPFS-Based Digital Brains Network)": {
		cover: "brains.gif",
		coverAlt:
			"Most followed vc publication on Medium (beat a16z, Sequoia, Accel, Lightspeed…)",
		description:
			"(Archived in 2020) Inspired by Ghost in the Shell (攻殻機動隊 シェルのゴースト), I believe the future of collective intelligence is a composable knowledge base network. (community fork)",
		links: {
			Forks: "https://github.com/search?q=brains+allenlee&type=code",
		},
	},
	"Project X": {
		cover: "drone.jpeg",
		coverAlt:
			"A text input that says 'Ask me anything' with a submit button.",
		description: "(2014) Swarm drones near Taipei 101",
		links: {
			Video: "https://vimeo.com/111901733",
		},
	},
	Batdrone: {
		cover: "droneg0v.jpeg",
		coverAlt:
			"A text input that says 'Ask me anything' with a submit button.",
		description: "(2014) G0V Hacking Conference demo with Milu and Kevin",
		links: {
			HackPad: "https://g0v.hackpad.tw/BatDrone--BB8UPY6SPCD",
		},
	},
	"Archi Lab": {
		cover: "archi.png",
		coverAlt:
			"A text input that says 'Ask me anything' with a submit button.",
		description: "(2010-2013) Pre-2010 EDM Production Studio",
		links: {
			Tracks: "https://soundcloud.com/archilab/tracks",
		},
	},
};

export default apps;
