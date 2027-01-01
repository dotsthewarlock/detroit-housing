"""Hosted batch spatial join. stdin: ordered [longitude,latitude] pairs. stdout: matches."""
import sys, json, hashlib, math, zipfile
from pathlib import Path
from osgeo import ogr, osr, gdal
ogr.UseExceptions()
osr.UseExceptions()
PINS = {'mi.geojson':'8d74bc31ff993c7cc9ffcba2c1d856003f0f4ecbe151edcec33070fc8816f9fc',
        '2026.zip':'7b45bf55b0857f2894b7f1e2dbc30eb4ad8cec26c1e4d3331bd7a756a3b5ec0d'}

def crs(code):
    s=osr.SpatialReference()
    s.ImportFromEPSG(code)
    s.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return s

utm=crs(32617)
project=osr.CoordinateTransformation(crs(4326),utm)
def point(pair):
    if len(pair)!=2 or not all(type(v) in (int,float) and math.isfinite(v) for v in pair):
        return None
    x,y=pair
    if not (-84<=x<=-82.4 and 41.9<=y<=43.1):
        return None
    p=ogr.Geometry(ogr.wkbPoint)
    p.AddPoint_2D(x,y)
    p.Transform(project)
    return p

def join(points,features):
    hits=[[] for p in points]
    for code,g in features:
        a,b,c,d=g.GetEnvelope()
        edge=g.Boundary()
        for i,p in enumerate(points):
            if p is None or not (a<=p.GetX()<=b and c<=p.GetY()<=d): continue
            if g.Intersects(p):
                dist=edge.Distance(p)
                if not math.isfinite(dist) or dist<0: raise ValueError('distance')
                hits[i].append([code,dist])
    return [sorted(x) for x in hits]

def run(coords,folder):
    for name,pin in PINS.items():
        if hashlib.sha256((folder/name).read_bytes()).hexdigest()!=pin: raise ValueError(name)
    if zipfile.ZipFile(folder/'2026.zip').testzip(): raise ValueError('archive')
    points=list(map(point,coords))
    result=dict(pins=PINS,gdal=gdal.VersionInfo(),repaired=[],districts={})
    for state in [True,False]:
        path=str(folder/'mi.geojson') if state else '/vsizip/'+str((folder/'2026.zip').resolve())
        ds=ogr.Open(path)
        layer=ds.GetLayer()
        if not layer.GetSpatialRef().IsGeographic(): raise ValueError('unexpected CRS')
        layer.SetSpatialFilterRect(-84,41.9,-82.4,43.1)
        features=[]
        for f in layer:
            if state and f['MGFVersion']!='V26': raise ValueError('wrong vintage')
            code='26'+str(f['FIPSCode']).zfill(5) if state else f['GEOID']
            if not code.isdigit() or len(code)!=7: raise ValueError(code)
            if state: result['districts'][code]=[f['DCode'],f['Name']]
            g=f.GetGeometryRef().Clone()
            g.TransformTo(utm)
            if not g.IsValid():
                g=g.MakeValid()
                result['repaired'].append(['MI' if state else 'US',code])
            if not g.IsValid() or g.IsEmpty(): raise ValueError('geometry')
            features.append((code,g))
        result['mi' if state else 'us']=join(points,features)
    used={code for hits in result['mi'] for code,dist in hits}
    result['districts']={k:v for k,v in result['districts'].items() if k in used}
    return result

def fixtures():
    p=ogr.CreateGeometryFromWkt('POINT(0 5)')
    g=ogr.CreateGeometryFromWkt('POLYGON((0 0,10 0,10 10,0 10,0 0),(3 3,7 3,7 7,3 7,3 3))')
    h=ogr.CreateGeometryFromWkt('POLYGON((-1 0,0 0,0 10,-1 10,-1 0))')
    hole=ogr.CreateGeometryFromWkt('POINT(5 5)')
    hits=join([p,p.Clone(),point([None,None]),hole],[('a',g),('b',h)])
    assert hits==[[['a',0],['b',0]]]*2+[[],[]]

if __name__=='__main__':
    fixtures()
    json.dump(run(json.load(sys.stdin),Path(sys.argv[1])),sys.stdout,sort_keys=True,separators=(',',':'))
