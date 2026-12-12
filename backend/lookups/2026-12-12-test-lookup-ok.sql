-- Test lookup for PR #2224: who the workflow connects as, a small count, and a result over the 200-row cap.
SELECT current_user AS login, current_setting('transaction_read_only') AS read_only, current_setting('statement_timeout') AS timeout;
SELECT count(*) AS chambers FROM essentials.chambers;
SELECT id FROM essentials.governments ORDER BY id;
