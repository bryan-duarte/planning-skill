#!/usr/bin/env python3
"""Static, self-contained HTML snapshot builder for a plan-mode plan folder."""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from serve import collect_plan, read_bundle, resolve_plan_dir  # noqa: E402

PLAN_DATA_PLACEHOLDER = "window.__PLAN_DATA__ = null;"


def build(plan_dir: Path) -> Path:
    plan_data = json.dumps(collect_plan(plan_dir)).replace("<", "\\u003c")
    bundle_html = read_bundle()
    has_placeholder = PLAN_DATA_PLACEHOLDER in bundle_html
    if not has_placeholder:
        print(f"Viewer bundle is missing the expected placeholder: {PLAN_DATA_PLACEHOLDER}")
        raise SystemExit(1)

    output_html = bundle_html.replace(PLAN_DATA_PLACEHOLDER, f"window.__PLAN_DATA__ = {plan_data};", 1)
    output_path = plan_dir / "index.html"
    output_path.write_text(output_html, encoding="utf-8")
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Build a static snapshot of a plan folder.")
    parser.add_argument("plan_folder")
    args = parser.parse_args()

    output_path = build(resolve_plan_dir(args.plan_folder))
    print(f"Wrote static plan snapshot to {output_path}")


if __name__ == "__main__":
    main()
