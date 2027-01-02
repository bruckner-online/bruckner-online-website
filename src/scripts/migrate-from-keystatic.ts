/* oxlint-disable typescript/switch-exhaustiveness-check -- Everything else is an error, or has a default. */
/**
 * One-off migration of content, and assets, from keystatic to `@acdh-oeaw/cms`.
 *
 * Reads a checkout which still has the keystatic content, and replaces the `content` folder of this one. Can be run
 * again when content has changed in the meantime:
 *
 * ```
 * git worktree add --detach ../keystatic-content origin/main
 * node ./src/scripts/migrate-from-keystatic.ts ../keystatic-content
 * ```
 *
 * TODO: Delete this script, and the dev dependencies `remark-gfm`, `remark-mdx`, `remark-parse`, `remark-smartypants`,
 * `unified`, `yaml`, and `@types/mdast`, once the migration is merged.
 */

import { createHash } from "node:crypto";
import { constants, globSync } from "node:fs";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";

import type { Nodes, Root } from "mdast";
import withGfm from "remark-gfm";
import withMdx from "remark-mdx";
import fromMarkdown from "remark-parse";
import withTypographicQuotes from "remark-smartypants";
import sharp from "sharp";
import { unified } from "unified";
import { parse as parseYaml } from "yaml";

import { config } from "../cms/config.ts";

type Json = Record<string, unknown>;

interface Mark {
	type: string;
	attrs?: Json;
}

interface RichTextNode {
	type: string;
	attrs?: Json;
	content?: Array<RichTextNode>;
	marks?: Array<Mark>;
	text?: string;
}

const [source] = process.argv.slice(2);

if (source == null) {
	throw new Error(
		"Usage: node ./src/scripts/migrate-from-keystatic.ts <checkout-with-keystatic-content>",
	);
}

const assetsFolder = join(source, "public", "assets", "content");
const assetsPath = "/assets/content/";
const outputFolder = "content";

/** Things to have a look at. */
const notes: Array<string> = [];

/** The entry which is being converted. */
let current = "";

/* ------------------------------------------------------------------------------------------------
 * media
 * ---------------------------------------------------------------------------------------------- */

interface MediaEntry {
	id: string;
	filename: string;
	contentType: string;
	size: number;
	width?: number;
	height?: number;
	source: string;
	isUsed: boolean;
}

const imageTypes: Record<string, { contentType: string; extension: string }> = {
	gif: { contentType: "image/gif", extension: "gif" },
	jpeg: { contentType: "image/jpeg", extension: "jpg" },
	png: { contentType: "image/png", extension: "png" },
	svg: { contentType: "image/svg+xml", extension: "svg" },
	webp: { contentType: "image/webp", extension: "webp" },
};

const fileTypes: Record<string, { contentType: string; extension: string }> = {
	".mp3": { contentType: "audio/mpeg", extension: "mp3" },
	".zip": { contentType: "application/zip", extension: "zip" },
};

function slugify(value: string): string {
	return value
		.normalize("NFKD")
		.replaceAll(/\p{M}/gu, "")
		.toLowerCase()
		.replaceAll(/[^a-z0-9]+/g, "-")
		.replaceAll(/^-+|-+$/g, "");
}

/** By path in the old assets folder. Identical files share one entry. */
const media = new Map<string, MediaEntry>();

async function readMedia(): Promise<void> {
	const paths = globSync("**/*.*", { cwd: assetsFolder }).sort();
	const byHash = new Map<string, MediaEntry>();

	for (const path of paths) {
		const content = await readFile(join(assetsFolder, path));
		const hash = createHash("sha256").update(content).digest("hex");

		let entry = byHash.get(hash);

		if (entry == null) {
			let type = fileTypes[extname(path).toLowerCase()];
			let size: { width: number; height: number } | undefined;

			if (type == null) {
				/** File extensions are not always right. */
				const metadata = await sharp(content).metadata();
				type = imageTypes[metadata.format];
				size = { width: metadata.autoOrient.width, height: metadata.autoOrient.height };
			}

			if (type == null) {
				throw new Error(`Unsupported file type of "${path}".`);
			}

			/** Files of image fields are all called "image", so use the name of the page, or slide. */
			const segments = dirname(path).split("/");
			const name = basename(path, extname(path));
			const label =
				name !== "image"
					? name
					: path.startsWith("index-page/")
						? `startseite-${String(Number(segments.at(-1)) + 1)}`
						: segments
								.slice(1)
								.filter((segment) => {
									return segment !== "index";
								})
								.join("-");

			entry = {
				id: `${slugify(label).slice(0, 50).replace(/-+$/, "")}-${hash.slice(0, 6)}`,
				filename: `${slugify(label)}.${type.extension}`,
				contentType: type.contentType,
				size: content.byteLength,
				...size,
				source: join(assetsFolder, path),
				isUsed: false,
			};
			byHash.set(hash, entry);
		}

		media.set(path, entry);
	}
}

function getMediaId(path: string): string {
	const entry = path.startsWith(assetsPath)
		? media.get(decodeURIComponent(path.slice(assetsPath.length)))
		: undefined;

	if (entry == null) {
		throw new Error(`${current}: missing asset "${path}".`);
	}

	entry.isUsed = true;

	return entry.id;
}

/* ------------------------------------------------------------------------------------------------
 * rich text
 * ---------------------------------------------------------------------------------------------- */

const processor = unified()
	.use(fromMarkdown)
	.use(withMdx)
	.use(withGfm)
	.use(withTypographicQuotes, {
		openingQuotes: { double: "„", single: "‚" },
		closingQuotes: { double: "“", single: "‘" },
	});

interface JsxElement {
	type: "mdxJsxFlowElement" | "mdxJsxTextElement";
	name: string | null;
	attributes: Array<{ type: string; name: string; value?: string | { value: string } | null }>;
	children: Array<Nodes>;
}

function isJsx(node: unknown): node is JsxElement {
	const { type } = node as { type: string };

	return type === "mdxJsxFlowElement" || type === "mdxJsxTextElement";
}

function getProps(element: JsxElement): Record<string, string | undefined> {
	return Object.fromEntries(
		element.attributes.map(({ name, value }) => {
			/** Only the tracks of audio players, which are json. */
			return [name, typeof value === "object" ? value?.value : value];
		}),
	);
}

/** Ids of pages by their path. */
const pageIds = new Map<string, string>();

function normaliseUrl(url: string): string {
	if (url.startsWith(assetsPath)) {
		return `entry:media/${getMediaId(url)}`;
	}

	if (/^[a-z]+:/i.test(url)) {
		return url;
	}

	/** Relative urls start from the page they are on, e.g. from `/forschung/links` for `content/pages/forschung/links.mdx`. */
	const { hash, pathname, search } = new URL(url, `https://localhost/${current}`);
	const id = search === "" ? pageIds.get(pathname.replaceAll(/^\/+|\/+$/g, "")) : undefined;

	if (id != null) {
		/** Links to entries are checked, and follow when the path of the page changes. */
		return `entry:pages/${id}${hash}`;
	}

	if (
		!/^\/$|^\/(?:aga\?|erstdrucke\?|lexikon\/artikel\/|werkverzeichnis\/wab\?)/.test(
			pathname + search,
		)
	) {
		notes.push(`${current}: link to "${url}" is not a page in the cms.`);
	}

	return `${pathname}${search}${hash}`;
}

function toInline(nodes: Array<Nodes>, marks: Array<Mark> = []): Array<RichTextNode> {
	return nodes.flatMap((node): Array<RichTextNode> => {
		if (isJsx(node) && node.name === "IconLink") {
			const { href, icon, label } = getProps(node);

			return [{ type: "iconLink", attrs: { label, href: normaliseUrl(href!), icon } }];
		}

		switch (node.type) {
			case "text": {
				return [
					{
						type: "text",
						text: node.value.replaceAll(/[\t\n\r ]+/g, " "),
						...(marks.length > 0 ? { marks } : {}),
					},
				];
			}

			case "strong": {
				return toInline(node.children, addMark(marks, { type: "bold" }));
			}

			case "emphasis": {
				return toInline(node.children, addMark(marks, { type: "italic" }));
			}

			case "link": {
				return toInline(
					node.children,
					addMark(marks, { type: "link", attrs: { href: normaliseUrl(node.url) } }),
				);
			}

			case "break": {
				return [{ type: "hardBreak" }];
			}

			default: {
				throw new Error(`${current}: unsupported inline node "${node.type}".`);
			}
		}
	});
}

function addMark(marks: Array<Mark>, mark: Mark): Array<Mark> {
	return marks.some(({ type }) => {
		return type === mark.type;
	})
		? marks
		: [...marks, mark];
}

/** Merges text with the same marks, and removes whitespace at the start, and end, of lines. */
function cleanInline(nodes: Array<RichTextNode>): Array<RichTextNode> {
	const merged: Array<RichTextNode> = [];

	for (const node of nodes) {
		const previous = merged.at(-1);

		if (
			node.text != null &&
			previous?.text != null &&
			JSON.stringify(previous.marks) === JSON.stringify(node.marks)
		) {
			previous.text += node.text;
		} else {
			merged.push({ ...node });
		}
	}

	for (const [index, node] of merged.entries()) {
		if (node.text == null) {
			continue;
		}

		if (index === 0 || merged[index - 1]!.type === "hardBreak") {
			node.text = node.text.replace(/^ +/, "");
		}

		if (index === merged.length - 1 || merged[index + 1]!.type === "hardBreak") {
			node.text = node.text.replace(/ +$/, "");
		}
	}

	return merged.filter((node) => {
		return node.text !== "";
	});
}

function toParagraph(nodes: Array<Nodes>): RichTextNode {
	const content = cleanInline(toInline(nodes));

	return { type: "paragraph", ...(content.length > 0 ? { content } : {}) };
}

function toBlocks(nodes: Array<Nodes>): Array<RichTextNode> {
	return nodes.flatMap((node): Array<RichTextNode> => {
		if (isJsx(node)) {
			return [node.name === "IconLink" ? toParagraph([node]) : toBlock(node)];
		}

		switch (node.type) {
			case "paragraph": {
				/** Components in a line of their own can be parsed as inline. */
				const [child] = node.children;

				return node.children.length === 1 && isJsx(child)
					? toBlocks([child])
					: [toParagraph(node.children)];
			}

			case "heading": {
				return [
					{
						type: "heading",
						attrs: { level: node.depth },
						content: cleanInline(toInline(node.children)),
					},
				];
			}

			case "list": {
				return [
					{
						type: node.ordered === true ? "orderedList" : "bulletList",
						...(node.ordered === true && node.start != null && node.start !== 1
							? { attrs: { start: node.start } }
							: {}),
						content: node.children.map((item) => {
							return { type: "listItem", content: toBlocks(item.children) };
						}),
					},
				];
			}

			case "thematicBreak": {
				return [{ type: "horizontalRule" }];
			}

			case "table": {
				const columns = Math.max(
					...node.children.map((row) => {
						return row.children.length;
					}),
				);

				return [
					{
						type: "table",
						content: node.children.map((row, index) => {
							return {
								type: "tableRow",
								/** Markdown allows rows with fewer cells than others, the editor does not. */
								content: Array.from({ length: columns }, (_, column) => {
									return {
										type: index === 0 ? "tableHeader" : "tableCell",
										content: [toParagraph(row.children[column]?.children ?? [])],
									};
								}),
							};
						}),
					},
				];
			}

			default: {
				throw new Error(`${current}: unsupported node "${node.type}".`);
			}
		}
	});
}

function toBlock(element: JsxElement): RichTextNode {
	const props = getProps(element);

	switch (element.name) {
		case "AudioPlayer": {
			const tracks = JSON.parse(props.tracks!) as Array<{ title: string; file: string }>;

			return {
				type: "audioPlayer",
				attrs: {
					tracks: tracks.map(({ title, file }) => {
						return { title, file: getMediaId(file) };
					}),
				},
			};
		}

		case "Figure": {
			const caption = toBlocks(element.children);

			return {
				type: "figure",
				attrs: {
					image: getMediaId(props.href!),
					...(props.alt ? { alt: props.alt } : {}),
					...(caption.length > 0 ? { caption: toDocument(caption) } : {}),
				},
			};
		}

		case "Organisation": {
			const { name, address, website, phone, email, logo } = props;

			return {
				type: "organisation",
				attrs: withoutEmpty({
					name,
					address,
					website,
					phone,
					email,
					logo: logo != null ? getMediaId(logo) : undefined,
				}),
			};
		}

		case "TranskriptionsTool": {
			return { type: "transkriptionsTool", attrs: {} };
		}

		case "Video": {
			const { provider, id, caption } = props;

			return { type: "video", attrs: withoutEmpty({ provider, id, caption }) };
		}

		default: {
			throw new Error(`${current}: unsupported component "${String(element.name)}".`);
		}
	}
}

function withoutEmpty(data: Json): Json {
	return Object.fromEntries(
		Object.entries(data).filter(([, value]) => {
			return value != null && value !== "";
		}),
	);
}

function toDocument(content: Array<RichTextNode>): RichTextNode {
	return { type: "doc", content: content.length > 0 ? content : [{ type: "paragraph" }] };
}

async function toRichText(markdown: string): Promise<RichTextNode> {
	const tree = (await processor.run(processor.parse(markdown))) as Root;

	return toDocument(toBlocks(tree.children));
}

/* ------------------------------------------------------------------------------------------------
 * entries
 * ---------------------------------------------------------------------------------------------- */

/** All files are written in the end, so that nothing is lost if anything fails. */
const output = new Map<string, Json>();

async function readJson<T>(path: string): Promise<T> {
	return JSON.parse(await readFile(join(source!, "content", path), "utf-8")) as T;
}

function getPageId(path: string): string {
	const id = pageIds.get(path);

	if (id == null) {
		throw new Error(`${current}: missing page "${path}".`);
	}

	return id;
}

interface PageFrontmatter {
	title: string;
	image?: string;
	summary?: string;
	"tables-striped"?: boolean;
	vita?: Array<{ period: string; description: string }>;
}

await readMedia();

const pages = globSync("**/*.mdx", { cwd: join(source, "content", "pages") })
	.sort()
	.map((file) => {
		const path = file.replace(/(?:\/index)?\.mdx$/, "");

		return { file, id: path.replaceAll("/", "-"), path };
	});

for (const { id, path } of pages) {
	pageIds.set(path, id);
}

for (const { file, id, path } of pages) {
	current = path;

	const text = await readFile(join(source, "content", "pages", file), "utf-8");
	const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);

	if (match == null) {
		throw new Error(`${current}: missing frontmatter.`);
	}

	const data = parseYaml(match[1]!) as PageFrontmatter;
	const vita = [];

	for (const { period, description } of data.vita ?? []) {
		vita.push({ period: period.trim(), description: await toRichText(description) });
	}

	output.set(
		`pages/${id}`,
		withoutEmpty({
			title: data.title.trim(),
			path,
			image: data.image != null ? getMediaId(data.image) : undefined,
			summary: data.summary,
			stripedTables: data["tables-striped"] ?? false,
			vita,
			content: await toRichText(match[2]!),
		}),
	);
}

{
	current = "index-page";

	const { hero, links, quote } = await readJson<{
		hero: {
			slides: Array<{
				title: string;
				summary: string;
				alignment: string;
				image: string;
				page: string;
			}>;
		};
		links: Array<{ title: string; summary: string; page: string }>;
		quote: string;
	}>("index-page/index.json");

	output.set(current, {
		hero: {
			slides: hero.slides.map(({ title, summary, alignment, image, page }) => {
				return {
					title: title.trim(),
					summary: summary.trim(),
					alignment,
					image: getMediaId(image),
					page: getPageId(page),
				};
			}),
		},
		quote: quote.trim(),
		links: links.map(({ title, summary, page }) => {
			return { title: title.trim(), summary: summary.trim(), page: getPageId(page) };
		}),
	});
}

{
	current = "navigation";

	interface NavigationEntry {
		discriminant: string;
		value?: { label?: string; href?: string; reference?: string; links?: Array<NavigationEntry> };
	}

	/** Like the cms does when saving an entry. */
	let count = 0;

	const toSections = (entries: Array<NavigationEntry>): Array<Json> => {
		return entries.map(({ discriminant, value }) => {
			count += 1;

			return {
				id: `section-${String(count)}`,
				type: discriminant,
				data: withoutEmpty({
					label: value?.label?.trim(),
					href: value?.href,
					page: value?.reference != null ? getPageId(value.reference) : undefined,
					links: value?.links != null ? toSections(value.links) : undefined,
				}),
			};
		});
	};

	const { links } = await readJson<{ links: Array<NavigationEntry> }>("navigation.json");

	output.set(current, { links: toSections(links) });
}

output.set("metadata", withoutEmpty(await readJson<Json>("metadata.json")));

for (const entry of new Set(media.values())) {
	const { contentType, filename, height, id, isUsed, size, width } = entry;

	if (!isUsed) {
		notes.push(`media: "${entry.source.slice(assetsFolder.length + 1)}" is not used, left out.`);
		continue;
	}

	output.set(`media/${id}`, {
		alt: "",
		filename,
		contentType,
		size,
		...(width != null ? { width, height } : {}),
		storage: "repo",
		key: `${config.collections.media.path}/${id}/${filename}`,
	});
}

await rm(outputFolder, { recursive: true, force: true });

for (const [path, data] of output) {
	const folder = join(outputFolder, path);

	await mkdir(folder, { recursive: true });
	/** The same format as the cms. */
	await writeFile(join(folder, "index.json"), `${JSON.stringify(data, null, "\t")}\n`);
}

for (const entry of new Set(media.values())) {
	if (entry.isUsed) {
		const target = join(outputFolder, "media", entry.id, entry.filename);

		await copyFile(entry.source, target, constants.COPYFILE_FICLONE);
	}
}

// oxlint-disable-next-line no-console
console.log(
	[
		`Migrated ${String(output.size)} entries, including ${String(media.size)} files.`,
		...notes,
	].join("\n"),
);
