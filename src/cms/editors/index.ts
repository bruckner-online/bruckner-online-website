import "@/cms/editors/fix-templates";

import { AudioPlayerEditor, AudioPlayerPreview } from "@/cms/editors/audio-player";
import { VideoPreview } from "@/cms/editors/video";

/** How custom blocks are shown in the admin ui, by their name in `@/cms/config`. Others have the default form. */
export const blocks = {
	audioPlayer: { form: AudioPlayerEditor, preview: AudioPlayerPreview },
	video: { preview: VideoPreview },
};
