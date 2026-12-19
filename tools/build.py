import pyarrow.parquet as pq, json, math
from shapely import wkb
from shapely.geometry import box, LineString, MultiLineString, Polygon, MultiPolygon
from shapely.ops import linemerge, transform
from shapely.strtree import STRtree
W,S,E,N=-1.250,46.125,-1.080,46.198
LON0,LAT0=W,N; KX=math.cos(math.radians(46.16))*111320; KY=110540
def P(x,y,z=None): return ((x-LON0)*KX,(LAT0-y)*KY)
clip=box(W,S,E,N)
def flat(g,tol):
    g=transform(P,g).simplify(tol)
    return g
def coords(ls): 
    out=[]
    for x,y in ls.coords: out+= [round(x),round(y)]
    return out
segs=pq.read_table("seg.parquet").to_pylist()
DRAW={"trunk":0,"motorway":0,"primary":1,"secondary":2,"tertiary":3,"residential":4,"unclassified":4,"living_street":4,"pedestrian":5,"service":6,"unknown":4}
from shapely.ops import substring
def ow_of(r):
    ow=0
    for a in (r["access_restrictions"] or []):
        if a["access_type"]!="denied": continue
        w=a.get("when") or {}
        if w.get("during") or w.get("using") or w.get("recognized") or w.get("vehicle"): continue
        modes=w.get("mode")
        if modes and not any(m in("motor_vehicle","vehicle","car") for m in modes): continue
        h=w.get("heading")
        if h=="backward": ow=1
        elif h=="forward": ow=-1
        elif h is None: ow=9
    return ow
def lim_of(r,c):
    for l in (r["speed_limits"] or []):
        if l.get("max_speed") and not l.get("when") and not l.get("between"): return l["max_speed"]["value"]
    return {0:90,1:50,2:50,3:50,4:50,5:20,6:30}[DRAW[c]] if c!="living_street" else 20
nodes={};NODEXY=[]
def nid(cid,xy):
    if cid not in nodes: nodes[cid]=len(NODEXY);NODEXY.append(xy)
    return nodes[cid]
roads=[]
cb=transform(P,clip)
for r in segs:
    c=r["class"]
    if c not in DRAW or r["subtype"]!="road": continue
    if r.get("subclass") in ("parking_aisle","driveway"): continue
    g=transform(P,wkb.loads(r["geometry"]))
    if g.geom_type!="LineString": continue
    if not g.intersects(cb): continue
    cons=sorted(r["connectors"] or [],key=lambda k:k["at"])
    if len(cons)<2 or cons[0]["at"]>0.001 or cons[-1]["at"]<0.999:
        cons=[{"connector_id":r["id"]+"#0","at":0.0}]+[k for k in cons if 0.001<k["at"]<0.999]+[{"connector_id":r["id"]+"#1","at":1.0}]
    lim=lim_of(r,c);ow=ow_of(r);tol=3 if DRAW[c]<4 else 5
    for a,b in zip(cons,cons[1:]):
        if b["at"]-a["at"]<1e-6: continue
        piece=substring(g,a["at"],b["at"],normalized=True)
        if piece.geom_type!="LineString" or piece.length<0.5: continue
        pc=list(piece.simplify(tol).coords)
        na=nid(a["connector_id"],pc[0]);nb=nid(b["connector_id"],pc[-1])
        pc[0]=NODEXY[na];pc[-1]=NODEXY[nb]
        co=[]
        for x,y in pc: co+=[round(x),round(y)]
        roads.append([DRAW[c],co,lim,ow,na,nb])
def polys(rows,keep,tol):
    out=[]
    for r in rows:
        k=keep(r)
        if k is None: continue
        g=wkb.loads(r["geometry"])
        if g.geom_type not in("Polygon","MultiPolygon"): continue
        g=g.intersection(clip.buffer(0.005))
        if g.is_empty: continue
        g=flat(g,tol)
        for p in (g.geoms if hasattr(g,"geoms") else [g]):
            if p.geom_type!="Polygon" or p.area<300: continue
            out.append([k,coords(p.exterior)])
    return out
water=pq.read_table("water.parquet").to_pylist()
wat=polys(water,lambda r:0 if r["subtype"] in("ocean","physical","water","river","lake","reservoir","canal","pond") and r["class"]!="swimming_pool" else None,4)
lu=pq.read_table("landuse.parquet").to_pylist()
green=polys(lu,lambda r:1 if r["subtype"] in("park","managed","recreation","agriculture","horticulture","protected","golf") else None,5)
# tronçons
lim_lines=[];lim_vals=[]
for r in segs:
    if r["subtype"]!="road" or r["class"] not in DRAW: continue
    v=None
    for l in (r["speed_limits"] or []):
        if l.get("max_speed") and not l.get("when"): v=l["max_speed"]["value"];break
    lim_lines.append(transform(P,wkb.loads(r["geometry"])));lim_vals.append((v,r["class"],r["names"]["primary"] if r["names"] else None))
tree=STRtree(lim_lines)
DEF={"trunk":90,"motorway":110,"primary":50,"secondary":50,"tertiary":50}
def tron(sel,name,kind):
    ls=[transform(P,wkb.loads(r["geometry"])) for r in segs if r["subtype"]=="road" and sel(r)]
    m=linemerge(MultiLineString([l for l in ls if l.geom_type=="LineString"]))
    parts=list(m.geoms) if hasattr(m,"geoms") else [m]
    from shapely.geometry import Point
    parts=sorted(parts,key=lambda g:-g.length)
    chain=list(parts[0].coords);used={0}
    def near(a,b): return math.dist(a,b)
    grew=True
    while grew:
        grew=False;best=None
        cl=LineString(chain)
        for i,p in enumerate(parts):
            if i in used: continue
            mid=p.interpolate(.5,normalized=True)
            if cl.distance(mid)<30: used.add(i);continue  # parallel carriageway / overlap
            c=list(p.coords)
            for end in (0,1):
                e=chain[-1] if end else chain[0]
                for rev in (0,1):
                    cc=c[::-1] if rev else c
                    st=cc[0] if end else cc[-1]
                    d=near(e,st)
                    if d<45 and (best is None or d<best[0]): best=(d,i,end,cc)
        if best:
            d,i,end,cc=best;used.add(i);grew=True
            chain=chain+cc if end else cc+chain
    L=LineString(chain)
    cb=transform(P,clip.buffer(-0.0005))
    L2=L.intersection(cb)
    if L2.geom_type!="LineString": L2=max(L2.geoms,key=lambda g:g.length)
    L=L2
    # integrate legal time & per-part limits
    step=20;t=0;t8=0;lims=[];prof=[]
    n=max(1,int(L.length//step))
    for i in range(n):
        a=L.interpolate(i*L.length/n);b=L.interpolate((i+1)*L.length/n);mid=LineString([a,b]).interpolate(.5,normalized=True)
        j=tree.nearest(mid);v,c,_=lim_vals[j];v=v or DEF.get(c,50)
        t+=(L.length/n)/1000/v*3600;t8+=(L.length/n)/1000/min(v,80)*3600;lims.append(v)
    g=L.simplify(2)
    import unicodedata,re
    sid=re.sub(r"[^a-z0-9]+","-",unicodedata.normalize("NFD",name.lower()).encode("ascii","ignore").decode()).strip("-")
    return {"id":sid,"t8":round(t8,1),"n":name,"k":kind,"m":round(L.length),"tl":round(t,1),"lims":sorted(v for v in set(lims) if lims.count(v)>=.1*len(lims)),"lim":max(set(lims),key=lims.count),"p":coords(g)}
nm=lambda n:(lambda r:r["names"] and r["names"]["primary"]==n)
T=[]
for name,kind in [("Avenue Edmond Grasset","Grand axe"),("Boulevard André Sautel","Boulevard"),("Avenue Jean Guiton","Avenue"),("Boulevard de la République","Boulevard"),("Avenue Michel Crépeau","Avenue"),("Avenue du 8 Mai 1945","Avenue"),("Boulevard Joffre","Boulevard"),("Avenue Denfert-Rochereau","Avenue"),("Avenue du Commandant Lisiack","Avenue"),("Avenue des Corsaires","Avenue"),("Avenue Jean Moulin","Avenue"),("Boulevard de Cognehors","Boulevard")]:
    T.append(tron(nm(name),name,kind))
# rocade: unnamed trunk ways
T.append(tron(lambda r:r["class"]=="trunk" and not r["names"],"Rocade","Voie rapide"))
for t in T: print(t["n"],t["m"],"m",t["lims"],round(t["tl"]),"s",len(t["p"])//2)
xs=[c for r in roads for c in r[1][0::2]];ys=[c for r in roads for c in r[1][1::2]]
data={"nodes":len(NODEXY),"w":round((E-W)*KX),"h":round((N-S)*KY),"o":[LON0,LAT0,KX,KY],"roads":roads,"water":wat,"green":green,"tron":T}
json.dump(data,open("/home/user/troncon/map.json","w"),separators=(",",":"),ensure_ascii=False)

import os;print(len(roads),len(wat),len(green),os.path.getsize("/home/user/troncon/map.json"))
