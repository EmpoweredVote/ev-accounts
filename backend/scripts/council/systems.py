"""The record systems councils use: may our tools open it, and which reader. Each site's robots file was read on 2027-01-01, and the
fetcher reads it again before every visit: this table only saves a visit that would be refused."""
NAMED = 'its robots file bars Claude by name'
ALL = 'its robots file bars every tool'


def _(open_, why='', reader=None): return {'open': open_, 'why': why, 'reader': reader}


SYSTEMS = {
    'legistar': _(True, reader='legistar'),
    'civicplus-agendacenter': _(True), 'onbase': _(True), 'escribe': _(True), 'boarddocs': _(True),
    'iqm2': _(True), 'utah-pmn': _(True), 'laserfiche': _(True), 'swagit': _(True), 'onboard': _(True), 'own-fortwayne': _(True),
    'civicclerk': _(False, NAMED), 'municode-meetings': _(False, NAMED), 'boardbook': _(False, NAMED),
    'granicus': _(False, ALL), 'primegov': _(False, ALL), 'civicweb': _(False, ALL), 'diligent': _(False, ALL), 'destiny': _(False, ALL),
    'own-dc': _(False, ALL), 'own-losangeles': _(False, ALL), 'simbli': _(False, 'it answers our tools with a check for robots'),
}
