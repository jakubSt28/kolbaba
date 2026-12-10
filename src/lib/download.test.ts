import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadAll, saveFile } from "./download";
import { useMail } from "./store";

describe("saveFile", () => {
  const share = vi.fn<(data: { files: File[] }) => Promise<void>>();
  const open = vi.fn();
  const click = vi.fn();

  const stub = (nav: object) => {
    vi.stubGlobal("navigator", { canShare: () => true, share, ...nav });
    vi.stubGlobal("window", { open });
    vi.stubGlobal("document", {
      createElement: () => ({ click, remove: () => {} }),
      body: { append: () => {} },
    });
  };

  beforeEach(() => {
    share.mockReset().mockResolvedValue(undefined);
    open.mockReset();
    click.mockReset();
    useMail.setState({ toasts: [] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("downloads in a Mac web app, never the share sheet", async () => {
    stub({ standalone: true, maxTouchPoints: 0 });
    await saveFile("invoice.pdf", "/api/attachments/a1?download");
    expect(click).toHaveBeenCalledOnce();
    expect(share).not.toHaveBeenCalled();
  });

  it("opens the download in its own window on a Home Screen iPhone, not the share sheet", async () => {
    stub({ standalone: true, maxTouchPoints: 5 });
    await saveFile("invoice.pdf", "/api/attachments/a1?download");
    expect(open).toHaveBeenCalledWith("/api/attachments/a1?download", "_blank");
    expect(share).not.toHaveBeenCalled();
  });

  it("hands a zip made here to the share sheet on a Home Screen iPhone", async () => {
    stub({ standalone: true, maxTouchPoints: 5 });
    await saveFile("Trip.zip", "blob:x", new Blob(["PK"], { type: "application/zip" }));
    expect(share.mock.calls[0][0].files[0].name).toBe("Trip.zip");
  });

  it("offers a fresh tap when the zip outlasted the first one", async () => {
    stub({ standalone: true, maxTouchPoints: 5 });
    share.mockRejectedValueOnce(Object.assign(new Error("no gesture"), { name: "NotAllowedError" }));
    await saveFile("Trip.zip", "blob:x", new Blob(["PK"]));
    useMail.getState().toasts.at(-1)!.action!.run();
    expect(share).toHaveBeenCalledTimes(2);
  });
});

describe("downloadAll on a Home Screen iPhone", () => {
  const share = vi.fn<(data: { files: File[] }) => Promise<void>>();
  const canShare = vi.fn<(data: { files: File[] }) => boolean>(() => true);

  beforeEach(() => {
    share.mockReset().mockResolvedValue(undefined);
    canShare.mockReset().mockReturnValue(true);
    vi.stubGlobal("navigator", { standalone: true, maxTouchPoints: 5, canShare, share });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("photo") ? new Response(new Blob(["jpeg"], { type: "image/jpeg" })) : new Response(new Blob(["%PDF-1.7"], { type: "application/pdf" })),
      ),
    );
    useMail.setState({ toasts: [] });
  });
  afterEach(() => vi.unstubAllGlobals());

  const files = [
    { name: "photo.jpg", url: "/api/attachments/photo" },
    { name: "invoice.pdf", url: "/api/attachments/a1" },
    { name: "invoice.pdf", url: "/api/attachments/a2" },
  ];

  it("hands over the files themselves, not a zip, so photos can go to Photos", async () => {
    await downloadAll(files, "Trip");
    expect(share).toHaveBeenCalledOnce();
    const shared = share.mock.calls[0][0].files;
    expect(shared.map((f) => f.name)).toEqual(["photo.jpg", "invoice.pdf", "invoice (2).pdf"]);
    expect(shared[0].type).toBe("image/jpeg");
  });

  it("offers a fresh tap for all of them when the fetch outlasted the first one", async () => {
    share.mockRejectedValueOnce(Object.assign(new Error("no gesture"), { name: "NotAllowedError" }));
    await downloadAll(files, "Trip");
    const toast = useMail.getState().toasts.at(-1);
    toast!.action!.run();
    expect(share.mock.calls[1][0].files).toHaveLength(3);
  });

  it("falls back to the zip when the files can't be shared", async () => {
    canShare.mockImplementation(({ files }) => files.length === 1 && files[0].name.endsWith(".zip"));
    await downloadAll(files, "Trip");
    expect(share).toHaveBeenCalledOnce();
    expect(share.mock.calls[0][0].files[0].name).toBe("Trip.zip");
  });
});
