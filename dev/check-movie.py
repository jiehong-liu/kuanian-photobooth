"""Check the exported file's exact timebase, frame count, and audio packets."""
import sys
from pathlib import Path
from struct import unpack_from
def n(b, i):
    return unpack_from('>I',b,i)[0]
def boxes(b, name):
    i = 0
    while i < len(b):
        size = n(b,i)
        assert size >= 8 and i+size <= len(b)
        if b[i+4:i+8]==name:
            yield b[i+8:i+size]
        i += size
def one(b, name):
    a, = boxes(b, name.encode())
    return a
def check(path):
    allbytes = path.read_bytes()
    moov = one(allbytes,'moov')
    movie = one(moov,'mvhd')
    assert n(movie,16)/n(movie,12)==16
    tracks={}
    for trak in boxes(moov,b'trak'):
        mdia=one(trak,'mdia')
        mdhd=one(mdia,'mdhd')
        assert n(mdhd,16)/n(mdhd,12)==16
        media=one(mdia,'hdlr')[8:12]
        stbl=one(one(mdia,'minf'),'stbl')
        sz=one(stbl,'stsz')
        co=one(stbl,'stco')
        assert n(sz,8)==n(co,4) and n(sz,4)==0
        frames=[]
        for k in range(n(sz,8)):
            offset=n(co,8+k*4)
            size=n(sz,12+k*4)
            assert offset+size<=len(allbytes)
            frames.append(allbytes[offset:offset+size])
        tracks[media]=frames
        if media==b'vide':
            desc=one(one(stbl,'stsd')[8:],'avc1')
            assert unpack_from('>HH',desc,24)==(720,1280)
            sync=one(stbl,'stss')
            assert 145 in [n(sync,8+k*4) for k in range(n(sync,4))]
    assert len(tracks[b'vide'])==384 and len(tracks[b'soun'])==750
    assert b''.join(len(p).to_bytes(2,'big')+p for p in tracks[b'soun'])==Path('public/snow16.bin').read_bytes()
    print(path.name,'720x1280, 384 frames, 16s, 6s keyframe, 750 original AAC packets verified.')
if __name__=='__main__':
    for filename in sys.argv[1:]: check(Path(filename))
