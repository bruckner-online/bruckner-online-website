import type { Reader } from "@acdh-oeaw/cms";
import { assert } from "@acdh-oeaw/lib";

import type { config } from "@/cms/config";

/** Reads a page which a route of the website depends on, by its id in the cms. */
export async function getPage(content: Reader<typeof config>, id: string) {
	const page = await content.entry("pages", id);
	assert(page, `Missing page "${id}".`);

	return page.data;
}
