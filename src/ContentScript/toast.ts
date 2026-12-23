const TOAST_ID = "ventrata-injector-toast";
const TOAST_DURATION_MS = 3000;
const TOAST_COLORS = {
  success: "#15803d",
  error: "#b91c1c",
};

function showToast(message: string, variant: keyof typeof TOAST_COLORS) {
  document.getElementById(TOAST_ID)?.remove();

  const toast = document.createElement("div");
  toast.id = TOAST_ID;
  toast.role = "status";
  toast.textContent = message;
  Object.assign(toast.style, {
    position: "fixed",
    top: "16px",
    right: "16px",
    zIndex: "2147483647",
    padding: "12px 16px",
    borderRadius: "6px",
    font: "14px/1.4 sans-serif",
    color: "#ffffff",
    backgroundColor: TOAST_COLORS[variant],
    pointerEvents: "none",
  });

  document.body.append(toast);
  setTimeout(() => toast.remove(), TOAST_DURATION_MS);
}

export { showToast };
