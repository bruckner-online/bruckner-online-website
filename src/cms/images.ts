import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { ImageService } from "@acdh-oeaw/cms";
import { createSharpImageService } from "@acdh-oeaw/cms/images/sharp";

/**
 * Resizes images on request, like the default of the cms, but looks for a prepared file first. These are created in the
 * build, see `@/cms/static-media`, because the first request for an image has to download the original from github
 * otherwise. So only images which were uploaded after the build are resized on request.
 *
 * Files in the media library are never replaced, so prepared files cannot be outdated.
 */
export function createImageService(): ImageService {
	const folder = join(process.cwd(), "dist", "media-variants");
	const service = createSharpImageService();
	const { config, transformer } = service.transform!;

	return {
		loader: service.loader,
		transform: {
			config,
			transformer: {
				async get(key, options, load) {
					const { format, height, quality, resize, width } = options;

					if (format === "webp" && height == null && quality == null && resize === "fit") {
						/** The cms only gets here with the id, and filename, of an existing media entry. */
						const file = await readFile(join(folder, key, `${String(width)}.webp`)).catch(() => {
							return null;
						});

						if (file != null) {
							return { body: new Uint8Array(file), contentType: "image/webp" };
						}
					}

					return transformer.get(key, options, load);
				},
			},
		},
	};
}
