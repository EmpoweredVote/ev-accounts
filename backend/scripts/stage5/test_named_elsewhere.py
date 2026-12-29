"""Run: python3 -m unittest test_named_elsewhere (in backend/scripts/stage5)."""
import json, os, re, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import named_elsewhere as ne

W = re.compile('homeless', re.I)


def look(text, names, near=4500):
    by = {}
    for i, n in enumerate(names):
        by.setdefault(ne.ends(n), []).append(str(i))
    return ne.hits(ne.plain(text), W, by, near)


class NamedElsewhere(unittest.TestCase):
    def test_middle_initial_in_our_list_not_on_the_page(self):
        self.assertIn('0', look('x ' * 300 + 'Name: Michael Sugar City: Oregon City. homeless people need help', ['Michael W. Sugar']))

    def test_middle_name_on_the_page_not_in_our_list(self):
        self.assertIn('0', look('x ' * 300 + 'Mary Sattler Peltola on homeless veterans', ['Mary Peltola']))

    def test_answer_far_below_the_name(self):
        text = 'x ' * 300 + 'Ann Lee ' + 'y ' * 1500 + 'homeless'
        self.assertIn('0', look(text, ['Ann Lee']))
        self.assertEqual({}, look(text, ['Ann Lee'], near=700))

    def test_name_at_the_top_counts_for_the_whole_page(self):
        self.assertIn('0', look('Ann Lee questionnaire ' + 'y ' * 9000 + 'homeless', ['Ann Lee'], near=700))
        self.assertEqual({}, look('x ' * 300 + 'Ann Lee ' + 'y ' * 9000 + 'homeless', ['Ann Lee']))

    def test_another_first_name_is_not_a_hit(self):
        self.assertEqual({}, look('Dorian Munoz homeless', ['Myrna Munoz']))

    def test_accents_do_not_shift_the_passage(self):
        got = look('é' * 50 + ' José Núñez said ' + 'homeless help', ['Jose Nunez'])
        self.assertIn('homeless help', got['0'][0][1])

    def test_a_name_split_by_a_tag_or_with_marks_is_still_found(self):
        self.assertIn('0', look('x ' * 300 + "N'Kiyla Example-Lee on homeless veterans", ["N'Kiyla Example-Lee"]))
        self.assertIn('1', look('x ' * 300 + 'Ann Lee and Bo Ray on homeless veterans', ['Cy Lee', 'Bo Ray']))

    def test_command_leaves_out_tied_pages_and_refuses_an_empty_folder(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(d + '/r/t/pages')
            for n in ('a', 'b'):
                with open(f'{d}/r/t/pages/{n}.txt', 'w') as f: f.write('Ann Lee: homeless ' + n)
            with open(d + '/p.tsv', 'w') as f: f.write('politician_id\tfull_name\n1\tAnn B. Lee\n')
            with open(d + '/tied.tsv', 'w') as f: f.write('politician_id\taddress\tfile\n1\thttps://x\tt/pages/a.txt\n')
            run = lambda r: subprocess.run([sys.executable, HERE + '/named_elsewhere.py', '--words', 'homeless', '--people', d + '/p.tsv',
                                            '--tied', d + '/tied.tsv', '--research', r, '--out', d + '/o.json'], capture_output=True, text=True)
            self.assertEqual(0, run(d + '/r').returncode)
            with open(d + '/o.json') as f: self.assertEqual(['t/pages/b.txt'], [x['file'] for x in json.load(f)])
            os.makedirs(d + '/empty')
            self.assertNotEqual(0, run(d + '/empty').returncode)

    def test_a_nickname_on_a_page_opened_for_the_person(self):
        # library books, 2026-12-28: our list had the full first name, the page the search had opened had the nickname
        text = 'x ' * 300 + 'Answers from Bill Example 1. homeless people. Answers from Thu Nguyen homeless'
        self.assertEqual({}, look(text, ['William A. Example']))
        self.assertIn('Bill Example', ne.surname_hits(ne.plain(text), W, 'William A. Example', 4500)[0][1])
        self.assertEqual([], ne.surname_hits(ne.plain(text), W, 'Ann Exam', 4500))

    def test_command_reads_the_opened_pages_for_the_surname(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(d + '/r/t/pages')
            with open(d + '/r/t/pages/a.txt', 'w') as f: f.write('Answers from Bill Example: homeless')
            with open(d + '/p.tsv', 'w') as f: f.write('politician_id\tfull_name\n1\tWilliam A. Example\n')
            for name, page in (('good', 't/pages/a.txt'), ('gone', 't/pages/none.txt')):
                with open(f'{d}/{name}.tsv', 'w') as f: f.write(f'politician_id\tfile\n1\t{page}\n')
            run = lambda o: subprocess.run([sys.executable, HERE + '/named_elsewhere.py', '--words', 'homeless', '--people', d + '/p.tsv',
                                            '--opened', o, '--research', d + '/r', '--out', d + '/o.json'], capture_output=True, text=True)
            self.assertEqual(0, run(d + '/good.tsv').returncode)
            with open(d + '/o.json') as f: self.assertEqual([('1', True)], [(x['politician_id'], x['surname_only']) for x in json.load(f)])
            self.assertNotEqual(0, run(d + '/gone.tsv').returncode)


if __name__ == '__main__':
    unittest.main()
