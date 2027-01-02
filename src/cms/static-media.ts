import { copyFile, glob, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createSharpImageService, transformWithSharp } from "@acdh-oeaw/cms/images/sharp";
import type { AstroIntegration } from "astro";

/** Like in the cms, e.g. svg images are not resized. */
const imageExtensions = new Set([".avif", ".gif", ".jpg", ".png", ".webp"]);

/**
 * Adds files from the media library to the build, so that only files which were uploaded after the build are requested
 * from github:
 *
 * - Images in all sizes, for `@/cms/images`. These are not public, because the url of a resized image has a query.
 * - All other files, i.e. mostly audio, at the same url the cms serves them from. Static files take precedence.
 */
export function staticMedia(): AstroIntegration {
	return {
		name: "static-media",
		hooks: {
			async "astro:build:done"({ dir, logger }) {
				const publicFolder = join(fileURLToPath(dir), "media");
				const variantsFolder = join(fileURLToPath(dir), "..", "media-variants");
				const { sizes } = createSharpImageService().transform!.config;

				const files: Array<string> = [];
				const images: Array<string> = [];

				for await (const path of glob("*/*.*", { cwd: join("content", "media") })) {
					const extension = extname(path);

					if (imageExtensions.has(extension)) {
						images.push(path);
					} else if (extension !== ".json") {
						files.push(path);
					}
				}

				for (const path of files) {
					const target = join(publicFolder, path);
					await mkdir(dirname(target), { recursive: true });
					await copyFile(join("content", "media", path), target);
				}

				for (const path of images) {
					const original = await readFile(join("content", "media", path));
					await mkdir(join(variantsFolder, path), { recursive: true });

					await Promise.all(
						sizes.map(async (width) => {
							const { body } = await transformWithSharp(original, {
								format: "webp",
								resize: "fit",
								width,
							});
							await writeFile(join(variantsFolder, path, `${String(width)}.webp`), body);
						}),
					);
				}

				logger.info(
					`Added ${String(files.length)} files, and ${String(images.length)} images, from the media library.`,
				);
			},
		},
	};
}
