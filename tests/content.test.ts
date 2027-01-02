import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { prepareRichText } from "../src/lib/content/rich-text.ts";

/** References, and links, between entries are checked by `pnpm run content:check`. */
void test("every page has its own path", () => {
	const paths = globSync("content/pages/*/index.json").map((file) => {
		return (JSON.parse(readFileSync(file, "utf-8")) as { path: string }).path;
	});

	assert.ok(paths.length > 0);
	assert.deepEqual(
		paths.filter((path, index) => {
			return paths.indexOf(path) !== index;
		}),
		[],
	);
});

void test("headings have unique ids", () => {
	const heading = {
		type: "heading",
		attrs: { level: 2 },
		content: [{ type: "text", text: "Frühe Jahre" }],
	};
	const { content } = prepareRichText({ type: "doc", content: [heading, heading] });

	assert.deepEqual(
		content.map((node) => {
			return node.attrs?.id;
		}),
		["frühe-jahre", "frühe-jahre-1"],
	);
});

void test("only list items with several paragraphs keep them", () => {
	const paragraph = { type: "paragraph", content: [{ type: "text", text: "Linz" }] };
	const { content } = prepareRichText({
		type: "doc",
		content: [
			{
				type: "bulletList",
				content: [
					{ type: "listItem", content: [paragraph] },
					{ type: "listItem", content: [paragraph, paragraph] },
				],
			},
		],
	});

	assert.deepEqual(content[0]?.content, [
		{ type: "listItem", content: paragraph.content },
		{ type: "listItem", content: [paragraph, paragraph] },
	]);
});

void test("links with partly formatted text are not split", () => {
	const link = { type: "link" as const, attrs: { href: "/kontakt" } };
	const bold = { type: "bold" as const };
	const { content } = prepareRichText({
		type: "doc",
		content: [
			{
				type: "paragraph",
				content: [
					{ type: "text", text: "Zum ", marks: [link] },
					{ type: "text", text: "Formular", marks: [bold, link] },
				],
			},
		],
	});

	assert.deepEqual(content[0]?.content, [
		{
			type: "siteLink",
			attrs: {
				href: "/kontakt",
				content: [
					{ type: "text", text: "Zum ", marks: [] },
					{ type: "text", text: "Formular", marks: [bold] },
				],
			},
		},
	]);
});
