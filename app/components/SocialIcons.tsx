import clsx from "clsx";
import { IconMail } from "@tabler/icons-react";

const social: {
	Icon: typeof IconMail;
	IconFilled: typeof IconMail;
	label: string;
	href: string;
	color: string;
}[] = [];

export default function SocialIcons() {
	return social.map(({ href, Icon, IconFilled, label, color }) => (
		<a
			href={href}
			key={href}
			className="group relative h-11 w-11 rounded-md p-2 transition ease-in-out hover:bg-zinc-300/50 dark:hover:bg-zinc-700/50"
			title={label}
			target="_blank"
		>
			<Icon
				size={28}
				className="absolute transition ease-in-out group-hover:opacity-0"
			/>
			<IconFilled
				size={28}
				className={clsx(
					"absolute opacity-0 transition ease-in-out group-hover:opacity-100",
					color,
				)}
			/>
		</a>
	));
}
