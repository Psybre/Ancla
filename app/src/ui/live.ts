// Polite live region (index.html #live) for transaction states and copy feedback.
export function announce(text: string): void {
  const region = document.getElementById('live');
  if (!region) return;
  region.textContent = '';
  // A new text node in a later frame makes screen readers read repeated messages too.
  requestAnimationFrame(() => {
    region.textContent = text;
  });
}
