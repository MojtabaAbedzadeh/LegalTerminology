import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const wwwrootDir = path.join(rootDir, 'aspnet-backend', 'wwwroot');

console.log('1/2 Building React + Vite PWA with VITE_BACKEND_MODE=dotnet...');
execSync('npx vite build', {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_BACKEND_MODE: 'dotnet',
  },
});

console.log('2/2 Syncing dist/ into aspnet-backend/wwwroot/ for single-site IIS hosting...');
fs.rmSync(wwwrootDir, { recursive: true, force: true });
fs.mkdirSync(wwwrootDir, { recursive: true });
fs.cpSync(distDir, wwwrootDir, { recursive: true });

console.log('Done! aspnet-backend/wwwroot/ is ready for Visual Studio publish or IIS deployment.');
