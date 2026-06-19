"""
EA/Strategy Runner - loads, manages, and deploys MQL5 Expert Advisors
from cloned repos to the MT5 terminal.
"""
import os
import shutil
import json
import subprocess
from pathlib import Path
from typing import Optional

# ─── Paths ─────────────────────────────────────────────────────────

MT5_PROGRAM_DIR = "C:/Program Files/MetaTrader 5"
MT5_DATA_DIR = os.path.expanduser("~/AppData/Roaming/MetaQuotes/Terminal")

# Cloned repos paths
REPO_DIRS = {
    "EA Collections": "/tmp/MT4-MT5-Trading-EA-Collections",
    "Metatrader Strategies": "/tmp/Metatrader-Strategies",
    "RoffildLibrary": "/tmp/RoffildLibrary",
    "Argus": "/tmp/Argus",
}

# Known MT5 terminal instances
TERMINAL_INSTANCES = [
    "D0E8209F77C8CF37AD8BF550E51FF075",
    "FB9A56D617EDDDFE29EE54EBEFFE96C1",
]

# ─── Helpers ───────────────────────────────────────────────────────

def _find_terminal_data_dir() -> Optional[str]:
    """Find the MT5 terminal data directory with Experts folder."""
    if not os.path.isdir(MT5_DATA_DIR):
        return None
    for inst in os.listdir(MT5_DATA_DIR):
        experts_dir = os.path.join(MT5_DATA_DIR, inst, "MQL5", "Experts")
        if os.path.isdir(experts_dir):
            return os.path.join(MT5_DATA_DIR, inst)
    return None


def _get_installed_experts(terminal_dir: str) -> dict:
    """Get all installed .ex5/.ex4 files from the terminal experts dir."""
    experts_dir = os.path.join(terminal_dir, "MQL5", "Experts")
    experts = {}
    if not os.path.isdir(experts_dir):
        return experts
    for root, dirs, files in os.walk(experts_dir):
        for f in files:
            if f.endswith(('.ex5', '.mq5', '.ex4', '.mq4')):
                full_path = os.path.join(root, f)
                rel_path = os.path.relpath(full_path, experts_dir)
                # Skip examples/advisors
                if rel_path.startswith(('Examples' + os.sep, 'Advisors' + os.sep)):
                    continue
                size = os.path.getsize(full_path)
                mtime = os.path.getmtime(full_path)
                experts[f] = {
                    "path": full_path,
                    "relative_path": rel_path,
                    "size": size,
                    "modified": mtime,
                    "compiled": f.endswith('.ex5') or f.endswith('.ex4'),
                    "platform": "MT5" if f.endswith(('.mq5', '.ex5')) else "MT4",
                }
    return experts


# ─── Public API ────────────────────────────────────────────────────

def list_repo_eas() -> dict:
    """Scan all cloned repos and return all MQL files found."""
    results = {}
    for repo_name, repo_path in REPO_DIRS.items():
        if not os.path.isdir(repo_path):
            continue
        eas = []
        for root, dirs, files in os.walk(repo_path):
            # Skip .git directories
            if '.git' in root:
                continue
            for f in files:
                if f.endswith(('.mq5', '.ex5', '.mq4', '.ex4')):
                    full_path = os.path.join(root, f)
                    rel_path = os.path.relpath(full_path, repo_path)
                    size = os.path.getsize(full_path)
                    ext = os.path.splitext(f)[1].lower()
                    is_compiled = ext in ('.ex5', '.ex4')
                    platform = "MT5" if ext in ('.mq5', '.ex5') else "MT4"
                    
                    # Determine category from path
                    path_parts = rel_path.replace(os.sep, '/').split('/')
                    category = "Uncategorized"
                    for p in path_parts:
                        if p.lower() in ['experts', 'indicators', 'scripts', 'libraries', 'include', 'grid', 'ma crossover', 'trend', 'scalping', 'martingale']:
                            category = p
                            break
                    
                    eas.append({
                        "filename": f,
                        "path": full_path,
                        "relative_path": rel_path,
                        "repo": repo_name,
                        "size": size,
                        "compiled": is_compiled,
                        "platform": platform,
                        "category": category,
                        "extension": ext,
                    })
        
        # Sort: compiled files first, then by name
        eas.sort(key=lambda x: (not x["compiled"], x["filename"]))
        results[repo_name] = {
            "path": repo_path,
            "exists": True,
            "eas": eas,
            "count": len(eas),
        }
    return results


def list_installed_eas() -> dict:
    """List all EAs installed in the MT5 terminal."""
    terminal_dir = _find_terminal_data_dir()
    if not terminal_dir:
        return {"error": "MT5 terminal data directory not found", "eas": []}
    
    experts = _get_installed_experts(terminal_dir)
    return {
        "terminal_dir": terminal_dir,
        "instances_found": len(TERMINAL_INSTANCES),
        "eas": list(experts.values()),
        "count": len(experts),
    }


def deploy_ea(filename: str, source_path: str) -> dict:
    """Copy an EA file to the MT5 terminal's Experts directory."""
    if not os.path.isfile(source_path):
        return {"error": f"Source file not found: {source_path}"}
    
    terminal_dir = _find_terminal_data_dir()
    if not terminal_dir:
        return {"error": "MT5 terminal data directory not found"}
    
    experts_dir = os.path.join(terminal_dir, "MQL5", "Experts")
    if not os.path.isdir(experts_dir):
        os.makedirs(experts_dir, exist_ok=True)
    
    dest_path = os.path.join(experts_dir, filename)
    
    # Check if already exists
    if os.path.isfile(dest_path):
        return {
            "error": f"EA '{filename}' already exists in MT5 Experts",
            "existing": True,
            "path": dest_path
        }
    
    try:
        shutil.copy2(source_path, dest_path)
        return {
            "success": True,
            "message": f"Deployed {filename} to MT5 Experts",
            "source": source_path,
            "destination": dest_path
        }
    except Exception as e:
        return {"error": f"Failed to copy: {e}"}


def get_ea_source(source_path: str) -> dict:
    """Read the source code of an MQL file."""
    if not os.path.isfile(source_path):
        return {"error": "File not found"}
    
    ext = os.path.splitext(source_path)[1].lower()
    if ext not in ('.mq5', '.mq4', '.mqh'):
        return {"error": f"Cannot read compiled file: {source_path}"}
    
    try:
        with open(source_path, 'r', encoding='utf-8', errors='ignore') as f:
            content = f.read(50000)  # Read up to 50KB
        
        # Extract metadata from comments
        lines = content.split('\n')
        metadata = {
            "name": os.path.basename(source_path),
            "lines": len(lines),
            "description": "",
            "author": "",
            "version": "",
            "link": "",
            "has_external_deps": "#include" in content,
        }
        
        for line in lines[:30]:
            if 'description' in line.lower() and '//' in line:
                metadata["description"] = line.split('//')[-1].strip()
            if 'author' in line.lower() and '//' in line:
                metadata["author"] = line.split('//')[-1].strip()
            if 'version' in line.lower() and '//' in line:
                metadata["version"] = line.split('//')[-1].strip()
        
        # Extract input parameters
        import re
        params = re.findall(r'input\s+(\w+)\s+(\w+)\s*(?:=\s*([^;]+))?;', content)
        
        return {
            "success": True,
            "filename": os.path.basename(source_path),
            "content": content[:30000],  # First 30KB
            "metadata": metadata,
            "parameters": [{"type": p[0], "name": p[1], "default": p[2].strip() if p[2] else ""} for p in params[:30]],
            "truncated": len(content) > 50000,
        }
    except Exception as e:
        return {"error": f"Failed to read file: {e}"}


def delete_ea(filename: str) -> dict:
    """Delete an EA file from the MT5 terminal's Experts directory."""
    terminal_dir = _find_terminal_data_dir()
    if not terminal_dir:
        return {"error": "MT5 terminal data directory not found"}

    experts_dir = os.path.join(terminal_dir, "MQL5", "Experts")
    file_path = os.path.join(experts_dir, filename)

    if not os.path.isfile(file_path):
        return {"error": f"EA '{filename}' not found in MT5 Experts"}

    try:
        os.remove(file_path)
        return {"success": True, "message": f"Deleted {filename} from MT5 Experts"}
    except Exception as e:
        return {"error": f"Failed to delete: {e}"}


def get_repo_stats() -> dict:
    """Get statistics about all EA repositories."""
    results = {}
    for repo_name, repo_path in REPO_DIRS.items():
        if not os.path.isdir(repo_path):
            results[repo_name] = {
                "exists": False,
                "total_files": 0,
                "mq5": 0,
                "mq4": 0,
                "ex5": 0,
                "ex4": 0,
            }
            continue
        stats = {"exists": True}
        mq5 = mq4 = ex5 = ex4 = 0
        for root, dirs, files in os.walk(repo_path):
            if '.git' in root:
                continue
            for f in files:
                if f.endswith('.mq5'): mq5 += 1
                elif f.endswith('.mq4'): mq4 += 1
                elif f.endswith('.ex5'): ex5 += 1
                elif f.endswith('.ex4'): ex4 += 1
        stats["total_files"] = mq5 + mq4 + ex5 + ex4
        stats["mq5"] = mq5
        stats["mq4"] = mq4
        stats["ex5"] = ex5
        stats["ex4"] = ex4
        results[repo_name] = stats
    return results