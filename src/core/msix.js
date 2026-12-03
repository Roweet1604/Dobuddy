// The Microsoft Store (MSIX) build. Inside a package, Windows keeps what the app writes to %APPDATA% in the
// package's own folder, so File Explorer must be pointed there to show the logs and backups.
const path = require('node:path').win32;

// Package folders are named Name_Version_Architecture_ResourceId_PublisherId; the family name is Name_PublisherId.
const PACKAGE_FOLDER = /^([A-Za-z0-9.-]+)_[^_]+_[^_]*_[^_]*_([a-z0-9]{13})$/;

function packageFamilyName(execPath) {
  for (const part of path.dirname(execPath).split(path.sep)) {
    const match = PACKAGE_FOLDER.exec(part);
    if (match) return `${match[1]}_${match[2]}`;
  }
  return null;
}

// Where a folder under %APPDATA% really is for a packaged app. Anything else comes back as it is.
function realFolder(dir, { execPath, appData, localAppData }) {
  const family = packageFamilyName(execPath);
  const inside = path.relative(appData, dir);
  if (!family || !inside || inside.startsWith('..') || path.isAbsolute(inside)) return dir;
  return path.join(localAppData, 'Packages', family, 'LocalCache', 'Roaming', inside);
}

module.exports = { packageFamilyName, realFolder };
