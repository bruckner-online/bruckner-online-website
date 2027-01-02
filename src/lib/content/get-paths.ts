import type { Reader } from "@acdh-oeaw/cms";

import type { config } from "@/cms/config";

/** Resolves references to pages, to where these are on the website. */
export async function getPaths(
	content: Reader<typeof config>,
	ids: Array<string>,
): Promise<Map<string, string>> {
	const pages = await content.entries("pages", [...new Set(ids)]);

	return new Map(
		pages.map((page) => {
			return [page.id, `/${page.data.path}`];
		}),
	);
}
