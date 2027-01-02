import type { RichTextDocument } from "@acdh-oeaw/cms/schema";
import GithubSlugger from "github-slugger";

/**
 * `<RichText>` of the cms only accepts components for custom blocks. So this replaces nodes which need a component of the
 * website with such blocks, which only exist while rendering:
 *
 * - `siteHeading`: headings with an id, so that links can lead to them.
 * - `siteLink`: links, because the cms splits those with partly formatted text into several.
 * - `squareMarker`: a literal "■", which vita entries use as bullet. Open Sans lacks it, so browsers render a fallback font
 *   glyph that sits off the baseline.
 *
 * It also removes the paragraph in list items which only have one, for lists without spacing between items.
 */

interface Node {
	type: string;
	attrs?: Record<string, unknown>;
	content?: Array<Node>;
	marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
	text?: string;
}

const marker = "■";

function getText(nodes: Array<Node>): string {
	return nodes
		.map((node) => {
			return node.text ?? getText(node.content ?? []);
		})
		.join("");
}

function getHref(node: Node): unknown {
	return node.marks?.find((mark) => {
		return mark.type === "link";
	})?.attrs?.href;
}

function groupLinks(nodes: Array<Node>): Array<Node> {
	const result: Array<Node> = [];
	let current: { content: Array<Node>; href: unknown } | undefined;

	for (const node of nodes) {
		const href = getHref(node);

		if (href == null) {
			current = undefined;
			result.push(node);
			continue;
		}

		if (current?.href !== href) {
			current = { content: [], href };
			result.push({ type: "siteLink", attrs: current });
		}

		current.content.push({
			...node,
			marks: node.marks?.filter((mark) => {
				return mark.type !== "link";
			}),
		});
	}

	return result;
}

function replaceMarkers(node: Node): Array<Node> {
	return (node.text ?? "").split(marker).flatMap((text, index) => {
		return [
			...(index > 0 ? [{ type: "squareMarker" }] : []),
			...(text !== "" ? [{ ...node, text }] : []),
		];
	});
}

function unwrapListItem(content: Array<Node>): Array<Node> {
	const [first, ...rest] = content;

	const isTight =
		first?.type === "paragraph" &&
		rest.every((node) => {
			return node.type !== "paragraph";
		});

	return isTight ? [...(first.content ?? []), ...rest] : content;
}

export function prepareRichText(document: RichTextDocument): RichTextDocument {
	const slugger = new GithubSlugger();

	function visit(node: Node): Array<Node> {
		if (node.text != null) {
			return replaceMarkers(node);
		}

		if (node.content == null) {
			return [node];
		}

		const content = groupLinks(node.content.flatMap(visit));

		switch (node.type) {
			case "heading": {
				const id = slugger.slug(getText(node.content));

				return [{ type: "siteHeading", attrs: { content, id, level: node.attrs?.level } }];
			}

			case "listItem": {
				return [{ ...node, content: unwrapListItem(content) }];
			}

			default: {
				return [{ ...node, content }];
			}
		}
	}

	return visit(document)[0] as RichTextDocument;
}
