const SHOWN_MS = 4_000;

/** One short line above the menu. Plain DOM, so it needs no place in the page and outlives the sheet. */
export function showToast(text: string): void {
  document.querySelector(".lu-toast")?.remove();
  const toast = document.createElement("div");
  toast.className = "lu-toast";
  toast.setAttribute("role", "status");
  document.body.append(toast);
  // Screen readers read what is put into a status that is already there.
  toast.textContent = text;
  setTimeout(() => toast.remove(), SHOWN_MS);
}
