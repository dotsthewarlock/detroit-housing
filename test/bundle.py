import json,base64,pathlib
def read(k):return pathlib.Path(k).read_text()
m=json.loads(read('geo/index.json'))
files={k+'.mjs':read(k+'.mjs') for k in 'proof refresh spatial inventory projection distance store'.split()}
keys='64-942 64-943 65-945 64-941 66-940 68-938 59-941 60-939 61-941 62-937 63-942 62-944'.split()
tiles={k:base64.b64encode(pathlib.Path('geo/'+k).read_bytes()).decode() for k in keys}
files['fixture.mjs']='export const manifest='+json.dumps(m,separators=(',',':'))+',tiles='+json.dumps(tiles)
print(json.dumps(files))
