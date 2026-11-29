function supportsDetector(browser) {
  const platform = browser.userAgentData?.platform || browser.platform;
  if (platform) return /^(macOS|MacIntel|MacPPC|Mac68K|iOS|iPadOS|iPhone|iPad|iPod)$/i.test(platform);
  return /\b(Macintosh|iPhone|iPad|iPod)\b/i.test(browser.userAgent);
}

if (supportsDetector(navigator)) {
  document.querySelector("main").append(document.querySelector("#detector").content);
  for (const src of ["labels.js", "map.js", "observations.js"]) {
    const script = document.createElement("script");
    script.async = false;
    script.src = src;
    document.head.append(script);
  }
} else {
  document.querySelector("#inactive").hidden = false;
}
