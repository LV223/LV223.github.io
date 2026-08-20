import { Project, FeaturedProject } from "./types";

export const projects: Record<string, Project> = {
	"Past Projects": {
		description: "",
		noCrop: true,
	},
};

export const featuredProjects: FeaturedProject[] = [
	{
		name: "Horus",
		description: "A Self-Organizing AI Memory Engine",
		cover: "2048.png",
		coverAlt: "YTTL interface",
		links: {},
	},
];

export const projectIcons: Record<string, string> = {
	AirPosture: "/images/projects/Air8.png",
	YTTL: "/images/projects/ht3.png",
	default: "/images/projects/ht3.png",
};

export const orbitingImages = [
	{
		angle: 90,
		image: "/images/projects/f.png",
		alt: "Lemotsh",
		speedMultiplier: 1.0,
		orbitRadiusMultiplier: 1.0,
		scaleRange: [0.88, 1.15],
		opacityRange: [0.75, 1.0],
		rotationSpeed: 1.8,
		orbitOffset: 0,
	},
	{
		angle: 270,
		image: "/images/projects/bros.png",
		alt: "Context/Note",
		hoverGif: "/images/projects/bn.gif",
		speedMultiplier: 1.0,
		orbitRadiusMultiplier: 1.0,
		scaleRange: [0.95, 1.2],
		opacityRange: [0.75, 1.0],
		rotationSpeed: 3,
		orbitOffset: 0,
	},
	{
		angle: 337.5,
		image: "/images/projects/air3d.png",
		alt: "AIR",
		hoverGif: "/images/air/real-time.gif",
		speedMultiplier: 1.0,
		orbitRadiusMultiplier: 1.0,
		scaleRange: [0.9, 1.15],
		opacityRange: [0.8, 1.0],
		rotationSpeed: 2,
		orbitOffset: 0,
	},
	{
		angle: 0,
		image: "/images/projects/bros-hs.png",
		alt: "Melee-AI",
		hoverGif: "/images/projects/bro.gif",
		speedMultiplier: 1.0,
		orbitRadiusMultiplier: 1.0,
		scaleRange: [0.9, 1.15],
		opacityRange: [0.8, 1.0],
		rotationSpeed: 1.0,
		orbitOffset: 0,
	},
];
