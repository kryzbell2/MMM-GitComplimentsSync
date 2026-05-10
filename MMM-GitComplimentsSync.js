/* global Module, Log */

/*
 * MMM-GitComplimentsSync
 *
 * A small MagicMirror module that asks its node_helper to check a Git repository
 * for a compliments file and replace a local compliments file when the repo copy
 * changes. The node_helper performs the Git/file operations server-side.
 */

Module.register("MMM-GitComplimentsSync", {
  defaults: {
    repoUrl: "",
    branch: "main",
    remoteFilePath: "compliments.json",

    // This should usually be the file used by MagicMirror's default compliments module.
    // Example: "modules/default/compliments/compliments.json"
    localComplimentsPath: "modules/default/compliments/compliments.json",

    // Backups are stored here with timestamped filenames.
    backupDir: "modules/MMM-GitComplimentsSync/backups",

    // Working Git clone/fetch cache.
    workDir: "modules/MMM-GitComplimentsSync/cache/repo",

    // Daily by default.
    checkIntervalMs: 24 * 60 * 60 * 1000,

    // Delay first check slightly so MagicMirror can finish starting.
    initialDelayMs: 30 * 1000,

    // If true, validates that the incoming file is parseable JSON before replacing.
    validateJson: true,

    // If true, restart MagicMirror through pm2 after a successful update.
    // Leave false at first. Use only if your compliments module does not re-read the file.
    restartMagicMirrorOnUpdate: false,
    pm2ProcessName: "MagicMirror",

    // Front-end display options.
    showStatus: true,
    animationSpeed: 500
  },

  start: function () {
    Log.info(`${this.name} starting`);
    this.status = "Starting";
    this.lastResult = null;

    this.sendSocketNotification("CONFIG", this.config);

    setTimeout(() => {
      this.sendSocketNotification("CHECK_NOW", {});
    }, this.config.initialDelayMs);

    this.checkTimer = setInterval(() => {
      this.sendSocketNotification("CHECK_NOW", {});
    }, this.config.checkIntervalMs);
  },

  getDom: function () {
    const wrapper = document.createElement("div");
    wrapper.className = "small dimmed";

    if (!this.config.showStatus) {
      wrapper.style.display = "none";
      return wrapper;
    }

    wrapper.innerHTML = `<div><strong>Compliments Sync</strong></div><div>${this.status}</div>`;

    if (this.lastResult && this.lastResult.timestamp) {
      const detail = document.createElement("div");
      detail.className = "xsmall";
      detail.textContent = `Last check: ${this.lastResult.timestamp}`;
      wrapper.appendChild(detail);
    }

    return wrapper;
  },

  socketNotificationReceived: function (notification, payload) {
    if (notification === "SYNC_STATUS") {
      this.status = payload.message || "Status updated";
      this.lastResult = payload;
      this.updateDom(this.config.animationSpeed);
    }

    if (notification === "SYNC_ERROR") {
      this.status = `Error: ${payload.message || "Unknown error"}`;
      this.lastResult = payload;
      Log.error(`${this.name}: ${this.status}`);
      this.updateDom(this.config.animationSpeed);
    }
  }
});
