/**
 * Clicking into the text crashes the admin ui otherwise, when the form of a block with a combobox is open.
 *
 * React Aria renders options into a `<template>`, and changes `firstChild` of templates to return the first node of their
 * `content`. While the text editor has focus, react visits all nodes in it before every update, but cannot get back from
 * the content to the template, because a document fragment has no parent.
 *
 * TODO: Remove when updating to a version of `@acdh-oeaw/cms` with https://github.com/acdh-oeaw/cms/pull/168.
 */
if (typeof HTMLTemplateElement !== "undefined") {
	const descriptor = Object.getOwnPropertyDescriptor(HTMLTemplateElement.prototype, "content");

	if (descriptor?.get != null) {
		Object.defineProperty(HTMLTemplateElement.prototype, "content", {
			...descriptor,
			get(this: HTMLTemplateElement) {
				const content = descriptor.get!.call(this) as DocumentFragment;

				if (content.parentNode !== this) {
					Object.defineProperty(content, "parentNode", { configurable: true, value: this });
				}

				return content;
			},
		});
	}
}
