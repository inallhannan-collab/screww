import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import PullToRefresh from "@/components/PullToRefresh";

describe("pull to refresh", () => {
  beforeEach(() => {
    vi.stubGlobal("innerWidth", 390);
    vi.stubGlobal("scrollY", 0);
    Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 1 });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("does not start while an inner feed is scrolled", () => {
    const { container, getByTestId } = render(
      <>
        <PullToRefresh />
        <div data-testid="feed" style={{ overflowY: "auto" }}><span>Post</span></div>
      </>,
    );
    const feed = getByTestId("feed");
    feed.scrollTop = 100;
    const post = feed.firstElementChild!;
    fireEvent.touchStart(post, { touches: [{ clientY: 100, clientX: 10 }] });
    feed.scrollTop = 0;
    fireEvent.touchMove(post, { touches: [{ clientY: 200, clientX: 10 }] });
    fireEvent.touchEnd(post, { touches: [] });
    expect(container.querySelector("svg")).not.toBeInTheDocument();
  });

  it("ignores gestures started inside dialogs but allows a pull at the top", () => {
    const { container, getByTestId } = render(
      <>
        <PullToRefresh />
        <div role="dialog" data-testid="dialog">Dialog</div>
        <div data-testid="page">Page</div>
      </>,
    );
    const dialog = getByTestId("dialog");
    fireEvent.touchStart(dialog, { touches: [{ clientY: 100, clientX: 10 }] });
    fireEvent.touchMove(dialog, { touches: [{ clientY: 140, clientX: 10 }] });
    expect(container.querySelector("svg")).not.toBeInTheDocument();

    const page = getByTestId("page");
    fireEvent.touchStart(page, { touches: [{ clientY: 100, clientX: 10 }] });
    fireEvent.touchMove(page, { touches: [{ clientY: 140, clientX: 10 }] });
    expect(container.querySelector("svg")).toBeInTheDocument();
    fireEvent.touchCancel(page, { touches: [] });
    expect(container.querySelector("svg")).not.toBeInTheDocument();
  });
});
