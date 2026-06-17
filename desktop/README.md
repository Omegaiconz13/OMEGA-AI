# AI Trading Copilot — Desktop Wrapper (Tauri)

This folder contains the Tauri config to wrap the Next.js web app as a native Windows `.exe` installer.

## Why Tauri?

Tauri produces a tiny (5-15 MB) native Windows installer that bundles:
- The Next.js frontend (compiled to static assets)
- The Python MT5 sidecar (bundled as a resource, spawned on startup)
- A native webview (no Electron bloat — uses Edge WebView2 on Windows)

The result: a single `.msi` or `.exe` installer that gives users a one-click install.

## To build on Windows

### Prerequisites

1. **Microsoft Visual Studio C++ Build Tools** — https://visualstudio.microsoft.com/visual-cpp-build-tools/
   - Select "Desktop development with C++" workload
2. **Rust** — https://rustup.rs
3. **WebView2** — https://developer.microsoft.com/microsoft-edge/webview2/ (pre-installed on Win 11)
4. **Bun** — https://bun.sh
5. **Python 3.10+** — for the sidecar (with `pip install -r mt5-sidecar/requirements.txt`)
6. **Tauri CLI**:
   ```powershell
   cargo install tauri-cli --version "^2"
   ```

### Build steps

From the project root:

```powershell
# 1. Build the Next.js app for production
bun run build

# 2. Build the Tauri app (this produces the .msi installer)
cd desktop
cargo tauri build

# Output: desktop/src-tauri/target/release/bundle/msi/AI Trading Copilot_4.0.0_x64.msi
```

### Dev mode

To run the Tauri app in dev mode (hot reload of the Next.js app):

```powershell
cd desktop
cargo tauri dev
```

## What the installer does

When the user runs the resulting `.msi`:

1. Installs `AI Trading Copilot.exe` to `Program Files\AI Trading Copilot\`
2. The exe contains:
   - The Next.js server (running on port 3000)
   - The Python sidecar (bundled)
3. On launch:
   - Spawns the Python sidecar (`mt5-sidecar/main.py`) — connects to MT5
   - Starts the Next.js server on `localhost:3000`
   - Opens a native window pointing at `http://localhost:3000`
4. User sees the AI Trading Copilot UI in a native window — no browser needed.

## TODO for production

The Tauri `lib.rs` needs to actually spawn the sidecar on startup. The stub is in place — see `src-tauri/src/lib.rs`. Implementation:

```rust
use std::process::Command;

// In the setup callback:
let sidecar_path = app.path()
    .resource_dir()
    .expect("no resource dir")
    .join("mt5-sidecar")
    .join("main.py");

// Spawn with pythonw (no console window)
Command::new("pythonw")
    .arg(&sidecar_path)
    .spawn()
    .expect("failed to start sidecar");
```

And add to `tauri.conf.json` `bundle.resources`:
```json
"resources": ["../../mt5-sidecar/**/*"]
```

Also add a shutdown handler to kill the sidecar when the app closes.

## Alternative: PyWebView (simpler, smaller)

If you don't want to set up Rust, you can use [PyWebView](https://pywebview.flowrl.com/) — a Python package that creates a native window with Edge WebView2. Much simpler than Tauri:

```python
# desktop/app.py
import webview
import subprocess
import time
import threading

def start_servers():
    # Start Next.js
    subprocess.Popen(["bun", "run", "dev"], cwd="..")
    # Start sidecar
    subprocess.Popen(["python", "../mt5-sidecar/main.py"])
    time.sleep(8)  # wait for both to come up

if __name__ == "__main__":
    threading.Thread(target=start_servers, daemon=True).start()
    time.sleep(2)
    webview.create_window("AI Trading Copilot", "http://localhost:3000", width=1400, height=900, min_size=(900, 600))
    webview.start()
```

Then build a single-file `.exe` with PyInstaller:
```powershell
pip install pywebview pyinstaller
pyinstaller --onefile --windowed --add-data "../mt5-sidecar;mt5-sidecar" desktop/app.py
```

Output: `dist/app.exe` — a single ~30 MB Windows executable.
