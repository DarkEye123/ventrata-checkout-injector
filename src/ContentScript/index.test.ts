// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { AppMessage } from "../types";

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
  let portDisconnectListeners: Array<() => void>;
  let runtimeMessageListeners: Array<(message: AppMessage) => void>;

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    addEventListenerSpy = vi.spyOn(window, "addEventListener");
    portDisconnectListeners = [];
    runtimeMessageListeners = [];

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
              addListener: vi.fn((listener: () => void) => {
                portDisconnectListeners.push(listener);
              }),
            },
          })),
          onMessage: {
            addListener: vi.fn((listener: (message: AppMessage) => void) => {
              runtimeMessageListeners.push(listener);
            }),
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

  it("does not start a second instance when it is reinjected after the service worker stops", async () => {
    await import("./index");
    portDisconnectListeners.forEach((listener) => listener());
    vi.resetModules();
    await import("./index");

    window.dispatchEvent(new MouseEvent("mousedown", { button: 2 }));
    runtimeMessageListeners.forEach((listener) =>
      listener({ name: "copy-checkout-configuration" }),
    );

    expect(rememberContextMenuCheckoutConfigurationMock).toHaveBeenCalledTimes(1);
    expect(copyLatestCheckoutConfigurationMock).toHaveBeenCalledTimes(1);
  });
});
