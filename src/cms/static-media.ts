import { copyFile, glob, mkdir } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroIntegration } from "astro";

/** Served by the cms, because these are resized on request. Prerendered pages have their own, optimised copies. */
const imageExtensions = new Set([".avif", ".gif", ".jpg", ".png", ".svg", ".webp"]);

/**
 * Adds files from the media library which are not images, i.e. mostly audio, to the build, at the same url the cms serves
 * them from. Static files take precedence, so only files which were uploaded after the build are requested from github.
 */
export function staticMedia(): AstroIntegration {
	return {
		name: "static-media",
		hooks: {
			async "astro:build:done"({ dir, logger }) {
				const outputFolder = join(fileURLToPath(dir), "media");
				let count = 0;

				for await (const path of glob("*/*.*", { cwd: join("content", "media") })) {
					const extension = extname(path);

					if (extension !== ".json" && !imageExtensions.has(extension)) {
						const target = join(outputFolder, path);
						await mkdir(dirname(target), { recursive: true });
						await copyFile(join("content", "media", path), target);
						count += 1;
					}
				}

				logger.info(`Added ${String(count)} files from the media library.`);
			},
		},
	};
}
