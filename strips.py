"""Index consecutive edge runs by 250 m northing strip without changing vertices."""
import struct
def pack(buf):
    data=struct.unpack('<%df'%(len(buf)//4),buf)
    rows=[[] for _ in range(20)]
    i=0
    while i<len(data):
        code,n=data[i:i+2]
        i+=2
        end=i+2*int(n)
        for a in range(i,end-2,16):
            b=min(a+18,end)
            ys=data[a+1:b:2]
            lo=max(0,int((min(ys)-101)//250))
            hi=min(19,int((max(ys)+101)//250))
            for j in range(lo,hi+1):
                rows[j].extend([code,a,b])
        i=end
    header=[21]
    for row in rows: header.append(header[-1]+len(row))
    index=header+sum(rows,[])
    return struct.pack('<%df'%len(index),*index)+buf
