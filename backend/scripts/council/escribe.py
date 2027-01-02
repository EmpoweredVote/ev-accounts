"""eSCRIBE: one question gives every meeting with its files."""
import urllib.parse
from datetime import date

import ask as A
import minutes
from records import Answer

KINDS = ('PostMinutes', 'minutes'), ('Minutes', 'minutes'), ('PostAgenda', 'agenda'), ('Agenda', 'agenda'), ('Merged', 'agenda'), ('AgendaCover', 'agenda')   # the first that is there


def meetings(root, r):
    out = []
    for m in r['d']:
        files = {x['Type']: x['Url'] for x in m['MeetingDocumentLink'] or [] if x['Format'] == '.pdf'}
        k, kind = next((p for p in KINDS if p[0] in files), ('', 'nothing'))
        out.append([m['StartDate'][:10].replace('/', '-'), ' '.join(dict.fromkeys(x for x in (m['MeetingName'], m['MeetingType']) if x)), kind, urllib.parse.urljoin(root, files[k]) if k else ''])
    return out


def search(system, q, ask):
    root = system['base'].rstrip('/') + '/'; today = str(date.today())
    L = ask.json(root + 'MeetingsCalendarView.aspx/GetCalendarMeetings', A.SEARCH, dict, {'calendarStartDate': '1990-01-01', 'calendarEndDate': today}, lambda r: meetings(root, r))
    docs = [minutes.Doc(*x, pdf=True) for x in L if x[0] <= today and not x[1].lower().startswith(('cancel', 'postponed'))]
    days = [d.day for d in docs if q.boards or minutes.governs(d.body)]; out = Answer(first=min(days, default=''), last=max(days, default='')); start, end = minutes.period(q, out)
    return minutes.read([d for d in docs if start <= d.day <= end], q, ask, out, {d.body for d in docs})
