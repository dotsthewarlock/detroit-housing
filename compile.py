"""Build padded UTM tiles from the pinned v0.2.0 layers. No rental data."""
from match import *
import struct
folder=Path(sys.argv[1])
for n,h in PINS.items():
    assert hashlib.sha256((folder/n).read_bytes()).hexdigest()==h
tiles={}
names={}
def rings(g):
    if g.GetGeometryName()=='POLYGON':
        for r in g: yield r.GetPoints()
    elif g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):
        for part in g: yield from rings(part)
for mi in [True,False]:
    ds=ogr.Open(str(folder/'mi.geojson') if mi else '/vsizip/'+str((folder/'2026.zip').resolve()))
    layer=ds.GetLayer()
    layer.SetSpatialFilterRect(-84,41.9,-82.4,43.1)
    for f in layer:
        code=int('26'+str(f['FIPSCode']).zfill(5) if mi else f['GEOID'])
        if mi: names[code]=f['Name']
        g=f.GetGeometryRef().Clone()
        g.TransformTo(utm)
        if not g.IsValid(): g=g.MakeValid()
        a,b,c,d=g.GetEnvelope()
        for i in range(max(49,int(a/5000)),min(79,int(b/5000)+1)):
            for j in range(max(927,int(c/5000)),min(957,int(d/5000)+1)):
                x,y=i*5000,j*5000
                box=ogr.CreateGeometryFromWkt(f'POLYGON(({x-150} {y-150},{x+5150} {y-150},{x+5150} {y+5150},{x-150} {y+5150},{x-150} {y-150}))')
                for ring in rings(g.Intersection(box)):
                    buf=tiles.setdefault(f'{i}-{j}',bytearray())
                    buf.extend(struct.pack('<ff',code if mi else -code,len(ring)))
                    for p in ring: buf.extend(struct.pack('<ff',p[0]-x,p[1]-y))
from strips import pack
tiles={k:pack(v) for k,v in tiles.items()}
for k,v in tiles.items(): Path('geo/'+k).write_bytes(v)
manifest={'pins':PINS,'names':names,'tiles':{k:hashlib.sha256(v).hexdigest() for k,v in tiles.items()}}
Path('geo/index.json').write_text(json.dumps(manifest,sort_keys=True,separators=(',',':')))
