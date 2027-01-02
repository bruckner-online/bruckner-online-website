import { createHash } from "node:crypto";
import { glob, readFile } from "node:fs/promises";

import type { createGitHubClient } from "@acdh-oeaw/cms/storage/github";

type GitHubClient = ReturnType<typeof createGitHubClient>;

const blobPathPattern = /^\/git\/blobs\/(?<sha>[\da-f]+)$/;

/** All entries in the docker image, by the checksum which git uses for them. */
async function readEntries(): Promise<Map<string, string>> {
	const entries = new Map<string, string>();

	for await (const file of glob("content/**/index.json")) {
		const content = await readFile(file);
		const sha = createHash("sha1")
			.update(`blob ${String(content.byteLength)}\0`)
			.update(content)
			.digest("hex");

		entries.set(sha, content.toString("utf8"));
	}

	return entries;
}

/**
 * Reads entries which did not change since the build from the docker image. Otherwise, the first visitors after a start
 * have to wait until all entries are loaded from github.
 *
 * Git identifies an entry by a checksum of its content, so these cannot be outdated. Which entries are currently
 * published is still requested from github.
 */
export function withShippedContent(client: GitHubClient): GitHubClient {
	let entries: ReturnType<typeof readEntries> | undefined;

	function getEntries() {
		entries ??= readEntries();

		return entries;
	}

	return {
		...client,
		async request<T>(params: Parameters<GitHubClient["request"]>[0]): Promise<T | undefined> {
			const { method = "GET", path, raw } = params;
			const sha = blobPathPattern.exec(path)?.groups?.sha;

			if (method === "GET" && raw === true && sha != null) {
				const entry = (await getEntries()).get(sha);

				if (entry != null) {
					return entry as T;
				}
			}

			return client.request<T>(params);
		},
		async readBlobs(shas) {
			const shipped = await getEntries();
			const found = new Map<string, string>();
			const missing: Array<string> = [];

			for (const sha of shas) {
				const entry = shipped.get(sha);

				if (entry != null) {
					found.set(sha, entry);
				} else {
					missing.push(sha);
				}
			}

			if (missing.length > 0) {
				for (const [sha, entry] of await client.readBlobs(missing)) {
					found.set(sha, entry);
				}
			}

			return found;
		},
	};
}
