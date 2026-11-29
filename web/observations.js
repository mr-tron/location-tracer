const theme = matchMedia("(prefers-color-scheme: dark)");
const minute = 60_000;
const prefix = "tracer.observation.";
const statusLine = document.querySelector("#status");

function readHistory() {
  const samples = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const match = /^(\d{1,15})\.(day|night)$/.exec(key.slice(prefix.length));
    if (!match) continue;
    samples.push({
      timestamp: Number(match[1]),
      night: match[2] === "night",
      changed: localStorage.getItem(key) === "change"
    });
  }
  samples.sort((a, b) => a.timestamp - b.timestamp);
  const history = [];
  for (const sample of samples) {
    const previous = history.at(-1);
    if (previous?.night === sample.night) {
      // Tabs can record the same poll or receive the same change notification.
      if (sample.changed && previous.changed) continue;
      if (!sample.changed && !previous.changed &&
          Math.floor(previous.timestamp / minute) === Math.floor(sample.timestamp / minute)) continue;
    }
    history.push(sample);
  }
  return history;
}

function refresh(record = false, changed = false, night = theme.matches) {
  document.querySelector("#theme").textContent = night ? "Dark" : "Light";
  try {
    let history = readHistory();
    const now = Date.now();
    const lastPoll = history.findLast(sample => !sample.changed);
    const alreadyPolled = lastPoll?.night === night &&
      Math.floor(lastPoll.timestamp / minute) === Math.floor(now / minute);
    if (record && (changed || !alreadyPolled)) {
      const key = prefix + now + (night ? ".night" : ".day");
      if (changed || localStorage.getItem(key) !== "change") {
        localStorage.setItem(key, changed ? "change" : "sample");
      }
      history = readHistory();
    }
    document.querySelector("#count").textContent = history.length;
    const last = history.findLast(sample => sample.changed);
    document.querySelector("#last-change").textContent = last
      ? new Date(last.timestamp).toLocaleString("en-US") : "None yet";
    statusLine.textContent = "";
    updateMap(history);
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    statusLine.textContent = "Unable to read or save observations in local storage.";
  }
}

theme.addEventListener("change", event => refresh(true, true, event.matches));
window.addEventListener("storage", event => {
  if (event.key === null || event.key.startsWith(prefix)) refresh();
});
window.addEventListener("pageshow", event => {
  if (event.persisted) refresh(true);
});
refresh(true);
setInterval(() => refresh(true), minute);
