const STORAGE_KEY = "artist-portfolio:home-restore";

export const saveHomeRestoreState = ({ scrollY, featuredScrollLeft }) => {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
    scrollY: Number(scrollY) || 0,
    featuredScrollLeft: Number(featuredScrollLeft) || 0,
  }));
};

export const readHomeRestoreState = () => {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || "null");
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

export const clearHomeRestoreState = () => {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(STORAGE_KEY);
};
