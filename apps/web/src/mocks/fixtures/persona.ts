import { personas, type Persona } from "../fixtures";
import { setMockPersona } from "../handlers/core";
import { mockPersonaKey } from "./persona-key";
import { story } from "./story";

const storyKey = "ph-mock-story";
let restored = false;

function isPersona(value: string | null): value is Persona {
  return value !== null && value in personas;
}

export function restoreMockPersona() {
  if (restored || typeof window === "undefined") return;
  restored = true;
  if (!document.cookie.includes("ph_at=")) document.cookie = "ph_at=mock; path=/; SameSite=Lax";
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get("as");
  if (isPersona(fromUrl)) sessionStorage.setItem(mockPersonaKey, fromUrl);
  const saved = sessionStorage.getItem(mockPersonaKey);
  if (isPersona(saved)) setMockPersona(saved);
  const savedStory = params.has("reset") ? null : sessionStorage.getItem(storyKey);
  if (savedStory) Object.assign(story, JSON.parse(savedStory));
  window.addEventListener("pagehide", () =>
    sessionStorage.setItem(storyKey, JSON.stringify(story)),
  );
}

export function mockViewState() {
  if (typeof window === "undefined") return null;
  const state = new URLSearchParams(window.location.search).get("state");
  return state === "empty" || state === "loading" || state === "error" ? state : null;
}
