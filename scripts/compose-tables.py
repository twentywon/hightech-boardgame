"""Render original seamless table scores. Run with Python, numpy, scipy and ffmpeg."""
from pathlib import Path
import subprocess
import numpy as np
from scipy.signal import butter, sosfilt

OUT = Path(__file__).resolve().parents[1] / 'src/engine/tracks'
SR = 32000
TAU = np.pi * 2

# Tempo, bass notes, close voicings and the upper voice's two-bar answers.
SCORES = {
    'board': (72, [41,40,38,43,40,45,38,43],
              ['57 60 64 67','55 59 62 67','53 57 60 64','55 59 64 69','55 59 62 67','55 60 64 71','53 57 60 64','53 57 60 62'],
              [[76,79,81,76,74,71],[72,69,76,74,67,71],[79,76,74,72,76,83],[81,76,72,69,74,67]]),
    'cards': (84, [38,34,43,33,38,41,40,33],
              ['53 57 60 64','53 57 62 65','53 58 62 69','55 58 61 64','53 57 60 64','52 57 60 67','55 58 62 65','55 58 61 64'],
              [[69,76,77,76,72,69],[70,74,69,70,67,64],[65,69,76,72,69,67],[67,70,74,73,70,69]]),
    'dice': (104, [36,45,38,43,40,33,38,43],
             ['55 59 62 64','55 60 64 71','53 57 60 64','53 59 62 69','55 59 62 67','55 61 64 69','53 57 60 64','53 57 59 64'],
             [[76,79,81,83,79,76],[77,74,72,69,71,74],[76,79,83,85,83,81],[81,77,76,74,71,67]]),
    'puzzle': (78, [38,41,36,43,38,46,41,45],
               ['57 60 64 65','57 60 64 67','55 60 62 64','55 58 62 65','53 57 60 64','53 57 62 65','53 57 60 67','55 62 64 69'],
               [[81,77,76,72,76,79],[79,74,76,77,74,70],[69,76,77,81,82,77],[72,79,77,76,74,69]]),
    'arcade': (124, [36,43,45,41,36,40,41,43],
               ['55 60 64 71','55 59 62 69','57 60 64 67','57 60 64 67','55 60 64 67','55 59 62 67','57 60 64 69','55 59 62 69'],
               [[76,79,84,83,79,74],[76,81,79,76,72,69],[72,76,79,83,79,76],[81,79,76,74,71,74]]),
    'sports': (116, [38,45,40,43,35,45,43,45],
               ['54 57 62 64','57 61 64 71','55 59 62 66','55 59 62 69','54 59 62 69','52 57 61 66','55 59 62 66','57 62 64 69'],
               [[74,78,81,85,83,81],[79,83,78,74,71,74],[78,81,83,81,76,73],[74,78,79,81,76,73]]),
    'east': (66, [38,43,45,38,41,43,33,38],
             ['50 57 62','55 60 62','52 57 64','50 57 65','53 60 65','55 60 67','52 57 60','50 57 62'],
             [[74,77,79,81,79,74],[72,76,79,77,74,69],[77,81,84,81,79,77],[76,72,69,74,67,69]]),
}


def render(style, score):
    tempo, roots, chords, phrases = score
    chords = [list(map(int, chord.split())) for chord in chords]
    beat = 60 / tempo
    rng = np.random.default_rng(tempo)
    meter = 3 if style == 'east' else 4
    bars = 24 if tempo < 85 else 32
    frames = round(SR * bars * meter * beat)
    mix = np.zeros((frames, 2), dtype=np.float32)
    noise = rng.standard_normal(SR * 5)

    def put(at, signal, volume, pan):
        stereo = signal[:, None] * np.sqrt([1 - pan, 1 + pan]) * volume
        start = round(SR * (at * beat + rng.normal(0, .005))) % frames
        n = min(len(stereo), frames - start)
        mix[start:start+n] += stereo[:n]
        mix[:len(stereo)-n] += stereo[n:]

    def note(at, pitch, voice, vol, length=1.5, pan=0):
        seconds = length * beat
        t = np.arange(round((seconds + .32) * SR)) / SR
        freq = 440 * 2 ** ((pitch - 69) / 12)
        ph = TAU * freq * t
        sine, fade = np.sin, lambda k: np.exp(-t * k)
        attack = .009
        if voice == 'keys':
            s = (sine(ph + .77 * sine(2 * ph) * fade(4)) + .29 * sine(ph * 1.0025) +
                 .16 * sine(3.003 * ph) * fade(2)) * fade(1.85)
        elif voice == 'strings':
            attack = .26
            s = (.58 * sine(ph) + .35 * sine(ph * .997) + .4 * sine(ph * 1.003) + .1 * sine(2 * ph)) * fade(.3)
        elif voice == 'flute':
            attack = .10
            bend = ph - 2.0 * (1 - fade(28)) + .35 * sine(TAU * t * 5) * (1 - fade(3))
            breath = sosfilt(butter(2, [950, 3100], btype='band', fs=SR, output='sos'), noise[:len(t)])
            s = (sine(bend) + .18 * sine(2*bend) + .07 * sine(3*bend) + .14 * breath) * (1 - .17 * t) * fade(.25)
        elif voice == 'zither':
            attack = .002
            bend = ph + 1.8 * (1 - fade(30)) + .75 * sine(TAU * t * 4.2) * (1 - fade(2))
            s = sum(np.sin(bend*k*(1+.00009*k*k)) * np.cos(k*.76) * fade(1.45+.41*k) / k**.7 for k in range(1,11))
            s += .145 * noise[:len(t)] * fade(100)
        elif voice == 'bell':
            s = (sine(ph) + .28 * sine(2.01*ph) * fade(1) + .21 * sine(4.03*ph) * fade(6)) * fade(2.25)
        elif voice == 'bass':
            s = (sine(ph) + .42 * sine(2*ph) + .18 * sine(3*ph) * fade(4)) * fade(1.8)
        elif voice == 'pluck':
            attack = .003
            s = (sine(ph) + .29*sine(ph*2) + .43*sine(ph*3.008)*fade(8) + .17*sine(5*ph)*fade(15)) * fade(4.1)
        elif voice == 'pulse':
            s = (.86 * sine(ph) + .32 * sine(ph*3)*fade(5) + .15 * sine(5*ph)*fade(9) + .35*sine(ph*.997))*fade(2.6)
        env = (1 - np.exp(-4*t/attack)) * np.cos(np.clip((t-seconds)/.32,0,1)*np.pi/2)**2
        put(at, env * s, vol * rng.uniform(.9, 1.05), pan)

    def drum(at, kind, vol, pan=0):
        t = np.arange(SR // 2)/SR
        n = rng.normal(size=len(t))
        if kind == 'kick':
            s = np.sin(TAU*(57*t + 2.1*(1-np.exp(-32*t))))*np.exp(-11*t)
        elif kind == 'snare':
            s = .39*np.sin(TAU*188*t)*np.exp(-32*t)+.39*np.diff(n,prepend=0)*np.exp(-20*t)
        elif kind == 'hat':
            s = np.diff(n,2,prepend=[0,0]) * .31 * np.exp(-37*t)
        else:
            s = (np.sin(TAU*166*t)+.4*np.sin(TAU*244*t)+.16*n)*np.exp(-14*t)
        put(at, s * (1-np.exp(-1200*t)), vol, pan)

    for bar in range(bars):
        i, phrase, start = bar % 8, bar // 8, bar * meter
        root, chord = roots[i], chords[i]
        upbeat = style in ('arcade', 'sports', 'dice')
        if style == 'east':
            note(start, root, 'zither', .34, 2.3, -.22)
            if i % 2 == 0:
                drum(start, 'skin', .093)
            for j, pitch in enumerate(chord):
                note(start + .05*j + (1.5 if i % 2 else 0), pitch, 'zither', .17, 1.6, -.29+.2*j)
            if i % 4 != 3:
                note(start + 2, chord[1]+12, 'zither', .115, 1, -.14)
            if phrase == 1:
                note(start, chord[1], 'strings', .063, 2.85, .3)
        else:
            note(start, root, 'bass', .30 if upbeat else .235, 1.45)
            if i % 4 != 3 or upbeat:
                note(start + (2.5 if style == 'puzzle' else 2), root + (7 if i % 2 else 12), 'bass', .155, 1)
            if style in ('board', 'cards'):
                for j, pitch in enumerate(chord):
                    note(start + j*.018, pitch, 'keys' if style == 'board' else 'strings', .095, 3.55, .13*j-.19)
            if style == 'board':
                for j in (1, 2, 3):
                    note(start + j*.52 + .5, chord[j], 'keys', .097, 1.8, .2)
            if style == 'cards':
                for j, p in enumerate([0,2,1,3,0,2,1,2]):
                    if (j+i)%7:
                        note(start + .5*j, chord[p], 'pluck', .102 if j % 2 else .15, .42, j*.07-.32)
                drum(start,'kick',.143)
                drum(start+1.5,'skin',.04)
                drum(start+2.75,'kick',.096)
                for t in (1,3):
                    drum(start+t, 'hat', .038, .2)
            elif style == 'puzzle':
                for j, p in enumerate([0,2,3,1,0]):
                    note(start + [0,.5,1.5,2.5,3][j], chord[p] + (12 if j == 2 else 0),
                         'bell' if j == 2 else 'pluck', .09, .73, (-1)**j * .3)
                if i % 2:
                    drum(start+2, 'skin', .055)
            elif upbeat:
                swing = .635 if style == 'dice' else .5
                for t in ([0,1.63,3] if style == 'dice' else [.5,1.5,2.75,3.5] if style=='arcade' else [0,1.5,2.5]):
                    for j,p in enumerate(chord):
                        note(start+t+j*.012, p, 'keys' if style == 'dice' else 'pluck', .103, .34, -.39+j*.19)
                for t in ([0,2.65] if style=='dice' else [0,1,2,3] if style=='arcade' else [0,1.5,2.5]):
                    drum(start+t,'kick',.19 if style == 'dice' else .295)
                for t in (1,3):
                    drum(start+t,'snare',.095 if style=='dice' else .155)
                    if style != 'dice':
                        note(start+t+.5, root+12, 'bass', .16, .34)
                for t in range(4):
                    drum(start+t+swing,'hat',.062,-.23)
                    if style == 'sports' or i == 7:
                        drum(start+t+.25,'hat',.038,.2)
                if i == 7 and bar+1 < bars:
                    for t in (3.25,3.5,3.75):
                        drum(start+t,'skin',.083,.18)
        if i % 2:
            continue
        melody = phrases[i//2]
        if phrase == 1:
            melody = [melody[j] for j in [1,0,2,4,3,5]]
        elif phrase == 2:
            melody = [melody[j] for j in [2,0,1,3,4,5]]
        rhythm = {
            'east': [.18,1.5,2,3,4.5,5], 'board': [.45,1,2.5,4,5,6],
            'cards': [.5,1.5,2,4.5,6,6.5], 'puzzle': [.45,1,2.5,4,5.5,6],
            'dice': [.64,1,2.64,3,4.64,6], 'sports': [0,.75,1.5,3.5,4,6], 'arcade': [.5,1,1.75,3.5,4.5,5.75],
        }[style]
        voice = dict(east='flute', board='keys', cards='keys', puzzle='bell',
                     dice='bell', arcade='pulse', sports='pluck')[style]
        for j, (t,pitch) in enumerate(zip(rhythm,melody)):
            if (phrase == 1 and j == 2) or (style == 'cards' and j in [1,4]):
                continue
            duration = (rhythm[j+1] if j<5 else 2*meter) - t
            if style == 'east' and (i == 4 or phrase == 1):
                voice = 'zither'
            note(start+t, pitch, voice, .132 if voice in ['bell','flute'] else .167, duration*.79, .115)
            if style in ('sports','arcade') and j in [2,4]:
                note(start+t+.5, pitch-12, 'pulse', .096, .34, -.32)
            if style == 'puzzle' and j == 5:
                note(start+t+.5, pitch+12, 'bell', .057, .66, -.28)

    # Circular taps let the room's tail and the preceding bar cross the loop boundary.
    dry = mix.copy()
    for delay, gain in [(0.053,.055),(.091,.045),(.141,.042),(.208,.042),(.75*beat,.125),(1.5*beat,.051)]:
        mix += np.roll(dry[:,::-1], round(delay*SR), axis=0)*gain
    peak = np.max(np.abs(mix))
    mix = np.tanh(mix * .85 / peak)
    mix *= min(.78 / np.max(np.abs(mix)), .119 / np.sqrt(np.mean(mix**2)))
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-',
                    '-codec:a','libmp3lame','-b:a','80k', str(OUT / (style+'.mp3'))],
                   input=mix.astype('<f4').tobytes(), check=True)
    print(f'{style}  {tempo} bpm  {frames/SR:.1f} s',flush=True)


if __name__ == '__main__':
    for genre, data in SCORES.items():
        render(genre, data)
