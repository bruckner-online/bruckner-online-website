const paths = new Set([
	"forschung/chronologie-datenbank",
	"forschung/kopisten",
	"kontakt",
	"leben/bibliographie",
	"lexikon",
	"werkverzeichnis/wab",
]);

/**
 * Whether the website has a route of its own for the path of a page, which must not be shadowed by the catch-all route.
 */
export function hasRoute(path: string): boolean {
	return paths.has(path) || path.startsWith("forschung/kopisten/") || path.startsWith("lexikon/");
}
