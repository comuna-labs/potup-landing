import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { files, landingMetadata } from '../site.js';

// Publish only public assets, keeping source files and credentials out of dist.
for (const file of files) {
  const destination = `dist/${file}`;
  await mkdir(dirname(destination), { recursive: true });
  if (file === 'index.html') {
    const html = await readFile(file, 'utf8');
    const publicUrl = process.env.PUBLIC_SITE_URL || (process.env.CONTEXT === 'production' ? 'https://potup.comunalabs.com' : undefined);
    await writeFile(destination, landingMetadata(html, publicUrl));
  } else {
    await copyFile(file, destination);
  }
}
