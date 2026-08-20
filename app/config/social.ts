import { SocialLink } from "./types";
import { IconBook } from "@tabler/icons-react";

export const socialLinks: SocialLink[] = [
	{
		name: "context",
		href: "/context",
		icon: IconBook,
		label: "Context",
	},
];

export const siteConfig = {
	name: "LV223",
	description: "Software Developer & Designer",
	centralImage: {
		src: "/images/projects/mac2.png",
		alt: "LV223",
		width: 320,
		height: 320,
	},
};
