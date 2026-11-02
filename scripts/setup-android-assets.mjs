import fs from 'fs';
import path from 'path';

const projectRoot = process.cwd();
const resDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res');
const logoSource = path.join(projectRoot, 'public', 'screww-logo.png');
const logoFullSource = path.join(projectRoot, 'public', 'screww-logo-full.png');

if (!fs.existsSync(resDir)) {
  console.error('Android res directory not found!');
  process.exit(1);
}

const sourceFile = fs.existsSync(logoFullSource) ? logoFullSource : logoSource;
console.log('Using source image:', sourceFile);

// Replace splash screens
const drawableDirs = fs.readdirSync(resDir).filter(d => d.startsWith('drawable'));
for (const dir of drawableDirs) {
  const targetDir = path.join(resDir, dir);
  if (fs.statSync(targetDir).isDirectory()) {
    const splashPath = path.join(targetDir, 'splash.png');
    fs.copyFileSync(sourceFile, splashPath);
    console.log('Copied splash to:', dir);
  }
}

import { execSync } from 'child_process';

// Regenerate crisp padded adaptive icons using safe-zone generator
try {
  execSync('powershell -ExecutionPolicy Bypass -File scripts/generate-padded-icons.ps1', { stdio: 'inherit' });
} catch (e) {
  console.error('Failed to run generate-padded-icons.ps1:', e);
}

console.log('All Android splash and icon assets updated successfully!');

