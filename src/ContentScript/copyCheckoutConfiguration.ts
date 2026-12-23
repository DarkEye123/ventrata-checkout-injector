import { VENTRATA_CHECKOUT_ELEMENT_TAG } from "../checkoutMarkers";
import { showToast } from "./toast";

const IS_MAC_PLATFORM = (navigator.userAgentData?.platform ?? navigator.platform)
  .toLowerCase()
  .includes("mac");
const LEFT_MOUSE_BUTTON = 0;
const RIGHT_MOUSE_BUTTON = 2;

type CopyTarget = { initialConfiguration: string | null };

let latestContextMenuCopyTarget: CopyTarget | undefined;

function getCheckoutHostElement(path: EventTarget[]) {
  return path.find(
    (node): node is HTMLElement =>
      node instanceof HTMLElement && node.tagName.toLowerCase() === VENTRATA_CHECKOUT_ELEMENT_TAG,
  );
}

function getInitialConfigurationAttributeValue(checkoutHostElement: HTMLElement) {
  return (
    checkoutHostElement.dataset.initialConfiguration ??
    checkoutHostElement.getAttribute("initial-configuration")
  );
}

/** Returns undefined when the event is outside a checkout element. */
function resolveCopyTarget(event: MouseEvent): CopyTarget | undefined {
  const checkoutHostElement = getCheckoutHostElement(event.composedPath());

  return (
    checkoutHostElement && {
      initialConfiguration: getInitialConfigurationAttributeValue(checkoutHostElement),
    }
  );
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

async function copyCheckoutConfiguration({ initialConfiguration }: CopyTarget) {
  if (!initialConfiguration) {
    showToast("This checkout has no configuration to copy", "error");
    return;
  }

  try {
    await waitForDocumentFocus();
    await writeToClipboard(initialConfiguration);
    console.info("Ventrata Injector::configuration copied successfully");
    showToast("Checkout configuration copied", "success");
  } catch (error) {
    console.warn("Ventrata Injector::configuration copy failed", error);
    showToast("The browser refused to copy the checkout configuration", "error");
  }
}

function rememberContextMenuCheckoutConfiguration(event: MouseEvent) {
  if (!isContextMenuEvent(event)) {
    return;
  }

  latestContextMenuCopyTarget = resolveCopyTarget(event);
}

function handleModifierShortcutCopy(event: MouseEvent) {
  if (!isModifierShortcutCopyEvent(event)) {
    return false;
  }

  // A modifier click outside a checkout element is normal browsing, so it gives no feedback.
  const copyTarget = resolveCopyTarget(event);
  if (copyTarget) {
    void copyCheckoutConfiguration(copyTarget);
  }
  return true;
}

function copyLatestCheckoutConfiguration() {
  if (!latestContextMenuCopyTarget) {
    showToast("Right-click inside a checkout to copy its configuration", "error");
    return;
  }

  void copyCheckoutConfiguration(latestContextMenuCopyTarget);
}

export {
  copyLatestCheckoutConfiguration,
  handleModifierShortcutCopy,
  rememberContextMenuCheckoutConfiguration,
};
