import { beforeEach, describe, expect, it, vi } from "vitest";

let net: typeof import("./net");
beforeEach(async () => {
  vi.resetModules();
  net = await import("./net");
});

describe("network notice", () => {
  it("stays quiet while some pictures load", () => {
    net.reportImage(true);
    for (let i = 0; i < 20; i++) net.reportImage(false);
    expect(net.isNetBlocked()).toBe(false);
  });

  it("shows after eight failed pictures and none loaded", () => {
    for (let i = 0; i < 7; i++) net.reportImage(false);
    expect(net.isNetBlocked()).toBe(false);
    net.reportImage(false);
    expect(net.isNetBlocked()).toBe(true);
  });

  it("clears as soon as one picture loads", () => {
    for (let i = 0; i < 8; i++) net.reportImage(false);
    net.reportImage(true);
    expect(net.isNetBlocked()).toBe(false);
  });

  it("never shows because a price service refused", () => {
    for (let i = 0; i < 50; i++) net.reportNet(false);
    expect(net.isNetBlocked()).toBe(false);
    expect(net.netCounts().netFail).toBe(50);
  });

  it("retry resets every count", () => {
    for (let i = 0; i < 8; i++) net.reportImage(false);
    net.retryNetwork();
    expect(net.isNetBlocked()).toBe(false);
    expect(net.netCounts()).toEqual({ imgOk: 0, imgFail: 0, netOk: 0, netFail: 0 });
  });
});
