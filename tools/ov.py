import pyarrow.dataset as ds, pyarrow.fs as pfs, pyarrow.compute as pc, sys, time
s3=pfs.S3FileSystem(anonymous=True,region="us-west-2")
base="overturemaps-us-west-2/release/2026-12-16.0/theme=%s/type=%s/"
W,S,E,N=-1.26,46.12,-1.08,46.20
def get(theme,typ,cols):
    t=time.time()
    d=ds.dataset(base%(theme,typ),filesystem=s3,format="parquet")
    f=(pc.field("bbox","xmin")<E)&(pc.field("bbox","xmax")>W)&(pc.field("bbox","ymin")<N)&(pc.field("bbox","ymax")>S)
    tb=d.to_table(columns=cols,filter=f)
    print(theme,typ,tb.num_rows,round(time.time()-t),file=sys.stderr)
    return tb
import pyarrow.parquet as pq
which=sys.argv[1]
if which=="seg":
    pq.write_table(get("transportation","segment",["id","geometry","class","subclass","subtype","names","speed_limits","road_flags","connectors","access_restrictions"]),"seg.parquet")
elif which=="water":
    pq.write_table(get("base","water",["id","geometry","class","subtype","names"]),"water.parquet")
elif which=="land":
    pq.write_table(get("base","land_use",["id","geometry","class","subtype"]),"landuse.parquet")
