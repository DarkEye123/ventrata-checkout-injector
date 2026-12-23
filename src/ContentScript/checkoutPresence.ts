import { VENTRATA_PAGE_MARKER_ATTRIBUTES, hasVentrataPageMarkers } from "../checkoutMarkers";
import type { AppMessage } from "../types";
import { hasVentrataCheckoutScript } from "./helpers";

// Keep the observer on the window: module state does not survive content script reinjection.
function getCheckoutPresenceObserver() {
  return window.VentrataInjector?.checkoutPresenceObserver;
}

function setCheckoutPresenceObserver(observer: MutationObserver | undefined) {
  window.VentrataInjector ??= { contentScriptInjected: false };
  window.VentrataInjector.checkoutPresenceObserver = observer;
}

function syncCheckoutScriptPresence() {
  void chrome.runtime
    .sendMessage({
      name: "checkout-script-presence",
      payload: {
        hasCheckoutScript: hasVentrataCheckoutScript(),
      },
    } satisfies AppMessage)
    .catch(() => {
      // The service worker may not be ready yet; the content script will report later.
    });
}

function observeCheckoutScriptPresence() {
  if (hasVentrataPageMarkers(document)) {
    getCheckoutPresenceObserver()?.disconnect();
    setCheckoutPresenceObserver(undefined);
    return;
  }

  if (getCheckoutPresenceObserver()) {
    return;
  }

  const checkoutPresenceObserver = new MutationObserver(() => {
    if (!hasVentrataPageMarkers(document)) {
      return;
    }

    syncCheckoutScriptPresence();
    checkoutPresenceObserver.disconnect();
    setCheckoutPresenceObserver(undefined);
  });
  setCheckoutPresenceObserver(checkoutPresenceObserver);

  checkoutPresenceObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["src", ...VENTRATA_PAGE_MARKER_ATTRIBUTES],
  });
}

function initCheckoutPresenceSync() {
  syncCheckoutScriptPresence();
  observeCheckoutScriptPresence();
}

export { initCheckoutPresenceSync };
