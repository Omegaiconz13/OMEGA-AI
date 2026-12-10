"""Install, pin and remove third-party skill packs.

A pack is a git repository (or a subdirectory of one) holding one or more
``SKILL.md`` files. Installing clones the repository into a temporary directory,
validates it, copies the tree under ``~/.vibe-trading/skills/external/<id>/`` and
writes ``.omega-skill.json`` last, so the manifest's presence means the install
completed.

Standard library only: this module must stay importable without the agent's
runtime dependencies.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple

EXTERNAL_SKILLS_DIR = Path.home() / ".vibe-trading" / "skills" / "external"
MANIFEST_NAME = ".omega-skill.json"
SCHEMA_VERSION = 1
SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
COMMIT_RE = re.compile(r"^[0-9a-f]{40}$")

MAX_PACK_FILES = 10_000
MAX_PACK_BYTES = 50 * 1024 * 1024
MAX_NOTE_CHARS = 500

#: SPDX identifiers an external pack may declare. Frozen for P0; widening this
#: set is a policy change, not a code cleanup.
ALLOWED_LICENSES = frozenset({
    "MIT",
    "Apache-2.0",
    "BSD-2-Clause",
    "BSD-3-Clause",
    "ISC",
    "MPL-2.0",
    "0BSD",
    "CC0-1.0",
    "Unlicense",
})

LICENSE_FILES = (
    "LICENSE",
    "LICENSE.md",
    "LICENSE.txt",
    "LICENCE",
    "LICENCE.md",
    "COPYING",
    "COPYING.md",
)

# Ordered so a more specific text wins over a generic one.
_LICENSE_PATTERNS: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("AGPL-3.0", ("gnu affero general public license", "version 3")),
    ("LGPL-3.0", ("gnu lesser general public license", "version 3")),
    ("GPL-3.0", ("gnu general public license", "version 3")),
    ("GPL-2.0", ("gnu general public license", "version 2")),
    ("Apache-2.0", ("apache license", "version 2.0")),
    ("MPL-2.0", ("mozilla public license version 2.0",)),
    ("CC0-1.0", ("cc0 1.0 universal",)),
    ("Unlicense", ("this is free and unencumbered software released into the public domain",)),
    ("0BSD", ("zero-clause bsd",)),
    ("BSD-3-Clause", ("redistribution and use in source and binary forms", "neither the name")),
    ("BSD-2-Clause", ("redistribution and use in source and binary forms",)),
    ("ISC", ("permission to use, copy, modify, and/or distribute this software",)),
    ("MIT", ("permission is hereby granted, free of charge",)),
)

#: Error code -> process exit status. Frozen by ``specs/skill-pack-parity/contracts/cli.md``.
EXIT_CODES: Dict[str, int] = {
    "usage_error": 1,
    "invalid_id": 1,
    "invalid_subpath": 1,
    "already_installed": 1,
    "license_refused": 2,
    "license_unknown": 2,
    "pack_too_large": 2,
    "symlink_escape": 2,
    "no_skills_found": 2,
    "not_found": 3,
    "git_unavailable": 4,
    "clone_failed": 4,
    "ref_not_found": 4,
    "drift": 5,
}


class SkillPackError(Exception):
    """A refused install or lookup, carrying a stable machine-readable code."""

    def __init__(self, code: str, message: str) -> None:
        """Store the code and printable message.

        Args:
            code: Snake-case code from :data:`EXIT_CODES`.
            message: One-line explanation for the user.
        """
        super().__init__(message)
        self.code = code
        self.message = message

    @property
    def exit_code(self) -> int:
        """Return the process status this refusal maps to."""
        return EXIT_CODES.get(self.code, 1)


@dataclass
class InstallPlan:
    """Everything a dry run reports and a real install needs."""

    id: str
    url: str
    ref: str
    commit: str
    subpath: Optional[str]
    pack_root: Path
    license: str
    license_source: str
    note: Optional[str]
    scopes: List[str] = field(default_factory=list)
    files: List[Dict[str, str]] = field(default_factory=list)
    skills: List[Dict[str, str]] = field(default_factory=list)
    installed_at: str = ""
    temp_dir: Optional[Path] = None
    manifest: Dict[str, Any] = field(default_factory=dict)

    @property
    def pack_dir(self) -> Path:
        """Return the final install directory for this pack."""
        return EXTERNAL_SKILLS_DIR / self.id


# --------------------------------------------------------------------------- #
# git
# --------------------------------------------------------------------------- #

def _git(args: List[str], cwd: Optional[Path] = None, timeout: int = 300) -> subprocess.CompletedProcess:
    """Run one git command without a shell.

    Args:
        args: Arguments after ``git``.
        cwd: Working directory, when the command needs a repository.
        timeout: Seconds before the command is killed.

    Returns:
        The completed process.

    Raises:
        SkillPackError: When git cannot be started or times out.
    """
    try:
        return subprocess.run(
            ["git", *args],
            cwd=str(cwd) if cwd else None,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except FileNotFoundError as exc:
        raise SkillPackError("git_unavailable", "git is not installed or not on PATH") from exc
    except subprocess.TimeoutExpired as exc:
        raise SkillPackError("clone_failed", f"git {args[0]} timed out after {timeout}s") from exc


def _clone_failure(stderr: str) -> SkillPackError:
    """Classify a failed clone as an unresolvable ref or a transport failure."""
    detail = " ".join(stderr.split()) or "git clone failed"
    lowered = detail.lower()
    if "not found" in lowered or "couldn't find remote ref" in lowered or "no such remote" in lowered:
        return SkillPackError("ref_not_found", detail)
    return SkillPackError("clone_failed", detail)


def resolve_ref(url: str, ref: str = "HEAD") -> str:
    """Resolve a branch, tag or commit to a 40-hex commit without writing anything.

    Args:
        url: Git URL.
        ref: Ref as typed by the user; ``HEAD`` for the default branch.

    Returns:
        Lowercase 40-hex commit id.
    """
    result = _git(["ls-remote", "--", url, ref])
    if result.returncode != 0:
        raise _clone_failure(result.stderr)
    for line in result.stdout.splitlines():
        sha = line.split("\t", 1)[0].strip().lower()
        if COMMIT_RE.fullmatch(sha):
            return sha
    raise SkillPackError("ref_not_found", f"{url} has no ref '{ref}'")


def _checkout(url: str, ref: str, clone_dir: Path) -> str:
    """Clone ``url`` and leave ``clone_dir`` checked out at the resolved commit.

    Args:
        url: Git URL.
        ref: Branch, tag or 40-hex commit.
        clone_dir: Empty destination directory.

    Returns:
        The resolved commit.
    """
    shallow = not COMMIT_RE.fullmatch(ref)
    args = ["clone", "--quiet"]
    if shallow:
        if ref and ref != "HEAD":
            args += ["--depth", "1", "--branch", ref]
    args += ["--", url, str(clone_dir)]
    result = _git(args)
    if result.returncode != 0:
        # A sha, or a ref the remote does not advertise, needs the full history.
        shutil.rmtree(clone_dir, ignore_errors=True)
        result = _git(["clone", "--quiet", "--", url, str(clone_dir)])
        if result.returncode != 0:
            raise _clone_failure(result.stderr)

    verify = _git(["rev-parse", "--verify", f"{ref}^{{commit}}"], cwd=clone_dir)
    if verify.returncode != 0:
        raise SkillPackError("ref_not_found", f"{url} has no ref '{ref}'")
    commit = verify.stdout.strip().lower()
    if not COMMIT_RE.fullmatch(commit):
        raise SkillPackError("ref_not_found", f"{url} did not resolve '{ref}' to a commit")

    checkout = _git(["checkout", "--quiet", "--detach", commit], cwd=clone_dir)
    if checkout.returncode != 0:
        raise SkillPackError("ref_not_found", f"cannot check out {commit}: {checkout.stderr.strip()}")
    return commit


# --------------------------------------------------------------------------- #
# licence
# --------------------------------------------------------------------------- #

def _license_from_text(text: str) -> Optional[str]:
    """Match a licence body against the known SPDX families."""
    lowered = " ".join(text.lower().split())
    for spdx, needles in _LICENSE_PATTERNS:
        if all(needle in lowered for needle in needles):
            return spdx
    return None


def _frontmatter(text: str) -> Dict[str, str]:
    """Read the flat scalar keys this module needs from a SKILL.md frontmatter.

    Args:
        text: Full SKILL.md contents.

    Returns:
        Lower-case keys mapped to unquoted scalar values; lists are skipped.
    """
    if not text.startswith("---"):
        return {}
    end = text.find("\n---", 3)
    if end < 0:
        return {}
    data: Dict[str, str] = {}
    for line in text[3:end].splitlines():
        if not line or line[0] in " \t-":
            continue
        key, sep, value = line.partition(":")
        if not sep:
            continue
        value = value.strip().strip("'\"")
        if value and not value.startswith("["):
            data[key.strip().lower()] = value
    return data


def inspect_license(pack_root: Path, skills: List[Dict[str, str]]) -> Tuple[str, str]:
    """Decide a pack's licence and refuse anything outside the allowlist.

    Args:
        pack_root: Directory holding the pack.
        skills: Catalogued skills, used for the frontmatter fallback.

    Returns:
        ``(spdx, source)`` where source is ``license_file`` or ``frontmatter``.

    Raises:
        SkillPackError: ``license_refused`` for a known disallowed licence,
            ``license_unknown`` when nothing recognisable is declared.
    """
    for name in LICENSE_FILES:
        candidate = pack_root / name
        if not candidate.is_file():
            continue
        try:
            text = candidate.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        spdx = _license_from_text(text)
        if spdx:
            if spdx not in ALLOWED_LICENSES:
                raise SkillPackError("license_refused", f"{spdx} is not in the allowlist")
            return spdx, "license_file"

    for skill in skills:
        declared = skill.get("license", "").strip()
        if not declared:
            continue
        if declared not in ALLOWED_LICENSES:
            raise SkillPackError("license_refused", f"{declared} is not in the allowlist")
        return declared, "frontmatter"

    raise SkillPackError(
        "license_unknown",
        "no licence file and no 'license' frontmatter; add a LICENSE file in an allowlisted licence",
    )


# --------------------------------------------------------------------------- #
# validation
# --------------------------------------------------------------------------- #

def slugify(text: str) -> str:
    """Fold a repository name into an install id."""
    slug = re.sub(r"[^a-z0-9]+", "-", text.strip().lower()).strip("-")
    return slug[:64].strip("-")


def _validate_id(pack_id: str) -> str:
    """Refuse an id that would escape the external directory or confuse the loader."""
    if not SLUG_RE.fullmatch(pack_id or ""):
        raise SkillPackError(
            "invalid_id",
            f"'{pack_id}' is not a valid id; use lowercase letters, digits and '-' (max 64)",
        )
    return pack_id


def _resolve_subpath(pack_root: Path, subpath: Optional[str]) -> Path:
    """Join and contain a user-supplied subpath inside the clone."""
    if not subpath:
        return pack_root
    raw = Path(subpath)
    if raw.is_absolute() or ".." in raw.parts:
        raise SkillPackError("invalid_subpath", f"'{subpath}' must be a relative path inside the repository")
    resolved = (pack_root / raw).resolve()
    try:
        resolved.relative_to(pack_root.resolve())
    except ValueError as exc:
        raise SkillPackError("invalid_subpath", f"'{subpath}' escapes the repository") from exc
    if not resolved.is_dir():
        raise SkillPackError("invalid_subpath", f"'{subpath}' is not a directory in the repository")
    return resolved


def _walk_files(root: Path) -> Iterable[Tuple[str, Path]]:
    """Yield ``(relative posix path, absolute path)`` for every regular file.

    Symlinks that point outside the pack are refused; symlinks inside it are
    skipped rather than followed.
    """
    root_resolved = root.resolve()
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        current = Path(dirpath)
        for name in list(dirnames):
            candidate = current / name
            if candidate.is_symlink():
                dirnames.remove(name)
                try:
                    candidate.resolve().relative_to(root_resolved)
                except ValueError as exc:
                    raise SkillPackError(
                        "symlink_escape",
                        f"{candidate.relative_to(root)} points outside the pack",
                    ) from exc
        for name in filenames:
            candidate = current / name
            if candidate.is_symlink():
                try:
                    candidate.resolve().relative_to(root_resolved)
                except ValueError as exc:
                    raise SkillPackError(
                        "symlink_escape",
                        f"{candidate.relative_to(root)} points outside the pack",
                    ) from exc
                continue
            if not candidate.is_file():
                continue
            relative = candidate.relative_to(root)
            if ".git" in relative.parts:
                continue
            yield relative.as_posix(), candidate


def _sha256(path: Path) -> str:
    """Hash one file without loading it whole."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _collect(pack_root: Path, scopes: List[str]) -> Tuple[List[Dict[str, str]], int]:
    """Hash every file in the selected scopes and enforce the size budget.

    Returns:
        ``(files, total_bytes)`` sorted by path.
    """
    seen: Dict[str, str] = {}
    total = 0
    for scope in scopes:
        base = pack_root if scope == "" else pack_root / scope
        for relative, absolute in _walk_files(base):
            if scope:
                relative = f"{scope}/{relative}"
            if relative == MANIFEST_NAME or relative in seen:
                continue
            total += absolute.stat().st_size
            seen[relative] = _sha256(absolute)
            if len(seen) > MAX_PACK_FILES or total > MAX_PACK_BYTES:
                raise SkillPackError(
                    "pack_too_large",
                    f"pack exceeds {MAX_PACK_FILES} files or {MAX_PACK_BYTES} bytes",
                )
    files = [{"path": path, "sha256": seen[path]} for path in sorted(seen)]
    return files, total


def _catalogue_skills(pack_root: Path, scopes: List[str]) -> List[Dict[str, str]]:
    """Find every ``SKILL.md`` in scope and read its name and licence."""
    found: List[Dict[str, str]] = []
    for scope in scopes:
        base = pack_root if scope == "" else pack_root / scope
        for dirpath, dirnames, filenames in os.walk(base, followlinks=False):
            dirnames[:] = [name for name in sorted(dirnames) if name != ".git"]
            if "SKILL.md" not in filenames:
                continue
            directory = Path(dirpath)
            try:
                text = (directory / "SKILL.md").read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            meta = _frontmatter(text)
            relative = directory.relative_to(pack_root).as_posix()
            found.append({
                "name": meta.get("name") or directory.name,
                "path": "" if relative == "." else relative,
                "license": meta.get("license", ""),
                "description": meta.get("description", ""),
                "category": meta.get("category", "other"),
            })
    return found


def _scope_for(skill: Dict[str, str]) -> str:
    """Return the directory scope a skill contributes to the copy."""
    return "" if skill["path"] in ("", ".") else skill["path"]


# --------------------------------------------------------------------------- #
# prepare / commit / remove
# --------------------------------------------------------------------------- #

def prepare(
    url: str,
    ref: str = "HEAD",
    pack_id: Optional[str] = None,
    subpath: Optional[str] = None,
    note: Optional[str] = None,
    skill_filter: Optional[str] = None,
) -> InstallPlan:
    """Clone, validate and describe an install without touching ``external/``.

    Args:
        url: Git URL.
        ref: Branch, tag or 40-hex commit; ``HEAD`` for the default branch.
        pack_id: Directory name; the slugified repository basename by default.
        subpath: Directory inside the clone that holds the skills.
        note: Free-text note stored in the manifest.
        skill_filter: Install only this skill name.

    Returns:
        A plan whose ``manifest`` is exactly what a real run would write.

    Raises:
        SkillPackError: On any refusal. The temporary clone is always removed.
    """
    if not url or not url.strip():
        raise SkillPackError("usage_error", "a git URL is required")
    if note is not None and len(note) > MAX_NOTE_CHARS:
        raise SkillPackError("usage_error", f"--note must be at most {MAX_NOTE_CHARS} characters")

    derived = pack_id or slugify(Path(url.rstrip("/")).stem if url.rstrip("/").endswith(".git")
                                 else Path(url.rstrip("/")).name)
    derived = _validate_id(derived)

    temporary = Path(tempfile.mkdtemp(prefix="omega-skill-"))
    plan: Optional[InstallPlan] = None
    try:
        clone_dir = temporary / "repo"
        commit = _checkout(url, ref or "HEAD", clone_dir)
        root = _resolve_subpath(clone_dir, subpath)

        scopes = [""]
        skills = _catalogue_skills(root, scopes)
        if skill_filter:
            skills = [skill for skill in skills if skill["name"] == skill_filter]
            if not skills:
                raise SkillPackError("no_skills_found", f"no skill named '{skill_filter}' in the pack")
            scopes = sorted({_scope_for(skill) for skill in skills})

        if not skills:
            raise SkillPackError("no_skills_found", "the pack contains no SKILL.md")

        files, _ = _collect(root, scopes)
        license_id, license_source = inspect_license(root, skills)

        installed_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        manifest = {
            "schema_version": SCHEMA_VERSION,
            "id": derived,
            "source": {
                "url": url,
                "subpath": subpath or None,
                "ref": ref or "HEAD",
                "commit": commit,
            },
            "license": license_id,
            "license_source": license_source,
            "installed_at": installed_at,
            "omega_version": None,
            "files": files,
            "skills": [{"name": skill["name"], "path": skill["path"]} for skill in skills],
            "note": note,
        }
        plan = InstallPlan(
            id=derived,
            url=url,
            ref=ref or "HEAD",
            commit=commit,
            subpath=subpath or None,
            pack_root=root,
            license=license_id,
            license_source=license_source,
            note=note,
            scopes=scopes,
            files=files,
            skills=[{"name": skill["name"], "path": skill["path"]} for skill in skills],
            installed_at=installed_at,
            temp_dir=temporary,
            manifest=manifest,
        )
        return plan
    except BaseException:
        shutil.rmtree(temporary, ignore_errors=True)
        raise


def render_manifest(manifest: Dict[str, Any]) -> str:
    """Render a manifest to the exact bytes a real install writes."""
    return json.dumps(manifest, indent=2, ensure_ascii=False) + "\n"


def commit(plan: InstallPlan, force: bool = False) -> Path:
    """Copy a validated plan into ``external/<id>/`` and write the manifest last.

    Args:
        plan: Output of :func:`prepare`.
        force: Replace an existing install.

    Returns:
        Path of the written manifest.

    Raises:
        SkillPackError: ``already_installed`` when the target exists without ``force``.
    """
    target = plan.pack_dir
    if target.exists() and not force:
        raise SkillPackError(
            "already_installed",
            f"'{plan.id}' is already installed; pass --force to replace it",
        )

    parent = target.parent
    parent.mkdir(parents=True, exist_ok=True)
    staging = parent / f".{plan.id}.staging"
    previous = parent / f".{plan.id}.old"
    shutil.rmtree(staging, ignore_errors=True)
    shutil.rmtree(previous, ignore_errors=True)
    staging.mkdir(parents=True)
    try:
        for record in plan.files:
            destination = staging / record["path"]
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(plan.pack_root / record["path"], destination)

        temporary_manifest = staging / f"{MANIFEST_NAME}.tmp"
        temporary_manifest.write_text(render_manifest(plan.manifest), encoding="utf-8")
        os.replace(temporary_manifest, staging / MANIFEST_NAME)

        if target.exists():
            os.replace(target, previous)
        os.replace(staging, target)
        shutil.rmtree(previous, ignore_errors=True)
    except BaseException:
        shutil.rmtree(staging, ignore_errors=True)
        raise
    return target / MANIFEST_NAME


def cleanup(plan: InstallPlan) -> None:
    """Remove the temporary clone a plan owns."""
    if plan.temp_dir:
        shutil.rmtree(plan.temp_dir, ignore_errors=True)
        plan.temp_dir = None


def remove(pack_id: str, force: bool = False) -> bool:
    """Delete one installed pack directory.

    Args:
        pack_id: Installed id.
        force: Accepted for flag parity; removal is always explicit.

    Returns:
        ``True`` when a directory was removed.

    Raises:
        SkillPackError: ``not_found`` when no such pack is installed.
    """
    target = EXTERNAL_SKILLS_DIR / _validate_id(pack_id)
    if not target.is_dir():
        raise SkillPackError("not_found", f"skill pack '{pack_id}' is not installed")
    shutil.rmtree(target)
    return True


# --------------------------------------------------------------------------- #
# reading installed packs
# --------------------------------------------------------------------------- #

def _load_json(path: Path) -> Any:
    """Read JSON, returning ``None`` for any unreadable or malformed file."""
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def read_manifest(pack_dir: Path) -> Optional[Dict[str, Any]]:
    """Read and structurally validate one pack manifest.

    Content is deliberately not verified here: a pack whose bytes changed is
    still an install, and ``doctor`` reports the drift.

    Args:
        pack_dir: Directory that should hold ``.omega-skill.json``.

    Returns:
        The manifest, or ``None`` when the directory does not describe a valid install.
    """
    data = _load_json(Path(pack_dir) / MANIFEST_NAME)
    if not isinstance(data, dict) or data.get("schema_version") != SCHEMA_VERSION:
        return None
    name = Path(pack_dir).name
    if data.get("id") != name or not SLUG_RE.fullmatch(str(data.get("id", ""))):
        return None
    source = data.get("source")
    if not isinstance(source, dict):
        return None
    if not isinstance(source.get("url"), str) or not source["url"]:
        return None
    if not isinstance(source.get("commit"), str) or not COMMIT_RE.fullmatch(source["commit"]):
        return None
    skills = data.get("skills")
    if not isinstance(skills, list) or not skills:
        return None
    for skill in skills:
        if not isinstance(skill, dict) or not isinstance(skill.get("name"), str):
            return None
        if not isinstance(skill.get("path"), str):
            return None
    if not isinstance(data.get("files"), list):
        return None
    if not isinstance(data.get("license"), str):
        return None
    return data


def installed_packs() -> List[Tuple[str, Optional[Dict[str, Any]]]]:
    """List every directory under ``external/`` with its manifest, if valid."""
    if not EXTERNAL_SKILLS_DIR.is_dir():
        return []
    rows: List[Tuple[str, Optional[Dict[str, Any]]]] = []
    for entry in sorted(EXTERNAL_SKILLS_DIR.iterdir()):
        if not entry.is_dir() or entry.name.startswith("."):
            continue
        rows.append((entry.name, read_manifest(entry)))
    return rows


def doctor() -> List[Dict[str, Any]]:
    """Report the health of every installed pack.

    Returns:
        One ``{id, ok, issues}`` row per directory under ``external/``.
    """
    if not EXTERNAL_SKILLS_DIR.is_dir():
        return []
    report: List[Dict[str, Any]] = []
    for entry in sorted(EXTERNAL_SKILLS_DIR.iterdir()):
        if not entry.is_dir() or entry.name.startswith("."):
            continue
        issues: List[Dict[str, str]] = []
        raw = _load_json(entry / MANIFEST_NAME)
        if (entry / MANIFEST_NAME).exists() and raw is None:
            issues.append({"code": "invalid_manifest", "detail": "manifest is not valid JSON"})
        elif isinstance(raw, dict) and raw.get("schema_version") != SCHEMA_VERSION:
            issues.append({
                "code": "unsupported_manifest",
                "detail": f"schema_version {raw.get('schema_version')!r} is not supported",
            })
        manifest = read_manifest(entry)
        if manifest is None:
            if not issues:
                issues.append({
                    "code": "incomplete_install",
                    "detail": f"no valid {MANIFEST_NAME}; the install did not complete",
                })
        else:
            if manifest.get("license") not in ALLOWED_LICENSES:
                issues.append({
                    "code": "license_not_allowed",
                    "detail": f"{manifest.get('license')} is not in the allowlist",
                })
            modified = 0
            for record in manifest.get("files", []):
                path = record.get("path") if isinstance(record, dict) else None
                digest = record.get("sha256") if isinstance(record, dict) else None
                if not isinstance(path, str) or not isinstance(digest, str):
                    continue
                candidate = entry / path
                if not candidate.is_file() or _sha256(candidate) != digest:
                    modified += 1
            if modified:
                issues.append({
                    "code": "modified_pack",
                    "detail": f"{modified} file(s) no longer match the manifest",
                })
        report.append({"id": entry.name, "ok": not issues, "issues": issues})
    return report


def upgrade(pack_id: str, ref: Optional[str] = None, force: bool = False) -> Dict[str, Any]:
    """Re-resolve an installed pack and replace it when the commit moved.

    Args:
        pack_id: Installed id.
        ref: Ref to resolve; the manifest's recorded ref by default.
        force: Accepted for flag parity; an upgrade always replaces its own target.

    Returns:
        ``{id, from_commit, to_commit, changed}``.
    """
    target = EXTERNAL_SKILLS_DIR / _validate_id(pack_id)
    manifest = read_manifest(target)
    if manifest is None:
        if not target.exists():
            raise SkillPackError("not_found", f"skill pack '{pack_id}' is not installed")
        raise SkillPackError(
            "not_found",
            f"skill pack '{pack_id}' has no valid {MANIFEST_NAME}; reinstall it with --force",
        )

    source = manifest["source"]
    request_ref = ref or source.get("ref") or "HEAD"
    plan = prepare(
        source["url"],
        request_ref,
        pack_id,
        source.get("subpath"),
        manifest.get("note"),
    )
    try:
        from_commit = source["commit"]
        if plan.commit == from_commit and request_ref == source.get("ref"):
            return {"id": pack_id, "from_commit": from_commit, "to_commit": plan.commit, "changed": False}
        commit(plan, force=True)
        return {"id": pack_id, "from_commit": from_commit, "to_commit": plan.commit, "changed": True}
    finally:
        cleanup(plan)
