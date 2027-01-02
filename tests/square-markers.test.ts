import assert from "node:assert/strict";
import { test } from "node:test";

import { prepareRichText } from "../src/lib/content/rich-text.ts";

void test("square bullets are replaced with decorative markers", () => {
	const marks = [{ type: "bold" as const }];

	assert.deepEqual(
		prepareRichText({
			type: "doc",
			content: [
				{
					type: "paragraph",
					content: [{ type: "text", text: "■ 4. September: Geburt. ■ 1832: Schule.", marks }],
				},
			],
		}),
		{
			type: "doc",
			content: [
				{
					type: "paragraph",
					content: [
						{ type: "squareMarker" },
						{ type: "text", text: " 4. September: Geburt. ", marks },
						{ type: "squareMarker" },
						{ type: "text", text: " 1832: Schule.", marks },
					],
				},
			],
		},
	);
});
