const day = 24 * 60 * 60;

/**
 * For pages which only show content from the cms. Publishing removes those which show the changed content from the cache,
 * so this can be long. `swr` keeps pages up while github is not available.
 */
export const pageCache = { maxAge: day, swr: 7 * day };
