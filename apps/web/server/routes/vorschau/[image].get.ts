export default defineEventHandler(async (event) => {
  const image = getPreviewImage(
    getRouterParam(event, "image")!.replace(/\.png$/, ""),
  );
  const bytes = await image?.catch((error: unknown) => {
    console.error("Vorschaubild:", error);
  });
  if (!bytes) {
    setHeader(event, "cache-control", "no-store");
    return sendRedirect(event, "/metaImage.jpg");
  }
  setHeaders(event, {
    "content-type": "image/png",
    "cache-control": "public, max-age=86400",
  });
  return bytes;
});
