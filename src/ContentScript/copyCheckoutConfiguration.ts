import { VENTRATA_CHECKOUT_ELEMENT_TAG } from "../checkoutMarkers";

const IS_MAC_PLATFORM = (navigator.userAgentData?.platform ?? navigator.platform)
  .toLowerCase()
  .includes("mac");
const LEFT_MOUSE_BUTTON = 0;
const RIGHT_MOUSE_BUTTON = 2;

let latestContextMenuCopyValue: string | undefined;

function getCheckoutHostElement(path: EventTarget[]) {
  return path.find(
    (node): node is HTMLElement =>
      node instanceof HTMLElement && node.tagName.toLowerCase() === VENTRATA_CHECKOUT_ELEMENT_TAG,
  );
}

function getInitialConfigurationAttributeValue(checkoutHostElement: HTMLElement) {
  const initialConfiguration =
    checkoutHostElement.dataset.initialConfiguration ??
    checkoutHostElement.getAttribute("initial-configuration");

  return initialConfiguration ?? undefined;
}

/**
 * Returns undefined when the event is outside a checkout element, so there is nothing to copy.
 * A checkout element without a configuration intentionally gives the literal string "undefined".
 */
function resolveCheckoutCopyValue(event: MouseEvent) {
  const checkoutHostElement = getCheckoutHostElement(event.composedPath());
  if (!checkoutHostElement) {
    return undefined;
  }

  return String(getInitialConfigurationAttributeValue(checkoutHostElement));
}

function isContextMenuEvent(event: MouseEvent) {
  if (event.button === RIGHT_MOUSE_BUTTON) {
    return true;
  }

  // Chrome on macOS reports control+click, which opens the context menu, as a left click.
  return IS_MAC_PLATFORM && event.button === LEFT_MOUSE_BUTTON && event.ctrlKey;
}

function isModifierShortcutCopyEvent(event: MouseEvent) {
  if (event.button !== LEFT_MOUSE_BUTTON) {
    return false;
  }

  return IS_MAC_PLATFORM ? event.metaKey : event.ctrlKey;
}

async function waitForDocumentFocus(timeoutMs = 500) {
  if (document.hasFocus()) {
    return true;
  }

  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    await new Promise((resolve) => window.setTimeout(resolve, 25));

    if (document.hasFocus()) {
      return true;
    }
  }

  return document.hasFocus();
}

function writeToClipboardWithExecCommand(value: string) {
  let copied = false;

  const handleCopy = (event: ClipboardEvent) => {
    event.preventDefault();
    event.clipboardData?.setData("text/plain", value);
    copied = true;
  };

  document.addEventListener("copy", handleCopy, { once: true });

  try {
    const commandSucceeded = document.execCommand("copy");
    return copied && commandSucceeded;
  } finally {
    document.removeEventListener("copy", handleCopy);
  }
}

async function writeToClipboard(value: string) {
  const copiedWithExecCommand = writeToClipboardWithExecCommand(value);
  if (copiedWithExecCommand) {
    return;
  }

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }

  throw new Error("Clipboard write failed");
}

async function copyCheckoutConfigurationValue(copyValue: string | undefined) {
  if (copyValue === undefined) {
    return;
  }

  try {
    await waitForDocumentFocus();
    await writeToClipboard(copyValue);
    console.info("Ventrata Injector::configuration copied successfully");
  } catch (error) {
    console.warn("Ventrata Injector::configuration copy failed", error);
  }
}

function rememberContextMenuCheckoutConfiguration(event: MouseEvent) {
  if (!isContextMenuEvent(event)) {
    return;
  }

  latestContextMenuCopyValue = resolveCheckoutCopyValue(event);
}

function handleModifierShortcutCopy(event: MouseEvent) {
  if (!isModifierShortcutCopyEvent(event)) {
    return false;
  }

  void copyCheckoutConfigurationValue(resolveCheckoutCopyValue(event));
  return true;
}

function copyLatestCheckoutConfiguration() {
  void copyCheckoutConfigurationValue(latestContextMenuCopyValue);
}

export {
  copyLatestCheckoutConfiguration,
  handleModifierShortcutCopy,
  rememberContextMenuCheckoutConfiguration,
  resolveCheckoutCopyValue,
};
