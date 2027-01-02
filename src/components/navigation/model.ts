import type { Navigation } from "@/cms/types";

export interface NavigationLink {
	kind: "link";
	label: string;
	/** Missing if the page does not exist. */
	href: string | undefined;
	isActive: boolean;
}

interface NavigationSeparator {
	kind: "separator";
}

export interface NavigationSection {
	kind: "section";
	id: string;
	label: string;
	links: Array<NavigationLink | NavigationSeparator>;
}

export interface NavigationMenu {
	kind: "menu";
	id: string;
	label: string;
	links: Array<NavigationLink | NavigationSeparator | NavigationSection>;
}

/** Where pages are on the website, by their id in the cms. */
type Paths = ReadonlyMap<string, string>;

type SourceEntry = Navigation["links"][number];
type SourceMenu = Extract<SourceEntry, { type: "menu" }>;
type SourceMenuEntry = SourceMenu["data"]["links"][number];
type SourceLeaf = Exclude<SourceMenuEntry, { type: "section" }>;

function normalizeLink(
	entry: Exclude<SourceLeaf, { type: "separator" }>,
	pathname: string,
	paths: Paths,
): NavigationLink {
	const href = entry.type === "page" ? paths.get(entry.data.page) : entry.data.href;
	return {
		kind: "link",
		label: entry.data.label,
		href,
		isActive:
			href?.startsWith("/") === true && (pathname === href || pathname.startsWith(`${href}/`)),
	};
}

function normalizeLeaf(
	entry: SourceLeaf,
	pathname: string,
	paths: Paths,
): NavigationLink | NavigationSeparator {
	return entry.type === "separator" ? { kind: "separator" } : normalizeLink(entry, pathname, paths);
}

/** Ids of all pages which the navigation links to. */
export function getPageIds(navigation: Navigation): Array<string> {
	return navigation.links
		.flatMap((entry) => {
			return entry.type === "menu" ? entry.data.links : [entry];
		})
		.flatMap((entry) => {
			return entry.type === "section" ? entry.data.links : [entry];
		})
		.flatMap((entry) => {
			return entry.type === "page" ? [entry.data.page] : [];
		});
}

/** Resolve CMS references once for both desktop and mobile, with IDs independent of labels. */
export function normalizeNavigation(
	navigation: Navigation,
	pathname: string,
	paths: Paths,
): Array<NavigationLink | NavigationMenu> {
	return navigation.links.map((entry, index) => {
		if (entry.type !== "menu") {
			return normalizeLink(entry, pathname, paths);
		}
		const id = `primary-navigation-${String(index)}`;
		return {
			kind: "menu",
			id,
			label: entry.data.label,
			links: entry.data.links.map((item, childIndex) => {
				if (item.type !== "section") {
					return normalizeLeaf(item, pathname, paths);
				}
				return {
					kind: "section",
					id: `${id}-section-${String(childIndex)}`,
					label: item.data.label,
					links: item.data.links.map((link) => {
						return normalizeLeaf(link, pathname, paths);
					}),
				};
			}),
		};
	});
}
