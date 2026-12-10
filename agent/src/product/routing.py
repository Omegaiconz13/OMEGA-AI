"""Deterministic skill routing: the L0 catalog.

Today the agent is handed every skill description in one block, every turn, and
chooses with ``load_skill``. That works at 91 skills and stops working shortly
after: the prompt grows linearly, the model picks by vibes, and there is no
record of *why* a skill was on the list.

This module is the deterministic pre-filter that fixes it. It scores each skill
against the turn — keywords, lifecycle stage, asset class, signal source,
co-activation — and renders a compact catalog whose entries carry the reasons
they scored. Two properties matter and are tested:

* **No LLM in the filter.** Same input, same catalog, every time. The ends of
  the pipeline stay testable without a model.
* **Nothing is silently withheld.** A skill that fails a condition (missing key,
  wrong platform, a negative keyword) is dropped with a recorded reason, so a
  "why didn't it use that skill?" question has an answer.

Scoring is the published Minara L0 table (``specs/omega-parity/04-contracts.md``
§2): keyword +30 each capped +60, stage +20, asset class +15, co-activation +10,
signal source +25, fallback ``100 - priority``; a negative keyword or a failed
condition removes the skill entirely.

Frontmatter is optional. A skill with only ``name`` / ``description`` /
``category`` still routes: keywords are derived from the description.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Iterable, Mapping, Optional, Sequence

__all__ = [
    "TurnContext",
    "RouterSkill",
    "CatalogEntry",
    "score_skill",
    "build_catalog",
    "render_catalog",
    "generic_keywords",
    "name_tokens",
    "stem",
    "SKILL_BODY_BUDGET_CHARS",
    "KEYWORD_SCORE",
    "KEYWORD_SCORE_CAP",
    "WEAK_KEYWORD_SCORE",
    "STAGE_SCORE",
    "ASSET_SCORE",
    "CO_ACTIVATE_SCORE",
    "SIGNAL_SCORE",
]

#: Concatenated active skill bodies may not exceed this per turn.
SKILL_BODY_BUDGET_CHARS = 12_000

KEYWORD_SCORE = 30
KEYWORD_SCORE_CAP = 60
#: Description-derived keywords match more loosely than name/declared ones, so
#: they score half. A skill called ``trade-journal`` beats one whose prose merely
#: mentions "money".
WEAK_KEYWORD_SCORE = 15
STAGE_SCORE = 20
ASSET_SCORE = 15
CO_ACTIVATE_SCORE = 10
SIGNAL_SCORE = 25

_MAX_DERIVED_KEYWORDS = 14
_WORD_RE = re.compile(r"[a-z0-9][a-z0-9_+\-]{2,}")


def stem(word: str) -> str:
    """Fold the two plural forms that actually matter for routing.

    "ETFs" must match an ``etf`` keyword and "returns" must match ``return``;
    anything more aggressive starts merging distinct finance terms
    (``bonds``/``bond`` is fine, ``puts``/``put`` is fine, ``goods`` is not a
    thing here). Kept deliberately tiny so the router stays predictable.

    Args:
        word: Lower-cased word.

    Returns:
        The folded word.
    """
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word

_STOPWORDS = frozenset(
    """
    the and for with from into onto that this these those when what which who why how
    use used using uses user users your you our their its it's a an of to in on at by as
    is are was were be been being do does did doing can could should would may might must
    if then than so but or not no nor also any all both each few more most other some such
    only own same too very just about above after again against below between during
    before once here there where while because until unless upon per via vs
    skill skills tool tools step steps run runs help helps able work works working
    """.split()
)


@dataclass(frozen=True)
class TurnContext:
    """Everything the router may look at for one turn.

    Attributes:
        message: The user's message, verbatim.
        stage: Lifecycle stage (``discover`` / ``evaluate`` / ``decide`` /
            ``manage``) when known.
        asset_class: ``stock`` / ``crypto`` / ``fx`` / ``commodity`` / ``option``
            and so on, when known.
        signal_source: ``user`` / ``cron`` / ``webhook`` / ``autopilot``.
        platform: ``sys.platform`` value of the host.
        env: Names of environment variables the host has configured.
        toolsets: Tool sets currently available to the turn.
        extra: Free-form context (symbol, venue, strategy id) available to custom
            scorers.
    """

    message: str
    stage: Optional[str] = None
    asset_class: Optional[str] = None
    signal_source: Optional[str] = None
    platform: Optional[str] = None
    env: frozenset[str] = frozenset()
    toolsets: frozenset[str] = frozenset()
    extra: Mapping[str, Any] = field(default_factory=dict)

    def words(self) -> frozenset[str]:
        """Return the folded, lower-cased word tokens of the message."""
        return frozenset(stem(token) for token in _WORD_RE.findall(self.message.casefold()))


@dataclass(frozen=True)
class RouterSkill:
    """A skill, reduced to what routing needs.

    Built from a ``Skill`` (see :class:`src.product.resources.skills.Skill`) or
    constructed directly. Optional frontmatter keys are read when present and
    derived otherwise:

    ``keywords``, ``negative_keywords``, ``stages``, ``asset_classes``,
    ``co_activate``, ``signal_sources``, ``requires_env``, ``requires_toolsets``, ``platforms``,
    ``priority`` (higher priority wins ties), ``summary``, ``body_chars``.
    """

    id: str
    description: str = ""
    category: str = "other"
    keywords: tuple[str, ...] = ()
    strong_keywords: tuple[str, ...] = ()
    negative_keywords: tuple[str, ...] = ()
    stages: tuple[str, ...] = ()
    asset_classes: tuple[str, ...] = ()
    co_activate: tuple[str, ...] = ()
    signal_sources: tuple[str, ...] = ()
    requires_env: tuple[str, ...] = ()
    requires_toolsets: tuple[str, ...] = ()
    platforms: tuple[str, ...] = ()
    priority: int = 50
    summary: str = ""
    body_chars: int = 0

    @classmethod
    def from_skill(cls, skill: Any) -> "RouterSkill":
        """Build a router view from a loaded skill object or a frontmatter mapping.

        Args:
            skill: Object with ``name`` / ``description`` / ``category`` /
                ``body`` / ``metadata``, or a plain mapping.

        Returns:
            The router view, with keywords derived when none are declared.
        """
        if isinstance(skill, Mapping):
            name = str(skill.get("name") or "")
            description = str(skill.get("description") or "")
            category = str(skill.get("category") or "other")
            meta: Mapping[str, Any] = skill
            body = str(skill.get("body") or "")
        else:
            name = str(getattr(skill, "name", "") or "")
            description = str(getattr(skill, "description", "") or "")
            category = str(getattr(skill, "category", "other") or "other")
            meta = getattr(skill, "metadata", {}) or {}
            body = str(getattr(skill, "body", "") or "")

        def listing(key: str) -> tuple[str, ...]:
            raw = meta.get(key)
            if raw is None:
                return ()
            if isinstance(raw, str):
                return tuple(part.strip() for part in re.split(r"[,\n]", raw) if part.strip())
            if isinstance(raw, Iterable):
                return tuple(str(item).strip() for item in raw if str(item).strip())
            return ()

        declared = listing("keywords")
        name_words = tuple(part for part in re.split(r"[-_ ]+", name.casefold()) if len(part) >= 3)
        strong = tuple(dict.fromkeys(name_words + declared))
        weak = tuple(word for word in _derive_keywords(name, description) if word not in strong)
        keywords = tuple(dict.fromkeys(strong + weak))

        try:
            priority = int(meta.get("priority", 50))
        except (TypeError, ValueError):
            priority = 50

        return cls(
            id=name,
            description=description,
            category=category,
            keywords=keywords,
            strong_keywords=strong,
            negative_keywords=listing("negative_keywords"),
            stages=listing("stages"),
            asset_classes=listing("asset_classes"),
            co_activate=listing("co_activate"),
            signal_sources=listing("signal_sources"),
            requires_env=listing("requires_env"),
            requires_toolsets=listing("requires_toolsets"),
            platforms=listing("platforms"),
            priority=priority,
            summary=str(meta.get("summary") or _first_sentence(description)),
            body_chars=len(body),
        )


@dataclass(frozen=True)
class CatalogEntry:
    """One scored skill in the rendered catalog.

    Attributes:
        skill: The router view that scored.
        score: Numeric score; ``None`` when the skill was dropped.
        reasons: Short codes (``kw:backtest``, ``stage:decide``) explaining the
            score, or the single reason it was dropped.
        active: False for dropped skills.
        body_shed: True when the body was dropped to fit the budget but the skill
            and its tools stay reachable.
    """

    skill: RouterSkill
    score: Optional[int]
    reasons: tuple[str, ...]
    active: bool = True
    body_shed: bool = False


def _prefix_keys(tokens: Iterable[str], width: int = 6) -> frozenset[str]:
    """Return fixed-width prefixes of tokens long enough to afford one.

    This is the cheapest way to let ``attribute`` match an ``attribution``
    keyword without a real stemmer: both reduce to ``attrib``. Tokens shorter
    than the width are compared whole, so nothing is lost for short words.

    Args:
        tokens: Folded message tokens.
        width: Prefix width.

    Returns:
        The prefix set, plus the original tokens for exact matching.
    """
    keys: set[str] = set(tokens)
    for token in tokens:
        if len(token) >= width:
            keys.add(token[:width])
    return frozenset(keys)


def _derive_keywords(name: str, description: str) -> tuple[str, ...]:
    """Derive routing keywords from a skill name and description."""
    words: list[str] = []
    for part in re.split(r"[-_ ]+", name.casefold()):
        if len(part) >= 3 and part not in _STOPWORDS and part not in words:
            words.append(part)
    for word in _WORD_RE.findall(description.casefold()):
        if len(word) >= 4 and word not in _STOPWORDS and word not in words:
            words.append(word)
        if len(words) >= _MAX_DERIVED_KEYWORDS:
            break
    return tuple(words[:_MAX_DERIVED_KEYWORDS])


def _first_sentence(text: str, limit: int = 160) -> str:
    """Return a short summary: first sentence, truncated on a word boundary."""
    cleaned = " ".join(text.split())
    if not cleaned:
        return ""
    head = re.split(r"(?<=[.!?])\s", cleaned, maxsplit=1)[0]
    if len(head) <= limit:
        return head
    return head[:limit].rsplit(" ", 1)[0] + "…"


def name_tokens(skill_id: str) -> frozenset[str]:
    """Return the distinctive tokens of a skill id.

    Name tokens are treated as always-relevant: a skill called ``perp-funding-basis``
    should answer to "funding" even though a dozen other skills mention it.

    Args:
        skill_id: Skill identifier, e.g. ``options-strategy``.

    Returns:
        Lower-cased tokens of length ≥ 3.
    """
    return frozenset(part for part in re.split(r"[-_ ]+", skill_id.casefold()) if len(part) >= 3)


def generic_keywords(skills: Sequence[RouterSkill], *, max_ratio: float = 0.2) -> frozenset[str]:
    """Return keywords so common across the corpus that they carry no signal.

    A word that appears in more than ``max_ratio`` of skills (``analysis``,
    ``strategy``, ``data``…) matches almost any question and drowns the ranking.
    This is a document-frequency filter computed from the corpus in hand, so it
    stays deterministic for a given set of skills.

    Args:
        skills: The corpus being routed over.
        max_ratio: Fraction of skills above which a keyword is considered
            generic, once it appears in at least three skills.

    Returns:
        Keywords to ignore unless they are part of the skill's own name.
    """
    if not skills:
        return frozenset()
    counts: dict[str, int] = {}
    for skill in skills:
        for keyword in set(skill.keywords):
            counts[keyword] = counts.get(keyword, 0) + 1
    # A keyword needs to appear in at least three skills before it can be
    # considered generic; tiny corpora (tests, a two-skill pack) keep every word.
    limit = max(3.0, len(skills) * max_ratio)
    return frozenset(keyword for keyword, count in counts.items() if count >= limit)


def score_skill(
    skill: RouterSkill,
    ctx: TurnContext,
    *,
    generic: frozenset[str] = frozenset(),
    words: Optional[frozenset[str]] = None,
) -> tuple[Optional[int], tuple[str, ...]]:
    """Score one skill against a turn.

    Args:
        skill: Router view of the skill.
        ctx: Turn context.
        generic: Keywords to ignore unless they are part of the skill's own name
            (see :func:`generic_keywords`).
        words: Precomputed :func:`_prefix_keys` of ``ctx.words()``, supplied by
            :func:`build_catalog` so the set is built once per turn rather than
            once per skill.

    Returns:
        ``(score, reasons)``, or ``(None, (drop_reason,))`` when the skill must
        not be shown at all.
    """
    if words is None:
        words = _prefix_keys(ctx.words())
    message = " " + ctx.message.casefold() + " "

    for negative in skill.negative_keywords:
        if negative.casefold() in message:
            return None, (f"drop:negative:{negative}",)

    if skill.requires_env:
        missing = [name for name in skill.requires_env if name not in ctx.env]
        if missing:
            return None, (f"drop:env:{missing[0]}",)

    if skill.requires_toolsets:
        absent = [name for name in skill.requires_toolsets if name not in ctx.toolsets]
        if absent:
            return None, (f"drop:toolset:{absent[0]}",)

    if skill.platforms and ctx.platform and ctx.platform not in skill.platforms:
        return None, (f"drop:platform:{ctx.platform}",)

    score = max(0, 100 - skill.priority)
    reasons: list[str] = []

    own_tokens = name_tokens(skill.id)
    strong = frozenset(key.casefold() for key in (skill.strong_keywords or skill.keywords))
    strong_hits: list[str] = []
    weak_hits: list[str] = []
    for keyword in skill.keywords:
        key = keyword.casefold()
        if not key:
            continue
        if key in generic and key not in own_tokens:
            continue
        folded = stem(key)
        matched = (" " in key and key in message) or (folded in words) or (
            len(folded) >= 6 and folded[:6] in words
        )
        if not matched:
            continue
        (strong_hits if key in strong else weak_hits).append(key)
    if strong_hits or weak_hits:
        keyword_score = min(
            KEYWORD_SCORE * len(strong_hits) + WEAK_KEYWORD_SCORE * len(weak_hits),
            KEYWORD_SCORE_CAP,
        )
        score += keyword_score
        for hit in (strong_hits + weak_hits)[:3]:
            reasons.append(("kw:" if hit in strong_hits else "kw~:") + hit)

    if ctx.stage and ctx.stage in skill.stages:
        score += STAGE_SCORE
        reasons.append(f"stage:{ctx.stage}")

    if ctx.asset_class and ctx.asset_class in skill.asset_classes:
        score += ASSET_SCORE
        reasons.append(f"asset:{ctx.asset_class}")

    if ctx.signal_source and ctx.signal_source in skill.signal_sources:
        score += SIGNAL_SCORE
        reasons.append(f"signal:{ctx.signal_source}")

    return score, tuple(reasons)


def _apply_coactivation(
    scored: dict[str, tuple[Optional[int], tuple[str, ...]]],
    skills: Mapping[str, RouterSkill],
) -> None:
    """Add +10 to skills named in the ``co_activate`` list of an already-hit skill.

    Args:
        scored: Mutable scoring table keyed by skill id.
        skills: All skills by id.

    Returns:
        None. ``scored`` is updated in place.
    """
    winners = [sid for sid, (score, reasons) in scored.items() if score is not None and reasons]
    for sid in winners:
        for partner in skills[sid].co_activate:
            current = scored.get(partner)
            if current is None or current[0] is None:
                continue
            score, reasons = current
            scored[partner] = (score + CO_ACTIVATE_SCORE, reasons + (f"co:{sid}",))


def build_catalog(
    skills: Sequence[RouterSkill],
    ctx: TurnContext,
    *,
    budget_chars: int = SKILL_BODY_BUDGET_CHARS,
    include_dropped: bool = True,
) -> list[CatalogEntry]:
    """Score every skill and return the catalog, best first.

    Ordering is deterministic: score descending, then priority descending, then
    id ascending. Bodies are admitted in that order until ``budget_chars`` is
    reached; later skills keep their slot but lose the body (``body_shed``).

    Args:
        skills: Skills to route.
        ctx: Turn context.
        budget_chars: Concatenated body budget.
        include_dropped: Keep dropped skills in the returned list (after the
            active ones) so callers can explain absence.

    Returns:
        Catalog entries, active ones first.
    """
    by_id = {skill.id: skill for skill in skills}
    generic = generic_keywords(skills)
    words = _prefix_keys(ctx.words())
    scored: dict[str, tuple[Optional[int], tuple[str, ...]]] = {
        skill.id: score_skill(skill, ctx, generic=generic, words=words) for skill in skills
    }
    _apply_coactivation(scored, by_id)

    active = [(sid, s, r) for sid, (s, r) in scored.items() if s is not None]
    # Equal scores are broken by how many terms matched (more specific wins),
    # then by declared priority, then by id for a deterministic order.
    active.sort(
        key=lambda row: (
            -row[1],
            -sum(1 for reason in row[2] if reason.startswith("kw") or reason.startswith("co:")),
            -by_id[row[0]].priority,
            row[0],
        )
    )

    entries: list[CatalogEntry] = []
    used = 0
    for sid, score, reasons in active:
        skill = by_id[sid]
        shed = False
        if skill.body_chars and used + skill.body_chars > budget_chars:
            shed = True
        else:
            used += skill.body_chars
        entries.append(CatalogEntry(skill=skill, score=score, reasons=reasons, active=True, body_shed=shed))

    if include_dropped:
        dropped = sorted(
            ((sid, r) for sid, (s, r) in scored.items() if s is None),
            key=lambda row: row[0],
        )
        for sid, reasons in dropped:
            entries.append(CatalogEntry(skill=by_id[sid], score=None, reasons=reasons, active=False))

    return entries


def render_catalog(entries: Sequence[CatalogEntry], *, limit: int = 25) -> str:
    """Render the catalog block for the system prompt.

    Args:
        entries: Output of :func:`build_catalog`.
        limit: Maximum active entries to render (dropped ones are never shown to
            the model).

    Returns:
        A compact, line-per-skill block with inline reasons.
    """
    lines: list[str] = []
    for entry in entries:
        if not entry.active:
            continue
        if len(lines) >= limit:
            break
        flags = []
        if entry.body_shed:
            flags.append("body shed")
        suffix = f" [{', '.join(entry.reasons)}]" if entry.reasons else ""
        if flags:
            suffix += f" ({', '.join(flags)})"
        summary = entry.skill.summary or entry.skill.description
        lines.append(f"- {entry.skill.id} ({entry.skill.category}): {summary}{suffix}")
    if not lines:
        return "(no skill matched this turn; general tools only)"
    return "\n".join(lines)
