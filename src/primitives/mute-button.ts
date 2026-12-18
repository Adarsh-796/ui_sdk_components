import { definePrimitive } from "@ui-sdk/core";

export const muteButton = definePrimitive({
  name: "mute-button",
  state: () => ({ muted: false }),
  api: ({ store }) => ({
    toggle: () => store.set({ muted: !store.get().muted }),
  }),
  slots: (slot) => ({
    root: slot({
      attrs: ({ muted }) => ({
        type: "button",
        "aria-pressed": String(muted),
      }),
      press: ({ api }) => api.toggle(),
    }),
  }),
});
