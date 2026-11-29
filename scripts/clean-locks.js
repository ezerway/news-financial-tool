const fs = require('fs');
const path = require('path');

/**
 * Automatically cleans up stale Chromium lock/socket symlinks AND bloated browser caches
 * (browser-profile, tiktok-user-data, etc.)
 * Prevents Webpack / Next.js build from running out of memory (OOM) due to 100,000+ cached HTTP asset files.
 * Keeps all cookies, tokens, and sessions completely intact.
 */
function cleanDirectoryLocks(targetDir) {
  if (!fs.existsSync(targetDir)) return;

  const lockFiles = ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'RunningChromeVersion'];
  for (const file of lockFiles) {
    const filePath = path.join(targetDir, file);
    try {
      if (fs.lstatSync(filePath).isSymbolicLink() || fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log(`[clean-locks] Removed stale Chromium symlink: ${file} from ${path.basename(targetDir)}`);
      }
    } catch {}
  }

  // Tự động dọn dẹp các thư mục cache rác của Chromium (giải phóng hàng chục nghìn file và gigabyte dung lượng)
  const transientCacheSubdirs = [
    'Default/Cache',
    'Default/Code Cache',
    'Default/GPUCache',
    'Default/DawnGraphiteCache',
    'Default/DawnCache',
    'Default/Service Worker/CacheStorage',
    'GPUPersistentCache',
    'Crashpad',
    'GrShaderCache',
    'ShaderCache',
  ];

  for (const sub of transientCacheSubdirs) {
    const cachePath = path.join(targetDir, sub);
    try {
      if (fs.existsSync(cachePath)) {
        fs.rmSync(cachePath, { recursive: true, force: true });
        console.log(`[clean-locks] Cleared transient browser cache: ${sub}`);
      }
    } catch {}
  }

  // Also clean any dangling symlinks recursively in targetDir
  try {
    const items = fs.readdirSync(targetDir);
    for (const item of items) {
      const fullPath = path.join(targetDir, item);
      try {
        if (fs.lstatSync(fullPath).isSymbolicLink() && !fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
          console.log(`[clean-locks] Removed broken symlink: ${item} from ${path.basename(targetDir)}`);
        }
      } catch {}
    }
  } catch {}
}

function cleanStaleLocks() {
  const storageDir = process.env.STORAGE_PATH || path.join(process.cwd(), 'storage');
  if (!fs.existsSync(storageDir)) return;

  cleanDirectoryLocks(path.join(storageDir, 'browser-profile'));
  cleanDirectoryLocks(path.join(storageDir, 'tiktok-user-data'));

  // Scan any other user data directories in storage
  try {
    const subs = fs.readdirSync(storageDir);
    for (const sub of subs) {
      if (sub !== 'browser-profile' && sub !== 'tiktok-user-data') {
        const subPath = path.join(storageDir, sub);
        try {
          if (fs.statSync(subPath).isDirectory()) {
            cleanDirectoryLocks(subPath);
          }
        } catch {}
      }
    }
  } catch {}
}

cleanStaleLocks();

