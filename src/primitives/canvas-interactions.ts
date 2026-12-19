const controls = [
  "input", "textarea", "select", "button", "a[href]", "[contenteditable]",
  '[role="button"]', '[role="menu"]', '[role="menuitem"]', '[role="textbox"]',
  '[role="combobox"]', '[role="listbox"]', '[role="dialog"]',
].join(",");

export function isCanvasControl(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  const control = target.closest(controls);
  return !!control && !control.matches('[data-slot="workflow-node"], [data-slot="workflow-port"]');
}

export function createCanvasInteractions() {
  // Drafts start after the drag threshold. Reserve the pointer from press to release.
  const owners = new Map<number, HTMLElement>();

  function claim(event: PointerEvent, element: HTMLElement, surface = false) {
    if (event.button !== 0 || owners.has(event.pointerId) || isCanvasControl(event.target))
      return false;
    if (owners.size) {
      const pinch = surface && event.pointerType === "touch" &&
        owners.size === 1 && owners.values().next().value === element;
      if (!pinch) return false;
    }
    owners.set(event.pointerId, element);
    return true;
  }

  function cancel(pointerId: number) {
    const owner = owners.get(pointerId);
    if (!owner) return;
    owners.delete(pointerId);
    // The SDK listens for pointercancel on the document, even outside the surface.
    const target = owner.isConnected ? owner : owner.ownerDocument;
    target.dispatchEvent(new PointerEvent("pointercancel", { pointerId, bubbles: true }));
  }

  function cancelAll() {
    for (const id of owners.keys()) cancel(id);
  }

  function bind(root: HTMLElement) {
    const view = root.ownerDocument.defaultView!;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    function finish(event: PointerEvent) {
      owners.delete(event.pointerId);
    }
    view.addEventListener("pointerup", finish, options);
    view.addEventListener("pointercancel", finish, options);
    view.addEventListener("lostpointercapture", event => {
      const owner = owners.get(event.pointerId);
      if (owner && (event.target === owner || !owner.isConnected)) cancel(event.pointerId);
    }, options);
    view.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !owners.size) return;
      event.preventDefault();
      event.stopPropagation();
      cancelAll();
    }, options);
    view.addEventListener("blur", cancelAll, { signal: controller.signal });
    return () => {
      controller.abort();
      cancelAll();
    };
  }

  return { claim, bind, active: () => owners.size > 0 };
}
