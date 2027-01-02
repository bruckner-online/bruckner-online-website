import type { createGitHubStorage } from "@acdh-oeaw/cms/storage/github";
import { log } from "@acdh-oeaw/lib";

type GitHubStorage = ReturnType<typeof createGitHubStorage>;

/**
 * Keeps the website up while github is not available: the storage has all content in memory, but regularly asks github
 * for the latest revision, and fails without an answer. This uses the last known revision instead.
 *
 * Only for published content. Changes are still rejected, because github has to accept them.
 */
export function withLastKnownRevision(storage: GitHubStorage): GitHubStorage {
	let lastKnown: Awaited<ReturnType<GitHubStorage["resolve"]>>;

	return {
		...storage,
		async resolve(ref) {
			if (ref !== storage.publishedRef) {
				return storage.resolve(ref);
			}

			try {
				lastKnown = await storage.resolve(ref);
			} catch (error) {
				if (lastKnown == null) {
					throw error;
				}

				log.warn("Failed to get the latest revision from github, using the last known one.");
			}

			return lastKnown;
		},
	};
}
