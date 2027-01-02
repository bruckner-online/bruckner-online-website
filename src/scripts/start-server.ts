/**
 * Starts the server in the docker image, and requests the home page, so that the first visitor does not have to wait:
 * this loads the list of published entries from github, which is then kept in memory.
 */

import { setTimeout } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const baseUrl = `http://127.0.0.1:${process.env.PORT ?? "3000"}`;

async function visit(path: string): Promise<void> {
	const response = await fetch(new URL(path, baseUrl), { signal: AbortSignal.timeout(60_000) });
	await response.arrayBuffer();

	if (!response.ok) {
		throw new Error(`Status ${String(response.status)}.`);
	}
}

async function waitUntilListening(): Promise<void> {
	for (let attempt = 1; ; attempt += 1) {
		try {
			await visit("/health");
			return;
		} catch (error) {
			if (attempt === 20) {
				throw error;
			}

			await setTimeout(100);
		}
	}
}

await import(pathToFileURL("dist/server/entry.mjs").href);

/** The server works without this as well. */
try {
	await waitUntilListening();
	await visit("/");
} catch (error) {
	console.warn("Failed to load the home page after starting.", error);
}
