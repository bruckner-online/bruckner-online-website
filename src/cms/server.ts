import { createCms } from "@acdh-oeaw/cms";
import {
	type AuthOptions,
	createAllowAllAuthorizer,
	createCachedAuthorizer,
	createGitHubRepositoryAuthorizer,
} from "@acdh-oeaw/cms/auth";
import { createDevelopmentAuthProvider } from "@acdh-oeaw/cms/auth/development";
import { createGitHubAuthProvider } from "@acdh-oeaw/cms/auth/github";
import { createFilesystemStorage } from "@acdh-oeaw/cms/storage/filesystem";
import {
	createAppTokenProvider,
	createGitHubClient,
	createGitHubStorage,
} from "@acdh-oeaw/cms/storage/github";
import { createGitHubWebhook } from "@acdh-oeaw/cms/webhooks/github";
import { assert } from "@acdh-oeaw/lib";

import { config } from "@/cms/config";
import { withLastKnownRevision } from "@/cms/fallback-storage";
import { createImageService } from "@/cms/images";
import { withShippedContent } from "@/cms/shipped-content";
import { env } from "@/config/env.config";

function createClient() {
	assert(env.CMS_GITHUB_REPOSITORY, "Missing environment variable CMS_GITHUB_REPOSITORY.");
	assert(env.CMS_GITHUB_APP_ID, "Missing environment variable CMS_GITHUB_APP_ID.");
	assert(
		env.CMS_GITHUB_APP_INSTALLATION_ID,
		"Missing environment variable CMS_GITHUB_APP_INSTALLATION_ID.",
	);
	assert(
		env.CMS_GITHUB_APP_PRIVATE_KEY,
		"Missing environment variable CMS_GITHUB_APP_PRIVATE_KEY.",
	);

	return createGitHubClient({
		repository: env.CMS_GITHUB_REPOSITORY,
		auth: createAppTokenProvider({
			appId: env.CMS_GITHUB_APP_ID,
			installationId: env.CMS_GITHUB_APP_INSTALLATION_ID,
			privateKey: env.CMS_GITHUB_APP_PRIVATE_KEY,
		}),
	});
}

/** Not a default in the schema, because private variables are not validated in docker builds. */
const branch = env.CMS_GITHUB_BRANCH ?? "main";

/**
 * The build reads the files which are checked out, so that it needs no secrets, and always matches the commit it is for.
 * Only the deployed server sets `CMS_STORAGE`, to read, and write, the content repository. Without it, the server shows
 * the content which is part of the docker image, and nobody can sign in to the admin ui.
 */
const client = env.CMS_STORAGE === "github" ? createClient() : undefined;

const remoteStorage =
	client != null
		? withLastKnownRevision(
				createGitHubStorage({
					client: withShippedContent(client),
					branch,
					/** Drafts are in branches too, and must not be shared with the public website when testing another branch. */
					branchPrefix: branch === "main" ? undefined : `cms-${branch.replaceAll("/", "-")}/`,
				}),
			)
		: undefined;

/**
 * Announces changes which were pushed to github directly, instead of published in the admin ui. Without it, these
 * are only visible after a deployment.
 */
const webhooks =
	remoteStorage != null && env.CMS_GITHUB_WEBHOOK_SECRET != null
		? {
				github: createGitHubWebhook({
					secret: env.CMS_GITHUB_WEBHOOK_SECRET,
					storage: remoteStorage,
				}),
			}
		: undefined;

/** Called on first use, so that the build, and the public website, do not need the secrets. */
function createAuth(): AuthOptions {
	if (import.meta.env.DEV && client == null) {
		return {
			provider: createDevelopmentAuthProvider(),
			authorizer: createAllowAllAuthorizer(),
			secret: "development-only-session-secret-not-for-production",
		};
	}

	assert(client, "The admin ui needs CMS_STORAGE=github, except in the development server.");
	assert(env.CMS_GITHUB_CLIENT_ID, "Missing environment variable CMS_GITHUB_CLIENT_ID.");
	assert(env.CMS_GITHUB_CLIENT_SECRET, "Missing environment variable CMS_GITHUB_CLIENT_SECRET.");
	assert(env.CMS_SESSION_SECRET, "Missing environment variable CMS_SESSION_SECRET.");

	return {
		provider: createGitHubAuthProvider({
			clientId: env.CMS_GITHUB_CLIENT_ID,
			clientSecret: env.CMS_GITHUB_CLIENT_SECRET,
		}),
		/** In the content repository, `admin` and `maintain` can publish, `write` can only save drafts. */
		authorizer: createCachedAuthorizer(createGitHubRepositoryAuthorizer(client), {
			ttl: 5 * 60 * 1000,
		}),
		secret: env.CMS_SESSION_SECRET,
	};
}

export const cms = createCms({
	config,
	baseUrl: env.PUBLIC_APP_BASE_URL,
	storage: remoteStorage ?? createFilesystemStorage({ root: process.cwd() }),
	auth: createAuth,
	images: createImageService(),
	webhooks,
});
