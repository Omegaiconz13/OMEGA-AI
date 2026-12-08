from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from src.pixel_agents.office import OfficeManager, default_office_path, office_action


def _build_parser() -> argparse.ArgumentParser:
    storage_parent = argparse.ArgumentParser(add_help=False)
    storage_parent.add_argument(
        "--storage", type=str, default=argparse.SUPPRESS, help="Path to the SQLite office database"
    )

    parser = argparse.ArgumentParser(description="Pixel Agents office manager", parents=[storage_parent])
    subparsers = parser.add_subparsers(dest="command")

    init_cmd = subparsers.add_parser("init", help="Initialize office state", parents=[storage_parent])
    init_cmd.set_defaults(action="init")

    add_agent_cmd = subparsers.add_parser("agent", help="Add an agent to the office", parents=[storage_parent])
    add_agent_cmd.add_argument("--id", required=True)
    add_agent_cmd.add_argument("--name", required=True)
    add_agent_cmd.add_argument("--role", required=True)
    add_agent_cmd.add_argument("--specialties", nargs="*", default=[])
    add_agent_cmd.add_argument("--office", default="trading-floor")
    add_agent_cmd.set_defaults(action="agent")

    task_cmd = subparsers.add_parser("task", help="Create a task for the office", parents=[storage_parent])
    task_cmd.add_argument("--id", required=True)
    task_cmd.add_argument("--title", required=True)
    task_cmd.add_argument("--description", required=True)
    task_cmd.add_argument("--workstream", default="research")
    task_cmd.add_argument("--priority", default="normal")
    task_cmd.add_argument("--owner", default="ops")
    task_cmd.set_defaults(action="task")

    assign_cmd = subparsers.add_parser("assign", help="Assign a task to an agent", parents=[storage_parent])
    assign_cmd.add_argument("--task-id", required=True)
    assign_cmd.add_argument("--agent-id", default=None)
    assign_cmd.set_defaults(action="assign")

    complete_cmd = subparsers.add_parser("complete", help="Complete a task", parents=[storage_parent])
    complete_cmd.add_argument("--task-id", required=True)
    complete_cmd.add_argument("--result", required=True)
    complete_cmd.set_defaults(action="complete")

    rank_cmd = subparsers.add_parser("rank", help="Change an organizational rank", parents=[storage_parent])
    rank_cmd.add_argument("--agent-id", required=True)
    rank_cmd.add_argument("--rank", required=True, choices=["Operator", "Senior", "Lead"])
    rank_cmd.set_defaults(action="rank")

    list_cmd = subparsers.add_parser("list", help="List tasks and agents", parents=[storage_parent])
    list_cmd.set_defaults(action="list")

    dashboard_cmd = subparsers.add_parser("dashboard", help="Show the office dashboard", parents=[storage_parent])
    dashboard_cmd.set_defaults(action="dashboard")

    return parser


def main(argv=None) -> None:
    parser = _build_parser()
    args = parser.parse_args(argv)
    try:
        return _run(parser, args)
    except ValueError as exc:
        parser.error(str(exc))


def _arguments(args) -> dict[str, object]:
    """Map one parsed subcommand onto the shared office action vocabulary."""
    if args.action == "assign":
        return {"task_id": args.task_id, "agent_id": args.agent_id}
    if args.action == "complete":
        return {"task_id": args.task_id, "result": args.result}
    if args.action == "rank":
        return {"agent_id": args.agent_id, "rank": args.rank}
    return {}


def _cli_view(args, dashboard: dict[str, Any]) -> Any:
    """Reshape one dashboard snapshot into the CLI's per-command JSON.

    The shared dispatcher answers every surface with a snapshot. A terminal
    user asked for one entity, so the CLI projects it back out here rather than
    growing its own state rules.
    """
    if args.action in {"assign", "complete"}:
        return {"task": next(t for t in dashboard["tasks"] if t["id"] == args.task_id)}
    if args.action == "rank":
        return next(a for a in dashboard["agents"] if a["id"] == args.agent_id)
    if args.action == "list":
        return {"agents": dashboard["agents"], "tasks": dashboard["tasks"]}
    return dashboard


def _run(parser, args):
    storage = Path(args.storage) if hasattr(args, "storage") else default_office_path()
    if args.command is None:
        parser.print_help()
        return

    # Constructing the manager creates the schema, so `init` only reports it.
    manager = OfficeManager(storage)

    if args.action == "init":
        print(f"Initialized Pixel office at {storage}")
        return

    # Agent and task creation take fields the action vocabulary does not model
    # (specialities, office, owner). Every state transition goes through the
    # same dispatcher the Web route and the agent tool use, so the CLI cannot
    # grow a second set of rules for assigning or completing.
    if args.action == "agent":
        agent = manager.add_agent(
            agent_id=args.id,
            name=args.name,
            role=args.role,
            specialties=args.specialties,
            office=args.office,
        )
        print(json.dumps({"agent": agent.to_dict()}, indent=2, ensure_ascii=False))
        return

    if args.action == "task":
        task = manager.create_task(
            task_id=args.id,
            title=args.title,
            description=args.description,
            workstream=args.workstream,
            priority=args.priority,
            owner=args.owner,
        )
        print(json.dumps({"task": task.to_dict()}, indent=2, ensure_ascii=False))
        return

    snapshot = office_action(manager, args.action, _arguments(args))
    print(json.dumps(_cli_view(args, snapshot), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
