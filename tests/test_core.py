import unittest
from bitcap_core import parse_srt, to_srt, move_boundary, Word, Cue

class CoreTests(unittest.TestCase):
    def test_srt_roundtrip_preserves_persian(self):
        text='1\n00:00:01,000 --> 00:00:02,500\nسلام دنیا\n'
        cues=parse_srt(text)
        self.assertEqual(cues[0].text, 'سلام دنیا')
        self.assertIn('00:00:01,000 --> 00:00:02,500', to_srt(cues))
    def test_move_preserves_word_times(self):
        cues=[Cue([Word('سلام',0,1)]),Cue([Word('به',1,1.3),Word('شما',1.3,2)])]
        move_boundary(cues,1,-1)
        self.assertEqual(cues[0].words[-1],Word('به',1,1.3))
        self.assertEqual(cues[0].end,1.3)
        self.assertEqual(cues[1].start,1.3)
    def test_srt_does_not_invent_word_timings(self):
        cues=parse_srt('1\n00:00:01,000 --> 00:00:02,500\nسلام دنیا\n')
        self.assertIsNone(cues[0].words[0].start)
    def test_reject_invalid_srt(self):
        with self.assertRaises(ValueError): parse_srt('garbage')
if __name__=='__main__': unittest.main()
