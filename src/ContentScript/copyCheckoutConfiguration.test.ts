// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const showToastMock = vi.fn();

vi.mock("./toast", () => ({
  showToast: showToastMock,
}));

const flushPromises = () => new Promise((resolve) => setTimeout(resolve));

function dispatchMouseEvent(options: MouseEventInit & { path: EventTarget[] }) {
  const event = new MouseEvent("mousedown", {
    bubbles: true,
    cancelable: true,
    button: options.button,
    ctrlKey: options.ctrlKey,
    metaKey: options.metaKey,
  });

  Object.defineProperty(event, "composedPath", {
    value: () => options.path,
  });

  return event;
}

function createCheckoutPath(initialConfiguration?: string): EventTarget[] {
  const checkoutHost = document.createElement("ventrata-checkout-element");
  if (initialConfiguration !== undefined) {
    checkoutHost.dataset.initialConfiguration = initialConfiguration;
  }
  const originButton = document.createElement("button");
  checkoutHost.append(originButton);
  document.body.append(checkoutHost);

  return [originButton, checkoutHost, document.body, document.documentElement, document];
}

function createPathOutsideCheckout(): EventTarget[] {
  const link = document.createElement("a");
  document.body.append(link);

  return [link, document.body, document.documentElement, document];
}

async function importCopyModule(platform = "Win32", userAgentDataPlatform?: string) {
  vi.resetModules();

  Object.defineProperty(navigator, "platform", {
    value: platform,
    configurable: true,
  });
  Object.defineProperty(navigator, "userAgentData", {
    value: userAgentDataPlatform ? { platform: userAgentDataPlatform } : undefined,
    configurable: true,
  });

  return import("./copyCheckoutConfiguration");
}

describe("copy checkout configuration", () => {
  let writeTextMock: ReturnType<typeof vi.fn>;
  let execCommandMock: ReturnType<typeof vi.fn>;
  let infoSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;
  let copiedValues: string[];

  beforeEach(() => {
    vi.clearAllMocks();
    copiedValues = [];
    document.body.innerHTML = "";

    Object.defineProperty(document, "hasFocus", {
      value: vi.fn(() => true),
      configurable: true,
    });

    execCommandMock = vi.fn(() => {
      const copyEvent = new Event("copy", { bubbles: true, cancelable: true }) as ClipboardEvent;
      Object.defineProperty(copyEvent, "clipboardData", {
        value: {
          setData: (_format: string, value: string) => copiedValues.push(value),
        },
      });
      document.dispatchEvent(copyEvent);
      return true;
    });
    Object.defineProperty(document, "execCommand", {
      value: execCommandMock,
      configurable: true,
    });

    writeTextMock = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: writeTextMock,
      },
      configurable: true,
    });

    infoSpy = vi.spyOn(console, "info").mockImplementation(() => undefined);
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("copies the remembered right-click configuration", async () => {
    const { rememberContextMenuCheckoutConfiguration, copyLatestCheckoutConfiguration } =
      await importCopyModule();

    const checkoutHost = document.createElement("ventrata-checkout-element");
    checkoutHost.dataset.initialConfiguration = '{"env":"test"}';
    const originButton = document.createElement("button");
    checkoutHost.append(originButton);
    document.body.append(checkoutHost);

    rememberContextMenuCheckoutConfiguration(
      dispatchMouseEvent({
        button: 2,
        path: [originButton, checkoutHost, document.body, document.documentElement, document],
      }),
    );

    copyLatestCheckoutConfiguration();
    await flushPromises();

    expect(execCommandMock).toHaveBeenCalledWith("copy");
    expect(writeTextMock).not.toHaveBeenCalled();
    expect(infoSpy).toHaveBeenCalledWith("Ventrata Injector::configuration copied successfully");
    expect(showToastMock).toHaveBeenCalledExactlyOnceWith(
      "Checkout configuration copied",
      "success",
    );
  });

  it.each([
    { name: "no configuration", initialConfiguration: undefined },
    { name: "an empty configuration", initialConfiguration: "" },
  ])(
    "copies nothing and shows an error when the checkout element has $name",
    async ({ initialConfiguration }) => {
      const {
        handleModifierShortcutCopy,
        rememberContextMenuCheckoutConfiguration,
        copyLatestCheckoutConfiguration,
      } = await importCopyModule();
      const path = createCheckoutPath(initialConfiguration);

      rememberContextMenuCheckoutConfiguration(dispatchMouseEvent({ button: 2, path }));
      copyLatestCheckoutConfiguration();
      handleModifierShortcutCopy(dispatchMouseEvent({ button: 0, ctrlKey: true, path }));
      await flushPromises();

      expect(copiedValues).toEqual([]);
      expect(writeTextMock).not.toHaveBeenCalled();
      expect(showToastMock.mock.calls).toEqual([
        ["This checkout has no configuration to copy", "error"],
        ["This checkout has no configuration to copy", "error"],
      ]);
    },
  );

  it("copies nothing when the latest right-click is outside checkout", async () => {
    const { rememberContextMenuCheckoutConfiguration, copyLatestCheckoutConfiguration } =
      await importCopyModule();

    rememberContextMenuCheckoutConfiguration(
      dispatchMouseEvent({ button: 2, path: createCheckoutPath('{"env":"test"}') }),
    );
    rememberContextMenuCheckoutConfiguration(
      dispatchMouseEvent({ button: 2, path: createPathOutsideCheckout() }),
    );
    copyLatestCheckoutConfiguration();
    await flushPromises();

    expect(copiedValues).toEqual([]);
    expect(writeTextMock).not.toHaveBeenCalled();
    expect(showToastMock).toHaveBeenCalledExactlyOnceWith(
      "Right-click inside a checkout to copy its configuration",
      "error",
    );
  });

  it.each([
    { platform: "Win32", modifier: { ctrlKey: true } },
    { platform: "MacIntel", modifier: { metaKey: true } },
  ])(
    "copies nothing on modifier+left click outside checkout on $platform",
    async ({ platform, modifier }) => {
      const { handleModifierShortcutCopy } = await importCopyModule(platform);

      handleModifierShortcutCopy(
        dispatchMouseEvent({ button: 0, ...modifier, path: createPathOutsideCheckout() }),
      );
      await flushPromises();

      expect(copiedValues).toEqual([]);
      expect(writeTextMock).not.toHaveBeenCalled();
      expect(showToastMock).not.toHaveBeenCalled();
    },
  );

  it("remembers the target of a control+click on mac platforms", async () => {
    const { rememberContextMenuCheckoutConfiguration, copyLatestCheckoutConfiguration } =
      await importCopyModule("MacIntel", "macOS");

    rememberContextMenuCheckoutConfiguration(
      dispatchMouseEvent({ button: 0, ctrlKey: true, path: createCheckoutPath('{"env":"mac"}') }),
    );
    copyLatestCheckoutConfiguration();
    await flushPromises();

    expect(copiedValues).toEqual(['{"env":"mac"}']);
  });

  it("copies immediately on ctrl+left click on non-mac platforms", async () => {
    const { handleModifierShortcutCopy } = await importCopyModule();
    const checkoutHost = document.createElement("ventrata-checkout-element");
    checkoutHost.dataset.initialConfiguration = '{"env":"live"}';
    const originButton = document.createElement("button");
    checkoutHost.append(originButton);
    document.body.append(checkoutHost);

    const handled = handleModifierShortcutCopy(
      dispatchMouseEvent({
        button: 0,
        ctrlKey: true,
        path: [originButton, checkoutHost, document.body, document.documentElement, document],
      }),
    );
    await flushPromises();

    expect(handled).toBe(true);
    expect(execCommandMock).toHaveBeenCalledWith("copy");
  });

  it("uses meta+left click on mac platforms", async () => {
    const { handleModifierShortcutCopy } = await importCopyModule("MacIntel", "macOS");
    const checkoutHost = document.createElement("ventrata-checkout-element");
    checkoutHost.dataset.initialConfiguration = '{"env":"mac"}';
    const originButton = document.createElement("button");
    checkoutHost.append(originButton);
    document.body.append(checkoutHost);

    const handled = handleModifierShortcutCopy(
      dispatchMouseEvent({
        button: 0,
        metaKey: true,
        path: [originButton, checkoutHost, document.body, document.documentElement, document],
      }),
    );
    await flushPromises();

    expect(handled).toBe(true);
    expect(execCommandMock).toHaveBeenCalledWith("copy");
  });

  it("copies the legacy initial-configuration attribute", async () => {
    const { handleModifierShortcutCopy } = await importCopyModule();
    const path = createCheckoutPath();
    (path[1] as HTMLElement).setAttribute("initial-configuration", '{"env":"legacy"}');

    handleModifierShortcutCopy(dispatchMouseEvent({ button: 0, ctrlKey: true, path }));
    await flushPromises();

    expect(copiedValues).toEqual(['{"env":"legacy"}']);
  });

  it("falls back to navigator.clipboard when execCommand does not complete the copy", async () => {
    execCommandMock.mockReturnValue(false);
    const { rememberContextMenuCheckoutConfiguration, copyLatestCheckoutConfiguration } =
      await importCopyModule();

    rememberContextMenuCheckoutConfiguration(
      dispatchMouseEvent({ button: 2, path: createCheckoutPath('{"env":"test"}') }),
    );
    copyLatestCheckoutConfiguration();
    await flushPromises();

    expect(writeTextMock).toHaveBeenCalledWith('{"env":"test"}');
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("shows an error when the browser refuses the copy", async () => {
    execCommandMock.mockReturnValue(false);
    writeTextMock.mockRejectedValue(new Error("Denied"));
    const { handleModifierShortcutCopy } = await importCopyModule();

    handleModifierShortcutCopy(
      dispatchMouseEvent({
        button: 0,
        ctrlKey: true,
        path: createCheckoutPath('{"env":"test"}'),
      }),
    );
    await flushPromises();

    expect(warnSpy).toHaveBeenCalled();
    expect(showToastMock).toHaveBeenCalledExactlyOnceWith(
      "The browser refused to copy the checkout configuration",
      "error",
    );
  });
});
