const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
if (!pkg.contributes || !pkg.contributes.commands || pkg.contributes.commands.length < 2) throw new Error('commands missing');
if (!pkg.activationEvents.some(e => e.includes('near-near-test-runner.run'))) throw new Error('activation event missing');
fs.accessSync('extension.js');
console.log('vscode smoke ok: test-runner');
