import type { InferEntry } from "@acdh-oeaw/cms/schema";

import type { config } from "@/cms/config";

export type Navigation = InferEntry<(typeof config)["singletons"]["navigation"]>;

export type Page = InferEntry<(typeof config)["collections"]["pages"]>;
