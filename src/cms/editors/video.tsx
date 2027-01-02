/* @jsxImportSource react */

import styles from "@/cms/editors/editors.module.css";

import { useBlockForm } from "@acdh-oeaw/cms/react";

import { video } from "@/cms/config";

/** The thumbnail, because the default summary only has the id of the video. */
export function VideoPreview() {
	const { value } = useBlockForm(video);
	const { caption } = value;
	const id = value.id?.trim();

	if (!id) {
		return <p className={styles.muted}>No video</p>;
	}

	return (
		<div className={styles.video}>
			<img
				/** Without this, an image which failed to load would still be shown after the id was changed. */
				key={id}
				alt=""
				className={styles.thumbnail}
				loading="lazy"
				referrerPolicy="no-referrer"
				src={`https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`}
			/>
			<div>
				{caption ? <div>{caption}</div> : null}
				<div className={styles.muted}>{id}</div>
			</div>
		</div>
	);
}
