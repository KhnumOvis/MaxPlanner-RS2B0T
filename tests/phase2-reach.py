#!/usr/bin/env python3
"""Can each source tile be walked to? Flood fill per floor, ordinary doors and gates count as open.
usage: python3 -I phase2-reach.py DUMP.json"""
import json,re,sys,pickle,glob
C='/home/claude/ref/full/C'
cfg,pl,bl=pickle.load(open('/home/claude/ref/q.pkl','rb'))
D=json.load(open(sys.argv[1]));W=D['world']
LOC={}
for f in sorted(glob.glob(f'{C}/scripts/**/*.loc',recursive=True),key=lambda f:'_unpack' not in f):
    cur=None
    for l in open(f,errors='replace'):
        l=l.strip()
        if l.startswith('['):cur=LOC[l[1:-1]]={}
        elif cur is not None and '=' in l:a,b=l.split('=',1);cur[a]=b
ids=cfg['loc'][0];d4=[(-1,0),(0,1),(1,0),(0,-1)]
BL={};ED={}
for x,z,l in bl:BL.setdefault(l,set()).add((x,z))
# A bridge tile (flag 2 on floor 1) lowers floor 1 onto the ground: its own floor decides, not the water below.
BR=set()
for f in glob.glob(f'{C}/maps/m*.jm2'):
    mx,mz=map(int,re.match(r'.*m(\d+)_(\d+)',f).groups())
    for l in open(f):
        if l.startswith('==== LOC'):break
        m=re.match(r'1 (\d+) (\d+): (.*)',l)
        if m and any(re.fullmatch(r'f\d+',t) and int(t[1:])&2 for t in m[3].split()):BR.add((mx*64+int(m[1]),mz*64+int(m[2])))
BL[0]={p for p in BL[0] if p not in BR or p in BL.get(1,())}
for x,z,l,i,r in pl['loc']:
    c=LOC.get(ids.get(i),{});sh=int(r[0]) if r else 10;an=int(r[1]) if len(r)>1 else 0
    if c.get('blockwalk')=='no':continue
    if (x,z) in BR:
        if l==0:continue
        l-=1
    if sh in(10,11,9):
        if sh==9 and re.search('door|gate',c.get('name',''),re.I):continue
        w,h=int(c.get('width',1)),int(c.get('length',1))
        if an&1:w,h=h,w
        if re.search('door|gate',c.get('name',''),re.I):continue
        for p in range(w):
            for q in range(h):BL.setdefault(l,set()).add((x+p,z+q))
    elif sh in(0,2):
        if re.search('door|gate',c.get('name',''),re.I) and any(v=='Open' for v in c.values()):continue
        if 'tile' in c.get('name',''):continue
        for dx,dz in ([d4[an]] if sh==0 else [d4[an],d4[(an+1)%4]]):
            E=ED.setdefault(l,set());E.add((x,z,x+dx,z+dz));E.add((x+dx,z+dz,x,z))
squares={tuple(map(int,re.match(r'.*m(\d+)_(\d+)',f).groups())) for f in glob.glob(f'{C}/maps/m*.jm2')}
def flood(seed,l):
    B=BL.get(l,set());E=ED.get(l,set());S={seed};q=[seed]
    while q:
        x,z=q.pop()
        for dx,dz in d4:
            n=(x+dx,z+dz)
            if n in S or n in B or (n[0]//64,n[1]//64) not in squares or (x,z)+n in E:continue
            S.add(n);q.append(n)
    return S
main=flood((3222,3222),0);west=flood((2662,3305),0);kar=flood((2918,3176),0) if (2918,3176) not in BL.get(0,set()) else set()
print('regions',len(main),len(west),len(kar), 'joined' if main==west else '')
def where(t,r=2):
    p=[(t['x']+a,t['z']+b) for a in range(-r,r+1) for b in range(-r,r+1)]
    inside=(t['x'],t['z']) in BL.get(t.get('level',0),set())
    if t.get('level',0):return 'floor%d'%t['level']+(' BLOCKED TILE' if inside else '')
    for nm,S in(('east',main),('west',west),('karamja',kar)):
        if any(q in S for q in p):return nm+(' (tile itself blocked)' if inside else '')
    return 'NOT REACHED'+(' BLOCKED TILE' if inside else '')
def show(tag,t,quiet=('east','west','karamja')):
    w=where(t)
    if w not in quiet: print(tag,(t['x'],t['z'],t.get('level',0)),w)
for i,l in W['SHOP_OPTIONS'].items():
    for s in l: show(f'shop {i} {s["npc"]}',s['tile'],('east','west','karamja','east (tile itself blocked)','west (tile itself blocked)'))
for i,l in W['FREE_GROUND_SPAWNS'].items():
    for s in l: show(f'spawn {i} {s["label"]}',s['tile'],('east','west','karamja','east (tile itself blocked)','west (tile itself blocked)'))
seen=set()
for i,s in W['GATHER_SOURCES'].items():
    for sp in s.get('altSpots',[]):
        t=sp.get('tile');k=(t['x'],t['z'])
        if k in seen: continue
        seen.add(k);show(f'gather {i} {sp["label"]}',t)
for i,r in D['supplies']['SUPPLY_RECIPES'].items():
    for t in r.get('spots',[]): show(f'recipe {i}',t)
    if r.get('tile'): show(f'recipe {i}',r['tile'])
for a in sys.argv[2:]:
    x,z,l=map(int,a.split(','));print(a,where({'x':x,'z':z,'level':l},0),where({'x':x,'z':z,'level':l}))
