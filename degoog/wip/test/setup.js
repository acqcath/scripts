// Loaded before every test file (bunfig.toml). happy-dom keeps a MutationObserver's callback only in a WeakRef, so a memory
// cleanup in the middle of a test silently stopped the page's observer: page tests failed at random (GitHub 2026-12-22:
// skel-phone, "2 columns", even after waiting 2 s). Real browsers keep it. Here a WeakRef holds on for good.
globalThis.WeakRef = class { #v; constructor(v) { this.#v = v; } deref() { return this.#v; } };
