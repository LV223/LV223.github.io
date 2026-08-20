"use client";

import Link from "next/link";
import { IconLoader2, IconPower } from "@tabler/icons-react";
import Image from "next/image";
import { useState } from "react";
import clsx from "clsx";

export const metadata = {
	title: "404: System Error",
};

export default function NotFound() {
	const [src, setSrc] = useState("/images/context/code.png");
	const [loading, setLoading] = useState(true);

	return (
		<div className="flex min-h-screen flex-col items-center justify-center px-4 py-8">
			<div className="retro-error-screen w-full max-w-xl">
				{/* Head strip */}
				<div className="retro-error-screen__head px-3 py-2">
					<span className="retro-error-screen__led" aria-hidden="true" />
					<span className="retro-error-screen__title">
						System Error
					</span>
					<span className="font-mono text-[10px] tracking-widest text-[var(--term-fg)] opacity-60">
						0x4F2A
					</span>
				</div>

				<div className="relative z-[3] flex flex-col items-center gap-6 p-4 sm:p-8">
					<div className="w-full text-left">
						<div className="font-mono text-xs tracking-widest text-[var(--term-error)]">
							ERR_SYS_PAGE_NOT_FOUND
						</div>
						<div className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--term-fg)] opacity-50">
							Diagnostic snapshot captured — kernel intact
						</div>
					</div>

					{/* Snapshot frame — mini CRT screen */}
					<div className="relative w-full overflow-hidden border border-[var(--term-head-border)] bg-black/60 shadow-[inset_0_0_18px_var(--term-glow-strong),inset_0_0_60px_rgba(0,0,0,0.7)]">
						<div
							className="pointer-events-none absolute inset-0 z-10 opacity-40"
							style={{
								backgroundImage:
									"repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.2) 2px, rgba(0,0,0,0.2) 4px)",
							}}
						/>

						{loading && (
							<IconLoader2
								className="retro-loading__spinner absolute inset-0 m-auto"
								size={32}
							/>
						)}

						<div className="relative aspect-video w-full">
							<Image
								src={src}
								alt="Diagnostic snapshot"
								fill
								className={clsx("object-cover transition-opacity duration-300", {
									"opacity-0": loading && typeof window !== "undefined",
								})}
								unoptimized
								onLoad={() => setLoading(false)}
							/>
							<div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent" />
						</div>

						<div className="relative flex items-center justify-between border-t border-[var(--term-head-border)] px-3 py-1.5">
							<div className="flex items-center gap-2">
								<span className="retro-post-card__led" aria-hidden="true" />
								<span className="font-mono text-[10px] uppercase tracking-widest text-[var(--term-error)]">
									Snapshot
								</span>
							</div>
							<span className="font-mono text-[10px] text-[var(--term-fg)] opacity-60">
								diagnostic_001.png
							</span>
						</div>
					</div>

					<div className="flex w-full flex-col items-center gap-5 text-center">
						<div className="max-w-md">
							<p className="text-sm leading-6 text-[var(--term-fg)] opacity-80">
								The requested resource could not be located in the
								current filesystem. All system processes remain
								operational.
							</p>
						</div>

						<Link
							href="/"
							className="retro-btn px-5 py-2.5 font-semibold"
						>
							<IconPower
								size={18}
								className="transition-transform duration-200 group-hover:rotate-180"
							/>
							Reboot System
						</Link>
					</div>
				</div>
			</div>
		</div>
	);
}