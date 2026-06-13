const AdmZip = require('adm-zip');
const path = require('path');

const zip = new AdmZip();

// Add local folders to zip
zip.addLocalFolder(path.join(__dirname, 'src'), 'src');
zip.addLocalFolder(path.join(__dirname, 'icons'), 'icons');

// Add manifest
zip.addLocalFile(path.join(__dirname, 'manifest.json'));

// Write zip
zip.writeZip(path.join(__dirname, 'profscore-extension-v1.0.0.zip'));

console.log('Successfully created profscore-extension-v1.0.0.zip with correct directory separators.');
