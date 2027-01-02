import { globSync, readFileSync } from "node:fs";

import { cms } from "@acdh-oeaw/cms/astro";
import node from "@astrojs/node";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import solidJs from "@astrojs/solid-js";
import tailwindcss from "@tailwindcss/vite";
import icon from "astro-icon";
import { defineConfig, memoryCache } from "astro/config";
import { loadEnv } from "vite";

import { staticMedia } from "./src/cms/static-media.ts";

const env = loadEnv(import.meta.env.MODE, process.cwd(), "");

/**
 * Private variables are read from `process.env`, which astro does not populate from `.env` files.
 * Public variables must not be added, because they would take precedence over changed `.env` files
 * when the dev server restarts.
 */
for (const [key, value] of Object.entries(env)) {
	if (!key.startsWith("PUBLIC_")) {
		process.env[key] = value;
	}
}

const siteUrl = env.PUBLIC_APP_BASE_URL != null ? new URL(env.PUBLIC_APP_BASE_URL) : null;

function getPageUrls(): Array<string> {
	if (siteUrl == null) {
		return [];
	}

	const paths = globSync("content/pages/*/index.json").map((file) => {
		return (JSON.parse(readFileSync(file, "utf8")) as { path: string }).path;
	});

	return [
		siteUrl.href,
		...paths.map((path) => {
			return new URL(`/${path}/`, siteUrl).href;
		}),
	];
}

export default defineConfig({
	// Only routes that explicitly set cache options are stored. Each server
	// process keeps its own bounded cache, cleared on restart/deployment.
	cache: { provider: memoryCache({ max: 500 }) },
	vite: {
		plugins: [
			tailwindcss(),
			{
				name: "public-env",
				/** Runs again when `.env` files change, unlike the rest of this file. */
				config(_config, { mode }) {
					const publicEnv = loadEnv(mode, process.cwd(), "PUBLIC_");

					return { define: { __PUBLIC_ENV__: JSON.stringify(publicEnv) } };
				},
			},
		],
	},
	adapter: node({
		/** Uploads in the cms are limited to 20 mb. */
		bodySizeLimit: 20 * 1024 * 1024,
		mode: "standalone",
	}),
	base: env.PUBLIC_APP_BASE_PATH,
	integrations: [
		icon({
			/** @see https://www.astroicon.dev/reference/configuration/#include */
			include: {
				lucide: [
					"book",
					"camera",
					"chevron-down",
					"chevron-left",
					"chevron-right",
					"circle-pause",
					"circle-play",
					"database",
					"ellipsis",
					"menu",
					"quote",
					"search",
					"square-arrow-left",
					"x",
				],
			},
			svgoOptions: {
				multipass: true,
				plugins: [
					{
						name: "preset-default",
						params: {
							overrides: {
								removeViewBox: false,
							},
						},
					},
				],
			},
		}),
		/** Only needed for the admin ui of the cms. All other components use solid. */
		react({
			include: [/\/@acdh-oeaw\/cms\/.+\.[jt]sx?$/, /\/src\/cms\/.+\.tsx$/],
		}),
		solidJs({
			exclude: ["**/@acdh-oeaw/cms/**", "**/src/cms/**"],
		}),
		cms({
			brand: { name: "Bruckner Online" },
			components: "./src/cms/editors/index.ts",
			config: "./src/cms/config.ts",
			server: "./src/cms/server.ts",
		}),
		staticMedia(),
		sitemap({
			/** Only prerendered pages are included by default. Publishing starts a deployment, which updates these. */
			customPages: getPageUrls(),
			/** The sitemap includes all static routes, i.e. also those the cms adds. */
			filter(page) {
				return !/^\/admin(?:\/|$)/.test(new URL(page).pathname);
			},
		}),
	],
	redirects: {
		/** Bookmarks of the previous cms. */
		"/keystatic": {
			destination: "/admin",
			status: 307,
		},
		"/ablo": {
			destination: "/lexikon",
			status: 307,
		},
		/** The navigation briefly linked here after a since-reverted page rename. */
		"/werkverzeichnis/konkordanz": {
			destination: "/werkverzeichnis/wab-konkordanz",
			status: 301,
		},
		/** Former experimental embed of the external Kopisten app, superseded by native pages. */
		"/kopisten-iframe": {
			destination: "/forschung/kopisten",
			status: 301,
		},
		/** Former placeholder, replaced by the native Kopisten pages. */
		"/forschung/kopisten-platzhalter": {
			destination: "/forschung/kopisten",
			status: 301,
		},
	},
	/**
	 * Astro only trusts the `Host` and `X-Forwarded-*` headers for allowed domains, and otherwise
	 * builds request urls with `localhost`. This would break the origin check for
	 * form submissions, and for changes in the cms.
	 */
	security: {
		allowedDomains:
			siteUrl != null
				? [
						{
							protocol: siteUrl.protocol.slice(0, -1),
							hostname: siteUrl.hostname,
							port: siteUrl.port || (siteUrl.protocol === "https:" ? "443" : "80"),
						},
					]
				: [],
	},
	server: {
		port: 3000,
	},
	site: env.PUBLIC_APP_BASE_URL,
});
