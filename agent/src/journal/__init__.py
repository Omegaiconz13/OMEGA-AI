"""Trade journal: stored executions, daily entries and derived analytics.

The in-app journal is one ledger shared by the web Journal page and the
agent: the page edits it over ``/journal/*`` API routes, and the
``trade_journal_store`` agent tool reads the same store, so anything the user
records — a manual fill, an imported statement CSV, a daily note — is
available to research and reflection without re-uploading files.
"""

from src.journal.analysis import journal_summary
from src.journal.store import JournalStore

__all__ = ["JournalStore", "journal_summary"]
