/* @jsxImportSource react */

import styles from "@/cms/editors/editors.module.css";

import { BlockFields } from "@acdh-oeaw/cms/admin/components/block-editor";
import { useBlockForm } from "@acdh-oeaw/cms/react";
import { useEffect, useRef } from "react";

import { audioPlayer } from "@/cms/config";

function useTracks() {
	const { getMedia, value } = useBlockForm(audioPlayer);

	return (value.tracks ?? []).map((track) => {
		const file = getMedia(track.file);
		const title = track.title?.trim() ?? "";

		return {
			title: title !== "" ? title : "Untitled",
			/** The media library also has images, and documents, which can be chosen by mistake. */
			problem:
				file == null
					? "No file"
					: file.contentType?.startsWith("audio/") === false
						? "Not an audio file"
						: undefined,
			url: file?.url,
		};
	});
}

/** All tracks, because the default summary only has the title of the first one, which most players share. */
export function AudioPlayerPreview() {
	const tracks = useTracks();

	if (tracks.length === 0) {
		return <p className={styles.muted}>No tracks</p>;
	}

	return (
		<ol className={styles.tracks}>
			{tracks.map((track, index) => {
				return (
					<li key={index}>
						{track.title}
						{track.problem != null ? (
							<span className={styles.problem}> ({track.problem})</span>
						) : null}
					</li>
				);
			})}
		</ol>
	);
}

const topLayerAttribute = "data-react-aria-top-layer";

/**
 * Choosing a file freezes the browser otherwise: an open list hides everything else from screen readers with attributes,
 * also the paragraphs around this form. The text editor reverts these by rendering the paragraphs again, which are then
 * hidden again, and so on. Lists ignore elements with this attribute.
 *
 * Only set while a field with a list has focus, because the forms of footnotes, and icon links, cannot be closed with it.
 *
 * TODO: Remove when updating to a version of `@acdh-oeaw/cms` with https://github.com/acdh-oeaw/cms/pull/168.
 */
function useListInTextEditor() {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const form = ref.current;
		const editor = form?.closest(".ProseMirror");

		if (form == null || editor == null) {
			return;
		}

		function onFocusIn(event: FocusEvent) {
			if (event.target instanceof Element && event.target.getAttribute("role") === "combobox") {
				editor?.setAttribute(topLayerAttribute, "true");
			}
		}

		function onFocusOut() {
			editor?.removeAttribute(topLayerAttribute);
		}

		form.addEventListener("focusin", onFocusIn);
		form.addEventListener("focusout", onFocusOut);

		return () => {
			form.removeEventListener("focusin", onFocusIn);
			form.removeEventListener("focusout", onFocusOut);
			onFocusOut();
		};
	}, []);

	return ref;
}

/** The default form, and players to check that tracks have the right file. */
export function AudioPlayerEditor() {
	const ref = useListInTextEditor();
	const tracks = useTracks();

	return (
		<div ref={ref}>
			<BlockFields />
			{tracks.length > 0 ? (
				<section aria-label="Listen" className={styles.panel}>
					<strong>Listen</strong>
					<ol className={styles.tracks}>
						{tracks.map((track, index) => {
							return (
								<li key={index}>
									{track.title}
									{track.problem != null ? (
										<span className={styles.problem}> ({track.problem})</span>
									) : (
										// oxlint-disable-next-line jsx-a11y/media-has-caption -- Only music.
										<audio
											aria-label={track.title}
											className={styles.audio}
											controls={true}
											preload="none"
											src={track.url}
										/>
									)}
								</li>
							);
						})}
					</ol>
				</section>
			) : null}
		</div>
	);
}
