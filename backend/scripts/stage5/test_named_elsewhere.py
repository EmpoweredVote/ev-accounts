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
    return ne.hits(ne.plain(text), W, by, ne.pattern(list(by)), near)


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


if __name__ == '__main__':
    unittest.main()
