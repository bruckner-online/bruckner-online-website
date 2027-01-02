import type de from "@/messages/de.json";
import type metadataDe from "~/content/metadata/index.json";

export const locales = ["de"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "de";

export function isValidLocale(value: string): value is Locale {
	return locales.includes(value as Locale);
}

/** Optional fields are missing in the file when they are empty, and must not change the type. */
type Metadata = Omit<typeof metadataDe, "twitter"> & { twitter?: string };

export type IntlMessages = typeof de & { metadata: Metadata };

export interface Translations extends Record<Locale, IntlMessages> {
	de: IntlMessages;
}
