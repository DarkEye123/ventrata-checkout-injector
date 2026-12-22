// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

const initCheckoutPresenceSyncMock = vi.fn();
const rememberContextMenuCheckoutConfigurationMock = vi.fn();
const handleModifierShortcutCopyMock = vi.fn();
const handleAppStateMessageMock = vi.fn();
const copyLatestCheckoutConfigurationMock = vi.fn();

vi.mock("./checkoutPresence", () => ({
  initCheckoutPresenceSync: initCheckoutPresenceSyncMock,
}));

vi.mock("./copyCheckoutConfiguration", () => ({
  rememberContextMenuCheckoutConfiguration: rememberContextMenuCheckoutConfigurationMock,
  handleModifierShortcutCopy: handleModifierShortcutCopyMock,
  copyLatestCheckoutConfiguration: copyLatestCheckoutConfigurationMock,
}));

vi.mock("./appState", () => ({
  handleAppStateMessage: handleAppStateMessageMock,
}));

describe("content script bootstrap", () => {
  let addEventListenerSpy: MockInstance<typeof window.addEventListener>;

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    addEventListenerSpy = vi.spyOn(window, "addEventListener");

    Object.assign(window, {
      VentrataInjector: undefined,
    });

    Object.assign(globalThis, {
      chrome: {
        runtime: {
          connect: vi.fn(() => ({
            onMessage: {
              addListener: vi.fn(),
            },
            onDisconnect: {
              addListener: vi.fn(),
            },
          })),
          onMessage: {
            addListener: vi.fn(),
          },
        },
      },
    });
  });

  afterEach(() => {
    // Each import of the entry adds listeners to the shared window, so remove them between tests.
    addEventListenerSpy.mock.calls.forEach((args) => window.removeEventListener(...args));
    addEventListenerSpy.mockRestore();
  });

  it("initializes presence sync on first injection", async () => {
    await import("./index");

    expect(initCheckoutPresenceSyncMock).toHaveBeenCalledTimes(1);
  });

  it("re-syncs presence on reinjection even when the content script was already initialized", async () => {
    await import("./index");
    vi.resetModules();

    await import("./index");

    expect(initCheckoutPresenceSyncMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    { name: "right click", init: { button: 2 } },
    { name: "control+click", init: { button: 0, ctrlKey: true } },
  ])("offers a $name to the context-menu capture", async ({ init }) => {
    await import("./index");
    const event = new MouseEvent("mousedown", init);

    window.dispatchEvent(event);

    expect(rememberContextMenuCheckoutConfigurationMock).toHaveBeenCalledExactlyOnceWith(event);
  });
});
