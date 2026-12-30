"""The one door to the bill sessions (scripts/legiscan/sessions.py), for the Stage 5 tools: `import _door`, then
_door.files(ds, 'XX', '*', '*', 'bill', '*.json') in the place of glob(<ds>/XX-*/...), or _door.session('XX-123', ds).
A session that is not on this computer comes back from our storage first, or the tool stops. Never LegiScan."""
import os, sys

d = os.path.dirname(os.path.abspath(__file__))
while not os.path.exists(os.path.join(d, 'legiscan', 'sessions.py')) and not os.path.exists(os.path.join(d, 'backend', 'scripts', 'legiscan', 'sessions.py')):   # a copy of this folder works too
    if os.path.dirname(d) == d: sys.exit('scripts/legiscan/sessions.py not found above ' + os.path.abspath(__file__))
    d = os.path.dirname(d)
sys.path.append(os.path.join(d, 'legiscan') if os.path.exists(os.path.join(d, 'legiscan', 'sessions.py')) else os.path.join(d, 'backend', 'scripts', 'legiscan'))
from sessions import MADE_UP, Missing, files, held, homes, listed, on_hand, root, session, session_of_call  # noqa: E402,F401
