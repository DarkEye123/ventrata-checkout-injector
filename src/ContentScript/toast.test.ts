// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { showToast } from "./toast";

const getToasts = () => Array.from(document.querySelectorAll<HTMLElement>("[role=status]"));

describe("toast", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows success messages in green and error messages in red", () => {
    showToast("Copied", "success");
    expect(getToasts()[0]?.textContent).toBe("Copied");
    expect(getToasts()[0]?.style.backgroundColor).toBe("rgb(21, 128, 61)");

    showToast("Failed", "error");
    expect(getToasts()[0]?.textContent).toBe("Failed");
    expect(getToasts()[0]?.style.backgroundColor).toBe("rgb(185, 28, 28)");
  });

  it("removes the toast after 3 seconds", () => {
    showToast("Copied", "success");

    vi.advanceTimersByTime(2999);
    expect(getToasts()).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(getToasts()).toHaveLength(0);
  });

  it("replaces the previous toast and shows the new one for the full time", () => {
    showToast("First", "success");
    vi.advanceTimersByTime(2000);

    showToast("Second", "error");
    vi.advanceTimersByTime(2000);

    expect(getToasts().map((toast) => toast.textContent)).toEqual(["Second"]);
  });
});
