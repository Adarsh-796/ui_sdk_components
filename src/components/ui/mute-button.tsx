import { createParts } from "@ui-sdk/react/primitive";
import { muteButton } from "../../primitives/mute-button";

export const { Root: MuteButton } = createParts(muteButton, { root: "button" });
