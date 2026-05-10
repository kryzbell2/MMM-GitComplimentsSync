const NodeHelper = require("node_helper");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

function runCommand(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      shell: false,
      windowsHide: true
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", data => {
      stdout += data.toString();
    });

    child.stderr.on("data", data => {
      stderr += data.toString();
    });

    child.on("error", reject);

    child.on("close", code => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`${command} ${args.join(" ")} failed with code ${code}: ${stderr || stdout}`));
      }
    });
  });
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function fileExists(filePath) {
  try {
    return fs.existsSync(filePath);
  } catch {
    return false;
  }
}

function sha256File(filePath) {
  if (!fileExists(filePath)) return null;
  const data = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(data).digest("hex");
}

function timestampForFilename() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function resolveFromMagicMirrorRoot(relativeOrAbsolutePath) {
  if (path.isAbsolute(relativeOrAbsolutePath)) {
    return relativeOrAbsolutePath;
  }
  return path.resolve(__dirname, "..", "..", relativeOrAbsolutePath);
}

module.exports = NodeHelper.create({
  start: function () {
    this.config = null;
    this.isChecking = false;
  },

  socketNotificationReceived: function (notification, payload) {
    if (notification === "CONFIG") {
      this.config = payload;
      this.sendStatus("Configured; waiting for first check");
    }

    if (notification === "CHECK_NOW") {
      this.checkForUpdate();
    }
  },

  sendStatus: function (message, extra = {}) {
    this.sendSocketNotification("SYNC_STATUS", {
      message,
      timestamp: new Date().toLocaleString(),
      ...extra
    });
  },

  sendError: function (message, extra = {}) {
    this.sendSocketNotification("SYNC_ERROR", {
      message,
      timestamp: new Date().toLocaleString(),
      ...extra
    });
  },

  checkForUpdate: async function () {
    if (!this.config) {
      this.sendError("No config received yet");
      return;
    }

    if (this.isChecking) {
      this.sendStatus("Check already running; skipping overlap");
      return;
    }

    this.isChecking = true;

    try {
      await this.performCheck();
    } catch (error) {
      this.sendError(error.message || String(error));
    } finally {
      this.isChecking = false;
    }
  },

  performCheck: async function () {
    const cfg = this.config;

    if (!cfg.repoUrl) {
      throw new Error("repoUrl is required");
    }

    const workDir = resolveFromMagicMirrorRoot(cfg.workDir);
    const localComplimentsPath = resolveFromMagicMirrorRoot(cfg.localComplimentsPath);
    const backupDir = resolveFromMagicMirrorRoot(cfg.backupDir);

    ensureDir(path.dirname(workDir));
    ensureDir(path.dirname(localComplimentsPath));
    ensureDir(backupDir);

    this.sendStatus("Checking Git repository");

    if (!fileExists(path.join(workDir, ".git"))) {
      if (fileExists(workDir)) {
        fs.rmSync(workDir, { recursive: true, force: true });
      }

      await runCommand("git", [
        "clone",
        "--depth",
        "1",
        "--branch",
        cfg.branch,
        cfg.repoUrl,
        workDir
      ], path.dirname(workDir));
    } else {
      await runCommand("git", ["fetch", "origin", cfg.branch], workDir);
      await runCommand("git", ["checkout", cfg.branch], workDir);
      await runCommand("git", ["reset", "--hard", `origin/${cfg.branch}`], workDir);
    }

    const incomingPath = path.resolve(workDir, cfg.remoteFilePath);

    if (!fileExists(incomingPath)) {
      throw new Error(`Remote compliments file not found in repo: ${cfg.remoteFilePath}`);
    }

    if (cfg.validateJson) {
      try {
        JSON.parse(fs.readFileSync(incomingPath, "utf8"));
      } catch (error) {
        throw new Error(`Incoming compliments file is not valid JSON: ${error.message}`);
      }
    }

    const incomingHash = sha256File(incomingPath);
    const currentHash = sha256File(localComplimentsPath);

    if (incomingHash && currentHash && incomingHash === currentHash) {
      this.sendStatus("No change; local compliments file is current", {
        changed: false,
        incomingHash,
        currentHash
      });
      return;
    }

    if (fileExists(localComplimentsPath)) {
      const ext = path.extname(localComplimentsPath) || ".json";
      const baseName = path.basename(localComplimentsPath, ext);
      const backupPath = path.join(backupDir, `${baseName}.${timestampForFilename()}${ext}`);
      fs.copyFileSync(localComplimentsPath, backupPath);
    }

    fs.copyFileSync(incomingPath, localComplimentsPath);

    this.sendStatus("Compliments file updated successfully", {
      changed: true,
      incomingHash,
      previousHash: currentHash
    });

    if (cfg.restartMagicMirrorOnUpdate) {
      await runCommand("pm2", ["restart", cfg.pm2ProcessName], process.cwd());
      this.sendStatus(`Updated file and restarted pm2 process: ${cfg.pm2ProcessName}`);
    }
  }
});
