import { createEnv, ValidationError } from "@acdh-oeaw/validate-env/astro";
import * as v from "valibot";

/**
 * Public variables are inlined at build time by `astro.config.ts`, and private variables are read from
 * `process.env` at runtime.
 *
 * Do not use the env object which `vite` provides on `import.meta` in this file: `astro` inlines the
 * values of private variables as well, and even mentioning it in a comment is enough to trigger that.
 */
function getEnvironment(): Record<string, unknown> {
	/** Scripts and e2e tests don't run in `vite`, so public variables are not inlined. */
	const publicEnv = typeof __PUBLIC_ENV__ === "undefined" ? {} : __PUBLIC_ENV__;
	const isServer = typeof document === "undefined";

	return isServer ? { ...process.env, ...publicEnv } : { ...publicEnv };
}

const environment = getEnvironment();

/**
 * Throws a `ValidationError` without stack trace, so the error message stays readable in logs.
 */
function parse<TSchema extends v.GenericSchema>(
	schema: TSchema,
	environment: Record<string, unknown>,
): v.InferOutput<TSchema> {
	const result = v.safeParse(schema, environment);

	if (!result.success) {
		const error = new ValidationError(
			`Invalid or missing environment variables.\n${v.summarize(result.issues)}`,
		);
		delete error.stack;
		throw error;
	}

	return result.output;
}

export const env = createEnv({
	schemas: {
		system(environment) {
			const schema = v.object({
				NODE_ENV: v.optional(v.picklist(["development", "production", "test"]), "production"),
			});

			return parse(schema, environment);
		},
		private(environment) {
			const schema = v.object({
				CI: v.optional(v.pipe(v.unknown(), v.transform(Boolean), v.boolean())),
				CMS_GITHUB_APP_ID: v.optional(v.pipe(v.string(), v.nonEmpty())),
				CMS_GITHUB_APP_INSTALLATION_ID: v.optional(v.pipe(v.string(), v.nonEmpty())),
				CMS_GITHUB_APP_PRIVATE_KEY: v.optional(v.pipe(v.string(), v.nonEmpty())),
				CMS_GITHUB_BRANCH: v.optional(v.pipe(v.string(), v.nonEmpty())),
				CMS_GITHUB_CLIENT_ID: v.optional(v.pipe(v.string(), v.nonEmpty())),
				CMS_GITHUB_CLIENT_SECRET: v.optional(v.pipe(v.string(), v.nonEmpty())),
				CMS_GITHUB_REPOSITORY: v.optional(v.pipe(v.string(), v.nonEmpty())),
				CMS_GITHUB_WEBHOOK_SECRET: v.optional(v.pipe(v.string(), v.nonEmpty())),
				CMS_SESSION_SECRET: v.optional(v.pipe(v.string(), v.minLength(32))),
				CMS_STORAGE: v.optional(v.picklist(["filesystem", "github"]), "filesystem"),
				EMAIL_CONTACT_ADDRESS: v.pipe(v.string(), v.email()),
				EMAIL_SMTP_PASSWORD: v.optional(v.pipe(v.string(), v.nonEmpty())),
				EMAIL_SMTP_PORT: v.pipe(
					v.string(),
					v.transform(Number),
					v.number(),
					v.integer(),
					v.minValue(1),
				),
				EMAIL_SMTP_SERVER: v.pipe(v.string(), v.nonEmpty()),
				EMAIL_SMTP_USERNAME: v.optional(v.pipe(v.string(), v.nonEmpty())),
				IMGPROXY_BASE_URL: v.optional(v.pipe(v.string(), v.url())),
				IMGPROXY_KEY: v.optional(v.pipe(v.string(), v.hexadecimal())),
				IMGPROXY_SALT: v.optional(v.pipe(v.string(), v.hexadecimal())),
				S3_BUCKET_NAME: v.optional(v.pipe(v.string(), v.nonEmpty())),
			});

			return parse(schema, environment);
		},
		public(environment) {
			const schema = v.object({
				PUBLIC_APP_BASE_PATH: v.optional(v.pipe(v.string(), v.nonEmpty())),
				PUBLIC_APP_BASE_URL: v.pipe(v.string(), v.url()),
				PUBLIC_BOTS: v.optional(v.picklist(["disabled", "enabled"]), "disabled"),
				PUBLIC_GOOGLE_SITE_VERIFICATION: v.optional(v.pipe(v.string(), v.nonEmpty())),
				PUBLIC_IMPRINT_SERVICE_BASE_URL: v.pipe(v.string(), v.url()),
				PUBLIC_MATOMO_BASE_URL: v.optional(v.pipe(v.string(), v.url())),
				PUBLIC_MATOMO_ID: v.optional(
					v.pipe(v.string(), v.transform(Number), v.number(), v.integer(), v.minValue(1)),
				),
				PUBLIC_REDMINE_ID: v.pipe(
					v.string(),
					v.transform(Number),
					v.number(),
					v.integer(),
					v.minValue(1),
				),
				PUBLIC_TYPESENSE_COLLECTION_NAME: v.pipe(v.string(), v.nonEmpty()),
				PUBLIC_TYPESENSE_HOST: v.pipe(v.string(), v.nonEmpty()),
				PUBLIC_TYPESENSE_PORT: v.pipe(
					v.string(),
					v.transform(Number),
					v.number(),
					v.integer(),
					v.minValue(1),
				),
				PUBLIC_TYPESENSE_PROTOCOL: v.optional(v.picklist(["http", "https"]), "https"),
				PUBLIC_TYPESENSE_SEARCH_API_KEY: v.pipe(v.string(), v.nonEmpty()),
			});

			return parse(schema, environment);
		},
	},
	environment,
	validation: v.parse(
		v.optional(v.picklist(["disabled", "enabled", "public"]), "enabled"),
		environment.ENV_VALIDATION,
	),
});
