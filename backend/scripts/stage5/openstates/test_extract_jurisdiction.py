"""extract.py asks for the id Open States uses, and stops when the dump has no session for it.
Run: python3 -m unittest test_extract_jurisdiction (from this folder)."""
import os, stat, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))


def run(code, jurisdiction_in_dump):
    with tempfile.TemporaryDirectory() as d:
        fake = os.path.join(d, "pg_restore")
        with open(fake, "w") as f:
            f.write("#!/bin/sh\n[ \"$3\" = opencivicdata_legislativesession ] || exit 0\n"
                    "printf 'COPY public.t (id, jurisdiction_id) FROM stdin;\\n1\\t%s\\n\\\\.\\n' '" + jurisdiction_in_dump + "'\n")
        os.chmod(fake, os.stat(fake).st_mode | stat.S_IXUSR)
        src = open(os.path.join(HERE, "extract.py")).read()
        line = next(l for l in src.split("\n") if l.startswith("PR = "))
        copy = os.path.join(d, "extract.py")
        open(copy, "w").write(src.replace(line, f"PR = {fake!r}"))
        return subprocess.run([sys.executable, "-I", copy, os.path.join(d, "2026-11-public.pgdump"), code, d],
                              capture_output=True, text=True)


class Jurisdiction(unittest.TestCase):
    def test_puerto_rico_is_a_territory(self):
        r = run("pr", "ocd-jurisdiction/country:us/territory:pr/government")
        self.assertIn("opencivicdata_legislativesession 1", r.stdout, r.stderr)

    def test_a_state_is_unchanged(self):
        r = run("ut", "ocd-jurisdiction/country:us/state:ut/government")
        self.assertIn("opencivicdata_legislativesession 1", r.stdout, r.stderr)

    def test_no_session_stops(self):
        r = run("ut", "ocd-jurisdiction/country:us/state:zz/government")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("no session in the dump", r.stderr)


if __name__ == "__main__":
    unittest.main()
