# MMM-GitComplimentsSync

A MagicMirror module that checks a Git repository daily for a compliments file, backs up the existing local file, and replaces it when the repository version changes.

This is intended for use with MagicMirror's default `compliments` module, especially when you keep your compliments JSON file in Git.

## What it does

- Clones or updates a configured Git repository.
- Looks for a configured compliments file inside that repository.
- Compares it to your existing local compliments file using SHA-256.
- If changed:
  - backs up the current local file,
  - copies in the new file,
  - optionally restarts MagicMirror through `pm2`.

## Requirements

Your MagicMirror Raspberry Pi needs:

```bash
git --version
pm2 --version
```

If Git is missing:

```bash
sudo apt update
sudo apt install git
```

## Install

From your MagicMirror modules directory:

```bash
cd ~/MagicMirror/modules
git clone <YOUR MODULE REPO URL> MMM-GitComplimentsSync
```

Or copy the `MMM-GitComplimentsSync` folder directly into:

```bash
~/MagicMirror/modules/MMM-GitComplimentsSync
```

There are no npm dependencies for this module.

## Example MagicMirror config

Edit:

```bash
nano ~/MagicMirror/config/config.js
```

Add this module:

```js
{
  module: "MMM-GitComplimentsSync",
  position: "bottom_bar",
  config: {
    repoUrl: "https://github.com/YOUR-USER/YOUR-REPO.git",
    branch: "main",
    remoteFilePath: "compliments.json",

    localComplimentsPath: "modules/default/compliments/compliments.json",
    backupDir: "modules/MMM-GitComplimentsSync/backups",
    workDir: "modules/MMM-GitComplimentsSync/cache/repo",

    checkIntervalMs: 24 * 60 * 60 * 1000,
    initialDelayMs: 30 * 1000,
    validateJson: true,

    restartMagicMirrorOnUpdate: false,
    pm2ProcessName: "MagicMirror",

    showStatus: true
  }
}
```

## Example default compliments config

Your existing compliments module should point at the same local file:

```js
{
  module: "compliments",
  position: "lower_third",
  config: {
    remoteFile: "modules/default/compliments/compliments.json"
  }
}
```

Depending on your MagicMirror version and compliments configuration, the compliments module may or may not re-read the file after it changes.

If the file updates correctly but the displayed compliments do not change, set this in `MMM-GitComplimentsSync`:

```js
restartMagicMirrorOnUpdate: true
```

That will run:

```bash
pm2 restart MagicMirror
```

after a successful file replacement.

## Test immediately

Restart MagicMirror:

```bash
pm2 restart MagicMirror
```

Watch the logs:

```bash
pm2 logs MagicMirror
```

You should see status from `MMM-GitComplimentsSync`.

## Backup location

Backups are stored in:

```bash
~/MagicMirror/modules/MMM-GitComplimentsSync/backups
```

Each backup is timestamped.

## Suggested compliments JSON format

The standard MagicMirror compliments module expects something like:

```json
{
  "anytime": [
    "You look nice today.",
    "That mirror really ties the room together."
  ],
  "morning": [
    "Good morning."
  ],
  "afternoon": [
    "Good afternoon."
  ],
  "evening": [
    "Good evening."
  ]
}
```

## Private repositories

For a private GitHub repo, the cleanest approach is to use SSH:

```bash
git@github.com:YOUR-USER/YOUR-REPO.git
```

Make sure the Raspberry Pi user running MagicMirror has SSH key access to the repository.

## Notes

This module does not delete old backups automatically. If you want that later, add a backup retention setting such as "keep last 20 backups".
