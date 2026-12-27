# Reading a topic's voted bills in clean sessions

For Stage 5 step 3b, when many bills need a rung from their text. First run: education-library-books, 2026-12-22 (205 bills).
A **clean session** is the `claude -p` command in [ladder-wording-test.md](ladder-wording-test.md). A subagent is not clean.

1. **Sort titles with clean readers, not keywords.** If a keyword filter shortens the list, run it on the topic's known laws first. If it
   drops one, do not use it. (A hand-written filter dropped six known laws.)
   🔴 **Titles alone miss bills too, for keywords and for readers.** Every bill with a counting vote (a contested floor vote) goes to
   the text pass, whatever the title sort said; the title sort only decides which sponsor-only bills join it. (homelessness-response,
   2026-12-27: Arizona HB 2782, "homeless shelter fund; performance audit", makes shelters drug-free, and HCM 2011, "Homelessness;
   urging congress; HUD", asks to end Housing First. A clean reader of titles passed over both, and a keyword list missed California
   AB 20.) Print how many contested bills have no stored text: they are unread, not "about something else".
   🔴 **When the question or the rungs change, sort the whole saved bill list again, from the text.** "No rung" was an answer to
   the old rungs. Record what each bill DOES in plain codes, not only which rung it fits, so a new draft can be counted by script
   without new readers. (Same topic: its bills on sobriety, drug-free sites and Housing First had been found, then read as "no rung" or
   as plain shelter support, so the votes about conditions looked almost absent. The new sort found several hundred people.)
   **Congress: list every bill first, never the most-signed ones.** Gun-policy read only the voted bills and the 40 with
   the most signers, and missed 154 bills with a rung (DE-135). Take the BILLSTATUS and BILLS bulk files from govinfo.gov, fresh on the day. Scan titles, summaries
   and subjects, then scan the full texts as a second check: that check found 154 bills the title scan had missed, before any sorting. Include
   H.Res. and S.Res. Refresh the signers of bills already in the table too. Worked scripts: `research/s3-prep-gun-policy/stage5/recode-s77/tools/`.
   Give the readers the topic's scope line with the rulings. Left out there, both readers put a gun-tax bill on a rung.
2. **Match the bill, not the number.** Use state, session, special session, chamber and number, then compare the title. (Texas SB 13 of
   2023 also exists in a special session, as a leave bill.)
3. **Read the version they voted on.** Get every text with `bill-text -- get` ([SOURCE-STORE.md](../SOURCE-STORE.md) "Bill texts"), never your own fetch. List each version's date beside each floor vote and fetch the one voted on, for every bill with a
   floor vote. For a sponsor, read the text as introduced: that is what they signed. If a text was already read, compare it word by word and read again only what changed. (3 of 30 bills changed their rung.)
   Not sure which text was voted on? Read the bill's history in the Open States extract
   (`research/legiscan-cache/openstates/extracts/<month>/<xx>/billaction.tsv`; not on this computer? From `backend/`: `python3 scripts/legiscan/cache_copies.py restore extracts-<YYYY-MM>-<st>`): it lists adopted amendments with dates. No adopted
   amendment before the vote means the filed text is the voted text. One adopted amendment means the vote waits for it, even
   when the filed text seems to match a rung. (Tennessee, 2022: of its contested bills only SB 2407 passed as filed.)
4. **Show the changes before anyone reads.** Run `pdf-change-marks.ts` on PDFs and `html_marked` (`bill_readers.py`) on web pages.
   A text with no marks is "not known", never "no change". Open its original before the bill places anyone.
5. **Test every known law before it becomes a hidden check**, with the single-subject test too. A wrong key makes a good reader look bad.
   Never change a key or a score after a run: record the fault.
6. **Hidden checks to include:** known laws; one invented bill for each rung the known laws miss; one that is off the question; one whose ban stands
   only in deleted words.
7. **Write the bars, the token estimate and the stop before the first reader runs.** Take the estimate from the packet size: about 2.7 characters a token for
   Opus and 2.3 for Sonnet, measured on this run. The runner checks the stop before each packet.
8. **Packets:** about 120,000 characters or less. End each with the list of ids to answer, and keep real-looking ids out of the
   example. Have the runner refuse a prompt whose example holds an id that is not in the packet, and count
   the answered ids for each packet before scoring. (Three packets came back as the empty form, two of them after this was written down.)
9. **Two readers, then a judge for splits,** with both views in both orders and the full marked text. The same answer twice settles it. If not, the
   head decides and logs why.
   If the readers miss the bar on the same rung, do not lower it: send every rung of the run to the judge as well, and
   count a rung only when both orders give it. (Wave 5: 5 of 6 agreed, bar 90%. The judge confirmed all.)
10. **Same words, same answer.** Compare bills with matching operative sentences, also where both readers agreed. (Three Arizona bills share one
   sentence, and the readers agreed on only one of them.)
11. **Before the bill table is used:** near-unanimous votes, committee-only votes, and votes to accept an "ought not to pass"
    report (a Yes there is against the bill).
