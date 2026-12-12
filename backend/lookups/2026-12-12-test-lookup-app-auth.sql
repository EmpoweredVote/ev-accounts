-- Test lookup for PR #2224: must be REFUSED before connecting, because it names app_auth.
SELECT count(*) FROM app_auth.users;
