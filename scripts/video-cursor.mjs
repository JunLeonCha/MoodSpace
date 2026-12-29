/** Surimpression réservée aux enregistrements Playwright, absente du produit. */
export async function installVideoCursor(context) {
  await context.addInitScript(() => {
    const mount = () => {
      const style = document.createElement("style");
      style.textContent = `[data-video-cursor]{position:fixed;left:0;top:0;width:27px;height:34px;z-index:2147483647;pointer-events:none;opacity:0;filter:drop-shadow(0 2px 3px #0008)}[data-video-click]{position:fixed;width:54px;height:54px;margin:-27px 0 0 -27px;border:3px solid #d47834;border-radius:50%;background:#ffc46b44;pointer-events:none;z-index:2147483646;animation:video-click .85s ease-out forwards}@keyframes video-click{from{transform:scale(.25);opacity:1}to{transform:scale(1.3);opacity:0}}`;
      const cursor = document.createElement("div");
      cursor.dataset.videoCursor = "";
      cursor.setAttribute("aria-hidden", "true");
      cursor.innerHTML =
        '<svg width="27" height="34" viewBox="0 0 27 34" xmlns="http://www.w3.org/2000/svg"><path d="M3 2L23 20L14 21L10 30L3 2Z" fill="#193b2b" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>';
      document.head.append(style);
      document.body.append(cursor);
      document.addEventListener(
        "pointermove",
        (event) => {
          cursor.style.opacity = "1";
          cursor.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0)`;
        },
        { passive: true },
      );
      document.addEventListener(
        "pointerdown",
        (event) => {
          const ring = document.createElement("div");
          ring.dataset.videoClick = "";
          ring.setAttribute("aria-hidden", "true");
          ring.style.left = event.clientX + "px";
          ring.style.top = event.clientY + "px";
          document.body.append(ring);
          setTimeout(() => ring.remove(), 900);
        },
        { passive: true },
      );
    };
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", mount, { once: true });
    else mount();
  });
}
export async function videoClick(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("La commande à filmer n’est pas visible.");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 18,
  });
  await page.waitForTimeout(100);
  await locator.click();
  await page.waitForTimeout(280);
}
export const cleanScreenshotStyle =
  "[data-video-cursor],[data-video-click]{visibility:hidden!important}";
