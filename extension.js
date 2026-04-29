const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const https = require('https');

const EXT_ID = 'near-near-test-runner';
const KIND = 'test-runner';

function config(key, fallback) {
  return vscode.workspace.getConfiguration(EXT_ID).get(key, fallback);
}

function rpc(method, params) {
  const rpcUrl = new URL(config('rpcUrl', 'https://rpc.testnet.near.org'));
  const body = JSON.stringify({jsonrpc: '2.0', id: EXT_ID, method, params});
  return new Promise((resolve, reject) => {
    const req = https.request({hostname: rpcUrl.hostname, path: rpcUrl.pathname, method: 'POST', headers: {'Content-Type': 'application/json'}}, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    });
    req.on('error', reject);
    req.write(body); req.end();
  });
}

function keyFiles() {
  const home = process.env.HOME || process.env.USERPROFILE || '';
  const root = path.join(home, '.near-credentials');
  const out = [];
  for (const network of ['mainnet', 'testnet']) {
    const dir = path.join(root, network);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
      out.push({network, account: file.replace(/\.json$/, ''), file: path.join(dir, file)});
    }
  }
  return out;
}

class NearTreeProvider {
  constructor(kind) { this.kind = kind; this._onDidChangeTreeData = new vscode.EventEmitter(); this.onDidChangeTreeData = this._onDidChangeTreeData.event; }
  refresh() { this._onDidChangeTreeData.fire(); }
  getTreeItem(item) { return item; }
  getChildren() {
    if (this.kind === 'key-manager') {
      return keyFiles().map(k => new vscode.TreeItem(`${k.account} (${k.network})`, vscode.TreeItemCollapsibleState.None));
    }
    return [new vscode.TreeItem('Sputnik/Astro DAO proposals', vscode.TreeItemCollapsibleState.None)];
  }
}

async function runTestRunner(output) {
  const command = vscode.workspace.getConfiguration(EXT_ID).get('testCommand', 'npm test');
  output.appendLine(`Running NEAR tests: ${command}`);
  const terminal = vscode.window.createTerminal('NEAR Tests');
  terminal.sendText(command);
  terminal.show();
  return 'NEAR test command started';
}

async function runKeyManager(output) {
  const keys = keyFiles();
  output.appendLine(`Found ${keys.length} NEAR credential file(s). Secrets are not displayed.`);
  return `Found ${keys.length} NEAR account key file(s)`;
}

async function runAstroDao(output) {
  const panel = vscode.window.createWebviewPanel('astroDaoManager', 'Astro DAO Manager', vscode.ViewColumn.One, {enableScripts: true});
  panel.webview.html = `<h1>Astro DAO Manager</h1><p>Network: ${config('network', 'testnet')}</p><p>Use the refresh command to reload DAO proposal metadata.</p>`;
  output.appendLine('Opened Astro DAO Manager webview.');
  return 'Astro DAO Manager opened';
}

async function runRpcTester(output) {
  const accountId = await vscode.window.showInputBox({prompt: 'NEAR account id to query', value: 'near'});
  if (!accountId) return 'Cancelled';
  const result = await rpc('query', {request_type: 'view_account', finality: 'final', account_id: accountId});
  output.appendLine(JSON.stringify(result, null, 2));
  return `RPC response for ${accountId} written to output`;
}

function activate(context) {
  const output = vscode.window.createOutputChannel('VS Code Extension - NEAR Test Runner');
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  status.text = '$(radio-tower) NEAR';
  status.tooltip = 'VS Code Extension - NEAR Test Runner';
  status.command = 'near-near-test-runner.run';
  status.show();
  context.subscriptions.push(output, status);

  const provider = new NearTreeProvider(KIND);
  if (KIND === 'key-manager' || KIND === 'astro-dao-manager') {
    context.subscriptions.push(vscode.window.registerTreeDataProvider(`${EXT_ID}.view`, provider));
  }

  context.subscriptions.push(vscode.commands.registerCommand('near-near-test-runner.run', async () => {
    output.show(true);
    let message;
    if (KIND === 'test-runner') message = await runTestRunner(output);
    else if (KIND === 'key-manager') message = await runKeyManager(output);
    else if (KIND === 'astro-dao-manager') message = await runAstroDao(output);
    else if (KIND === 'rpc-tester') message = await runRpcTester(output);
    else message = 'NEAR extension command executed';
    vscode.window.showInformationMessage(message);
  }));

  context.subscriptions.push(vscode.commands.registerCommand('near-near-test-runner.refresh', () => {
    provider.refresh();
    vscode.window.showInformationMessage('VS Code Extension - NEAR Test Runner refreshed');
  }));
}

function deactivate() {}
module.exports = { activate, deactivate, keyFiles };
