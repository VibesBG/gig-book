"""Makes tests/fixtures/songs.pdf: a made-up songbook laid out like a real one (cover, two songs a page, a break page,
Cyrillic, a capo line, and a plain page with chords over the words). Run: py -I tests/make_fixture.py"""
import pymupdf, os
F = r'C:\Windows\Fonts\arial.ttf'; FB = r'C:\Windows\Fonts\arialbd.ttf'
doc = pymupdf.open()
def page(w=1190, h=842): return doc.new_page(width=w, height=h)
def put(p, x, y, t, size, bold=False):
    p.insert_text((x, y), t, fontsize=size, fontname='B' if bold else 'R', fontfile=FB if bold else F)
p = page(); put(p, 300, 200, 'Songs List', 80, True); put(p, 450, 300, 'The Duo', 24); put(p, 450, 700, 'Club 01.01.27', 20, True)
p = page()
y = 60; put(p, 48, y, 'Paper Moon Road', 30, True); y += 40; put(p, 48, y, 'The Lanterns', 20)
for t, s in [('[Verse 1]Dm7 Am7 Gm7 Am7 /x4/', 16), ('Walking down the paper road', 16), ('Counting every street light', 16),
             ('[Chorus]F C (x2) Riff ( A C D )', 16), ('Oh paper moon', 16), ('Shine on me tonight', 16), ('[Chorus]F C (x2)', 16)]:
    y += 26; put(p, 48, y, t, s, t.startswith('['))
y = 60; put(p, 631, y, 'Малка лодка', 42, True); y += 45; put(p, 631, y, 'Сините птици', 27); put(p, 900, y, 'Capo 2nd fret', 20)
for t, s in [('[Verse 1] Bm A Em |x2|', 16), ('Плува малка лодка', 20), ('по тихата вода', 20), ('[Припев] G D Em', 16), ('Лодката е моя', 20)]:
    y += 28; put(p, 631, y, t, s, t.startswith('['))
p = page(); put(p, 300, 250, 'Break', 80, True); put(p, 450, 330, '15 minutes', 24); put(p, 450, 700, 'Club 01.01.27', 20, True)
p = page()
y = 60; put(p, 48, y, 'Slow Train', 30, True); y += 40; put(p, 48, y, 'Iron Wheels', 20)
for t in ['[Verse 1]Am/F Am/C Am G /x2/', 'The train is slow tonight', '[Chorus]C G Am F', 'Ride on, ride on']:
    y += 26; put(p, 48, y, t, 16, t.startswith('['))
y = 60; put(p, 631, y, 'Words Only', 30, True); y += 40; put(p, 631, y, 'Nobody', 20)
for t in ['[Verse 1]', 'Just the words here', 'and nothing more', '[Chorus]', 'La la la']:
    y += 26; put(p, 631, y, t, 16, t.startswith('['))
# a plain page, one column: chords over the words (like a chords website printout)
p = page(595, 842); y = 60; put(p, 50, y, 'Sunday Song', 26, True); y += 30; put(p, 50, y, 'Plain Printers', 16)
for t, x in [('[Verse]', 50), ('G', 50), ('D', 330), ('I wake up on a Sunday', 50), ('Em', 50), ('C', 360), ('and nothing has to happen', 50), ('[Chorus]', 50), ('C', 50), ('G', 380), ('Sunday, stay a while', 50)]:
    same = t in ('D', 'C', 'G') and x > 100
    if not same: y += 18
    put(p, x, y, t, 12)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'songs.pdf'); doc.save(out); print('wrote', out)
