"""按邮编重画各线的范围和分区。NB 换了邮编表就改 table.json 再跑：
  pip install numpy scipy shapely && python3 scripts/fsa/build.py && node scripts/fsa/ends.cjs
旧图 old-zones.json 只用来定「第几区是哪一片」和单子的疏密；表里没有的线照旧图。中间结果 work.json 不提交。"""
import json,math,os,itertools,numpy as np
from multiprocessing import Pool
from scipy.optimize import linear_sum_assignment as LSA
from scipy.spatial import cKDTree,Voronoi
from shapely.geometry import Polygon,Point
from shapely.ops import unary_union
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=HERE+'/../../'
load=lambda p: json.load(open(p))
Z=load(HERE+'/old-zones.json'); L={k:dict(share=v) for k,v in load(HERE+'/../shares.json').items()}
P=load(ROOT+'public/postal-yow.json'); NEW=load(HERE+'/table.json')
LINE={f:n for n,fs in NEW.items() for f in fs}
KX,KY=78.1,111.2; DEP=(-75.60588*KX,45.3845*KY)
def ins(x,y,r):
    c=False;j=len(r)-1
    for i in range(len(r)):
        (a,b),(p,q)=r[i],r[j]
        if (b>y)!=(q>y) and x<(p-a)*(y-b)/(q-b)+a:c=not c
        j=i
    return c
def clean(f):
    s=P[f]; a=np.array([(-78+int(s[i+8:i+13])/1e4,44+int(s[i+3:i+8])/1e4) for i in range(0,len(s),13)])
    k=a*[KX,KY]
    # 自己人抱团：1.2 公里内连成片，只留够大的片
    t=cKDTree(k); lab=-np.ones(len(k),int); g=0
    for i in range(len(k)):
        if lab[i]>=0: continue
        st=[i]; lab[i]=g
        while st:
            for j in t.query_ball_point(k[st.pop()],1.2):
                if lab[j]<0: lab[j]=g; st.append(j)
        g+=1
    n=np.bincount(lab); keep=n[lab]>=max(4,0.03*len(k)); return a[keep],len(a)-keep.sum()
PT={f:clean(f)[0] for f in P}
SH=L
def km(a): return np.asarray(a)*[KX,KY]
def zone_of(p,tpl):
    for i,t in enumerate(tpl):
        if any(ins(p[0],p[1],r) for r in t['rings']): return i
    return -1
def pts(n):
    A=np.vstack([PT[f] for f in NEW[n]]); k=km(A); med=np.median(k,0)
    # 离这条线大片 2.5 公里以上、又只有一小撮的不算
    t=cKDTree(k); lab=-np.ones(len(k),int); g=0
    for i in range(len(k)):
        if lab[i]>=0: continue
        st=[i]; lab[i]=g
        while st:
            for j in t.query_ball_point(k[st.pop()],1.6):
                if lab[j]<0: lab[j]=g; st.append(j)
        g+=1
    c=np.bincount(lab); return A[c[lab]>=0.02*len(A)]
# 每个邮编算几单：旧图每一区平常的占比 ÷ 那一区有几个邮编。同一条旧线里新小区邮编少、单多
OLDK={'33011':2,'33012':3,'33014':3,'33015':3,'33017':3,'33018':2,'33019':3,'33020':2,'33022':4,'33024':2,'33025':2,'33026':3,'33029':3,'33030':3,'33034':3}
ALL=np.vstack([PT[f] for f in PT]); W={}
for o,k in OLDK.items():
    tpl=Z['templates'][f'{o}-{k}']; bb=[p for t in tpl for r in t['rings'] for p in r]; x0,y0=np.min(bb,0); x1,y1=np.max(bb,0)
    m=(ALL[:,0]>=x0)&(ALL[:,0]<=x1)&(ALL[:,1]>=y0)&(ALL[:,1]<=y1); z=np.array([zone_of(p,tpl) for p in ALL[m]]); c=[max(1,(z==i).sum()) for i in range(k)]; tot=sum(c)
    for i in range(k): W[o,i]=(tpl[i],SH[f'{o}-{k}']['share'][i]*tot/c[i])
def weights(A):
    w=np.ones(len(A))
    for i,p in enumerate(A):
        for (o,j),(t,v) in W.items():
            if any(ins(p[0],p[1],r) for r in t['rings']): w[i]=np.clip(v,0.4,3); break
    return w
def balance(k,w,mid,tol=.07,share=None):
    K=len(mid); w=w/w.sum(); tgt=np.array(share if share is not None else [1/K]*K); lam=np.zeros(K); best=None
    for it in range(60):
        for q in range(400):
            D=((k[:,None]-mid[None])**2).sum(2)+lam; lab=D.argmin(1); s=np.bincount(lab,w,K)
            if np.all(abs(s-tgt)<=tol*tgt): break
            lam+=.35*(s-tgt)/tgt*np.sqrt(tgt.mean())
        nm=np.array([np.average(k[lab==z],axis=0,weights=w[lab==z]) if (lab==z).any() else mid[z] for z in range(K)])
        if np.allclose(nm,mid,atol=1e-3): break
        mid=nm
    cost=(w*((k-mid[lab])**2).sum(1)).sum(); return lab,mid,s,cost
def tidy(k,lab,w):
    # 离开自己那一区大片的一小撮，归给挨着的
    for _ in range(3):
        ch=0
        for z in range(lab.max()+1):
            ix=np.where(lab==z)[0]; 
            if not len(ix): continue
            t=cKDTree(k[ix]); g=-np.ones(len(ix),int); n=0
            for i in range(len(ix)):
                if g[i]>=0: continue
                st=[i]; g[i]=n
                while st:
                    for j in t.query_ball_point(k[ix[st.pop()]],.45):
                        if g[j]<0: g[j]=n; st.append(j)
                n+=1
            c=np.bincount(g,w[ix]); big=c.argmax()
            for h in range(n):
                if h==big or c[h]>.12*w[ix].sum(): continue
                me=ix[g==h]; oth=np.setdiff1d(np.arange(len(k)),me); d,j=cKDTree(k[oth]).query(k[me]); l=np.bincount(lab[oth[j]]).argmax()
                if l!=z: lab[me]=l; ch+=1
        if not ch: break
    return lab

def zone(k,rings):
    """一个区：边界，加上它自己最远的两头（近仓库的在前）"""
    m=k.mean(0); u=np.linalg.svd(k-m,full_matrices=False)[2][0]; t=(k-m)@u; e=sorted([k[t.argmin()],k[t.argmax()]],key=lambda p:np.linalg.norm(p-DEP))
    return dict(rings=rings,start=[round(e[0][1]/KY,5),round(e[0][0]/KX,5)],end=[round(e[1][1]/KY,5),round(e[1][0]/KX,5)])
KS=lambda n: range(2,6) if n in ('33014','33018','33022') else range(2,5)
def one(n):
    rng=np.random.default_rng(int(n)); A=pts(n); k=km(A); w=weights(A); out={}
    for K in KS(n):
        seeds=[]; t=Z['templates'].get(f'{n}-{K}')
        if t:
            old=np.array([zone_of(p,t) for p in A])
            if min(w[old==i].sum() for i in range(K))>.08*w.sum(): seeds.append(('old',np.array([np.average(k[old==i],axis=0,weights=w[old==i]) for i in range(K)])))
        for _ in range(16): seeds.append(('km',k[rng.choice(len(k),K,replace=False,p=w/w.sum())]))
        r=[(kind,)+balance(k,w,m) for kind,m in seeds]; b=min(r,key=lambda x:x[4]); o=[x for x in r if x[0]=='old']
        use=o[0] if o and o[0][4]<=1.25*b[4] else b # 照旧分区只差一点就照旧，司机不用重新认路
        out[f'{n}-{K}']=dict(kind=use[0],pts=A.round(5).tolist(),w=w.round(3).tolist(),lab=tidy(k,use[1].copy(),w).tolist())
    return out
D={}
with Pool(4) as pool:
    for r in pool.map(one,['33029','33014','33022','33018']+[n for n in NEW if n not in ('33029','33014','33022','33018')],chunksize=1): D.update(r)
# 所有邮编一起切格子，线和线的边界落在两家邮编正中间
mine={n:pts(n) for n in NEW}
A=[];own=[]
for n,a in mine.items(): A.append(a); own+= [n]*len(a)
for f in PT:
    if f not in LINE: A.append(PT[f]); own+=['']*len(PT[f])
A=np.vstack(A); u,ix=np.unique(A.round(4),axis=0,return_index=True); own=np.array(own)[ix]; k=km(u)
box=np.array([[-1e5,-1e5],[1e5,-1e5],[-1e5,1e5],[1e5,1e5]])+k.mean(0); V=Voronoi(np.vstack([k,box]))
cell={}
for i in range(len(k)):
    if own[i]=='': continue
    r=V.regions[V.point_region[i]]
    if -1 in r or len(r)<3: continue
    cell[i]=Polygon(V.vertices[r]).intersection(Point(k[i]).buffer(1.2,8))
def shapes(g,eps,soft=.12):
    g=g.buffer(soft).buffer(-2*soft).buffer(soft).simplify(eps); gs=list(g.geoms) if hasattr(g,'geoms') else [g]; tot=sum(x.area for x in gs)
    return [Polygon(x.exterior) for x in sorted(gs,key=lambda x:-x.area) if x.area>=.02*tot or x.area>.5]
out=lambda gs: [[[round(x/KX,5),round(y/KY,5)] for x,y in p.exterior.coords[:-1]] for p in gs]
rings=lambda g,eps: out(shapes(g,eps))
def split_up(gs):
    """磨平以后相邻两区会叠一点：后一区让前一区，一单只归一区"""
    done=[]
    for g in gs:
        g=unary_union(shapes(g,.05,.25))
        for d in done: g=g.difference(d)
        done.append(g)
    return [out([Polygon(p.exterior) for p in sorted(getattr(g,'geoms',[g]),key=lambda p:-p.area) if p.area>.02]) for g in done]
R={};T={}; 
for n in NEW: R[n]=rings(unary_union([c for i,c in cell.items() if own[i]==n]),.06)
CEN={}
for key,d in sorted(D.items(),key=lambda x:(x[0] not in ('33014-3','33018-2','33019-3','33025-2','33026-3','33034-3'),x[0])):
    n,K=key[:5],int(key[6:]); a=np.array(d['pts']); lab=np.array(d['lab']); w=np.array(d['w']); ka=km(a); c=np.array([np.average(ka[lab==z],axis=0,weights=w[lab==z]) for z in range(K)])
    if d['kind']=='old': order=list(range(K))
    else: order=list(min(itertools.permutations(range(K)),key=lambda o:np.linalg.norm(c[o[0]]-DEP)*.7+sum(np.linalg.norm(c[o[i]]-c[o[i+1]]) for i in range(K-1))))
    if n in ('33022','33030'): order=list(np.argsort(c[:,0])) # 从西到东，1 区还在西边
    if n=='33020' and K>2: order=list(np.argsort(c[:,0]))
    keep={'33014-4':('33014-3',[0,1,2]),'33014-5':('33014-3',[1,3,4]),'33019-4':('33019-3',[0,1,2]),'33018-3':('33018-2',[0,1]),'33025-3':('33025-2',[0,1]),'33026-4':('33026-3',[0,1,2]),'33034-4':('33034-3',[0,1,2])}.get(key)
    if keep: # 平常谁跑哪一片：段数变了，前面几个人还在原来那一片
        o=CEN[keep[0]]; cost=np.linalg.norm(o[:,None]-c[None],axis=2); r_,z_=LSA(cost); got=dict(zip([keep[1][i] for i in r_],z_)); rest=[z for z in order if z not in got.values()]; order=[int(got[i]) if i in got else int(rest.pop(0)) for i in range(K)]
    new=np.argsort(order); lab2=new[lab]; d['lab']=lab2.tolist(); CEN[key]=c[order]; d['share']=[round(float(w[lab2==z].sum()/w.sum()),3) for z in range(K)]
    _,j=cKDTree(ka).query(k); gs=split_up([unary_union([c_ for i,c_ in cell.items() if own[i]==n and lab2[j[i]]==z]) for z in range(K)]); T[key]=[zone(ka[lab2==z],gs[z]) for z in range(K)]


poly=lambda r: Polygon([(x*KX,y*KY) for x,y in r]).buffer(0)
taken=unary_union([poly(r) for n in R for r in R[n]])
def rest(old):
    """表里没有的线：旧范围减掉现在归别的线的地方，提示「位置在哪条线」时才不会指到它；分区留旧的"""
    g=unary_union([poly(r) for r in old]); return old if g.intersection(taken).area<.05 else rings(g.difference(taken),.05)
routes={o:(R[o] if o in R else rest(Z['routes'][o])) for o in Z['routes']}
tpl={k:v for k,v in Z['templates'].items() if k[:5] not in NEW}; tpl.update(T)
json.dump(dict(routes=routes,templates=dict(sorted(tpl.items()))),open(ROOT+'src/data/zones.json','w'),separators=(',',':'))
json.dump(D,open(HERE+'/work.json','w'))
for k,d in sorted(D.items()): print(k,d['kind'],d['share'])
