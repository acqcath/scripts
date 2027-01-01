// One list of start options for every headless Chrome the tests launch (Playwright or plain spawn), so it never listens beyond 127.0.0.1:
// Windows Firewall asked Alex to allow chrome-headless-shell.exe because a page that touches WebRTC made it open UDP 5353 (mDNS) and
// ICE sockets on 0.0.0.0. The flags turn off mDNS, device discovery and background network; launch() also removes RTCPeerConnection from every page
// (no flag stops the ICE sockets in the headless shell). Use launch(chromium, exe) instead of chromium.launch(...).
const ARGS = [
  "--no-sandbox",
  "--disable-features=WebRtcHideLocalIpsWithMdns,MediaRouter,DialMediaRouteProvider,GlobalMediaControls",
  "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
  "--webrtc-ip-handling-policy=disable_non_proxied_udp",
  "--disable-background-networking",
  "--disable-component-update",
  "--no-pings",
];
const NO_RTC = "for (const k of ['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel','RTCSessionDescription']) { try { Object.defineProperty(window, k, { value: undefined, configurable: true, writable: true }); } catch {} }";
const launchOptions = (executablePath) => ({ ...(executablePath ? { executablePath } : {}), args: ARGS.slice() });
const launch = async (chromium, executablePath) => {
  const browser = await chromium.launch(launchOptions(executablePath));
  const nc = browser.newContext.bind(browser);
  browser.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(NO_RTC); return c; };
  return browser;
};
module.exports = { ARGS, NO_RTC, launchOptions, launch };
