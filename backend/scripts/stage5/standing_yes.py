"""Old name, kept until every card says auto_yes.py: `standing_yes.py write|approve <batch dir>` runs today's two
standing-yes conditions (recipe checks + desk check; write and read-back) with the same messages and exit codes.
Their code, and the check sets that replace them, are in auto_yes.py (stance-skills project 2, Task 2).
🔴 A standing yes exists only when the runner's own chat message to the desk says so; exit 0 here grants nothing."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from auto_yes import approve_ok, standing_main, write_ok  # noqa: F401  (old importers)

if __name__ == '__main__': standing_main()
