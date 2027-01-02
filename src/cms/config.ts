import {
	block,
	collection,
	createMediaCollection,
	defineConfig,
	fields,
	optional,
	singleton,
} from "@acdh-oeaw/cms/schema";
import * as v from "valibot";

/**
 * Loaded by the server, by the admin ui in the browser, and by `acdh-cms check-content` in plain node.js. So this must
 * not import server-only code, and cannot use import aliases.
 */

const required = [v.minLength<string, 1>(1)];

/**
 * Typed explicitly, because `@acdh-oeaw/cms@0.9` does not infer the types of blocks when the `validation` of
 * `fields.blocks()` has generic actions like `v.minLength(1)`.
 */
// oxlint-disable-next-line typescript/no-explicit-any
const atLeastOne = [v.minLength<Array<any>, 1>(1)];

/** First segments of urls which belong to the cms, or to error pages. */
const reservedSegments = new Set(["404", "500", "admin", "api", "media", "preview"]);

const text = {
	marks: ["bold", "italic", "strike", "code", "superscript", "subscript", "link"],
	linkCollections: ["pages", "media"],
} as const;

export const audioPlayer = block({
	label: "Audio player",
	fields: {
		tracks: fields.array(
			fields.object({
				label: "Track",
				fields: {
					title: fields.text({ label: "Title", validation: required }),
					file: fields.reference({
						label: "File",
						description: "Upload audio files in the media library first.",
						collection: "media",
					}),
				},
			}),
			{ label: "Tracks", validation: [v.minLength(1)] },
		),
	},
});

const embed = block({
	label: "Embed",
	fields: {
		href: fields.url({
			label: "URL",
			description: "The other website must allow to be embedded.",
		}),
		caption: optional(
			fields.text({ label: "Caption", description: "Describes the content for screen readers." }),
		),
	},
});

const figure = block({
	label: "Figure",
	fields: {
		image: fields.image({ label: "Image" }),
		alt: optional(
			fields.textarea({
				label: "Alternative text",
				description: "Only needed to replace the alternative text in the media library.",
			}),
		),
		caption: optional(fields.richText({ label: "Caption", ...text })),
	},
});

const organisation = block({
	label: "Organisation",
	fields: {
		name: fields.text({ label: "Name", validation: required }),
		address: optional(fields.textarea({ label: "Address" })),
		website: optional(fields.url({ label: "Website" })),
		phone: optional(fields.text({ label: "Phone" })),
		email: optional(fields.email({ label: "Email" })),
		logo: optional(fields.image({ label: "Logo" })),
	},
});

const transkriptionsTool = block({ label: "Transkribus tool", fields: {} });

export const video = block({
	label: "Video",
	fields: {
		provider: fields.select({
			label: "Provider",
			options: [{ label: "YouTube", value: "youtube" }],
			defaultValue: "youtube",
		}),
		id: fields.text({ label: "Video ID", validation: required }),
		caption: optional(fields.text({ label: "Caption" })),
	},
});

const footnote = block({
	label: "Footnote",
	fields: { content: fields.richText({ label: "Text", ...text }) },
});

const iconLink = block({
	label: "Icon link",
	fields: {
		label: fields.text({
			label: "Label",
			description: "Not visible, but read by screen readers.",
			validation: required,
		}),
		href: fields.url({ label: "URL", allowRelative: true }),
		/** Icons must be included in `astro.config.ts` as well. */
		icon: fields.select({
			label: "Icon",
			options: [{ label: "Camera", value: "lucide:camera" }],
			defaultValue: "lucide:camera",
		}),
	},
});

const navigationLink = block({
	label: "Link",
	fields: {
		label: fields.text({ label: "Label", validation: required }),
		href: fields.url({ label: "URL", allowRelative: true }),
	},
});

const navigationPage = block({
	label: "Page",
	fields: {
		label: fields.text({ label: "Label", validation: required }),
		page: fields.reference({ label: "Page", collection: "pages" }),
	},
});

const navigationSeparator = block({ label: "Separator", fields: {} });

const navigationSection = block({
	label: "Section",
	fields: {
		label: fields.text({ label: "Label", validation: required }),
		links: fields.blocks({
			label: "Links",
			blocks: { link: navigationLink, page: navigationPage, separator: navigationSeparator },
			validation: atLeastOne,
		}),
	},
});

const navigationMenu = block({
	label: "Menu",
	fields: {
		label: fields.text({ label: "Label", validation: required }),
		links: fields.blocks({
			label: "Links",
			blocks: {
				link: navigationLink,
				page: navigationPage,
				section: navigationSection,
				separator: navigationSeparator,
			},
			validation: atLeastOne,
		}),
	},
});

export const config = defineConfig({
	/** Uploads do not need a deployment. Files are part of the next one, e.g. when the page which uses them is published. */
	commitMessage({ action, label }) {
		const message = `content: ${action} ${label}`;

		return action === "upload" ? `${message} [skip ci]` : message;
	},
	/** Most pages are prerendered, and cannot show drafts, see `src/pages/preview/[...path].astro`. */
	previewPath: "/preview",
	collections: {
		pages: collection({
			label: "Pages",
			path: "content/pages",
			slug: { from: "title" },
			sort: { field: "path", direction: "asc" },
			contentField: "content",
			fields: {
				title: fields.text({ label: "Title", validation: required }),
				path: fields.text({
					label: "Path",
					description:
						'Where the page is on the website, e.g. "leben/linz". Changing it breaks links from other websites.',
					validation: [
						v.regex(
							/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/,
							"Must only contain lowercase letters, digits, and single hyphens, separated by slashes.",
						),
						v.check((path) => {
							return !reservedSegments.has(path.split("/")[0]!);
						}, "This path is used by the website itself."),
					],
				}),
				image: optional(fields.image({ label: "Image" })),
				summary: optional(fields.textarea({ label: "Summary" })),
				stripedTables: fields.boolean({
					label: "Striped tables",
					description: "Different background colors for even and odd rows in tables.",
				}),
				vita: fields.array(
					fields.object({
						label: "Vita entry",
						fields: {
							period: fields.text({ label: "Period", validation: required }),
							description: fields.richText({ label: "Description", ...text }),
						},
					}),
					{ label: "Vita entries" },
				),
				content: fields.richText({
					label: "Content",
					...text,
					nodes: [
						"heading",
						"bulletList",
						"orderedList",
						"blockquote",
						"codeBlock",
						"horizontalRule",
						"table",
					],
					headingLevels: [2, 3, 4, 5],
					blocks: { audioPlayer, embed, figure, organisation, transkriptionsTool, video },
					inlineBlocks: { footnote, iconLink },
				}),
			},
			preview({ data }) {
				return `/${data.path}`;
			},
		}),
		media: createMediaCollection(),
	},
	singletons: {
		indexPage: singleton({
			label: "Home page",
			path: "content/index-page",
			fields: {
				hero: fields.object({
					label: "Hero section",
					fields: {
						slides: fields.array(
							fields.object({
								label: "Slide",
								fields: {
									title: fields.text({ label: "Title", validation: required }),
									summary: fields.textarea({ label: "Summary", validation: required }),
									alignment: fields.select({
										label: "Summary alignment",
										options: [
											{ label: "Left", value: "left" },
											{ label: "Right", value: "right" },
										],
										defaultValue: "left",
									}),
									image: fields.image({ label: "Image" }),
									page: fields.reference({ label: "Page", collection: "pages" }),
								},
							}),
							{ label: "Slides", validation: [v.minLength(1)] },
						),
					},
				}),
				quote: fields.textarea({ label: "Quote", validation: required }),
				links: fields.array(
					fields.object({
						label: "Link",
						fields: {
							title: fields.text({ label: "Title", validation: required }),
							summary: fields.textarea({ label: "Summary", validation: required }),
							page: fields.reference({ label: "Page", collection: "pages" }),
						},
					}),
					{ label: "Links", validation: [v.minLength(1)] },
				),
			},
			preview() {
				return "/";
			},
		}),
		metadata: singleton({
			label: "Metadata",
			path: "content/metadata",
			fields: {
				title: fields.text({ label: "Site title", validation: required }),
				shortTitle: fields.text({ label: "Short site title", validation: required }),
				description: fields.textarea({ label: "Site description", validation: required }),
				twitter: optional(fields.text({ label: "Twitter handle" })),
			},
		}),
		navigation: singleton({
			label: "Navigation",
			path: "content/navigation",
			fields: {
				links: fields.blocks({
					label: "Links",
					blocks: { link: navigationLink, page: navigationPage, menu: navigationMenu },
					validation: atLeastOne,
				}),
			},
			preview() {
				return "/";
			},
		}),
	},
});
