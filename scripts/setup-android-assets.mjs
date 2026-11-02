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

// Replace launcher icons
const mipmapDirs = fs.readdirSync(resDir).filter(d => d.startsWith('mipmap') && !d.includes('anydpi'));
for (const dir of mipmapDirs) {
  const targetDir = path.join(resDir, dir);
  if (fs.statSync(targetDir).isDirectory()) {
    const iconPath = path.join(targetDir, 'ic_launcher.png');
    const roundIconPath = path.join(targetDir, 'ic_launcher_round.png');
    const foregroundPath = path.join(targetDir, 'ic_launcher_foreground.png');
    fs.copyFileSync(sourceFile, iconPath);
    fs.copyFileSync(sourceFile, roundIconPath);
    if (fs.existsSync(foregroundPath)) {
      fs.copyFileSync(sourceFile, foregroundPath);
    }
    console.log('Copied icons to:', dir);
  }
}

console.log('All Android splash and icon assets updated successfully!');
