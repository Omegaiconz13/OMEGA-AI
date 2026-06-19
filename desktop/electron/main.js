const { app, BrowserWindow } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow;
let pythonProcess;

function startPythonBackend() {
  const isDev = !app.isPackaged;
  const serverDir = isDev
    ? path.join(__dirname, '..', '..', 'server')
    : path.join(process.resourcesPath, 'server');

  const pythonExe = path.join(__dirname, '..', '..', '.venv', 'Scripts', 'python.exe');
  const mainPy = path.join(serverDir, 'main.py');

  const pythonPaths = [
    pythonExe,
    'python',
    'python3',
    'C:/Users/OMEGA ICONZ/AppData/Local/hermes/hermes-agent/venv/Scripts/python.exe'
  ];

  function tryPython(index) {
    if (index >= pythonPaths.length) {
      console.error('Could not find Python executable');
      return;
    }
    const py = pythonPaths[index];
    console.log(`Trying Python: ${py}`);
    
    const env = { ...process.env, TRADEHUB_PORT: '8765' };
    // Add MCP server paths to PYTHONPATH so they can be imported
    const mcpPaths = [
      path.join(__dirname, '..', '..', 'mcp', 'metatrader-mcp-server', 'src'),
      path.join(__dirname, '..', '..', 'mcp', 'tradingview-mcp', 'src'),
    ];
    env.PYTHONPATH = mcpPaths.join(';') + ';' + (env.PYTHONPATH || '');

    const proc = spawn(py, [mainPy], { env, stdio: ['pipe', 'pipe', 'pipe'] });
    proc.stdout.on('data', (data) => console.log(`[backend] ${data}`));
    proc.stderr.on('data', (data) => console.error(`[backend] ${data}`));
    proc.on('error', () => { tryPython(index + 1); });
    proc.on('exit', (code) => {
      if (code !== 0) console.log(`Backend exited with code ${code}`);
    });

    // Check if it started
    setTimeout(() => {
      const http = require('http');
      http.get('http://127.0.0.1:8765/api/health', (res) => {
        console.log('Backend is running!');
        pythonProcess = proc;
      }).on('error', () => {
        tryPython(index + 1);
      });
    }, 3000);
  }

  tryPython(0);
}

function createWindow() {
  const isDev = !app.isPackaged;
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    backgroundColor: '#0f1119',
    titleBarStyle: 'hiddenInset'
  });

  if (isDev) {
    win.loadURL('http://localhost:5173');
  } else {
    win.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }
  mainWindow = win;
}

app.whenReady().then(() => {
  startPythonBackend();
  createWindow();
});

app.on('window-all-closed', () => {
  if (pythonProcess) {
    pythonProcess.kill();
    pythonProcess = null;
  }
  app.quit();
});

app.on('before-quit', () => {
  if (pythonProcess) {
    pythonProcess.kill();
    pythonProcess = null;
  }
});
